//! A read-only view of rollout metadata. Never feed these observations back
//! into accounting: multiple sampling responses can belong to one turn.
use chrono::{DateTime, Local, Utc};
use rusqlite::{Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeSet, HashMap, VecDeque},
    fs::{self, File},
    io::{self, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::{Duration, Instant, SystemTime},
};

const THREADS: usize = 12;
const LIVE_TURNS: usize = 16;
const TAIL: u64 = 2 * 1024 * 1024;
const HEADER: u64 = 256 * 1024;
const BACKFILL: u64 = 64 * 1024 * 1024;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Observation {
    model: String,
    effort: Option<String>,
    at: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelEvidence {
    at: Option<String>,
    settings: Option<Observation>,
    context: Option<Observation>,
    previous: Option<Observation>,
    routes: Vec<(String, Observation)>,
    usage: Vec<Observation>,
    usage_count: usize,
    missing_models: usize,
    partial: bool,
}

#[derive(Default)]
pub(crate) struct Trace {
    thread: Option<String>,
    parent: Option<String>,
    window: Option<String>,
    role: &'static str,
    current: Option<String>,
    settings: Option<Observation>,
    order: VecDeque<String>,
    turns: HashMap<String, ModelEvidence>,
    skipped: bool,
    legacy: usize,
    live: bool,
}

// Accept identifiers only. Do not relay free text, paths, account metadata,
// request/response bodies, response IDs, or embedded copies of event JSON.
fn ident(p: &Value, key: &str) -> Option<String> {
    let s = p.get(key)?.as_str()?;
    (!s.is_empty()
        && s.len() <= 128
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._:-".contains(&b)))
    .then(|| s.to_string())
}

fn turn_id(entry: &Value) -> Option<String> {
    [entry, &entry["payload"]]
        .into_iter()
        .find_map(|p| ident(p, "turn_id").or_else(|| ident(p, "turnId")))
}

fn observed(p: &Value, key: &str, at: &Option<String>) -> Option<Observation> {
    Some(Observation {
        model: ident(p, key)?,
        effort: ident(p, "effort").or_else(|| ident(p, "reasoning_effort")),
        at: at.clone(),
    })
}

impl Trace {
    fn turn(&mut self, id: &str, at: &Option<String>) -> &mut ModelEvidence {
        if !self.turns.contains_key(id) {
            self.order.push_back(id.to_string());
            if self.live && self.order.len() > LIVE_TURNS {
                if let Some(old) = self.order.pop_front() {
                    self.turns.remove(&old);
                }
                self.skipped = true;
            }
        }
        let turn = self
            .turns
            .entry(id.to_string())
            .or_insert_with(|| ModelEvidence {
                at: at.clone(),
                settings: self.settings.clone(),
                ..Default::default()
            });
        if turn.at.is_none() {
            turn.at = at.clone();
        }
        turn
    }

    pub(crate) fn ingest(&mut self, entry: &Value) {
        let p = &entry["payload"];
        let kind = match entry["type"].as_str() {
            Some("event_msg") => p["type"].as_str().unwrap_or(""),
            Some("session_meta") => {
                let id = ident(p, "id").or_else(|| ident(p, "session_id"));
                if self.thread.is_some() && self.thread != id {
                    return;
                }
                self.thread = id;
                self.parent = ident(p, "parent_thread_id").or_else(|| {
                    ident(&p["source"]["subagent"]["thread_spawn"], "parent_thread_id")
                });
                self.role = if self.parent.is_some() || p["source"].get("subagent").is_some() {
                    "child"
                } else if p["source"].is_string() || p["thread_source"] == "user" {
                    "main"
                } else {
                    "unknown"
                };
                self.window = ident(&p["context_window"], "window_id");
                return;
            }
            Some(k @ ("turn_context" | "token_usage_record")) => k,
            _ => return,
        };
        // Legacy logs can contain only counters. Represent that gap once,
        // without adopting the pricing fallback or fabricating turn IDs.
        if kind == "token_count" && self.live && self.order.is_empty() && !self.skipped {
            self.turn("unattributed#", &None);
            return;
        }
        if !matches!(
            kind,
            "task_started"
                | "turn_context"
                | "thread_settings_applied"
                | "token_usage_record"
                | "model_reroute"
                | "task_complete"
                | "task_completed"
                | "turn_aborted"
        ) {
            return;
        }
        if let Some(owner) = ident(p, "thread_id") {
            if self.thread.as_ref().is_some_and(|id| *id != owner) {
                return;
            }
            self.thread = Some(owner);
        }
        let at = entry["timestamp"]
            .as_str()
            .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
            .map(|t| t.with_timezone(&Utc).to_rfc3339());
        let id = turn_id(entry);
        match kind {
            "task_started" | "turn_context" => {
                let id = id.unwrap_or_else(|| {
                    self.legacy += 1;
                    format!("legacy#{}", self.legacy)
                });
                self.current = Some(id.clone());
                let context = observed(p, "model", &at);
                let turn = self.turn(&id, &at);
                if kind == "turn_context" {
                    if let Some(next) = context {
                        if turn
                            .context
                            .as_ref()
                            .is_some_and(|old| old.model != next.model)
                        {
                            turn.previous = turn.context.take();
                        }
                        turn.context = Some(next);
                    }
                }
            }
            "thread_settings_applied" => {
                let settings = observed(&p["thread_settings"], "model", &at);
                if let Some(turn) = self
                    .current
                    .as_ref()
                    .and_then(|key| self.turns.get_mut(key))
                {
                    // Do not apply a late settings change retroactively to completed samples.
                    if turn.usage_count == 0 {
                        turn.settings = settings.clone();
                    }
                }
                self.settings = settings;
            }
            "token_usage_record" => {
                // No inference by proximity: a delayed response can belong to an earlier turn.
                let Some(id) = id else {
                    self.skipped = true;
                    return;
                };
                let live = self.live;
                let turn = self.turn(&id, &at);
                turn.usage_count += 1;
                if let Some(sample) = observed(p, "model", &at) {
                    if live && turn.usage.len() >= 64 {
                        turn.usage.remove(0);
                        turn.partial = true;
                    }
                    turn.usage.push(sample);
                } else {
                    turn.missing_models += 1;
                }
            }
            "model_reroute" => {
                if let (Some(id), Some(from), Some(to)) = (
                    id.or_else(|| self.current.clone()),
                    ident(p, "from_model"),
                    observed(p, "to_model", &at),
                ) {
                    self.turn(&id, &at).routes.push((from, to));
                }
            }
            _ => {
                if id.is_none() || id == self.current {
                    self.current = None
                }
            }
        }
    }

    pub(crate) fn take(&mut self, id: &str) -> Option<ModelEvidence> {
        self.turns.remove(id)
    }

    fn snapshot(&self, path: &Path) -> ThreadSnapshot {
        let key = short(&path.to_string_lossy());
        let mut previous: Option<&Observation> = None;
        let mut turns = Vec::new();
        for id in &self.order {
            let item = &self.turns[id];
            let mut evidence = item.clone();
            if let (Some(before), Some(after)) = (previous, item.context.as_ref()) {
                if before.model != after.model && evidence.previous.is_none() {
                    evidence.previous = Some(before.clone());
                }
            }
            previous = item.context.as_ref();
            turns.push(TurnSnapshot {
                key: short(id),
                evidence,
            });
        }
        turns.reverse();
        ThreadSnapshot {
            key,
            thread: self.thread.as_deref().map(suffix),
            parent: self.parent.as_deref().map(suffix),
            window: self.window.as_deref().map(suffix),
            role: if self.role.is_empty() {
                "unknown"
            } else {
                self.role
            },
            partial: self.skipped,
            turns,
        }
    }
}

fn short(s: &str) -> String {
    format!("{:x}", Sha256::digest(s.as_bytes()))[..16].to_string()
}
fn suffix(s: &str) -> String {
    s[s.len().saturating_sub(8)..].to_string()
}

#[derive(Serialize)]
struct TurnSnapshot {
    key: String,
    #[serde(flatten)]
    evidence: ModelEvidence,
}
#[derive(Serialize)]
struct ThreadSnapshot {
    key: String,
    thread: Option<String>,
    parent: Option<String>,
    window: Option<String>,
    role: &'static str,
    partial: bool,
    turns: Vec<TurnSnapshot>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Snapshot {
    source: String,
    threads: Vec<ThreadSnapshot>,
    unreadable: usize,
    bytes_read: u64,
    checked_at: String,
}

#[derive(Default)]
struct Cursor {
    size: u64,
    modified: Option<SystemTime>,
    offset: u64,
    boundary: Vec<u8>,
    trace: Trace,
}

impl Cursor {
    fn lines(&mut self, bytes: &[u8]) {
        for line in bytes.split(|x| *x == b'\n') {
            // Skip long message and tool records without decoding their bodies.
            let head = String::from_utf8_lossy(&line[..line.len().min(256)]);
            if ![
                "turn_context",
                "session_meta",
                "token_usage_record",
                "task_started",
                "thread_settings_applied",
                "model_reroute",
                "task_complete",
                "turn_aborted",
            ]
            .iter()
            .any(|tag| head.contains(tag))
                && !(self.trace.order.is_empty()
                    && !self.trace.skipped
                    && head.contains("token_count"))
            {
                continue;
            }
            match serde_json::from_slice::<Value>(line) {
                Ok(entry) => self.trace.ingest(&entry),
                Err(_) => self.trace.skipped = true,
            }
        }
    }

    // One long turn may be tens of MiB. Recover its context only when the
    // bounded tail missed it. Never borrow the previous turn's effort.
    fn backfill(&mut self, file: &mut File, end: u64, budget: &mut u64) -> io::Result<u64> {
        let Some(id) = self.trace.order.back() else {
            return Ok(0);
        };
        let turn = self.trace.turns.get_mut(id).unwrap();
        if turn.context.is_some() || turn.usage_count == 0 {
            return Ok(0);
        }
        turn.partial = true;
        let mut position = end;
        let mut carry = Vec::new();
        while position > 0 && *budget > 0 {
            let len = position.min(*budget).min(1024 * 1024);
            position -= len;
            *budget -= len;
            file.seek(SeekFrom::Start(position))?;
            let mut chunk = vec![0u8; len as usize];
            file.read_exact(&mut chunk)?;
            chunk.extend_from_slice(&carry);
            let start = if position == 0 {
                0
            } else {
                chunk
                    .iter()
                    .position(|b| *b == b'\n')
                    .map_or(chunk.len(), |i| i + 1)
            };
            for line in chunk[start..].rsplit(|b| *b == b'\n') {
                if !String::from_utf8_lossy(&line[..line.len().min(256)]).contains("turn_context") {
                    continue;
                }
                let Ok(row) = serde_json::from_slice::<Value>(line) else {
                    continue;
                };
                let payload = &row["payload"];
                if row["type"] == "turn_context"
                    && turn_id(&row).as_ref() == Some(id)
                    && (payload.get("thread_id").is_none()
                        || (self.trace.thread.is_some()
                            && ident(payload, "thread_id") == self.trace.thread))
                {
                    let at = row["timestamp"]
                        .as_str()
                        .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
                        .map(|d| d.to_rfc3339());
                    turn.context = observed(payload, "model", &at);
                    turn.at = at.or_else(|| turn.at.clone());
                    return Ok(end - position);
                }
            }
            carry = chunk[..start.min(HEADER as usize)].to_vec();
        }
        Ok(end - position)
    }

    fn read(&mut self, path: &Path, budget: &mut u64) -> io::Result<u64> {
        let meta = fs::metadata(path)?;
        let modified = meta.modified()?;
        let size = meta.len();
        if self.modified == Some(modified) && self.size == size {
            return Ok(0);
        }
        let mut file = File::open(path)?;
        let mut bytes = 0;
        let mut append = self.modified.is_some() && size > self.size && self.offset > 0;
        if append {
            file.seek(SeekFrom::Start(self.offset - self.boundary.len() as u64))?;
            let mut marker = vec![0; self.boundary.len()];
            file.read_exact(&mut marker)?;
            bytes += marker.len() as u64;
            append = marker == self.boundary;
        }
        let mut start = if append { self.offset } else { 0 };
        if !append || size - start > TAIL {
            append = false;
            *self = Self::default();
            self.trace.live = true;
            start = 0;
            if size > TAIL {
                start = size - TAIL;
                self.trace.skipped = true;
                file.rewind()?;
                let mut header = vec![0; HEADER.min(start) as usize];
                file.read_exact(&mut header)?;
                bytes += header.len() as u64;
                if let Some(end) = header.iter().position(|b| *b == b'\n') {
                    if let Ok(meta) = serde_json::from_slice::<Value>(&header[..end]) {
                        if meta["type"] == "session_meta" {
                            self.trace.ingest(&meta);
                        }
                    }
                }
            }
        }
        file.seek(SeekFrom::Start(start))?;
        let mut buf = vec![0; (size - start) as usize];
        file.read_exact(&mut buf)?;
        bytes += buf.len() as u64;
        let begin = if start > 0 && !append {
            buf.iter()
                .position(|b| *b == b'\n')
                .map_or(buf.len(), |i| i + 1)
        } else {
            0
        };
        // Commit only complete lines. An in-flight JSON fragment is read again next time.
        if let Some(end) = buf.iter().rposition(|b| *b == b'\n').map(|i| i + 1) {
            self.lines(&buf[begin..end]);
            self.offset = start + end as u64;
            self.boundary = buf[end.saturating_sub(64)..end].to_vec();
            if !append && start > 0 {
                bytes += self.backfill(&mut file, start + begin as u64, budget)?;
            }
        }
        self.size = size;
        self.modified = Some(modified);
        Ok(bytes)
    }
}

#[derive(Default)]
struct Monitor {
    home: PathBuf,
    indexed: Vec<PathBuf>,
    indexed_at: Option<Instant>,
    cursors: HashMap<PathBuf, Cursor>,
}

impl Monitor {
    fn snapshot(&mut self, home: &Path, db: &Path, refresh: bool) -> Result<Snapshot, String> {
        if self.home != home {
            *self = Self {
                home: home.into(),
                ..Default::default()
            };
        }
        if !home.is_dir() {
            return Err("source".into());
        }
        let mut unreadable = 0;
        // Use the existing index for resumed threads. Discover newly created files
        // between scans in the daily folders only, never walk the whole archive.
        if refresh
            || self
                .indexed_at
                .is_none_or(|t| t.elapsed() >= Duration::from_secs(60))
        {
            let result = (|| -> rusqlite::Result<Vec<PathBuf>> {
                let conn = Connection::open_with_flags(db, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
                let mut query=conn.prepare("SELECT path FROM session_file_rollups WHERE path LIKE '%.jsonl' ORDER BY modified_at_ms DESC LIMIT 48")?;
                let rows = query.query_map([], |row| row.get::<_, String>(0).map(PathBuf::from))?;
                rows.collect()
            })();
            if let Ok(files) = result {
                self.indexed = files;
                self.indexed_at = Some(Instant::now());
            } else {
                unreadable += 1;
            }
        }
        let root = home.join("sessions");
        let mut files: BTreeSet<_> = self
            .indexed
            .iter()
            .filter(|p| p.starts_with(&root))
            .cloned()
            .collect();
        let today = Local::now().date_naive();
        for date in [today, today.pred_opt().unwrap_or(today)] {
            let folder = root.join(date.format("%Y/%m/%d").to_string());
            match fs::read_dir(folder) {
                Ok(entries) => {
                    for item in entries.flatten() {
                        let path = item.path();
                        if path.extension().is_some_and(|s| s == "jsonl")
                            && item.file_type().is_ok_and(|t| t.is_file())
                        {
                            files.insert(path);
                        }
                    }
                }
                Err(e) if e.kind() == io::ErrorKind::NotFound => {}
                Err(_) => unreadable += 1,
            }
        }
        let mut files = files
            .into_iter()
            .filter_map(|path| {
                let modified = fs::symlink_metadata(&path)
                    .ok()
                    .filter(|m| m.is_file())?
                    .modified()
                    .ok()?;
                Some((modified, path))
            })
            .collect::<Vec<_>>();
        files.sort_unstable_by(|a, b| b.cmp(a));
        files.truncate(THREADS);
        self.cursors
            .retain(|path, _| files.iter().any(|(_, p)| p == path));
        let mut threads = Vec::new();
        let mut bytes_read = 0;
        let mut budget = BACKFILL;
        for (_, path) in files {
            let cursor = self.cursors.entry(path.clone()).or_default();
            match cursor.read(&path, &mut budget) {
                Ok(bytes) => {
                    bytes_read += bytes;
                    if !cursor.trace.order.is_empty() {
                        threads.push(cursor.trace.snapshot(&path));
                    }
                }
                Err(_) => {
                    unreadable += 1;
                    self.cursors.remove(&path);
                }
            }
        }
        Ok(Snapshot {
            source: short(&home.to_string_lossy()),
            threads,
            bytes_read,
            unreadable,
            checked_at: Utc::now().to_rfc3339(),
        })
    }
}

static CACHE: OnceLock<Mutex<Monitor>> = OnceLock::new();

pub(crate) fn read(db: &Path, refresh: bool, enabled: bool) -> Result<Option<Snapshot>, String> {
    let mut monitor = CACHE
        .get_or_init(Default::default)
        .lock()
        .map_err(|_| "busy")?;
    if !enabled {
        *monitor = Monitor::default();
        return Ok(None);
    }
    let home = crate::scanner::default_codex_home();
    let result = monitor.snapshot(&home, db, refresh)?;
    if home != crate::scanner::default_codex_home() {
        return Err("source".into());
    }
    Ok(Some(result))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::Write;

    fn ingest(trace: &mut Trace, kind: &str, p: Value) {
        trace.ingest(&json!({"type":kind,"payload":p,"timestamp":"2026-01-02T00:00:00Z"}));
    }

    fn context(id: &str, model: &str) -> Value {
        json!({"model":model,"turn_id":id,"effort":"high"})
    }

    #[test]
    fn separates_parallel_children_and_copied_metadata() {
        let mut trace = Trace::default();
        ingest(
            &mut trace,
            "session_meta",
            json!({"id":"child-00002","session_id":"root-00001","context_window":{"window_id":"window-00003"},"source":{"subagent":{"thread_spawn":{"parent_thread_id":"root-00001"}}},"cwd":"private-project"}),
        );
        ingest(
            &mut trace,
            "event_msg",
            json!({"type":"thread_settings_applied","thread_id":"root-00001","thread_settings":{"model":"wrong"}}),
        );
        ingest(&mut trace, "turn_context", context("t", "future-model"));
        ingest(
            &mut trace,
            "token_usage_record",
            json!({"turn_id":"t","thread_id":"root-00001","model":"wrong"}),
        );
        ingest(
            &mut trace,
            "token_usage_record",
            json!({"turn_id":"t","thread_id":"child-00002","model":"future-model","response_id":"private-response"}),
        );
        ingest(
            &mut trace,
            "response_item",
            json!({"type":"model_reroute","from_model":"wrong","to_model":"secret"}),
        );
        let s = trace.snapshot(Path::new("private-path"));
        assert_eq!(s.role, "child");
        assert_eq!(s.window.as_deref(), Some("ow-00003"));
        assert_eq!(s.parent.as_deref(), Some("ot-00001"));
        assert_eq!(s.turns[0].evidence.usage_count, 1);
        let text = serde_json::to_string(&s).unwrap();
        assert!(!["private", "secret", "wrong"]
            .iter()
            .any(|key| text.contains(key)));
    }

    #[test]
    fn settings_context_route_and_usage_are_not_interchangeable() {
        let mut trace = Trace::default();
        ingest(
            &mut trace,
            "event_msg",
            json!({"type":"task_started","turn_id":"a"}),
        );
        ingest(&mut trace, "turn_context", context("a", "auto"));
        ingest(
            &mut trace,
            "event_msg",
            json!({"type":"thread_settings_applied","thread_settings":{"model":"first","reasoning_effort":"medium"}}),
        );
        ingest(
            &mut trace,
            "event_msg",
            json!({"type":"model_reroute","from_model":"auto","to_model":"blue"}),
        );
        ingest(
            &mut trace,
            "token_usage_record",
            json!({"turn_id":"a","model":"blue"}),
        );
        ingest(
            &mut trace,
            "event_msg",
            json!({"type":"thread_settings_applied","thread_settings":{"model":"second"}}),
        );
        ingest(&mut trace, "turn_context", context("b", "second"));
        ingest(
            &mut trace,
            "token_usage_record",
            json!({"turn_id":"a","model":"red"}),
        );
        ingest(&mut trace, "token_usage_record", json!({"turn_id":"b"}));
        let s = trace.snapshot(Path::new("s"));
        let a = &s.turns[1].evidence;
        let b = &s.turns[0].evidence;
        assert_eq!(a.settings.as_ref().unwrap().model, "first");
        assert_eq!(
            a.settings.as_ref().unwrap().effort.as_deref(),
            Some("medium")
        );
        assert_eq!(a.context.as_ref().unwrap().effort.as_deref(), Some("high"));
        assert_eq!(a.routes[0].1.model, "blue");
        assert_eq!(a.usage_count, 2);
        assert_eq!(b.previous.as_ref().unwrap().model, "auto");
        assert_eq!(b.missing_models, 1);
        assert!(b.usage.is_empty());
    }

    #[test]
    fn legacy_replay_turn_keys_match_nested_and_top_level_shapes() {
        let mut trace = Trace::default();
        trace.ingest(&json!({"type":"turn_context","turnId":"older","payload":{"model":"alpha"}}));
        ingest(
            &mut trace,
            "token_usage_record",
            json!({"turnId":"older","model":"alpha"}),
        );
        let item = trace.take("older").unwrap();
        assert_eq!(item.usage_count, 1);
        assert_eq!(item.context.unwrap().model, "alpha");
    }

    #[test]
    fn legacy_fields_never_create_fallback_model() {
        let mut trace = Trace::default();
        ingest(
            &mut trace,
            "turn_context",
            json!({"reasoning_effort":"medium"}),
        );
        ingest(
            &mut trace,
            "event_msg",
            json!({"type":"token_count","model":"wrong"}),
        );
        ingest(&mut trace, "token_usage_record", json!({"model":"no-turn"}));
        ingest(
            &mut trace,
            "turn_context",
            json!({"turn_id":"b","model":"not an identifier"}),
        );
        assert_eq!(trace.turns.len(), 2);
        let mut old = Cursor::default();
        old.trace.live = true;
        old.lines(br#"{"type":"event_msg","payload":{"type":"token_count","model":"fallback"}}"#);
        assert!(old.trace.snapshot(Path::new("old")).turns[0]
            .evidence
            .context
            .is_none());
        assert!(trace
            .turns
            .values()
            .all(|v| v.context.is_none() && v.usage.is_empty()));
    }

    struct Fixture(PathBuf);
    impl Fixture {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!("pulse-monitor-{}", uuid::Uuid::new_v4()));
            fs::create_dir_all(path.join("sessions")).unwrap();
            Self(path)
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn warm_poll_append_partial_rewrite_restart_and_source_switch() {
        let home = Fixture::new();
        let path = home.0.join("sessions/log.jsonl");
        let db = home.0.join("index.db");
        let conn = Connection::open(&db).unwrap();
        conn.execute(
            "CREATE TABLE session_file_rollups(path TEXT,modified_at_ms INTEGER)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO session_file_rollups VALUES(?1,1)",
            [path.to_str().unwrap()],
        )
        .unwrap();
        let first =
            json!({"type":"turn_context","payload":context("turn","alpha")}).to_string() + "\n";
        fs::write(&path, &first).unwrap();
        let mut m = Monitor::default();
        let cold = m.snapshot(&home.0, &db, false).unwrap();
        assert_eq!(cold.bytes_read, first.len() as u64);
        assert_eq!(m.snapshot(&home.0, &db, false).unwrap().bytes_read, 0);
        let pending =
            json!({"type":"token_usage_record","payload":{"turn_id":"turn","model":"beta"}})
                .to_string();
        let mut file = fs::OpenOptions::new().append(true).open(&path).unwrap();
        write!(file, "{pending}").unwrap();
        assert_eq!(
            m.snapshot(&home.0, &db, false).unwrap().threads[0].turns[0]
                .evidence
                .usage_count,
            0
        );
        writeln!(file).unwrap();
        let added = m.snapshot(&home.0, &db, false).unwrap();
        assert_eq!(added.threads[0].turns[0].evidence.usage_count, 1);
        let restart = Monitor::default().snapshot(&home.0, &db, true).unwrap();
        assert_eq!(
            restart.threads[0].turns[0].evidence,
            added.threads[0].turns[0].evidence
        );
        drop(file);
        fs::write(&path, first.replace("alpha", "delta-new") + &pending + "\n").unwrap();
        let replaced = m.snapshot(&home.0, &db, false).unwrap();
        assert_eq!(
            replaced.threads[0].turns[0]
                .evidence
                .context
                .as_ref()
                .unwrap()
                .model,
            "delta-new"
        );
        let other = Fixture::new();
        assert!(m.snapshot(&other.0, &db, false).unwrap().threads.is_empty());
    }

    #[test]
    fn long_turn_recovers_only_same_id_with_bounded_io() {
        let home = Fixture::new();
        let path = home.0.join("long.jsonl");
        let mut file = File::create(&path).unwrap();
        writeln!(
            file,
            "{}",
            json!({"type":"session_meta","payload":{"id":"child","session_id":"parent"}})
        )
        .unwrap();
        writeln!(
            file,
            "{}",
            json!({"type":"turn_context","payload":context("t","new-id")})
        )
        .unwrap();
        writeln!(file,"{}",json!({"type":"turn_context","payload":{"thread_id":"parent","turn_id":"t","model":"wrong-thread"}})).unwrap();
        file.write_all(&vec![b' '; TAIL as usize + 100]).unwrap();
        writeln!(file).unwrap();
        writeln!(
            file,
            "{}",
            json!({"type":"token_usage_record","payload":{"turn_id":"t","model":"new-id"}})
        )
        .unwrap();
        drop(file);
        let mut cursor = Cursor::default();
        let mut budget = BACKFILL;
        cursor.read(&path, &mut budget).unwrap();
        let t = cursor.trace.take("t").unwrap();
        assert!(t.partial);
        assert_eq!(t.context.unwrap().model, "new-id");
        assert_eq!(cursor.read(&path, &mut budget).unwrap(), 0);
        let mut limited = Cursor::default();
        limited.read(&path, &mut 0).unwrap();
        assert!(limited.trace.take("t").unwrap().context.is_none());
    }
}

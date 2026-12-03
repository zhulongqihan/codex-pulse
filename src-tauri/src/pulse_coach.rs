//! Bounded account-window observations and public, third-party reset notices.
//! Configured only by the normal desktop setup; MCP never configures or starts this module.
use crate::types::{CodexLimitsResponse, CodexQuotaForecastResponse};
use chrono::{DateTime, Days, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::Duration,
};
use tauri::Emitter;

const LEDGER_FILE: &str = "coach-observations.json";
const NOTICE_FILE: &str = "coach-notice-state.json";
const MAX_BYTES: u64 = 512 * 1024;
const MAX_DAYS: usize = 31;
const MAX_INTERVALS: usize = 256;
const MAX_GAP: i64 = 600;
const MAX_AGE: i64 = 360;
const NOTICE_AGE: i64 = 300;
static DIRECTORY: OnceLock<PathBuf> = OnceLock::new();
static IO_LOCK: Mutex<()> = Mutex::new(());
static NOTICE_RUNTIME: Mutex<NoticeRuntime> = Mutex::new(NoticeRuntime {
    notice: None,
    status: NoticeStatus::Unknown,
    checked_at: None,
    valid_until: None,
    source_updated_at: None,
});

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
struct Ledger {
    schema_version: u8,
    identity_hash: Option<String>,
    cycles: Vec<Cycle>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Cycle {
    kind: String,
    window_minutes: i64,
    resets_at: i64,
    timezone: String,
    last: Sample,
    days: Vec<Day>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
struct Sample {
    at: i64,
    used: f64,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
struct Interval {
    start: i64,
    end: i64,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Day {
    date: String,
    consumed: f64,
    intervals: Vec<Interval>,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
struct NoticeLedger {
    schema_version: u8,
    seen: Vec<Seen>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Seen {
    id: String,
    read: bool,
    seen_at: i64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyObservation {
    date: String,
    consumed_percent_points: Option<f64>,
    covered_minutes: f64,
    partial: bool,
}
#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ObservedWindow {
    kind: String,
    window_minutes: i64,
    resets_at: String,
}
#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ResetNotice {
    id: String,
    summary: String,
    source_url: String,
    source_label: String,
    start_at: Option<String>,
    end_at: Option<String>,
    published_at: String,
    updated_at: String,
    is_unread: bool,
    verification: String,
    scope: String,
}
#[derive(Clone, Copy, Debug, Default, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum NoticeStatus {
    Active,
    Expired,
    Stale,
    Unavailable,
    None,
    #[default]
    Unknown,
}
#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NoticeState {
    status: NoticeStatus,
    /// Completion time of the latest accepted check, including failures.
    checked_at: Option<String>,
    /// Last verified notice's end, or publication + 24h when no end was supplied.
    /// It is not the source's five-minute freshness deadline.
    valid_until: Option<String>,
}
#[derive(Clone, Debug, Default, PartialEq)]
struct NoticeRuntime {
    notice: Option<ResetNotice>,
    status: NoticeStatus,
    checked_at: Option<i64>,
    valid_until: Option<i64>,
    source_updated_at: Option<i64>,
}
impl NoticeRuntime {
    fn state(&self, now: i64) -> NoticeState {
        let status = match self.status {
            NoticeStatus::Active if self.valid_until.is_some_and(|end| end <= now) => {
                NoticeStatus::Expired
            }
            NoticeStatus::Active
                if !self
                    .notice
                    .as_ref()
                    .is_some_and(|notice| notice_current(notice, now)) =>
            {
                NoticeStatus::Stale
            }
            NoticeStatus::None | NoticeStatus::Unavailable
                if !self.checked_at.is_some_and(|at| fresh(at, now, NOTICE_AGE)) =>
            {
                NoticeStatus::Stale
            }
            status => status,
        };
        NoticeState {
            status,
            checked_at: self.checked_at.map(iso),
            valid_until: self.valid_until.map(iso),
        }
    }
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CoachExtras {
    observed_window: Option<ObservedWindow>,
    observation_timezone: Option<String>,
    daily_observations: Vec<DailyObservation>,
    reset_notice: Option<ResetNotice>,
    notice_state: NoticeState,
}

fn timestamp(text: &str) -> Option<i64> {
    DateTime::parse_from_rfc3339(text)
        .ok()
        .map(|value| value.timestamp())
}
fn iso(at: i64) -> String {
    DateTime::from_timestamp(at, 0)
        .map(|value| value.to_rfc3339())
        .unwrap_or_default()
}
fn hash_ok(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit())
}
fn fresh(at: i64, now: i64, age: i64) -> bool {
    (-120..=age).contains(&(now - at))
}
fn offline() -> bool {
    std::env::var("PULSE_OFFLINE").as_deref() == Ok("1")
}
fn local_zone() -> chrono_tz::Tz {
    iana_time_zone::get_timezone()
        .ok()
        .and_then(|name| name.parse().ok())
        .unwrap_or(chrono_tz::UTC)
}
fn read_bounded<T: for<'de> Deserialize<'de>>(path: &Path) -> Option<T> {
    let file = fs::File::open(path).ok()?;
    if file.metadata().ok()?.len() > MAX_BYTES {
        return None;
    }
    let mut bytes = Vec::new();
    file.take(MAX_BYTES + 1).read_to_end(&mut bytes).ok()?;
    if bytes.len() as u64 > MAX_BYTES {
        return None;
    }
    serde_json::from_slice(&bytes).ok()
}
fn atomic_write<T: Serialize>(directory: &Path, name: &str, value: &T) -> Result<(), String> {
    let target = directory.join(name);
    if fs::symlink_metadata(&target).is_ok_and(|meta| meta.file_type().is_symlink()) {
        return Err("Coach storage must be a regular file".into());
    }
    let bytes = serde_json::to_vec(value).map_err(|_| "Cannot encode coach storage")?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err("Coach storage exceeds its limit".into());
    }
    let temporary = directory.join(format!(".coach-{}.tmp", uuid::Uuid::new_v4()));
    let result = (|| -> std::io::Result<()> {
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)?;
        file.write_all(&bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temporary, &target)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result.map_err(|_| "Cannot persist coach observations".into())
}
fn empty_ledger() -> Ledger {
    Ledger {
        schema_version: 1,
        ..Default::default()
    }
}
fn valid_ledger(value: &Ledger) -> bool {
    value.schema_version == 1
        && value.cycles.len() <= 2
        && value.identity_hash.as_deref().is_none_or(hash_ok)
        && (value.cycles.is_empty() || value.identity_hash.is_some())
        && value.cycles.iter().all(|cycle| {
            ["session", "weekly"].contains(&cycle.kind.as_str())
                && (1..=5_256_000).contains(&cycle.window_minutes)
                && DateTime::from_timestamp(cycle.resets_at, 0).is_some()
                && cycle.timezone.parse::<chrono_tz::Tz>().is_ok()
                && cycle.last.at >= 0
                && cycle.last.at < cycle.resets_at
                && cycle.last.used.is_finite()
                && (0.0..=100.0).contains(&cycle.last.used)
                && cycle.days.len() <= MAX_DAYS
                && cycle.days.iter().all(|day| {
                    NaiveDate::parse_from_str(&day.date, "%Y-%m-%d").is_ok()
                        && day.consumed.is_finite()
                        && (0.0..=100.0).contains(&day.consumed)
                        && day.intervals.len() <= MAX_INTERVALS
                        && day.intervals.iter().all(|range| {
                            range.start >= 0
                                && range.end > range.start
                                && range.end <= cycle.last.at
                        })
                        && day
                            .intervals
                            .windows(2)
                            .all(|pair| pair[0].end <= pair[1].start)
                })
        })
}
fn read_ledger(directory: &Path) -> Ledger {
    read_bounded::<Ledger>(&directory.join(LEDGER_FILE))
        .filter(valid_ledger)
        .unwrap_or_else(empty_ledger)
}
fn read_notice_ledger(directory: &Path) -> NoticeLedger {
    read_bounded::<NoticeLedger>(&directory.join(NOTICE_FILE))
        .filter(|value| {
            value.schema_version == 1
                && value.seen.len() <= 128
                && value
                    .seen
                    .iter()
                    .all(|entry| hash_ok(&entry.id) && entry.seen_at >= 0)
        })
        .unwrap_or_else(|| NoticeLedger {
            schema_version: 1,
            seen: vec![],
        })
}
pub fn configure(directory: &Path) {
    let _ = DIRECTORY.set(directory.to_path_buf());
}

/// An explicit, bounded offline source for native event tests. This entry point
/// and its input parser do not exist in production builds.
#[cfg(feature = "e2e")]
pub fn configure_e2e_notice_fixture(directory: &Path) -> Result<(), String> {
    #[derive(Deserialize)]
    struct Fixture {
        updated_at: String,
        last_reset_at: Option<String>,
        has_official_signal: bool,
        latest_alert: Option<crate::types::CodexForecastAlert>,
        recent_posts: Option<Vec<crate::types::CodexForecastPost>>,
        evidence_posts: Option<Vec<crate::types::CodexForecastPost>>,
        evidence_stale: bool,
        evidence_updated_at: Option<String>,
    }
    let path = directory.join("pulse-notice-e2e.json");
    let metadata = match fs::symlink_metadata(&path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(_) => return Err("Cannot inspect the e2e notice fixture".into()),
    };
    if !offline()
        || !metadata.is_file()
        || metadata.file_type().is_symlink()
        || metadata.len() > 64 * 1024
    {
        return Err("E2e notice fixtures require an offline, regular bounded input".into());
    }
    let mut bytes = Vec::new();
    fs::File::open(&path)
        .map_err(|_| "Cannot read the e2e notice fixture")?
        .take(64 * 1024 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "Cannot read the e2e notice fixture")?;
    if bytes.len() > 64 * 1024 {
        return Err("E2e notice fixture exceeds its limit".into());
    }
    let value: Fixture =
        serde_json::from_slice(&bytes).map_err(|_| "Invalid e2e notice fixture")?;
    let response = CodexQuotaForecastResponse {
        updated_at: value.updated_at,
        last_reset_at: value.last_reset_at,
        has_official_signal: value.has_official_signal,
        latest_alert: value.latest_alert,
        recent_posts: value.recent_posts,
        evidence_posts: value.evidence_posts,
        evidence_stale: value.evidence_stale,
        evidence_updated_at: value.evidence_updated_at,
    };
    let now = Utc::now().timestamp();
    if eligible_notice(&response, now).is_none() {
        return Err("The e2e notice fixture must be a currently valid synthetic notice".into());
    }
    refresh_notice(directory, Ok(response), now);
    Ok(())
}

fn add_pair(cycle: &mut Cycle, previous: &Sample, next: &Sample, zone: chrono_tz::Tz) {
    if next.at <= previous.at || next.at - previous.at > MAX_GAP || next.used < previous.used {
        return;
    }
    let Some(start) = DateTime::<Utc>::from_timestamp(previous.at, 0) else {
        return;
    };
    let Some(end) = DateTime::<Utc>::from_timestamp(next.at, 0) else {
        return;
    };
    let date = end.with_timezone(&zone).date_naive();
    // The increase cannot be attributed to either day without a boundary reading.
    if start.with_timezone(&zone).date_naive() != date {
        return;
    }
    let key = date.to_string();
    let index = cycle
        .days
        .iter()
        .position(|day| day.date == key)
        .unwrap_or_else(|| {
            cycle.days.push(Day {
                date: key,
                consumed: 0.0,
                intervals: vec![],
            });
            cycle.days.len() - 1
        });
    let day = &mut cycle.days[index];
    if let Some(last) = day
        .intervals
        .last_mut()
        .filter(|range| range.end == previous.at)
    {
        last.end = next.at;
    } else if day.intervals.len() < MAX_INTERVALS {
        day.intervals.push(Interval {
            start: previous.at,
            end: next.at,
        });
    } else {
        return; // Excluded time is also excluded from the delta; it never becomes observed zero.
    }
    day.consumed += next.used - previous.used;
}

fn observe_into(
    ledger: &mut Ledger,
    identity: &str,
    limits: &CodexLimitsResponse,
    now: i64,
    zone: chrono_tz::Tz,
) {
    if !hash_ok(identity) {
        return;
    }
    let Some(at) = timestamp(&limits.updated_at).filter(|at| fresh(*at, now, MAX_AGE)) else {
        return;
    };
    if ledger.identity_hash.as_deref() != Some(identity) {
        *ledger = Ledger {
            identity_hash: Some(identity.to_string()),
            ..empty_ledger()
        };
    }
    let old = std::mem::take(&mut ledger.cycles);
    for (kind, window) in [("session", &limits.session), ("weekly", &limits.weekly)] {
        let Some(window) = window else { continue };
        let Some(minutes) = window
            .window_minutes
            .filter(|minutes| (1..=5_256_000).contains(minutes))
        else {
            continue;
        };
        let Some(reset) = window
            .resets_at
            .as_deref()
            .and_then(timestamp)
            .filter(|reset| *reset > at)
        else {
            continue;
        };
        if !window.used_percent.is_finite()
            || !(0.0..=100.0).contains(&window.used_percent)
            || !window.remaining_percent.is_finite()
            || !(0.0..=100.0).contains(&window.remaining_percent)
            || (window.used_percent + window.remaining_percent - 100.0).abs() > 0.01
        {
            continue;
        }
        let next = Sample {
            at,
            used: window.used_percent,
        };
        let mut cycle = old
            .iter()
            .find(|cycle| {
                cycle.kind == kind
                    && cycle.window_minutes == minutes
                    && cycle.resets_at == reset
                    && cycle.timezone == zone.name()
            })
            .cloned()
            .unwrap_or_else(|| Cycle {
                kind: kind.into(),
                window_minutes: minutes,
                resets_at: reset,
                timezone: zone.name().into(),
                last: next.clone(),
                days: vec![],
            });
        if at < cycle.last.at {
            ledger.cycles.push(cycle);
            continue;
        }
        if next.used < cycle.last.used {
            cycle.days.clear(); // Counter/rule changes do not share a consumption scale.
        } else {
            let previous = cycle.last.clone();
            add_pair(&mut cycle, &previous, &next, zone);
        }
        cycle.last = next;
        let earliest = DateTime::<Utc>::from_timestamp(at, 0)
            .unwrap()
            .with_timezone(&zone)
            .date_naive()
            .checked_sub_days(Days::new(30))
            .unwrap_or(NaiveDate::MIN)
            .to_string();
        cycle.days.retain(|day| day.date >= earliest);
        cycle.days.sort_by(|left, right| left.date.cmp(&right.date));
        if cycle.days.len() > MAX_DAYS {
            cycle.days.drain(..cycle.days.len() - MAX_DAYS);
        }
        ledger.cycles.push(cycle);
    }
}
pub(crate) fn observe(identity: Option<&str>, limits: &CodexLimitsResponse) {
    let (Some(directory), Some(identity)) = (DIRECTORY.get(), identity) else {
        return;
    };
    let Ok(_guard) = IO_LOCK.lock() else { return };
    let mut ledger = read_ledger(directory);
    observe_into(
        &mut ledger,
        identity,
        limits,
        Utc::now().timestamp(),
        local_zone(),
    );
    if let Err(error) = atomic_write(directory, LEDGER_FILE, &ledger) {
        log::warn!("{error}");
    }
}

fn scope_identity(directory: &Path) -> Option<String> {
    let value = read_bounded::<serde_json::Value>(&directory.join("quota-pace.json"))?;
    if value["schemaVersion"].as_u64() != Some(1) {
        return None;
    }
    value["identityHash"]
        .as_str()
        .filter(|value| hash_ok(value))
        .map(str::to_owned)
}
fn daily(cycle: &Cycle, now: i64) -> Vec<DailyObservation> {
    let Ok(zone) = cycle.timezone.parse::<chrono_tz::Tz>() else {
        return vec![];
    };
    let Some(now) = DateTime::<Utc>::from_timestamp(now, 0) else {
        return vec![];
    };
    let Some(nominal_start) = cycle
        .resets_at
        .checked_sub(cycle.window_minutes * 60)
        .and_then(|at| DateTime::<Utc>::from_timestamp(at, 0))
    else {
        return vec![];
    };
    let last = now.with_timezone(&zone).date_naive();
    let mut date = nominal_start.with_timezone(&zone).date_naive().max(
        last.checked_sub_days(Days::new(30))
            .unwrap_or(NaiveDate::MIN),
    );
    let mut result = Vec::new();
    while date <= last && result.len() < MAX_DAYS {
        let day = cycle.days.iter().find(|day| day.date == date.to_string());
        let covered: i64 = day
            .into_iter()
            .flat_map(|day| &day.intervals)
            .map(|range| range.end - range.start)
            .sum();
        result.push(DailyObservation {
            date: date.to_string(),
            consumed_percent_points: day.filter(|_| covered > 0).map(|day| day.consumed),
            covered_minutes: covered as f64 / 60.0,
            // Without exact midnight observations the calendar is intentionally a partial ledger.
            partial: true,
        });
        let Some(next) = date.succ_opt() else { break };
        date = next;
    }
    result
}
fn notice_url(text: &str) -> Option<String> {
    let mut url = reqwest::Url::parse(text).ok()?;
    if url.scheme() != "https"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
        || text.len() > 1024
        || ![
            "x.com",
            "www.x.com",
            "twitter.com",
            "www.twitter.com",
            "openai.com",
            "www.openai.com",
        ]
        .contains(&url.host_str()?)
    {
        return None;
    }
    url.set_fragment(None);
    url.set_query(None);
    Some(url.to_string())
}
fn clean_summary(text: &str) -> Option<String> {
    let text: String = text
        .chars()
        .filter_map(|character| {
            if character.is_whitespace() {
                Some(' ')
            } else if character.is_control() {
                None
            } else {
                Some(character)
            }
        })
        .take(500)
        .collect();
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    (!text.is_empty()).then_some(text)
}

fn is_reset_before_deadline_day(
    alert: &crate::types::CodexForecastAlert,
    reset: i64,
) -> Option<bool> {
    let window = alert.window.as_ref()?;
    if alert.score != Some(93) || window.target_kind.as_deref() != Some("deadline") {
        return None;
    }
    let deadline = timestamp(window.target_at.as_deref()?)?;
    if timestamp(window.end_at.as_deref()?)? != deadline {
        return None;
    }
    let zone = window.time_zone.as_deref()?.parse::<chrono_tz::Tz>().ok()?;
    let date =
        |at| DateTime::<Utc>::from_timestamp(at, 0).map(|at| at.with_timezone(&zone).date_naive());
    // The feed can use the post's publication as the window start. A known
    // reset the preceding local day does not answer the next day's commitment.
    Some(date(reset)? < date(deadline)?)
}

fn eligible_notice(data: &CodexQuotaForecastResponse, now: i64) -> Option<ResetNotice> {
    let updated = timestamp(&data.updated_at).filter(|at| fresh(*at, now, NOTICE_AGE))?;
    if data.evidence_stale
        || !fresh(
            timestamp(data.evidence_updated_at.as_deref()?)?,
            now,
            NOTICE_AGE,
        )
        || !data.has_official_signal
    {
        return None;
    }
    let alert = data.latest_alert.as_ref()?;
    if alert.kind.as_deref() != Some("watch")
        || alert.state.as_deref() != Some("active")
        || alert.pending.is_some()
        || alert.confirmed_at.is_some()
    {
        return None;
    }
    let published = timestamp(alert.source_at.as_deref()?).filter(|at| *at <= now)?;
    if data
        .last_reset_at
        .as_deref()
        .and_then(timestamp)
        .is_some_and(|at| {
            at >= published && !is_reset_before_deadline_day(alert, at).unwrap_or(false)
        })
    {
        return None;
    }
    let source_url = notice_url(alert.url.as_deref()?)?;
    let posts = data.evidence_posts.as_ref()?;
    if !posts.iter().any(|post| {
        alert.id.as_deref() == Some(post.id.as_str())
            || notice_url(&post.url).as_deref() == Some(source_url.as_str())
    }) || posts.iter().any(|post| {
        post.is_reply
            && post
                .reply_to_id
                .as_ref()
                .is_none_or(|id| !posts.iter().any(|parent| &parent.id == id))
    }) {
        return None;
    }
    let (start, end) = if let Some(window) = &alert.window {
        let end = timestamp(window.end_at.as_deref()?)?;
        let start = window
            .start_at
            .as_deref()
            .map(timestamp)
            .transpose_option()?;
        if end <= now
            || end - now > 7 * 86400
            || start.is_some_and(|at| at > end)
            || now - published > 7 * 86400
        {
            return None;
        }
        (start.map(iso), Some(iso(end)))
    } else {
        if alert.score != Some(83) || now - published > 86400 {
            return None;
        }
        (None, None)
    };
    if !matches!(alert.score, Some(83 | 93)) {
        return None;
    }
    let summary = clean_summary(
        alert
            .localized_summary
            .as_deref()
            .or(alert.summary.as_deref())?,
    )?;
    // Prefer original summary in the event identity so changing app language is not a new event.
    let semantic = clean_summary(alert.summary.as_deref().unwrap_or(&summary))?;
    let key = format!("coach-reset-v1|{source_url}|{published}|{semantic}|{start:?}|{end:?}");
    Some(ResetNotice {
        id: format!("{:x}", Sha256::digest(key.as_bytes())),
        summary,
        source_url,
        source_label: "codex-reset.com".into(),
        start_at: start,
        end_at: end,
        published_at: iso(published),
        updated_at: iso(updated),
        is_unread: true,
        verification: "third_party".into(),
        scope: "global".into(),
    })
}
// Distinguish an absent optional time from an invalid supplied time.
trait OptionalTimestamp {
    fn transpose_option(self) -> Option<Option<i64>>;
}
impl OptionalTimestamp for Option<Option<i64>> {
    fn transpose_option(self) -> Option<Option<i64>> {
        match self {
            None => Some(None),
            Some(Some(at)) => Some(Some(at)),
            Some(None) => None,
        }
    }
}
fn notice_current(notice: &ResetNotice, now: i64) -> bool {
    timestamp(&notice.updated_at).is_some_and(|at| fresh(at, now, NOTICE_AGE))
        && notice
            .end_at
            .as_deref()
            .and_then(timestamp)
            .is_none_or(|at| at > now)
        && (notice.end_at.is_some()
            || timestamp(&notice.published_at).is_some_and(|at| now - at <= 86400))
}
fn apply_notice(ledger: &mut NoticeLedger, notice: &mut Option<ResetNotice>, now: i64) {
    ledger
        .seen
        .retain(|entry| now - entry.seen_at <= 31 * 86400);
    if let Some(notice) = notice {
        if let Some(seen) = ledger.seen.iter().find(|seen| seen.id == notice.id) {
            notice.is_unread = !seen.read;
        } else {
            ledger.seen.push(Seen {
                id: notice.id.clone(),
                read: false,
                seen_at: now,
            });
        }
    }
    if ledger.seen.len() > 128 {
        ledger.seen.drain(..ledger.seen.len() - 128);
    }
}
fn refresh_notice(
    directory: &Path,
    result: Result<CodexQuotaForecastResponse, String>,
    now: i64,
) -> bool {
    let Ok(_guard) = IO_LOCK.lock() else {
        return false;
    };
    let mut runtime = NOTICE_RUNTIME
        .lock()
        .unwrap_or_else(|error| error.into_inner());
    refresh_notice_into(directory, &mut runtime, result, now)
}

fn refresh_notice_into(
    directory: &Path,
    runtime: &mut NoticeRuntime,
    result: Result<CodexQuotaForecastResponse, String>,
    now: i64,
) -> bool {
    let mut ledger = read_notice_ledger(directory);
    let changed = update_notice_runtime(runtime, result, now, &mut ledger);
    // Failed/empty checks must not overwrite the existing read-state ledger.
    if changed && runtime.notice.is_some() {
        if let Err(error) = atomic_write(directory, NOTICE_FILE, &ledger) {
            log::warn!("{error}");
        }
    }
    changed
}

fn update_notice_runtime(
    runtime: &mut NoticeRuntime,
    result: Result<CodexQuotaForecastResponse, String>,
    now: i64,
    ledger: &mut NoticeLedger,
) -> bool {
    if runtime.checked_at.is_some_and(|at| now < at) {
        return false;
    }
    let previous = runtime.clone();
    match result {
        Err(_) => {
            runtime.notice = None;
            runtime.status = NoticeStatus::Unavailable;
        }
        Ok(data) => {
            let source_at = timestamp(&data.updated_at);
            if source_at
                .zip(runtime.source_updated_at)
                .is_some_and(|(incoming, accepted)| incoming < accepted)
            {
                return false;
            }
            let mut notice = eligible_notice(&data, now);
            if let Some(notice) = notice.as_ref() {
                runtime.valid_until = notice
                    .end_at
                    .as_deref()
                    .and_then(timestamp)
                    .or_else(|| timestamp(&notice.published_at).map(|at| at + 86400));
                runtime.status = NoticeStatus::Active;
            } else if runtime
                .valid_until
                .is_some_and(|end| (0..=86400).contains(&(now - end)))
            {
                runtime.status = NoticeStatus::Expired;
            } else if !source_at.is_some_and(|at| fresh(at, now, NOTICE_AGE))
                || data.evidence_stale
                || (data.has_official_signal
                    && data.latest_alert.is_some()
                    && !data
                        .evidence_updated_at
                        .as_deref()
                        .and_then(timestamp)
                        .is_some_and(|at| fresh(at, now, NOTICE_AGE)))
            {
                runtime.status = NoticeStatus::Stale;
            } else {
                runtime.status = NoticeStatus::None;
                if runtime.valid_until.is_some_and(|end| now - end > 86400) {
                    runtime.valid_until = None;
                }
            }
            if notice.is_some() {
                apply_notice(ledger, &mut notice, now);
            }
            runtime.notice = notice;
            if source_at.is_some_and(|at| at >= 0 && at <= now + 120) {
                runtime.source_updated_at = source_at;
            }
        }
    }
    runtime.checked_at = Some(now);
    *runtime != previous
}
pub fn extras(
    directory: &Path,
    pace: &crate::pulse_pace::PaceSnapshot,
    now: DateTime<Utc>,
) -> CoachExtras {
    let (notice, notice_state) = {
        let runtime = NOTICE_RUNTIME
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let state = runtime.state(now.timestamp());
        let notice = if state.status == NoticeStatus::Active {
            runtime.notice.clone()
        } else {
            None
        };
        (notice, state)
    };
    let mut output = CoachExtras {
        observed_window: None,
        observation_timezone: None,
        daily_observations: vec![],
        reset_notice: notice,
        notice_state,
    };
    let Some(identity) = scope_identity(directory) else {
        return output;
    };
    let ledger = read_ledger(directory);
    if ledger.identity_hash.as_deref() != Some(&identity) {
        return output;
    }
    let selected = pace
        .windows
        .iter()
        .filter_map(|window| {
            if ["stale", "expired", "unavailable"].contains(&window.state.as_str()) {
                return None;
            }
            let minutes = window.window_minutes.filter(|minutes| *minutes > 0)?;
            let reset = timestamp(window.resets_at.as_deref()?)?;
            let left = reset - now.timestamp();
            if left <= 0 {
                return None;
            }
            Some((
                window,
                minutes,
                reset,
                window.remaining_percent?
                    / (left as f64 / (minutes as f64 * 60.0) * 100.0).min(100.0),
            ))
        })
        .min_by(|left, right| left.3.total_cmp(&right.3));
    let Some((window, minutes, reset, _)) = selected else {
        return output;
    };
    let Some(cycle) = ledger.cycles.iter().find(|cycle| {
        cycle.kind == window.kind && cycle.window_minutes == minutes && cycle.resets_at == reset
    }) else {
        return output;
    };
    output.observed_window = Some(ObservedWindow {
        kind: cycle.kind.clone(),
        window_minutes: minutes,
        resets_at: iso(reset),
    });
    output.observation_timezone = Some(cycle.timezone.clone());
    output.daily_observations = daily(cycle, now.timestamp());
    output
}

#[tauri::command]
pub fn mark_pulse_notice_read(
    id: String,
    paths: tauri::State<'_, crate::pulse_desktop::PulsePaths>,
    app: tauri::AppHandle,
) -> Result<(), String> {
    let _guard = IO_LOCK.lock().map_err(|_| "Coach state is unavailable")?;
    let mut runtime = NOTICE_RUNTIME
        .lock()
        .map_err(|_| "Coach state is unavailable")?;
    let mut ledger = read_notice_ledger(&paths.data);
    let mut candidate = runtime.notice.clone();
    acknowledge(&mut candidate, &mut ledger, &id, Utc::now().timestamp())?;
    atomic_write(&paths.data, NOTICE_FILE, &ledger)?;
    runtime.notice = candidate;
    drop(runtime);
    drop(_guard);
    let _ = app.emit("pulse-pace-updated", ());
    Ok(())
}

fn acknowledge(
    active: &mut Option<ResetNotice>,
    ledger: &mut NoticeLedger,
    id: &str,
    now: i64,
) -> Result<(), String> {
    let notice = active
        .as_mut()
        .filter(|notice| notice.id == id && notice_current(notice, now))
        .ok_or("This reset notice is no longer current")?;
    let entry = ledger
        .seen
        .iter_mut()
        .find(|entry| entry.id == id)
        .ok_or("Reset notice state is unavailable")?;
    entry.read = true;
    notice.is_unread = false;
    Ok(())
}
pub fn start_worker(app: tauri::AppHandle) {
    std::thread::spawn(move || loop {
        if let Some(directory) = DIRECTORY.get() {
            if poll_notice_with(
                directory,
                offline(),
                || Utc::now().timestamp(),
                || crate::codex_forecast::fetch("en"),
            ) {
                let _ = app.emit("pulse-pace-updated", ());
            }
        }
        std::thread::sleep(Duration::from_secs(60));
    });
}

fn poll_notice_with(
    directory: &Path,
    is_offline: bool,
    completed_at: impl FnOnce() -> i64,
    fetch: impl FnOnce() -> Result<CodexQuotaForecastResponse, String>,
) -> bool {
    if is_offline {
        return false;
    }
    let result = fetch();
    refresh_notice(directory, result, completed_at())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::{CodexForecastAlert, CodexForecastPost, CodexLimitWindow};
    fn t() -> i64 {
        timestamp("2026-11-09T12:00:00Z").unwrap()
    }
    fn identity() -> String {
        "a".repeat(64)
    }
    fn quota(at: i64, used: f64) -> CodexLimitsResponse {
        CodexLimitsResponse {
            identity_revision: None,
            session: None,
            weekly: Some(CodexLimitWindow {
                used_percent: used,
                remaining_percent: 100.0 - used,
                window_minutes: Some(10080),
                resets_at: Some(iso(t() + 7 * 86400)),
            }),
            credits: None,
            credits_is_mock: false,
            reset_credits_available_count: None,
            reset_credits: None,
            updated_at: iso(at),
            source: "oauth".into(),
            account: None,
            membership_level: None,
            workspace_name: None,
            subscription_expires_at: None,
            subscription_will_renew: None,
        }
    }
    fn add(ledger: &mut Ledger, at: i64, used: f64) {
        observe_into(ledger, &identity(), &quota(at, used), at, chrono_tz::UTC);
    }
    fn folder() -> PathBuf {
        let path = std::env::temp_dir().join(format!("pulse-coach-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&path).unwrap();
        path
    }
    fn clean(path: &Path) {
        assert!(path.is_absolute() && path.starts_with(std::env::temp_dir()));
        for file in fs::read_dir(path).unwrap() {
            fs::remove_file(file.unwrap().path()).unwrap();
        }
        fs::remove_dir(path).unwrap();
    }
    fn forecast(now: i64) -> CodexQuotaForecastResponse {
        let source = "https://x.com/thsottiaux/status/1";
        let alert: CodexForecastAlert = serde_json::from_value(serde_json::json!({
            "id":"post-1","kind":"watch","state":"active","source_at":iso(now-60),"summary":"A public reset announcement",
            "url":source,"score":93,"window":{"start_at":iso(now+600),"end_at":iso(now+3600),"time_zone":"UTC"}
        })).unwrap();
        let post: CodexForecastPost = serde_json::from_value(serde_json::json!({
            "id":"post-1","text":"Public source text","url":source,"at":iso(now-60)
        }))
        .unwrap();
        CodexQuotaForecastResponse {
            updated_at: iso(now),
            last_reset_at: None,
            has_official_signal: true,
            latest_alert: Some(alert),
            recent_posts: None,
            evidence_posts: Some(vec![post]),
            evidence_stale: false,
            evidence_updated_at: Some(iso(now)),
        }
    }
    #[test]
    fn ledger_counts_only_observed_increment_and_preserves_unknown_calendar_days() {
        let mut ledger = empty_ledger();
        add(&mut ledger, t(), 40.0);
        add(&mut ledger, t() + 60, 41.0);
        add(&mut ledger, t() + 60, 41.0); // a shared in-flight response is not a second increment
        add(&mut ledger, t() - 60, 39.0);
        let days = daily(&ledger.cycles[0], t() + 60);
        let last = days.last().unwrap();
        assert_eq!(last.consumed_percent_points, Some(1.0));
        assert_eq!(last.covered_minutes, 1.0);
        assert!(last.partial);
        assert!(days[..days.len() - 1]
            .iter()
            .all(|day| day.consumed_percent_points.is_none() && day.covered_minutes == 0.0));
        assert!(valid_ledger(&ledger));
    }
    #[test]
    fn midnight_delta_is_not_divided_or_assigned_to_either_unknown_day() {
        let mut ledger = empty_ledger();
        let a = timestamp("2026-11-09T15:59:00Z").unwrap();
        let zone = chrono_tz::Asia::Shanghai;
        for (at, used) in [(a, 10.0), (a + 120, 13.0), (a + 180, 14.0)] {
            observe_into(&mut ledger, &identity(), &quota(at, used), at, zone);
        }
        let days = daily(&ledger.cycles[0], a + 180);
        assert_eq!(days[days.len() - 2].consumed_percent_points, None);
        assert_eq!(days.last().unwrap().consumed_percent_points, Some(1.0));
        assert_eq!(days.last().unwrap().covered_minutes, 1.0);
    }
    #[test]
    fn gaps_are_unobserved_and_counter_decrease_starts_a_new_scale() {
        let mut ledger = empty_ledger();
        for (at, used) in [
            (t(), 10.0),
            (t() + 60, 11.0),
            (t() + 661, 14.0),
            (t() + 721, 14.0),
        ] {
            add(&mut ledger, at, used);
        }
        let day = daily(&ledger.cycles[0], t() + 721).pop().unwrap();
        assert_eq!(day.consumed_percent_points, Some(1.0));
        assert_eq!(day.covered_minutes, 2.0);
        add(&mut ledger, t() + 780, 3.0);
        assert!(ledger.cycles[0].days.is_empty());
        add(&mut ledger, t() + 840, 4.0);
        let day = daily(&ledger.cycles[0], t() + 840).pop().unwrap();
        assert_eq!(day.consumed_percent_points, Some(1.0));
        assert_eq!(day.covered_minutes, 1.0);
    }
    #[test]
    fn identities_window_rules_and_timezone_never_share_cycle_totals() {
        for change in ["identity", "reset", "duration", "timezone"] {
            let mut ledger = empty_ledger();
            add(&mut ledger, t(), 10.0);
            add(&mut ledger, t() + 60, 11.0);
            let mut next = quota(t() + 120, 12.0);
            if change == "reset" {
                next.weekly.as_mut().unwrap().resets_at = Some(iso(t() + 8 * 86400));
            }
            if change == "duration" {
                next.weekly.as_mut().unwrap().window_minutes = Some(1440);
            }
            let selected_identity = if change == "identity" {
                "b".repeat(64)
            } else {
                identity()
            };
            observe_into(
                &mut ledger,
                &selected_identity,
                &next,
                t() + 120,
                if change == "timezone" {
                    chrono_tz::Asia::Shanghai
                } else {
                    chrono_tz::UTC
                },
            );
            assert!(ledger.cycles[0].days.is_empty(), "{change}");
        }
    }
    #[test]
    fn history_is_bounded_to_thirty_one_observed_days_without_filling_gaps() {
        let mut ledger = empty_ledger();
        for day in 0..36 {
            for (offset, increment) in [(0, 0.0), (60, 0.5)] {
                let at = t() + day * 86400 + offset;
                let mut next = quota(at, 10.0 + day as f64 + increment);
                next.weekly.as_mut().unwrap().window_minutes = Some(60 * 24 * 60);
                next.weekly.as_mut().unwrap().resets_at = Some(iso(t() + 60 * 86400));
                observe_into(&mut ledger, &identity(), &next, at, chrono_tz::UTC);
            }
        }
        assert_eq!(ledger.cycles[0].days.len(), 31);
        assert!(ledger.cycles[0].days.iter().all(|day| day.consumed == 0.5));
        assert!(valid_ledger(&ledger));
    }
    #[test]
    fn storage_is_atomic_bounded_and_old_missing_or_corrupt_data_is_unknown() {
        let path = folder();
        assert!(read_ledger(&path).cycles.is_empty());
        let mut ledger = empty_ledger();
        add(&mut ledger, t(), 10.0);
        add(&mut ledger, t() + 60, 11.0);
        atomic_write(&path, LEDGER_FILE, &ledger).unwrap();
        let bytes = fs::read(path.join(LEDGER_FILE)).unwrap();
        assert!(!String::from_utf8_lossy(&bytes).contains("access_token"));
        assert_eq!(read_ledger(&path).cycles[0].days[0].consumed, 1.0);
        fs::write(path.join(LEDGER_FILE), r#"{"schemaVersion":99}"#).unwrap();
        assert!(read_ledger(&path).cycles.is_empty());
        fs::write(path.join(LEDGER_FILE), vec![b' '; MAX_BYTES as usize + 1]).unwrap();
        assert!(read_ledger(&path).cycles.is_empty());
        clean(&path);
    }
    #[test]
    fn missing_profile_reads_and_unconfigured_observer_never_create_mcp_files() {
        let path =
            std::env::temp_dir().join(format!("pulse-coach-missing-{}", uuid::Uuid::new_v4()));
        assert!(read_ledger(&path).cycles.is_empty());
        assert!(read_notice_ledger(&path).seen.is_empty());
        let pace =
            crate::pulse_pace::read_snapshot(&path, DateTime::from_timestamp(t(), 0).unwrap());
        let value = extras(&path, &pace, DateTime::from_timestamp(t(), 0).unwrap());
        assert!(value.daily_observations.is_empty());
        assert!(!path.exists());
        assert!(DIRECTORY.get().is_none());
        observe(Some(&identity()), &quota(t(), 10.0));
        assert!(!path.exists());
    }
    #[test]
    fn valid_notice_is_explicitly_global_third_party_and_excludes_feed_text() {
        let data = forecast(t());
        let notice = eligible_notice(&data, t()).unwrap();
        assert_eq!(notice.scope, "global");
        assert_eq!(notice.verification, "third_party");
        let text = serde_json::to_string(&notice).unwrap();
        assert!(!text.contains("Public source text"));
        assert!(!text.contains("93%"));
        assert!(notice_current(&notice, t()));
        assert!(!notice_current(&notice, t() + NOTICE_AGE + 1));
    }
    #[test]
    fn previous_day_reset_keeps_the_active_deadline_announced_in_the_same_post() {
        let when = |value| timestamp(value).unwrap();
        let now = when("2026-12-03T01:31:00Z");
        let mut data = forecast(now);
        let alert: CodexForecastAlert = serde_json::from_value(serde_json::json!({
            "id":"post-1", "kind":"watch", "state":"active", "score":93,
            "source_at":"2026-12-02T04:44:12Z", "url":"https://x.com/thsottiaux/status/1",
            "summary":"The last reset has finished. Another is planned by the end of tomorrow.",
            "window":{"start_at":"2026-12-02T04:44:12Z", "end_at":"2026-12-03T07:59:59.999Z",
                "time_zone":"America/Los_Angeles", "target_kind":"deadline", "target_at":"2026-12-03T07:59:59.999Z"}
        })).unwrap();
        data.evidence_posts.as_mut().unwrap()[0].at = alert.source_at.clone().unwrap();
        data.latest_alert = Some(alert);
        data.last_reset_at = Some("2026-12-02T04:46:02Z".into());

        let notice =
            eligible_notice(&data, now).expect("the next local day still has an active deadline");
        assert_eq!(
            notice.end_at.as_deref(),
            Some(iso(when("2026-12-03T07:59:59Z")).as_str())
        );
        assert_eq!(
            (notice.scope.as_str(), notice.verification.as_str()),
            ("global", "third_party")
        );

        let mut invalid = data.clone();
        invalid
            .latest_alert
            .as_mut()
            .unwrap()
            .window
            .as_mut()
            .unwrap()
            .time_zone = Some("Unknown/Zone".into());
        assert!(eligible_notice(&invalid, now).is_none());
        let mut completed = data.clone();
        completed.latest_alert.as_mut().unwrap().confirmed_at = Some(iso(now));
        assert!(eligible_notice(&completed, now).is_none());
        let mut withdrawn = data.clone();
        withdrawn.latest_alert.as_mut().unwrap().state = Some("withdrawn".into());
        assert!(eligible_notice(&withdrawn, now).is_none());
        let expired = when("2026-12-03T08:00:00Z");
        let mut late = data.clone();
        late.updated_at = iso(expired);
        late.evidence_updated_at = Some(iso(expired));
        assert!(eligible_notice(&late, expired).is_none());

        data.last_reset_at = Some("2026-12-02T08:00:00Z".into());
        assert!(
            eligible_notice(&data, now).is_none(),
            "a reset on the target day retains the conservative filter"
        );
    }
    #[test]
    fn stale_completed_withdrawn_answered_and_unsupported_signals_are_not_notices() {
        for case in [
            "stale",
            "future",
            "withdrawn",
            "expired",
            "done",
            "confirmed",
            "answered",
            "score",
            "evidence",
            "context",
            "unsafe",
            "no_original",
            "no_signal",
        ] {
            let mut data = forecast(t());
            let alert = data.latest_alert.as_mut().unwrap();
            match case {
                "stale" => data.updated_at = iso(t() - 301),
                "future" => data.updated_at = iso(t() + 121),
                "withdrawn" => alert.state = Some("withdrawn".into()),
                "expired" => alert.window.as_mut().unwrap().end_at = Some(iso(t())),
                "done" => alert.pending = Some("done".into()),
                "confirmed" => alert.confirmed_at = Some(iso(t())),
                "answered" => data.last_reset_at = Some(iso(t())),
                "score" => alert.score = Some(50),
                "evidence" => data.evidence_stale = true,
                "context" => data.evidence_posts.as_mut().unwrap()[0].is_reply = true,
                "unsafe" => alert.url = Some("https://untrusted.example/reset".into()),
                "no_original" => data.evidence_posts = Some(vec![]),
                "no_signal" => data.has_official_signal = false,
                _ => unreachable!(),
            }
            assert!(eligible_notice(&data, t()).is_none(), "{case}");
        }
    }
    #[test]
    fn old_untimed_messages_do_not_become_new_and_future_timed_announcements_can_remain_valid() {
        let mut data = forecast(t());
        let alert = data.latest_alert.as_mut().unwrap();
        alert.source_at = Some(iso(t() - 2 * 86400));
        alert.score = Some(83);
        assert!(eligible_notice(&data, t()).is_some());
        data.latest_alert.as_mut().unwrap().window = None;
        assert!(eligible_notice(&data, t()).is_none());
        data.latest_alert.as_mut().unwrap().source_at = Some(iso(t() - 3600));
        assert!(eligible_notice(&data, t()).is_some());
    }
    #[test]
    fn notices_deduplicate_translations_and_tracking_but_material_updates_are_new() {
        let data = forecast(t());
        let original = eligible_notice(&data, t()).unwrap();
        let mut translated = data.clone();
        translated.latest_alert.as_mut().unwrap().summary =
            Some(" A public\n  reset announcement ".into());
        translated.latest_alert.as_mut().unwrap().localized_summary =
            Some("Translated public summary".into());
        translated.latest_alert.as_mut().unwrap().url =
            Some("https://x.com/thsottiaux/status/1?utm_source=test#fragment".into());
        assert_eq!(eligible_notice(&translated, t()).unwrap().id, original.id);
        translated
            .latest_alert
            .as_mut()
            .unwrap()
            .window
            .as_mut()
            .unwrap()
            .end_at = Some(iso(t() + 7200));
        assert_ne!(eligible_notice(&translated, t()).unwrap().id, original.id);
        let path = folder();
        let mut ledger = NoticeLedger {
            schema_version: 1,
            seen: vec![],
        };
        let mut current = Some(original.clone());
        apply_notice(&mut ledger, &mut current, t());
        assert!(current.as_ref().unwrap().is_unread);
        assert!(acknowledge(
            &mut current,
            &mut ledger,
            &original.id,
            t() + NOTICE_AGE + 1
        )
        .is_err());
        assert!(acknowledge(&mut current, &mut ledger, "old-id", t()).is_err());
        acknowledge(&mut current, &mut ledger, &original.id, t()).unwrap();
        atomic_write(&path, NOTICE_FILE, &ledger).unwrap();
        let text = fs::read_to_string(path.join(NOTICE_FILE)).unwrap();
        assert!(
            !text.contains("summary") && !text.contains("Public") && !text.contains("sourceUrl")
        );
        let mut ledger = read_notice_ledger(&path);
        let mut current = Some(original);
        apply_notice(&mut ledger, &mut current, t() + 60);
        assert!(!current.as_ref().unwrap().is_unread);
        assert!(acknowledge(
            &mut current,
            &mut ledger,
            &data.latest_alert.unwrap().id.unwrap(),
            t()
        )
        .is_err());
        let mut none = None;
        apply_notice(&mut ledger, &mut none, t() + 60);
        assert_eq!(ledger.seen.len(), 1);
        clean(&path);
    }
    #[test]
    fn offline_poll_does_not_fetch_create_files_or_reclassify_an_old_message() {
        let path = folder();
        assert!(!poll_notice_with(
            &path,
            true,
            || t(),
            || panic!("Offline must never request the network")
        ));
        assert_eq!(fs::read_dir(&path).unwrap().count(), 0);
        clean(&path);
    }
    #[test]
    fn notice_state_distinguishes_unknown_failed_empty_active_expired_and_old_results() {
        let path = folder();
        let mut runtime = NoticeRuntime::default();
        assert_eq!(runtime.state(t()).status, NoticeStatus::Unknown);
        refresh_notice_into(
            &path,
            &mut runtime,
            Err("Private upstream error must not cross the API".into()),
            t(),
        );
        assert_eq!(runtime.state(t()).status, NoticeStatus::Unavailable);
        assert_eq!(runtime.state(t() + 301).status, NoticeStatus::Stale);
        assert!(!serde_json::to_string(&runtime.state(t()))
            .unwrap()
            .contains("Private"));
        let mut empty = forecast(t() + 1);
        empty.latest_alert = None;
        empty.has_official_signal = false;
        empty.evidence_posts = None;
        empty.evidence_updated_at = None;
        refresh_notice_into(&path, &mut runtime, Ok(empty), t() + 1);
        assert_eq!(runtime.state(t() + 1).status, NoticeStatus::None);
        assert_eq!(runtime.state(t() + 302).status, NoticeStatus::Stale);
        refresh_notice_into(&path, &mut runtime, Ok(forecast(t() + 2)), t() + 2);
        assert_eq!(runtime.state(t() + 2).status, NoticeStatus::Active);
        assert_eq!(runtime.state(t() + 303).status, NoticeStatus::Stale);
        assert_eq!(runtime.state(t() + 3602).status, NoticeStatus::Expired);
        assert_eq!(runtime.state(t() + 3602).valid_until, Some(iso(t() + 3602)));
        // Runtime diagnostics are not a new persistent notification history.
        assert_eq!(
            NoticeRuntime::default().state(t() + 3602).status,
            NoticeStatus::Unknown
        );
        let text = fs::read_to_string(path.join(NOTICE_FILE)).unwrap();
        assert!(
            !text.contains("noticeState")
                && !text.contains("summary")
                && !text.contains("validUntil")
        );
        clean(&path);
    }
    #[test]
    fn source_freshness_and_untimed_validity_are_separate_from_check_completion_time() {
        let mut runtime = NoticeRuntime::default();
        let mut ledger = NoticeLedger {
            schema_version: 1,
            seen: vec![],
        };
        let mut timed = forecast(t());
        timed.updated_at = iso(t() - 301);
        update_notice_runtime(&mut runtime, Ok(timed), t(), &mut ledger);
        assert_eq!(runtime.state(t()).status, NoticeStatus::Stale);
        let mut untimed = forecast(t() + 1);
        untimed.latest_alert.as_mut().unwrap().window = None;
        untimed.latest_alert.as_mut().unwrap().score = Some(83);
        let expires = t() + 1 - 60 + 86400;
        update_notice_runtime(&mut runtime, Ok(untimed), t() + 1, &mut ledger);
        assert_eq!(runtime.state(t() + 1).status, NoticeStatus::Active);
        assert_eq!(runtime.state(t() + 1).checked_at, Some(iso(t() + 1)));
        assert_eq!(runtime.state(t() + 1).valid_until, Some(iso(expires)));
        assert_eq!(runtime.state(expires).status, NoticeStatus::Expired);
    }
    #[test]
    fn delayed_or_future_dated_source_data_cannot_revive_a_read_notice_or_poison_recovery() {
        let mut runtime = NoticeRuntime::default();
        let mut ledger = NoticeLedger {
            schema_version: 1,
            seen: vec![],
        };
        update_notice_runtime(&mut runtime, Ok(forecast(t())), t(), &mut ledger);
        let id = runtime.notice.as_ref().unwrap().id.clone();
        acknowledge(&mut runtime.notice, &mut ledger, &id, t()).unwrap();
        let read = runtime.clone();
        assert!(!update_notice_runtime(
            &mut runtime,
            Ok(forecast(t() - 1)),
            t() + 1,
            &mut ledger
        ));
        assert_eq!(runtime, read);
        assert!(!update_notice_runtime(
            &mut runtime,
            Err("late failure".into()),
            t() - 1,
            &mut ledger
        ));
        assert_eq!(runtime, read);
        let mut future = forecast(t() + 86400);
        future.latest_alert = None;
        update_notice_runtime(&mut runtime, Ok(future), t() + 2, &mut ledger);
        assert_eq!(runtime.state(t() + 2).status, NoticeStatus::Stale);
        assert_eq!(runtime.source_updated_at, Some(t()));
        let mut recovered = forecast(t());
        recovered.updated_at = iso(t() + 3);
        recovered.evidence_updated_at = Some(iso(t() + 3));
        update_notice_runtime(&mut runtime, Ok(recovered), t() + 3, &mut ledger);
        assert_eq!(runtime.state(t() + 3).status, NoticeStatus::Active);
        assert!(!runtime.notice.as_ref().unwrap().is_unread);
    }
    #[test]
    fn disappearance_is_not_claimed_as_withdrawal_and_errors_do_not_destroy_old_read_storage() {
        let path = folder();
        let mut runtime = NoticeRuntime::default();
        refresh_notice_into(&path, &mut runtime, Ok(forecast(t())), t());
        let id = runtime.notice.as_ref().unwrap().id.clone();
        let mut ledger = read_notice_ledger(&path);
        acknowledge(&mut runtime.notice, &mut ledger, &id, t()).unwrap();
        atomic_write(&path, NOTICE_FILE, &ledger).unwrap();
        let bytes = fs::read(path.join(NOTICE_FILE)).unwrap();
        refresh_notice_into(&path, &mut runtime, Err("private error".into()), t() + 1);
        assert_eq!(runtime.state(t() + 1).status, NoticeStatus::Unavailable);
        assert_eq!(fs::read(path.join(NOTICE_FILE)).unwrap(), bytes);
        let mut absent = forecast(t() + 2);
        absent.latest_alert = None;
        absent.has_official_signal = false;
        refresh_notice_into(&path, &mut runtime, Ok(absent), t() + 2);
        assert_eq!(runtime.state(t() + 2).status, NoticeStatus::None);
        assert_eq!(fs::read(path.join(NOTICE_FILE)).unwrap(), bytes);
        // A known prior expiry may be explained, without claiming the personal quota reset.
        let mut past = forecast(t() + 3601);
        past.latest_alert = None;
        past.has_official_signal = false;
        refresh_notice_into(&path, &mut runtime, Ok(past), t() + 3601);
        assert_eq!(runtime.state(t() + 3601).status, NoticeStatus::Expired);
        // No failed fetch repairs/truncates an unreadable old ledger.
        fs::write(path.join(NOTICE_FILE), b"bad old JSON").unwrap();
        refresh_notice_into(
            &path,
            &mut runtime,
            Err("network failed".into()),
            t() + 3602,
        );
        assert_eq!(fs::read(path.join(NOTICE_FILE)).unwrap(), b"bad old JSON");
        refresh_notice_into(&path, &mut runtime, Ok(forecast(t() + 3603)), t() + 3603);
        assert_eq!(read_notice_ledger(&path).seen.len(), 1);
        assert_eq!(read_notice_ledger(&path).schema_version, 1);
        clean(&path);
    }
    #[test]
    fn notice_poll_dates_the_result_after_fetch_and_failed_reads_create_no_ledger() {
        use std::cell::RefCell;
        let path = folder();
        let calls = RefCell::new(Vec::new());
        poll_notice_with(
            &path,
            false,
            || {
                calls.borrow_mut().push("clock");
                t() + 10
            },
            || {
                calls.borrow_mut().push("fetch");
                Err("unavailable".into())
            },
        );
        assert_eq!(*calls.borrow(), ["fetch", "clock"]);
        assert_eq!(fs::read_dir(&path).unwrap().count(), 0);
        clean(&path);
    }
    #[test]
    fn presentation_requires_the_same_identity_and_exact_current_window() {
        let path = folder();
        let mut ledger = empty_ledger();
        let zone = chrono_tz::America::New_York;
        observe_into(&mut ledger, &identity(), &quota(t(), 20.0), t(), zone);
        observe_into(
            &mut ledger,
            &identity(),
            &quota(t() + 60, 21.0),
            t() + 60,
            zone,
        );
        atomic_write(&path, LEDGER_FILE, &ledger).unwrap();
        let quota = serde_json::json!({"schemaVersion":1,"identityHash":identity(),"updatedAt":t()+60,"failed":false,"reason":null,
            "windows":[{"kind":"weekly","windowMinutes":10080,"resetsAt":t()+7*86400,
                "points":[{"at":t(),"used":20},{"at":t()+60,"used":21}]}]});
        fs::write(
            path.join("quota-pace.json"),
            serde_json::to_vec(&quota).unwrap(),
        )
        .unwrap();
        let now = DateTime::from_timestamp(t() + 60, 0).unwrap();
        let pace = crate::pulse_pace::read_snapshot(&path, now);
        let output = extras(&path, &pace, now);
        assert_eq!(output.observed_window.as_ref().unwrap().kind, "weekly");
        assert_eq!(
            output.observation_timezone.as_deref(),
            Some("America/New_York")
        );
        assert_eq!(
            output
                .daily_observations
                .last()
                .unwrap()
                .consumed_percent_points,
            Some(1.0)
        );
        let serialized = serde_json::to_string(&output).unwrap();
        assert!(serialized.contains("\"observationTimezone\":\"America/New_York\""));
        assert!(!serialized.contains("identityHash") && !serialized.contains(&identity()));
        ledger.identity_hash = Some("b".repeat(64));
        atomic_write(&path, LEDGER_FILE, &ledger).unwrap();
        let other_identity = extras(&path, &pace, now);
        assert!(other_identity.observed_window.is_none());
        assert!(other_identity.observation_timezone.is_none());
        ledger.identity_hash = Some(identity());
        ledger.cycles[0].resets_at += 3600;
        atomic_write(&path, LEDGER_FILE, &ledger).unwrap();
        let other_reset = extras(&path, &pace, now);
        assert!(other_reset.daily_observations.is_empty());
        assert!(other_reset.observation_timezone.is_none());
        clean(&path);
    }
}

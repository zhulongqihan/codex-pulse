import { getLanguage, type Language } from "./languages";

const en = {
  quotaShort: "Quota", refreshQueued: "Refresh scheduled in {seconds}s", refreshWaiting: "Refresh scheduled", refreshing: "Refreshing account readings",
  idleHeadline: "Quota reading unchanged", slowHeadline: "Quota change too small to predict", nextReset: "Next quota reset", resetUnknown: "Reset time not returned", resetPending: "Reset time reached; awaiting a new reading", resetDays: "{days}d {hours}h", resetHours: "{hours}h {minutes}m", resetMinutes: "{minutes}m", sessionMissing: "Short-window quota was not returned", weeklyMissing: "Weekly quota was not returned", tokensUnknown: "Today’s local token total is unavailable", todayLocalTokens: "Today’s local tokens: {tokens}",
  sourceStale: "Awaiting update", measured: "Observed", projected: "Projected", title: "Usage rhythm", estimate: "Estimated from recent account observations", about: "About", hours: "hours", minutes: "minutes",
  sampling: "Sampling", unavailable: "No data", stale: "Refresh needed", expired: "Window ended", idle: "Reading unchanged", slow: "Small change", exhausted: "At limit", resetFirst: "Reset first",
  samplingDetail: "Collecting fresh observations in the same quota window before estimating.", unavailableDetail: "Account capacity is unavailable. Check the connection in the workspace.", staleDetail: "The last reading is out of date. Refresh to check the current window.", expiredDetail: "Waiting for the new window, then sampling its usage again.", idleDetail: "The quota reading is unchanged, which does not mean no usage occurred. No forecast yet.", slowDetail: "The quota change is too small to predict; usage may still have occurred.", exhaustedDetail: "The observed window has no remaining capacity.",
  before: "May reach the limit before reset", near: "Estimate overlaps the reset", after: "Reset is expected before the limit", unknownRisk: "Reset comparison unavailable",
  now: "Now", limit: "Estimated limit", reset: "Window reset", observed: "{minutes} min observed · {points} percentage points used", samples: "{count} readings · {minutes} min span",
  local: "Local token sources", projects: "Projects", models: "Models", sourceNote: "Local tokens do not attribute account quota.", noSources: "Project/model breakdown unavailable", official: "Official remaining", updated: "Updated {time}", never: "No reading yet", refresh: "Refresh account readings", close: "Close usage rhythm", details: "View usage details", scope: "Estimate applies to this window; other limits may apply.",
  failed: "Could not refresh. The last reading is retained.", actionFailed: "Could not open the workspace. Please retry.", open: "Open usage rhythm", windowHours: "{n}-hour window", windowDays: "{n}-day window", windowMinutes: "{n}-minute window", windowUnknown: "Quota window",
  settingTitle: "Codex title-bar companion", settingDescription: "View remaining quota, personal reset time and pace guidance beside Codex.", settingLabel: "Show the title-bar companion", settingNote: "Shown while Pulse is running and a supported Codex window is in front. Opening Codex does not launch Pulse.", manageStartup: "Manage login startup", saveFailed: "Could not save this setting. Please retry.", demo: "Synthetic demo", noEstimate: "No reliable estimate yet",
};
export type PaceCopyKey = keyof typeof en;
const messages: Record<Language, Record<PaceCopyKey, string>> = {
  en,
  zh: {
    quotaShort: "额度", refreshQueued: "已安排，{seconds} 秒后刷新", refreshWaiting: "已安排，等待刷新", refreshing: "正在刷新账号读数",
    idleHeadline: "额度读数未变化", slowHeadline: "额度变化不足以预测", nextReset: "距下次额度重置", resetUnknown: "未返回重置时间", resetPending: "已到给定重置时间，等待新读数", resetDays: "{days}天{hours}小时", resetHours: "{hours}小时{minutes}分钟", resetMinutes: "{minutes}分钟", sessionMissing: "未返回短周期额度", weeklyMissing: "未返回周额度", tokensUnknown: "今日本机 Token 总量未知", todayLocalTokens: "今日本机 Token：{tokens}",
    sourceStale: "待更新", measured: "实测", projected: "预测", title: "使用节奏", estimate: "按近期账号观测估算", about: "约", hours: "小时", minutes: "分钟",
    sampling: "采样中", unavailable: "暂无数据", stale: "待刷新", expired: "窗口已到期", idle: "读数未变", slow: "变化不足", exhausted: "已触顶", resetFirst: "预计先重置",
    samplingDetail: "正在积累同一额度窗口的新鲜连续读数，再给出估算。", unavailableDetail: "账号额度暂不可用，可在主窗查看连接状态。", staleDetail: "上次读数已过期，请刷新确认当前窗口。", expiredDetail: "等待新窗口读数，重新采样后再估算。", idleDetail: "额度读数未变化，不代表没有使用；暂不预测触顶时间。", slowDetail: "额度变化不足以预测，不代表没有使用。", exhaustedDetail: "当前观测窗口已无剩余额度。",
    before: "可能早于重置触顶", near: "估算区间与重置时间接近", after: "按近期节奏，预计先重置", unknownRisk: "暂无可比较的重置时间",
    now: "现在", limit: "预计触顶", reset: "本次重置", observed: "近 {minutes} 分钟消耗 {points} 个百分点", samples: "{count} 次读数 · 跨度 {minutes} 分钟",
    local: "今日本机 Token 来源", projects: "项目", models: "模型", sourceNote: "本机 Token 统计，不等于账号额度归因。", noSources: "未获取项目／模型明细", official: "官方余量", updated: "更新于 {time}", never: "暂无读数", refresh: "刷新账号读数", close: "关闭使用节奏", details: "查看消耗详情", scope: "估算仅针对该窗口，其他额度仍可能限制使用。",
    failed: "刷新失败，保留最近读数。", actionFailed: "无法打开工作台，请重试。", open: "打开使用节奏", windowHours: "{n} 小时窗口", windowDays: "{n} 天窗口", windowMinutes: "{n} 分钟窗口", windowUnknown: "额度窗口",
    settingTitle: "Codex 右上角用量伴侣", settingDescription: "在 Codex 旁查看剩余额度、个人重置时间与配速建议。", settingLabel: "显示右上角提示", settingNote: "仅在 Pulse 运行且支持的 Codex 窗口位于前台时显示；打开 Codex 不会自动启动 Pulse。", manageStartup: "管理登录启动", saveFailed: "设置保存失败，请重试。", demo: "合成演示", noEstimate: "暂无可靠估算",
  },
  "zh-Hant": {
    quotaShort: "額度", refreshQueued: "已排程，{seconds} 秒後更新", refreshWaiting: "已排程，等待更新", refreshing: "正在更新帳號讀數",
    idleHeadline: "額度讀數未變化", slowHeadline: "額度變化不足以預測", nextReset: "距下次額度重置", resetUnknown: "未傳回重置時間", resetPending: "已到指定重置時間，等待新讀數", resetDays: "{days}天{hours}小時", resetHours: "{hours}小時{minutes}分鐘", resetMinutes: "{minutes}分鐘", sessionMissing: "未傳回短週期額度", weeklyMissing: "未傳回每週額度", tokensUnknown: "今日本機 Token 總量未知", todayLocalTokens: "今日本機 Token：{tokens}",
    sourceStale: "待更新", measured: "實測", projected: "預測", title: "使用節奏", estimate: "依近期帳號觀測估算", about: "約", hours: "小時", minutes: "分鐘",
    sampling: "取樣中", unavailable: "暫無資料", stale: "待更新", expired: "視窗已到期", idle: "讀數未變", slow: "變化不足", exhausted: "已達上限", resetFirst: "預計先重置",
    samplingDetail: "正在累積同一額度視窗的新鮮連續讀數，再提供估算。", unavailableDetail: "帳號額度暫不可用，可在主視窗查看連線狀態。", staleDetail: "上次讀數已過期，請更新以確認目前視窗。", expiredDetail: "等待新視窗讀數，重新取樣後再估算。", idleDetail: "額度讀數未變化，不代表沒有使用；暫不預測觸頂時間。", slowDetail: "額度變化不足以預測，不代表沒有使用。", exhaustedDetail: "目前觀測視窗已無剩餘額度。",
    before: "可能早於重置達上限", near: "估算區間與重置時間接近", after: "依近期節奏，預計先重置", unknownRisk: "暫無可比較的重置時間",
    now: "現在", limit: "預計達上限", reset: "本次重置", observed: "近 {minutes} 分鐘消耗 {points} 個百分點", samples: "{count} 次讀數 · 跨度 {minutes} 分鐘",
    local: "今日本機 Token 來源", projects: "專案", models: "模型", sourceNote: "本機 Token 統計，不等於帳號額度歸因。", noSources: "未取得專案／模型明細", official: "官方餘量", updated: "更新於 {time}", never: "暫無讀數", refresh: "更新帳號讀數", close: "關閉使用節奏", details: "查看消耗詳情", scope: "估算僅適用此視窗，其他額度仍可能限制使用。",
    failed: "更新失敗，保留最近讀數。", actionFailed: "無法開啟工作台，請重試。", open: "開啟使用節奏", windowHours: "{n} 小時視窗", windowDays: "{n} 天視窗", windowMinutes: "{n} 分鐘視窗", windowUnknown: "額度視窗",
    settingTitle: "Codex 右上角用量伴侶", settingDescription: "在 Codex 旁查看剩餘額度、個人重置時間與配速建議。", settingLabel: "顯示右上角提示", settingNote: "僅在 Pulse 執行且支援的 Codex 視窗位於前景時顯示；開啟 Codex 不會自動啟動 Pulse。", manageStartup: "管理登入啟動", saveFailed: "設定儲存失敗，請重試。", demo: "合成示範", noEstimate: "暫無可靠估算",
  },
  ja: {
    quotaShort: "上限", refreshQueued: "{seconds} 秒後の更新を予約済み", refreshWaiting: "更新を予約済み", refreshing: "アカウント観測を更新中",
    idleHeadline: "上限の観測値は未変化", slowHeadline: "変化が小さく予測できません", nextReset: "次の上限リセットまで", resetUnknown: "リセット時刻は未取得", resetPending: "指定時刻を経過。新しい観測を待機中", resetDays: "{days}日{hours}時間", resetHours: "{hours}時間{minutes}分", resetMinutes: "{minutes}分", sessionMissing: "短期間の上限は返されていません", weeklyMissing: "週間上限は返されていません", tokensUnknown: "今日のローカルトークン合計は不明", todayLocalTokens: "今日のローカルトークン：{tokens}",
    sourceStale: "更新待ち", measured: "実測", projected: "予測", title: "使用ペース", estimate: "最近のアカウント観測から推定", about: "約", hours: "時間", minutes: "分",
    sampling: "観測中", unavailable: "データなし", stale: "要更新", expired: "期間終了", idle: "観測値は同じ", slow: "変化不足", exhausted: "上限到達", resetFirst: "リセット先行",
    samplingDetail: "同じ上限期間の新しい連続観測を集めてから推定します。", unavailableDetail: "アカウント上限を取得できません。メイン画面で接続をご確認ください。", staleDetail: "前回の観測が古くなっています。更新してください。", expiredDetail: "新しい期間の観測を待ち、改めて推定します。", idleDetail: "上限の観測値は未変化です。未使用という意味ではなく、予測はまだできません。", slowDetail: "予測には変化が不足しています。使用されていないという意味ではありません。", exhaustedDetail: "観測した期間の残量がありません。",
    before: "リセット前に上限に達する可能性", near: "推定幅とリセット時刻が近接", after: "最近のペースではリセットが先行", unknownRisk: "リセットとの比較はできません",
    now: "現在", limit: "推定上限", reset: "リセット", observed: "過去 {minutes} 分に {points} ポイント消費", samples: "{count} 回の観測 · {minutes} 分間",
    local: "今日のローカルトークン内訳", projects: "プロジェクト", models: "モデル", sourceNote: "ローカルトークンはアカウント上限の内訳ではありません。", noSources: "プロジェクト・モデル別の内訳は未取得", official: "公式残量", updated: "更新 {time}", never: "観測なし", refresh: "アカウント観測を更新", close: "使用ペースを閉じる", details: "使用量の詳細", scope: "この期間のみの推定です。他の上限が適用される場合があります。",
    failed: "更新できません。前回の観測を表示します。", actionFailed: "メイン画面を開けません。再試行してください。", open: "使用ペースを開く", windowHours: "{n} 時間の期間", windowDays: "{n} 日間の期間", windowMinutes: "{n} 分間の期間", windowUnknown: "上限期間",
    settingTitle: "Codex タイトルバー伴侶", settingDescription: "Codex の横で残りの上限、個人のリセット時刻、消費ペースを確認できます。", settingLabel: "右上のヒントを表示", settingNote: "Pulse の実行中、対応する Codex ウィンドウが前面のときに表示されます。Codex を開いても Pulse は起動しません。", manageStartup: "サインイン時の起動を管理", saveFailed: "設定を保存できません。再試行してください。", demo: "合成デモ", noEstimate: "推定の準備中",
  },
  ko: {
    quotaShort: "한도", refreshQueued: "{seconds}초 후 갱신 예약됨", refreshWaiting: "갱신 예약됨", refreshing: "계정 관측 갱신 중",
    idleHeadline: "한도 관측값이 변하지 않음", slowHeadline: "예측하기에 한도 변화가 부족함", nextReset: "다음 한도 초기화까지", resetUnknown: "초기화 시간이 반환되지 않음", resetPending: "지정 시간이 지남. 새 관측 대기 중", resetDays: "{days}일 {hours}시간", resetHours: "{hours}시간 {minutes}분", resetMinutes: "{minutes}분", sessionMissing: "단기 한도가 반환되지 않았습니다", weeklyMissing: "주간 한도가 반환되지 않았습니다", tokensUnknown: "오늘 로컬 토큰 합계는 알 수 없음", todayLocalTokens: "오늘 로컬 토큰: {tokens}",
    sourceStale: "갱신 대기", measured: "실측", projected: "예측", title: "사용 속도", estimate: "최근 계정 관측으로 추정", about: "약", hours: "시간", minutes: "분",
    sampling: "수집 중", unavailable: "데이터 없음", stale: "갱신 필요", expired: "기간 종료", idle: "수치 그대로", slow: "변화 부족", exhausted: "한도 도달", resetFirst: "초기화 먼저",
    samplingDetail: "같은 한도 기간의 최신 연속 관측을 모은 뒤 추정합니다.", unavailableDetail: "계정 한도를 확인할 수 없습니다. 기본 창에서 연결 상태를 확인하세요.", staleDetail: "이전 관측이 오래되었습니다. 새로 고침하세요.", expiredDetail: "새 기간의 관측을 기다린 후 다시 추정합니다.", idleDetail: "한도 관측값이 그대로여도 사용하지 않았다는 뜻은 아닙니다. 아직 예측하지 않습니다.", slowDetail: "예측하기에 한도 변화가 작지만 사용은 있었을 수 있습니다.", exhaustedDetail: "관측한 기간의 남은 한도가 없습니다.",
    before: "초기화 전에 한도에 도달할 수 있음", near: "추정 범위가 초기화 시점과 겹침", after: "최근 속도에서는 초기화가 먼저", unknownRisk: "초기화 시점을 비교할 수 없음",
    now: "지금", limit: "추정 한도", reset: "초기화", observed: "최근 {minutes}분에 {points}퍼센트포인트 소비", samples: "관측 {count}회 · {minutes}분",
    local: "오늘 로컬 토큰 출처", projects: "프로젝트", models: "모델", sourceNote: "로컬 토큰 비율은 계정 한도 소비 비율이 아닙니다.", noSources: "프로젝트·모델별 내역을 받지 못함", official: "공식 잔여량", updated: "업데이트 {time}", never: "관측 없음", refresh: "계정 관측 새로 고침", close: "사용 속도 닫기", details: "소비 상세 보기", scope: "이 기간에 대한 추정입니다. 다른 한도가 적용될 수 있습니다.",
    failed: "갱신하지 못했습니다. 이전 관측을 유지합니다.", actionFailed: "기본 창을 열지 못했습니다. 다시 시도하세요.", open: "사용 속도 열기", windowHours: "{n}시간 기간", windowDays: "{n}일 기간", windowMinutes: "{n}분 기간", windowUnknown: "한도 기간",
    settingTitle: "Codex 제목 표시줄 도우미", settingDescription: "Codex 옆에서 남은 한도, 개인 초기화 시간과 소비 페이스를 확인합니다.", settingLabel: "오른쪽 위 표시 사용", settingNote: "Pulse가 실행 중이고 지원되는 Codex 창이 앞에 있을 때 표시됩니다. Codex를 열어도 Pulse가 시작되지는 않습니다.", manageStartup: "로그인 시작 설정 관리", saveFailed: "설정을 저장하지 못했습니다. 다시 시도하세요.", demo: "합성 데모", noEstimate: "추정 준비 중",
  },
  de: {
    quotaShort: "Limit", refreshQueued: "Aktualisierung in {seconds}s geplant", refreshWaiting: "Aktualisierung eingeplant", refreshing: "Kontomessung wird aktualisiert",
    idleHeadline: "Kontingentwert unverändert", slowHeadline: "Zu wenig Änderung für eine Prognose", nextReset: "Bis zum nächsten Reset", resetUnknown: "Reset-Zeit nicht übermittelt", resetPending: "Reset-Zeit erreicht; neue Messung abwarten", resetDays: "{days} T. {hours} Std.", resetHours: "{hours} Std. {minutes} Min.", resetMinutes: "{minutes} Min.", sessionMissing: "Kurzzeitkontingent nicht übermittelt", weeklyMissing: "Wochenkontingent nicht übermittelt", tokensUnknown: "Heutige lokale Token-Summe unbekannt", todayLocalTokens: "Heutige lokale Tokens: {tokens}",
    sourceStale: "Update ausstehend", measured: "Gemessen", projected: "Prognose", title: "Nutzungstempo", estimate: "Aus aktuellen Konto-Beobachtungen geschätzt", about: "Etwa", hours: "Stunden", minutes: "Minuten",
    sampling: "Sammelt", unavailable: "Keine Daten", stale: "Veraltet", expired: "Abgelaufen", idle: "Wert gleich", slow: "Wenig Änderung", exhausted: "Am Limit", resetFirst: "Reset zuerst",
    samplingDetail: "Neue aufeinanderfolgende Beobachtungen desselben Kontingentfensters werden gesammelt.", unavailableDetail: "Kontingent nicht verfügbar. Verbindung im Hauptfenster prüfen.", staleDetail: "Die letzte Beobachtung ist veraltet. Bitte aktualisieren.", expiredDetail: "Auf das neue Fenster warten und dessen Verbrauch erneut beobachten.", idleDetail: "Der Kontingentwert ist gleich. Das bedeutet nicht, dass nichts genutzt wurde; noch keine Prognose.", slowDetail: "Zu wenig Kontingentänderung für eine Prognose; Nutzung kann dennoch stattgefunden haben.", exhaustedDetail: "Das beobachtete Fenster hat kein Kontingent mehr.",
    before: "Limit möglicherweise vor dem Reset", near: "Schätzung überschneidet sich mit dem Reset", after: "Reset bei aktuellem Tempo voraussichtlich zuerst", unknownRisk: "Reset-Vergleich nicht verfügbar",
    now: "Jetzt", limit: "Geschätztes Limit", reset: "Fenster-Reset", observed: "{points} Prozentpunkte in {minutes} Min. verbraucht", samples: "{count} Messungen · {minutes} Min. Zeitraum",
    local: "Heutige lokale Token-Quellen", projects: "Projekte", models: "Modelle", sourceNote: "Lokale Tokens erklären keine Kontingentanteile des Kontos.", noSources: "Projekt-/Modellaufschlüsselung fehlt", official: "Offiziell verbleibend", updated: "Stand {time}", never: "Noch keine Messung", refresh: "Konto-Beobachtungen aktualisieren", close: "Nutzungstempo schließen", details: "Verbrauchsdetails", scope: "Die Schätzung gilt nur für dieses Fenster; weitere Limits können gelten.",
    failed: "Aktualisierung fehlgeschlagen. Letzte Messung bleibt sichtbar.", actionFailed: "Hauptfenster konnte nicht geöffnet werden. Erneut versuchen.", open: "Nutzungstempo öffnen", windowHours: "{n}-Stunden-Fenster", windowDays: "{n}-Tage-Fenster", windowMinutes: "{n}-Minuten-Fenster", windowUnknown: "Kontingentfenster",
    settingTitle: "Codex-Titelleistenbegleiter", settingDescription: "Restkontingent, persönliche Reset-Zeit und Tempo-Hinweise neben Codex anzeigen.", settingLabel: "Begleiter oben rechts anzeigen", settingNote: "Wird angezeigt, wenn Pulse läuft und ein unterstütztes Codex-Fenster im Vordergrund ist. Das Öffnen von Codex startet Pulse nicht.", manageStartup: "Anmeldestart verwalten", saveFailed: "Einstellung konnte nicht gespeichert werden. Bitte erneut versuchen.", demo: "Synthetische Demo", noEstimate: "Noch keine verlässliche Schätzung",
  },
};
export function paceCopy(language: string, key: PaceCopyKey, values?: Record<string, string | number>): string {
  let text = messages[getLanguage(language)][key];
  if (values) for (const [name, value] of Object.entries(values)) text = text.replaceAll(`{${name}}`, String(value));
  return text;
}

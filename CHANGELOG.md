# Changelog / 版本记录

User-facing changes are grouped by release, following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). See [VERSIONING.md](VERSIONING.md) for version and compatibility rules.

## [Unreleased]

## [0.16.1] - 2026-12-26

### Fixed / 修复

- 自动扫描、手动刷新统计和项目重扫逐行解析普通和压缩日志，降低长会话更新时的内存峰值。
- Automatic scans, manual usage refreshes and project rescans now stream plain and compressed logs to reduce peak memory use for long sessions.

[完整中英说明 / Full release notes](docs/releases/v0.16.1.md)

## [0.16.0] - 2026-12-26

### Added / 新增

- 悬浮窗收起或展开时均可刷新本机统计。显示上次成功刷新时间、待刷新提示和失败重试，区分本机用量和账号额度。
- Refresh local usage from the collapsed or expanded widget. Check the last successful scan, see when an update is due and retry failed scans independently of account quota.

[完整中英说明 / Full release notes](docs/releases/v0.16.0.md)

## [0.15.1] - 2026-12-23

### Fixed / 修复

- 修复 Codex 标题栏“本轮配速”弹窗漏显本机型号和推理强度的问题。点击读数可跟踪对应会话。
- The Codex title-bar pace popup now shows the same model and reasoning effort as the desktop widget. Select the reading to track that thread.

[完整中英说明 / Full release notes](docs/releases/v0.15.1.md)

## [0.15.0] - 2026-12-23

### Added / 新增

- 模型监控与逐轮回放依据，可按线程查看型号、推理强度、切换和路由。悬浮窗可快速查看，应用内差异提醒可选。
- 支持脱敏回执核对、手动行为探题、重复采样对照和本地 JSON 摘要。日常监控不发模型请求。
- Follow thread-level model IDs, reasoning effort, switches and routes in the monitor, widget and replay. Opt in to in-app mismatch alerts.
- Compare redacted receipt metadata and manual behavior probes, including repeated choices and JSON summaries. Monitoring sends no model requests.

[完整中英说明 / Full release notes](docs/releases/v0.15.0.md)

## [0.14.14] - 2026-12-03

### Fixed / 修复

- Keep a public reset notice for a later deadline when the same post also confirms the previous reset.
- 修复同一条公告确认上一轮重置并预告下一轮时，仍有效的重置预告被误隐藏的问题。

[完整中英说明 / Full release notes](docs/releases/v0.14.14.md)

## [0.14.13] - 2026-11-28

### Fixed / 修复

- Run manual quota refreshes immediately during the normal background interval, and wait if the server is rate limiting.
- 配额手动刷新立即执行。后台采样间隔独立计算，服务端限流时继续显示等待状态。

[完整中英说明 / Full release notes](docs/releases/v0.14.13.md)

## [0.14.12] - 2026-11-28

### Fixed / 修复

- Accept pace refresh clicks during the cooldown, show when the refresh is scheduled, and combine repeat clicks with the pending check.
- 配速刷新在冷却期间也能点击。Pulse 会显示等待时间、合并重复点击，并在可以查询时自动执行。

[完整中英说明 / Full release notes](docs/releases/v0.14.12.md)

## [0.14.11] - 2026-11-26

### Fixed / 修复

- Keep local usage, calendar dates and exports aligned during range failures and statistics time zone changes. Identify missing retention and API reference estimates in exported reports.
- 修复本机用量切换范围及统计时区后的日期与归档，并在摘要及导出中标明留存和 API 估价口径。
- Keep keyboard focus in the custom date dialog and show official quota details beside the selected row. Explain which quota windows the export includes.
- 修复自定义日期焦点，在官方额度的日期行旁显示明细，并说明报表包含的额度窗口。
- Improve compact Paper and Meter layouts, sidebar keyboard navigation, widget labels and action feedback.
- 调整纸册与刻度的窄窗布局、侧栏键盘导航、悬浮窗标签和操作反馈。

[完整中英说明 / Full release notes](docs/releases/v0.14.11.md)

## [0.14.10] - 2026-11-26

### Fixed / 修复

- Show full date labels at the edges of the Paper official quota chart and keep the reading position when resizing the window.
- 纸册官方额度图只显示完整日期，调整窗口大小时保留正在查看的位置。
- Align date labels with the columns for short ranges in the Paper local usage overview.
- 纸册本机用量图在短时段把日期对齐到相应柱子。
- Keep Tab and Shift+Tab on the intended controls in fullscreen charts.
- 修复全屏图的 Tab 和 Shift+Tab 焦点顺序。

[完整中英说明 / Full release notes](docs/releases/v0.14.10.md)

## [0.14.9] - 2026-11-24

- Redraw the Paper usage overview and official quota chart with columns and light horizontal rules. Keep the quota scale visible while scrolling.
- 重绘纸册的本机完整概览与官方额度图，采用柱形和浅横线，滚动额度图时固定左侧刻度。
- Give the official quota history's Excel and Markdown exports matching buttons.
- 统一官方额度记录的 Excel 和 Markdown 导出按钮。

[完整中英说明 / Full release notes](docs/releases/v0.14.9.md)

## [0.14.8] - 2026-11-24

### Fixed / 修复

- Keep the book spine visible between the controls and output on the optional Paper log tab.
- 修复纸册可选日志页底板遮住书脊的问题，控件与日志输出沿左右书页排列。

[完整中英说明 / Full release notes](docs/releases/v0.14.8.md)

## [0.14.7] - 2026-11-24

### Changed / 变更

- Align all Paper workspace tabs to the left and right pages, switch to one sheet in narrow or short windows, and open account details in a drawer.
- 纸册各标签页对齐左右书页，窄窗或矮窗切换单页。账号额度通过抽屉查看。
- Keep three readings in the Paper dashboard pacing tooltip, retire the extra pacing evidence section, and collapse reset forecasts by default.
- 纸册仪表盘配速提示保留用量与时间进度、重置时间和最近更新时间，移除配速依据，默认折叠重置预告。

[完整中英说明 / Full release notes](docs/releases/v0.14.7.md)

## [0.14.6] - 2026-11-24

### Fixed / 修复

- Simplify the title-bar pacing panel by removing the two depletion warnings and the quota-window breakdown. Show a static retry timer during cooldown and keep the refresh icon still.
- 精简标题栏配速浮窗，移除两处用尽提醒及额度窗口明细。刷新冷却只显示静态提示和倒计时，刷新图标保持静止。

[完整中英说明 / Full release notes](docs/releases/v0.14.6.md)

## [0.14.5] - 2026-11-23

### Fixed / 修复

- Keep the last quota-used percentage and the current cycle progress visible in the pacing hint when a refresh fails or the reading is stale and the same quota window is still active.
- 额度刷新失败或读数过期时，只要原额度窗口仍在进行，配速提示就会显示上次额度已用百分比和当前周期进度。

[完整中英说明 / Full release notes](docs/releases/v0.14.5.md)

## [0.14.4] - 2026-11-23

### Changed / 调整

- Show only the reset time, quota used alongside cycle progress, and the last notice check in the title-bar pacing panel's first information hint.
- 标题栏配速浮窗的第一个 ⓘ 只显示重置时间、额度已用与周期进度、最后检查时间。

[完整中英说明 / Full release notes](docs/releases/v0.14.4.md)

## [0.14.3] - 2026-11-22

### Changed / 调整

- Remove the daily observations table from pacing views and the Codex panel. Daily records remain available in Official quota history.
- 配速界面和 Codex 面板移除本轮每日观测表。逐日记录仍可从「官方额度记录」查看。
- Show supporting explanations on hover, keyboard focus or tap beside the relevant quota, cost and reference readings.
- 额度、费用及参考分配的补充说明改为读数旁的 ⓘ，悬停、键盘聚焦或点按即可查看。
- Reduce the dashboard and pacing details to key readings, concise errors and direct actions. Sync counts and report context are available on demand.
- 首页和配速详情精简为主要读数、简短异常提示和直接操作。同步计数和统计口径可以按需查看。

[完整中英说明 / Full release notes](docs/releases/v0.14.3.md)

## [0.14.2] - 2026-11-22

### Changed / 调整

- Open directly to account quota and today's local usage. Readings arrive independently, and local tokens take priority over the API cost estimate.
- 首页直接展示账号额度和今日本机用量。两项独立加载，本机 Token 优先于 API 参考成本。
- Open setup help only on request, distinguish the main destinations from detailed reports, and give primary readings more room in narrow windows.
- 使用帮助按需打开，导航区分常用入口与细分报表，窄窗为主要读数留出更多空间。

[完整中英说明 / Full release notes](docs/releases/v0.14.2.md)

## [0.14.1] - 2026-11-22

### Fixed / 修复

- Remove the bright Windows outline and extra Paper frame from the title-bar pacing panel, and style its scrollbar to match the panel.
- 去掉标题栏配速面板的 Windows 亮边和纸册重复边框，统一面板和滚动条的配色。

[完整中英说明 / Full release notes](docs/releases/v0.14.1.md)

## [0.14.0] - 2026-11-22

### Added / 新增

- Use tokens by default in Local usage. The optional local quota estimate shows observed 5-hour and 7-day changes and date coverage from retained session logs, including sessions retained after an account switch.
- 本机用量默认显示 Token。可选的本机额度估算使用留存会话日志，显示 5 小时和 7 天窗口的观测变化及日期覆盖。切换账号后，仍可查看同一数据源中保留的记录。

[完整中英说明 / Full release notes](docs/releases/v0.14.0.md)

## [0.13.4] - 2026-11-21

### Fixed / 修复

- Show how many days in the selected range had enough readings to calculate quota consumption for the selected window.
- 在额度消耗汇总旁显示所选日期中有多少天具备足够读数来计算该窗口的消耗。
- Explain how to view locally saved quota history from another account or data source.
- 本地保留其他账号或来源的额度历史时，提示如何查看对应记录。

[完整中英说明 / Full release notes](docs/releases/v0.13.4.md)

## [0.13.3] - 2026-11-21

### Fixed / 修复

- Rebalance the Paper dashboard across two pages, with quota, resets and pacing on the left and today's usage and analysis links on the right.
- 调整纸册仪表盘两页的内容分布，左页集中显示额度、重置与配速，右页呈现今日用量和分析入口。
- Open complete pacing details below both pages and use one continuous column in narrow windows.
- 完整配速详情在两页下方展开，窄窗使用可连续滚动的单列。

[完整中英说明 / Full release notes](docs/releases/v0.13.3.md)

## [0.13.2] - 2026-11-19

### Fixed / 修复

- Align Paper UI lettering across workspace views and dialogs, the attached pacing card, tray and Codex panel; remove inconsistent calligraphic and serif readings.
- 统一纸册工作台、弹层、标题栏配速卡、托盘和 Codex 面板的 UI 字体，修正文字与数值混用楷体和衬线体的问题。
- Coordinate page and settings headings and compact-surface type sizes while retaining backgrounds, other themes, existing records and preferences.
- 统一页面与设置标题层级和小窗字号，保留背景、其他主题、已有记录和偏好。

[完整中英说明 / Full release notes](docs/releases/v0.13.2.md)

## [0.13.1] - 2026-11-19

### Fixed / 修复

- Use consistent UI lettering for Paper dashboard labels, readings and navigation, with a closer size balance between numbers and supporting text.
- 统一纸册仪表盘标签、读数与导航的 UI 字体，缩小主数字与辅助文字的字号落差。
- Refine the matching widget's typography and spacing while retaining its compact/expanded views, status explanations and independent style selection.
- 调整配套悬浮窗的字体与间距，保留收起／展开、状态说明与独立外观选择。

[完整中英说明 / Full release notes](docs/releases/v0.13.1.md)

## [0.13.0] - 2026-11-18

### Added / 新增

- Add Paper to the workspace, with textured pages, horizontal tabs and matching desktop companion surfaces.
- 新增纸册外观，提供带纸纹的书册页面、横向纸签与配套桌面伴随界面。
- Set the floating widget to follow the main workspace or choose Clear, Meter or Paper independently. The Codex panel also supports Paper when following Pulse or when choosing a panel-only style.
- 悬浮窗默认跟随主窗，也可单独选择清爽、刻度或纸册。Codex 面板跟随 Pulse 或使用独立外观时均支持纸册。

[完整中英说明 / Full release notes](docs/releases/v0.13.0.md)

## [0.12.0] - 2026-11-15

### Added / 新增

- Retain daily official quota observations for weekly and short windows in a separate local history, including reset cycles, gaps, coverage and unallocated cross-day changes.
- 独立保存周额度与短时额度的每日官方观测历史，保留重置周期、断档、覆盖和跨日未分配变化。
- Record while the desktop process is running even when its windows are hidden; add an independent recording switch, today's summary, a history view and separate XLSX/Markdown exports.
- 桌面进程运行时即使隐藏窗口也继续记录；新增独立记录开关、今日摘要、历史视图及独立 XLSX／Markdown 导出。
- Keep unknown observations distinct from zero and import only verifiable older partial observations without double counting.
- 未知不补零，仅导入能够验证的旧版部分观测，并防止重复累计。

### Fixed / 修复

- Open long user and assistant messages as previews instead of rendering their complete Markdown immediately; keep loading placeholders bounded as well.
- 用户和助手的长消息先显示预览，避免立即渲染整段 Markdown；加载中的占位内容也使用预览。
- Place the full-text control before the body so expanding a message keeps the control and keyboard focus in view.
- 全文操作位于正文前，展开消息时保留可见的收起入口和键盘焦点。
- Retain complete copying, full-content search, raw JSONL and turn navigation. Clearing a search restores the user's preview or expanded state.
- 保留完整复制、全文搜索、原始 JSONL 与回合导航；清除搜索后恢复用户原先的预览或展开状态。

[完整中英说明 / Full release notes](docs/releases/v0.12.0.md)

## [0.11.0] - 2026-11-14

### Added / 新增

- Add Help & feedback in settings with usage guidance, explicit discussion/bug links and a previewable allowlisted summary that is copied only on request.
- 设置新增“帮助与反馈”，集中使用帮助、讨论和问题入口；白名单摘要先预览，再由用户主动复制。
- Show a clearly labelled synthetic work scenario for the Codex-following card, including expansion, collapse and hiding when another app is selected.
- 官网增加明确标注的合成工作情境，演示跟随卡片的展开、收起和切到其他应用时隐藏。

### Improved / 改进

- Put compatibility, desktop data access, first usable readings and Windows publisher-signature status before the download decision.
- 在下载前说明兼容条件、桌面数据访问、首次有效读数与Windows发布者签名现状。
- Guide users to account details when an account responds without quota windows; retain weekly-only and zero-remaining readings as valid.
- 账号响应但未返回额度窗口时先引导查看详情；只有周窗口或零余量仍视为有效读数。
- Retain local data, appearance preferences, accounting rules, exports and same-account observations on upgrade.
- 升级保留本地数据、外观偏好、统计口径、导出与同账号观测。

[完整中英说明 / Full release notes](docs/releases/v0.11.0.md)

## [0.10.0] - 2026-11-14

### Added / 新增

- Add Usage analysis in the sidebar for selected-period totals, trends, distributions and exports.
- 左侧新增“用量分析”，集中查看所选时段汇总、趋势、分布和导出。

### Improved / 改进

- Focus the dashboard on current quota, reset time, pacing and today's API reference cost, with evidence and breakdowns available on demand.
- 仪表盘聚焦当前额度、重置时间、配速和今日 API 参考成本，依据及构成明细按需展开。
- Reach account identity, subscription, Credits, reset details and notices through the existing account entry, reducing repeated home-page content.
- 通过已有账号入口查看身份、订阅、Credits、重置详情与预告，减少首页重复信息。
- Retain independent today/range calculations, complete chart tools, export formats and existing local data when upgrading.
- 保留今日与时段独立统计、完整图表工具、导出格式及升级前的本地数据。

[完整中英说明 / Full release notes](docs/releases/v0.10.0.md)

## [0.9.2] - 2026-11-12

### Fixed / 修复

- Clear outdated pace-refresh failures after a successful account read from another entry.
- 其他入口成功读取额度后，及时清除配速卡片中保留的旧刷新失败状态。
- Publish a shared quota request once and prevent an older failure from replacing a newer result or clearing its cache.
- 同一额度请求只发布一次结果，避免较早的失败覆盖新结果或清除新缓存。
- Clear local snapshot-read errors after recovery even when the quota timestamp is unchanged, and ignore manual-refresh errors superseded by a newer update.
- 本地快照读取恢复后，即使额度时间戳未变也清除错误；较新更新到达后忽略旧手动刷新错误。

[完整中英说明 / Full release notes](docs/releases/v0.9.2.md)

## [0.9.1] - 2026-11-11

### Fixed / 修复

- Explain notice expiry, stale sources, unavailable checks and missing current notices without inferring withdrawal.
- 解释预告到期、来源过旧、检查不可用与暂无有效消息，不将未返回推断为撤回。
- Preserve cross-window read updates during refreshes and reject stale snapshots or errors that belong to an older notice.
- 刷新期间保留跨窗口已读更新，防止旧快照复活未读或旧消息错误影响新预告。
- Distinguish a successfully saved read mark from a subsequent snapshot-read failure, and clear save errors after another window marks the notice successfully.
- 区分已读保存成功与随后快照读取失败，并在其他窗口成功标记后清除旧保存错误。

[完整中英说明 / Full release notes](docs/releases/v0.9.1.md)

## [0.9.0] - 2026-11-11

### Added / 新增

- Search loaded sessions by title, ID, model and project while retaining matching parent/subagent groups.
- 主会话列表支持标题、ID、模型和项目搜索，保留命中的父子代理组。
- Show cycle observations and sourced reset notices in the local Codex plugin, with relevant desktop detail actions.
- 本地 Codex 插件显示本轮观测与带来源预告，并提供对应桌面详情入口。

### Improved / 改进

- Explain missing quota samples, provide task-focused usage help and keep unavailable-quota widgets compact.
- 解释缺少额度样本的状态，补充实用帮助，并压缩缺额度浮窗的留白。
- Clarify plugin preference rules and group desktop and Codex entries in settings.
- 明确插件偏好规则，将桌面与 Codex 入口集中到同一设置分区。

[完整中英说明 / Full release notes](docs/releases/v0.9.0.md)

## [0.8.0] - 2026-11-10

### Added / 新增

- Check portable installation bindings after relocation and choose repairs per entry in Maintenance settings, with previous targets and limits made explicit.
- 搬迁后在维护设置中检查安装入口，查看旧目标与影响并按项修复。
- Retry reset-service requests independently of local log scans, retaining available earlier readings when a request fails.
- 重置服务独立重试，失败保留可用旧读数，无需重扫本地日志。

### Improved / 改进

- Explain close, hide and quit behavior; label the widget pin action dynamically and enlarge its click target.
- 说明关闭、隐藏和退出的区别；浮窗置顶按钮使用动态动作名称并扩大点击区域。

[完整中英说明 / Full release notes](docs/releases/v0.8.0.md)

## [0.7.4] - 2026-11-10

### Fixed / 修复

- Explain quota time progress and automatic window selection with accessible, expandable details and the actual returned windows.
- 提供可展开的额度时间进度与自动选窗解释，并展示实际返回的窗口。
- Use hourly references with less than a day remaining and show the remaining quota directly below one hour; clarify the current cycle's daily observations.
- 剩余不足一天改用每小时参考，不足一小时直接显示重置前余量，并明确本轮每日观测的周期范围。
- Identify date and reset time zones, and label consumption shares as local tokens within the selected period.
- 标明日期及重置时区，明确消耗占比对应所选时段的本机 Token。
- Keep synchronization controls and date-range options reachable in narrow or short windows.
- 窄窗同步操作和较矮窗口的日期范围选项保持可达。

[完整中英说明 / Full release notes](docs/releases/v0.7.4.md)

## [0.7.3] - 2026-11-10

### Fixed / 修复

- Preserve existing quota observations when initializing the same account after a restart. Changing accounts still clears old account projections and rejects late responses.
- 修复重启时首次初始化账号范围意外清空同账号配速样本的问题；真实切换账号仍会清除旧账号投影并拒绝迟到结果。

[完整中英说明 / Full release notes](docs/releases/v0.7.3.md)

## [0.7.2] - 2026-11-10

### Fixed / 修复

- Keep successful account readings synchronized across the workspace and companions; evaluate each snapshot's freshness independently and label expired readings as previous-window values.
- 主界面与伴随窗口同步成功的账号读数，分别判断各数据源时效，并将到期读数明确标为上次窗口。
- Explain unavailable estimates and refresh cooldowns; distinguish a plugin snapshot reread from querying account capacity.
- 说明无法估算的原因与刷新冷却，区分插件重读快照和实际查询账号额度。
- Prioritize pacing advice in compact windows, open cycle observations from consumption details, and keep expanded widget actions reachable.
- 小窗口优先呈现配速建议，消耗详情展开本轮观测依据，展开浮窗保留可达的操作按钮。
- Distinguish missing retention from zero usage, align chart tables with selected metrics, disambiguate project names and improve terminology and small-text readability in both styles.
- 区分留存前无记录与零用量，让图表数据表随指标切换，区分同名项目，并改善两版界面的术语与小字可读性。
- Align synthetic demo readings and clarify log-source selection, countdown labels and the two update steps.
- 统一合成演示读数，明确日志来源选择、倒计时单位文字与更新的两个步骤。
- Clear previous account state when changing identity, and show the recorded outcome and reason after a failed update.
- 切换账号时清除旧账号状态，更新失败后显示记录的恢复结果与原因。

[完整中英说明 / Full release notes](docs/releases/v0.7.2.md)

## [0.7.1] - 2026-11-09

### Fixed / 修复

- Recognize verified captionless Codex main windows after restore/maximize, while retaining package and overlay checks.
- 恢复或最大化后可识别经验证的无系统标题栏 Codex 主窗，保留包身份与浮层过滤。
- Prepare local plugin files from embedded templates, retain valid profile bindings and keep portable upgrades from overwriting prepared files with placeholders.
- 从内嵌模板准备插件、保留有效 profile 绑定，避免便携升级用占位模板覆盖已准备文件。
- Distinguish sign-in startup from corner following, expose checking/enabled/disabled/error states, and link to the existing startup switch.
- 明确区分登录启动与右上角跟随，显示检查中／已开／未开／错误状态，并定位已有启动开关。

[完整中英说明 / Full release notes](docs/releases/v0.7.1.md)

## [0.7.0] - 2026-11-09

### Added / 新增

- Quota pacing across the corner card, desktop widget and workspace: remaining quota, personal reset time, consumption versus time progress, and a clearly labelled daily or hourly reference allocation.
- 右上角卡片、桌面浮窗与主界面统一额度配速：余量、个人周期重置时间、消耗与时间进度比较，以及明确标注的日均或每小时分配参考。
- Partial daily observations for the current cycle, a near-reset surplus hint and conditional remaining-at-reset ranges when measured trends support them. Missing history is never treated as zero.
- 本轮逐日部分观测、临近重置余量提示，以及数据充分时的重置余量条件区间；缺失记录不会当作零。
- Background reset notices with visible third-party source, expected time, unread state and deduplication. A global notice does not confirm a personal reset.
- 后台重置预告提供醒目的来源、预计时间、未读状态与去重；全局消息不等于本人额度已重置。

### Fixed / 修复

- Give recent depletion risk priority over long-task advice, retain the full-cycle comparison baseline, and replace a clamped zero-to-zero projection with a clear conditional warning.
- 近期可能提前用尽时优先提醒风险，保留整轮比较基线，并把零到零的预测改为明确条件提示。
- Keep the compact widget at its intended client size under Windows high DPI; keep public demo scenes, gallery identity and screenshots consistent.
- 高 DPI 下折叠浮窗保持设计尺寸，公开演示场景、图库图标和截图同步。
- Adapt weekly quota observations to slow, integer-percentage changes instead of requiring a measurable change in every fifteen-minute slice. Flat, stale and interrupted observations still do not produce a time estimate.
- 周额度采样适配较慢的整数百分比变化，不再机械要求每个十五分钟片段都能分辨消耗；持续不变、陈旧和中断的观测仍不生成预测。
- Keep conservative time bounds near exhaustion when the service does not specify how integer quota percentages are rounded.
- 官方未说明整数百分比舍入方式时，靠近额度上限也保留更保守的时间误差范围。
- Explain why an estimate is unavailable, show known reset times and actual local token totals, and distinguish a window the service did not return from a zero balance.
- 无法预测时说明原因，保留已知重置时间与本机实际 Token 数量；区分接口未返回的窗口和额度为零。
- Follow Codex movement through Windows location events and coalesced updates instead of the old quarter-second polling interval, while retaining focus and host validation.
- 通过 Windows 窗口位置事件和合并更新跟随 Codex，替代原先每四分之一秒轮询，并保留焦点与宿主校验。

[完整中英说明 / Full release notes](docs/releases/v0.7.0.md)

## [0.6.1] - 2026-11-08

### Fixed / 修复

- Prioritize a fresh exhausted quota window over a forecast whose lower time bound is zero. The compact status now reports the exhausted window while retaining each window's own readings.
- 当另一窗口的预测时间下界恰好为零时，优先显示已经用尽的额度窗口；各窗口原有读数继续保留。
- Keep the public homepage version in sync with the application manifest.
- 产品首页版本号改为读取软件清单，随版本更新同步。

### Community / 社区

- Opened Discussions and added clearer bilingual feedback and contribution links, including the public preview footer.
- 开启讨论区并完善双语问题、建议与贡献入口，公开演示页脚也可直接进入反馈。

[完整中英说明 / Full release notes](docs/releases/v0.6.1.md)

## [0.6.0] - 2026-11-08

### Added / 新增

- Compact Windows companion at the top right of Codex, with a shared app icon and an expandable pace card without a text box. Follows the Microsoft Store client and hides outside it.
- Codex 右上角 Windows 伴随提示，统一软件图标与无输入框节奏卡片；跟随商店版客户端，切到其他窗口时隐藏。
- Personal quota pace from consecutive official observations: conservative time-to-limit ranges, relation to reset, and explicit sampling, slow, idle, stale, and unknown states.
- 连续官方观测得到的个人额度节奏：保守触顶区间、与重置的先后关系，以及采样中、缓慢、无变化、陈旧和未知状态。
- Today's local project/model token sources, kept separate from account quota. Read-only sampling sends no model requests and applies error/rate-limit cooldowns.
- 今日项目／模型 Token 来源与账号额度独立呈现；只读采样不发模型请求，错误与限流时冷却。
- Chinese/English product homepage with the actual interactive pace card, synthetic forecast/sampling/stale scenarios, and Windows downloads.
- 中英产品首页、真实节奏卡片交互、合成预测／采样／陈旧场景及 Windows 下载入口。

### Changed / 调整

- Shared app identity across the executable, tray, companion, and interface. Clear and Meter remain available.
- 程序、托盘、伴随窗口与界面统一软件图标，保留清爽／刻度。
- The existing MCP sidebar entry remains available. Its host-owned composer cannot be reliably hidden; the corner card provides the input-free view.
- 保留原有 MCP 侧栏入口；宿主输入框无法可靠隐藏，右上角卡片提供无输入框视图。

[完整中英说明 / Full release notes](docs/releases/v0.6.0.md)

## [0.5.0] - 2026-11-08

### Added / 新增

- Local Codex desktop plugin with Clear/Meter quota and today panels, local snapshot refresh, and dashboard/widget actions.
- Codex 桌面本地插件，提供清爽／刻度额度与今日面板、本地快照刷新及主窗／浮窗操作。
- Add-to-Codex action in General settings, with plugin templates embedded in the executable for portable and executable-only updates.
- 常规设置内的“添加到 Codex”，程序内置插件模板，支持便携包和仅可执行文件更新。
- Contributor version-synchronization tooling and release consistency checks.
- 开发者版本同步工具与发布一致性检查。

[完整中英说明 / Full release notes](docs/releases/v0.5.0.md)

## [0.4.0] - 2026-11-07

### Added / 新增

- Stable today summary, complete-range trend overview, and visible widget, help, and shortcut actions.
- 独立今日用量、完整范围趋势，以及直接可见的悬浮窗、帮助和快捷方式入口。
- Desktop and Start menu shortcut creation and repair; reopening the same data profile restores its existing window.
- 桌面／开始菜单快捷方式创建与修复；重复启动同一数据目录时恢复已有窗口。

### Changed / 调整

- Explicit account drawer at narrow widths, settings sections with scroll restoration, and consistent API estimate labels in six languages.
- 窄窗账号抽屉、设置分区与滚动位置恢复，以及六语统一 API 估价说明。

### Fixed / 修复

- Session-date navigation respects the motion-off setting.
- 会话日期跳转遵循关闭动效设置。

[完整中英说明 / Full release notes](docs/releases/v0.4.0.md)

## [0.3.0] - 2026-11-07

### Added / 新增

- Tauri desktop delivery with Clear and Meter, local analytics, full session replay, account capacity, portable storage, widget, exports, and signed updates.
- Tauri 桌面交付，提供清爽／刻度、本地分析、完整会话回放、账号额度、便携存储、悬浮窗、导出与签名更新。

[完整中英说明 / Full release notes](docs/releases/v0.3.0.md)

Earlier releases remain available in [GitHub Releases](https://github.com/zhulongqihan/codex-pulse/releases). / 更早版本保留在 GitHub Releases。

[Unreleased]: https://github.com/zhulongqihan/codex-pulse/compare/v0.16.1...HEAD
[0.16.1]: https://github.com/zhulongqihan/codex-pulse/compare/v0.16.0...v0.16.1
[0.16.0]: https://github.com/zhulongqihan/codex-pulse/compare/v0.15.1...v0.16.0
[0.15.1]: https://github.com/zhulongqihan/codex-pulse/compare/v0.15.0...v0.15.1
[0.15.0]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.14...v0.15.0
[0.14.14]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.13...v0.14.14
[0.14.13]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.12...v0.14.13
[0.14.12]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.11...v0.14.12
[0.14.11]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.10...v0.14.11
[0.14.10]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.9...v0.14.10
[0.14.9]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.8...v0.14.9
[0.14.8]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.7...v0.14.8
[0.14.7]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.6...v0.14.7
[0.14.6]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.5...v0.14.6
[0.14.5]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.4...v0.14.5
[0.14.4]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.3...v0.14.4
[0.14.1]: https://github.com/zhulongqihan/codex-pulse/compare/v0.14.0...v0.14.1
[0.14.0]: https://github.com/zhulongqihan/codex-pulse/compare/v0.13.4...v0.14.0
[0.13.4]: https://github.com/zhulongqihan/codex-pulse/compare/v0.13.3...v0.13.4
[0.13.3]: https://github.com/zhulongqihan/codex-pulse/compare/v0.13.2...v0.13.3
[0.13.2]: https://github.com/zhulongqihan/codex-pulse/compare/v0.13.1...v0.13.2
[0.13.1]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.13.1
[0.13.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.13.0
[0.12.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.12.0
[0.11.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.11.0
[0.10.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.10.0
[0.9.2]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.9.2
[0.9.1]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.9.1
[0.9.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.9.0
[0.8.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.8.0
[0.7.4]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.7.4
[0.7.3]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.7.3
[0.7.2]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.7.2
[0.7.1]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.7.1
[0.7.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.7.0
[0.6.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.6.0
[0.5.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.5.0
[0.4.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.4.0
[0.3.0]: https://github.com/zhulongqihan/codex-pulse/releases/tag/v0.3.0

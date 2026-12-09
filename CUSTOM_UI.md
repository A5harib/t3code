# Custom UI for T3 Code Nightly

Minimal, non-intrusive customization layer built on `v0.1.16-nightly.20261208.5927` with your `t3-lifted` theme and fluted-glass wallpaper bundled natively, paired with a zero-dependency local sidecar bridge (`scripts/custom-ui-bridge.mjs` on `127.0.0.1:47391`).

All 14 enhancements plus the bundled `t3-lifted` theme live inside `apps/web/src/custom/` with minimal upstream integration hooks marked `// [custom-ui]`. Account colors match your `settings.json` (`Work #ff6f00`, `Personal #dc2626`, `Claudia #009c3d`).

## Activation in T3 Code Nightly

1. Ensure the sidecar bridge is running (auto-starts cleanly with `scripts/start-bridge.vbs`):
   ```powershell
   wscript.exe "C:\Users\WorkHorizon\Desktop\html\t3code-custom\scripts\start-bridge.vbs"
   ```
   Or manually in a terminal:
   ```powershell
   node "C:\Users\WorkHorizon\Desktop\html\t3code-custom\scripts\custom-ui-bridge.mjs"
   ```
2. Open T3 Code Nightly and select **View -> Use Custom Frontend...**.
3. Pick `C:\Users\WorkHorizon\Desktop\html\t3code-custom\apps\web\dist`.
4. To return to the built-in bundle at any time, use **View -> Reset Frontend**.

## Screenshots

### 1. Sidebar: Today Checklist, Account Dots, Stall Badges, Surf Pill & Limits Strip

![Sidebar limits, Surf footer pill, and Today checklist](docs/custom-ui-screenshots/01-sidebar-limits-surf-today.png)

### 2. Composer Account Border Tint, X/GitHub Triage Chips & Right-Edge Jump Rail

![Composer border tint, triage chips, and right-edge jump rail](docs/custom-ui-screenshots/02-composer-tint-triage-and-rail.png)

### 3. Inline Surf Handoff Live-View & Approval Gates

![Surf inline live-view iframe and confirm/human approval gate cards](docs/custom-ui-screenshots/03-surf-inline-handoff-and-gate.png)

### 4. Project Header Tickers (`ashariblinkedin` & `five-times`) & Fan-Out Board

![Project header quota ticker, Moxel skip-rate pill, and Fan-out board](docs/custom-ui-screenshots/04-project-tickers-and-fanout.png)

### 5. Privacy Mode (`Alt+Shift+P`)

![Privacy mode blurring thread and project names while keeping status dots visible](docs/custom-ui-screenshots/05-privacy-mode-toggle.png)

## Implemented Features (14)

1. **Multi-Account Claude Limits Strip (`LimitsStrip.tsx`)**
   Compact 3-column footer strip (`Work`, `Personal`, `Claudia`) showing 5-hour and weekly progress bars with reset countdown tooltips, red warning highlighting at `>= 85%`, and click-to-refresh (`~/.claude/claude-usage-refresh.flag`).
2. **Fan-Out Lanes Board (`FanOutBoard.tsx`)**
   Displays a compact `N lanes` pill in `ChatHeader` whenever an active thread has child lanes, toggling an inline card grid below the header with status, model, click-to-open, and a **Collect results** button that prepares a synthesis prompt referencing every child thread.
3. **Stall Indicator on Running Threads (`SidebarThreadEnhancements.tsx`)**
   Highlights any actively running thread quiet for 5+ minutes with an amber border wash (`data-custom-stalled="true"`) and a `quiet Xm` pill.
4. **Today Daily Runs Checklist (`TodayPanel.tsx`)**
   Collapsible sidebar checklist (`Today · X/9 ran`) tracking the 9 recurring workflows (`Reel`, `Replies`, `DMs`, `Email`, `IG comments`, `Reddit`, `Lead hunt`, `LinkedIn posts`, `Job apps`) by merging live thread state with `/api/today`.
5. **Account Colored Dots (`AccountDot`)**
   7px provider/account dot on every thread row (`Work`, `Personal`, `Claudia`, `Gemini`, `OpenCode`) that stays visible even while Privacy Mode is enabled.
6. **Privacy Mode Hotkey & Footer Toggle (`privacyMode.ts`, `customUi.css`)**
   Toggled via `Alt+Shift+P` or the footer `Priv`/`Blur` button (`localStorage` key `t3-custom-privacy`, default `off`). Overrides `t3-lifted` theme hide rules when `off` and blurs project/thread titles until hover when `on`.
7. **X & GitHub Link Triage Chips (`LinkTriageChips.tsx`)**
   Reveals 4 one-click prompt actions (`Useful for which project?`, `Safety check`, `Extract repos`, `Turn into skill`) above the editor whenever the composer contains an `x.com/`, `twitter.com/`, or `github.com/` URL.
8. **Inline Surf Live-View Dock (`SurfInlineDock.tsx`)**
   Renders a collapsible embedded live browser view (`<iframe>`) above the composer whenever Surf writes a reachable handoff `viewer.json`.
9. **Inline Surf Approval Gate Cards (`SurfInlineDock.tsx`)**
   Surfaces pending Surf `confirm` and `human` approval gates inline with preview image, target selector/text, redacted form summary, live TTL countdown, PIN input + detected approval link for `human` gates, and one-click Approve / Reject.
10. **Surf Status Pill & Popover (`SurfFooterPill.tsx`)**
    Shows active Surf profile, tab count, and soonest domain cooldown in the sidebar footer, opening a popover with `Show`, `Hide`, `Sync`, profile switcher, active agents (`Kill`), and cooldowns without starting headless Chrome while polling.
11. **Composer Border Account Tint (`customUi.css`, `ChatComposer.tsx`)**
    Subtly tints the composer border and focus glow per active account (`data-custom-account-tint`) without cluttering the composer bar with extra model-switch pills.
12. **Right-Edge Timeline Jump Rail (`TimelineJumpRail.tsx`, `timelineMinimapItems.ts`)**
    Color-coded scrollbar jump rail marking user prompts (blue), media/HTML previews/images (amber), and final assistant replies (emerald) with hover preview tooltips and bucketing for long threads.
13. **`ashariblinkedin` Quota Ticker (`ProjectHeaderTicker.tsx`)**
    One-line header ticker for `ashariblinkedin` workspaces (`Posts X/3 · Connects X/14 · Comments X/20 · Next: ...`) plus followers and 7-day impressions on hover.
14. **`five-times` / Moxel Skip-Rate & Safety Pill (`ProjectHeaderTicker.tsx`)**
    Displays the latest IG reel skip rate (green `< 40%`, red `>= 40%`), website clicks, active `IG comment lock` warning pill, and manual reel stats refresh button for `five-times` workspaces.

## Bridge Endpoints (`127.0.0.1:47391`)

`scripts/custom-ui-bridge.mjs` uses zero third-party dependencies, binds only to `127.0.0.1:47391`, restricts CORS to loopback and `t3code://app`, and records its PID at `~/.t3/custom-ui-bridge.pid`:

- `GET /health`
- `GET /api/limits` and `POST /api/limits/refresh`
- `GET /api/surf/state`, `GET /api/surf/gate-image`, and `POST /api/surf/action`
- `GET /api/projects/linkedin-quota`
- `GET /api/projects/moxel-status` and `POST /api/projects/moxel-refresh`
- `GET /api/today`

## Rebuilding & Rebasing Upstream Nightlies

Fetch upstream tags and rebase `custom-ui` cleanly onto a newer release:

```powershell
Set-Location "C:\Users\WorkHorizon\Desktop\html\t3code-custom"
git fetch upstream --tags
git rebase <new-upstream-tag>
```

Rebuild the static frontend bundle afterward (making sure `VITE_HTTP_URL` and `VITE_WS_URL` stay unset):

```powershell
. "C:\Users\WorkHorizon\AppData\Roaming\vite-plus\env.ps1"
Remove-Item Env:VITE_HTTP_URL -ErrorAction SilentlyContinue
Remove-Item Env:VITE_WS_URL -ErrorAction SilentlyContinue
Set-Location "C:\Users\WorkHorizon\Desktop\html\t3code-custom\apps\web"
vp build
```

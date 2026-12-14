# Custom UI for T3 Code Nightly

A small layer on top of `v0.1.17-nightly.20261214.6214`. The code lives in `apps/web/src/custom/`, and the places that hook into upstream files are marked `[custom-ui]`. It sets no colors, so your theme stays as it is.

## Turn it on

1. The bridge feeds the Surf, usage and job data. It starts with Windows through the `T3 custom UI bridge` shortcut in your Startup folder (`shell:startup`). To start it by hand: `wscript.exe "C:\Users\WorkHorizon\Desktop\html\t3code-custom\scripts\start-bridge.vbs"`
2. In T3 Code, press `Ctrl+K`, type `custom frontend`, pick **Configure…** and paste `C:\Users\WorkHorizon\.t3\custom-frontend`.
3. Click **Trust and Use**.

**Restore bundled frontend** in the same menu switches back to the stock UI.

Pick the published folder, never `apps/web/dist`. A build empties `dist` while the app is reading it.

## What it adds

| Where              | What                                                                                     | File                                  |
| ------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------- |
| Sidebar footer     | Notice with an Update button when T3 Code is newer than this build                       | `CustomUiUpdateNotice.tsx`            |
| Sidebar footer     | Open Surf button, with a profile menu sorted by most used                                | `SurfFooterPill.tsx`                  |
| Sidebar footer     | Claude session usage left per account, with the week as the inner ring. Click to refresh | `LimitsStrip.tsx`                     |
| Sidebar footer     | Hide project and thread names (`Alt+Shift+P`)                                            | `privacyMode.ts`, `customUi.css`      |
| Sidebar top        | Today's recurring jobs, with a run button on each                                        | `TodayPanel.tsx`                      |
| Thread rows        | Clock badge on a running thread that has been quiet for 5 minutes                        | `SidebarThreadEnhancements.tsx`       |
| Chat header        | LinkedIn quota and Moxel reel stats in their projects                                    | `ProjectHeaderTicker.tsx`             |
| Chat header        | Child thread count, list and "sum up" button                                             | `FanOutBoard.tsx`                     |
| Above the composer | Surf live view and approval cards                                                        | `SurfInlineDock.tsx`                  |
| Composer           | Four quick prompts when the text has an X or GitHub link                                 | `LinkTriageChips.tsx`                 |
| Chat               | Star drift background                                                                    | `StarDrift.tsx`, `starDriftEngine.ts` |
| Chat               | "MCP server needs a sign-in" notices are hidden                                          | `apps/web/src/session-logic.ts`       |

A sign-in card still shows when you asked an agent to add that MCP server.

## Why the old version kept reloading

The desktop app watched the frontend folder and reloaded the window on any file event. On Windows, reading a file updates its last-access time, and that counts as an event. The first time a panel or dialog opened, the app read its file from disk and then reloaded itself. Every reload attached to all running agents again, which is where the CPU load came from. The agents themselves kept running.

T3 Code fixed the watcher in nightly `20261209.5980` ([issue 51824](https://github.com/pingdotgg/t3code/issues/51824)). Don't use a custom frontend on an older build.

The old bridge added to the load. It started `surf agents` for each profile every few seconds. It now reads Surf's files directly and starts no processes while polling.

## Change it and publish

```powershell
Set-Location "C:\Users\WorkHorizon\Desktop\html\t3code-custom"
node scripts/publish-custom-ui.mjs
```

This builds, then copies the result into `~/.t3/custom-frontend`. `index.html` goes last and old files stay for 7 days, so an open window never loses a file it still needs. Use `--skip-build` to publish the existing `dist`, or `--to <folder>` to publish somewhere else.

## After a T3 Code update

The frontend and the app should come from the same nightly. When T3 Code is newer, the sidebar shows "Custom UI is behind". Its Update button starts a chat with the request filled in. `node scripts/publish-custom-ui.mjs --check` tells you the same from a terminal, and a publish stops when the versions differ.

1. Back up: `git branch custom-ui-backup-<date>`
2. Fetch the tag of the installed version: `git fetch --no-tags upstream refs/tags/v<version>:refs/tags/v<version>`
3. Rebase: `git rebase --onto v<version> <old-tag> custom-ui`
4. Install packages: `vp install --frozen-lockfile`
5. Run the checks below, and change the version at the top of this file.
6. Ask before this step, because it reloads T3 Code once: `node scripts/publish-custom-ui.mjs`

## Bridge

`scripts/custom-ui-bridge.mjs` has no dependencies. It listens on `127.0.0.1:47391` only, accepts requests from loopback pages and `t3code://app`, and writes its PID to `~/.t3/custom-ui-bridge.pid`.

An agent must not start it directly. T3 Code ends every process a chat started once that chat's session closes. Start it through Explorer instead: `explorer.exe "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\T3 custom UI bridge.lnk"`

## Checks

```powershell
node --test scripts/custom-ui-bridge.test.mjs scripts/publish-custom-ui.test.mjs
Set-Location apps/web
vp test run --project unit src/custom src/session-logic.test.ts
```

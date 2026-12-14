# Custom UI for T3 Code Nightly

A small layer on top of `v0.1.16-nightly.20261211.6068`. The code lives in `apps/web/src/custom/`, and the places that hook into upstream files are marked `[custom-ui]`. It sets no colors, so your theme stays as it is.

## Turn it on

1. The bridge feeds the Surf, usage and job data. It starts with Windows through the `T3 custom UI bridge` shortcut in your Startup folder (`shell:startup`). To start it by hand: `wscript.exe "C:\Users\WorkHorizon\Desktop\html\t3code-custom\scripts\start-bridge.vbs"`
2. In T3 Code, open **View > Use Custom Frontend...** and pick `C:\Users\WorkHorizon\.t3\custom-frontend`.
3. Click **Trust and Use**.

**View > Restore Bundled Frontend** switches back to the stock UI.

Pick the published folder, never `apps/web/dist`. A build empties `dist` while the app is reading it.

## What it adds

| Where              | What                                                                                     | File                                  |
| ------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------- |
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

The frontend and the app should come from the same nightly. The publish script warns when they differ. Rebase onto the tag of the installed version, then publish:

```powershell
git fetch upstream --tags
git rebase <installed-version-tag>
node scripts/publish-custom-ui.mjs
```

## Bridge

`scripts/custom-ui-bridge.mjs` has no dependencies. It listens on `127.0.0.1:47391` only, accepts requests from loopback pages and `t3code://app`, and writes its PID to `~/.t3/custom-ui-bridge.pid`.

## Checks

```powershell
node --test scripts/custom-ui-bridge.test.mjs scripts/publish-custom-ui.test.mjs
Set-Location apps/web
vp test run --project unit src/custom src/session-logic.test.ts
```

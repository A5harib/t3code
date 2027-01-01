# Custom UI for T3 Code Nightly

A small layer on top of a T3 Code nightly release. `git describe --tags --abbrev=0 custom-ui` names which one. The code lives in `apps/web/src/custom/`. It sets no colors, so your theme stays as it is.

Upstream files only get hooks: a line or two marked `[custom-ui]` that renders a component from `apps/web/src/custom/slots.tsx` or calls into `apps/web/src/custom/`. All wiring stays in the custom folder. Keep new hooks that small, because the smaller a hook, the less an update can break it.

## Turn it on

1. The bridge feeds the Surf, usage and job data. It starts with Windows through the `T3 custom UI bridge` shortcut in your Startup folder (`shell:startup`). To start it by hand: `wscript.exe "%USERPROFILE%\Desktop\html\t3code-custom\scripts\start-bridge.vbs"`
2. In T3 Code, press `Ctrl+K`, type `custom frontend`, pick **Configure…** and paste `%USERPROFILE%\.t3\custom-frontend`.
3. Click **Trust and Use**.

**Restore bundled frontend** in the same menu switches back to the stock UI.

Pick the published folder, never `apps/web/dist`. A build empties `dist` while the app is reading it.

## What it adds

| Where              | What                                                                                     | File                                       |
| ------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------ |
| Sidebar footer     | Notice with an Update button when T3 Code is newer than this build                       | `CustomUiUpdateNotice.tsx`                 |
| Sidebar footer     | Open Surf button, with a profile menu sorted by most used                                | `SurfFooterPill.tsx`                       |
| Sidebar footer     | Claude session usage left per account, with the week as the inner ring. Click to refresh | `LimitsStrip.tsx`                          |
| Sidebar footer     | Hide project and thread names (`Alt+Shift+P`)                                            | `privacyMode.ts`, `customUi.css`           |
| Sidebar top        | Today's recurring jobs, with a run button on each                                        | `TodayPanel.tsx`                           |
| Thread rows        | Clock badge on a running thread that has been quiet for 5 minutes                        | `SidebarThreadEnhancements.tsx`            |
| Chat header        | LinkedIn quota and Moxel reel stats in their projects                                    | `ProjectHeaderTicker.tsx`                  |
| Chat header        | Child thread count, list and "sum up" button                                             | `FanOutBoard.tsx`                          |
| Thread details     | Session and weekly limits as two plain bars with a pace marker, instead of a dropdown    | `ThreadLimits.tsx`                         |
| Above the composer | Surf live view and approval cards                                                        | `SurfInlineDock.tsx`                       |
| Composer           | Four quick prompts when the text has an X or GitHub link                                 | `LinkTriageChips.tsx`                      |
| Composer           | Fast and Heavy model buttons (`Alt+1`, `Alt+2`, `Alt+Q`), favorite models (`Alt+M`)      | `QuickModelPresets.tsx`, `modelPresets.ts` |
| Chat               | Star drift background                                                                    | `StarDrift.tsx`, `starDriftEngine.ts`      |
| Chat               | "MCP server needs a sign-in" notices are hidden                                          | `hiddenNotices.ts`                         |

A sign-in card still shows when you asked an agent to add that MCP server.

## Why the old version kept reloading

The desktop app watched the frontend folder and reloaded the window on any file event. On Windows, reading a file updates its last-access time, and that counts as an event. The first time a panel or dialog opened, the app read its file from disk and then reloaded itself. Every reload attached to all running agents again, which is where the CPU load came from. The agents themselves kept running.

T3 Code fixed the watcher in nightly `20261209.5980` ([issue 51824](https://github.com/pingdotgg/t3code/issues/51824)). Don't use a custom frontend on an older build.

The old bridge added to the load. It started `surf agents` for each profile every few seconds. It now reads Surf's files directly and starts no processes while polling.

## Change it and publish

```powershell
Set-Location "%USERPROFILE%\Desktop\html\t3code-custom"
node scripts/publish-custom-ui.mjs
```

This builds, then copies the result into `~/.t3/custom-frontend`. `index.html` goes last and old files stay for 7 days, so an open window never loses a file it still needs. Use `--skip-build` to publish the existing `dist`, or `--to <folder>` to publish somewhere else.

## After a T3 Code update

The custom UI follows T3 Code updates by itself and never gets stuck on one. `scripts/sync-custom-ui.mjs` sees that T3 Code is newer and:

1. Rebases `custom-ui` onto that release's tag, installs, runs the tests, builds and publishes. On success `custom-ui` moves to the new commits, the old tip stays on `custom-ui-before-sync`, and the fork gets a push when it still held the old tip.
2. If the rebase conflicts or the result won't build, it builds the new release itself with the custom files on top and applies each upstream hook on its own, three-way. A hook that no longer applies is left out, and only its panel disappears. If that still won't build, it drops the hooks down to the release alone. Either way T3 Code gets a frontend that matches its version, so it never runs a stale one.

Failing tests are logged but don't stop an update. The build uses the release's own `vp`, so a global `vp` of another version doesn't matter.

When hooks were left out, the sidebar says "Some custom panels are off" and its Update button starts a chat that names them. Fix them on `custom-ui` and commit. The next run picks it up, or run `node scripts/sync-custom-ui.mjs --retry` to go now.

- The `T3 custom UI sync` scheduled task runs it at sign-in and every 30 minutes. The bridge starts the task as soon as the sidebar sees a newer T3 Code. The sidebar shows "Updating custom UI" meanwhile, and T3 Code reloads once when it's done.
- The work happens in `~/.t3/custom-ui-build`, a separate worktree. Uncommitted edits in your checkout are never touched.
- Status is in `~/.t3/custom-ui-sync.json`, the full output in `~/.t3/custom-ui-sync.log`.

"Custom UI update failed" now only shows when even the plain release won't install or build, which means something on the PC is wrong (no network, disk full). The log says what.

To set up the task on a new PC:

```powershell
$action = New-ScheduledTaskAction -Execute "wscript.exe" -Argument '"%USERPROFILE%\Desktop\html\t3code-custom\scripts\run-sync.vbs"'
$triggers = @((New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME), (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 30)))
Register-ScheduledTask -TaskName "T3 custom UI sync" -Action $action -Trigger $triggers -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 1))
```

## Bridge

`scripts/custom-ui-bridge.mjs` has no dependencies. It listens on `127.0.0.1:47391` only, accepts requests from loopback pages and `t3code://app`, and writes its PID to `~/.t3/custom-ui-bridge.pid`.

An agent must not start it directly. T3 Code ends every process a chat started once that chat's session closes. Start it through Explorer instead: `explorer.exe "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\T3 custom UI bridge.lnk"`

## Checks

```powershell
node --test scripts/custom-ui-bridge.test.mjs scripts/publish-custom-ui.test.mjs scripts/sync-custom-ui.test.mjs
Set-Location apps/web
vp test run --project unit src/custom
```

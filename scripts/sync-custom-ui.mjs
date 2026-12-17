#!/usr/bin/env node
// Keeps the custom frontend on the same release as the installed T3 Code: [--retry]
// Run by the "T3 custom UI sync" scheduled task, and by the bridge right after an update.
// Rebases, tests, builds and publishes in its own worktree, so a failure never touches the
// checkout you edit in and the live frontend stays as it was.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { installedVersion } from "./publish-custom-ui.mjs";

const BRANCH = "custom-ui";
const T3_DIR = NodePath.join(NodeOS.homedir(), ".t3");
const BUILD_DIR = NodePath.join(T3_DIR, "custom-ui-build");
export const STATUS_PATH = NodePath.join(T3_DIR, "custom-ui-sync.json");
const LOG_PATH = NodePath.join(T3_DIR, "custom-ui-sync.log");
const LOCK_PATH = NodePath.join(T3_DIR, "custom-ui-sync.lock");

/** Orders release strings such as "0.1.17-nightly.20261216.6329" by their numbers. */
export function compareVersions(a, b) {
  const left = String(a).match(/\d+/g)?.map(Number) ?? [];
  const right = String(b).match(/\d+/g)?.map(Number) ?? [];
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

/**
 * Whether to try a sync now. A failed attempt is not retried every half hour for the same
 * release and the same commits: it waits for a new release, a new commit or --retry.
 */
export function shouldSync({ installed, base, tip, last, retry }) {
  if (!installed || !base || compareVersions(installed, base) <= 0) return false;
  if (retry) return true;
  return !(last?.state === "failed" && last.to === installed && last.tip === tip);
}

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}\n`;
  NodeFS.appendFileSync(LOG_PATH, line);
}

function writeStatus(status) {
  const next = `${STATUS_PATH}.tmp`;
  NodeFS.writeFileSync(next, JSON.stringify({ ...status, at: new Date().toISOString() }, null, 2));
  NodeFS.renameSync(next, STATUS_PATH);
}

function readStatus() {
  try {
    return JSON.parse(NodeFS.readFileSync(STATUS_PATH, "utf8"));
  } catch {
    return null;
  }
}

function git(args, cwd) {
  return NodeChildProcess.execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

const MINUTE = 60 * 1000;

/** Runs a command with its output going to the log. Rejects with `label` when it fails or stalls. */
function run(command, cwd, label, timeoutMs = 20 * MINUTE) {
  log(`$ ${command}  (in ${cwd})`);
  const fd = NodeFS.openSync(LOG_PATH, "a");
  return new Promise((resolve, reject) => {
    const child = NodeChildProcess.spawn(command, {
      cwd,
      shell: true,
      windowsHide: true,
      stdio: ["ignore", fd, fd],
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      // shell: true puts cmd.exe in front, so end the whole tree, not just the shell.
      NodeChildProcess.spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
        windowsHide: true,
      });
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      NodeFS.closeSync(fd);
      reject(new Error(`${label} ${error.message}`));
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      NodeFS.closeSync(fd);
      if (timedOut)
        reject(new Error(`${label} It stalled for ${Math.round(timeoutMs / MINUTE)} minutes.`));
      else if (code !== 0) reject(new Error(label));
      else resolve();
    });
  });
}

function takeLock() {
  try {
    const pid = Number(NodeFS.readFileSync(LOCK_PATH, "utf8"));
    if (pid) {
      process.kill(pid, 0);
      return false;
    }
  } catch {}
  NodeFS.writeFileSync(LOCK_PATH, String(process.pid));
  process.on("exit", () => {
    try {
      if (Number(NodeFS.readFileSync(LOCK_PATH, "utf8")) === process.pid) NodeFS.rmSync(LOCK_PATH);
    } catch {}
  });
  return true;
}

/** The checkout this script belongs to, even when it runs from the build worktree. */
function mainRepo() {
  const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
  const commonDir = git(["rev-parse", "--path-format=absolute", "--git-common-dir"], here);
  return NodePath.dirname(commonDir);
}

function prepareWorktree(repo, tip) {
  if (!NodeFS.existsSync(NodePath.join(BUILD_DIR, ".git"))) {
    git(["worktree", "prune"], repo);
    git(["worktree", "add", "--detach", BUILD_DIR, tip], repo);
    return;
  }
  try {
    git(["rebase", "--abort"], BUILD_DIR);
  } catch {}
  git(["checkout", "--detach", "--force", tip], BUILD_DIR);
  git(["reset", "--hard", tip], BUILD_DIR);
  // No -x: node_modules and the last build stay, so the next install is quick.
  git(["clean", "-fd"], BUILD_DIR);
}

function rebase(fromTag, toTag) {
  try {
    git(["rebase", "--onto", toTag, fromTag], BUILD_DIR);
  } catch {
    let files = "";
    try {
      files = git(["diff", "--name-only", "--diff-filter=U"], BUILD_DIR).split("\n").join(", ");
    } catch {}
    try {
      git(["rebase", "--abort"], BUILD_DIR);
    } catch {}
    throw new Error(`The rebase onto ${toTag} conflicts${files ? ` in ${files}` : ""}.`);
  }
}

// Only the web app and what it needs. The full monorepo pulls mobile and cloud packages that
// the custom UI never uses, and their large downloads time out on a slow connection.
const INSTALL = 'vp install --filter "@t3tools/web..."';

async function install() {
  // Two tries: a slow npm registry sometimes leaves the first one hanging.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      await run(
        `${INSTALL} --frozen-lockfile`,
        BUILD_DIR,
        "The package install failed.",
        30 * MINUTE,
      );
      return;
    } catch (error) {
      log(`Install attempt ${attempt}: ${error.message}`);
    }
  }
  log("Trying once more without --frozen-lockfile, in case the lockfile no longer matches.");
  await run(INSTALL, BUILD_DIR, "The package install failed.", 30 * MINUTE);
  if (git(["status", "--porcelain", "pnpm-lock.yaml"], BUILD_DIR)) {
    git(
      ["commit", "-q", "-m", "chore(custom-ui): refresh the lockfile", "pnpm-lock.yaml"],
      BUILD_DIR,
    );
  }
}

function updateDocs(fromTag, toTag) {
  const doc = NodePath.join(BUILD_DIR, "CUSTOM_UI.md");
  const text = NodeFS.readFileSync(doc, "utf8");
  const next = text.split(`\`${fromTag}\``).join(`\`${toTag}\``);
  if (next === text) return;
  NodeFS.writeFileSync(doc, next);
  git(["commit", "-q", "-m", `docs(custom-ui): built on ${toTag}`, "CUSTOM_UI.md"], BUILD_DIR);
}

/** Moves custom-ui to the new commits without touching uncommitted edits in the main checkout. */
function moveBranch(repo, tip, newTip) {
  git(["branch", "-f", `${BRANCH}-before-sync`, tip], repo);
  let current = "";
  try {
    current = git(["symbolic-ref", "--short", "HEAD"], repo);
  } catch {}
  if (current !== BRANCH) {
    git(["branch", "-f", BRANCH, newTip], repo);
    return null;
  }
  if (git(["rev-parse", "HEAD"], repo) !== tip) {
    return `${BRANCH} moved while the sync ran, so it was left alone. The synced commits are at ${newTip}.`;
  }
  try {
    git(["reset", "--keep", newTip], repo);
    return null;
  } catch {
    git(["branch", "-f", `${BRANCH}-synced`, newTip], repo);
    return `Uncommitted edits in the repo clash with the update, so ${BRANCH} was left alone. The synced commits are on ${BRANCH}-synced.`;
  }
}

/** Pushes only when the fork still holds the commits this sync started from. */
function push(repo, tip, newTip) {
  try {
    git(["fetch", "-q", "origin", BRANCH], repo);
    const remote = git(["rev-parse", "FETCH_HEAD"], repo);
    if (remote !== tip)
      return "The fork's custom-ui differs from the local branch, so it was not pushed.";
    git(
      [
        "push",
        "-q",
        `--force-with-lease=${BRANCH}:${tip}`,
        "origin",
        `${newTip}:refs/heads/${BRANCH}`,
      ],
      repo,
    );
    return null;
  } catch (error) {
    return `The push failed: ${error.message.split("\n")[0]}`;
  }
}

async function main() {
  NodeFS.mkdirSync(T3_DIR, { recursive: true });
  const retry = process.argv.includes("--retry");
  const repo = mainRepo();
  const installed = installedVersion();
  const tip = git(["rev-parse", BRANCH], repo);
  const base = git(["describe", "--tags", "--abbrev=0", "--match", "v*", BRANCH], repo).slice(1);
  const last = readStatus();

  if (!shouldSync({ installed, base, tip, last, retry })) {
    if (installed && compareVersions(installed, base) <= 0 && last?.state !== "current") {
      writeStatus({ state: "current", version: base, tip });
    }
    return;
  }
  if (!takeLock()) return;

  const fromTag = `v${base}`;
  const toTag = `v${installed}`;
  const common = { from: base, to: installed, tip, log: LOG_PATH };
  log(`Sync ${base} -> ${installed}`);
  writeStatus({ state: "running", step: "rebase", ...common });

  try {
    git(["fetch", "-q", "--no-tags", "upstream", `refs/tags/${toTag}:refs/tags/${toTag}`], repo);
    prepareWorktree(repo, tip);
    rebase(fromTag, toTag);

    writeStatus({ state: "running", step: "install", ...common });
    await install();

    writeStatus({ state: "running", step: "checks", ...common });
    await run(
      "node --test scripts/custom-ui-bridge.test.mjs scripts/publish-custom-ui.test.mjs scripts/sync-custom-ui.test.mjs",
      BUILD_DIR,
      "The bridge tests failed.",
    );
    await run(
      "vp test run --project unit src/custom src/session-logic.test.ts",
      NodePath.join(BUILD_DIR, "apps", "web"),
      "The custom UI tests failed.",
    );
    updateDocs(fromTag, toTag);

    writeStatus({ state: "running", step: "build", ...common });
    await run("node scripts/publish-custom-ui.mjs", BUILD_DIR, "The build or publish failed.");

    const newTip = git(["rev-parse", "HEAD"], BUILD_DIR);
    const notes = [moveBranch(repo, tip, newTip), push(repo, tip, newTip)].filter(Boolean);
    notes.forEach((note) => log(note));
    log(`Published ${installed} at ${newTip}`);
    writeStatus({
      state: "current",
      version: installed,
      tip: newTip,
      from: base,
      notes,
      log: LOG_PATH,
    });
  } catch (error) {
    log(`Failed: ${error.message}`);
    writeStatus({ state: "failed", error: error.message, ...common });
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === NodeURL.pathToFileURL(process.argv[1]).href) {
  await main();
}

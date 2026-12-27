#!/usr/bin/env node
// Keeps the custom frontend on the installed T3 Code's release: [--retry]. Run by the scheduled
// task and the bridge. Rebases custom-ui in its own worktree; when that conflicts or won't build,
// builds the new release with the custom files and every hook that still applies, so an update
// never leaves T3 Code on a stale frontend. See "After a T3 Code update" in CUSTOM_UI.md.
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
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
 * Whether to try a sync now: T3 Code is newer than the branch, or the branch is on the installed
 * release but that build was never published (say, after a fix for a failed sync). A failure is
 * not retried for the same release and commits until a new commit, a newer release or --retry.
 */
export function shouldSync({ installed, base, tip, last, retry }) {
  if (!installed || !base || compareVersions(installed, base) < 0) return false;
  const published = last?.state === "current" && last.version === installed && last.tip === tip;
  if (published) return false;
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
const DEPS_HASH_PATH = NodePath.join(BUILD_DIR, "node_modules", ".custom-ui-deps-hash");

function computeWebDepsHash(dir) {
  const hash = NodeCrypto.createHash("sha256");
  const files = [
    NodePath.join(dir, "pnpm-lock.yaml"),
    NodePath.join(dir, "apps", "web", "package.json"),
    NodePath.join(dir, "packages", "contracts", "package.json"),
    NodePath.join(dir, "packages", "shared", "package.json"),
    NodePath.join(dir, "packages", "client-runtime", "package.json"),
  ];
  for (const file of files) {
    if (NodeFS.existsSync(file)) {
      hash.update(file);
      hash.update(NodeFS.readFileSync(file));
    }
  }
  return hash.digest("hex");
}

function canSkipInstall(dir) {
  const webModules = NodePath.join(dir, "apps", "web", "node_modules");
  if (!NodeFS.existsSync(webModules) || !NodeFS.existsSync(DEPS_HASH_PATH)) return false;
  try {
    return NodeFS.readFileSync(DEPS_HASH_PATH, "utf8").trim() === computeWebDepsHash(dir);
  } catch {
    return false;
  }
}

function recordInstallHash(dir) {
  try {
    NodeFS.mkdirSync(NodePath.dirname(DEPS_HASH_PATH), { recursive: true });
    NodeFS.writeFileSync(DEPS_HASH_PATH, computeWebDepsHash(dir));
  } catch {}
}

async function install() {
  if (canSkipInstall(BUILD_DIR)) {
    log("Skipping vp install: web dependencies unchanged.");
    return;
  }
  // Prefer local pnpm store and skip lifecycle scripts on the first attempts so updates stay fast.
  const tries = [
    "--frozen-lockfile --prefer-offline --ignore-scripts",
    "--frozen-lockfile --prefer-offline",
    "--no-frozen-lockfile --prefer-offline",
  ];
  for (const [index, flag] of tries.entries()) {
    try {
      await run(`${INSTALL} ${flag}`, BUILD_DIR, "The package install failed.", 30 * MINUTE);
      recordInstallHash(BUILD_DIR);
      return;
    } catch (error) {
      log(`Install attempt ${index + 1}: ${error.message}`);
    }
  }
  throw new Error("The package install failed three times. See the log.");
}

/** Tests are advice here: a failing one is logged and noted, never a reason to skip the update. */
async function runChecks(notes) {
  const checks = [
    [
      "node --test scripts/custom-ui-bridge.test.mjs scripts/publish-custom-ui.test.mjs scripts/sync-custom-ui.test.mjs",
      BUILD_DIR,
      "The bridge tests failed.",
    ],
    [
      "vp test run --project unit src/custom",
      NodePath.join(BUILD_DIR, "apps", "web"),
      "The custom UI tests failed.",
    ],
  ];
  for (const [command, cwd, label] of checks) {
    try {
      await run(command, cwd, label);
    } catch (error) {
      notes.push(`${error.message} The update went ahead anyway.`);
    }
  }
}

const buildAndPublish = () =>
  run("node scripts/publish-custom-ui.mjs --force", BUILD_DIR, "The build or publish failed.");

// Files a hook may not carry onto another release: they belong to the release itself.
const NEVER_PATCH = new Set(["pnpm-lock.yaml", "package.json"]);

/** Upstream files custom-ui changes, and the files it adds, relative to its base release. */
function customChanges(repo, fromTag, tip) {
  const list = (filter) =>
    git(["diff", "--name-only", `--diff-filter=${filter}`, fromTag, tip], repo)
      .split("\n")
      .filter(Boolean);
  return {
    added: list("A"),
    patched: list("M").filter((file) => !NEVER_PATCH.has(NodePath.basename(file))),
  };
}

/**
 * The fallback build: the new release, the custom files on top, then each upstream hook on its
 * own, three-way. A hook that conflicts is left out and named in `skipped`.
 */
function overlay(repo, fromTag, toTag, tip, only) {
  prepareWorktree(repo, toTag);
  const { added, patched } = customChanges(repo, fromTag, tip);
  for (let i = 0; i < added.length; i += 100) {
    git(["checkout", tip, "--", ...added.slice(i, i + 100)], BUILD_DIR);
  }
  const skipped = [];
  for (const file of patched) {
    if (only && !only.includes(file)) {
      skipped.push(file);
      continue;
    }
    const diff = git(["diff", "--full-index", "--binary", fromTag, tip, "--", file], repo);
    const patchPath = NodePath.join(T3_DIR, "custom-ui-hook.patch");
    NodeFS.writeFileSync(patchPath, `${diff}\n`);
    try {
      git(["apply", "--3way", "--whitespace=nowarn", patchPath], BUILD_DIR);
    } catch {
      try {
        git(["checkout", "--force", toTag, "--", file], BUILD_DIR);
      } catch {}
      skipped.push(file);
    }
  }
  // --3way stages what it applies; nothing here is committed, so leave the index alone.
  git(["reset", "-q"], BUILD_DIR);
  return { patched, skipped };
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

  if (!shouldSync({ installed, base, tip, last, retry })) return;
  if (!takeLock()) return;

  const fromTag = `v${base}`;
  const toTag = `v${installed}`;
  const common = { from: base, to: installed, tip, log: LOG_PATH };
  log(fromTag === toTag ? `Publish ${installed} at ${tip}` : `Sync ${base} -> ${installed}`);
  writeStatus({ state: "running", step: "rebase", ...common });
  const notes = [];

  try {
    git(["fetch", "-q", "--no-tags", "upstream", `refs/tags/${toTag}:refs/tags/${toTag}`], repo);
  } catch (error) {
    // Already fetched by an earlier run, or offline: the tag may still be here.
    log(`Fetching ${toTag}: ${error.message.split("\n")[0]}`);
  }

  // 1. The clean path: rebase, so custom-ui itself moves to the new release.
  const withChecks = process.argv.includes("--with-checks");
  try {
    prepareWorktree(repo, tip);
    if (fromTag !== toTag) rebase(fromTag, toTag);
    writeStatus({ state: "running", step: "install", ...common });
    await install();
    if (withChecks) {
      writeStatus({ state: "running", step: "checks", ...common });
      await runChecks(notes);
    }
    writeStatus({ state: "running", step: "build", ...common });
    await buildAndPublish();

    const newTip = git(["rev-parse", "HEAD"], BUILD_DIR);
    if (newTip !== tip) {
      notes.push(...[moveBranch(repo, tip, newTip), push(repo, tip, newTip)].filter(Boolean));
    }
    notes.forEach((note) => log(note));
    log(`Published ${installed} at ${newTip}`);
    // Keyed on the old tip when the branch stayed put, so the next run doesn't redo this.
    const keyTip = git(["rev-parse", BRANCH], repo);
    writeStatus({
      state: "current",
      version: installed,
      tip: keyTip,
      from: base,
      notes,
      skipped: [],
      log: LOG_PATH,
    });
    return;
  } catch (error) {
    log(`Rebase path: ${error.message}`);
    notes.push(`${error.message} Built the new release with the custom files on top instead.`);
  }

  // 2. The fallback: the new release with the custom files and every hook that still applies.
  //    When that won't build, drop the hooks one rung at a time down to the release alone.
  try {
    const { patched } = customChanges(repo, fromTag, tip);
    const ladder = [null, patched.filter((file) => file.endsWith("/main.tsx")), []];
    let lastError = null;
    for (const only of ladder) {
      writeStatus({ state: "running", step: "overlay", ...common });
      const { skipped } = overlay(repo, fromTag, toTag, tip, only);
      if (skipped.length) log(`Hooks left out: ${skipped.join(", ")}`);
      try {
        writeStatus({ state: "running", step: "install", ...common });
        await install();
        writeStatus({ state: "running", step: "build", ...common });
        await buildAndPublish();
      } catch (error) {
        lastError = error;
        log(`Overlay build without ${skipped.length} hooks: ${error.message}`);
        continue;
      }
      notes.forEach((note) => log(note));
      log(`Published ${installed} (overlay on ${toTag}), hooks left out: ${skipped.length}`);
      writeStatus({
        state: "current",
        version: installed,
        tip,
        from: base,
        notes,
        skipped,
        log: LOG_PATH,
      });
      return;
    }
    throw lastError ?? new Error("The build failed.");
  } catch (error) {
    log(`Failed: ${error.message}`);
    writeStatus({ state: "failed", error: error.message, ...common });
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === NodeURL.pathToFileURL(process.argv[1]).href) {
  await main();
}

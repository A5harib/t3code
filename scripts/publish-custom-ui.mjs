#!/usr/bin/env node
// Builds the custom frontend into the folder T3 Code loads: [--check] [--skip-build] [--force] [--to <folder>]
// An open window still asks for its old chunks and reloads when index.html changes, so new files go
// in first, index.html last, and old chunks stay for a week.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

const REPO = NodePath.resolve(NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)), "..");
const WEB = NodePath.join(REPO, "apps", "web");
export const LIVE_DIR = NodePath.join(NodeOS.homedir(), ".t3", "custom-frontend");
const KEEP_OLD_MS = 7 * 24 * 60 * 60 * 1000;

function listFiles(root) {
  return NodeFS.readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => NodePath.relative(root, NodePath.join(entry.parentPath, entry.name)));
}

function sameFile(a, b) {
  const left = NodeFS.readFileSync(a);
  const right = NodeFS.readFileSync(b);
  return left.equals(right);
}

export function publish(from, to, now = Date.now()) {
  if (!NodeFS.existsSync(NodePath.join(from, "index.html"))) {
    throw new Error(`${from} has no index.html. Build first.`);
  }
  NodeFS.mkdirSync(to, { recursive: true });
  const files = listFiles(from).filter((file) => !file.endsWith(".map"));
  const current = new Set(files);
  let added = 0;
  const stamp = new Date(now);

  for (const file of files.filter((name) => name !== "index.html")) {
    const target = NodePath.join(to, file);
    NodeFS.mkdirSync(NodePath.dirname(target), { recursive: true });
    if (!NodeFS.existsSync(target) || !sameFile(NodePath.join(from, file), target)) {
      NodeFS.copyFileSync(NodePath.join(from, file), target);
      added += 1;
    }
    // The age of a file is how long ago a build last used it.
    NodeFS.utimesSync(target, stamp, stamp);
  }

  const index = NodePath.join(to, "index.html");
  const changed = !NodeFS.existsSync(index) || !sameFile(NodePath.join(from, "index.html"), index);
  if (changed) {
    const next = NodePath.join(to, ".index.html.next");
    NodeFS.copyFileSync(NodePath.join(from, "index.html"), next);
    NodeFS.renameSync(next, index);
  }

  let removed = 0;
  for (const file of listFiles(to)) {
    const target = NodePath.join(to, file);
    if (current.has(file) || now - NodeFS.statSync(target).mtimeMs < KEEP_OLD_MS) continue;
    NodeFS.rmSync(target);
    removed += 1;
  }
  return { added, removed, changed };
}

/** The release this branch is based on, such as "0.1.16-nightly.20261211.6068". */
function baseVersion() {
  return NodeChildProcess.execFileSync(
    "git",
    ["describe", "--tags", "--abbrev=0", "--match", "v*"],
    {
      cwd: REPO,
      encoding: "utf8",
    },
  )
    .trim()
    .slice(1);
}

/** Read from the installed app itself: T3 Code's own version file can lag behind an update. */
export function installedVersion() {
  const exe = NodePath.join(
    process.env.LOCALAPPDATA ?? "",
    "Programs/t3code/T3 Code (Nightly).exe",
  );
  if (!NodeFS.existsSync(exe)) return null;
  return NodeChildProcess.execFileSync(
    "powershell.exe",
    ["-NoProfile", "-Command", "(Get-Item -LiteralPath $env:T3_EXE).VersionInfo.FileVersion"],
    { encoding: "utf8", env: { ...process.env, T3_EXE: exe }, windowsHide: true },
  ).trim();
}

export function versionProblem(base, installed) {
  if (!installed || base === installed) return null;
  return [
    `This branch is built on ${base}, but T3 Code ${installed} is installed.`,
    'Follow "After a T3 Code update" in CUSTOM_UI.md, or pass --force to publish anyway.',
  ].join("\n");
}

function build(version) {
  // A frontend built with a fixed server address would not talk to the app that loads it.
  const { VITE_HTTP_URL: _http, VITE_WS_URL: _ws, ...env } = process.env;
  // package.json holds the last stable version, and the app shows a mismatch banner for that.
  env.APP_VERSION = version;
  // Skip sourcemaps (publish strips .map files anyway), multi-locale GT transform, and license
  // manifest generation so custom UI builds finish in ~20s instead of ~85s.
  env.T3CODE_WEB_SOURCEMAP = "0";
  env.T3CODE_CUSTOM_UI_FAST = "1";
  // The release's own vite-plus, so a global `vp` of another version can't break the build.
  const bin = NodePath.join(WEB, "node_modules", ".bin");
  const local = ["vp.cmd", "vp"].map((name) => NodePath.join(bin, name)).find(NodeFS.existsSync);
  const vp = local ? `"${local}"` : "vp";
  const result = NodeChildProcess.spawnSync(`${vp} build`, {
    cwd: WEB,
    env,
    stdio: "inherit",
    shell: true,
  });
  if (result.status !== 0) throw new Error("The build failed, so nothing was published.");
}

if (process.argv[1] && import.meta.url === NodeURL.pathToFileURL(process.argv[1]).href) {
  const toIndex = process.argv.indexOf("--to");
  const to = toIndex === -1 ? LIVE_DIR : NodePath.resolve(process.argv[toIndex + 1]);
  const version = baseVersion();
  const problem = versionProblem(version, installedVersion());
  if (problem) {
    console.error(problem);
    if (process.argv.includes("--check") || !process.argv.includes("--force")) process.exit(1);
  }
  if (process.argv.includes("--check")) {
    console.log(`The custom frontend matches T3 Code ${version}.`);
    process.exit(0);
  }
  if (!process.argv.includes("--skip-build")) build(version);
  const { added, removed, changed } = publish(NodePath.join(WEB, "dist"), to);
  console.log(`Published to ${to}: ${added} new files, ${removed} old ones removed.`);
  console.log(changed ? "An open window reloads once." : "Same build, so no window reloads.");
}

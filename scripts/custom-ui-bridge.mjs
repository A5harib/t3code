#!/usr/bin/env node
// Localhost-only sidecar bridge (127.0.0.1:47391) for the T3 Code custom UI.
// Zero external dependencies; reads existing local files & invokes surf/node only on user action.

import * as NodeFS from "node:fs";
import * as NodeHttp from "node:http";
import * as NodeNet from "node:net";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeCrypto from "node:crypto";
import * as NodeChildProcess from "node:child_process";
import * as NodeUtil from "node:util";
import * as NodeURL from "node:url";

const execFileAsync = NodeUtil.promisify(NodeChildProcess.execFile);

export const BRIDGE_HOST = "127.0.0.1";
export const BRIDGE_PORT = 47391;

const HOME = NodeOS.homedir();
const PATHS = {
  pidFile: NodePath.join(HOME, ".t3", "custom-ui-bridge.pid"),
  claudeLive: NodePath.join(HOME, ".claude", "claude-usage-live.json"),
  claudeRefreshFlag: NodePath.join(HOME, ".claude", "claude-usage-refresh.flag"),
  t3Settings: NodePath.join(HOME, ".t3", "userdata", "settings.json"),
  syncStatus: NodePath.join(HOME, ".t3", "custom-ui-sync.json"),
  surfExe: NodePath.join(HOME, ".local", "bin", "surf.EXE"),
  surfHomes: [
    process.env.SURF_HOME || null,
    process.env.LOCALAPPDATA ? NodePath.join(process.env.LOCALAPPDATA, "surf") : null,
    NodePath.join(HOME, ".surf"),
    "C:\\Users\\WorkHorizon\\Desktop\\html\\cli\\home",
  ].filter(Boolean),
  // Each PC keeps these projects in a different place: the first folder that exists wins.
  linkedinRoot: firstExisting(process.env.T3_CUSTOM_LINKEDIN_ROOT, [
    "C:\\Users\\WorkHorizon\\Desktop\\ashariblinkedin",
    NodePath.join(HOME, ".t3", "projects", "ashariblinkedin"),
  ]),
  moxelRoot: firstExisting(process.env.T3_CUSTOM_MOXEL_ROOT, [
    "C:\\Users\\WorkHorizon\\Desktop\\html\\next\\five-times",
    NodePath.join(HOME, "Desktop", "html", "next", "moxel"),
  ]),
  blinkedRoot: firstExisting(process.env.T3_CUSTOM_BLINKED_ROOT, [
    "C:\\Users\\WorkHorizon\\Desktop\\blinked\\blinked-content",
    NodePath.join(HOME, "Desktop", "blinked", "blinked-content"),
  ]),
};

function firstExisting(override, candidates) {
  if (override) return override;
  return candidates.find((candidate) => NodeFS.existsSync(candidate)) ?? candidates[0];
}

export const SYNC_TASK = "T3 custom UI sync";

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;
const GATE_ID_RE = /^gate_[A-Za-z0-9]+$/;

export function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (origin === "t3code://app" || origin === "t3code-dev://app") return true;
  try {
    const u = new URL(origin);
    return (
      (u.protocol === "http:" || u.protocol === "https:") &&
      (u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "[::1]")
    );
  } catch {
    return false;
  }
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  const src = String(text || "").replace(/^\uFEFF/, "");

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (src[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  const out = [];
  for (let r = 1; r < rows.length; r += 1) {
    const vals = rows[r];
    if (!vals || (vals.length === 1 && vals[0] === "")) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = vals[c] ?? "";
    }
    out.push(obj);
  }
  return out;
}

export function computeNextLinkedInSlot(logRows, nowMs = Date.now()) {
  // PKT is UTC+05:00 (no DST)
  const pkt = new Date(nowMs + 5 * 60 * 60 * 1000);
  const minutes = pkt.getUTCHours() * 60 + pkt.getUTCMinutes();
  const isSlotB = minutes >= 18 * 60 + 30 && minutes < 23 * 60;
  const slot = isSlotB ? "B" : "A";
  const slotLabel = isSlotB ? "11:00p" : "6:30p";
  const candidates = isSlotB ? ["founder", "hire"] : ["store", "client", "hire"];

  const lastSeen = new Map();
  logRows.forEach((row, index) => {
    const aud = String(row.aud || "")
      .trim()
      .toLowerCase();
    const date = String(row.date || "").trim();
    if (!aud || !date) return;
    const prev = lastSeen.get(aud);
    if (!prev || date > prev.date || (date === prev.date && index > prev.index)) {
      lastSeen.set(aud, { date, index });
    }
  });

  let nextAud = candidates[0];
  let oldest = { date: "9999-99-99", index: Number.MAX_SAFE_INTEGER };
  for (const aud of candidates) {
    const info = lastSeen.get(aud);
    if (!info) {
      nextAud = aud;
      break;
    }
    if (info.date < oldest.date || (info.date === oldest.date && info.index < oldest.index)) {
      oldest = info;
      nextAud = aud;
    }
  }

  return { slot, slotLabel, nextAud, candidates };
}

export function extractLatestSkipRateFromReviewMarkdown(mdText) {
  const lines = String(mdText || "").split(/\r?\n/);
  let currentHeaders = null;
  const found = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith("|")) {
      currentHeaders = null;
      continue;
    }
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells.length === 0) continue;
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;

    if (!currentHeaders) {
      const lower = cells.map((c) => c.toLowerCase());
      if (lower.some((c) => c === "skip" || c.includes("skip"))) {
        currentHeaders = lower;
      }
      continue;
    }

    const skipIdx = currentHeaders.findIndex((h) => h === "skip" || h.includes("skip"));
    if (skipIdx === -1 || skipIdx >= cells.length) continue;
    const m = cells[skipIdx].match(/(\d+(?:\.\d+)?)\s*%/);
    if (!m) continue;
    const reachIdx = currentHeaders.findIndex((h) => h === "reach" || h.includes("reach"));
    const reelIdx = currentHeaders.findIndex((h) => h === "reel" || h.includes("reel"));
    const reach =
      reachIdx !== -1 && cells[reachIdx]
        ? Number.parseFloat(cells[reachIdx].replace(/,/g, ""))
        : null;
    found.push({
      skipRate: Number.parseFloat(m[1]),
      reel: reelIdx !== -1 ? cells[reelIdx] : null,
      reach: Number.isFinite(reach) ? reach : null,
    });
  }
  return found.length > 0 ? found[0] : null;
}

function safeReadJson(filePath) {
  try {
    return JSON.parse(NodeFS.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function safeStat(filePath) {
  try {
    return NodeFS.statSync(filePath);
  } catch {
    return null;
  }
}

function pidAlive(pid) {
  const num = Number(pid);
  if (!Number.isInteger(num) || num <= 0) return false;
  try {
    process.kill(num, 0);
    return true;
  } catch {
    return false;
  }
}

function probeLoopbackPort(origin, timeoutMs = 250) {
  return new Promise((resolve) => {
    let port;
    let host;
    try {
      const u = new URL(origin);
      host = u.hostname;
      port = Number(u.port || (u.protocol === "https:" ? 443 : 80));
      if (!["127.0.0.1", "localhost", "::1"].includes(host) || !port) {
        return resolve(false);
      }
    } catch {
      return resolve(false);
    }
    const socket = NodeNet.createConnection({
      host: host === "localhost" ? "127.0.0.1" : host,
      port,
    });
    const done = (ok) => {
      socket.removeAllListeners();
      try {
        socket.destroy();
      } catch {}
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

function existingSurfHomes() {
  const seen = new Set();
  const list = [];
  for (const candidate of PATHS.surfHomes) {
    const resolved = NodePath.resolve(candidate);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    if (NodeFS.existsSync(resolved)) list.push(resolved);
  }
  return list;
}

function listSurfProfileDirs() {
  const entries = [];
  const seenProfiles = new Set();
  const bases = existingSurfHomes();

  for (const base of bases) {
    if (!seenProfiles.has("default")) {
      seenProfiles.add("default");
      entries.push({ name: "default", base, dir: base });
    }
    const profilesDir = NodePath.join(base, "profiles");
    try {
      const dirs = NodeFS.readdirSync(profilesDir, { withFileTypes: true });
      for (const d of dirs) {
        if (!d.isDirectory() || !NAME_RE.test(d.name)) continue;
        if (seenProfiles.has(d.name)) continue;
        seenProfiles.add(d.name);
        entries.push({ name: d.name, base, dir: NodePath.join(profilesDir, d.name) });
      }
    } catch {}
  }
  return entries;
}

// Profile files are polled, so a parse is reused until the file changes.
const jsonCache = new Map(); // path -> { key, value }

function readJsonCached(filePath) {
  const stat = safeStat(filePath);
  if (!stat) {
    jsonCache.delete(filePath);
    return null;
  }
  const key = `${stat.mtimeMs}:${stat.size}`;
  const cached = jsonCache.get(filePath);
  if (cached?.key === key) return cached.value;
  const value = safeReadJson(filePath);
  jsonCache.set(filePath, { key, value });
  return value;
}

// Reads the tab owners Surf saves to disk. Never poll `surf agents` here: each call starts a
// process and resets the daemon's idle timer, so hidden Chromes would never shut down.
export function agentsFromTabs(tabs, profile) {
  const byId = new Map();
  for (const [url, id] of Object.entries(tabs || {})) {
    if (typeof id !== "string" || !id) continue;
    const agent = byId.get(id);
    if (agent) agent.tabCount += 1;
    else byId.set(id, { id, profile, tabCount: 1, url });
  }
  return [...byId.values()];
}

const DAEMON_START_RE = /^\[[^\]]+\] surf daemon \d+ on /gm;

export function countDaemonStarts(logText) {
  return (String(logText || "").match(DAEMON_START_RE) ?? []).length;
}

const usageCache = new Map(); // daemon.log path -> { key, launches }

/** How often a profile's browser was started, and when it was last in use. */
function readProfileUsage(dir) {
  const logPath = NodePath.join(dir, "daemon.log");
  const stat = safeStat(logPath);
  if (!stat) return { launches: 0, lastUsedAt: null };
  const key = `${stat.mtimeMs}:${stat.size}`;
  let cached = usageCache.get(logPath);
  if (cached?.key !== key) {
    let text = "";
    try {
      text = NodeFS.readFileSync(logPath, "utf8");
    } catch {}
    cached = { key, launches: countDaemonStarts(text) };
    usageCache.set(logPath, cached);
  }
  return { launches: cached.launches, lastUsedAt: Math.round(stat.mtimeMs) };
}

export function sortProfilesByUse(profiles) {
  return [...profiles].sort(
    (a, b) =>
      b.launches - a.launches ||
      (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) ||
      a.name.localeCompare(b.name),
  );
}

/** The Claude profiles T3 has enabled, in its settings order. Null when the settings can't be read. */
export function claudeProfilesFromSettings(settings) {
  const instances = settings?.providerInstances;
  if (!instances || typeof instances !== "object") return null;
  // T3 runs its default Claude instance even when settings never mention it.
  const all = instances.claudeAgent
    ? instances
    : { claudeAgent: { driver: "claudeAgent", displayName: "Work" }, ...instances };
  return Object.entries(all)
    .filter(([, inst]) => inst?.driver === "claudeAgent" && inst.enabled !== false)
    .map(([instanceId, inst]) => ({
      instanceId,
      label: inst.displayName || instanceId,
      color: inst.accentColor || null,
    }));
}

/** Keep only accounts that are signed in and still enabled in T3, with T3's name and color. */
export function selectClaudeAccounts(accounts, profiles) {
  const signedIn = accounts.filter((a) => a && a.fetchError !== "Not logged in");
  if (!profiles) return signedIn;
  return profiles.flatMap((profile) => {
    const account = signedIn.find((a) =>
      a.instanceId
        ? a.instanceId === profile.instanceId
        : String(a.id).toLowerCase() === profile.label.toLowerCase(),
    );
    if (!account) return [];
    return [{ ...account, label: profile.label, color: profile.color ?? account.color ?? null }];
  });
}

function readClaudeLimits() {
  const stat = safeStat(PATHS.claudeLive);
  const data = safeReadJson(PATHS.claudeLive);
  const fileMtime = stat ? stat.mtimeMs : null;
  const accounts = selectClaudeAccounts(
    Array.isArray(data?.accounts) ? data.accounts : [],
    claudeProfilesFromSettings(safeReadJson(PATHS.t3Settings)),
  );
  const stale = fileMtime ? Date.now() - fileMtime > 15 * 60 * 1000 : true;
  return { accounts, fileMtime, stale };
}

async function readSurfState() {
  const entries = listSurfProfileDirs();
  const bases = existingSurfHomes();
  let currentProfile = "default";
  for (const base of bases) {
    try {
      const cur = NodeFS.readFileSync(NodePath.join(base, "current"), "utf8").trim();
      if (cur && NAME_RE.test(cur)) {
        currentProfile = cur;
        break;
      }
    } catch {}
  }

  const profiles = [];
  const viewers = [];
  const gates = [];
  const cooldowns = [];
  const agents = [];
  const now = Date.now();

  for (const entry of entries) {
    // 1. viewer.json
    const v = readJsonCached(NodePath.join(entry.dir, "viewer.json"));
    if (v && typeof v.url === "string" && typeof v.origin === "string") {
      const live = await probeLoopbackPort(v.origin);
      if (live) {
        viewers.push({
          profile: entry.name,
          url: v.url,
          origin: v.origin,
          msg: v.msg || "Human input needed",
          agent: v.agent || "",
          mode: v.mode || "url",
          t: v.t || now,
        });
      }
    }

    // 2. approvals.json
    const appr = readJsonCached(NodePath.join(entry.dir, "approvals.json"));
    if (appr && appr.gates && typeof appr.gates === "object") {
      for (const g of Object.values(appr.gates)) {
        if (!g || g.status !== "pending" || !(g.expiresAt > now)) continue;
        gates.push({
          id: g.id,
          profile: entry.name,
          level: g.level || "confirm",
          status: g.status,
          cmd: g.cmd || "",
          target: g.target || "",
          targetText: g.targetText || "",
          note: g.note || "",
          url: g.url || "",
          title: g.title || "",
          formSummary: Array.isArray(g.formSummary) ? g.formSummary : [],
          agent: g.agent || "",
          createdAt: g.createdAt || now,
          expiresAt: g.expiresAt,
          hasPreview: Boolean(g.shotPath && NodeFS.existsSync(g.shotPath)),
        });
      }
    }

    // 3. ledger.json cooldowns
    const ledger = readJsonCached(NodePath.join(entry.dir, "ledger.json"));
    if (ledger && ledger.domains && typeof ledger.domains === "object") {
      for (const [domain, info] of Object.entries(ledger.domains)) {
        const c = info?.cooldown;
        if (!c || !(c.until > now)) continue;
        cooldowns.push({
          profile: entry.name,
          domain,
          until: c.until,
          agent: c.agent || "",
          kind: c.kind || "",
          reason: c.reason || "",
        });
      }
    }

    // 4. usage and agents
    const running = pidAlive(readJsonCached(NodePath.join(entry.dir, "daemon.json"))?.pid);
    if (running) {
      agents.push(
        ...agentsFromTabs(readJsonCached(NodePath.join(entry.dir, "agent-tabs.json")), entry.name),
      );
    }
    profiles.push({ name: entry.name, running, ...readProfileUsage(entry.dir) });
  }

  return {
    available: NodeFS.existsSync(PATHS.surfExe),
    currentProfile,
    profiles: sortProfilesByUse(profiles),
    agents,
    cooldowns,
    viewers,
    gates,
  };
}

function findGateShotPath(profile, gateId) {
  if (!GATE_ID_RE.test(gateId)) return null;
  const entries = listSurfProfileDirs().filter((e) => e.name === profile);
  for (const entry of entries) {
    const appr = safeReadJson(NodePath.join(entry.dir, "approvals.json"));
    const gate = appr?.gates?.[gateId];
    if (!gate?.shotPath) continue;
    const resolvedShot = NodePath.resolve(gate.shotPath);
    const resolvedBase = NodePath.resolve(entry.base) + NodePath.sep;
    if (!resolvedShot.startsWith(resolvedBase)) continue;
    if (NodeFS.existsSync(resolvedShot)) return resolvedShot;
  }
  return null;
}

function readLinkedInQuota() {
  const actionsPath = NodePath.join(PATHS.linkedinRoot, "tools", "data", "actions.jsonl");
  const logPath = NodePath.join(PATHS.linkedinRoot, "posts", "log.csv");
  const statsPath = NodePath.join(PATHS.linkedinRoot, "tools", "data", "stats.csv");

  const now = Date.now();
  const cutoff = now - 24 * 60 * 60 * 1000;
  let posts = 0;
  let connects = 0;
  let comments = 0;
  let dms = 0;
  let lastActionAt = null;

  try {
    const lines = NodeFS.readFileSync(actionsPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const rec = JSON.parse(line);
        if (!rec || rec.ok !== true) continue;
        const ts = Date.parse(rec.at);
        if (!Number.isFinite(ts)) continue;
        if (!lastActionAt || ts > lastActionAt) lastActionAt = ts;
        if (ts < cutoff) continue;
        if (rec.type === "post") posts += 1;
        else if (rec.type === "connect") connects += 1;
        else if (rec.type === "comment") comments += 1;
        else if (rec.type === "dm") dms += 1;
      } catch {}
    }
  } catch {}

  let logRows = [];
  try {
    logRows = parseCsv(NodeFS.readFileSync(logPath, "utf8"));
  } catch {}
  const next = computeNextLinkedInSlot(logRows, now);

  let followers = null;
  let impressions7d = null;
  let profileViewers90d = null;
  try {
    const statRows = parseCsv(NodeFS.readFileSync(statsPath, "utf8"));
    for (let i = statRows.length - 1; i >= 0; i -= 1) {
      const r = statRows[i];
      if (r.followers) {
        followers = Number.parseInt(r.followers, 10);
        impressions7d = r.impressions_7d ? Number.parseInt(r.impressions_7d, 10) : null;
        profileViewers90d = r.profile_viewers_90d
          ? Number.parseInt(r.profile_viewers_90d, 10)
          : null;
        break;
      }
    }
  } catch {}

  return {
    posts,
    maxPosts: 3,
    connects,
    maxConnects: 14,
    comments,
    maxComments: 20,
    dms,
    ...next,
    followers,
    impressions7d,
    profileViewers90d,
    lastActionAt,
  };
}

function readMoxelStatus() {
  const dailyPath = NodePath.join(PATHS.moxelRoot, "social", "ig-comments", "daily-stats.csv");
  const latestJsonPath = NodePath.join(PATHS.moxelRoot, "social", "reel-stats-latest.json");
  const lockPath = NodePath.join(PATHS.moxelRoot, ".claude", "memory", "ig-spam-restriction.md");
  const socialDir = NodePath.join(PATHS.moxelRoot, "social");

  let latestClicks = null;
  let latestClicksDate = null;
  let latestReach = null;
  let followers = null;
  try {
    const rows = parseCsv(NodeFS.readFileSync(dailyPath, "utf8"));
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const r = rows[i];
      if (followers === null && r.followers) followers = Number.parseInt(r.followers, 10);
      if (latestClicks === null && r.website_clicks !== "") {
        latestClicks = Number.parseInt(r.website_clicks, 10);
        latestClicksDate = r.date;
        latestReach = r.reach ? Number.parseInt(r.reach, 10) : null;
      }
      if (followers !== null && latestClicks !== null) break;
    }
  } catch {}

  let skipRate = null;
  let skipReel = null;
  let skipReach = null;
  let skipSource = null;

  const jsonStats = safeReadJson(latestJsonPath);
  if (Array.isArray(jsonStats)) {
    const reel = jsonStats.find(
      (x) => x && x.type === "REELS" && typeof x.reels_skip_rate === "number",
    );
    if (reel) {
      skipRate = Math.round(reel.reels_skip_rate * 10) / 10;
      skipReel = (reel.cap || "").slice(0, 60) || "Latest reel";
      skipReach = typeof reel.reach === "number" ? reel.reach : null;
      skipSource = "api";
    }
  }

  if (skipRate === null) {
    try {
      const reviews = NodeFS.readdirSync(socialDir)
        .filter((f) => /^review-.*\.md$/i.test(f))
        .sort();
      for (let i = reviews.length - 1; i >= 0; i -= 1) {
        const parsed = extractLatestSkipRateFromReviewMarkdown(
          NodeFS.readFileSync(NodePath.join(socialDir, reviews[i]), "utf8"),
        );
        if (parsed) {
          skipRate = parsed.skipRate;
          skipReel = parsed.reel || reviews[i].replace(/\.md$/i, "");
          skipReach = parsed.reach;
          skipSource = reviews[i];
          break;
        }
      }
    } catch {}
  }

  let igCommentLocked = false;
  try {
    const lockText = NodeFS.readFileSync(lockPath, "utf8");
    igCommentLocked =
      /all comment sprees paused|run no ig-comments spree|Comment sprees still wait/i.test(
        lockText,
      );
  } catch {}

  return {
    skipRate,
    skipReel,
    skipReach,
    skipSource,
    latestClicks,
    latestClicksDate,
    latestReach,
    followers,
    igCommentLocked,
  };
}

function pktDateString(ms = Date.now()) {
  const pkt = new Date(ms + 5 * 60 * 60 * 1000);
  return pkt.toISOString().slice(0, 10);
}

function newestDirActivityMs(dirPath, filterRe) {
  let latest = null;
  let todayCount = 0;
  const today = pktDateString();
  try {
    for (const entry of NodeFS.readdirSync(dirPath, { withFileTypes: true })) {
      if (filterRe && !filterRe.test(entry.name)) continue;
      const st = safeStat(NodePath.join(dirPath, entry.name));
      if (!st) continue;
      if (!latest || st.mtimeMs > latest) latest = st.mtimeMs;
      if (entry.name.startsWith(today) || pktDateString(st.mtimeMs) === today) {
        todayCount += 1;
      }
    }
  } catch {}
  return { latestAt: latest, todayCount };
}

function readTodayDiskStats() {
  const today = pktDateString();
  const li = readLinkedInQuota();

  // Job apps from applications.csv
  let jobAppsToday = 0;
  let jobAppsLastAt = null;
  try {
    const apps = parseCsv(
      NodeFS.readFileSync(NodePath.join(PATHS.linkedinRoot, "jobs", "applications.csv"), "utf8"),
    );
    for (const row of apps) {
      if (row.date === today) jobAppsToday += 1;
    }
    const jobStat = newestDirActivityMs(
      NodePath.join(PATHS.linkedinRoot, "jobs"),
      /^2026-.*-run\.md$/i,
    );
    jobAppsLastAt = jobStat.latestAt;
  } catch {}

  const dmFiles = newestDirActivityMs(NodePath.join(PATHS.linkedinRoot, "outreach"), /\.md$/i);
  const moxelPosted = newestDirActivityMs(NodePath.join(PATHS.moxelRoot, "social", "posted"));
  const blinkedSocial = newestDirActivityMs(
    PATHS.blinkedRoot ? NodePath.join(PATHS.blinkedRoot, "social") : "",
    /^2026-/,
  );

  const latestReelAt = Math.max(moxelPosted.latestAt || 0, blinkedSocial.latestAt || 0) || null;
  const reelTodayCount = moxelPosted.todayCount + blinkedSocial.todayCount;

  return {
    today,
    jobs: {
      linkedin_posts: { countToday: li.posts, lastAt: li.lastActionAt },
      dms: {
        countToday: Math.max(li.dms, dmFiles.todayCount),
        lastAt: dmFiles.latestAt || li.lastActionAt,
      },
      job_apps: { countToday: jobAppsToday, lastAt: jobAppsLastAt },
      reel: { countToday: reelTodayCount, lastAt: latestReelAt },
      replies: { countToday: li.comments, lastAt: li.lastActionAt },
    },
  };
}

async function handleSurfAction(body) {
  const action = String(body?.action || "");
  const profile = String(body?.profile || "default");
  if (!NAME_RE.test(profile)) {
    return { status: 400, payload: { error: "Invalid profile name" } };
  }

  const entry = listSurfProfileDirs().find((e) => e.name === profile);
  const surfBase =
    entry?.base || existingSurfHomes()[0] || PATHS.surfHomes[PATHS.surfHomes.length - 1];
  const env = { ...process.env, SURF_HOME: surfBase, SURF_PROFILE: "", SURF_SESSION: "" };
  const prefix = profile !== "default" ? ["--profile", profile] : [];

  if (action === "show" || action === "hide") {
    // Opening can pull synced logins and restart Chrome first.
    const { stdout } = await execFileAsync(PATHS.surfExe, [...prefix, action], {
      timeout: 60000,
      windowsHide: true,
      env,
    });
    return { status: 200, payload: { ok: true, output: stdout.trim() } };
  }

  if (action === "sync") {
    const { stdout } = await execFileAsync(PATHS.surfExe, [...prefix, "sync", "pull"], {
      timeout: 60000,
      windowsHide: true,
      env,
    });
    return { status: 200, payload: { ok: true, output: stdout.trim() } };
  }

  if (action === "kill-agent") {
    const agentId = String(body?.agentId || "");
    if (!agentId || !/^[A-Za-z0-9._-]+$/.test(agentId)) {
      return { status: 400, payload: { error: "Invalid agentId" } };
    }
    const { stdout } = await execFileAsync(PATHS.surfExe, [...prefix, "kill-agent", agentId], {
      timeout: 6000,
      windowsHide: true,
      env,
    });
    return { status: 200, payload: { ok: true, output: stdout.trim() } };
  }

  if (action === "gate-approve" || action === "gate-reject") {
    const gateId = String(body?.id || "");
    if (!GATE_ID_RE.test(gateId)) {
      return { status: 400, payload: { error: "Invalid gate id" } };
    }
    if (!entry) {
      return { status: 404, payload: { error: "Profile not found" } };
    }

    if (action === "gate-reject") {
      const args = [...prefix, "gate", "reject", gateId];
      if (typeof body?.reason === "string" && body.reason.trim()) {
        args.push("--reason", body.reason.trim().slice(0, 200));
      }
      const { stdout } = await execFileAsync(PATHS.surfExe, args, {
        timeout: 8000,
        windowsHide: true,
        env,
      });
      return { status: 200, payload: { ok: true, output: stdout.trim() } };
    }

    const appr = safeReadJson(NodePath.join(entry.dir, "approvals.json"));
    const gate = appr?.gates?.[gateId];
    if (!gate) {
      return { status: 404, payload: { error: "Gate not found or expired" } };
    }
    if (gate.level === "confirm") {
      const { stdout } = await execFileAsync(
        PATHS.surfExe,
        [...prefix, "gate", "approve", gateId, "--token", String(gate.token || "")],
        { timeout: 8000, windowsHide: true, env },
      );
      return { status: 200, payload: { ok: true, output: stdout.trim() } };
    }

    const pin = typeof body?.pin === "string" ? body.pin : "";
    if (!pin) {
      return {
        status: 400,
        payload: { error: "Human gate requires approval PIN or out-of-band approval URL" },
      };
    }
    const tmpFile = NodePath.join(NodeOS.tmpdir(), `surf-pin-${NodeCrypto.randomUUID()}.txt`);
    try {
      NodeFS.writeFileSync(tmpFile, pin, { mode: 0o600 });
      const { stdout } = await execFileAsync(
        PATHS.surfExe,
        [...prefix, "gate", "approve", gateId, "--secret-file", tmpFile],
        { timeout: 8000, windowsHide: true, env },
      );
      return { status: 200, payload: { ok: true, output: stdout.trim() } };
    } finally {
      try {
        NodeFS.unlinkSync(tmpFile);
      } catch {}
    }
  }

  return { status: 400, payload: { error: `Unknown surf action: ${action}` } };
}

/** Surf explains a failure on stderr; Node's own message is only the command line. */
export function surfErrorText(err) {
  if (err?.killed) return "Surf took too long to answer";
  const text = String(err?.stderr || err?.stdout || err?.message || err).trim();
  return text.split(/\r?\n/)[0].slice(0, 240);
}

function readRequestBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = "";
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        reject(new Error("Request body too large"));
        return;
      }
      raw += chunk;
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

export function createBridgeServer({ startedAt = Date.now() } = {}) {
  return NodeHttp.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (!isAllowedOrigin(origin)) {
      return sendJson(res, 403, { error: "Forbidden origin" });
    }
    const corsHeaders = {
      "Access-Control-Allow-Origin": origin || "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      Vary: "Origin",
    };

    if (req.method === "OPTIONS") {
      res.writeHead(204, { ...corsHeaders, "Cache-Control": "no-store" });
      return res.end();
    }

    const u = new URL(req.url || "/", `http://${BRIDGE_HOST}:${BRIDGE_PORT}`);

    try {
      if (req.method === "GET" && u.pathname === "/health") {
        return sendJson(res, 200, { ok: true, pid: process.pid, startedAt }, corsHeaders);
      }

      if (req.method === "GET" && u.pathname === "/api/limits") {
        return sendJson(res, 200, readClaudeLimits(), corsHeaders);
      }

      if (req.method === "POST" && u.pathname === "/api/limits/refresh") {
        NodeFS.mkdirSync(NodePath.dirname(PATHS.claudeRefreshFlag), { recursive: true });
        NodeFS.writeFileSync(PATHS.claudeRefreshFlag, String(Date.now()));
        return sendJson(res, 200, { ok: true }, corsHeaders);
      }

      if (req.method === "GET" && u.pathname === "/api/custom-ui/sync") {
        return sendJson(
          res,
          200,
          safeReadJson(PATHS.syncStatus) ?? { state: "unknown" },
          corsHeaders,
        );
      }

      if (req.method === "POST" && u.pathname === "/api/custom-ui/sync") {
        // Through Task Scheduler, so the sync outlives the bridge and any T3 session.
        try {
          await execFileAsync("schtasks.exe", ["/run", "/tn", SYNC_TASK], { windowsHide: true });
          return sendJson(res, 200, { ok: true }, corsHeaders);
        } catch {
          return sendJson(res, 500, { error: `The "${SYNC_TASK}" task is missing.` }, corsHeaders);
        }
      }

      if (req.method === "GET" && u.pathname === "/api/surf/state") {
        return sendJson(res, 200, await readSurfState(), corsHeaders);
      }

      if (req.method === "GET" && u.pathname === "/api/surf/gate-image") {
        const profile = u.searchParams.get("profile") || "default";
        const id = u.searchParams.get("id") || "";
        if (!NAME_RE.test(profile) || !GATE_ID_RE.test(id)) {
          return sendJson(res, 400, { error: "Invalid profile or id" }, corsHeaders);
        }
        const shotPath = findGateShotPath(profile, id);
        if (!shotPath) {
          return sendJson(res, 404, { error: "Preview not found" }, corsHeaders);
        }
        res.writeHead(200, {
          ...corsHeaders,
          "Content-Type": "image/png",
          "Cache-Control": "no-store",
        });
        return NodeFS.createReadStream(shotPath).pipe(res);
      }

      if (req.method === "POST" && u.pathname === "/api/surf/action") {
        const body = await readRequestBody(req);
        const result = await handleSurfAction(body).catch((err) => ({
          status: 500,
          payload: { error: surfErrorText(err) },
        }));
        return sendJson(res, result.status, result.payload, corsHeaders);
      }

      if (req.method === "GET" && u.pathname === "/api/projects/linkedin-quota") {
        return sendJson(res, 200, readLinkedInQuota(), corsHeaders);
      }

      if (req.method === "GET" && u.pathname === "/api/projects/moxel-status") {
        return sendJson(res, 200, readMoxelStatus(), corsHeaders);
      }

      if (req.method === "POST" && u.pathname === "/api/projects/moxel-refresh") {
        await execFileAsync(
          process.execPath,
          [
            NodePath.join(PATHS.moxelRoot, "scripts", "ig-reel-stats.mjs"),
            NodePath.join("social", "reel-stats-latest.json"),
          ],
          { cwd: PATHS.moxelRoot, timeout: 30000, windowsHide: true },
        );
        return sendJson(res, 200, readMoxelStatus(), corsHeaders);
      }

      if (req.method === "GET" && u.pathname === "/api/today") {
        return sendJson(res, 200, readTodayDiskStats(), corsHeaders);
      }

      return sendJson(res, 404, { error: "Not found" }, corsHeaders);
    } catch (err) {
      return sendJson(
        res,
        500,
        { error: err instanceof Error ? err.message : String(err) },
        corsHeaders,
      );
    }
  });
}

function isMainEntry() {
  if (!process.argv[1]) return false;
  try {
    return NodeURL.pathToFileURL(NodePath.resolve(process.argv[1])).href === import.meta.url;
  } catch {
    return false;
  }
}

if (isMainEntry()) {
  const server = createBridgeServer();
  server.on("error", (err) => {
    if (err && err.code === "EADDRINUSE") {
      console.log(`Bridge already listening on http://${BRIDGE_HOST}:${BRIDGE_PORT}`);
      process.exit(0);
    }
    console.error(err);
    process.exit(1);
  });
  server.listen(BRIDGE_PORT, BRIDGE_HOST, () => {
    try {
      NodeFS.mkdirSync(NodePath.dirname(PATHS.pidFile), { recursive: true });
      NodeFS.writeFileSync(PATHS.pidFile, String(process.pid));
    } catch {}
    console.log(
      `T3 Custom UI bridge listening on http://${BRIDGE_HOST}:${BRIDGE_PORT} (pid ${process.pid})`,
    );
  });
  const cleanup = () => {
    try {
      if (
        NodeFS.existsSync(PATHS.pidFile) &&
        Number(NodeFS.readFileSync(PATHS.pidFile, "utf8")) === process.pid
      ) {
        NodeFS.unlinkSync(PATHS.pidFile);
      }
    } catch {}
    process.exit(0);
  };
  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
}

#!/usr/bin/env node
// Localhost-only sidecar bridge (127.0.0.1:47391) for the T3 Code custom UI.
// Zero external dependencies; reads existing local files & invokes surf/node only on user action.

import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";

const execFileAsync = promisify(execFile);

export const BRIDGE_HOST = "127.0.0.1";
export const BRIDGE_PORT = 47391;

const HOME = os.homedir();
const PATHS = {
  pidFile: path.join(HOME, ".t3", "custom-ui-bridge.pid"),
  claudeLive: path.join(HOME, ".claude", "claude-usage-live.json"),
  claudeRefreshFlag: path.join(HOME, ".claude", "claude-usage-refresh.flag"),
  surfExe: path.join(HOME, ".local", "bin", "surf.EXE"),
  surfHomes: [
    process.env.SURF_HOME || null,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "surf") : null,
    "C:\\Users\\WorkHorizon\\Desktop\\html\\cli\\home",
  ].filter(Boolean),
  linkedinRoot: "C:\\Users\\WorkHorizon\\Desktop\\ashariblinkedin",
  moxelRoot: "C:\\Users\\WorkHorizon\\Desktop\\html\\next\\five-times",
  blinkedRoot: "C:\\Users\\WorkHorizon\\Desktop\\blinked\\blinked-content",
};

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
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function safeStat(filePath) {
  try {
    return fs.statSync(filePath);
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
    const socket = net.createConnection({ host: host === "localhost" ? "127.0.0.1" : host, port });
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
    const resolved = path.resolve(candidate);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    if (fs.existsSync(resolved)) list.push(resolved);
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
    const profilesDir = path.join(base, "profiles");
    try {
      const dirs = fs.readdirSync(profilesDir, { withFileTypes: true });
      for (const d of dirs) {
        if (!d.isDirectory() || !NAME_RE.test(d.name)) continue;
        const key = `${base}::${d.name}`;
        if (seenProfiles.has(key)) continue;
        seenProfiles.add(key);
        entries.push({ name: d.name, base, dir: path.join(profilesDir, d.name) });
      }
    } catch {}
  }
  return entries;
}

const agentsCache = new Map(); // dir -> { at, lines }

async function querySurfAgentsIfRunning(profileEntry) {
  const daemonState = safeReadJson(path.join(profileEntry.dir, "daemon.json"));
  if (!daemonState || !pidAlive(daemonState.pid)) {
    return { running: false, agents: [] };
  }
  const cached = agentsCache.get(profileEntry.dir);
  if (cached && Date.now() - cached.at < 4500) {
    return { running: true, agents: cached.agents };
  }
  if (!fs.existsSync(PATHS.surfExe)) {
    return { running: true, agents: [] };
  }
  try {
    const args = [];
    if (profileEntry.name !== "default") {
      args.push("--profile", profileEntry.name);
    }
    args.push("agents");
    const { stdout } = await execFileAsync(PATHS.surfExe, args, {
      timeout: 3000,
      windowsHide: true,
      env: { ...process.env, SURF_HOME: profileEntry.base, SURF_PROFILE: "", SURF_SESSION: "" },
    });
    const parsed = parseSurfAgentsOutput(stdout, profileEntry.name);
    agentsCache.set(profileEntry.dir, { at: Date.now(), agents: parsed });
    return { running: true, agents: parsed };
  } catch {
    return { running: true, agents: cached?.agents || [] };
  }
}

export function parseSurfAgentsOutput(stdout, profile = "default") {
  const lines = String(stdout || "").split(/\r?\n/);
  const agents = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === "no active agents") continue;
    if (line === "domain cooldowns:" || raw.startsWith("  ")) break;
    // Format from cli/src/commands/agents-cmd.js:
    // `${label}  ${state}  ${tabs}${urlSample}`
    const parts = line.split(/\s{2,}/);
    if (parts.length < 3) continue;
    const id = parts[0];
    const state = parts[1];
    const tabMatch = parts[2].match(/(\d+)\s+tab/);
    const tabCount = tabMatch ? Number.parseInt(tabMatch[1], 10) : 0;
    const url = parts[3] || "";
    agents.push({ id, profile, state, tabCount, url, running: state.startsWith("running") });
  }
  return agents;
}

function readClaudeLimits() {
  const stat = safeStat(PATHS.claudeLive);
  const data = safeReadJson(PATHS.claudeLive);
  const fileMtime = stat ? stat.mtimeMs : null;
  const accounts = Array.isArray(data?.accounts) ? data.accounts : [];
  const stale = fileMtime ? Date.now() - fileMtime > 15 * 60 * 1000 : true;
  return { accounts, fileMtime, stale };
}

async function readSurfState() {
  const entries = listSurfProfileDirs();
  const bases = existingSurfHomes();
  let currentProfile = "default";
  for (const base of bases) {
    try {
      const cur = fs.readFileSync(path.join(base, "current"), "utf8").trim();
      if (cur && NAME_RE.test(cur)) {
        currentProfile = cur;
        break;
      }
    } catch {}
  }

  const profiles = Array.from(new Set(entries.map((e) => e.name)));
  const viewers = [];
  const gates = [];
  const cooldowns = [];
  const agents = [];
  const activeDaemonProfiles = [];
  const now = Date.now();

  for (const entry of entries) {
    // 1. viewer.json
    const v = safeReadJson(path.join(entry.dir, "viewer.json"));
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
    const appr = safeReadJson(path.join(entry.dir, "approvals.json"));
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
          hasPreview: Boolean(g.shotPath && fs.existsSync(g.shotPath)),
        });
      }
    }

    // 3. ledger.json cooldowns
    const ledger = safeReadJson(path.join(entry.dir, "ledger.json"));
    if (ledger && ledger.domains && typeof ledger.domains === "object") {
      for (const [domain, info] of Object.entries(ledger.domains)) {
        const c = info?.cooldown;
        if (!c || !(c.until > now)) continue;
        cooldowns.push({
          profile: entry.name,
          domain,
          until: c.until,
          remainingMs: c.until - now,
          agent: c.agent || "",
          kind: c.kind || "",
          reason: c.reason || "",
        });
      }
    }

    // 4. live agents (only if daemon PID is actually alive)
    const ag = await querySurfAgentsIfRunning(entry);
    if (ag.running) {
      activeDaemonProfiles.push(entry.name);
      agents.push(...ag.agents);
    }
  }

  const totalTabs = agents.reduce((sum, a) => sum + (a.tabCount || 0), 0);
  return {
    available: fs.existsSync(PATHS.surfExe),
    currentProfile,
    profiles,
    activeDaemonProfiles,
    daemonRunning: activeDaemonProfiles.length > 0,
    agents,
    totalTabs,
    cooldowns,
    viewers,
    gates,
  };
}

function findGateShotPath(profile, gateId) {
  if (!GATE_ID_RE.test(gateId)) return null;
  const entries = listSurfProfileDirs().filter((e) => e.name === profile);
  for (const entry of entries) {
    const appr = safeReadJson(path.join(entry.dir, "approvals.json"));
    const gate = appr?.gates?.[gateId];
    if (!gate?.shotPath) continue;
    const resolvedShot = path.resolve(gate.shotPath);
    const resolvedBase = path.resolve(entry.base) + path.sep;
    if (!resolvedShot.startsWith(resolvedBase)) continue;
    if (fs.existsSync(resolvedShot)) return resolvedShot;
  }
  return null;
}

function readLinkedInQuota() {
  const actionsPath = path.join(PATHS.linkedinRoot, "tools", "data", "actions.jsonl");
  const logPath = path.join(PATHS.linkedinRoot, "posts", "log.csv");
  const statsPath = path.join(PATHS.linkedinRoot, "tools", "data", "stats.csv");

  const now = Date.now();
  const cutoff = now - 24 * 60 * 60 * 1000;
  let posts = 0;
  let connects = 0;
  let comments = 0;
  let dms = 0;
  let lastActionAt = null;

  try {
    const lines = fs.readFileSync(actionsPath, "utf8").split(/\r?\n/);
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
    logRows = parseCsv(fs.readFileSync(logPath, "utf8"));
  } catch {}
  const next = computeNextLinkedInSlot(logRows, now);

  let followers = null;
  let impressions7d = null;
  let profileViewers90d = null;
  try {
    const statRows = parseCsv(fs.readFileSync(statsPath, "utf8"));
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
  const dailyPath = path.join(PATHS.moxelRoot, "social", "ig-comments", "daily-stats.csv");
  const latestJsonPath = path.join(PATHS.moxelRoot, "social", "reel-stats-latest.json");
  const lockPath = path.join(PATHS.moxelRoot, ".claude", "memory", "ig-spam-restriction.md");
  const socialDir = path.join(PATHS.moxelRoot, "social");

  let latestClicks = null;
  let latestClicksDate = null;
  let latestReach = null;
  let followers = null;
  try {
    const rows = parseCsv(fs.readFileSync(dailyPath, "utf8"));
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
      const reviews = fs
        .readdirSync(socialDir)
        .filter((f) => /^review-.*\.md$/i.test(f))
        .sort();
      for (let i = reviews.length - 1; i >= 0; i -= 1) {
        const parsed = extractLatestSkipRateFromReviewMarkdown(
          fs.readFileSync(path.join(socialDir, reviews[i]), "utf8"),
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
    const lockText = fs.readFileSync(lockPath, "utf8");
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
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      if (filterRe && !filterRe.test(entry.name)) continue;
      const st = safeStat(path.join(dirPath, entry.name));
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
      fs.readFileSync(path.join(PATHS.linkedinRoot, "jobs", "applications.csv"), "utf8"),
    );
    for (const row of apps) {
      if (row.date === today) jobAppsToday += 1;
    }
    const jobStat = newestDirActivityMs(
      path.join(PATHS.linkedinRoot, "jobs"),
      /^2026-.*-run\.md$/i,
    );
    jobAppsLastAt = jobStat.latestAt;
  } catch {}

  const dmFiles = newestDirActivityMs(path.join(PATHS.linkedinRoot, "outreach"), /\.md$/i);
  const moxelPosted = newestDirActivityMs(path.join(PATHS.moxelRoot, "social", "posted"));
  const blinkedSocial = newestDirActivityMs(
    PATHS.blinkedRoot ? path.join(PATHS.blinkedRoot, "social") : "",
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
    const { stdout } = await execFileAsync(PATHS.surfExe, [...prefix, action], {
      timeout: 12000,
      windowsHide: true,
      env,
    });
    return { status: 200, payload: { ok: true, output: stdout.trim() } };
  }

  if (action === "sync") {
    const { stdout } = await execFileAsync(PATHS.surfExe, [...prefix, "sync", "pull"], {
      timeout: 15000,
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
    agentsCache.clear();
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

    const appr = safeReadJson(path.join(entry.dir, "approvals.json"));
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
    const tmpFile = path.join(os.tmpdir(), `surf-pin-${crypto.randomUUID()}.txt`);
    try {
      fs.writeFileSync(tmpFile, pin, { mode: 0o600 });
      const { stdout } = await execFileAsync(
        PATHS.surfExe,
        [...prefix, "gate", "approve", gateId, "--secret-file", tmpFile],
        { timeout: 8000, windowsHide: true, env },
      );
      return { status: 200, payload: { ok: true, output: stdout.trim() } };
    } finally {
      try {
        fs.unlinkSync(tmpFile);
      } catch {}
    }
  }

  return { status: 400, payload: { error: `Unknown surf action: ${action}` } };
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
  return http.createServer(async (req, res) => {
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
        fs.mkdirSync(path.dirname(PATHS.claudeRefreshFlag), { recursive: true });
        fs.writeFileSync(PATHS.claudeRefreshFlag, String(Date.now()));
        return sendJson(res, 200, { ok: true }, corsHeaders);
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
        return fs.createReadStream(shotPath).pipe(res);
      }

      if (req.method === "POST" && u.pathname === "/api/surf/action") {
        const body = await readRequestBody(req);
        const result = await handleSurfAction(body);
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
            path.join(PATHS.moxelRoot, "scripts", "ig-reel-stats.mjs"),
            path.join("social", "reel-stats-latest.json"),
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
    return pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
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
      fs.mkdirSync(path.dirname(PATHS.pidFile), { recursive: true });
      fs.writeFileSync(PATHS.pidFile, String(process.pid));
    } catch {}
    console.log(
      `T3 Custom UI bridge listening on http://${BRIDGE_HOST}:${BRIDGE_PORT} (pid ${process.pid})`,
    );
  });
  const cleanup = () => {
    try {
      if (
        fs.existsSync(PATHS.pidFile) &&
        Number(fs.readFileSync(PATHS.pidFile, "utf8")) === process.pid
      ) {
        fs.unlinkSync(PATHS.pidFile);
      }
    } catch {}
    process.exit(0);
  };
  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
}

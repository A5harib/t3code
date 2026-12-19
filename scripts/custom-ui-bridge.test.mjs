import * as NodeAssert from "node:assert/strict";
import * as NodeTest from "node:test";
import {
  agentsFromTabs,
  claudeProfilesFromSettings,
  computeNextLinkedInSlot,
  countDaemonStarts,
  createBridgeServer,
  extractLatestSkipRateFromReviewMarkdown,
  isAllowedOrigin,
  parseCsv,
  selectClaudeAccounts,
  sortProfilesByUse,
  surfErrorText,
} from "./custom-ui-bridge.mjs";

NodeTest.test("isAllowedOrigin accepts local T3 origins and rejects external origins", () => {
  NodeAssert.equal(isAllowedOrigin(undefined), true);
  NodeAssert.equal(isAllowedOrigin("t3code://app"), true);
  NodeAssert.equal(isAllowedOrigin("t3code-dev://app"), true);
  NodeAssert.equal(isAllowedOrigin("http://127.0.0.1:5733"), true);
  NodeAssert.equal(isAllowedOrigin("http://localhost:5173"), true);
  NodeAssert.equal(isAllowedOrigin("https://evil.example"), false);
  NodeAssert.equal(isAllowedOrigin("http://192.168.1.50:3000"), false);
});

NodeTest.test("parseCsv handles quoted fields with commas and escaped quotes", () => {
  const csv = [
    "date,slot,hook,aud",
    '2026-12-08,A,"In my code, deleting 1 ""blocked"" date removed 2.",client',
    "2026-12-08,B,I blocked my browser agent from approving itself.,hire",
  ].join("\n");
  const rows = parseCsv(csv);
  NodeAssert.equal(rows.length, 2);
  NodeAssert.equal(rows[0].hook, 'In my code, deleting 1 "blocked" date removed 2.');
  NodeAssert.equal(rows[0].aud, "client");
  NodeAssert.equal(rows[1].aud, "hire");
});

NodeTest.test("computeNextLinkedInSlot picks oldest audience in active PKT slot", () => {
  const rows = [
    { date: "2026-12-08", slot: "A", aud: "store" },
    { date: "2026-12-08", slot: "A", aud: "client" },
    { date: "2026-12-08", slot: "B", aud: "hire" },
  ];
  // 15:00 PKT = 10:00 UTC -> Slot A (6:30p) rotating store|client|hire -> store is oldest among them
  const slotA = computeNextLinkedInSlot(rows, Date.parse("2026-12-09T10:00:00Z"));
  NodeAssert.equal(slotA.slot, "A");
  NodeAssert.equal(slotA.slotLabel, "6:30p");
  NodeAssert.equal(slotA.nextAud, "store");

  // 20:00 PKT = 15:00 UTC -> Slot B (11:00p) rotating founder|hire -> founder never posted
  const slotB = computeNextLinkedInSlot(rows, Date.parse("2026-12-09T15:00:00Z"));
  NodeAssert.equal(slotB.slot, "B");
  NodeAssert.equal(slotB.slotLabel, "11:00p");
  NodeAssert.equal(slotB.nextAud, "founder");
});

NodeTest.test("extractLatestSkipRateFromReviewMarkdown reads Skip % table", () => {
  const md = `
## Latest reel
| Reach | Skip | Avg watch |
| --- | --- | --- |
| 6 | 83.3% | 10.9 s |
`;
  const res = extractLatestSkipRateFromReviewMarkdown(md);
  NodeAssert.deepEqual(res, { skipRate: 83.3, reel: null, reach: 6 });
});

NodeTest.test("agentsFromTabs counts tabs per agent and skips unowned tabs", () => {
  const tabs = {
    "https://www.google.com/search": "jobs",
    "https://example.com/a": "jobs",
    "https://example.com/b": "scout",
    "https://example.com/c": "",
  };
  NodeAssert.deepEqual(agentsFromTabs(tabs, "a5harib"), [
    { id: "jobs", profile: "a5harib", tabCount: 2, url: "https://www.google.com/search" },
    { id: "scout", profile: "a5harib", tabCount: 1, url: "https://example.com/b" },
  ]);
  NodeAssert.deepEqual(agentsFromTabs(null, "a5harib"), []);
});

NodeTest.test("profiles sort by launches, then by last use", () => {
  const log = [
    "[2026-12-14T15:09:31.746Z] surf daemon 3280 on 58541 (pipe)",
    "[2026-12-14T15:13:57.774Z] hints: socket closed",
    "[2026-12-14T15:24:45.590Z] surf daemon 27920 on 61446 (pipe)",
    "[2026-12-14T15:47:31.653Z] idle for 10 min, shutting down",
  ].join("\n");
  NodeAssert.equal(countDaemonStarts(log), 2);
  const sorted = sortProfilesByUse([
    { name: "old", launches: 3, lastUsedAt: 1 },
    { name: "never", launches: 0, lastUsedAt: null },
    { name: "top", launches: 9, lastUsedAt: 5 },
    { name: "recent", launches: 3, lastUsedAt: 8 },
  ]);
  NodeAssert.deepEqual(
    sorted.map((p) => p.name),
    ["top", "recent", "old", "never"],
  );
});

NodeTest.test("surfErrorText prefers what Surf printed", () => {
  NodeAssert.equal(
    surfErrorText({ message: "Command failed: surf", stderr: "busy\nmore" }),
    "busy",
  );
  NodeAssert.equal(surfErrorText({ killed: true }), "Surf took too long to answer");
});

NodeTest.test(
  "bridge HTTP server serves health, limits, surf, linkedin, moxel, today and blocks bad origin",
  async () => {
    const srv = createBridgeServer({ startedAt: 1234 });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const addr = srv.address();
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      const h = await fetch(`${base}/health`, { headers: { Origin: "t3code://app" } });
      NodeAssert.equal(h.status, 200);
      NodeAssert.equal((await h.json()).ok, true);

      const bad = await fetch(`${base}/health`, {
        headers: { Origin: "https://attacker.example" },
      });
      NodeAssert.equal(bad.status, 403);

      for (const ep of [
        "/api/limits",
        "/api/surf/state",
        "/api/projects/linkedin-quota",
        "/api/projects/moxel-status",
        "/api/today",
      ]) {
        const r = await fetch(`${base}${ep}`);
        NodeAssert.equal(r.status, 200, `expected 200 for ${ep}`);
        const json = await r.json();
        NodeAssert.equal(typeof json, "object");
      }
    } finally {
      await new Promise((r) => srv.close(r));
    }
  },
);

NodeTest.test("limits show only Claude profiles that T3 enables and that are signed in", () => {
  const profiles = claudeProfilesFromSettings({
    providerInstances: {
      claudeAgent_personal: {
        driver: "claudeAgent",
        displayName: "Personal",
        accentColor: "#dc2626",
        enabled: true,
      },
      claudeAgent: { driver: "claudeAgent", displayName: "Work", accentColor: "#ff6f00" },
      claudeAgent_claudia: {
        driver: "claudeAgent",
        displayName: "Claudia",
        accentColor: "#009c3d",
      },
      claudeAgent_old: { driver: "claudeAgent", displayName: "Old", enabled: false },
      codex: { driver: "codex", enabled: true },
    },
  });
  NodeAssert.deepEqual(
    profiles.map((p) => p.instanceId),
    ["claudeAgent_personal", "claudeAgent", "claudeAgent_claudia"],
  );

  const accounts = [
    { id: "work", label: "Work", sessionPct: 0, weeklyPct: 100, fetchError: null },
    {
      id: "personal",
      label: "Personal",
      sessionPct: 12,
      weeklyPct: 90,
      fetchError: "Not logged in",
    },
    {
      id: "claudia",
      instanceId: "claudeAgent_claudia",
      sessionPct: 6,
      weeklyPct: 50,
      fetchError: null,
    },
    { id: "old", label: "Old", sessionPct: 1, weeklyPct: 1, fetchError: null },
  ];
  const shown = selectClaudeAccounts(accounts, profiles);
  NodeAssert.deepEqual(
    shown.map((a) => [a.id, a.label, a.color]),
    [
      ["work", "Work", "#ff6f00"],
      ["claudia", "Claudia", "#009c3d"],
    ],
  );

  // Unreadable settings still hide signed-out accounts.
  NodeAssert.deepEqual(
    selectClaudeAccounts(accounts, null).map((a) => a.id),
    ["work", "claudia", "old"],
  );
  // T3 runs the default instance even when settings leave it out.
  NodeAssert.deepEqual(
    claudeProfilesFromSettings({ providerInstances: {} }).map((p) => p.instanceId),
    ["claudeAgent"],
  );
});

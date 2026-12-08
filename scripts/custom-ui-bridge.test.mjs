import assert from "node:assert/strict";
import test from "node:test";
import {
  computeNextLinkedInSlot,
  createBridgeServer,
  extractLatestSkipRateFromReviewMarkdown,
  isAllowedOrigin,
  parseCsv,
  parseSurfAgentsOutput,
} from "./custom-ui-bridge.mjs";

test("isAllowedOrigin accepts local T3 origins and rejects external origins", () => {
  assert.equal(isAllowedOrigin(undefined), true);
  assert.equal(isAllowedOrigin("t3code://app"), true);
  assert.equal(isAllowedOrigin("t3code-dev://app"), true);
  assert.equal(isAllowedOrigin("http://127.0.0.1:5733"), true);
  assert.equal(isAllowedOrigin("http://localhost:5173"), true);
  assert.equal(isAllowedOrigin("https://evil.example"), false);
  assert.equal(isAllowedOrigin("http://192.168.1.50:3000"), false);
});

test("parseCsv handles quoted fields with commas and escaped quotes", () => {
  const csv = [
    "date,slot,hook,aud",
    '2026-12-08,A,"In my code, deleting 1 ""blocked"" date removed 2.",client',
    "2026-12-08,B,I blocked my browser agent from approving itself.,hire",
  ].join("\n");
  const rows = parseCsv(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].hook, 'In my code, deleting 1 "blocked" date removed 2.');
  assert.equal(rows[0].aud, "client");
  assert.equal(rows[1].aud, "hire");
});

test("computeNextLinkedInSlot picks oldest audience in active PKT slot", () => {
  const rows = [
    { date: "2026-12-08", slot: "A", aud: "store" },
    { date: "2026-12-08", slot: "A", aud: "client" },
    { date: "2026-12-08", slot: "B", aud: "hire" },
  ];
  // 15:00 PKT = 10:00 UTC -> Slot A (6:30p) rotating store|client|hire -> store is oldest among them
  const slotA = computeNextLinkedInSlot(rows, Date.parse("2026-12-09T10:00:00Z"));
  assert.equal(slotA.slot, "A");
  assert.equal(slotA.slotLabel, "6:30p");
  assert.equal(slotA.nextAud, "store");

  // 20:00 PKT = 15:00 UTC -> Slot B (11:00p) rotating founder|hire -> founder never posted
  const slotB = computeNextLinkedInSlot(rows, Date.parse("2026-12-09T15:00:00Z"));
  assert.equal(slotB.slot, "B");
  assert.equal(slotB.slotLabel, "11:00p");
  assert.equal(slotB.nextAud, "founder");
});

test("extractLatestSkipRateFromReviewMarkdown reads Skip % table", () => {
  const md = `
## Latest reel
| Reach | Skip | Avg watch |
| --- | --- | --- |
| 6 | 83.3% | 10.9 s |
`;
  const res = extractLatestSkipRateFromReviewMarkdown(md);
  assert.deepEqual(res, { skipRate: 83.3, reel: null, reach: 6 });
});

test("parseSurfAgentsOutput extracts running and idle agents", () => {
  const out = [
    "jobgroups  running (open, 4.2s)  3 tabs  https://www.google.com/search",
    "scout  idle (12s ago)  1 tab  https://example.com",
    "",
    "domain cooldowns:",
    "  google.com  5m left  captcha recaptcha",
  ].join("\n");
  const list = parseSurfAgentsOutput(out, "a5harib");
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], {
    id: "jobgroups",
    profile: "a5harib",
    state: "running (open, 4.2s)",
    tabCount: 3,
    url: "https://www.google.com/search",
    running: true,
  });
  assert.equal(list[1].running, false);
  assert.equal(list[1].tabCount, 1);
});

test("bridge HTTP server serves health, limits, surf, linkedin, moxel, today and blocks bad origin", async () => {
  const srv = createBridgeServer({ startedAt: 1234 });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const addr = srv.address();
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    const h = await fetch(`${base}/health`, { headers: { Origin: "t3code://app" } });
    assert.equal(h.status, 200);
    assert.equal((await h.json()).ok, true);

    const bad = await fetch(`${base}/health`, { headers: { Origin: "https://attacker.example" } });
    assert.equal(bad.status, 403);

    for (const ep of [
      "/api/limits",
      "/api/surf/state",
      "/api/projects/linkedin-quota",
      "/api/projects/moxel-status",
      "/api/today",
    ]) {
      const r = await fetch(`${base}${ep}`);
      assert.equal(r.status, 200, `expected 200 for ${ep}`);
      const json = await r.json();
      assert.equal(typeof json, "object");
    }
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

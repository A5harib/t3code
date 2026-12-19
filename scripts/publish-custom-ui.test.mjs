import * as NodeAssert from "node:assert/strict";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeTest from "node:test";

import { publish, versionProblem } from "./publish-custom-ui.mjs";

const DAY = 24 * 60 * 60 * 1000;

function write(root, file, text) {
  NodeFS.mkdirSync(NodePath.dirname(NodePath.join(root, file)), { recursive: true });
  NodeFS.writeFileSync(NodePath.join(root, file), text);
}

NodeTest.test("keeps old chunks for a week and only touches index.html when it changed", (t) => {
  const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "publish-custom-ui-"));
  t.after(() => NodeFS.rmSync(root, { recursive: true, force: true }));
  const from = NodePath.join(root, "dist");
  const to = NodePath.join(root, "live");
  const now = 1_800_000_000_000;

  write(from, "index.html", "one");
  write(from, "assets/one.js", "1");
  write(from, "assets/one.js.map", "map");
  NodeAssert.deepEqual(publish(from, to, now), { added: 1, removed: 0, changed: true });
  NodeAssert.equal(NodeFS.existsSync(NodePath.join(to, "assets/one.js.map")), false);

  const before = NodeFS.statSync(NodePath.join(to, "index.html")).mtimeMs;
  NodeAssert.deepEqual(publish(from, to, now), { added: 0, removed: 0, changed: false });
  NodeAssert.equal(NodeFS.statSync(NodePath.join(to, "index.html")).mtimeMs, before);

  NodeFS.rmSync(NodePath.join(from, "assets/one.js"));
  write(from, "index.html", "two");
  write(from, "assets/two.js", "2");
  NodeAssert.deepEqual(publish(from, to, now + DAY), { added: 1, removed: 0, changed: true });
  NodeAssert.equal(NodeFS.existsSync(NodePath.join(to, "assets/one.js")), true);

  NodeAssert.deepEqual(publish(from, to, now + 8 * DAY), { added: 0, removed: 1, changed: false });
  NodeAssert.equal(NodeFS.existsSync(NodePath.join(to, "assets/one.js")), false);
  NodeAssert.equal(NodeFS.readFileSync(NodePath.join(to, "index.html"), "utf8"), "two");
});

NodeTest.test("refuses to publish a folder without a build", () => {
  NodeAssert.throws(
    () => publish(NodeOS.tmpdir(), NodePath.join(NodeOS.tmpdir(), "never-made")),
    /index\.html/,
  );
});

NodeTest.test("stops a publish when T3 Code runs another version", () => {
  NodeAssert.equal(versionProblem("0.1.17", "0.1.17"), null);
  NodeAssert.equal(versionProblem("0.1.17", null), null);
  NodeAssert.match(versionProblem("0.1.16", "0.1.17"), /0\.1\.17 is installed/);
});

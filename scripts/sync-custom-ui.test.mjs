import * as NodeAssert from "node:assert/strict";
import * as NodeTest from "node:test";

import { compareVersions, shouldSync } from "./sync-custom-ui.mjs";

NodeTest.test("compareVersions orders nightly builds by date and build number", () => {
  NodeAssert.equal(
    compareVersions("0.1.17-nightly.20261216.6329", "0.1.17-nightly.20261214.6214"),
    1,
  );
  NodeAssert.equal(
    compareVersions("0.1.17-nightly.20261214.6214", "0.1.17-nightly.20261214.6214"),
    0,
  );
  NodeAssert.equal(
    compareVersions("0.1.16-nightly.20261230.9999", "0.1.17-nightly.20261201.1"),
    -1,
  );
});

NodeTest.test("shouldSync runs for a newer T3 Code and does not repeat a failure", () => {
  const base = "0.1.17-nightly.20261214.6214";
  const installed = "0.1.17-nightly.20261216.6329";
  const published = { state: "current", version: base, tip: "a" };
  NodeAssert.equal(shouldSync({ installed: base, base, tip: "a", last: published }), false);
  // On the installed release but never published, as after fixing a failed sync.
  NodeAssert.equal(shouldSync({ installed: base, base, tip: "b", last: published }), true);
  NodeAssert.equal(shouldSync({ installed: base, base, tip: "a", last: null }), true);
  NodeAssert.equal(shouldSync({ installed: "0.1.16-nightly.20261201.1", base, tip: "a" }), false);
  NodeAssert.equal(shouldSync({ installed: null, base, tip: "a", last: null }), false);
  NodeAssert.equal(shouldSync({ installed, base, tip: "a", last: null }), true);
  // A fallback build published the newer release without moving the branch.
  const overlaid = { state: "current", version: installed, tip: "a", skipped: ["x.tsx"] };
  NodeAssert.equal(shouldSync({ installed, base, tip: "a", last: overlaid }), false);

  const failed = { state: "failed", to: installed, tip: "a" };
  NodeAssert.equal(shouldSync({ installed, base, tip: "a", last: failed }), false);
  NodeAssert.equal(shouldSync({ installed, base, tip: "a", last: failed, retry: true }), true);
  // A new commit or a newer release earns another try.
  NodeAssert.equal(shouldSync({ installed, base, tip: "b", last: failed }), true);
  NodeAssert.equal(
    shouldSync({ installed: "0.1.17-nightly.20261217.6400", base, tip: "a", last: failed }),
    true,
  );
});

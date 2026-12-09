import { describe, expect, it } from "vite-plus/test";
import { resolveAccountMeta } from "./accountPalette";
import { buildTriagePrompt, detectTriageLinks } from "./LinkTriageChips";
import {
  isPrivacyHotkeyEvent,
  setPrivacyMode,
  togglePrivacyMode,
  getPrivacyMode,
} from "./privacyMode";
import { detectProjectTickerKind } from "./ProjectHeaderTicker";
import { computeStallMinutes, STALL_THRESHOLD_MS } from "./SidebarThreadEnhancements";
import { extractApprovalUrlsFromText } from "./SurfInlineDock";
import { T3_LIFTED_THEME } from "./t3LiftedTheme";

describe("accountPalette", () => {
  it("resolves all 5 configured accounts with settings.json colors and ignores unknown inputs", () => {
    expect(resolveAccountMeta("claudeAgent")).toMatchObject({ key: "work", color: "#ff6f00" });
    expect(resolveAccountMeta("claudeAgent_personal")).toMatchObject({
      key: "personal",
      color: "#dc2626",
    });
    expect(resolveAccountMeta("claudeAgent_claudia")).toMatchObject({
      key: "claudia",
      color: "#009c3d",
    });
    expect(resolveAccountMeta("antigravity")?.key).toBe("gemini");
    expect(resolveAccountMeta("opencode")?.key).toBe("opencode");
    expect(resolveAccountMeta("unknown-provider")).toBeNull();
    expect(resolveAccountMeta(null)).toBeNull();
  });
});

describe("t3LiftedTheme", () => {
  it("bundles the T3 lifted theme with dark and light variants and custom CSS", () => {
    expect(T3_LIFTED_THEME.id).toBe("t3-lifted");
    expect(T3_LIFTED_THEME.colors.accent).toBe("#346BF1");
    expect(T3_LIFTED_THEME.variants?.light?.canvas).toBe("#FCFCFC");
    expect(T3_LIFTED_THEME.css).toContain("--theme-background-image");
  });
});

describe("computeStallMinutes", () => {
  it("returns null unless running and idle for at least 5 minutes", () => {
    const now = 1_700_000_000_000;
    expect(computeStallMinutes(false, now - 10 * 60_000, now)).toBeNull();
    expect(computeStallMinutes(true, null, now)).toBeNull();
    expect(computeStallMinutes(true, now - (STALL_THRESHOLD_MS - 1_000), now)).toBeNull();
    expect(computeStallMinutes(true, now - STALL_THRESHOLD_MS, now)).toBe(5);
    expect(computeStallMinutes(true, now - 14 * 60_000 - 20_000, now)).toBe(14);
  });
});

describe("LinkTriageChips helpers", () => {
  it("detects x.com, twitter.com, and github.com links deduplicated cleanly", () => {
    const text =
      "Check https://x.com/jullerino/status/12345, also https://github.com/pingdotgg/t3code and duplicate https://x.com/jullerino/status/12345 and https://example.com/skip.";
    expect(detectTriageLinks(text)).toEqual([
      "https://x.com/jullerino/status/12345",
      "https://github.com/pingdotgg/t3code",
    ]);
    expect(detectTriageLinks("no urls here")).toEqual([]);
  });

  it("wraps detected links with the chosen triage prompt without duplicating prefixes", () => {
    const url = "https://github.com/pingdotgg/t3code";
    const first = buildTriagePrompt("safety", url, [url]);
    expect(first).toContain("security & safety audit");
    expect(first).toContain(url);

    const switched = buildTriagePrompt("skill", first, [url]);
    expect(switched).toContain("SKILL.md");
    expect(switched).not.toContain("security & safety audit");
  });
});

describe("extractApprovalUrlsFromText", () => {
  it("extracts loopback surf gate approval URLs keyed by gate id", () => {
    const url = "http://127.0.0.1:51923/approve/gate_ab12cd?n=deadbeef1234";
    const map = extractApprovalUrlsFromText([
      `Run paused awaiting confirmation.\nOpen ${url} to approve.`,
    ]);
    expect(map.get("gate_ab12cd")).toBe(url);
  });
});

describe("detectProjectTickerKind", () => {
  it("matches only ashariblinkedin and five-times/moxel", () => {
    expect(detectProjectTickerKind("ashariblinkedin", null)).toBe("linkedin");
    expect(
      detectProjectTickerKind(null, "C:\\Users\\WorkHorizon\\Desktop\\html\\next\\five-times"),
    ).toBe("moxel");
    expect(detectProjectTickerKind("other-repo", "C:\\work\\other-repo")).toBeNull();
  });
});

describe("privacyMode", () => {
  it("toggles cleanly and matches Alt+Shift+P only", () => {
    setPrivacyMode("off");
    expect(getPrivacyMode()).toBe("off");
    expect(togglePrivacyMode()).toBe("on");
    expect(togglePrivacyMode()).toBe("off");

    expect(
      isPrivacyHotkeyEvent({
        altKey: true,
        shiftKey: true,
        ctrlKey: false,
        metaKey: false,
        code: "KeyP",
        key: "P",
      }),
    ).toBe(true);
    expect(
      isPrivacyHotkeyEvent({
        altKey: false,
        shiftKey: true,
        ctrlKey: false,
        metaKey: false,
        code: "KeyP",
        key: "P",
      }),
    ).toBe(false);
  });
});

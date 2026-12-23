import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { resolveAccountMeta } from "./accountPalette";
import { createPolledStore } from "./bridgeClient";
import { isCustomUiBehind } from "./CustomUiUpdateNotice";
import { isHiddenNotice } from "./hiddenNotices";
import { percentLeft } from "./LimitsStrip";
import { buildTriagePrompt, detectTriageLinks } from "./LinkTriageChips";
import {
  isPrivacyHotkeyEvent,
  setPrivacyMode,
  togglePrivacyMode,
  getPrivacyMode,
} from "./privacyMode";
import { detectProjectTickerKind } from "./ProjectHeaderTicker";
import { computeStallMinutes, STALL_THRESHOLD_MS } from "./SidebarThreadEnhancements";
import { resolveSurfProfile } from "./SurfFooterPill";
import { extractApprovalUrlsFromText } from "./SurfInlineDock";
import { mainLimitWindows } from "./ThreadLimits";

describe("accountPalette", () => {
  it("matches the account colors in settings.json and falls back to work", () => {
    expect(resolveAccountMeta("personal").color).toBe("#dc2626");
    expect(resolveAccountMeta(" Claudia ").color).toBe("#009c3d");
    expect(resolveAccountMeta("unknown").label).toBe("Work");
  });
});

describe("isCustomUiBehind", () => {
  const built = "0.1.16-nightly.20261211.6068";
  it("is true only when T3 Code is newer than this build", () => {
    expect(isCustomUiBehind(built, "0.1.17-nightly.20261214.6214")).toBe(true);
    expect(isCustomUiBehind(built, "0.1.16-nightly.20261211.6070")).toBe(true);
    expect(isCustomUiBehind(built, built)).toBe(false);
    expect(isCustomUiBehind(built, "0.1.16-nightly.20261208.5927")).toBe(false);
    expect(isCustomUiBehind(built, null)).toBe(false);
  });
});

describe("mainLimitWindows", () => {
  it("keeps Claude to the session and the week, and leaves other providers alone", () => {
    const windows = ["five_hour", "seven_day", "seven_day_opus"].map((id) => ({ id }));
    expect(mainLimitWindows("claudeAgent", windows)).toEqual(windows.slice(0, 2));
    expect(mainLimitWindows("claudeAgent", windows.slice(2))).toEqual(windows.slice(2));
    expect(mainLimitWindows("antigravity", windows)).toEqual(windows);
  });
});

describe("percentLeft", () => {
  it("turns used into left and keeps unknown unknown", () => {
    expect([0, 47.4, 100, 130].map(percentLeft)).toEqual([100, 53, 0, 0]);
    expect(percentLeft(null)).toBeNull();
  });
});

describe("resolveSurfProfile", () => {
  const profiles = [
    { name: "a5harib", running: false, launches: 274, lastUsedAt: 2 },
    { name: "default", running: true, launches: 142, lastUsedAt: 3 },
  ];
  it("opens the last pick, or the most used before any pick", () => {
    expect(resolveSurfProfile(profiles, null)).toBe("a5harib");
    expect(resolveSurfProfile(profiles, "default")).toBe("default");
    expect(resolveSurfProfile(profiles, "deleted")).toBe("a5harib");
    expect(resolveSurfProfile([], "default")).toBeNull();
  });
});

describe("createPolledStore", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("wakes React only when the answer changes and slows down while the bridge is off", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("document", {
      hidden: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    });
    let body: string | null = '{"n":1}';
    const fetchMock = vi.fn(async () => {
      if (body === null) throw new Error("offline");
      return new Response(body);
    });
    vi.stubGlobal("fetch", fetchMock);
    const store = createPolledStore<{ n: number }>("/x", 10_000);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getSnapshot()).toEqual({ data: { n: 1 }, offline: false });
    expect(listener).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(listener).toHaveBeenCalledTimes(1);

    body = null;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(store.getSnapshot()).toEqual({ data: { n: 1 }, offline: true });
    expect(listener).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(59_000);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(fetchMock).toHaveBeenCalledTimes(7);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(fetchMock).toHaveBeenCalledTimes(7);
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

describe("hiddenNotices", () => {
  it("hides MCP sign-in notices unless an agent asked for the sign-in", () => {
    expect(isHiddenNotice({ type: "system_notice", mcpSignIn: {} })).toBe(true);
    expect(isHiddenNotice({ type: "system_notice", mcpSignIn: { requested: true } })).toBe(false);
    expect(isHiddenNotice({ type: "system_notice" })).toBe(false);
  });
});

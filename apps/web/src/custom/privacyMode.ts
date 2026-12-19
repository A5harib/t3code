import { useSyncExternalStore } from "react";

export type PrivacyMode = "on" | "off";

export const PRIVACY_STORAGE_KEY = "t3-custom-privacy";

let currentPrivacyMode: PrivacyMode = readStoredPrivacyMode();
const listeners = new Set<() => void>();

function readStoredPrivacyMode(): PrivacyMode {
  try {
    if (typeof window === "undefined" || !window.localStorage) return "off";
    const stored = window.localStorage.getItem(PRIVACY_STORAGE_KEY);
    return stored === "on" ? "on" : "off";
  } catch {
    return "off";
  }
}

function applyPrivacyAttr(mode: PrivacyMode): void {
  try {
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.dataset.customPrivacy = mode;
    }
  } catch {
    // Ignore non-DOM test environments
  }
}

export function getPrivacyMode(): PrivacyMode {
  return currentPrivacyMode;
}

export function setPrivacyMode(mode: PrivacyMode): void {
  if (currentPrivacyMode !== mode) {
    currentPrivacyMode = mode;
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(PRIVACY_STORAGE_KEY, mode);
      }
    } catch {
      // Ignore storage errors
    }
    for (const listener of listeners) {
      listener();
    }
  }
  applyPrivacyAttr(currentPrivacyMode);
}

export function togglePrivacyMode(): PrivacyMode {
  const next: PrivacyMode = currentPrivacyMode === "on" ? "off" : "on";
  setPrivacyMode(next);
  return next;
}

export function subscribePrivacyMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePrivacyMode(): PrivacyMode {
  return useSyncExternalStore(subscribePrivacyMode, getPrivacyMode, () => "off");
}

export function isPrivacyHotkeyEvent(event: {
  altKey: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  code: string;
  key: string;
}): boolean {
  if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) {
    return false;
  }
  return event.code === "KeyP" || event.key.toLowerCase() === "p";
}

export function initPrivacyMode(): () => void {
  currentPrivacyMode = readStoredPrivacyMode();
  applyPrivacyAttr(currentPrivacyMode);

  if (typeof window === "undefined") {
    return () => undefined;
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!isPrivacyHotkeyEvent(event)) return;
    event.preventDefault();
    togglePrivacyMode();
  };

  window.addEventListener("keydown", onKeyDown, true);
  return () => {
    window.removeEventListener("keydown", onKeyDown, true);
  };
}

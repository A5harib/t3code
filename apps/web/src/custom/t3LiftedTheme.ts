import {
  T3_CODE_DARK_THEME_COLORS,
  T3_CODE_LIGHT_THEME_COLORS,
  type ThemeDefinition,
} from "@t3tools/shared/themePalettes";
import t3LiftedWallpaperUrl from "./assets/t3-lifted.jpg";

export const T3_LIFTED_THEME_ID = "t3-lifted";
export const T3_LIFTED_WALLPAPER_URL = t3LiftedWallpaperUrl;

// Exact CSS from ~/.t3/userdata/themes/t3-lifted.json, with privacy blur managed by Alt+Shift+P in customUi.css
export const T3_LIFTED_CSS = `[data-workspace-area="conversation"]{transform:translateZ(0)}
.messages-timeline-scroll{background:transparent!important}
[data-workspace-area="conversation"]::after{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none}
[data-chat-header],[data-slot="composer-host"]{backdrop-filter:blur(14px) saturate(160%)!important;-webkit-backdrop-filter:blur(14px) saturate(160%)!important}
[data-slot="dialog-popup"],[data-slot="popover-popup"],[data-slot="menu-popup"],[data-slot="tooltip-popup"]{backdrop-filter:blur(20px) saturate(170%)!important;-webkit-backdrop-filter:blur(20px) saturate(170%)!important}
[data-user-message-bubble]{border-radius:14px!important}
[data-slot="composer-host"]{border-radius:18px!important;transition:box-shadow .2s ease,border-color .2s ease}
.chat-markdown-codeblock{border-radius:12px!important;overflow:hidden}
.chat-markdown-codeblock pre,.chat-markdown-codeblock pre code{background:transparent!important}
[data-thread-item],[data-thread-item] [data-sidebar-row]{border-radius:9px!important}
[data-slot="sidebar-inner"]{position:relative}
[data-slot="sidebar-inner"]::after{content:"";position:absolute;top:0;bottom:0;right:0;width:1px;pointer-events:none}
[data-slot="dialog-popup"],[data-slot="popover-popup"],[data-slot="menu-popup"]{border-radius:14px!important}
[data-thread-details-card]{border-radius:14px!important}
::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-track{background:transparent}
[data-thread-item] [data-sidebar-row]{transition:background-color .16s ease,box-shadow .16s ease,transform .16s cubic-bezier(.2,.8,.2,1)!important}
[data-thread-item] [data-sidebar-row]:hover{transform:translateY(-1px)}
.chat-markdown-codeblock{transition:box-shadow .18s ease,border-color .18s ease}
[data-slot="button"]{transition:background-color .15s ease,color .15s ease,border-color .15s ease,filter .15s ease,box-shadow .15s ease,transform .15s cubic-bezier(.2,.8,.2,1)}
[data-slot="button"]:hover:not(:disabled){filter:brightness(1.18)}
[data-chat-composer-form] button[type="submit"]:hover:not(:disabled),button[aria-label="Send message"]:hover:not(:disabled){transform:scale(1.07)}
.chat-markdown a{transition:color .15s ease,text-shadow .15s ease,text-decoration-color .15s ease}
/* dark */
.dark [data-workspace-area="conversation"]{background:linear-gradient(90deg, rgba(4,5,10,.10) 0%, rgba(4,5,10,.62) 30%, rgba(4,5,10,.62) 70%, rgba(4,5,10,.10) 100%), linear-gradient(180deg, rgba(4,5,10,0) 60%, rgba(4,5,10,.45) 100%), var(--theme-background-image) center / cover no-repeat, #05060A!important}
.dark [data-workspace-area="conversation"]::after{background:none}
.dark [data-slot="sidebar-inner"]{background:linear-gradient(115deg, rgba(255,255,255,.06) 0%, rgba(255,255,255,0) 42%), linear-gradient(180deg, rgba(8,9,15,.50), rgba(6,7,11,.66)), #07080C!important;box-shadow:inset -1px 0 0 rgba(255,255,255,.08), inset 0 1px 0 rgba(255,255,255,.05)!important}
.dark [data-slot="sidebar-inner"]::after{background:linear-gradient(180deg, transparent 0%, rgba(110,150,255,.55) 30%, rgba(160,120,255,.35) 70%, transparent 100%)}
.dark [data-thread-item] [data-sidebar-row]:hover:not([aria-current]:not([aria-current="false"])){background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,.03))!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07),inset 0 1px 0 rgba(255,255,255,.14),0 6px 14px rgba(0,0,0,.3)!important}
.dark .chat-markdown-codeblock:hover{border-color:rgba(110,150,255,.38)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 0 0 1px rgba(52,107,241,.18),0 0 26px rgba(52,107,241,.16),0 8px 22px rgba(0,0,0,.35)!important}
.dark [data-slot="composer-host"]:hover:not(:focus-within){border-color:rgba(255,255,255,.24)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 0 0 1px rgba(255,255,255,.04),0 22px 50px rgba(0,0,0,.55)!important}
.dark [data-chat-composer-form] button[type="submit"]:hover:not(:disabled),.dark button[aria-label="Send message"]:hover:not(:disabled){box-shadow:0 0 0 1px rgba(255,255,255,.18),0 0 22px rgba(52,107,241,.65)!important}
.dark .chat-markdown a:hover{color:#A3BEFF!important;text-shadow:0 0 12px rgba(52,107,241,.7)!important;text-decoration-color:rgba(150,180,255,.9)!important}
.dark [class*="--chat-composer-attached-surface"]{--chat-composer-attached-surface:rgba(14,15,22,.42)!important}
.dark [class*="--chat-composer-attached-outline"]{--chat-composer-attached-outline:rgba(255,255,255,.10)!important}
.dark [data-chat-header]{background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.015)),rgba(10,10,14,.42)!important;box-shadow:inset 0 -1px 0 rgba(255,255,255,.08),0 10px 30px rgba(0,0,0,.25)!important}
.dark [data-user-message-bubble]{background:linear-gradient(180deg,rgba(255,255,255,.11) 0%,rgba(255,255,255,.045) 100%)!important;border:1px solid rgba(255,255,255,.13)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 -1px 0 rgba(255,255,255,.03),0 10px 28px rgba(0,0,0,.38)!important}
.dark [data-slot="composer-host"]{background:linear-gradient(180deg,rgba(255,255,255,.085),rgba(255,255,255,.025)),rgba(14,15,22,.5)!important;border:1px solid rgba(255,255,255,.13)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.15),0 22px 50px rgba(0,0,0,.55),0 2px 6px rgba(0,0,0,.4)!important}
.dark [data-slot="composer-host"]:focus-within{border-color:rgba(110,150,255,.6)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.15),0 0 0 3px rgba(52,107,241,.18),0 0 38px rgba(52,107,241,.20),0 22px 50px rgba(0,0,0,.55)!important}
.dark .chat-markdown-codeblock{background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.015)),rgba(0,0,0,.38)!important;border:1px solid rgba(255,255,255,.10)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 8px 22px rgba(0,0,0,.35)!important}
.dark [data-thread-item] [data-sidebar-row][aria-current]:not([aria-current="false"]){background:linear-gradient(180deg,rgba(255,255,255,.13),rgba(255,255,255,.05))!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.10),inset 0 1px 0 rgba(255,255,255,.16),0 6px 16px rgba(0,0,0,.35)!important}
.dark [data-slot="dialog-popup"],.dark [data-slot="popover-popup"],.dark [data-slot="menu-popup"],.dark [data-slot="tooltip-popup"]{background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.02)),rgba(16,17,24,.72)!important;border:1px solid rgba(255,255,255,.12)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 24px 60px rgba(0,0,0,.6)!important}
.dark [data-thread-details-card]{background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.02)),rgba(12,13,18,.55)!important;border:1px solid rgba(255,255,255,.10)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 14px 36px rgba(0,0,0,.45)!important}
.dark ::-webkit-scrollbar-thumb{background:rgba(255,255,255,.14);border-radius:10px;border:3px solid transparent;background-clip:padding-box}
/* light */
:root:not(.dark) [data-workspace-area="conversation"]{background:radial-gradient(55% 45% at 12% -5%, rgba(27,78,216,.16), transparent 70%), radial-gradient(50% 40% at 88% 6%, rgba(124,92,255,.13), transparent 70%), radial-gradient(60% 40% at 55% 108%, rgba(56,189,248,.14), transparent 70%), linear-gradient(180deg,#FBFBFD 0%,#F4F5F8 100%)!important}
:root:not(.dark) [data-slot="sidebar-inner"]{background:linear-gradient(115deg, rgba(255,255,255,.7) 0%, rgba(255,255,255,0) 42%), radial-gradient(120% 45% at 0% 0%, rgba(27,78,216,.14), transparent 65%), radial-gradient(110% 40% at 100% 100%, rgba(124,92,255,.10), transparent 70%), linear-gradient(180deg,#F6F7FA 0%,#EDEFF4 100%)!important;box-shadow:inset -1px 0 0 rgba(0,0,0,.06), inset 0 1px 0 rgba(255,255,255,.9)!important}
:root:not(.dark) [data-slot="sidebar-inner"]::after{background:linear-gradient(180deg, transparent 0%, rgba(27,78,216,.30) 30%, rgba(124,92,255,.22) 70%, transparent 100%)}
:root:not(.dark) [data-chat-header]{background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.55))!important;box-shadow:inset 0 -1px 0 rgba(0,0,0,.06),0 8px 24px rgba(30,40,90,.05)!important}
:root:not(.dark) [data-user-message-bubble]{background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.6))!important;border:1px solid rgba(255,255,255,.95)!important;box-shadow:0 0 0 1px rgba(20,30,70,.05),inset 0 1px 0 #fff,0 10px 26px rgba(30,40,90,.10),0 1px 2px rgba(30,40,90,.06)!important}
:root:not(.dark) [data-slot="composer-host"]{background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.58))!important;border:1px solid rgba(255,255,255,.95)!important;box-shadow:0 0 0 1px rgba(20,30,70,.06),inset 0 1px 0 #fff,0 18px 44px rgba(30,40,90,.14)!important}
:root:not(.dark) [data-slot="composer-host"]:focus-within{border-color:rgba(27,78,216,.45)!important;box-shadow:0 0 0 3px rgba(27,78,216,.14),inset 0 1px 0 #fff,0 18px 44px rgba(30,40,90,.14)!important}
:root:not(.dark) [data-thread-item] [data-sidebar-row][aria-current]:not([aria-current="false"]){background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.75))!important;box-shadow:0 0 0 1px rgba(20,30,70,.05),inset 0 1px 0 #fff,0 3px 10px rgba(30,40,90,.08)!important}`;

export const T3_LIFTED_THEME: ThemeDefinition = {
  id: T3_LIFTED_THEME_ID,
  label: "T3 lifted",
  appearance: "dark",
  colors: {
    ...T3_CODE_DARK_THEME_COLORS,
    canvas: "#000000",
    chrome: "#000000",
    surface: "#111111",
    surfaceRaised: "#111111",
    surfaceOverlay: "#111111",
    text: "#F5F5F5",
    textMuted: "#A1A1A1",
    border: "#1F1F1F",
    input: "#2E2E2E",
    focus: "#346BF1",
    accent: "#346BF1",
    accentForeground: "#FFFFFF",
    messageAction: "#346BF1",
    messageActionForeground: "#FFFFFF",
    accentSurface: "#0A0A0A",
    accentSurfaceForeground: "#F5F5F5",
    secondary: "#080808",
    secondaryForeground: "#F5F5F5",
    muted: "#080808",
    mutedForeground: "#A1A1A1",
    messageSurface: "#1E1E1E",
    messageForeground: "#F5F5F5",
    codeBackground: "#0A0A0A",
    codeForeground: "#E5E5E5",
    sidebar: "#000000",
    sidebarForeground: "#F1F3F7",
    sidebarMutedForeground: "#A3A3A3",
    sidebarRowHover: "#141414",
    sidebarRowActive: "#1C1C1C",
    sidebarRowSelected: "#121212",
    sidebarBorder: "#141414",
    terminalBackground: "#000000",
    terminalForeground: "#F5F5F5",
    terminalCursor: "#346BF1",
    terminalSelection: "#1A2C5C",
  },
  variants: {
    light: {
      ...T3_CODE_LIGHT_THEME_COLORS,
      canvas: "#FCFCFC",
      chrome: "#FCFCFC",
      surface: "#FFFFFF",
      surfaceRaised: "#FFFFFF",
      surfaceOverlay: "#FFFFFF",
      text: "#18181B",
      textMuted: "#71717B",
      border: "#E4E4E7",
      input: "#D4D4D8",
      focus: "#1B4ED8",
      accent: "#1B4ED8",
      accentForeground: "#FFFFFF",
      messageAction: "#1B4ED8",
      messageActionForeground: "#FFFFFF",
      accentSurface: "#F4F4F5",
      accentSurfaceForeground: "#18181B",
      secondary: "#FAFAFA",
      secondaryForeground: "#27272A",
      muted: "#FAFAFA",
      mutedForeground: "#71717B",
      messageSurface: "#EBEBED",
      messageForeground: "#18181B",
      codeBackground: "#F4F4F5",
      codeForeground: "#27272A",
      sidebar: "#FAFAFA",
      sidebarForeground: "#18181B",
      sidebarMutedForeground: "#71717B",
      sidebarRowHover: "#F4F4F5",
      sidebarRowActive: "#FFFFFF",
      sidebarRowSelected: "#FFFFFF",
      sidebarBorder: "#E4E4E7",
      terminalBackground: "#FFFFFF",
      terminalForeground: "#18181B",
      terminalCursor: "#1B4ED8",
      terminalSelection: "#C9D6F5",
    },
  },
  css: T3_LIFTED_CSS,
};

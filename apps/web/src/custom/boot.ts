// The custom UI's one import in main.tsx: its styles and the privacy-mode shortcut.
import "./customUi.css";
import { initPrivacyMode } from "./privacyMode";

import.meta.hot?.dispose(initPrivacyMode());

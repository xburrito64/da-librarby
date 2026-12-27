import React from "react";
import ReactDOM from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import App from "./App";
import "./index.css";
import "./theme/themes";
import { forceTheme, initTheme, preloadFonts } from "./theme/theme";
import { installInterfaceSounds, installSoundFocus, warmSounds } from "./theme/sound";
import { installMusic } from "./theme/music";
import { initScale } from "./ui/scale";
import { initPad } from "./controller/pad";
import { initMoving } from "./controller/moving";
import { initRumble } from "./controller/rumble";
import { installMeter } from "./perf/meter";
import type { StressArgs } from "./perf/stress";

initTheme();
preloadFonts();
initScale();
installInterfaceSounds();
installSoundFocus();
warmSounds();
installMusic();
initPad();
initMoving();
initRumble();
installMeter();

// Dev builds only: lets scripts/shot.mjs show each theme for a screenshot without saving it.
if (import.meta.env.DEV) Object.assign(window, { __da: { forceTheme } });

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// The window starts hidden; show it once the first frame (in the right theme) is drawn.
requestAnimationFrame(() => requestAnimationFrame(() => invoke("app_ready").catch(() => {})));

// Started for the stress test (src/perf/stress.ts).
invoke<StressArgs | null>("perf_stress_args")
  .then((args) => args && import("./perf/stress").then((m) => m.runStress(args)))
  .catch((e) => console.error("Stress test failed", e));

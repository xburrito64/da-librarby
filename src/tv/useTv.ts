import { useSyncExternalStore } from "react";
import { followTv, tvView } from "./engine";

/** What's on, and whether it's over the whole window. */
export const useTv = () => useSyncExternalStore(followTv, tvView);

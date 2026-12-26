// Subtitle timing, and a subtitle file dropped onto the video. Both belong to the file.
import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getSetting, setSetting } from "../ui/settings";
import { mpv } from "./mpv";
import { delayText, SUBTITLE_FILE } from "./rules";

/** Setting per file: `ui.file.<id>`. */
interface FileFixes {
  /** Seconds the subtitles come later (less than 0: earlier). */
  delay?: number;
  /** A subtitle file given to it. */
  sub?: string;
}

const STEP = 0.1;

export function useSubtitleFixes(fileId: number, onNotice: (text: string) => void) {
  const [delay, setDelay] = useState(0);
  /** A file is held over the video: whether it's one that can be used. */
  const [dropping, setDropping] = useState<"yes" | "no" | null>(null);
  const fixes = useRef<FileFixes>({});
  const loaded = useRef<Promise<void>>(Promise.resolve());
  const notice = useRef(onNotice);
  notice.current = onNotice;
  const key = `ui.file.${fileId}`;

  useEffect(() => {
    fixes.current = {};
    setDelay(0);
    mpv.setProperty("sub-delay", 0).catch(() => {});
    let here = true;
    loaded.current = getSetting<FileFixes>(key).then((f) => {
      if (!here || !f) return;
      fixes.current = f;
      setDelay(f.delay ?? 0);
      mpv.setProperty("sub-delay", f.delay ?? 0).catch(() => {});
    });
    return () => {
      here = false;
    };
  }, [key]);

  const save = useCallback(() => {
    const { delay, sub } = fixes.current;
    setSetting(key, delay || sub ? { delay: delay || undefined, sub } : null);
  }, [key]);

  /** Once the file is open: its own subtitle file. (Gone since: the others are still there.) */
  const onLoaded = useCallback(async () => {
    await loaded.current;
    if (fixes.current.sub) mpv.command("sub-add", fixes.current.sub, "select").catch(() => {});
  }, []);

  const move = useCallback(
    (steps: number) => {
      const next = steps === 0 ? 0 : Math.round(((fixes.current.delay ?? 0) + steps * STEP) * 10) / 10;
      fixes.current = { ...fixes.current, delay: next };
      setDelay(next);
      mpv.setProperty("sub-delay", next).catch(() => {});
      notice.current(`Subtitles ${delayText(next)}`);
      save();
    },
    [save],
  );

  useEffect(() => {
    const off = getCurrentWebview().onDragDropEvent((e) => {
      const p = e.payload;
      if (p.type === "enter") setDropping(p.paths.some((f) => SUBTITLE_FILE.test(f)) ? "yes" : "no");
      else if (p.type === "leave") setDropping(null);
      else if (p.type === "drop") {
        setDropping(null);
        const file = p.paths.find((f) => SUBTITLE_FILE.test(f));
        if (!file) return notice.current("That's not a subtitle file");
        mpv
          .command("sub-add", file, "select")
          .then(() => {
            fixes.current = { ...fixes.current, sub: file };
            save();
            notice.current(`Subtitles: ${file.split(/[\\/]/).pop()}`);
          })
          .catch(() => notice.current("That subtitle file couldn't be read"));
      }
    });
    return () => {
      off.then((f) => f()).catch(() => {});
    };
  }, [save]);

  return { delay, move, onLoaded, dropping };
}

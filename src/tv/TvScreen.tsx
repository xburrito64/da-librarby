// Where Da Librarby TV goes when it isn't on Home: over the whole window, or out of sight.
import { useEffect, useLayoutEffect, useRef } from "react";
import type { PlayItem } from "../library/api";
import { useTheme } from "../theme/theme";
import { setTvPlaces, setTvTheme, tvBusy } from "./engine";
import { usePadTv } from "./usePadTv";
import { useTv } from "./useTv";
import "./tv.css";

export default function TvScreen({ busy, onClear, onPlay }: { busy: boolean; onClear: () => Promise<void>; onPlay: (item: PlayItem) => void }) {
  const out = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const { big } = useTv();
  const theme = useTheme();
  usePadTv();

  const corner = useRef(busy);
  corner.current = busy;
  useLayoutEffect(() => {
    setTvPlaces(out.current!, over.current!, { clear: async () => (corner.current ? onClear() : undefined), play: onPlay });
  }, [onClear, onPlay]);
  useEffect(() => setTvTheme(theme), [theme]);
  useEffect(() => tvBusy(busy), [busy]);

  return (
    <>
      <div className="tv-out" ref={out} aria-hidden="true" />
      <div className={`tv-over ${big ? "is-big" : ""}`} ref={over} />
    </>
  );
}

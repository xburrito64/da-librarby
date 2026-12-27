// The spoiler veil, drawn: over a picture and over words. Pointing at one for a moment shows what's under
// it (theme/base/veil.css). Which episodes have one: veilRules.ts. The choices about it: VeilChoices.tsx.
import { useCallback } from "react";

/** Lays the veil over the picture before it (in the same box). The picture's colours, sixteen dots wide,
 *  show through where the theme lets them. */
export function PictureVeil({ src }: { src: string | undefined }) {
  return (
    <span className="veil" aria-hidden="true">
      {src && <Glow key={src} src={src} />}
      <span className="veil__over" />
    </span>
  );
}

/** What to do once a veil comes near the screen: a long season's pictures don't all load at once. */
const waiting = new Map<Element, () => void>();
const near =
  typeof IntersectionObserver === "undefined"
    ? null
    : new IntersectionObserver(
        (entries) => {
          for (const e of entries) if (e.isIntersecting) waiting.get(e.target)?.();
        },
        { rootMargin: "500px" },
      );

/** (Drawn once, tiny: blurring the real picture would cost every frame.) */
function Glow({ src }: { src: string }) {
  const draw = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return;
      let gone = false;
      const forget = () => {
        waiting.delete(canvas);
        near?.unobserve(canvas);
      };
      waiting.set(canvas, () => {
        forget();
        const picture = new Image();
        picture.src = src;
        // (Unpacked in the background first, so drawing it is nothing.)
        picture
          .decode()
          .then(() => !gone && canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height))
          .catch(() => {});
      });
      near?.observe(canvas);
      return () => {
        gone = true;
        forget();
      };
    },
    [src],
  );
  return <canvas className="veil__glow" ref={draw} width={16} height={9} />;
}

/** Words under the veil, or just the words. */
export function Veiled({ on, children }: { on: boolean; children: React.ReactNode }) {
  return on ? <span className="veil-text">{children}</span> : <>{children}</>;
}

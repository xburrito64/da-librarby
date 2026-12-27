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

/** Each picture's colours, sixteen dots wide, once they've been made. */
const colours = new Map<string, string>();

async function coloursOf(src: string) {
  const known = colours.get(src);
  if (known) return known;
  const picture = new Image();
  // (Asked for in a way that lets its dots be read.)
  picture.crossOrigin = "anonymous";
  picture.src = src;
  // (Unpacked in the background first, so drawing it is nothing.)
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 9;
  canvas.getContext("2d")?.drawImage(picture, 0, 0, 16, 9);
  const made = `url(${canvas.toDataURL()})`;
  colours.set(src, made);
  return made;
}

/** (A tiny picture stretched wide: blurring the real one would cost every frame, and so did a canvas on the
 *  page: each one became a layer of its own for the graphics card.) */
function Glow({ src }: { src: string }) {
  const draw = useCallback(
    (box: HTMLSpanElement | null) => {
      if (!box) return;
      let gone = false;
      const forget = () => {
        waiting.delete(box);
        near?.unobserve(box);
      };
      waiting.set(box, () => {
        forget();
        coloursOf(src)
          .then((made) => {
            if (!gone) box.style.backgroundImage = made;
          })
          .catch(() => {});
      });
      near?.observe(box);
      return () => {
        gone = true;
        forget();
      };
    },
    [src],
  );
  return <span className="veil__glow" ref={draw} />;
}

/** Words under the veil, or just the words. */
export function Veiled({ on, children }: { on: boolean; children: string }) {
  return on ? (
    <span className="veil-text" style={{ "--len": children.length } as React.CSSProperties}>
      {children}
    </span>
  ) : (
    <>{children}</>
  );
}

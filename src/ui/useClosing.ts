// A dialog's way out: Esc or the mouse's back button closes it, and keys go to it while it's open.
import { useEffect } from "react";

export function useClosing(panel: React.RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => panel.current?.focus({ preventScroll: true }), [panel]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onMouse = (e: MouseEvent) => e.button === 3 && onClose();
    window.addEventListener("keydown", onKey);
    window.addEventListener("mouseup", onMouse);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mouseup", onMouse);
    };
  }, [onClose]);
}

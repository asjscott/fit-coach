import { useEffect, useState } from "react";
import type { ViewStyle } from "react-native";

type Frame = { top: number; left: number; width: number; height: number };

function frameOf(viewport: VisualViewport): Frame {
  return { top: viewport.offsetTop, left: viewport.offsetLeft, width: viewport.width, height: viewport.height };
}

// Where a dialog's root goes while open on the web (#238). iOS Safari shrinks only the visual viewport for the
// keyboard, so a dialog filling the layout viewport has its lower fields "hidden", and Safari pans the whole page to
// each one on focus. Sized and placed to the visual viewport, following its resize and scroll, the dialog sits above
// the keyboard and its body scrolls, so Safari has nothing to pan. The page behind is kept from scrolling meanwhile and
// put back where it was on close
export function useKeyboardFrame(open: boolean): ViewStyle | undefined {
  const [frame, setFrame] = useState<Frame | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !viewport) return;
    const { scrollX, scrollY } = window;
    const html = document.documentElement;
    const before = { html: html.style.overflow, body: document.body.style.overflow };
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    const follow = () => setFrame(frameOf(viewport));
    follow();
    viewport.addEventListener("resize", follow);
    viewport.addEventListener("scroll", follow);
    return () => {
      viewport.removeEventListener("resize", follow);
      viewport.removeEventListener("scroll", follow);
      html.style.overflow = before.html;
      document.body.style.overflow = before.body;
      window.scrollTo(scrollX, scrollY);
      setFrame(null);
    };
  }, [open]);

  return frame ? { position: "absolute", flex: undefined, ...frame } : undefined;
}

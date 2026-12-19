// [custom-ui] Canvas host for the star drift background. It makes its parent `isolate` itself, so
// the -z-10 layer sits above the parent's own background but under the messages.
import { useEffect, useRef } from "react";

import { startStarDrift } from "./starDriftEngine";

export function StarDrift() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- runs the canvas animation loop while mounted
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const parent = canvas.parentElement;
    const isolation = parent?.style.isolation ?? "";
    if (parent) parent.style.isolation = "isolate";
    const stop = startStarDrift(canvas);
    return () => {
      stop();
      if (parent) parent.style.isolation = isolation;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-custom-star-drift=""
      className="pointer-events-none absolute inset-0 -z-10 size-full"
    />
  );
}

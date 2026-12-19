// [custom-ui] A slow glide through a starfield behind the chat. Kept cheap: one pre-rendered glow
// sprite, 30 fps, nothing drawn while hidden, one still frame for reduced motion. The tint is fixed
// so a pink theme never turns the stars pink.
import { observeResize } from "~/lib/observeResize";

export const STAR_COUNT = 90;
const SPEED = 0.06; // depth units per second; a star takes about 16s to reach you
const FRAME_MS = 1000 / 30;
const TINT: Rgb = [159, 182, 255];

export type Star = { x: number; y: number; z: number };
type Rgb = [number, number, number];

const spawn = (star: Star, z: number) => {
  star.x = Math.random() * 2 - 1;
  star.y = Math.random() * 2 - 1;
  star.z = z;
};

export function createStars(count = STAR_COUNT): Star[] {
  return Array.from({ length: count }, () => {
    const star = { x: 0, y: 0, z: 0 };
    spawn(star, 0.05 + Math.random() * 0.95);
    return star;
  });
}

/** Moves every star toward the viewer and sends any that pass the camera back to the far plane. */
export function stepStars(stars: Star[], dt: number): void {
  for (const star of stars) {
    star.z -= dt * SPEED;
    if (star.z <= 0.02) spawn(star, 1);
  }
}

/** Screen position of a star, or null once it has left the visible area. */
export function projectStar(star: Star, width: number, height: number) {
  const x = width / 2 + (star.x / star.z) * width * 0.35;
  const y = height / 2 + (star.y / star.z) * height * 0.35;
  if (x < -10 || x > width + 10 || y < -10 || y > height + 10) return null;
  return { x, y, near: 1 - star.z };
}

function makeGlowSprite([r, g, b]: Rgb): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const ctx = sprite.getContext("2d");
  if (!ctx) return sprite;
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, "rgba(255,255,255,1)");
  glow.addColorStop(0.18, `rgba(${r},${g},${b},0.95)`);
  glow.addColorStop(0.45, `rgba(${r},${g},${b},0.25)`);
  glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  return sprite;
}

/** Starts the animation on a canvas and returns a function that stops it and cleans up. */
export function startStarDrift(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const stars = createStars();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const sprite = makeGlowSprite(TINT);
  let width = 0;
  let height = 0;
  let raf = 0;
  let lastFrame = 0;

  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const dpr = canvas.width / Math.max(1, width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#fff";
    for (const star of stars) {
      const point = projectStar(star, width, height);
      if (!point) {
        star.z = 0; // off screen: recycle on the next step
        continue;
      }
      ctx.globalAlpha = Math.min(1, 0.15 + point.near * 1.1);
      if (point.near < 0.45) {
        const size = 0.8 + point.near * 1.6;
        ctx.fillRect(point.x - size / 2, point.y - size / 2, size, size);
      } else {
        const radius = (0.4 + point.near * point.near * 3.2) * 3;
        ctx.drawImage(sprite, point.x - radius, point.y - radius, radius * 2, radius * 2);
      }
    }
    ctx.globalAlpha = 1;
  };

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (now - lastFrame < FRAME_MS) return;
    stepStars(stars, Math.min(0.1, (now - lastFrame) / 1000));
    lastFrame = now;
    draw();
  };

  const run = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (reducedMotion.matches || document.hidden) {
      draw();
      return;
    }
    lastFrame = performance.now();
    raf = requestAnimationFrame(tick);
  };

  const stopResize = observeResize(canvas, () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    draw();
  });

  document.addEventListener("visibilitychange", run);
  reducedMotion.addEventListener("change", run);
  run();

  return () => {
    cancelAnimationFrame(raf);
    stopResize();
    document.removeEventListener("visibilitychange", run);
    reducedMotion.removeEventListener("change", run);
  };
}

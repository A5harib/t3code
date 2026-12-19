import { describe, expect, it } from "vite-plus/test";

import { STAR_COUNT, createStars, projectStar, stepStars } from "./starDriftEngine";

describe("starDrift", () => {
  it("creates the reduced star count, all inside the depth range", () => {
    const stars = createStars();
    expect(stars).toHaveLength(STAR_COUNT);
    expect(STAR_COUNT).toBeLessThan(100);
    for (const star of stars) {
      expect(star.z).toBeGreaterThan(0.02);
      expect(star.z).toBeLessThanOrEqual(1);
    }
  });

  it("moves stars toward the viewer and recycles the ones that pass", () => {
    const stars = [
      { x: 0.1, y: 0.1, z: 0.5 },
      { x: 0.1, y: 0.1, z: 0.021 },
    ];
    stepStars(stars, 0.1);
    expect(stars[0]?.z).toBeCloseTo(0.494);
    expect(stars[1]?.z).toBe(1);
  });

  it("projects from the center outward and drops stars that leave the screen", () => {
    expect(projectStar({ x: 0, y: 0, z: 0.5 }, 800, 600)).toEqual({ x: 400, y: 300, near: 0.5 });
    expect(projectStar({ x: 1, y: 1, z: 0.05 }, 800, 600)).toBeNull();
  });
});

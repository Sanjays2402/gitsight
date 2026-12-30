/**
 * GitSight shared graph density (W71).
 *
 * STACK-AGNOSTIC. No `vscode`, no Node built-ins, no DOM. The single source
 * of truth for how tall a commit row is, so the lane SVG, the HTML rows, the
 * windowing maths and the minimap can never disagree about it (a mismatch
 * makes every row drift a little further from its node down the graph).
 *
 * Tests: test/git/graphDensity.test.ts
 */

export type GraphDensity = 'comfortable' | 'compact';

/** The surfaces that draw a graph; each has its own base type size. */
export type GraphSurface = 'web' | 'vscode';

export const DEFAULT_DENSITY: GraphDensity = 'comfortable';

const ROW_HEIGHTS: Record<GraphSurface, Record<GraphDensity, number>> = {
  web: { comfortable: 32, compact: 24 },
  vscode: { comfortable: 28, compact: 22 },
};

/** Narrow an untrusted value (localStorage, settings.json) to a density. */
export function coerceDensity(value: unknown): GraphDensity {
  return value === 'compact' || value === 'comfortable' ? value : DEFAULT_DENSITY;
}

export function toggleDensity(current: GraphDensity): GraphDensity {
  return current === 'compact' ? 'comfortable' : 'compact';
}

/** Row height in px for a density on a surface. */
export function densityRowHeight(density: GraphDensity, surface: GraphSurface): number {
  return ROW_HEIGHTS[surface][density];
}

/**
 * The scrollTop that keeps the same commit at the top of the viewport after
 * the row height changes from `from` to `to`.
 */
export function rescaleScroll(scrollTop: number, from: number, to: number): number {
  if (!(scrollTop > 0) || !(from > 0) || !(to > 0)) return 0;
  return Math.round((scrollTop / from) * to);
}

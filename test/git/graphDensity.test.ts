import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  coerceDensity,
  toggleDensity,
  densityRowHeight,
  rescaleScroll,
} from '../../src/shared/graphDensity';
import { buildLaneSvg } from '../../src/shared/graphCore';

test('coerceDensity accepts known values and defaults everything else', () => {
  assert.equal(coerceDensity('compact'), 'compact');
  assert.equal(coerceDensity('comfortable'), 'comfortable');
  for (const junk of [null, undefined, '', 'COMPACT', 24, {}, 'constructor']) {
    assert.equal(coerceDensity(junk), 'comfortable');
  }
});

test('toggleDensity is its own inverse', () => {
  assert.equal(toggleDensity('comfortable'), 'compact');
  assert.equal(toggleDensity(toggleDensity('comfortable')), 'comfortable');
});

test('compact is shorter on every surface, and buildLaneSvg uses each height unclamped', () => {
  for (const surface of ['web', 'vscode'] as const) {
    assert.ok(densityRowHeight('compact', surface) < densityRowHeight('comfortable', surface));
    for (const density of ['compact', 'comfortable'] as const) {
      const h = densityRowHeight(density, surface);
      assert.equal(buildLaneSvg([], { rowHeight: h }).rowHeight, h);
    }
  }
});

test('rescaleScroll keeps the same row at the top of the viewport', () => {
  assert.equal(rescaleScroll(100 * 32, 32, 24), 100 * 24);
  assert.equal(rescaleScroll(100 * 24, 24, 32), 100 * 32);
  // Half-way through a row stays half-way through it.
  assert.equal(rescaleScroll(10.5 * 32, 32, 24), 10.5 * 24);
});

test('rescaleScroll is safe on degenerate input', () => {
  assert.equal(rescaleScroll(0, 32, 24), 0);
  assert.equal(rescaleScroll(-5, 32, 24), 0);
  assert.equal(rescaleScroll(NaN, 32, 24), 0);
  assert.equal(rescaleScroll(100, 0, 24), 0);
});

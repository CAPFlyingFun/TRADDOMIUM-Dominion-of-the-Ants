// @vitest-environment jsdom
/** No word on a slot is ever cut off: every use there is, in the hotbar, in ••• and in the tray her slots are filled from. */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearCockpit, cockpit } from '../../src/game/controls/cockpit';
import type { Design } from '../../src/game/controls/design';
import { placesFor } from '../../src/game/controls/places';
import { INSIDE_SLOT, UseButton } from '../../src/game/controls/UseButton';
import { nowOf, wordOfUse } from '../../src/game/controls/uses';
import { isPortable, wordOfLook } from '../../src/game/ground/load';
import { itemUse } from '../../src/game/hotbar/bar';
import type { SlotUse } from '../../src/game/hotbar/contract';
import { setOf } from '../../src/game/hotbar/sets';
import { CREATURES } from '../../src/game/wild/species';

/** How wide a letter is, in shares of its size: Inter SemiBold, which is a little wider than what an iPhone writes with. */
const LETTERS: Readonly<Record<string, number>> = {
  A: 0.728, B: 0.659, C: 0.737, D: 0.722, E: 0.605, F: 0.588, G: 0.749, H: 0.746, I: 0.277, J: 0.58, K: 0.703, L: 0.565, M: 0.922, N: 0.759, O: 0.769, P: 0.645, Q: 0.773, R: 0.652, S: 0.65, T: 0.66, U: 0.736, V: 0.728, W: 1.02, X: 0.72, Y: 0.713, Z: 0.652,
  a: 0.574, b: 0.624, c: 0.583, d: 0.624, e: 0.591, f: 0.389, g: 0.625, h: 0.612, i: 0.262, j: 0.262, k: 0.569, l: 0.262, m: 0.9, n: 0.612, o: 0.609, p: 0.624, q: 0.624, r: 0.397, s: 0.549, t: 0.353, u: 0.612, v: 0.587, w: 0.839, x: 0.569, y: 0.588, z: 0.566, ' ': 0.252,
};
const long = (word: string): number => [...word].reduce((sum, c) => sum + (LETTERS[c] ?? 1), 0);

const css = readFileSync('src/game/controls/controls.css', 'utf8');
const rule = (selector: string): string => css.split('\n').join(' ').split(`${selector} {`)[1]?.split('}')[0] ?? '';
const px = (selector: string, what: string): number => Number(new RegExp(`(?:^|[ ;])${what}: ([\\d.]+)px`).exec(rule(selector))![1]);
/** The room for words: without its rim and what is kept free inside it. */
const HOTBAR = { wide: px('.slot', 'width') - 2 * (px('.slot', 'border') || 1.3) - 2, letters: px('.slot', 'font-size') }, TRAY = { wide: px('.arranger-row.is-many .slot', 'width') - 4.6, letters: px('.arranger-row.is-many .slot', 'font-size') };
const PAIR = px('.slot.is-pair > span', 'font-size');

const LOOKS = Array.from({ length: 24 }, (_, look) => look).filter((look) => wordOfLook(look) !== 'thing' && isPortable(0, look));
const ITEMS: SlotUse[] = [...LOOKS.map((look) => itemUse({ look, of: '' })), ...Object.keys(CREATURES).map((of) => itemUse({ look: LOOKS[0], of }))];
const NOTHING: Design = { name: '', both: {}, ground: {}, air: {} };
/** Of her with wings, and of every animal there is that she could ever be. */
const SETS = ['ant', ...Object.keys(CREATURES)].map((creature) => setOf({ creature, wings: true, leaps: true }));
const USES = [...new Set<SlotUse>([...SETS.flatMap(({ may, buttons }) => [...may, ...(buttons as readonly string[]).filter((b): b is 'bite' | 'sting' | 'grip' => ['bite', 'sting', 'grip'].includes(b))]), ...ITEMS])];

/** What stands on a slot with it, and in how many lines. */
function shown(use: SlotUse): { readonly words: string; readonly pair: boolean; readonly label: string | null } {
  const slot = document.createElement('button');
  slot.className = 'slot';
  slot.innerHTML = INSIDE_SLOT;
  new UseButton(slot).show(use);
  return { words: slot.querySelector('span')!.textContent!, pair: slot.classList.contains('is-pair'), label: slot.getAttribute('aria-label') };
}
function fits(use: SlotUse, when = ''): void {
  const { words, pair } = shown(use), lines = pair ? words.split(' ') : [words];
  expect(words, `${use} ${when}`).not.toBe('');
  expect(lines.length, `${words}: two lines at the most`).toBeLessThanOrEqual(2);
  for (const { wide, letters } of [HOTBAR, TRAY]) expect(Math.max(...lines.map(long)) * (pair ? PAIR : letters), `${words} ${when} in ${wide}`).toBeLessThanOrEqual(wide);
}

describe('the words on her slots', () => {
  beforeEach(() => clearCockpit());

  it('all fit, whatever lies there', () => {
    expect([HOTBAR.wide, HOTBAR.letters, USES.length > 25]).toEqual([expect.closeTo(52, 0), 11.5, true]);
    for (const use of USES) fits(use);
  });

  it('fit as well while something goes on, or is another thing than usual', () => {
    for (const repose of ['up', 'rest', 'sleep'] as const) {
      cockpit.repose = repose;
      fits('rest', repose);
    }
    cockpit.signals.isOn = true;
    expect(nowOf('call').word).toBe('Signal');
    fits('call', 'outside');
  });

  it('and are large enough to read, with a finger’s room, on his phone and on the smallest', () => {
    const glass = { left: 0, right: 0, top: 0, bottom: 0 }, none = { hole: null, round: 0 } as unknown as Parameters<typeof placesFor>[2];
    for (const [wide, high] of [[932, 430], [667, 375]]) {
      const { size } = placesFor(NOTHING, { wide, high, ...glass }, none, { wings: false }).both.hotbar;
      expect(px('.slot', 'width') * size).toBeGreaterThanOrEqual(44);
      expect(Math.min(HOTBAR.letters, PAIR) * size).toBeGreaterThanOrEqual(9);
    }
  });

  it('her inventory is “Items” there, and called by its full name everywhere else', () => {
    expect(shown('bag')).toMatchObject({ words: 'Items', label: 'Inventory' });
    expect(wordOfUse('bag')).toBe('Inventory');
  });
});

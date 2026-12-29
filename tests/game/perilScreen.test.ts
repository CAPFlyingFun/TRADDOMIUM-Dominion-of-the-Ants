// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { cockpit } from '../../src/game/controls/cockpit';
import { SCREENS } from '../../src/game/controls/devices';
import { PerilView, roomFor } from '../../src/game/controls/PerilView';
import type { Spot } from '../../src/game/controls/room';

/** The ring the warning stands on, and what it may come to lie on, as the stylesheet has them. */
const middleOf = (wide: number, high: number) => ({ x: wide / 2, y: high * 0.44 }), ringOf = (wide: number, high: number): number => Math.min(high * 0.25, wide * 0.3);
function above(wide: number, { x = wide / 2, y = 16.95, size = 1, line = true } = {}): Spot[] {
  const half = Math.max(75, Math.min(118.5, wide / 2 - 190));
  return [{ x, y, w: 2 * half * size, h: 19.7 * size }, ...(line ? [{ x, y: y + 30.95 * size, w: 149 * size, h: 21.2 * size }] : [])];
}
/** The corners of the warning with its beat at the widest, and of its arrow, from its middle so far out. */
function corners(turn: number, wide: number, high: number, out: number): [number, number][] {
  const { x, y } = middleOf(wide, high), at = (far: number, aside: number): [number, number] => [x + Math.sin(turn) * (out + far) + Math.cos(turn) * aside, y - Math.cos(turn) * (out + far) + Math.sin(turn) * aside], [mx, my] = at(0, 0);
  return [[mx - 25.3, my - 25.3], [mx + 25.3, my - 25.3], [mx - 25.3, my + 25.3], [mx + 25.3, my + 25.3], at(38, 0), at(23, 13), at(23, -13)];
}
const covers = (turn: number, wide: number, high: number, out: number, spots: readonly Spot[]): boolean => corners(turn, wide, high, out).some(([x, y]) => spots.some((s) => Math.abs(x - s.x) < s.w / 2 && Math.abs(y - s.y) < s.h / 2));
const TURNS = Array.from({ length: 72 }, (_, i) => (i - 36) * (Math.PI / 36));

describe('the warning of one about to strike her', () => {
  // The table's, one with a home button, the smallest there is, and each with a browser's bars over it.
  const glasses = [...SCREENS.flatMap(({ wide, high }) => (wide === undefined || high === undefined ? [] : [[wide, high]])), [667, 375], [568, 320]].flatMap(([wide, high]) => [[wide, high], [wide, high - 45]]).filter(([wide]) => wide >= 568 && wide <= 956);

  it('keeps clear of the compass and of the line about what she is after, on any screen and whichever side it is on', () => {
    expect(glasses.length).toBeGreaterThan(10);
    for (const [wide, high] of glasses) for (const line of [true, false]) for (const turn of TURNS) {
      const spots = above(wide, { line }), out = Math.min(ringOf(wide, high), roomFor(turn, middleOf(wide, high), spots));
      expect(covers(turn, wide, high, out, spots), `${wide} x ${high}, ${line ? 'with' : 'without'} the line, ${turn.toFixed(2)}`).toBe(false);
    }
  });

  it('is no nearer to the middle than that takes, and where nothing is in its way it stands as far out as ever', () => {
    const at = (turn: number, line = true): number => Math.min(ringOf(932, 430), roomFor(turn, middleOf(932, 430), above(932, { line })));
    // The line ends 58.5 from the edge of the glass, and 4 are between that and the arrow.
    expect(189.2 - at(0) - 38).toBeCloseTo(62.5, -0.5);
    for (const turn of [0.9, -0.9, 1.6, Math.PI]) expect(at(turn), String(turn)).toBe(107.5);
    for (const turn of TURNS) expect(at(turn, false), String(turn)).toBe(107.5);
  });

  it('goes by where she has put the compass and how big, and stands over it only where there is no room before it', () => {
    let over = 0, clear = 0;
    for (const size of [0.5, 1, 1.4, 2]) for (const [x, y] of [[466, 20], [466, 60], [250, 30], [700, 45], [466, 400], [466, 190]]) for (const turn of TURNS) {
      const spots = above(932, { x, y, size }), room = roomFor(turn, middleOf(932, 430), spots), out = Math.min(ringOf(932, 430), room);
      expect(out).toBeGreaterThanOrEqual(20);
      if (!covers(turn, 932, 430, out, spots)) clear += 1;
      else {
        over += 1;
        expect(room).toBe(Infinity);
      }
    }
    expect(clear / (clear + over)).toBeGreaterThan(0.75);
  });
});

describe('on the screen', () => {
  let view: PerilView, line: { hidden: boolean };
  const box = (e: Element, [s]: readonly Spot[]): void => {
    e.getBoundingClientRect = () => new DOMRect(s.x - s.w / 2, s.y - s.h / 2, line.hidden && e.className === 'hud-aim' ? 0 : s.w, s.h);
  };
  const room = (): string => (view.element.querySelector('.peril-coming') as HTMLElement).style.getPropertyValue('--room');
  const shows = (turn: number | null): string => {
    cockpit.perils.coming = turn === null ? null : { turn, along: 0.3 };
    view.show({ glows: true, signs: true });
    return room();
  };
  beforeEach(() => {
    view = new PerilView();
    const hud = document.createElement('div'), [compass, aim] = ['hud-compass', 'hud-aim'].map((name) => Object.assign(document.createElement('div'), { className: name })), [strip, under] = above(932);
    line = { hidden: false };
    hud.append(view.element, compass, aim);
    box(compass, [strip]);
    box(aim, [under]);
    const coming = view.element.querySelector('.peril-coming') as HTMLElement;
    Object.defineProperties(coming, { offsetLeft: { value: 466 }, offsetTop: { value: 189 } });
  });

  it('comes in under the line straight ahead, moves out again as it goes round her, and looks afresh each time one comes', () => {
    expect(shows(0)).toBe('88px');
    expect(shows(Math.PI)).toBe('');
    expect(shows(0)).toBe('88px');
    line.hidden = true;
    // It looks only as it comes.
    expect(shows(0.5)).not.toBe('');
    shows(null);
    expect(Number.parseFloat(shows(0))).toBeGreaterThan(107.5);
  });

  it('makes room for what is said just now, also when that comes while it stands there', () => {
    const said = Object.assign(document.createElement('div'), { className: 'hud-alert' }), isSaid = (): boolean => performance.now() < cockpit.noticeUntil;
    said.getBoundingClientRect = () => (isSaid() ? new DOMRect(380, 64, 172, 34) : new DOMRect(0, 0, 0, 0));
    view.element.parentElement!.append(said);
    expect(shows(0)).toBe('88px');
    Object.assign(cockpit, { notice: 'She wraps you in silk!', noticeUntil: performance.now() + 60_000 });
    shows(0);
    // Right under it, with the tip of its arrow.
    const tip = 189 - Number.parseFloat(shows(0)) - 38;
    expect([tip > 98, tip < 106]).toEqual([true, true]);
    cockpit.noticeUntil = 0;
    shows(0);
    expect(shows(0)).toBe('88px');
  });
});

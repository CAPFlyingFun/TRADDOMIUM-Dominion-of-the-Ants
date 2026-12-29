/** The cellar spider in her loose web (`hunters/mind/WebMind.ts`, her row in `data/hunters.json`): she hangs under her threads, whirls when they are touched, throws silk from a way off and bites only then, and whirls when somebody comes too near. On a real web, with the real snare. */
import { describe, expect, it } from 'vitest';
import type { Act } from '../../src/game/hunters/contract';
import { CELLAR } from '../../src/game/hunters/mind/numbers';
import { v3, type Vec3 } from '../../src/game/vec';
import { waysOf } from '../../src/game/webs/ways';
import { One } from './huntersRig';
import { WebStage, WORKER, type Puppet, type WebStageOptions } from './webRig';

const N = CELLAR.mind, A = 'a1';
const cellar = (options: WebStageOptions = {}): WebStage => new WebStage({ species: 'cellar-spider', pattern: 'loose', hunger: 0.7, ...options }).plays(2);
/** On a thread that bears somebody, some 6 cm from where she hangs. */
const onThread = ({ web }: WebStage): Vec3 => {
  const ways = waysOf(web), heart = ways.knot(web.heart, v3()), off = (i: number): number => Math.abs(ways.at({ thread: i, t: 0.5 }, v3()).x - heart.x - 6);
  const thread = Array.from({ length: web.from.length }, (_, i) => i).filter((i) => ways.bears(i) && ways.long[i] > 1).sort((a, b) => off(a) - off(b))[0], { x, y, z } = ways.at({ thread, t: 0.5 }, v3());
  return v3(web.at.x + x, web.at.y + y - 0.4, web.at.z + z);
};
/** A grown Worker with a leg in a loop of it, who pulls. */
const tangled = (s: WebStage): { her: Puppet; does: () => void } => {
  const her = s.puts(A, onThread(s), {}, WORKER);
  s.snare.winds(A, WORKER, 1);
  let next = 0;
  return { her, does: () => {
    if (s.t < next || !s.all.includes(her)) return;
    next = s.t + 0.6;
    (s.snare.shakes as unknown[]).push({ web: s.snare.name, at: v3(her.seen.at.wx, her.seen.height, her.seen.at.wz), hard: 0.55, who: A });
  } };
};
const order = (s: WebStage): Act[] => s.acts.map(({ act }) => act).filter((act, i, all) => act !== all[i - 1] && act !== 'hangs');
const first = (s: WebStage, act: Act, from = 0): number => s.acts.find((a) => a.act === act && a.t >= from)!.t;

describe('at home', () => {
  it('she hangs under her threads and minds nobody who touches none of them and keeps his distance', () => {
    const s = cellar({ hunger: 1 });
    expect(s.act).toBe('hangs');
    s.puts(A, v3(s.web.at.x, s.low, s.web.at.z));
    s.plays(30);
    expect(s.blows).toEqual([]);
    expect(s.acts).toHaveLength(1);
  });
});

describe('somebody is tangled in her web', () => {
  it('and struggles: she whirls, comes no nearer than her long legs throw, flings silk three times, and bites only then, after whirling once more', () => {
    for (const seed of [1, 2, 3]) {
      const s = cellar({ seed }), { her, does } = tangled(s), from = s.t;
      s.until(() => s.act === 'throws' && s.mind.moved.since > 0.2, 25, does);
      // It is told as it comes.
      expect(s.mind.warns).not.toBeNull();
      s.until(() => s.blows.some(({ attack }) => attack === 'silk'), 25, does);
      // From a way off: farther than anybody's jaws reach.
      expect(s.gap(her)).toBeGreaterThan(1.5);
      expect(order(s)[0]).toBe('whirls');
      // The silk is seen coming for 0.8 s and more.
      expect(s.blows[0].t - first(s, 'throws')).toBeGreaterThanOrEqual(0.8);
      s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 25, does);
      const bite = s.blows.find(({ attack }) => attack === 'bite')!.t, silk = s.blows.filter(({ attack, t }) => attack === 'silk' && t < bite), sign = Math.max(...s.acts.filter((a) => a.act === 'whirls' && a.t < bite).map((a) => a.t));
      expect(silk).toHaveLength(N.silks);
      // No bite without a sign: she whirls for more than a second right before it, close to her.
      expect(bite - sign).toBeGreaterThanOrEqual(0.8);
      expect(bite - sign).toBeLessThan(2.5);
      expect(order(s).slice(-2)).toEqual(['whirls', 'bites']);
      expect(bite - from).toBeGreaterThan(8);
    }
  });

  it('she isn’t hungry: she winds her up from where she hangs and leaves her there', () => {
    const s = cellar({ hunger: 0.1 }), { does } = tangled(s);
    s.plays(30, does);
    expect(s.blows.every(({ attack }) => attack === 'silk')).toBe(true);
    expect(s.blows.length).toBeGreaterThanOrEqual(N.silks);
    expect(s.snare.of(A)!.wound).toBeGreaterThanOrEqual(N.wraps);
    expect(s.act).toBe('hangs');
  });
});

describe('somebody comes too near', () => {
  /** In the air right before her, touching nothing. */
  const near = (s: WebStage): Puppet => {
    const { at, height, up } = s.mind.moved;
    return s.puts(A, v3(at.wx + up.x * 1.2, height + up.y * 1.2, at.wz + up.z * 1.2), { flies: true, what: 'ant-winged', length: 0.8 }, { pulls: 0.9, weighs: 9, wings: true, round: 0.02 });
  };

  it('she whirls round and round, and as long as she does nobody gets hold of her', () => {
    const s = cellar({ n: 3 });
    near(s);
    s.until(() => s.act === 'whirls', 5);
    s.plays(5);
    expect(s.many('whirls')).toBeGreaterThan(2);
    expect(s.blows).toEqual([]);
    expect(s.mind.breath).toBeLessThan(1);
    const body = (act: Act): One => new One('cellar-spider').play('stands', 1).play(act, 0.6);
    expect([body('whirls').moves.isBlurred, body('hangs').moves.isBlurred, body('throws').moves.isBlurred]).toEqual([true, false, false]);
  });

  it('bitten again she gives it up, keeps still, and goes for nobody', () => {
    const s = cellar({ n: 3 });
    near(s);
    for (let i = 0; i < 4 && s.mind.tells.doing !== 'flees'; i += 1) {
      s.mind.bitten(A, 'back', 0.02);
      s.plays(1.5);
    }
    expect(s.mind.tells.doing).toBe('flees');
    s.takes(A);
    s.plays(6);
    expect(s.blows).toEqual([]);
    s.plays(40);
    expect(s.act).toBe('hangs');
    expect(s.mind.tells.doing).toBe('rests');
  });

  it('killed in her web she falls and dies on the ground', () => {
    const s = cellar();
    s.mind.dies();
    s.until(() => s.act === 'lies', 20);
    expect(s.mind.moved.height - s.low).toBeLessThan(0.6);
  });
});

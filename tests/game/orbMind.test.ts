/** The orb weaver in her wheel (`hunters/mind/WebMind.ts`, her row in `data/hunters.json`): head down at the hub, rocking, running, wrapping first and biting then, what becomes of her catch, and how she gets out of the way. On a real wheel, with the real snare. */
import { describe, expect, it } from 'vitest';
import { ORB } from '../../src/game/hunters/mind/numbers';
import type { Act } from '../../src/game/hunters/contract';
import { v3, type Vec3 } from '../../src/game/vec';
import { sortOf } from '../../src/game/webs/contract';
import { waysOf } from '../../src/game/webs/ways';
import { One } from './huntersRig';
import { WebStage, type Puppet, type WebStageOptions } from './webRig';

const N = ORB.mind, A = 'a1';
const FLYER = { pulls: 0.9, weighs: 9, wings: true, round: 0.45 }, FLY = { pulls: 0.6, weighs: 5, wings: true, round: 0.36 };
const orb = (options: WebStageOptions = {}): WebStage => new WebStage({ species: 'orb-weaver', pattern: 'wheel', hunger: 0.6, light: 1, ...options }).plays(2);
/** On the sticky spiral, so far along it. */
const onSpiral = ({ web }: WebStage, share: number): Vec3 => {
  const all = Array.from({ length: web.from.length }, (_, i) => i).filter((i) => sortOf(web, i) === 'spiral'), p = waysOf(web).at({ thread: all[Math.floor(all.length * share)], t: 0.5 }, v3());
  return v3(web.at.x + p.x, web.at.y + p.y - 0.12, web.at.z + p.z);
};
const winged = (s: WebStage, share = 0.7): Puppet => s.puts(A, onSpiral(s, share), { flies: true, what: 'ant-winged', length: 0.8 }, FLYER);
const fly = (s: WebStage, share = 0.6): Puppet => s.puts(A, onSpiral(s, share), { flies: true, what: 'housefly', length: 0.65, counts: 0 }, FLY);
/** It pulls, but nothing of it tears. */
const thrashes = (s: WebStage, her: Puppet, every = 0.6): (() => void) => {
  let next = 0;
  return () => {
    if (s.t < next || !s.all.includes(her)) return;
    next = s.t + every;
    (s.snare.shakes as unknown[]).push({ web: s.snare.name, at: v3(her.seen.at.wx, her.seen.height, her.seen.at.wz), hard: 0.55, who: A });
  };
};
/** Somebody in the air right before her back, who touches nothing of the web. */
const hovers = (s: WebStage, off = 1.6): Puppet => {
  const { at, height, up } = s.mind.moved;
  return s.puts(A, v3(at.wx + up.x * off, height + up.y * off, at.wz + up.z * off), { flies: true, what: 'ant-winged', length: 0.8 }, { ...FLYER, round: 0.02 });
};
const order = (s: WebStage): Act[] => s.acts.map(({ act }) => act).filter((act, i, all) => act !== all[i - 1] && act !== 'sits');
const fromHub = (s: WebStage): number => { const hub = waysOf(s.web).knot(s.web.heart, v3()), { at, height } = s.mind.moved; return Math.hypot(at.wx - s.web.at.x - hub.x, height - s.web.at.y - hub.y, at.wz - s.web.at.z - hub.z); };

/** Her body, a moment after she was brought in. */
const settled = (): One => new One('orb-weaver').play('stands', 1);

describe('at home', () => {
  it('she sits head down at the hub, by day and by night, and minds nobody who stays out of her web', () => {
    for (const light of [0, 1]) {
      const s = orb({ light, hunger: 1 });
      // Right under the wheel, on the ground.
      s.puts(A, v3(s.web.at.x, s.low, s.web.at.z));
      s.plays(30);
      expect(s.act).toBe('sits');
      expect(s.mind.moved.forward.y).toBeLessThan(-0.9);
      expect(fromHub(s)).toBeLessThan(1.5);
      expect(s.blows).toEqual([]);
      expect(s.acts).toHaveLength(1);
    }
  });
});

describe('something flies into her wheel', () => {
  it('and struggles: she rocks, runs, has it wrapped, and rears up before she bites', () => {
    for (const share of [0.2, 0.7]) {
      const s = orb(), her = winged(s, share), from = s.t;
      s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 30, thrashes(s, her));
      const acts = order(s), first = (act: Act): number => s.acts.find((a) => a.act === act)!.t;
      expect(acts.slice(0, 3)).toEqual(['rocks', 'runs', 'wraps']);
      expect(acts.slice(-2)).toEqual(['rears', 'bites']);
      // Nothing comes without a sign: 0.8 s of rocking before she runs, as long at the silk before it holds, and as long up on her hind legs before her fangs.
      expect(first('runs') - first('rocks')).toBeGreaterThanOrEqual(0.8);
      expect(s.blows[0].attack).toBe('silk');
      expect(s.blows[0].t - first('wraps')).toBeGreaterThanOrEqual(0.8);
      expect(s.blows.find(({ attack }) => attack === 'bite')!.t - first('rears')).toBeGreaterThanOrEqual(0.8);
      expect(s.blows[0].t - from).toBeGreaterThan(2.5);
      expect(s.blows.find(({ attack }) => attack === 'bite')!.t - from).toBeGreaterThan(6);
    }
  });

  it('and she says so from her first rocking on', () => {
    const s = orb(), her = winged(s), does = thrashes(s, her);
    expect(s.mind.warns).toBeNull();
    s.until(() => s.act === 'wraps', 20, does);
    expect(s.mind.warns).not.toBeNull();
  });

  it('a fly for her hunger: wrapped, bitten, fetched to the hub and eaten there', () => {
    const s = orb({ seed: 2, hunger: 0.7 }), her = fly(s), hunger = s.mind.hunger;
    s.until(() => s.mind.tells.doing === 'eats', 60, thrashes(s, her));
    s.plays(3);
    expect(s.taken).toEqual([A]);
    // The bundle is there where she sits, and hers no longer hangs where it was caught.
    const [bundle] = s.snare.held, at = s.snare.placed(A)!, { moved } = s.mind;
    expect(bundle.isStill).toBe(true);
    expect(Math.hypot(at.x - moved.at.wx, at.y - moved.height, at.z - moved.at.wz)).toBeLessThan(2);
    expect(fromHub(s)).toBeLessThan(2.5);
    s.plays(30);
    expect(s.mind.hunger).toBeLessThan(hunger);
  });

  it('a fly when she is full: wound up and left where it hangs, for whoever is quick enough to take it', () => {
    const s = orb({ seed: 2, hunger: 0.05 }), her = fly(s);
    s.plays(40, thrashes(s, her));
    expect(s.taken).toEqual([A]);
    expect(s.snare.held.map(({ who, isStill }) => [who, isStill])).toEqual([[A, true]]);
    expect(s.act).toBe('sits');
    expect(fromHub(s)).toBeLessThan(1.5);
    // Somebody takes it, and she lets it go: nothing pulls at her threads.
    s.snare.frees(A);
    s.plays(5);
    expect(s.snare.held).toEqual([]);
    expect(s.blows.filter(({ attack, t }) => attack === 'bite' && t > 42)).toEqual([]);
  });
});

describe('she is in danger', () => {
  it('somebody big right before her makes her rock the whole wheel, and as long as she blurs nobody gets hold of her', () => {
    const s = orb();
    hovers(s);
    s.until(() => s.act === 'rocks', 5);
    // And that is all: whoever only comes to look is knocked nowhere, however long she stays.
    s.plays(6);
    expect(s.blows).toEqual([]);
    expect(s.many('rocks')).toBeGreaterThan(2);
    expect(settled().play('rocks', 0.6).moves.isBlurred).toBe(true);
    expect(settled().play('sits', 0.6).moves.isBlurred).toBe(false);
    expect(settled().play('runs', 0.6).moves.isBlurred).toBe(false);
  });

  it('bitten again and again she lets herself down on a thread, hangs there like a twig, and climbs back when nobody is about', () => {
    const s = orb({ n: 3 }), high = s.mind.moved.height;
    hovers(s);
    for (let i = 0; i < 6 && s.mind.line === null; i += 1) {
      s.mind.bitten(A, 'back', 0.02);
      s.plays(1);
    }
    expect(s.mind.line).not.toBeNull();
    // Whoever has bitten her from right beside her was knocked away meanwhile.
    expect(s.blows.map(({ attack }) => attack)).toContain('shake');
    s.until(() => s.act === 'hangs', 10);
    const down = high - s.mind.moved.height;
    expect(down).toBeGreaterThan(3);
    // On her thread, over the ground, or with her feet on it.
    expect(s.mind.moved.height).toBeGreaterThan(s.low);
    s.takes(A);
    // Up her own thread, and then she turns round: head down, as she always sits.
    s.until(() => s.act === 'sits' && fromHub(s) < 1.5 && s.mind.moved.forward.y < -0.9, 90);
    s.until(() => s.mind.line === null, 20);
  });

  it('badly hurt she stays out of it', () => {
    const s = orb({ hunger: 1 });
    s.health = N.hurt * 0.8;
    const her = winged(s);
    s.plays(15, thrashes(s, her));
    expect(s.blows).toEqual([]);
  });

  it('killed in her web she falls and dies on the ground', () => {
    const s = orb();
    s.mind.dies();
    s.until(() => s.act === 'lies', 20);
    expect(s.mind.moved.height - s.low).toBeLessThan(0.6);
  });
});

describe('however many frames there are in a second', () => {
  it('she comes as quickly, and never jumps', () => {
    const took = [20, 60].map((fps) => {
      const s = orb({ fps }), her = winged(s), does = thrashes(s, her);
      let was: Vec3 | null = null, most = 0;
      const seconds = s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 30, () => {
        const { at, height } = s.mind.moved, now = v3(at.wx, height, at.wz);
        if (was !== null) most = Math.max(most, Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z) * fps);
        was = now;
        does();
      });
      expect(most).toBeLessThan(N.comes * 1.4);
      return seconds;
    });
    expect(Math.abs(took[0] - took[1])).toBeLessThan(1.5);
  });
});

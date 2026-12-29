/**
 * WHAT `scripts/webs.mjs` SHOWS OF A WEB BY ITSELF. For each pattern there is a place on the real island where one hangs well (`places.ts` says what suits), the hour when the light is right there, and a few cameras. With `--seed` another one
 * is looked for in the same country and shown from the sides from which most of it can be seen and shines.
 *
 * Cameras. Of a wheel: [across, up, before it, and what it looks at: across, up, how wide], cm from the hub, in the web's own plane. Of the others: [back, up, aside, how high it looks, how wide], cm from the middle, `back` toward `from`.
 */
const SHOWN = {
  wheel: {
    near: [2551707, -914492], within: 230, tries: 36, seed: 222, hour: 10.5, side: -1, her: 0.68,
    close: [['close', [3, -7, 7, 0, -6, 50]], ['the-hub', [2, -3, 6, 0.4, 0.2, 54]]],
  },
  tangle: {
    at: [-2173311.743, 1826.077, -426053.741], seed: 2408, hour: 16.6, from: [16.996, -16.997], ant: [5.2, -0.5, 0.25],
    close: [['from-the-ground', [8.5, -5.8, -2.2, -3.8, 60]], ['close', [4.2, 0.4, 1.6, -0.8, 46]], ['the-feet', [6, -5.6, 1.4, -4.6, 52]]],
  },
  loose: {
    at: [-2174615.785, 1680.579, -426082.741], seed: 1314, hour: 16.6, from: [20.194, -8.365], ant: [9.5, -2.6, 0.2],
    close: [['from-the-ground', [14, -6.4, -3, -1, 60]], ['close', [9, -4, -5, 1, 60]]],
  },
  funnel: {
    near: [2550625.47, -914917.97], within: 90, tries: 26, seed: 12, hour: 9, ant: [13, -2.5, 0.3],
    close: [['over-the-sheet', [21, 6, -3, -0.5, 46]], ['from-the-ground', [17, -2, -3, 0, 52]], ['close', [10, 4.5, 3, -0.4, 50]]],
  },
};
const HOURS = [7.6, 8.2, 9, 10.5, 12, 13.5, 15, 16, 16.6];

export default async ({ page, ev, step, shot, what, more, flag }) => {
  const shown = SHOWN[what];
  if (shown === undefined) throw new Error(`No web like that: ${what}. There are ${Object.keys(SHOWN).join(', ')}.`);
  const seed = Number(flag('seed', shown.seed)), known = seed === shown.seed, dew = Number(flag('dew', more.includes('dew') ? 0.7 : 0)), torn = more.includes('torn'), hour = Number(flag('hour', dew > 0 && shown.near !== undefined ? 8.2 : shown.hour)), [x, z] = shown.near ?? [shown.at[0], shown.at[2]], name = (n) => `${what}${dew > 0 ? '-dew' : ''}${torn ? '-torn' : ''}-${n}`;
  // Go there, and wait until the ground of that country has come.
  await ev(([x, z, hour]) => { window.webs.hour(hour); window.webs.put({ x, z }, { x: 0, z: 1 }); }, [x, z, hour]);
  for (let i = 0, was = NaN; i < 40; i += 1) {
    await step(10);
    await page.waitForTimeout(300);
    const high = await ev(([x, z]) => window.webs.groundAt({ x, z }), [x, z]);
    if (i > 5 && Math.abs(high - was) < 1e-6) break;
    was = high;
  }
  const about = await ev(([what, seed, known, dew, shown]) => {
    const { webs } = window, at = shown.at && { x: shown.at[0], y: shown.at[1], z: shown.at[2] }, near = shown.near && { x: shown.near[0], z: shown.near[1] };
    // Another one: stone by stone, or in a wider and wider round.
    const other = () => { for (const p of near ? Array.from({ length: 16 }, (_, i) => ({ x: near.x + 90 * i * Math.cos(i * 2.4), z: near.z + 90 * i * Math.sin(i * 2.4) })) : webs.stones(at, 2500, 25).slice(0, 40)) { const found = webs.find(what, seed, near ? 230 : 0.6 * p.size + 8, near ? 30 : 24, p); if (found) return found; } return null; };
    const place = !known ? other() : at ? webs.try(what, at, seed) : webs.find(what, seed, shown.within, shown.tries, near), web = place && webs.hang(place, seed, dew);
    return web ? { across: web.across, threads: web.from.length, at: web.at } : null;
  }, [what, seed, known, dew, shown]);
  if (about === null) throw new Error('No place for that one here. Try another --seed.');
  console.log(`${what} ${seed}: ${about.across.toFixed(0)} cm across, ${about.threads} threads, at ${about.at.x.toFixed(0)}, ${about.at.z.toFixed(0)}`);
  if (torn) await ev(() => { const { webs, web: { touching, knotAt } } = window, { web, view } = webs.hung[0], k = Math.floor(web.knots.length / 7); for (const { thread } of touching(web, () => false, { at: knotAt(web, k), round: web.across * 0.13 }, [])) if ((thread * 0.618) % 1 < 0.6) view.tear(thread, 0.2 + 0.6 * ((thread * 0.381) % 1)); });
  /** The best side to look at it from, that far off and as high as that over the ground, and at what hour, if it may be another. */
  const side = async (far, high, hours) => {
    const suns = {};
    for (const h of hours) {
      await ev((h) => window.webs.hour(h), h);
      await step(2);
      suns[h] = await ev(() => window.webs.sun);
    }
    return ev(([far, high, suns]) => {
      const { webs } = window, { web } = webs.hung[0], hit = { distance: 0, normal: { x: 0, y: 0, z: 0 }, kind: 'soil' };
      let best = null;
      for (let k = 0; k < 30; k += 1) {
        const a = (k / 30) * 2 * Math.PI, from = { x: web.at.x + Math.cos(a) * far, y: 0, z: web.at.z + Math.sin(a) * far };
        from.y = webs.groundAt(from) + high;
        if (webs.surface.nearest({ wx: from.x, wz: from.z }, from.y, hit).distance < Math.min(1.2, high * 0.6)) continue;
        for (const [hour, sun] of Object.entries(suns)) {
          const { seen, shines } = webs.worth(web, from, sun), worth = seen * (0.02 + shines);
          if (best === null || worth > best.worth) best = { worth, from, hour: Number(hour), seen, shines };
        }
      }
      return best;
    }, [far, high, suns]);
  };

  if (what === 'wheel') {
    await ev(([side, her]) => { const { webs } = window, { web } = webs.hung[0], p = webs.from(web, 0, 0, side * her * web.across), l = Math.hypot(web.at.x - p.x, web.at.z - p.z), f = { x: (web.at.x - p.x) / l, z: (web.at.z - p.z) / l }; webs.put(p, f, 1.2); window.ahead = f; }, [shown.side, shown.her]);
    await step(240);
    await ev((hour) => window.webs.hour(hour), hour);
    await step(6);
    await ev(() => { const { webs, ahead: f } = window, { her } = webs, from = { x: her.x - f.x * 1.9 - f.z * 0.5, y: her.y + 0.3, z: her.z - f.z * 1.9 + f.x * 0.5 }; from.y = Math.max(from.y, webs.groundAt(from) + 0.22); const t = { x: her.x + f.x * 8 - from.x, z: her.z + f.z * 8 - from.z }, l = Math.hypot(t.x, t.z); webs.look(from, { x: from.x + t.x / l, y: from.y + Math.tan((20 * Math.PI) / 180), z: from.z + t.z / l }, 66); });
    await shot(name('1-from-her-height'));
    for (const [i, [called, cam]] of shown.close.entries()) {
      await ev(([[u, v, d, u2, v2, fov], side]) => { const { webs, web: { acrossOf, knotAt } } = window, { web } = webs.hung[0], hub = knotAt(web, web.heart), { u: U, v: V } = acrossOf(web.faces), F = web.faces, at = (a, b, c) => ({ x: hub.x + U.x * a + V.x * b + F.x * c * side, y: hub.y + U.y * a + V.y * b + F.y * c * side, z: hub.z + U.z * a + V.z * b + F.z * c * side }); webs.look(at(u, v, d), at(u2, v2, 0), fov); }, [cam, shown.side]);
      await shot(name(`${i + 2}-${called}`));
    }
  } else {
    const [bx, bz] = known && shown.from ? shown.from : await side(about.across * 1.05, 2.5, [hour]).then((s) => [s.from.x - about.at.x, s.from.z - about.at.z]);
    await ev(([bx, bz, [back, aside, turn]]) => {
      const { webs } = window, { at } = webs.hung[0].web, l = Math.hypot(bx, bz), f = { x: -bx / l, z: -bz / l }, s = { x: -f.z, z: f.x }, c = Math.cos(turn), d = Math.sin(turn);
      window.ahead = { f, s };
      webs.put({ x: at.x - f.x * back + s.x * aside, z: at.z - f.z * back + s.z * aside }, { x: f.x * c + s.x * d, z: f.z * c + s.z * d }, 1.5);
    }, [bx, bz, shown.ant]);
    await step(170);
    await ev((hour) => window.webs.hour(hour), hour);
    await step(6);
    for (const [i, [called, cam]] of shown.close.entries()) {
      await ev(([back, up, aside, lift, fov]) => { const { webs, ahead: { f, s } } = window, { at } = webs.hung[0].web, from = { x: at.x - f.x * back + s.x * aside, y: at.y + up, z: at.z - f.z * back + s.z * aside }; from.y = Math.max(from.y, webs.groundAt(from) + 0.5); webs.look(from, { x: at.x, y: at.y + lift, z: at.z }, fov); }, cam);
      await shot(name(`${i + 1}-${called}`));
    }
  }

  // And from three metres off, where hardly anybody sees it.
  const far = await side(300, 9, flag('hour') === undefined ? HOURS : [hour]);
  if (far === null) return;
  await ev((far) => { const { webs } = window, { at } = webs.hung[0].web, l = Math.hypot(at.x - far.from.x, at.z - far.from.z), f = { x: (at.x - far.from.x) / l, z: (at.z - far.from.z) / l }; webs.hour(far.hour); webs.put({ x: far.from.x + f.x * 14, z: far.from.z + f.z * 14 }, f, 1.2); }, far);
  await step(150);
  await ev((far) => { const { webs } = window; webs.look(far.from, webs.hung[0].web.at, 36); }, far);
  await shot(name('9-from-three-metres'));
  console.log('drawn from there', await ev(() => window.webs.hung[0].view.triangles), 'triangles');
};

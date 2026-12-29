/**
 * A PLAYER WHO KNOWS THE WAY OUT OF THE NEST, for the scripts that play the game:
 * runs in the page, holds the stick and turns the view as thumbs would, from
 * wherever she is in the home nest out through the first mouth.
 *
 *   await page.evaluate(crawlOut, { aside: 0 });
 *   …step the game until `window.crawler.over`
 *
 * `aside`: cm to the side of where the way ends, for a second player.
 */
export const crawlOut = ({ aside = 0 } = {}) => {
  const world = window.dominion.inside, { nest } = world.home, { plan } = nest, { body, controls } = world, spots = [], links = [];
  const here = () => ({ x: body.at.wx - nest.at.wx, y: body.height - nest.base, z: body.at.wz - nest.at.wz });
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const put = (p) => links.push([]) && spots.push(p) - 1;
  const join = (a, b) => { links[a].push(b); links[b].push(a); };
  const mouth = plan.mouths[0], from = here();
  put({ ...from, y: from.y + 1.5 });
  put(mouth.at);
  for (const { points } of plan.tunnels) points.map(put).forEach((i, k, all) => { if (k > 0) join(all[k - 1], i); });
  for (const r of plan.rooms) {
    const inside = spots.map((_, i) => i).filter((i) => Math.hypot(spots[i].x - r.at.x, spots[i].z - r.at.z) < r.wide * 0.85 && Math.abs(spots[i].y - r.at.y) < r.high);
    for (const a of inside) for (const b of inside) if (a < b) join(a, b);
  }
  for (let a = 0; a < spots.length; a += 1) for (let b = a + 1; b < spots.length; b += 1) if (far(spots[a], spots[b]) < 2.6) join(a, b);
  const cost = spots.map(() => Infinity), before = spots.map(() => -1), done = new Set();
  cost[0] = 0;
  for (;;) {
    let next = -1;
    cost.forEach((c, i) => { if (!done.has(i) && c < Infinity && (next < 0 || c < cost[next])) next = i; });
    if (next < 0 || next === 1) break;
    done.add(next);
    for (const l of links[next]) {
      const c = cost[next] + far(spots[next], spots[l]);
      if (c < cost[l]) [cost[l], before[l]] = [c, next];
    }
  }
  const way = [], { x, z } = mouth.out, flat = Math.hypot(x, z);
  for (let i = 1; i >= 0; i = before[i]) way.unshift(spots[i]);
  way.push({ x: mouth.at.x + x * 16 - (z / flat) * aside, z: mouth.at.z + z * 16 + (x / flat) * aside, last: true });
  const crawler = window.crawler = { way, next: 1, over: false }, read = controls.read.bind(controls);
  controls.read = () => {
    const frame = read(), at = here(), { up } = body;
    if (crawler.over) return frame;
    // The points of a way lie in the middle of the tunnel, over her head: only what lies along her own floor counts.
    const to = (p) => {
      const d = [p.x - at.x, p.last ? 0 : p.y - at.y, p.z - at.z], over = d[0] * up.x + d[1] * up.y + d[2] * up.z;
      return { flat: [d[0] - up.x * over, d[1] - up.y * over, d[2] - up.z * over], all: Math.hypot(...d) };
    };
    const off = (p) => { const t = to(p); return Math.max(Math.hypot(...t.flat), t.all - 3); };
    while (crawler.next < way.length && off(way[crawler.next]) < 1.5) crawler.next += 1;
    if (crawler.next >= way.length) {
      crawler.over = true;
      controls.read = read;
      return frame;
    }
    const [tx, ty, tz] = to(way[crawler.next]).flat, { ahead: a, up: u } = world.camera.view;
    const left = (a.y * tz - a.z * ty) * u.x + (a.z * tx - a.x * tz) * u.y + (a.x * ty - a.y * tx) * u.z, angle = Math.atan2(left, tx * a.x + ty * a.y + tz * a.z);
    return { ...frame, moveX: -Math.sin(angle), moveY: Math.cos(angle), turn: -Math.max(-0.06, Math.min(0.06, angle * 0.12)) };
  };
};

/**
 * AND ONE WHO GOES UP TO WHAT LIES THERE: to the nearest thing that isn't too heavy for her, or straight on where there is none, until she could take it. Or (`name`) to what somebody carries, until she could help with it.
 *
 *   await page.evaluate(reachOut, {});
 *   …step the game until `window.reacher.over`
 */
export const reachOut = ({ name = null } = {}) => {
  const world = window.dominion.inside, { body, controls } = world, reacher = window.reacher = { over: false, to: null }, read = controls.read.bind(controls);
  const farOf = ({ x, y, z }) => Math.hypot(x - body.at.wx, y - body.height, z - body.at.wz);
  const isThere = () => (name === null ? world.loads.state === 'ready' : world.loads.found?.load.name === name);
  const find = () => {
    if (name === null) return world.pointer.closeBy({ far: 8 }).filter((c) => c.make()?.thing !== undefined).sort((a, b) => farOf(a.at) - farOf(b.at))[0]?.at ?? null;
    const place = world.loads.carried.get(name)?.place;
    return place === undefined ? null : { x: place.wx, y: place.height, z: place.wz };
  };
  let looked = 0;
  controls.read = (dt) => {
    const frame = read(dt);
    if (reacher.over || isThere()) {
      reacher.over = true;
      controls.read = read;
      return frame;
    }
    if (looked++ % 20 === 0) reacher.to = find();
    // Slowly, or she would run past it.
    if (reacher.to === null) return { ...frame, moveX: 0, moveY: 0.35 };
    const { up } = body, { x, y, z } = reacher.to, d = [x - body.at.wx, y - body.height, z - body.at.wz], over = d[0] * up.x + d[1] * up.y + d[2] * up.z;
    const [tx, ty, tz] = [d[0] - up.x * over, d[1] - up.y * over, d[2] - up.z * over], { ahead: a, up: u } = world.camera.view;
    const left = (a.y * tz - a.z * ty) * u.x + (a.z * tx - a.x * tz) * u.y + (a.x * ty - a.y * tx) * u.z, angle = Math.atan2(left, tx * a.x + ty * a.y + tz * a.z);
    return { ...frame, moveX: -Math.sin(angle) * 0.35, moveY: Math.cos(angle) * 0.35 };
  };
};

/**
 * AND ONE WHO WALKS ABOUT before the nest, from one place to the next at one pace or another, with a rest now and then: somebody for the others in a room to look at. It takes over where `crawlOut` ends, and has to be told before it.
 *
 *   await page.evaluate(strollAbout, { seed: 1 });
 *   await page.evaluate(crawlOut, { aside: 0 });
 *
 * `within`: how far from where she came out she goes, cm.
 */
export const strollAbout = ({ seed = 1, within = 110 } = {}) => {
  const world = window.dominion.inside, { body, controls } = world, read = controls.read.bind(controls), stroll = window.stroll = { from: null, to: null, rest: 0, going: 0, pace: 0.6, places: 0, gaveUp: 0 };
  let s = Math.imul(seed, 2654435761) >>> 0;
  const random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  controls.read = (dt = 1 / 60) => {
    const frame = read(dt);
    if (window.crawler?.over !== true) return frame;
    stroll.from ??= { x: body.at.wx, z: body.at.wz };
    if ((stroll.rest -= dt) > 0) return frame;
    if (stroll.to === null) {
      const way = random() * Math.PI * 2, far = 25 + random() * (within - 25);
      Object.assign(stroll, { to: { x: stroll.from.x + Math.sin(way) * far, z: stroll.from.z + Math.cos(way) * far }, going: 0, pace: [0.35, 0.6, 1][Math.floor(random() * 3)] });
    }
    const d = [stroll.to.x - body.at.wx, 0, stroll.to.z - body.at.wz], { up } = body, there = Math.hypot(d[0], d[2]) < 4;
    // Something may stand in her way: another place will do as well.
    if (there || (stroll.going += dt) > 25) {
      Object.assign(stroll, { to: null, rest: random() < 0.4 ? 1 + random() * 3 : 0 });
      stroll[there ? 'places' : 'gaveUp'] += 1;
      return frame;
    }
    const over = d[0] * up.x + d[2] * up.z, [tx, ty, tz] = [d[0] - up.x * over, -up.y * over, d[2] - up.z * over], { ahead: a, up: u } = world.camera.view;
    const left = (a.y * tz - a.z * ty) * u.x + (a.z * tx - a.x * tz) * u.y + (a.x * ty - a.y * tx) * u.z, angle = Math.atan2(left, tx * a.x + ty * a.y + tz * a.z);
    return { ...frame, moveX: -Math.sin(angle) * stroll.pace, moveY: Math.cos(angle) * stroll.pace, turn: -Math.max(-0.04, Math.min(0.04, angle * 0.05)) };
  };
};

/**
 * TWO PLAYERS AND ONE ANIMAL BETWEEN THEM, the part of `two-hunters.mjs` for `--share`: everything is tapped as a thumb would, on a screen of 932 x 430, and every new page is a picture.
 */

/** Her tap in the middle of that. False: there is nothing of the kind to be seen. `words`: only the one that says so. */
const taps = async ({ page }, what, words) => {
  const box = await page.evaluate(({ css, says }) => {
    const e = [...document.querySelectorAll(css)].find((o) => o.getClientRects().length > 0 && (says === undefined || o.textContent.trim() === says));
    if (e === undefined) return null;
    e.scrollIntoView({ block: 'nearest' });
    const { x, y, width, height } = e.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2, width, height, free: e.contains(document.elementFromPoint(x + width / 2, y + height / 2)) };
  }, { css: what, says: words });
  if (box === null || !box.free) return false;
  await page.touchscreen.tap(box.x, box.y);
  return true;
};
/** What can be read there, or ''. */
const reads = ({ page }, what) => page.evaluate((css) => [...document.querySelectorAll(css)].filter((e) => e.getClientRects().length > 0).map((e) => e.innerText.replace(/\s+/g, ' ').trim()).join(' | '), what);
/** Whatever goes out of the screen or is cut off, and every button smaller than a thumb. */
const tight = ({ page }, what) => page.evaluate((css) => [...document.querySelectorAll(`${css}, ${css} *`)].filter((e) => e.getClientRects().length > 0).flatMap((e) => {
  const { left, top, right, bottom, height } = e.getBoundingClientRect(), named = `${e.tagName.toLowerCase()}.${e.className} “${e.textContent.trim().slice(0, 24)}”`;
  return [...(e.tagName === 'BUTTON' && height < 36 ? [`${named} is ${height.toFixed(0)} high`] : []), ...(e.tagName === 'BUTTON' && (left < 0 || right > innerWidth || (e.closest('.bag-side') === null && (top < 0 || bottom > innerHeight))) ? [`${named} goes out of the screen`] : []), ...((e.dataset.button ?? '').startsWith('look-do-') && (right > e.closest('.creature').getBoundingClientRect().right || right > innerWidth || bottom > innerHeight) ? [`${named} sticks out of its card`] : []), ...(e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1 ? [`${named} is cut off`] : [])];
}), what);

const CARD = '[data-button="look-card"]', act = (id) => `[data-button="look-do-${id}"]`, bag = (id) => `[data-bag="${id}"]`;

/** While it sleeps: it is nobody's, and everybody beside it reads who will be asked first. */
export async function together({ hers, other, both, shot, check, name }) {
  const inWay = [];
  for (const who of [hers, other]) await who.page.evaluate((n) => { window.goes = n; }, name);
  await both(2500);
  for (const who of [hers, other]) await who.page.evaluate(() => { window.goes = ''; });
  await both(600);
  console.log('hers ', await reads(hers, CARD));
  console.log('other', await reads(other, CARD));
  for (const who of [hers, other]) check(/Whoever feeds it first can claim it first/.test(await reads(who, CARD)), `the card of ${who.name} says who can claim it first`);
  await shot(hers, 'claim-0-asleep', name);
  for (const who of [hers, other]) inWay.push(...await tight(who, CARD));
  check(inWay.length === 0, `nothing on the card is too small or cut off ${inWay.join('; ')}`);
}

/** It is tamed, and she who fed it first is asked. `asksAround`: she passes, so does the other one, and then both want it all the same. False: the other one has it. */
export async function claiming({ hers, other, both, shot, seen, check, name, asksAround }) {
  const claimed = async () => (await seen(hers, name)).own.length > 0, has = async (who) => (await seen(who, name)).claim, QUESTION = '.hud-claim', inWay = [];
  await both(400);
  console.log('asked', await reads(hers, QUESTION));
  check(/Tamed · Unclaimed.*Claim it/.test(await reads(hers, QUESTION)), 'a card asks her whether she claims it');
  check(await reads(other, QUESTION) === '', 'and nobody else');
  if (!asksAround) {
    check(await taps(hers, `${QUESTION} button`, 'Claim it'), 'she claims it');
    await both(1500);
    return true;
  }
  console.log('other', await reads(other, CARD));
  check(/Tamed · Unclaimed/.test(await reads(other, CARD)) && new RegExp(`${hers.name} can claim it first`).test(await reads(other, CARD)), 'the other one reads who is asked, and for how long');
  inWay.push(...await tight(hers, QUESTION), ...await tight(other, CARD));
  // No picture until then: a page that is being photographed says nothing for seconds, and whoever is silent for so long is asked no more.
  check(await taps(hers, `${QUESTION} button`, 'Pass'), 'she lets it pass');
  await both(900);
  check(/Claim it/.test(await reads(other, QUESTION)), 'and the other one is asked');
  await shot(other, 'claim-1-asked', name);
  await taps(other, `${QUESTION} button`, 'Pass');
  await both(900);
  check((await has(hers))?.till === undefined && !await claimed(), 'now it is for whoever is near');
  await both(600);
  console.log('for all', await reads(hers, CARD));
  await shot(hers, 'claim-2-for-all', name);
  inWay.push(...await tight(hers, CARD));
  check((await seen(hers, name)).act === 'stands' && (await seen(other, name)).act === 'stands', 'it stands there awake, for both');
  // Whoever goes for it does it nothing.
  const left = (await seen(hers, name)).left;
  await hers.page.keyboard.down('KeyB');
  await both(1500);
  await hers.page.keyboard.up('KeyB');
  check((await seen(hers, name)).left >= left, 'nobody can hurt it');
  // Both tap in the same moment.
  await Promise.all([taps(hers, act('claim')), taps(other, act('claim'))]);
  await both(1500);
  const [a, b] = [(await seen(hers, name)).own.length, (await seen(other, name)).own.length];
  check(a + b === 1, `both tap Claim it at once, and one of them has it: ${a} and ${b}`);
  check(inWay.length === 0, `nothing on the cards is too small or cut off ${inWay.join('; ')}`);
  await shot(a === 1 ? hers : other, 'claim-3-won');
  return a === 1;
}

/** With an animal of hers: she shares it, the other one asks for it, has it along, and gives it back. */
export async function lends({ hers, other, both, shot, seen, check, name, goesFor }) {
  const lentTo = ({ page }) => page.evaluate(() => ({ lent: window.dominion.link.hers.lent.map(({ it, leads, may }) => [it.id, leads, may.join()]), walks: (window.dominion.link.hers.walks ?? []).map(({ id }) => id), refused: window.dominion.link.status.refused }));
  const gap = async () => { const [a, b] = [await seen(hers, name), await seen(other, name)]; return a.at === null || b.at === null ? Infinity : Math.hypot(...a.at.map((v, i) => v - b.at[i])); };
  /** The card of it, by the key, once the crosshair is on it. */
  const looksAt = async (who) => {
    // It may be higher or lower in the picture than the crosshair: she looks up a little more each time, and then down.
    // And a piece of meat may lie before it: then she goes a little to the side and tries again.
    const tries = [0, 35, 35, 35, -140, -35, -35, -35];
    for (const by of [...tries, 'aside', 105, 35, 35, -140, -35, -35]) {
      if (by === 'aside') {
        await who.page.keyboard.down('KeyD');
        await both(700);
        await who.page.keyboard.up('KeyD');
      } else if (by !== 0) {
        await who.page.mouse.move(610, 262);
        await who.page.mouse.down();
        await who.page.mouse.move(610, 262 + by / 2);
        await who.page.mouse.move(610, 262 + by);
        await who.page.mouse.up();
      }
      await shot(who, 'last', name);
      await who.page.keyboard.press('KeyI');
      await both(500);
      if ((await reads(who, CARD)).includes('Level')) break;
    }
    return reads(who, CARD);
  };
  // They come together first.
  for (const who of [hers, other]) await who.page.evaluate(() => { window.goes = ''; });
  const { page } = other, inWay = [];
  /** Up to it, until she is right beside it. */
  const walksTo = async (who, near = 2.5) => {
    await who.page.evaluate(goesFor, { name });
    for (let i = 0; i < 60 && !((await seen(who, name)).far < near); i++) await both(400);
    await who.page.evaluate(() => { window.goes = ''; });
    await both(500);
  };
  const orders = ({ page: p }, order) => p.evaluate(({ n, o }) => window.dominion.link.order({ who: 'one', one: n, order: o, far: 'close' }), { n: name, o: order });
  // The card of a new one of hers is before everything else.
  await taps(hers, '.hud-won button', 'Keep');
  await walksTo(other);
  let words = await looksAt(other);
  console.log('card', words);
  check(new RegExp(`${hers.name}’s`).test(words), 'its card tells the other one whose it is');
  await shot(other, 'share-5-theirs', name);
  inWay.push(...await tight(other, CARD));
  check(await taps(other, act('ask')), 'who taps the button to ask for it');
  await both(900);
  words = await reads(hers, '.hud-asked');
  console.log('question', words);
  check(/wants to borrow/.test(words), 'she is asked');
  await shot(hers, 'share-6-question');
  inWay.push(...await tight(hers, '.hud-asked'));
  check(await taps(hers, '.hud-asked button', 'Yes'), 'and says yes');
  await both(300);
  await shot(hers, 'share-6-what-and-how-long');
  inWay.push(...await tight(hers, '.hud-asked'));
  check(await taps(hers, '.hud-asked button', 'Take out'), 'but nobody takes anything out of it');
  await both(200);
  check(await taps(hers, '.hud-asked button', '10 min'), 'and for 10 minutes');
  await both(900);
  check((await reads(hers, '.hud-asked')) === '', 'the question is gone');
  const mayDo = await lentTo(other);
  console.log('lent', JSON.stringify(mayDo));
  check(mayDo.lent[0]?.[0] === name && mayDo.lent[0][2] === 'command,feed,deposit,steer', 'and the other one may command, feed and control it, and put something in');

  // It goes with whoever calls it.
  await orders(other, 'follow');
  await both(1500);
  check((await lentTo(other)).walks.join() === name && (await lentTo(hers)).walks.length === 0, `the phone of ${other.name} walks it now, and ${hers.name}’s doesn’t`);
  // Her own card of it, and the page, while it is still beside her. The page stays open.
  words = await looksAt(hers);
  console.log('own card', words);
  check(words.includes(`Goes along with ${other.name}`), 'her card says with whom it goes');
  await shot(hers, 'share-8-own-card', name);
  inWay.push(...await tight(hers, CARD));
  check(await taps(hers, act('share')), 'she opens the page to share it from its card');
  await both(500);
  await shot(hers, 'share-9-page');
  console.log('page', await reads(hers, '.bag-side'));
  inWay.push(...await tight(hers, '.bag-side'));
  check(/Private/.test(await reads(hers, '.bag-side')), 'it is private');
  await taps(hers, '.bag-tabs.is-whom button', other.name);
  check(await taps(hers, bag('turn command')), 'one more tap, and the other one may command it for good');
  await both(700);
  await shot(hers, 'share-10-page-on');
  check(await hers.page.evaluate(() => (window.dominion.link.hers.now[0].shares?.may.command ?? []).length === 1), 'and that is so');
  let most = 0;
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 12; i++) { await both(500); most = Math.max(most, await gap()); }
  await page.keyboard.up('KeyW');
  await both(3000);
  const far = await Promise.all([seen(other, name), seen(hers, name)]);
  check(far[0].far < 25 && far[1].far > far[0].far, `it has gone along: ${far[0].far?.toFixed(0)} cm from ${other.name}, ${far[1].far?.toFixed(0)} cm from ${hers.name}`);
  check(await gap() < 1.5, `and is in the same place for both, to ${(await gap()).toFixed(2)} cm, on the way never more than ${most.toFixed(1)}`);
  words = await looksAt(other);
  console.log('lent card', words);
  await shot(other, 'share-7-lent', name);
  inWay.push(...await tight(other, CARD));

  // Taken back on the way.
  await hers.page.evaluate((id) => document.querySelector(`[data-bag^="recalls"]`)?.scrollIntoView({ block: 'nearest' }), name);
  await shot(hers, 'share-12-page-loan');
  check(await taps(hers, '[data-bag^="recalls"]'), 'she takes it back');
  await both(900);
  console.log('after', JSON.stringify(await lentTo(other)), JSON.stringify(await lentTo(hers)));
  const left = (await lentTo(other)).lent[0]?.[2] ?? '';
  check(left === 'command', `what was lent is over, and what is shared for good is not: ${left}`);
  // It is on its way back, and what is drawn of it is a moment late.
  check(await gap() < 3, `without a jump: ${(await gap()).toFixed(2)} cm apart`);
  check(inWay.length === 0, `nothing on them is too small or cut off: ${inWay.join('; ')}`);
}

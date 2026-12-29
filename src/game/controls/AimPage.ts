/**
 * HOW THE CROSSHAIR LOOKS, AND WHAT IS LIT NEAR HER, for the player to say (Joshua, 2026-12-28): a second page of Settings → Controls. At the top, and there as long as she scrolls through the rest, is what it comes to:
 * on sand and on dark leaves, on nothing and on a friend, and the light round a seed.
 */
import { clearness, COLORS, crossSvg, CROSS_STYLES, PALE_GOLD, SQUARE, TONES, toneOf, type CrossStyle } from '../aim/style';
import { tagWords } from '../aim/words';
import type { Stance } from '../aim/contract';
import { CROSSHAIRS, type CrosshairShown, GLOWS, type GlowShown, MY_DEFAULTS, MY_DIALS, type DialId, type MineBox, type MyDial, type MySettings } from '../mine';
import { Choices, heading, Press, Slider, Swatches, Switch } from './widgets';

/** What Reset to Default puts back, of the one and of the other. */
export const CROSS_IDS = ['crosshair', 'crossStyle', 'crossColor', 'crossSize', 'crossOpacity', 'crossLine', 'crossEdge', 'crossTones', 'carryLimit', 'playerNames'] as const satisfies readonly (keyof MySettings)[];
export const GLOW_IDS = ['glow', 'glowColor', 'glowStrength', 'glowFar', 'tagName', 'tagWeight', 'tagFar'] as const satisfies readonly (keyof MySettings)[];

const defaults = (ids: readonly (keyof MySettings)[]): Partial<MySettings> => Object.fromEntries(ids.map((id) => [id, MY_DEFAULTS[id]]));
/** What each colour stands for. For one that is knocked out there is one as well, once anything is. */
const LEGEND: readonly (readonly [Stance, string])[] = [['friend', 'Friendly'], ['neutral', 'Neutral'], ['foe', 'Hostile'], ['use', 'Usable'], ['water', 'Water']];
/** The seed in the preview: what it weighs, mg, and how far off it is, cm. */
const SEED = { title: 'Seed', mg: 8.4 }, FAR = 3;

/** Returns what brings the page up to date. */
export function buildAimPage(into: HTMLElement, mine: MineBox): (s: MySettings) => void {
  const shows: ((s: MySettings) => void)[] = [];
  const add = <L extends { readonly element: HTMLElement }>(line: L, show?: (line: L, s: MySettings) => void): L => {
    into.append(line.element);
    if (show !== undefined) shows.push((s) => show(line, s));
    return line;
  };
  const dial = (id: DialId, words = ''): Slider<MyDial> => add(new Slider(MY_DIALS.find((d) => d.id === id) as MyDial, (value) => mine.change({ [id]: value }), words), (row, s) => row.show(s[id]));

  const look = document.createElement('div');
  look.className = 'aim-look';
  look.setAttribute('role', 'img');
  look.setAttribute('aria-label', 'Preview');
  look.innerHTML = '<div class="is-sand"><b class="cross-strokes"></b><small>On nothing</small></div><div class="is-leaves"><b class="cross-strokes"></b><small>On a friend</small></div><div class="is-lit"><i></i><span class="aim-tag"></span><small>Highlight</small></div>';
  into.append(look);
  const [bare, friend] = look.querySelectorAll<HTMLElement>('b'), seed = look.querySelector('i') as HTMLElement, tag = look.querySelector('.aim-tag') as HTMLElement;
  const paint = (at: HTMLElement, s: MySettings, stance: Stance | undefined, isOn: boolean): void => {
    at.innerHTML = crossSvg(s);
    at.style.width = at.style.height = `${(SQUARE * s.crossSize) / 100}px`;
    at.style.color = toneOf(s, stance);
    at.style.opacity = clearness(s.crossOpacity, isOn).toFixed(2);
    at.hidden = s.crosshair === 'off' || (s.crosshair === 'target' && !isOn);
  };
  shows.push((s) => {
    paint(bare, s, undefined, false);
    paint(friend, s, 'friend', true);
    const words = tagWords(SEED, FAR, s), lit = s.glow !== 'off';
    seed.style.setProperty('--glow', s.glowColor);
    seed.style.setProperty('--much', (lit ? s.glowStrength / 100 : 0).toFixed(2));
    if (tag.textContent !== words) tag.textContent = words;
    tag.hidden = !lit || words === '';
  });

  add(new Choices<CrosshairShown>('Show', CROSSHAIRS, (id) => mine.change({ crosshair: id }), 'In first and third person. What it’s on is what you bite and grab first, and what the signal wheel is about. That works without seeing it too.'), (row, s) => row.show(s.crosshair));
  add(new Choices<CrossStyle>('Style', CROSS_STYLES, (id) => mine.change({ crossStyle: id })), (row, s) => row.show(s.crossStyle)).element.classList.add('set-five');
  add(new Swatches('Color', COLORS, (id) => mine.change({ crossColor: id })), (row, s) => row.show(s.crossColor));
  for (const id of ['crossSize', 'crossOpacity', 'crossLine', 'crossEdge'] as const) dial(id);
  add(new Switch('Colors by target', (on) => mine.change({ crossTones: on }), 'It takes a color from what it’s on. On nothing it keeps its own.'), (row, s) => row.show(s.crossTones));
  const legend = document.createElement('div');
  legend.className = 'aim-tones';
  for (const [, words] of LEGEND) {
    const one = document.createElement('span');
    one.innerHTML = '<b class="cross-strokes"></b>';
    one.append(words);
    legend.append(one);
  }
  into.append(legend);
  shows.push((s) => {
    legend.hidden = !s.crossTones;
    legend.querySelectorAll<HTMLElement>('b').forEach((b, i) => {
      b.innerHTML = crossSvg({ ...s, crossSize: 100 });
      b.style.color = TONES[LEGEND[i][0]];
    });
  });
  add(new Switch('Carry limit', (on) => mine.change({ carryLimit: on }), 'How much you can lift alone, by your portrait. And under the crosshair, how many ants something heavier takes.'), (row, s) => row.show(s.carryLimit));
  add(new Switch('Names of players', (on) => mine.change({ playerNames: on }), 'Over the other players in a room, as long as you can see them.'), (row, s) => row.show(s.playerNames));
  add(new Press('set-cross-reset', 'Crosshair', 'Reset to Default', () => mine.change(defaults(CROSS_IDS))));

  into.append(heading('Highlights'));
  add(new Choices<GlowShown>('Highlight objects', GLOWS, (id) => mine.change({ glow: id }), 'Nearby: the one thing close to you that you could use, nearest to the crosshair. It gets brighter when you can reach it. In reach only: what your buttons would take now.'), (row, s) => row.show(s.glow));
  const rest = [
    add(new Swatches('Color', [{ id: PALE_GOLD, label: 'Pale gold' }, ...COLORS.slice(1)], (id) => mine.change({ glowColor: id }), 'What a quest asks for always shines gold.'), (row, s) => row.show(s.glowColor)).element, dial('glowStrength').element,
    add(new Switch('Name', (on) => mine.change({ tagName: on })), (row, s) => row.show(s.tagName)).element,
    add(new Switch('Weight', (on) => mine.change({ tagWeight: on })), (row, s) => row.show(s.tagWeight)).element,
    add(new Switch('Distance', (on) => mine.change({ tagFar: on })), (row, s) => row.show(s.tagFar)).element,
  ], near = dial('glowFar', 'How close to you something has to be to be highlighted.').element;
  // Under what it belongs to.
  rest[1].after(near);
  shows.push((s) => {
    for (const row of rest) row.hidden = s.glow === 'off';
    near.hidden = s.glow !== 'near';
  });
  add(new Press('set-glow-reset', 'Highlights', 'Reset to Default', () => mine.change(defaults(GLOW_IDS))));

  return (s) => {
    for (const show of shows) show(s);
  };
}

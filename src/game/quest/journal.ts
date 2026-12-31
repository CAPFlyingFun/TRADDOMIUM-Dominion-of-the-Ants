/**
 * THE JOURNAL: a profile put into words for the screen. The host's own words for it are in `profile.ts`, and what is
 * drawn of this in `controls/`.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { nestsIn, type NestSite } from '../nest/catalog';
import type { RoomName } from '../nest/plan';
import { homeOf } from '../nest/site';
import { isIn, isVisiting, SCHOOL } from '../school/contract';
import { huskSpot, roomIn, rootFoot, soilTop } from '../school/place';
import { beaconName } from '../life/names';
import { beaconOf } from '../travel/beacons';
import { homeWords } from '../ui/placeNames';
import { regionAt, regionOf } from '../world/regions';
import { milestonesOf } from './milestones';
import type { Profile, QuestState } from './profile';
import { isHere, landmarkOf, lessonNow, QUESTS, questsOf, type Quest } from './quests';
import { BOARDS, goingOf, hasBoards, isFull, payOf, placesIn, ROUND_KINDS, ROUND_LAYERS, roundAt, turnsAt, type Going, type RoundQuest, type Where, type Whereabouts } from './rounds';
import type { BoardRow, Journal, Only, QuestRow, Seeks } from './view';

const ROOMS: Readonly<Partial<Record<RoomName, string>>> = { food: 'Food store', nursery: 'Nursery' };
const roomOf = (name: RoomName): Seeks => {
  const { at, height, wide } = roomIn(name);
  return { sort: 'place', nest: SCHOOL, what: ROOMS[name] ?? 'Here', at, height, round: wide * 0.4 };
};
const soil = (): Seeks => {
  const { at, height, wide } = soilTop();
  return { sort: 'place', nest: SCHOOL, what: 'Raised soil', at, height, round: wide * 0.6, take: true };
};

/** What to look for, or null: she is through with it. What she carries in her crop she needn't be shown. */
function seeksOf({ goal, place }: Quest, { nest, status }: QuestState): Seeks | null {
  if (status === 'done') return null;
  if (goal.do === 'deliver' || goal.do === 'collect') return { sort: 'seed', nest };
  // Out of her inventory this time.
  if (goal.do === 'stow') return { sort: 'seed', nest, bagged: true };
  if (goal.do === 'eat' || goal.do === 'drink') return { sort: goal.do === 'eat' ? 'food' : 'water', of: goal.of.filter((what) => what !== 'crop'), ...(place === 'home' ? { nest } : {}) };
  switch (goal.do) {
    case 'explore':
      return { sort: 'explore' };
    case 'sleep':
      return { sort: 'home', nest };
    case 'go':
      // Out in the world it is her own nest she is led to.
      return nest === SCHOOL ? roomOf(goal.to) : { sort: 'home', nest };
    case 'save':
      return { sort: 'food', of: ['store'] };
    case 'use':
      return { sort: 'food', of: ['store'], unlessSaved: true };
    case 'hop':
      return soil();
    case 'bite':
    case 'call':
      return { sort: 'place', nest, what: 'Old husk', ...huskSpot(), round: 0.4, take: true };
    case 'climb':
      return topOf(nest);
    case 'learn':
      return goal.of.includes('knocked') ? { sort: 'prey', tame: true } : null;
    default:
      return null;
  }
}

function topOf(nest: string): Seeks | null {
  const top = landmarkOf(nest);
  return top === null ? null : { sort: 'climb', name: top.name, at: top.at, height: top.height, what: top.what, ...(nest === SCHOOL ? { nest, foot: rootFoot() } : {}) };
}

/** What counts is measured from where she stands, and what she is shown from where that is, cm: it lies a little farther in. */
const SURE = 5;

const withWhat = (task: string, nest: string): string => task.replace('{what}', landmarkOf(nest)?.what ?? 'plant');

function rowOf(quest: Quest, state: QuestState, profile: Profile): QuestRow {
  const { id, title, why, layer, goal } = quest, finished = state.status === 'done', xp = isVisiting(profile) ? 0 : quest.xp;
  const steps = Object.entries(quest.steps ?? {}).map(([what, words]) => ({ words, done: finished || state.counted.includes(what) })), task = finished ? quest.task : steps.find((s) => !s.done)?.words ?? quest.task;
  return {
    id, title, why, task: withWhat(task, state.nest), layer, done: finished ? goal.count : Math.min(state.done, goal.count), of: goal.count, finished, intro: isIn(profile), xp, ...(isIn(profile) ? lessonNow(profile)?.id === id ? { now: true as const } : {} : finished ? {} : { early: true as const }),
    // With nothing but the open air to meet it is a quest of the world like any other, and has its turn among them.
    ...(quest.meets !== undefined && quest.meets !== 'out' && !isIn(profile) && !finished ? { first: quest.meets } : {}), ...(goal.do === 'learn' ? { had: state.counted } : {}), ...(steps.length > 0 ? { steps } : {}),
    seeks: seeksOf(quest, state),
  };
}

// ---- Those that come again ----------------------------------------------------------

/** Where she is and how things stand, as far as it matters to what she is asked. */
export interface Here extends Pick<Whereabouts, 'round' | 'region' | 'wild'> {
  readonly level: number;
}

/** The same one as before as long as nothing in it has changed. Once a frame. `wild`: there is something to hunt in this world. */
export function hereNow(was: Here | null, at: WorldPoint, worldMs: number, level: number, wild: boolean): Here {
  const round = roundAt(worldMs), region = regionAt(at).id;
  return was !== null && was.round === round && was.region === region && was.level === level && was.wild === wild ? was : { round, region, level, wild };
}

/** The other nest of a region that is nearest to hers, or to the beacon there if hers is in another. `but`: none of these, by name. */
function nextNest(region: string, home: NestSite, but: readonly string[] = []): NestSite | null {
  const from = home.region === region ? home.at : beaconOf(beaconName(region, 0))?.at ?? home.at;
  let best: NestSite | null = null, least = Infinity;
  for (const site of nestsIn(region)) {
    const far = Math.hypot(site.at.wx - from.wx, site.at.wz - from.wz);
    if (site.name === home.name || but.includes(site.name) || far >= least) continue;
    least = far;
    best = site;
  }
  return best;
}

/** What to look for. `found`: the landmarks and beacons she knows. */
function roundSeeks({ is: { goal, layer }, place }: RoundQuest, counted: readonly string[], home: NestSite, { region }: Here, found: readonly string[]): Seeks | null {
  /** One that has to be far from home is looked for at the next nest, where there is more of everything. */
  const only = ({ from = 0, to = Infinity, apart = 0, beyond }: Where): Only => {
    const next = from > 0 && layer === 'regional' ? nextNest(place, home) : null, where = layer === 'regional' ? place : beyond === true ? region : undefined;
    return {
      home: home.at, from: from === 0 ? 0 : from + SURE, to: to - SURE, apart: apart === 0 ? 0 : apart + SURE, ...(where === undefined ? {} : { region: where }), been: placesIn(counted), not: counted,
      first: to < Infinity ? { what: 'Home', at: home.at } : next === null ? null : { what: 'Next nest', at: next.at },
    };
  };
  switch (goal.do) {
    case 'drink':
    case 'eat':
      return { sort: goal.do === 'eat' ? 'food' : 'water', of: goal.of, only: only(goal) };
    case 'explore':
      // She sets out for another region from home, or from a beacon.
      return goal.beyond === true && region === home.region ? { sort: 'home', nest: home.name } : { sort: 'explore', only: only(goal) };
    case 'deliver': {
      const to = goal.whose === 'home' ? home : nextNest(place, home);
      if (to === null) return null;
      return goal.what === 'meat' ? { sort: 'food', of: ['meat'], bring: to.name } : { sort: 'seed', nest: to.name, ...(to === home ? {} : { there: true as const }) };
    }
    case 'climb':
      return topOf(goal.whose === 'home' ? home.name : nextNest(place, home, counted)?.name ?? '');
    case 'discover': {
      const next = nextNest(region, home, nestsIn(region).filter(({ landmark }) => landmark === null || found.includes(landmark.name)).map(({ name }) => name));
      return next === null ? { sort: 'explore' } : topOf(next.name);
    }
    case 'visit':
      return { sort: 'home', nest: home.name, room: goal.room };
    case 'sleep':
      return { sort: 'home', nest: home.name };
    case 'fill':
      return { sort: 'food', of: ['store'] };
    case 'fell':
      return { sort: 'prey' };
    default:
      return null;
  }
}

function roundRow({ quest, state, late }: Going, home: NestSite, here: Here, found: readonly string[]): QuestRow {
  const { name, is: { title, why, task, layer, kind }, place, count, share } = quest, finished = state?.status === 'done';
  return {
    id: name, title, why, task: withWhat(task, home.name), layer, done: finished ? count : Math.min(state?.done ?? 0, count), of: count, finished, intro: false, xp: finished ? state?.paid ?? 0 : payOf(share, here.level),
    seeks: finished ? null : roundSeeks(quest, state?.counted ?? [], home, here, found),
    again: { kind: ROUND_KINDS[kind].name, share, mine: state?.took === true, late, place: layer === 'local' ? homeWords(place) : regionOf(place)?.name ?? '' },
  };
}

function boardRows({ rounds }: Profile, home: NestSite, { round, region }: Here): BoardRow[] {
  return ROUND_LAYERS.map((layer) => ({ layer, title: BOARDS[layer].name, place: layer === 'local' ? homeWords(home.name) : regionOf(region)?.name ?? '', turnsAt: turnsAt(round), full: isFull(layer, rounds, round) }));
}

/** `home`: the nest she lives in. `here`: left out, nothing is said of what comes again. */
export function journalOf(profile: Profile, home: string, here?: Here): Journal {
  const open: QuestRow[] = [], finished: QuestRow[] = [];
  // Whatever a save knows of that is no longer among them stays in the save, and isn't shown.
  for (const quest of QUESTS) {
    const hers = questsOf(profile).filter((q) => q.id === quest.id && isHere(profile, q)), state = hers.find((q) => q.nest === home) ?? hers[0];
    if (state === undefined) continue;
    const row = rowOf(quest, state, profile);
    (row.finished ? finished : open).push(row);
  }
  const milestones = milestonesOf(profile);
  if (here === undefined || isIn(profile)) return { quests: [...open, ...finished], milestones };
  const site = homeOf(home), boards = hasBoards(profile, home) ? boardRows(profile, site, here) : [], full = new Set(boards.filter((b) => b.full).map((b) => b.layer));
  for (const going of goingOf(profile, { ...here, home })) {
    const row = roundRow(going, site, here, profile.found);
    if (row.finished) finished.push(row);
    // There is no more pay for them until the next round.
    else if (!full.has(going.quest.is.layer)) open.push(row);
  }
  return { quests: [...open, ...finished], milestones, boards };
}

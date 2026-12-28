/**
 * A JOURNAL TO DRAW FROM, for tests and for pictures of the screens. Nobody plays with it: what the game shows is made
 * out of her profile.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { HOME } from '../nest/site';
import type { Journal, MilestoneRow, QuestRow } from './view';

const near = (dx: number, dz: number): WorldPoint => world(HOME.wx + dx, HOME.wz + dz);

const QUESTS: readonly QuestRow[] = [
  {
    id: 'first-drink', title: 'A First Drink', why: 'Water keeps us all alive, little one. Find a drop of dew and drink.', task: 'Drink some fresh water',
    layer: 'personal', done: 0, of: 1, finished: false, intro: true, xp: 65, seeks: { sort: 'water', of: ['dew'] },
  },
  {
    id: 'sweet-discovery', title: 'Sweet Discovery', why: 'Sweetness gives you the strength to work. The flowers and the aphids have plenty of it.', task: 'Eat something sweet',
    layer: 'personal', done: 0, of: 1, finished: false, intro: true, xp: 45, seeks: { sort: 'food', of: ['honeydew', 'store'] },
  },
  {
    id: 'stock-the-nursery', title: 'Stock the Nursery', why: 'My larvae can’t look for food themselves. Bring some home, and lay it down in our store.', task: 'Bring food to the store',
    layer: 'colony', done: 1, of: 3, finished: false, intro: true, xp: 100, seeks: { sort: 'seed', nest: 'n:0' },
  },
  {
    id: 'above-the-grass', title: 'Above the Grass', why: 'From high up you see what no one on the ground can. Climb, and look round.', task: 'Climb the tall blade of grass',
    layer: 'local', done: 0, of: 1, finished: false, intro: true, xp: 75, seeks: { sort: 'climb', name: 's:grass:0.0.0', at: near(-140, 60), height: 235, what: 'grass blade' },
  },
];

const MILESTONES: readonly MilestoneRow[] = [
  { id: 'played', title: 'Time played', group: 'Survival', now: '3 h 20 min', next: '6 h', share: 0.47, reached: 3, of: 8 },
  { id: 'longest', title: 'Longest life', group: 'Survival', now: '2 days', next: '5 days', share: 0.25, reached: 1, of: 7 },
  { id: 'drinks', title: 'Drinks', group: 'Food and water', now: '12', next: '25', share: 0.35, reached: 1, of: 11 },
  { id: 'meals', title: 'Meals', group: 'Food and water', now: '3', next: '5', share: 0.6, reached: 0, of: 11 },
  { id: 'drunk', title: 'Water drunk', group: 'Food and water', now: '640', next: '1,000', share: 0.64, reached: 0, of: 6 },
  { id: 'eaten', title: 'Food eaten', group: 'Food and water', now: '118', next: '1,000', share: 0.118, reached: 0, of: 6 },
  { id: 'walked', title: 'On foot', group: 'Travel', now: '124 m', next: '1 km', share: 0.03, reached: 3, of: 6 },
  { id: 'flown', title: 'In the air', group: 'Travel', now: '0 m', next: '1 m', share: 0, reached: 0, of: 6 },
  { id: 'regions', title: 'Regions explored', group: 'Discovery', now: '30', next: '', share: 1, reached: 5, of: 5 },
  { id: 'delivered', title: 'Food brought home', group: 'The colony', now: '1', next: '5', share: 0.2, reached: 0, of: 7 },
];

/** All four open, one of them begun. */
export const SAMPLE_JOURNAL: Journal = Object.freeze({ quests: QUESTS, milestones: MILESTONES });

/** The same with these finished. */
export const sampleAfter = (...ids: readonly string[]): Journal => {
  const quests = QUESTS.map((q) => (ids.includes(q.id) ? { ...q, done: q.of, finished: true, seeks: null } : q));
  return { quests: [...quests.filter((q) => !q.finished), ...quests.filter((q) => q.finished)], milestones: MILESTONES };
};

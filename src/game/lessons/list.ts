/**
 * THE TUTORIAL: one short line at a time, when it is of use, and gone as soon as she has done it. This is the list of them.
 * `Lessons.ts` says which one is on and `controls/LessonCard.ts` shows it.
 *
 * MOST OF IT IS PART OF HER FIRST QUESTS (Joshua, 2026-12-26). A line with a `quest` is a step of that one. It only comes
 * while that quest is the one she is at, and never again once she has done what it asks for a first time: the first of three
 * seeds is taught, the other two are hers. Steps go by how things stand, so if she drops the seed on the way she is back at
 * the one before. The rest are the two things she needs before anything else, and tips that wait for their moment.
 *
 * What to press is only said when a press would do it. Before that she is told to get closer. One line has to do; what there
 * is to know besides is a tap away.
 *
 * TO TEACH SOMETHING NEW, add it to the list, wherever it fits: whichever stands first goes first. An id is never used for
 * anything else, for phones remember by it what was taught.
 *
 * Pure.
 */
import type { Repose } from '../ants/repose';

/** How things stand, and all she has done since the line came on. */
export interface Doing {
  /** Seconds it has been up. */
  readonly seconds: number;
  /** How far round she has looked, radians, how far she has walked, cm, and how much nearer she has come to where she is led. */
  readonly turned: number;
  readonly walked: number;
  readonly came: number;
  /** She has had something where it lies, or out of her second stomach. */
  readonly drank: boolean;
  readonly ate: boolean;
  readonly fromFlask: boolean;
  /** The quest she is at, how often she has done what it asks, and those that are behind her. */
  readonly quest: string | null;
  readonly count: number;
  readonly finished: readonly string[];
  /** How far it still is to where she is led, cm, or Infinity: nowhere. */
  readonly away: number;
  /** That is what she looks for itself, not a way in or out of a nest. */
  readonly leads: boolean;
  /** What a press of the button by her mouth would do now, and whether that is there before her or in her second stomach. */
  readonly mouth: 'eat' | 'drink' | null;
  readonly mouthFrom: 'here' | 'flask';
  /** What there is in her second stomach, 0..1. */
  readonly flask: number;
  /** What a press of Grab would pick up now, and what she has in her jaws, in a word: `seed`, `twig`, or ''. */
  readonly grabs: string;
  readonly carries: string;
  /** She stands in the store with what belongs there. */
  readonly inStore: boolean;
  /** She is in the nest she lives in. */
  readonly atHome: boolean;
  /** 0..1 */
  readonly stamina: number;
  readonly repose: Repose;
  /** What she is to climb is right before her, and she is on something steep. */
  readonly byClimb: boolean;
  readonly steep: boolean;
  readonly canFly: boolean;
  readonly flying: boolean;
  /** There is something to bite before her; she has bitten it so often; and it has got away into its tunnel. */
  readonly canBite: boolean;
  readonly bitten: number;
  readonly hunts: boolean;
  /** She is in a fight, and could call for help. */
  readonly foe: boolean;
  /** Or something big is near, and nobody has bitten it yet. */
  readonly canCall: boolean;
  /** She has called, and those who heard it are on their way or there, or nobody can come. */
  readonly called: boolean;
}

/** What a line points at: the glass itself, a control of the layout by its id, or a bar. */
export type Shown = 'look' | 'stick' | 'eat' | 'grab' | 'bite' | 'rest' | 'fly' | 'needs' | 'flask' | 'call' | null;

export interface Lesson {
  readonly id: string;
  readonly words: string;
  /** What there is to know besides, for whoever taps it. */
  readonly more: string;
  readonly shown: Shown;
  /** The quest it is a step of. Left out: it is taught once and for all. */
  readonly quest?: string;
  /** It makes sense now. While it doesn't it waits, and others go first. */
  readonly when: (now: Doing) => boolean;
  /** She has done it. */
  readonly done: (now: Doing) => boolean;
  /** A step that comes as often as things stand that way. The others come once. */
  readonly again?: true;
}

/** Nearer than this to what she looks for, cm, she is told to get closer; and so much nearer, cm, shows that she follows the trail. */
const NEAR = 8, FOLLOWS = 9;
/** Seconds to read something there is nothing to be done about. */
const READS = 7;

const follow = (id: string, quest: string, words: string, more: string): Lesson => ({ id, quest, words, more, shown: null, when: ({ away, carries }) => away > NEAR && away < Infinity && carries === '', done: ({ came }) => came > FOLLOWS });
const closer = (id: string, quest: string, words: string, more: string, there: (now: Doing) => boolean): Lesson => ({
  id, quest, words, more, shown: null, again: true, when: (now) => now.leads && now.away <= NEAR && !there(now), done: there,
});
const at = (verb: 'eat' | 'drink') => ({ mouth, mouthFrom }: Doing): boolean => mouth === verb && mouthFrom === 'here';

const EAT = 'sweet-discovery', DRINK = 'first-drink', SEEDS = 'stock-the-nursery', CLIMB = 'above-the-grass', EXPLORE = 'lay-of-the-land', SLEEP = 'home-to-sleep';
const isSeed = (what: string): boolean => what === 'seed';

export const LESSONS: readonly Lesson[] = Object.freeze([
  { id: 'look', words: 'Slide here to look around', more: 'Anywhere on the right side of the screen works.', shown: 'look', when: () => true, done: ({ turned }) => turned > 1.2 },
  { id: 'walk', words: 'Push the joystick to walk', more: 'The farther you push, the faster she goes. The bar at the bottom sets how fast she can go.', shown: 'stick', when: ({ flying }) => !flying, done: ({ walked }) => walked > 3 },

  // A fight doesn't wait.
  { id: 'bite', words: 'Hold Bite to hang on and keep biting', more: 'Let go and it throws you off. Every bite costs stamina.', shown: 'bite', when: ({ canBite }) => canBite, done: ({ bitten }) => bitten >= 3 },
  { id: 'call', words: 'Tap Call for help', more: 'Grown nestmates come running and bite along. They follow it down its tunnel too.', shown: 'call', when: ({ canCall }) => canCall, done: ({ called }) => called },
  { id: 'hunt', words: 'It dug in! Follow the red trail after it', more: 'Down there it rests and heals. Finish it before it gets away for good.', shown: null, when: ({ hunts }) => hunts, done: ({ hunts, seconds }) => !hunts && seconds > 1 },

  follow('eat-follow', EAT, 'Follow the green trail to something sweet', 'Ants find their way by scent. Each color leads to something else, and the compass says how far it is.'),
  closer('eat-closer', EAT, 'Get closer to it', 'A ring shows round what her mouth can reach.', at('eat')),
  { id: 'eat-here', quest: EAT, words: 'Hold Eat', more: 'Keep holding until you’re full. Then press it again: more goes into your reserve stomach.', shown: 'eat', again: true, when: at('eat'), done: ({ ate }) => ate },

  follow('drink-follow', DRINK, 'Follow the blue trail to fresh water', 'Dew lies on the ground round your nest.'),
  closer('drink-closer', DRINK, 'Get closer to the water', 'A ring shows round what her mouth can reach.', at('drink')),
  { id: 'drink-here', quest: DRINK, words: 'Hold Drink', more: 'Keep holding until you’ve had enough.', shown: 'eat', again: true, when: at('drink'), done: ({ drank }) => drank },

  { id: 'seed-wrong', quest: SEEDS, words: 'That’s no seed. Tap Drop', more: 'Only seeds go into the food store.', shown: 'grab', again: true, when: ({ carries }) => carries !== '' && !isSeed(carries), done: ({ carries }) => carries === '' },
  { id: 'seed-drop', quest: SEEDS, words: 'This is the food store. Tap Drop', more: 'Anywhere in this room will do.', shown: 'grab', again: true, when: ({ inStore, carries }) => inStore && isSeed(carries), done: ({ count }) => count > 0 },
  { id: 'seed-carry', quest: SEEDS, words: 'Now follow the trail to your food store', more: 'It leads back into the nest and on to the store. What she carries slows her down.', shown: null, when: ({ carries, inStore }) => isSeed(carries) && !inStore, done: ({ came }) => came > FOLLOWS },
  { id: 'seed-grab', quest: SEEDS, words: 'Tap Grab to pick up the seed', more: 'Whatever has the glowing outline is what Grab picks up.', shown: 'grab', again: true, when: ({ grabs, carries }) => carries === '' && isSeed(grabs), done: ({ carries }) => isSeed(carries) },
  follow('seed-follow', SEEDS, 'Follow the gold trail to a seed', 'It leads to the nearest one she can lift.'),
  closer('seed-closer', SEEDS, 'Walk up to the seed, head first', 'When its outline glows, she can reach it.', ({ grabs, carries }) => isSeed(grabs) || carries !== ''),

  { id: 'climb-up', quest: CLIMB, words: 'Walk straight at it and up, all the way to the top', more: 'Ants can climb almost anything, even upside down.', shown: null, when: ({ byClimb }) => byClimb, done: ({ steep, seconds }) => steep && seconds > 1.5 },
  follow('climb-follow', CLIMB, 'Follow the purple trail', 'It leads to the foot of what you climb. The mark high up is the top.'),

  { id: 'explore-go', quest: EXPLORE, words: 'Walk wherever you like', more: 'A new place counts once it’s about a meter from the last. Nothing round here will hurt you if you leave it alone.', shown: null, when: ({ count }) => count === 0, done: ({ walked }) => walked > 60 },

  follow('sleep-follow', SLEEP, 'Follow the pink trail home', 'It leads to the nearest way into your nest.'),
  { id: 'sleep-here', quest: SLEEP, words: 'You’re home. Tap Rest', more: 'Lying down you get your breath back three times as fast.', shown: 'rest', again: true, when: ({ atHome, repose }) => atHome && repose === 'up', done: ({ repose }) => repose !== 'up' },
  { id: 'sleep-now', quest: SLEEP, words: 'Tap it again to sleep', more: 'Asleep you heal five times as fast. Walk, or tap Get up, to wake.', shown: 'rest', again: true, when: ({ repose }) => repose === 'rest', done: ({ repose }) => repose === 'sleep' },

  // Tips.
  { id: 'needs', words: 'Food and water run down all the time. Keep both bars up', more: 'Below a third you stop healing and growing. At zero you lose health.', shown: 'needs', when: ({ finished }) => finished.includes(DRINK), done: ({ seconds }) => seconds > READS },
  { id: 'flask', words: 'Tap Eat or Drink anywhere to use your reserve', more: 'That’s your second stomach, by the flask. It’s never used by itself.', shown: 'flask', when: ({ flask, finished }) => flask > 0.02 && finished.includes(EAT), done: ({ seconds, fromFlask }) => seconds > READS || fromFlask },
  { id: 'rest', words: 'Tap Rest to get your breath back faster', more: 'Stamina comes back three times as fast, and you heal a little faster.', shown: 'rest', when: ({ stamina, flying }) => !flying && stamina < 0.6, done: ({ repose }) => repose !== 'up' },
  { id: 'sleep', words: 'Tap again to sleep. That heals you faster still', more: 'Five times as fast now. Walk, or tap Get up, to wake.', shown: 'rest', when: ({ repose, quest }) => repose !== 'up' && quest !== SLEEP, done: ({ repose }) => repose === 'sleep' },
  { id: 'fly', words: 'Your wings are ready. Tap Fly', more: 'Hold Up to climb and Down to sink. Tap Land to come down.', shown: 'fly', when: ({ canFly }) => canFly, done: ({ flying }) => flying },
] satisfies readonly Lesson[]);

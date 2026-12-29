/**
 * THE TUTORIAL: one short line at a time, when it is of use, and gone as soon as she has done it. This is the list of them.
 * `Lessons.ts` says which one is on and `controls/LessonCard.ts` shows it.
 *
 * MOST OF IT IS THE TUTORIAL ANTHILL (Joshua, 2026-12-26; `school/`). A line with a `quest` is a step of that lesson. It only
 * comes while that is the one she is at, and never again once she has done what it asks for a first time: the first of three
 * seeds is taught, the other two are hers. Steps go by how things stand, so if she drops the seed on the way she is back at
 * the one before. The rest are tips for the world outside, which wait for their moment, and none of them is given in there.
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
import { NEAR as COMES } from '../quest/quests';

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
  /** What there is in her second stomach, 0..1. And, where that has a control of its own: could she use any of it now? Left out: the button by her mouth is for that too. */
  readonly flask: number;
  readonly saved?: boolean;
  /** What a press of Grab would pick up now, and what she has in her jaws, in a word: `seed`, `twig`, or ''. */
  readonly grabs: string;
  readonly carries: string;
  /** She has had all she can hold herself: what a press would give her goes into her second stomach. */
  readonly full: boolean;
  /** She stands in the room she is led to. */
  readonly there: boolean;
  /** She is in the tutorial anthill. */
  readonly school: boolean;
  /** 0..1, and the lower of her bars for food and water. */
  readonly stamina: number;
  readonly least: number;
  /** She has picked another speed. */
  readonly paced: boolean;
  readonly repose: Repose;
  /** What she is to climb is right before her, and she is on something steep. */
  readonly byClimb: boolean;
  readonly steep: boolean;
  readonly canFly: boolean;
  readonly flying: boolean;
  /** A spider's web holds her fast. */
  readonly caught: boolean;
  /** How far off the nearest animal is that she could hunt, cm, or Infinity. */
  readonly prey: number;
  /** There is something to bite before her; she has bitten it so often; and it has got away into its tunnel. */
  readonly canBite: boolean;
  readonly bitten: number;
  /** And to hold on to; and she has done that so often. */
  readonly canGrip: boolean;
  readonly gripped: number;
  readonly hunts: boolean;
  /** She is in a fight, and could call for help. */
  readonly foe: boolean;
  /** Or something big is near, and nobody has bitten it yet. */
  readonly canCall: boolean;
  /** She has called, and those who heard it are on their way or there, or nobody can come. */
  readonly called: boolean;
}

/** What a line points at: the glass itself, a control of the layout by its id, or a bar. */
export type Shown = 'look' | 'stick' | 'paces' | 'main' | 'hop' | 'eat' | 'grab' | 'bite' | 'grip' | 'rest' | 'reserve' | 'fly' | 'needs' | 'flask' | 'call' | null;

export interface Lesson {
  readonly id: string;
  readonly words: string;
  /** What there is to know besides, for whoever taps it. */
  readonly more: string;
  readonly shown: Shown;
  /** What is different about it for whoever has the hotbar, and so other buttons. */
  readonly bar?: { readonly words?: string; readonly more?: string; readonly shown?: Shown };
  /** The quest it is a step of. Left out: it is taught once and for all. */
  readonly quest?: string;
  /** It makes sense now. While it doesn't it waits, and others go first. */
  readonly when: (now: Doing) => boolean;
  /** She has done it. */
  readonly done: (now: Doing) => boolean;
  /** A step that comes as often as things stand that way. The others come once. */
  readonly again?: true;
  /** A step that is still taught until she has done what the quest asks for so often. Left out: once. */
  readonly upTo?: number;
  /** Tips she has no more need of once she has done this. */
  readonly teaches?: readonly string[];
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

const STEPS = 'first-steps', SPEEDS = 'five-speeds', BREATH = 'catch-your-breath', EAT = 'sweet-discovery', SAVE = 'save-for-later', DRINK = 'first-drink', SEEDS = 'stock-the-nursery', USE = 'packed-lunch', CLIMB = 'up-the-root', HOP = 'little-hop', BITE = 'first-bites', CALL = 'never-alone', SLEEP = 'sound-asleep';
/** Her first drink and her first meal, for whoever begins in her own nest. */
const SIP = 'home-water', MEAL = 'home-meal';
const isSeed = (what: string): boolean => what === 'seed';
const HELP = { words: 'Tap Help to call your nestmates' } as const;
/** Nearer than this to what she is to hop onto, cm. */
const HOPS = 4;
/** With less than this of food or water, 0..1, it is time to speak of it. */
const LOW = 0.6;

export const LESSONS: readonly Lesson[] = Object.freeze([
  { id: 'look', quest: STEPS, words: 'Slide here to look around', more: 'Anywhere on the right side of the screen works.', shown: 'look', when: () => true, done: ({ turned }) => turned > 1.2 },
  { id: 'walk', quest: STEPS, words: 'Push the joystick to walk', more: 'The farther you push, the faster she goes.', shown: 'stick', when: ({ flying }) => !flying, done: ({ walked }) => walked > 3 },
  follow('steps-follow', STEPS, 'Now follow the trail to the store', 'Ants find their way by scent. The compass at the top says how far it is.'),

  { id: 'pace', quest: SPEEDS, words: 'Tap here and pick another speed', more: 'There are five, from Creep to Rush. The one you pick is as fast as the joystick takes her.', shown: 'paces', again: true, when: ({ count }) => count === 0, done: ({ paced }) => paced },
  { id: 'pace-again', quest: SPEEDS, words: 'Slow is quiet, fast costs stamina. Now pick one more', more: 'Go slowly when you want to come close to somebody. Scout she can keep up all day. At March and Rush her stamina runs down.', shown: 'paces', again: true, upTo: 2, when: ({ count }) => count > 0, done: ({ paced }) => paced },

  { id: 'breath-down', quest: BREATH, words: 'Tap Rest to lie down', more: 'That works anywhere you can stand.', shown: 'rest', bar: { words: 'Tap ••• and then Rest to lie down' }, again: true, when: ({ repose }) => repose === 'up', done: ({ repose }) => repose !== 'up', teaches: ['rest'] },
  { id: 'breath-back', quest: BREATH, words: 'Stay down and watch your stamina come back', more: 'It comes back three times as fast as standing up. Push the joystick to get up again.', shown: 'needs', again: true, when: ({ repose }) => repose !== 'up', done: ({ finished }) => finished.includes(BREATH) },

  follow('eat-follow', EAT, 'Follow the green trail to something sweet', 'Each color leads to something else.'),
  closer('eat-closer', EAT, 'Get closer to the honeydew', 'A ring shows round what her mouth can reach.', at('eat')),
  { id: 'eat-here', quest: EAT, words: 'Hold Eat', more: 'Keep holding until you’re full.', shown: 'eat', again: true, when: at('eat'), done: ({ ate }) => ate },

  { id: 'save-now', quest: SAVE, words: 'Your stomach is full, but you can carry more nourishment in your reserve stomach. Eat again to store some for later.', more: 'The bar with the flask shows how much is in it.', shown: 'eat', again: true, when: (now) => at('eat')(now) && now.full, done: ({ ate }) => ate },
  { id: 'save-fill', quest: SAVE, words: 'Hold Eat until you’re full', more: 'Your own stomach comes first, then your reserve.', shown: 'eat', again: true, when: (now) => at('eat')(now) && !now.full, done: ({ full }) => full },
  follow('save-follow', SAVE, 'Follow the green trail back to the honeydew', 'It’s in the store.'),
  closer('save-closer', SAVE, 'Get closer to the honeydew', 'A ring shows round what her mouth can reach.', at('eat')),

  follow('drink-follow', DRINK, 'Follow the blue trail to the spring', 'Water seeps out of the wall there, day and night.'),
  closer('drink-closer', DRINK, 'Get closer to the water', 'A ring shows round what her mouth can reach.', at('drink')),
  { id: 'drink-here', quest: DRINK, words: 'Hold Drink', more: 'Keep holding until you’ve had enough. Water goes into your reserve too.', shown: 'eat', again: true, when: at('drink'), done: ({ drank }) => drank },

  { id: 'seed-wrong', quest: SEEDS, words: 'That’s no seed. Tap Drop', more: 'This time it’s seeds that are wanted.', shown: 'grab', again: true, when: ({ carries }) => carries !== '' && !isSeed(carries), done: ({ carries }) => carries === '' },
  { id: 'seed-drop', quest: SEEDS, words: 'This is the food store. Tap Drop', more: 'Anywhere in this room will do.', shown: 'grab', bar: { words: 'This is the food store. Tap Deposit' }, again: true, when: ({ there, carries }) => there && isSeed(carries), done: ({ count }) => count > 0 },
  { id: 'seed-carry', quest: SEEDS, words: 'Now follow the trail to the food store', more: 'What she carries slows her down.', shown: null, when: ({ carries, there }) => isSeed(carries) && !there, done: ({ came }) => came > FOLLOWS },
  { id: 'seed-grab', quest: SEEDS, words: 'Tap Grab to pick up the seed', more: 'Whatever has the glowing outline is what Grab picks up.', shown: 'grab', again: true, when: ({ grabs, carries }) => carries === '' && isSeed(grabs), done: ({ carries }) => isSeed(carries) },
  follow('seed-follow', SEEDS, 'Follow the gold trail to a seed', 'It leads to the nearest one she can lift.'),
  closer('seed-closer', SEEDS, 'Walk up to the seed, head first', 'When its outline glows, she can reach it.', ({ grabs, carries }) => isSeed(grabs) || carries !== ''),

  { id: 'use-now', quest: USE, words: 'Tap Eat to use your reserve', more: 'That works anywhere. It’s never used by itself.', shown: 'eat', bar: { words: 'Tap ••• and hold Reserve', shown: 'reserve' }, again: true, when: ({ mouth, mouthFrom, saved }) => saved ?? (mouth !== null && mouthFrom === 'flask'), done: ({ fromFlask }) => fromFlask, teaches: ['flask'] },
  { id: 'use-away', quest: USE, words: 'Step away from the honeydew first', more: 'With food right before her she eats that and not what she has saved.', shown: null, again: true, when: ({ mouth, mouthFrom, flask, saved }) => saved === undefined && flask > 0 && mouth !== null && mouthFrom === 'here', done: ({ mouthFrom }) => mouthFrom === 'flask' },
  { id: 'use-empty', quest: USE, words: 'Your reserve is empty. Fill it at the store again', more: 'Eat until you’re full, and then once more.', shown: 'flask', again: true, when: ({ flask }) => flask <= 0, done: ({ flask }) => flask > 0 },

  { id: 'climb-up', quest: CLIMB, words: 'Walk straight at the root and up, all the way to the top', more: 'Ants can climb almost anything, even upside down.', shown: null, when: ({ byClimb }) => byClimb, done: ({ steep, seconds }) => steep && seconds > 1.5 },
  follow('climb-follow', CLIMB, 'Follow the purple trail to the root', 'It leads to the foot of it. The mark high up is the top.'),

  { id: 'hop-now', quest: HOP, words: 'Walk at the raised soil and tap Hop', more: 'She keeps going while she’s in the air.', shown: 'hop', again: true, when: ({ away }) => away < HOPS, done: ({ count }) => count > 0 },
  follow('hop-follow', HOP, 'Follow the trail to the raised soil', 'Come down the way you went up. Falling doesn’t hurt you either.'),

  { id: 'bite-here', quest: BITE, words: 'Tap Bite, or hold it to keep biting', more: 'In a real fight every bite costs stamina.', shown: 'bite', again: true, when: ({ canBite }) => canBite, done: ({ bitten }) => bitten > 0 },
  follow('bite-follow', BITE, 'Follow the trail to the old husk', 'It hangs by a thread, and nobody needs it any more.'),
  closer('bite-closer', BITE, 'Walk up to the husk, head first', 'Bite lights up when her jaws can reach it.', ({ canBite }) => canBite),

  { id: 'call-here', quest: CALL, words: 'Tap Call for help', more: 'Grown nestmates come running to wherever you are.', shown: 'call', bar: HELP, when: ({ canCall }) => canCall, done: ({ called }) => called, teaches: ['call'] },
  follow('call-follow', CALL, 'Follow the trail back to the old husk', 'Pretend it’s something big.'),

  { id: 'sleep-here', quest: SLEEP, words: 'Tap Rest to lie down', more: 'Lying down you get your breath back three times as fast.', shown: 'rest', bar: { words: 'Tap ••• and then Rest to lie down' }, again: true, when: ({ there, repose }) => there && repose === 'up', done: ({ repose }) => repose !== 'up', teaches: ['rest'] },
  { id: 'sleep-now', quest: SLEEP, words: 'Tap it again to sleep', more: 'Asleep you heal faster still. Walk, or tap Get up, to wake.', shown: 'rest', bar: { words: 'Now tap Sleep' }, again: true, when: ({ repose }) => repose === 'rest', done: ({ repose }) => repose === 'sleep', teaches: ['sleep'] },
  follow('sleep-follow', SLEEP, 'Follow the pink trail to the nursery', 'It’s quiet there.'),

  // Tips. A fight doesn’t wait, and a web still less.
  { id: 'web', words: 'Hold Struggle to pull yourself free', more: 'Tapping wildly does less and sticks you to more threads. The spider feels every pull. Biting takes longer and is much quieter.', shown: 'hop', bar: { shown: 'main' }, when: ({ caught }) => caught, done: ({ caught }) => !caught },
  { id: 'grip', words: 'Hold Grip until the ring is full to hang on', more: 'Then take your finger off and bite away. Tap Release to let go. Holding on uses up stamina.', shown: 'grip', when: ({ canGrip }) => canGrip, done: ({ gripped }) => gripped > 0 },
  { id: 'bite', words: 'Tap Bite, or hold it to keep biting', more: 'Every bite costs stamina. If you’re not holding on, it may throw you off.', shown: 'bite', when: ({ canBite }) => canBite, done: ({ bitten }) => bitten >= 3 },
  { id: 'worm', words: 'You can hunt that. Walk up to it, head first', more: 'Bite lights up when her jaws can reach it. If it’s too strong for you, back off or call for help.', shown: null, when: ({ prey, canBite, school }) => !school && prey <= COMES.worm && !canBite, done: ({ canBite, bitten }) => canBite || bitten > 0 },
  { id: 'call', words: 'Tap Call for help', more: 'Grown nestmates come running and bite along. They follow it down its tunnel too.', shown: 'call', bar: { words: 'Tap Signal, then Help' }, when: ({ canCall }) => canCall, done: ({ called }) => called },
  { id: 'hunt', words: 'It dug in! Follow the red trail after it', more: 'Down there it rests and heals. Finish it before it gets away for good.', shown: null, when: ({ hunts }) => hunts, done: ({ hunts, seconds }) => !hunts && seconds > 1 },

  follow('home-drink-follow', SIP, 'Follow the blue trail to the pool in the food store', 'Every nest has one. The compass at the top says how far it is.'),
  closer('home-drink-closer', SIP, 'Get closer to the water', 'A ring shows round what her mouth can reach.', at('drink')),
  { id: 'home-drink-here', quest: SIP, words: 'Hold Drink', more: 'Keep holding until you’ve had enough. What’s left over goes into your reserve.', shown: 'eat', again: true, when: at('drink'), done: ({ drank }) => drank },
  follow('home-eat-follow', MEAL, 'Follow the green trail to the honeydew in the food store', 'Your nestmates bring it home.'),
  closer('home-eat-closer', MEAL, 'Get closer to the honeydew', 'A ring shows round what her mouth can reach.', at('eat')),
  { id: 'home-eat-here', quest: MEAL, words: 'Hold Eat', more: 'Keep holding until you’re full. What’s left over goes into your reserve.', shown: 'eat', again: true, when: at('eat'), done: ({ ate }) => ate },

  // And these have time.
  { id: 'needs', words: 'Food and water run down all the time. Keep both up', more: 'Below a third you stop healing and growing. At zero you lose health.', shown: 'needs', when: ({ least }) => least < LOW, done: ({ seconds }) => seconds > READS },
  { id: 'flask', words: 'Tap Eat or Drink anywhere to use your reserve', more: 'That’s your second stomach, by the flask. It’s never used by itself.', shown: 'flask', bar: { words: 'Tap ••• and hold Reserve to use what you saved' }, when: ({ flask, least }) => flask > 0.02 && least < LOW, done: ({ seconds, fromFlask }) => seconds > READS || fromFlask },
  { id: 'rest', words: 'Tap Rest to get your breath back faster', more: 'Stamina comes back three times as fast, and you heal a little faster.', shown: 'rest', bar: { words: 'Tap ••• and then Rest. Your breath comes back faster' }, when: ({ stamina, flying }) => !flying && stamina < 0.6, done: ({ repose }) => repose !== 'up' },
  { id: 'sleep', words: 'Tap again to sleep. That heals you faster still', more: 'Five times as fast now. Walk, or tap Get up, to wake.', shown: 'rest', bar: { words: 'Tap Sleep. That heals you faster still' }, when: ({ repose }) => repose !== 'up', done: ({ repose }) => repose === 'sleep' },
  { id: 'fly', words: 'Your wings are ready. Tap Fly', more: 'Hold Up to climb and Down to sink. Tap Land to come down.', shown: 'fly', when: ({ canFly }) => canFly, done: ({ flying }) => flying },
] satisfies readonly Lesson[]);

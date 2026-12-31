/**
 * THE TUTORIAL: one short line at a time, when it is of use, and gone as soon as she has done it. This is the list of them.
 * `Lessons.ts` says which one is on and `controls/LessonCard.ts` shows it.
 *
 * MOST OF IT IS THE TUTORIAL ANTHILL (Joshua, 2026-12-26; `school/`). A line with a `quest` is a step of that lesson. It only
 * comes while that is the one she is at, and never again once she has done what it asks for a first time: the first of three
 * seeds is taught, the other two are hers. Steps go by how things stand, so if she drops the seed on the way she is back at
 * the one before. The rest are tips for the world outside, which wait for their moment, and none of them is given in there.
 * The lessons for the first time she meets something out there (`meets` in `quest/quests.ts`) have steps like those of the tutorial anthill: they come while that lesson stands on her screen.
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
import type { TameSight } from '../knock/Pupils';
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
  /** Collect would put something away now, and so many things she could store are in her inventory. */
  readonly collects: boolean;
  readonly bagged: number;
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
  /** Her feelers are down; the wheel of orders is open; she has hold of something that is too heavy for her and lies there; and so many points she has to spend. */
  readonly senses: boolean;
  readonly wheel: boolean;
  readonly lacks: boolean;
  readonly points: number;
  /** Of the small things the quest she is at asks for, those she has done (`Learnt` in `quest/quests.ts`). */
  readonly had: readonly string[];
  /** One she could put to sleep and win over, or who sleeps already. */
  readonly taming: TameSight;
}

/** What a line points at: the glass itself, a control of the layout by its id, or a bar. */
export type Shown = 'look' | 'stick' | 'paces' | 'main' | 'hop' | 'eat' | 'grab' | 'bite' | 'grip' | 'rest' | 'reserve' | 'fly' | 'needs' | 'flask' | 'call' | 'sense' | 'map' | 'menu' | 'ask' | 'travel' | 'collect' | 'bag' | null;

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

const STEPS = 'first-steps', SPEEDS = 'five-speeds', BREATH = 'catch-your-breath', EAT = 'sweet-discovery', SAVE = 'save-for-later', DRINK = 'first-drink', SEEDS = 'stock-the-nursery', USE = 'packed-lunch', MANY = 'many-at-once', STOW = 'a-lighter-load', CLIMB = 'up-the-root', HOP = 'little-hop', BITE = 'first-bites', CALL = 'never-alone', SLEEP = 'sound-asleep';
/** What was not taught until v3.0.90: her feelers, her points and where she wakes, in the tutorial anthill; and what she meets for the first time out in the world. */
const SENSE = 'feel-your-way', POINTS = 'grown-stronger', WAKE = 'where-you-wake', WAY = 'know-your-way', ROADS = 'scent-roads', SPEAK = 'speak-up', JAWS = 'many-jaws', RUN = 'know-when-to-run', GENTLE = 'gentle-ways', TAME = 'how-to-tame', SILK = 'silk-ahead';
/** A step that stays until the lesson it belongs to is behind her. */
const until = (quest: string) => ({ finished }: Doing): boolean => finished.includes(quest);
/** Her first drink and her first meal, for whoever begins in her own nest. */
const SIP = 'home-water', MEAL = 'home-meal';
const isSeed = (what: string): boolean => what === 'seed';
const HELP = { words: 'Tap Help to call your nestmates' } as const;
/** So near the middle of a seed, cm, she stands on it, and her jaws are past it. */
const OVER = 0.3;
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
  { id: 'seed-grab', quest: SEEDS, words: 'Tap Carry to pick up the seed', more: 'Whatever has the glowing outline is what Carry picks up.', shown: 'grab', again: true, when: ({ grabs, carries }) => carries === '' && isSeed(grabs), done: ({ carries }) => isSeed(carries) },
  // At a march a hatchling is over a seed in the twentieth part of a second, and nobody's thumb is as quick as that (the beginner's play-through got stuck here three times). Slower she has it at once.
  { id: 'seed-over', quest: SEEDS, words: 'You ran past it. Pick Forage here, then walk up to it again', more: 'Slow feet stop where you want them to. Come up head first, until the seed’s outline glows.', shown: 'paces', again: true, upTo: 3, when: ({ leads, away, grabs, carries }) => leads && away <= OVER && carries === '' && !isSeed(grabs), done: ({ away, grabs }) => away > OVER * 2 || isSeed(grabs) },
  follow('seed-follow', SEEDS, 'Follow the gold trail to a seed', 'It leads to the nearest one she can lift.'),
  closer('seed-closer', SEEDS, 'Slowly now, right up to the seed, head first', 'When its outline glows, she can reach it. Push the joystick only a little, or pick a slower speed.', ({ grabs, carries }) => isSeed(grabs) || carries !== ''),

  { id: 'many-wrong', quest: MANY, words: 'That’s no seed. Tap Drop', more: 'This time it’s seeds that are wanted.', shown: 'grab', again: true, when: ({ carries }) => carries !== '' && !isSeed(carries), done: ({ carries }) => carries === '' },
  { id: 'many-collect', quest: MANY, words: 'Tap Carry, then the menu, Inventory, and Collect', more: 'Carrying keeps it in your jaws. Collecting puts it in your inventory, with room for more.', shown: 'menu', bar: { words: 'Tap Collect to put the seed in your inventory', shown: 'collect' }, again: true, upTo: 2, when: ({ collects }) => collects, done: ({ bagged, collects }) => bagged > 0 && !collects },
  follow('many-follow', MANY, 'Follow the gold trail to a seed', 'What is too long or too heavy for your inventory you can still carry in your jaws.'),
  closer('many-closer', MANY, 'Slowly now, right up to the seed, head first', 'When its outline glows, she can reach it.', ({ collects }) => collects),

  { id: 'stow-now', quest: STOW, words: 'Tap the menu, then Inventory. Tap your seeds, then Store', more: 'You are on the left, whoever you give something to is on the right. An animal of yours or your nest can be there too.', shown: 'menu', bar: { words: 'Tap ••• and Items. Tap your seeds, then Store', shown: 'bag' }, again: true, upTo: 2, when: ({ there, bagged }) => there && bagged > 0, done: until(STOW) },
  { id: 'stow-go', quest: STOW, words: 'Now take them to the food store', more: 'Your load is on the plate at the top left. Jaws and inventory together slow you down and use more stamina.', shown: null, again: true, when: ({ there, bagged }) => !there && bagged > 0, done: ({ there }) => there },
  { id: 'stow-more', quest: STOW, words: 'You have no seeds left. Collect one more', more: 'The gold trail leads to the nearest.', shown: null, again: true, when: ({ bagged }) => bagged === 0, done: ({ bagged }) => bagged > 0 },

  { id: 'use-now', quest: USE, words: 'Tap Eat to use your reserve', more: 'That works anywhere. It’s never used by itself.', shown: 'eat', bar: { words: 'Tap ••• and hold Reserve', shown: 'reserve' }, again: true, when: ({ mouth, mouthFrom, saved }) => saved ?? (mouth !== null && mouthFrom === 'flask'), done: ({ fromFlask }) => fromFlask, teaches: ['flask'] },
  { id: 'use-away', quest: USE, words: 'Step away from the honeydew first', more: 'With food right before her she eats that and not what she has saved.', shown: null, again: true, when: ({ mouth, mouthFrom, flask, saved }) => saved === undefined && flask > 0 && mouth !== null && mouthFrom === 'here', done: ({ mouthFrom }) => mouthFrom === 'flask' },
  { id: 'use-empty', quest: USE, words: 'Your reserve is empty. Fill it at the store again', more: 'Eat until you’re full, and then once more.', shown: 'flask', again: true, when: ({ flask }) => flask <= 0, done: ({ flask }) => flask > 0 },

  { id: 'climb-up', quest: CLIMB, words: 'Walk straight at the root and up, all the way to the top', more: 'Ants can climb almost anything, even upside down.', shown: null, when: ({ byClimb }) => byClimb, done: ({ steep, seconds }) => steep && seconds > 1.5 },
  follow('climb-follow', CLIMB, 'Follow the purple trail to the root', 'It leads to the foot of it. The mark high up is the top.'),

  { id: 'hop-now', quest: HOP, words: 'Walk at the raised soil and tap Hop', more: 'She keeps going while she’s in the air.', shown: 'hop', again: true, when: ({ away }) => away < HOPS, done: ({ count }) => count > 0 },
  follow('hop-follow', HOP, 'Follow the trail to the raised soil', 'Come down the way you went up. Falling doesn’t hurt you either.'),

  // Five bites are asked for, and it says so until she has them all.
  { id: 'bite-here', quest: BITE, words: 'Tap Bite, or hold it to keep biting', more: 'In a real fight every bite costs stamina.', shown: 'bite', again: true, upTo: 5, when: ({ canBite }) => canBite, done: until(BITE) },
  follow('bite-follow', BITE, 'Follow the trail to the old husk', 'It hangs by a thread, and nobody needs it any more.'),
  closer('bite-closer', BITE, 'Walk up to the husk, head first', 'Bite lights up when her jaws can reach it.', ({ canBite }) => canBite),

  { id: 'call-here', quest: CALL, words: 'Tap Call for help', more: 'Grown nestmates come running to wherever you are.', shown: 'call', bar: HELP, when: ({ canCall }) => canCall, done: ({ called }) => called, teaches: ['call'] },
  follow('call-follow', CALL, 'Follow the trail back to the old husk', 'Pretend it’s something big.'),

  { id: 'sleep-here', quest: SLEEP, words: 'Tap Rest to lie down', more: 'Lying down you get your breath back three times as fast.', shown: 'rest', bar: { words: 'Tap ••• and then Rest to lie down' }, again: true, when: ({ there, repose }) => there && repose === 'up', done: ({ repose }) => repose !== 'up', teaches: ['rest'] },
  { id: 'sleep-now', quest: SLEEP, words: 'Tap it again to sleep', more: 'Asleep you heal faster still. Walk, or tap Get up, to wake.', shown: 'rest', bar: { words: 'Now tap Sleep' }, again: true, when: ({ repose }) => repose === 'rest', done: ({ repose }) => repose === 'sleep', teaches: ['sleep'] },
  follow('sleep-follow', SLEEP, 'Follow the pink trail to the nursery', 'It’s quiet there.'),

  { id: 'sense-now', quest: SENSE, words: 'Tap Sense', more: 'Rings are living things, a haze is food or water, and lines on the ground are trails of scent. It lasts a little while, and you go at an easy pace meanwhile.', shown: 'sense', again: true, when: ({ senses }) => !senses, done: ({ senses }) => senses },

  { id: 'points-spend', quest: POINTS, words: 'Tap the menu, then Stats. Tap + and then Spend', more: 'Put it into whatever you like. Every level gives you one point. “Take all points back” works once, so choose with care.', shown: 'menu', again: true, when: ({ points }) => points > 0, done: until(POINTS) },

  follow('wake-follow', WAKE, 'Follow the trail to where you would wake', 'You always keep your level and your size. What you lose is a tenth of the way to your next level, and what you carried.'),

  // A web that holds her doesn’t wait for anything.
  { id: 'web', words: 'Hold Struggle to pull yourself free', more: 'Tapping wildly does less and sticks you to more threads. The spider feels every pull. Biting takes longer and is much quieter.', shown: 'hop', bar: { shown: 'main' }, when: ({ caught }) => caught, done: ({ caught }) => !caught },
  { id: 'way-mark', quest: WAY, words: 'Tap the map, then tap a place on it and Set waypoint', more: 'A waypoint shows on your compass and on both maps, with how far it is.', shown: 'map', again: true, upTo: 2, when: ({ had, foe }) => !foe && !had.includes('mark'), done: ({ had }) => had.includes('mark') },
  { id: 'way-track', quest: WAY, words: 'Point at somebody, tap the name below, then Track', more: 'A nestmate or a guardian will do. The mark follows whoever it is on, for as long as you can know where that is.', shown: null, again: true, upTo: 2, when: ({ had, foe }) => !foe && had.includes('mark') && !had.includes('track'), done: ({ had }) => had.includes('track') },

  { id: 'roads-open', quest: ROADS, words: 'Tap Travel', more: 'Stand still for a moment first. You can’t go with something in your jaws, or straight out of a fight.', shown: 'travel', bar: { words: 'Tap Travel. It’s on the Survival page of your slots' }, again: true, when: ({ foe }) => !foe, done: until(ROADS) },

  { id: 'speak-open', quest: SPEAK, words: 'Tap the crosshair to open the wheel', more: 'Or keep your finger down, slide to an order and let go.', shown: null, bar: { words: 'Tap Signal to open the wheel', shown: 'call' }, again: true, upTo: 2, when: ({ wheel, foe }) => !wheel && !foe, done: ({ wheel }) => wheel },
  { id: 'speak-say', quest: SPEAK, words: 'Now tap Follow, and after that Stay', more: 'On the left is who you mean, on the right how they take fights. What is dim can’t be said just now: tap it to read why.', shown: null, again: true, upTo: 2, when: ({ wheel }) => wheel, done: until(SPEAK) },

  { id: 'jaws-ask', quest: JAWS, words: 'Too heavy for you alone. Tap Ask for help', more: 'Carry on the wheel does the same, and works on something you only point at.', shown: 'ask', again: true, when: ({ lacks }) => lacks, done: until(JAWS) },
  { id: 'jaws-light', quest: JAWS, words: 'You can carry that alone. Tap Drop and try a bigger one', more: 'Your plate at the top left says how much you can carry by yourself.', shown: 'grab', again: true, when: ({ lacks, carries, foe }) => !lacks && carries !== '' && !foe, done: ({ lacks, carries }) => lacks || carries === '' },
  { id: 'jaws-grab', quest: JAWS, words: 'Tap Carry to take hold of it', more: 'Your plate at the top left says how much you can carry by yourself.', shown: 'grab', again: true, when: ({ lacks, grabs }) => !lacks && grabs !== '', done: ({ lacks }) => lacks },

  { id: 'jaws-closer', quest: JAWS, words: 'Walk up to something that says “needs 2” or more', more: 'So many ants it takes to lift that. Pebbles, twigs and big seeds do.', shown: null, again: true, when: ({ lacks, grabs, foe }) => !lacks && grabs === '' && !foe, done: ({ grabs }) => grabs !== '' },
  { id: 'run-now', quest: RUN, words: 'Get away from it! Run, or go into a nest', more: 'A red glow at the edge of the screen shows where a blow comes from. The level beside its name says how strong it is: far above yours, and you leave it be.', shown: null, again: true, when: () => true, done: until(RUN) },
  { id: 'gentle-near', quest: GENTLE, words: 'Walk up to it slowly, head first, and stop', more: 'Pick Creep to be quiet. With something it likes in your reserve or your jaws, Feed lights up. An aphid is stroked.', shown: 'paces', again: true, when: ({ foe }) => !foe, done: until(GENTLE) },
  // One that sleeps wakes up again, so it goes before everything else. Whoever has nothing to feed it with has to know that before she stings it (Joshua, 2026-12-31).
  { id: 'tame-give', quest: TAME, words: 'It’s asleep. Tap Give on its card to feed it', more: 'The card opens when you’re right beside it. What it likes best counts most, but anything on the card will do. It eats by itself.', shown: null, again: true, upTo: 4, when: ({ taming: t }) => t.asleep && t.by && t.food && !t.fed, done: ({ taming: t }) => t.fed || !t.asleep },
  { id: 'tame-back', quest: TAME, words: 'Take the food back to it before it wakes', more: 'The trail leads there. Its card says how long it still sleeps.', shown: null, again: true, upTo: 4, when: ({ taming: t }) => t.asleep && !t.by && t.food && !t.fed, done: ({ taming: t }) => t.by || !t.asleep },
  { id: 'tame-bring-leaves', quest: TAME, words: 'It’s hungry. Bring it a dead leaf, bark or a twig', more: 'A worm eats what rots on the ground, and no meat. Tap Carry to take one in your jaws, or Collect to bring a few leaves at once.', shown: null, again: true, upTo: 4, when: ({ taming: t }) => t.asleep && !t.food && !t.fed && t.leaves, done: ({ taming: t }) => t.food || !t.asleep },
  { id: 'tame-bring', quest: TAME, words: 'It’s hungry. Bring it meat, or honeydew in your reserve', more: 'Its card says what it likes best and how much it still needs. Cut meat off a dead insect and tap Carry or Collect. Fill your reserve by eating honeydew when you’re full.', shown: null, again: true, upTo: 4, when: ({ taming: t }) => t.asleep && !t.food && !t.fed && !t.leaves, done: ({ taming: t }) => t.food || !t.asleep },
  { id: 'tame-calm', quest: TAME, words: 'It’s waking up! Tap Sedate on its card', more: 'That puts it back to sleep for a while. You can do it every half minute, and it doesn’t hurt it.', shown: null, again: true, upTo: 4, when: ({ taming: t }) => t.asleep && t.by && t.fed && t.stirs, done: ({ taming: t }) => !t.stirs || !t.asleep },
  { id: 'tame-wait', quest: TAME, words: 'It has enough food. Stay near and keep it asleep', more: 'It eats one portion at a time, and every one brings it closer to being yours. Don’t bite it: that lowers its effectiveness. Guard it, for others may come for it.', shown: null, again: true, upTo: 4, when: ({ taming: t }) => t.asleep && t.fed, done: until(TAME) },
  { id: 'tame-likes', quest: TAME, words: 'Tap Sense and point at it', more: 'Its card says what it likes best to eat, how many of your stings put it to sleep, and how much food it takes.', shown: 'sense', again: true, upTo: 4, when: ({ taming: t, had }) => t.awake && !had.includes('likes'), done: ({ had }) => had.includes('likes') },
  { id: 'tame-pack-leaves', quest: TAME, words: 'Collect dead leaves for it first, before you sting it', more: 'A worm eats dead leaves, bark and twigs, one at a time, and no meat. Without food it wakes up again and is still wild.', shown: null, again: true, upTo: 4, when: ({ taming: t, had }) => had.includes('likes') && !had.includes('knocked') && !t.food && t.awake && t.leaves, done: ({ taming: t }) => t.food },
  { id: 'tame-pack', quest: TAME, words: 'Get food for it first, before you sting it', more: 'Meat is best: cut some off a dead insect and tap Carry or Collect. Honeydew in your reserve works too. Without food it wakes up again and is still wild.', shown: null, again: true, upTo: 4, when: ({ taming: t, had }) => had.includes('likes') && !had.includes('knocked') && !t.food && !t.leaves, done: ({ taming: t }) => t.food },
  { id: 'tame-sting', quest: TAME, words: 'Now sting it until it falls asleep. Don’t bite', more: 'A sting hardly hurts it, a bite does. A spider fights back and a worm throws itself about, so take somebody along: Knock out on the wheel has your guardians help, and they stop when it sleeps.', shown: null, again: true, upTo: 4, when: ({ taming: t }) => t.awake && t.food, done: ({ taming: t }) => t.asleep },
  { id: 'tame-find', quest: TAME, words: 'Look for a spider or worm that isn’t too strong', more: 'The trail leads to one when there is one near. Some spiders live in webs, others hunt on the ground. Worms come up at night and in the rain. Flies and beetles you feed while they’re awake, and aphids you stroke.', shown: null, again: true, upTo: 4, when: ({ taming: t, foe }) => !t.awake && !t.asleep && !foe, done: ({ taming: t }) => t.awake || t.asleep },

  { id: 'silk-look', quest: SILK, words: 'Point at the web and tap its name under the crosshair', more: 'Struggle pulls you free but shakes the web. Biting a thread is slow, and much quieter.', shown: null, again: true, when: ({ foe }) => !foe, done: until(SILK) },

  // Tips. A fight doesn’t wait.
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

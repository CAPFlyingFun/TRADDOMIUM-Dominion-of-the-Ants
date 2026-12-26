/**
 * THE TUTORIAL: one small thing at a time, when it is of use, and learned by doing it. This is the list of them, in the
 * order they come. `Lessons.ts` goes through it and `controls/LessonCard.ts` shows the one that is on.
 *
 * TO TEACH SOMETHING NEW, add it to the list, wherever it fits: an id that is never used for anything else, a few words, the
 * part of the screen it is about, when it makes sense, and what shows that she can do it. Whoever has been through the rest
 * is then taught only that.
 *
 * Pure.
 */
import type { Repose } from '../ants/repose';

/** How things stand, and all she has done since the lesson came on. */
export interface Doing {
  /** Seconds it has been up. */
  readonly seconds: number;
  /** How far round she has looked, radians, and how far she has walked, cm. */
  readonly turned: number;
  readonly walked: number;
  /** She has had something where it lies, or out of her second stomach. */
  readonly drank: boolean;
  readonly ate: boolean;
  readonly fromFlask: boolean;
  /** What a press of the button by her mouth would do now, and whether that is there before her or in her second stomach. */
  readonly mouth: 'eat' | 'drink' | null;
  readonly mouthFrom: 'here' | 'flask';
  /** What there is in her second stomach, 0..1. */
  readonly flask: number;
  /** Something she can lift lies before her, or she has it. */
  readonly inReach: boolean;
  readonly carries: boolean;
  /** 0..1 */
  readonly stamina: number;
  readonly repose: Repose;
  /** She is outside the nest, a trail leads somewhere, what she is to climb is near, and she is on something steep. */
  readonly outside: boolean;
  readonly trail: boolean;
  readonly byClimb: boolean;
  readonly steep: boolean;
  readonly canFly: boolean;
  readonly flying: boolean;
}

/** What a lesson points at: the glass itself, a control of the layout by its id, or a bar. */
export type Shown = 'look' | 'stick' | 'eat' | 'grab' | 'rest' | 'fly' | 'needs' | 'flask' | 'aim' | null;

export interface Lesson {
  readonly id: string;
  readonly title: string;
  readonly words: string;
  readonly shown: Shown;
  /** It makes sense now. While it doesn't it waits, and others go first. */
  readonly when: (now: Doing) => boolean;
  /** She has done it. Null: there is only something to read, and she says so herself. */
  readonly done: ((now: Doing) => boolean) | null;
  /** Lessons that have to be learned before it comes. */
  readonly after: readonly string[];
}

const always = (): boolean => true;

export const LESSONS: readonly Lesson[] = Object.freeze([
  {
    id: 'look', title: 'Look around', words: 'Slide your thumb anywhere on the right side of the screen.', shown: 'look',
    when: always, done: ({ turned }) => turned > 1.2, after: [],
  },
  {
    id: 'walk', title: 'Walk', words: 'Push the joystick. The farther you push, the faster she goes.', shown: 'stick',
    when: ({ flying }) => !flying, done: ({ walked }) => walked > 4, after: ['look'],
  },
  {
    id: 'trail', title: 'Follow a trail', words: 'Ants find their way by scent. Each color leads to one of your quests, and the compass says how far it is.', shown: 'aim',
    when: ({ trail }) => trail, done: ({ walked }) => walked > 25, after: ['walk'],
  },
  {
    id: 'needs', title: 'Food and water', words: 'Both run down all the time, even while you stand still. Below a third you stop healing and growing. At zero you lose health.', shown: 'needs',
    when: always, done: null, after: ['walk'],
  },
  {
    id: 'drink', title: 'Drink', words: 'You’re at water. Hold Drink until you’ve had enough.', shown: 'eat',
    when: ({ mouth, mouthFrom }) => mouth === 'drink' && mouthFrom === 'here', done: ({ drank }) => drank, after: ['walk'],
  },
  {
    id: 'eat', title: 'Eat', words: 'You’re at something sweet. Hold Eat until you’ve had enough.', shown: 'eat',
    when: ({ mouth, mouthFrom }) => mouth === 'eat' && mouthFrom === 'here', done: ({ ate }) => ate, after: ['walk'],
  },
  {
    id: 'flask', title: 'Your second stomach', words: 'What you can’t hold goes into the flask. It is never used by itself: away from food, tap Eat or Drink to take some out.', shown: 'flask',
    when: ({ flask }) => flask > 0.02, done: null, after: ['needs'],
  },
  {
    id: 'grab', title: 'Carry', words: 'Tap Grab to pick this up. Tap Drop to put it down again. Seeds go to the food store in your nest.', shown: 'grab',
    when: ({ inReach, carries }) => inReach || carries, done: ({ carries }) => carries, after: ['walk'],
  },
  {
    id: 'climb', title: 'Climb', words: 'Walk straight at a stem, a rock or a wall. Ants can climb almost anything, even upside down.', shown: 'stick',
    when: ({ byClimb, outside, steep }) => outside && (byClimb || steep), done: ({ steep, seconds }) => steep && seconds > 1.5, after: ['walk'],
  },
  {
    id: 'rest', title: 'Rest', words: 'Tap Rest to lie down. Your stamina comes back three times as fast, and you heal a little faster.', shown: 'rest',
    when: ({ stamina, flying }) => stamina < 0.6 && !flying, done: ({ repose }) => repose !== 'up', after: ['needs'],
  },
  {
    id: 'sleep', title: 'Sleep', words: 'Tap once more to sleep: five times as fast, and you heal faster still. Walk, or tap Get up, to wake.', shown: 'rest',
    when: ({ repose }) => repose !== 'up', done: ({ repose }) => repose === 'sleep', after: ['needs'],
  },
  {
    id: 'fly', title: 'Your wings are ready', words: 'Tap Fly to take off. Hold Up to climb and Down to sink, and tap Land to come down.', shown: 'fly',
    when: ({ canFly }) => canFly, done: ({ flying }) => flying, after: ['needs'],
  },
] satisfies readonly Lesson[]);

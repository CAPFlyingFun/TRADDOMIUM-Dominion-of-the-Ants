/**
 * HOW THE ANTS FEEL. Every time, rate and share the movement code uses, in one
 * place. Speeds and sizes are not here: those are world settings
 * (`game/settings.ts`) and the rows of `kinds.ts`.
 *
 * "L" below is her own body length, so a big ant and a small one move alike.
 *
 * Pure.
 */

// ── Stamina. What running costs and how it comes back is in `data/stats.json`. ──

/** Out of breath, and when cruise control saves it, she goes at the fastest pace that is no more than this share of the speed at which her breath neither comes nor goes. */
export const EASY = 0.75;
/**
 * CRUISE CONTROL MINDS HER BREATH (`controls/cruise.ts`). Down to `low` of it, she goes on at the easy pace until `back` of it is there. They are far apart, or she would
 * change every few steps. Then she is given a whole pace more every `up` s, until she is at the one that was picked.
 */
export const CRUISE = Object.freeze({ low: 0.15, back: 0.6, up: 1.5 });

/** Level flight on a full bar, s: at 70 cm/s that is about one territory across. */
export const FLY_SECONDS = 150;
/** Climbing in the air costs this many times level flight. */
export const CLIMB_COST = 2.5;

// ── On foot ────────────────────────────────────────────────────────────────

/** Time constants, s: getting up to speed, and stopping. Three of them is "there". */
export const START_EASE = 0.045;
export const STOP_EASE = 0.035;
/** How briskly she turns toward the stick, per second, and the least it ever turns, rad/s. A young one is up to twice as nimble (`data/growth.json`), and so in the air. */
export const TURN_EASE = 18;
export const TURN_LEAST = 4;
/** Swimming speed against walking. */
export const SWIM_SHARE = 0.25;
/** How deep she sits in water, and wades before she floats, L. */
export const WADE = 0.08;
/** The most a rising wave (or being put under water) lifts her, cm/s. */
export const FLOAT_RISE = 80;
/** Where a wave slides away from under her she goes down with it, no faster than this, cm/s, as long as the ground is this near, cm. */
export const FLOAT_SINK = 15;
export const SINK_REACH = 3;
/** Walking into something within this of head-on climbs it; more glancing than that, she goes round. Cosine. */
export const CLIMB_AIM = 0.55;
/** Time constant and top rate of her body turning onto a new surface, s and rad/s. */
export const UP_EASE = 0.055;
export const UP_RATE = 16;
/**
 * Going round an outside bend faster than her body can turn, she is held back
 * once it trails the surface by the first of these, until it trails by less
 * than the second. rad. On a stem she is held to a slower rate and until she
 * sits square on it, or she would whirl round it. rad and rad/s.
 */
export const BEND_HOLD = 1.65;
export const BEND_FREE = 1.2;
export const STEM_FREE = 0.3;
export const STEM_RATE = 8;
/** A stem at least this sharply round (rad of turn per L walked round it) guides her along itself, this briskly, per second. */
export const GUIDES = 2;
export const GUIDE_EASE = 12;

// ── The hop ────────────────────────────────────────────────────────────────
// Fire ants don't jump, so this is a game's hop and a small one. How high, how
// long and how far are world settings (`settings.ts`); the rest is here.

/** Standing on something at least this level (the up of its normal), a hop goes straight up. On anything steeper she lets go and drops. */
export const HOP_FLOOR = 0.55;
/** Letting go of a stem, a wall or the underside of a leaf, she pushes off this hard, L per second. */
export const LET_GO = 29;
/** What a hop takes from the bar, and the least time between two, s. While she is up it goes on costing what the run she came off cost. */
export const HOP_COST = 0.05;
export const HOP_GAP = 0.12;

// ── In the air ─────────────────────────────────────────────────────────────

/** Shares of `flightSpeed`: the quickest climb and sink the lift control asks for. */
export const CLIMB_SHARE = 0.45;
export const SINK_SHARE = 0.9;
/** Shares of `flightSpeed` on an empty bar: how fast she still flies, and how fast she comes down. */
export const GLIDE_SHARE = 0.55;
export const GLIDE_SINK = 0.25;
/** The dive limit against `flightSpeed`. The host allows this much (`topSpeedOf` in kinds.ts). */
export const DIVE_SHARE = 1.35;
/** Time constants, s: answering the stick, slowing with hands off, answering the lift, and answering it from a tilted phone. */
export const AIR_EASE = 0.4;
export const COAST_EASE = 0.7;
export const LIFT_EASE = 0.22;
export const YOKE_EASE = 0.09;
/** For this long after take-off she pushes away from what she stood on, at this share of `flightSpeed`, and can't land. */
export const LEAVE_SECONDS = 0.5;
export const LEAVE_SHARE = 0.3;
/** Touching something slower than this share of `flightSpeed` lands her. */
export const LAND_SHARE = 0.6;
/** Touching something faster than that while pressing onto it: braking, per second. */
export const SKID_BRAKE = 8;
/** Turning in the air, per second; the lean into a turn and the nose down to speed up, rad. */
export const AIR_TURN = 5;
export const BANK = Math.PI / 6;
export const NOSE = 0.4;
/** Her body following all that: time constant s, top rate rad/s. */
export const AIR_POSE_EASE = 0.12;
export const AIR_POSE_RATE = 9;

/**
 * EVERY NUMBER JOSHUA MAY WANT TO CHANGE, in one place.
 *
 * Three layers, each overriding the one before:
 *   1. the defaults below
 *   2. the world's own settings, chosen when a world or room is created
 *   3. the test panel, live, while we tune
 *
 * Online, the ROOM's settings are sent to every phone when it joins
 * (`net/protocol.ts`, `welcome`). The host checks movement against the same
 * numbers, so nobody can run faster than the room allows.
 *
 * Game code never writes one of these numbers itself. It is handed a
 * `WorldSettings` and reads it fresh, because the test panel can change it.
 *
 * Pure: no three, no DOM. The server runs this file too.
 */

import abilities from './data/abilities.json';
import creatures from './data/creatures.json';
import merit from './data/merit.json';

export interface WorldSettings {
  /** The worker's four slower speeds, cm/s (`ants/paces.ts`). The other ants' follow from hers. */
  readonly creepSpeed: number;
  readonly forageSpeed: number;
  readonly scoutSpeed: number;
  readonly marchSpeed: number;
  /** Top speed on foot, which is Rush, cm/s: the worker's, the soldier's and the flyer's. */
  readonly sprintSpeed: number;
  readonly soldierSpeed: number;
  readonly flyerSpeed: number;
  /** Her breath on her feet (`ants/stamina.ts`): at which percentage of her top speed it neither comes nor goes, and how fast it comes and goes, against `data/stats.json`. */
  readonly staminaNeutral: number;
  readonly staminaRecovery: number;
  readonly staminaDrain: number;
  /** The flyer's top speed in the air, cm/s. A real winged fire ant cruises near 70. */
  readonly flightSpeed: number;
  /** How high each ant's hop goes, in her own body lengths above what she hops from. Fire ants aren't jumpers: 2 at the very most. */
  readonly hopWorker: number;
  readonly hopSoldier: number;
  readonly hopFlyer: number;
  /** Seconds a hop takes to its top, and back down to the height it began at. After that she simply falls. */
  readonly hopUp: number;
  readonly hopDown: number;
  /** The farthest a hop carries her along, body lengths, however fast she was running. */
  readonly hopReach: number;
  /** What falling is worked out from (`ants/aero.ts`): each ant's weight at life size, mg, and her drag against what her outline gives. */
  readonly massWorker: number;
  readonly massSoldier: number;
  readonly massFlyer: number;
  readonly dragWorker: number;
  readonly dragSoldier: number;
  readonly dragFlyer: number;
  /** How thick the air is at the shore, kg/m³. Real warm air is 1.2. */
  readonly airDensity: number;
  /** 1 is life size. A dial for feel, not a plan to leave true scale. */
  readonly antSize: number;
  /** Which of the three designs (`nest/plan.ts`) the home nest is built to: 1 winding, 2 branches, 3 a ring. */
  readonly nestDesign: number;
  /** World ants a busy territory is filled up to. Players there take places first. */
  readonly territoryPopulation: number;
  /** Most ants of every sort (world ants, helpers, players) in one territory. */
  readonly territoryMaxAnts: number;
  /** Most ants awake in the whole world at once. */
  readonly worldMaxAnts: number;
  readonly maxPlayers: number;
  readonly maxGroup: number;
  /** Colony helpers one player may have. They are never removed to make room for players. */
  readonly helpersPerPlayer: number;
  /** Real minutes in one game day, light and dark together. */
  readonly dayMinutes: number;
  readonly questGrowth: number;
  readonly respawnProtectionMinutes: number;
  /** Wandering waystones in each grid square. */
  readonly waystonesPerSquare: number;
  /** A bitten worm (`fight/`), each against how it was made: how soon it goes from one thing to the next, how fast it writhes, gets away and digs. */
  readonly wormReaction: number;
  readonly wormWrithing: number;
  readonly wormEscape: number;
  readonly wormDigging: number;
  /** Holding on to an animal (`fight/grip.ts`): how long jaws hold, against `GRIP`, what that takes of her stamina, against the table (`data/abilities.json`), and how long the button has to be held for it, s. */
  readonly gripStrength: number;
  readonly gripStamina: number;
  readonly gripTime: number;
  /** 1 or 0: whether what no real ant can do is allowed in this world (`abilities/`). For private servers one day (Joshua, 2026-12-26). There is nothing of the kind in the game yet. */
  readonly fantasyAbilities: number;
  /** Who goes with a young one (`guard/`): so many workers and soldiers, until this stage (its number, a hatchling's being 0), and minutes she plays until one who was lost is replaced, 0 being never. */
  readonly guardWorkers: number;
  readonly guardMajors: number;
  readonly guardUntil: number;
  readonly guardReplaced: number;
  /** 1 or 0: whether they gather food and water near her while she needs no help (Joshua, 2026-12-28). */
  readonly guardGathers: number;
  /** Animals she has won over (`tame/`): how many of hers come along with a player at once, and how many of those fight. */
  readonly companions: number;
  readonly companionsFight: number;
  /** Putting animals to sleep and winning them over that way (`knock/`): how strong her venom is against the table, how fast torpor fades, how fast one is won over, and the levels on top for a perfect one, % of its level in the wild. */
  readonly knockPower: number;
  readonly knockFade: number;
  /** The same while it sleeps, and how much a dose of the sedative puts back. */
  readonly sleepFade: number;
  readonly sedative: number;
  readonly tameSpeed: number;
  /** Times as much comes off how well it goes when it is hurt, or fed what it hardly likes. */
  readonly tameLoss: number;
  readonly tameBonus: number;
  readonly tameLevels: number;
  /** In a room (`knock/claim.ts`): minutes until one that is tamed and that nobody has claimed is wild again, and seconds for which one player after another is asked first. */
  readonly claimTime: number;
  readonly claimFirst: number;
  readonly tameXp: number;
  /** What everybody lifts, and what everybody has room for in an inventory, ants and the animals that are theirs alike, against the tables (Joshua, 2026-12-30: “Inventory and carrying multipliers”). */
  readonly carryTimes: number;
  readonly packTimes: number;
  /** XP from fights (`merit/`), % of what an animal is worth: for one she brought down herself, for biting beside others, for holding it while others bite, for helping them, for calling or doing only a little, and for one that others brought down by themselves. And minutes until calling pays again. */
  readonly xpOwn: number;
  readonly xpBeside: number;
  readonly xpHeld: number;
  readonly xpHelped: number;
  readonly xpCalled: number;
  readonly xpOthers: number;
  readonly xpCalledEvery: number;
  /** And how many of each go about their business in a nest (`colony/`). */
  readonly colonyWorkers: number;
  readonly colonyMajors: number;
  /**
   * The wild ones (`wild/`): their lowest and highest level, and how all between are spread: 1 the high ones rare, and less so in harder regions, 2 all alike everywhere, 3 the low ones rare everywhere.
   * How many there are, against what lives there to begin with (`wildlife/`): all of them, and each kind besides. And how long it takes until somebody new comes for one that was brought down, against what its kind needs (`data/creatures.json`).
   */
  readonly wildLowest: number;
  readonly wildHighest: number;
  readonly wildSpread: number;
  readonly wildMany: number;
  /** Three things a world can set, each by itself (Joshua, 2026-12-28): how many animals there are at all (`wildMany`), how many of those that hunt, and how likely any of them is to begin a fight (`aggression` in `data/habits.json`). What they eat that can't defend itself, flies and aphids, they take whatever that says. */
  readonly wildPredators: number;
  readonly wildAggression: number;
  readonly wildAphids: number;
  readonly wildWorms: number;
  readonly wildFlies: number;
  readonly wildSpiders: number;
  readonly wildBeetles: number;
  readonly wildWolves: number;
  readonly wildCanes: number;
  readonly wildMimics: number;
  readonly wildWidows: number;
  readonly wildOrbs: number;
  readonly wildCellars: number;
  readonly wildGrass: number;
  readonly wildWait: number;
  /**
   * 1 or 0, for custom rooms and private servers one day (Joshua, 2026-12-26). `requireTutorial`: whoever is new hatches in the
   * tutorial anthill (`school/`); without it she begins outside, a hatchling all the same. `allowSkipping`: she may go out before
   * she has learned it all, and then gets nothing for it. The standard game has the first and not the second.
   */
  readonly requireTutorial: number;
  readonly allowSkipping: number;
  /**
   * 1 or 0: does what somebody weighs, or how long she is, count when an animal carries her, drags her or has her on its back (`control/hold.ts`, which alone asks this)? Off for now (Joshua, 2027-01-01: “temporarily disable enforcement of the new weight
   * restrictions and weight-based speed penalties”). The shares and limits behind it, in `data/hold.json` and `fits` in `data/ride.json`, are there to be tried and are NOT approved balance. It stands on no page of the settings.
   */
  readonly transportWeights: number;
}

export type SettingId = keyof WorldSettings;

/** Where a setting is listed. Those of a fight, of the XP from it, of guardians, of her breath and of the tutorial are on the DEV page, and what is carried how is on none. */
export type SettingGroup = 'speed' | 'hop' | 'fall' | 'world' | 'wild' | 'fight' | 'merit' | 'guard' | 'tame' | 'stamina' | 'tutorial' | 'transport';

export interface SettingSpec {
  readonly id: SettingId;
  readonly group: SettingGroup;
  readonly label: string;
  readonly unit: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** False: the number is recorded, but nothing in the game reads it yet, and the panel says so. */
  readonly live: boolean;
}

const spec = (
  group: SettingGroup, id: SettingId, label: string, unit: string, value: number, min: number, max: number, step: number, live: boolean,
): SettingSpec => Object.freeze({ group, id, label, unit, value, min, max, step, live });

export const SETTING_SPECS: readonly SettingSpec[] = Object.freeze([
  spec('speed', 'creepSpeed', 'Worker: Creep', 'cm/s', 0.5, 0.1, 5, 0.1, true),
  spec('speed', 'forageSpeed', 'Worker: Forage', 'cm/s', 2, 0.5, 10, 0.5, true),
  spec('speed', 'scoutSpeed', 'Worker: Scout', 'cm/s', 5, 1, 20, 0.5, true),
  spec('speed', 'marchSpeed', 'Worker: March', 'cm/s', 10, 1, 40, 0.5, true),
  spec('speed', 'sprintSpeed', 'Worker top speed (Rush)', 'cm/s', 16, 1, 100, 1, true),
  spec('speed', 'soldierSpeed', 'Soldier top speed (Rush)', 'cm/s', 12.8, 1, 100, 0.2, true),
  spec('speed', 'flyerSpeed', 'Flyer top speed on foot (Rush)', 'cm/s', 11.2, 1, 100, 0.2, true),
  spec('speed', 'flightSpeed', 'Flying speed', 'cm/s', 70, 5, 300, 5, true),
  spec('hop', 'hopWorker', 'Worker hop height', '× her length', 1.5, 0.5, 2, 0.1, true),
  spec('hop', 'hopSoldier', 'Soldier hop height', '× her length', 1.5, 0.5, 2, 0.1, true),
  spec('hop', 'hopFlyer', 'Flyer hop height', '× her length', 1.5, 0.5, 2, 0.1, true),
  spec('hop', 'hopUp', 'Hop: time going up', 's', 0.18, 0.05, 0.5, 0.01, true),
  spec('hop', 'hopDown', 'Hop: time coming down', 's', 0.35, 0.1, 1.2, 0.01, true),
  spec('hop', 'hopReach', 'Hop: farthest it carries her', '× her length', 12, 4, 40, 1, true),
  spec('fall', 'massWorker', 'Worker weight', 'mg', 1.8, 0.5, 6, 0.1, true),
  spec('fall', 'massSoldier', 'Soldier weight', 'mg', 4.4, 1, 12, 0.1, true),
  spec('fall', 'massFlyer', 'Flyer weight', 'mg', 14, 4, 30, 0.5, true),
  spec('fall', 'dragWorker', 'Worker air drag', '×', 1, 0.3, 4, 0.1, true),
  spec('fall', 'dragSoldier', 'Soldier air drag', '×', 1, 0.3, 4, 0.1, true),
  spec('fall', 'dragFlyer', 'Flyer air drag, wings folded', '×', 1, 0.3, 4, 0.1, true),
  spec('fall', 'airDensity', 'Air thickness', 'kg/m³', 1.2, 0.4, 5, 0.1, true),
  spec('world', 'antSize', 'Ant size', '×', 1, 0.5, 4, 0.1, true),
  spec('world', 'nestDesign', 'Home nest: 1 winding, 2 branches, 3 ring', '', 1, 1, 3, 1, true),
  spec('world', 'territoryPopulation', 'World ants per busy territory', 'ants', 60, 0, 300, 5, false),
  spec('world', 'territoryMaxAnts', 'Most ants in one territory', 'ants', 120, 1, 600, 10, false),
  spec('world', 'worldMaxAnts', 'Most ants awake in the world', 'ants', 400, 1, 2000, 50, false),
  spec('world', 'maxPlayers', 'Players per world', 'players', 16, 1, 64, 1, true),
  spec('world', 'maxGroup', 'Group size', 'players', 10, 1, 32, 1, false),
  spec('world', 'helpersPerPlayer', 'Helpers per player', 'ants', 6, 0, 50, 1, false),
  spec('world', 'dayMinutes', 'Day and night length', 'min', 180, 2, 1440, 5, true),
  spec('world', 'questGrowth', 'Growth from quests', '×', 3, 0, 20, 0.5, false),
  spec('world', 'respawnProtectionMinutes', 'Protection after respawning', 'min', 10, 0, 60, 1, false),
  spec('world', 'fantasyAbilities', 'Fantasy abilities', '', 1, 0, 1, 1, false),
  spec('world', 'waystonesPerSquare', 'Wandering waystones per square', '', 3, 0, 20, 1, false),
  // Joshua, 2026-12-26: 60 % slower than it was made, so that one can see what goes on and stay on it. They are on the DEV page.
  spec('stamina', 'staminaNeutral', 'Stamina: holds steady at this share of top speed', '%', 50, 10, 90, 5, true),
  spec('stamina', 'staminaRecovery', 'Stamina: recovery', '×', 1, 0, 5, 0.1, true),
  spec('stamina', 'staminaDrain', 'Stamina: drain', '×', 1, 0, 5, 0.1, true),
  spec('fight', 'wormReaction', 'Worm: reactions', '×', 0.4, 0.1, 2, 0.05, true),
  spec('fight', 'wormWrithing', 'Worm: writhing', '×', 0.4, 0.1, 2, 0.05, true),
  spec('fight', 'wormEscape', 'Worm: escape speed', '×', 0.4, 0.1, 2, 0.05, true),
  spec('fight', 'wormDigging', 'Worm: digging speed', '×', 0.4, 0.1, 2, 0.05, true),
  spec('fight', 'gripStrength', 'Holding on: strength', '×', 1, 0.2, 4, 0.1, true),
  spec('fight', 'gripStamina', 'Holding on: stamina cost', '×', 1, 0, 4, 0.1, true),
  spec('fight', 'gripTime', 'Holding on: time to take hold', 's', abilities.grip.hold, 0.2, 4, 0.1, true),
  // Joshua, 2026-12-26: XP for taking part, and not for the last blow.
  spec('merit', 'xpOwn', 'Brought it down herself', '%', merit.percent.own, 0, 200, 5, true),
  spec('merit', 'xpBeside', 'Fought beside others', '%', merit.percent.beside, 0, 200, 5, true),
  spec('merit', 'xpHeld', 'Held it while others bit', '%', merit.percent.held, 0, 200, 5, true),
  // Nothing in the game can help anybody in a fight yet.
  spec('merit', 'xpHelped', 'Helped those who fought', '%', merit.percent.helped, 0, 200, 5, false),
  spec('merit', 'xpCalled', 'Only called, or did a little, and stayed near', '%', merit.percent.called, 0, 200, 5, true),
  spec('merit', 'xpOthers', 'Others did it all without her', '%', merit.percent.others, 0, 200, 5, true),
  spec('merit', 'xpCalledEvery', 'Only calling pays once in', 'min', merit.calledEvery, 0, 120, 1, true),
  // Joshua, 2026-12-26: two workers and a major until Sub-adult, and eight and four at home. On the DEV page as well.
  spec('guard', 'guardWorkers', 'Guardians: Workers', 'ants', 2, 0, 4, 1, true),
  spec('guard', 'guardMajors', 'Guardians: Majors', 'ants', 1, 0, 3, 1, true),
  spec('guard', 'guardUntil', 'They leave at stage: 2 Adolescent, 3 Sub-adult, 4 Adult', '', 3, 2, 4, 1, true),
  spec('guard', 'guardReplaced', 'A lost one is replaced after (0: never)', 'min', 10, 0, 60, 1, true),
  spec('guard', 'guardGathers', 'Guardians gather nearby while she needs no help', '', 1, 0, 1, 1, true),
  spec('guard', 'colonyWorkers', 'Colony: Workers', 'ants', 8, 0, 8, 1, true),
  spec('guard', 'colonyMajors', 'Colony: Majors', 'ants', 4, 0, 4, 1, true),
  // Joshua and ChatGPT, 2026-12-28: "Make active combat companion limits configurable by world/server." And 2026-12-30: "Move appropriate DEV settings into configurable solo world and private server settings".
  spec('tame', 'knockPower', 'Knockouts: how strong venom is', '×', 1, 0.1, 10, 0.1, true),
  spec('tame', 'knockFade', 'Torpor: how fast it fades while awake', '×', 1, 0, 5, 0.1, true),
  spec('tame', 'sleepFade', 'Torpor: how fast it fades asleep', '×', 1, 0, 5, 0.1, true),
  spec('tame', 'sedative', 'Sedation: how much one dose puts back', '×', 1, 0, 5, 0.1, true),
  spec('tame', 'tameSpeed', 'Taming speed', '×', 1, 0.1, 20, 0.1, true),
  spec('tame', 'tameLoss', 'Taming effectiveness: how much mistakes cost', '×', 1, 0, 5, 0.1, true),
  spec('tame', 'tameBonus', 'Taming: bonus levels when it goes perfectly', '%', 50, 0, 200, 5, true),
  // Joshua and ChatGPT, 2026-12-31: "Make the claim timer and priority periods configurable in World Settings."
  spec('tame', 'claimTime', 'Online: time to claim a tamed creature', 'min', 5, 1, 60, 1, true),
  spec('tame', 'claimFirst', 'Online: time for whoever fed it first to claim it', 's', 30, 0, 300, 5, true),
  spec('tame', 'tameLevels', 'Companions: levels they can gain with you', '', 50, 0, 150, 5, true),
  spec('tame', 'tameXp', 'Companions: XP from fights beside you', '×', 1, 0, 20, 0.1, true),
  spec('tame', 'companions', 'Companions that come along', 'animals', 2, 0, 6, 1, true),
  spec('tame', 'companionsFight', 'Companions that fight', 'animals', 1, 0, 6, 1, true),
  // Joshua, 2026-12-30: "Inventory and carrying multipliers".
  spec('tame', 'carryTimes', 'Carrying: how much ants and creatures lift', '×', 1, 0.25, 5, 0.25, true),
  spec('tame', 'packTimes', 'Inventory: how much ants and creatures have room for', '×', 1, 0.25, 5, 0.25, true),
  // Joshua and ChatGPT, 2026-12-28: every wild animal has a level, the high ones rare. A new kind gets a line of its own beside the others.
  spec('wild', 'wildLowest', 'Lowest wild level', '', creatures.world.lowest, 1, 150, 1, true),
  spec('wild', 'wildHighest', 'Highest wild level', '', creatures.world.highest, 1, 150, 1, true),
  spec('wild', 'wildSpread', 'Levels: 1 by region, high ones rare, 2 all alike, 3 low ones rare', '', creatures.world.spread, 1, 3, 1, true),
  spec('wild', 'wildMany', 'Wildlife density: how many animals there are', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildPredators', 'Predator density: how many of them hunt', '×', creatures.world.predators, 0, 10, 0.5, true),
  spec('wild', 'wildAggression', 'Aggression: how likely one is to start a fight', '×', creatures.world.aggression, 0, 3, 0.1, true),
  spec('wild', 'wildAphids', 'How many aphids', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildWorms', 'How many earthworms', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildFlies', 'How many flies', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildSpiders', 'How many jumping spiders', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildBeetles', 'How many stag beetles', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildWolves', 'How many wolf spiders', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildCanes', 'How many cane spiders', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildMimics', 'How many ant mimics', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildWidows', 'How many black widows', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildOrbs', 'How many orb weavers', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildCellars', 'How many cellar spiders', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildGrass', 'How many grass spiders', '×', creatures.world.many, 0, 2, 0.1, true),
  spec('wild', 'wildWait', 'Respawn time', '×', creatures.world.wait, 0.1, 10, 0.1, true),
  spec('tutorial', 'requireTutorial', 'Require tutorial', '', 1, 0, 1, 1, true),
  spec('tutorial', 'allowSkipping', 'Allow skipping the tutorial', '', 0, 0, 1, 1, true),
  spec('transport', 'transportWeights', 'Carry, drag and ride: weight counts', '', 0, 0, 1, 1, true),
]);

/**
 * HOW MUCH OF A PICTURE IS DRAWN, by how far a place is from her, cm. Joshua's numbers: each is the last centimetre of
 * its level, and one further on the next has taken over. Nothing is ever drawn finer than the size chosen in the settings.
 */
export const TEXTURE_LEVELS = Object.freeze({
  /** 2048 pixels. */
  max: 5,
  /** 1024. */
  high: 8,
  /** 512. */
  medium: 10,
  /** 256. */
  low: 12,
  /** 128. */
  ultraLow: 20,
  /** No picture: the ground's and the plants' own grain, as in 'Original', in the picture's colours. Beyond it, plain colours. */
  plain: 50,
  /** From where the pictures, and then the grain, begin to thin out: gone all at once they would leave a ring round her. */
  picturesThin: 13,
  plainThins: 34,
});

/**
 * HOW MUCH THE GROUND'S SHADER WORKS OUT FOR A DOT, by how far it is from her, cm (`ground/paintFast.ts`). Each is the last
 * centimetre of its sort, and the next fades in over the quarter after it. How much of all this is really used, and of
 * the textures' distances above, each player sets herself (`ground/reach.ts`).
 */
export const MATERIAL_LEVELS = Object.freeze({
  /** Everything there is. */
  full: 5,
  /** Sorts of ground meet in a narrower line, and the smallest grains are gone. */
  blended: 12,
  /** One look at each picture, which no longer catches the light by itself, and softer shadows by fewer looks. */
  sampled: 20,
  /** No pictures: only the crumbs of the ground. Beyond it, plain colours. */
  grain: 50,
});

/**
 * HOW MUCH OF THE SEA IS DRAWN, by how far it is from the eye, cm: where each thing begins to thin out and where it is
 * gone. Joshua's idea and his numbers: far off only its colour, nearer the ripples, then foam and waves.
 */
export const SEA_LEVELS = Object.freeze({
  /** The four sizes of ripple: 8.65 m, 2.3 m, 1 m and 45 cm of water to a picture. Past the first of them no picture is read. */
  ripples: Object.freeze([[750, 1000], [500, 750], [250, 500], [50, 250]] as const),
  shoreFoam: Object.freeze([100, 500] as const),
  openFoam: Object.freeze([350, 1000] as const),
  /** The line on the water's very edge. It costs next to nothing, and it is how one sees from afar where the sea begins. */
  edgeLine: Object.freeze([3500, 7000] as const),
  /** How far the waves stand up, by the water setting (`graphics.ts`). */
  waves: Object.freeze({ low: [250, 625], medium: [500, 1250], high: [1250, 3000] } as const),
});

/**
 * THE SEA AS A MIRROR (Joshua, 2026-12-29: "our ocean doesn't look as good as this water with reflections"; `mirror` in
 * `engine/sea/waterLook.ts`). `straight`: the share that is mirror looking straight down on it, and `most` the share
 * looking along it: less than all, or the far sea is the sky's own colour and there is no horizon. `bend`: how much
 * ripples and waves bend it, as a share of how much they tilt the light. `lift`: far water is never flat, so it throws
 * back the sky from higher up than the glow on the horizon, by this much of a length of one. With `most` at 0.62 and
 * `lift` at 0.1 a sea at sunrise was all pale sky and no longer blue: half, and from higher up, keeps it the sea's colour. `smear`: how far a slope of one toward the eye
 * pushes the land's picture up or down, as a share of its height. `soft`: how soft that picture is read, in halvings.
 *
 * The land's picture (`engine/sea/LandMirror.ts`) is `wide` dots across at the most and drawn for every `every`th
 * frame; the eye's twin keeps `least` cm under the water, and sees `room` more to every side than the eye, as a share,
 * for what a wave bends in from past the edge and for what she has turned to since it was drawn. While some sea is in
 * sight that is asked anew every `asked` frames, and every `askedDry` while none is.
 */
export const SEA_MIRROR = Object.freeze({ straight: 0.08, most: 0.5, bend: 0.6, lift: 0.25, smear: 0.12, soft: 1.5, wide: 480, every: 2, asked: 10, askedDry: 3, least: 2, room: 0.12 });
/** The sky is painted flat for it every so many frames: clouds drift slowly. */
export const SKY_MIRROR_EVERY = 6;

/** Grains and crumbs too low to climb are drawn to this many of her own lengths, or less with less foliage (`graphics.ts`). Joshua's idea. What she can climb is drawn as far as ever. */
export const LOOSE_LENGTHS = 20;

/** THE WET SAND ALONG THE SEA, cm above its level: soaked and dark up to `top`, and dry `fade` higher. On the first beach a centimetre up is a dozen along. */
export const WET_SAND = Object.freeze({ top: 1.4, fade: 1.8 });

/**
 * WET AND SHINY (Settings → Graphics; `ground/wet.ts`, `ground/shine.ts`). Water makes what it lies on darker and smoother, and what is smooth
 * throws the sun back and shows a little of the sky. Heights are cm, against the sea's level or against where the water ends just now.
 *
 * `film`: right behind the water's edge the sand is a mirror: up to `high` over where the water ends, fading over `fade` more, and never higher
 * over the sea than `top` (with `topFade`), which is as far as the tongues of a crest ever get. Seaward it goes on under
 * the water to where the bed is `drowned` deep, since the drawn water sinks below its edge in a trough. `smooths`: so much of the grains' own bumps is under water there, and `darker`: so much of the sand's own colour is left under it.
 * `deepens`: so much of its colour is left to soaked sand beyond what it always had, so that the band along the water is plain to see.
 * `rain`: mm an hour at which the ground is as wet as rain makes it; `rainMost`: how wet that is against wave-wet sand, 0..1, the same as on the
 * island's big sheet (`RAIN_WET_MAX` in `engine/terrain/TerrainView.ts`), or a ring would show where one gives way to the other.
 * `rough`: how dull each is, 0 a mirror and 1 chalk: the film, sand that is only damp, ground the rain has wet, a wet pebble, a wet leaf, a leaf
 * by itself, an insect's shell against what its model says, and a drop of dew.
 * `sky`: how much of the mirrored sky is taken, and `sun`: of the sun's own glint. `leaf`: how much of that a dry green leaf has by itself.
 * `soilSky`: how much of the sky what is only damp or rained on shows, against the film: with all of it brown soil turned purple.
 * `shell`: how much of the sky an insect's shell takes, and how much of that light has the shell's own colour: the sky's blue turned a red ant purple, and an ant's colour says whose she is.
 * `ends`: the mirror on the fine ground fades out over this share of its reach, since the island's sheet beyond has none.
 * `side` and `every`: the sky is kept as a small blurred picture all round, so many dots to a face, painted anew at most every so many seconds.
 */
export const WET = Object.freeze({
  film: Object.freeze({ high: 0.3, fade: 0.8, top: 0.05, topFade: 0.35, drowned: Object.freeze([3, 6] as const), smooths: 0.55, darker: 0.82 }),
  deepens: 0.68,
  rain: 2.5,
  rainMost: 0.7,
  rough: Object.freeze({ film: 0.22, damp: 0.75, rain: 0.64, pebble: 0.3, leaf: 0.3, dryLeaf: 0.55, shell: 0.7, drop: 0.06 }),
  shell: Object.freeze({ sky: 0.6, own: 0.8 }),
  sky: 1,
  soilSky: 0.12,
  sun: 0.5,
  leaf: 0.3,
  ends: Object.freeze([0.55, 0.92] as const),
  side: 64,
  every: 3,
});

/**
 * HOW FAR ROUND HER THE PICTURES HAVE DEPTH, in her own body lengths. Joshua's number: to `whole` they stand up and lean,
 * at `none` they are flat, and in between they lie down bit by bit, or there would be a ring round her.
 */
export const DEPTH_LENGTHS = Object.freeze({ whole: 3, none: 4.5 });

/**
 * THE GROUND ROUND HER, PAINTED ONCE (`ground/Sheets.ts`): `count` square sheets of `side` dots, all with her in the middle.
 * A dot of the first is `finest` cm, of each after it twice as much, and of the very last `last` times the first's. They
 * move up `move` dots at a time. In one frame no more than `dots` dots of what is missing are painted, so she can come down
 * without a hitch; with her down there and nothing to look at yet, `hurry` dots a second, however few frames that is in,
 * and at most `most` in one. A sheet rests while she goes faster over the ground than `fast` of its dots a second. They are painted
 * from `from` cm over the ground down, the widest two from `wide` cm, and looked at from `low[0]` down until she is over `low[1]`: higher up there is more
 * ground close to the eye than they have fine enough. All lie `toEye` of the way from her to the eye. A dot of the ground is painted from
 * `sharper` times its width, and a sheet is looked at `finer` finer (a power of two) than a dot of the picture is, `finerLong` where that is long and thin, or the
 * two blendings together would be soft. `next`: from where on, as a share of its reach, the next one comes in.
 * `brightest` is the brightest colour there is room for, and `gentle` the slope that lies halfway.
 */
export const SHEETS = Object.freeze({ side: 1024, count: 7, finest: 1 / 256, last: 256, move: 48, dots: 200_000, hurry: 12_000_000, most: 900_000, fast: 3100, from: 12, wide: 40, low: Object.freeze([3, 4.5] as const), next: 0.8, toEye: 0.35, sharper: 0.7, finer: 0.6, finerLong: 0.3, brightest: 1.25, gentle: 1.5 });

/** Seconds a big button or a slot is held until it opens what else there is to it: a button its submenu, a slot the tray with all that could lie there (Joshua and ChatGPT, 2026-12-31: “approximately 0.4 seconds”). */
export const HOLD = 0.4;

/**
 * TILTING THE PHONE (`controls/tilt.ts`), degrees at a sensitivity of 100%. In flight, to the `side` and `ahead`: nothing within `still` of level counts and
 * `full` is all there is; `gentle` (above 1) makes the first of it finer. Tipping a phone is harder on the wrists than turning it, so that takes less.
 * `turn` is how fast she then turns, rad/s, and `nod` how far the view goes down with a whole dive and up with a whole climb: height comes slowly, and this is seen at once. On her feet the view turns with the phone, past the first `steady` and
 * by no more than `look`. `ease`: the seconds a shaking hand is evened out over.
 */
export const TILT = Object.freeze({ side: Object.freeze({ still: 3, full: 24, gentle: 1.4 }), ahead: Object.freeze({ still: 2.5, full: 16, gentle: 1.15 }), turn: 1.7, nod: 13, steady: 1.5, look: 25, ease: 0.08 });

/**
 * PICKING THINGS UP (`carry/`). `most`: what the worker can lift, mg; the others' go by `carry` in `ants/kinds.ts`. `slowest`: the share
 * of her speed she has with that much, and `packed` with her inventory full (`bag/`). `tires`: with all she could have on her running costs so much more breath, as a share of what it costs her else. `reach`: how far from her jaws she can take hold of something, `stretch` times as far for what her quest asks for, `side`: how far round to the side, against
 * how far ahead, and `bigger`: how much nearer a big thing counts than a grain, all in her body lengths. `aim`, `lift` and `lay` are the seconds her head
 * takes to go down to it, to bring it up, and to put it down. `turn` is how fast she may turn with others at it, rad/s.
 */
export const CARRY = Object.freeze({ most: 40, slowest: 0.5, packed: 0.7, tires: 0.5, reach: 0.45, stretch: 2, side: 1.1, bigger: 0.3, aim: 0.16, lift: 0.26, lay: 0.24, turn: 1.6 });

/**
 * WHAT THERE IS TO EAT AND DRINK ROUND HER (`forage/`). How much and how often is in `data/foods.json`; this is how it is
 * found and shown. `reach`: how far from it her mouth may be, body lengths, and never less than `least` cm. `plants` and `dew`: how far round her, cm,
 * they are looked for. At most `most` drops are drawn, and none from higher over the ground than `high`. A drop lies `flat`
 * times as high as it is wide, and one that has nearly been drunk is still `smallest` of its size. `linger`: seconds the button stays once she has moved off it.
 * The `pool` in a nest's store lies in a basin: `squat` times as high as wide, its middle so far `under` the floor, cm, and it `sinks` so far by the time it is all but empty.
 */
export const DROPS = Object.freeze({ reach: 0.55, least: 0.12, plants: 60, dew: 130, most: 48, high: 60, flat: 0.72, pool: Object.freeze({ squat: 0.14, under: 0.07, sinks: 0.26 }), smallest: 0.35, linger: 0.35 });

/**
 * SHOWING THE WAY to the nearest of what a quest asks for (`guide/`). `every`: looked for anew that often, s. `sweetWithin`: plants this
 * near are looked over for something sweet, cm, `plantsAtOnce` a time, and the list of them is made anew once she has `moved` so far.
 * `tunnel`: how much farther something in a nest counts than its mouth, cm.
 * What is more than `high` cm over the ground is climbed to, and its stem is no farther than `spread` cm from it.
 * For the quests that come again: `oilWithin`: grass this near is looked over for ripe seeds, cm. `there`: so near to a nest that she is sent to she is there, cm. `preyWithin`: a wild animal no farther off than this is shown,
 * where it was until it is `preyMoves` away from there, cm, and for one that lies dead she goes as far as `meatWithin` before she looks for another. `net`: places to be looked round at are so many times as far apart as they have to be, or she would only just miss them.
 * The marks: `reach`: from the first on they thin out and at the second they are gone, cm. `near`: with her this near to it a mark makes way,
 * gone at the first and whole at the second, cm, and so it does right before the `eye`. `ring`, `beam` and `badge`: how big those are, cm, and `share`: and the least of the way from the eye.
 */
export const GUIDE = Object.freeze({
  every: 0.4, sweetWithin: 300, plantsAtOnce: 2, moved: 20, tunnel: 25, oilWithin: 200, there: 600, preyWithin: 600, preyMoves: 6, meatWithin: 1500, net: 1.05,
  high: 3, spread: 90, reach: Object.freeze([700, 1100] as const), near: Object.freeze([1.4, 4] as const), eye: Object.freeze([1.8, 4.5] as const),
  ring: 0.75, beam: Object.freeze([0.12, 9] as const), badge: 0.3, share: Object.freeze({ ring: 0.02, beam: 0.003, badge: 0.028 }),
});

/**
 * A FIGHT (`fight/`). What bites do is in `data/abilities.json`, what a bitten animal does in `data/fight.json` and what it can take in `data/creatures.json`; this is how it is played out. `throws`: from so
 * wild on, 0..1, it throws off whoever stands on it or in its way, `flung` so fast aside and up, cm/s. `told`: so near to its hole,
 * cm, she is shown the way in. Whoever comes when she calls about one goes for it for `waits` s at the most, if nobody finds a hold on it. For so many seconds after a bite she is `busy`, and nothing but the fight is shown.
 * `shows`: seconds one that was brought down still stands on the screen. `beside`: in its tunnel the camera makes room for a worm no farther from her, cm.
 * A fight is over `peace` s after she last bit or held on to something, or was hurt: until then she can't travel or go into the tutorial anthill, and nothing else that would get her out of it is to let her.
 * With one that fights back it is over as well when neither has touched the other for so long as `done`, s: then the host hears how much of it is left.
 * She aims at one no farther from her jaws than `aims` cm, when it is before her, and then what she can do to it is on the screen.
 */
export const FIGHT = Object.freeze({ done: 40, throws: 0.5, flung: Object.freeze([30, 45] as const), told: 400, waits: 60, busy: 20, shows: 3, beside: 1.2, aims: 6, peace: 30 });

/**
 * THE TUNNEL OF A WORM (`fight/tunnel.ts`, `Burrow.ts`), cm. It is as wide as the worm is where it is thickest, and `spare` more all round; its rim is
 * rounded by `lip`, and it is dug `ahead` of its head. It goes `farther` in than the worm is long, so that all of it is in there, and on from there for as long as it is hurt, `most` in all; and keeps `apart` so far from a nest.
 * Its walls are worked out in pieces about a `stretch` long, as far as the worm `sees` ahead.
 * One that is there already is used again by a worm no farther than `again` from its hole. It falls in when nothing has been going on in it for `falls` s and
 * nobody is nearer than `clear`. `dots`: how far apart the corners of its walls are, a share of how wide it is.
 */
export const BURROW = Object.freeze({ spare: 0.15, lip: 0.3, ahead: 0.3, farther: 14, most: 130, stretch: 16, sees: 26, apart: 3, again: 25, falls: 900, clear: 300, dots: 0.4 });

/**
 * HOLDING ON (`fight/grip.ts`). A grown worker's jaws hold `lasts` seconds on an animal as big as in its table that throws itself about as wildly
 * as it can; others by how hard they bite, and with no breath left `tired` of it. It slips from so wild on (`calm`), and comes back within `back` s when it is calmer.
 * Thrown off, she can't take hold again for `dazed` s. What it takes of her stamina and how long the button is held for it stands with her other abilities, in `data/abilities.json`.
 */
export const GRIP = Object.freeze({ lasts: 9, tired: 0.5, calm: 0.25, back: 3, dazed: 0.8 });

/**
 * WHAT IS LEFT OF A DEAD ANIMAL, and the pieces that are cut off it (`harvest/`). A piece weighs `share` of the most its ant can lift, is worth `perMg` points of food
 * to the milligram, and is as big as if a cubic centimetre weighed `density` g. It is drawn to `seen` cm. One that lies about anywhere but in a store is gone after `lasts` minutes.
 * How long the animal itself lies there is in `data/foods.json` (`lastsMinutes`). `rests`: seconds one that was brought down has to come to lie, and `sinks`: how long it takes to be gone.
 */
export const HARVEST = Object.freeze({ share: 0.75, perMg: 2, density: 0.4, seen: 260, lasts: 30, rests: 1.9, sinks: 2.5 });

/**
 * TRAILS OF SCENT (`trail/`). They are laid `reach` cm ahead of her, a frame takes no more than `laying` ms over it, and they `run` out from her at
 * so many cm/s. One she is farther than `stray` cm from is laid anew, but none before it is `stays` s old. Nearer than `near`, cm, there is no need of one.
 * `ahead`: how far along it the compass looks for the way to turn, cm. `comes`: seconds a trail takes to come and to go.
 * What it is made of: `dots` and `puffs` to a cm, and in body lengths how big those are, how far they lie to the `side`, how far apart two trails are that go the same way (`lane`) and how high over the ground. `share`: and the least of the way from the eye.
 * Round her feet it is `clear`, from the first to the second, cm, and its far end thins out over `fade` cm.
 */
export const TRAIL = Object.freeze({
  reach: 60, laying: 0.7, runs: 55, stray: 5, stays: 1.2, near: 2.6, ahead: 4.5, comes: 0.45,
  dots: 7, puffs: 0.7, dot: 0.034, puff: 0.45, share: Object.freeze({ dot: 0.0017, puff: 0.012 }), side: 0.32, lane: 0.75, lift: 0.1, clear: Object.freeze([0.5, 2] as const), fade: 16,
});

/**
 * THE MAPS (`map/`). `closest`: cm of the world to a point of the screen where the big one is nearest; it goes out to the whole island, `step` times as far with each press, in `glide` s.
 * The small one shows `ground` on her feet, `air` once she has flown for `settles` s, and `nest` in a nest, all cm to a point. It keeps the ground drawn `spare` points
 * past its rim, and only that moves as she goes. The canvas of each has at most `dots` dots to a point. What is marked is looked up `marks` times a second.
 * `finest`: cm to a dot of the finest pieces of ground. They are made a little at a time, `making` ms a frame while she plays, more of it while there is nothing at all somewhere on the small one, and `open` with the big map before her, when nothing else is drawn: less of it while that is `moving`, and more while some of it is `bare`. So many are `kept` for each.
 * `on`: standing on a tree, a stone or a stick she is shown in the middle of it. That is looked up `looks` times a second, her arrow `glides` there and back (1/s), and it stays for so many s after she has let go, or it would tremble at its foot.
 * `veil`: how much of the ground she hasn't been near is hidden, on the small map and on the big one; that thins out between the two scales of `veiled`, where nothing small is shown any more.
 * `resources`: from how far out food and water are left off, cm to a point. `waypoints`: the most she can have.
 * `smart`: under which share of her bar food and water come onto a map by themselves, and over which they go again.
 */
export const MAPS = Object.freeze({
  closest: 0.625, step: 4, glide: 0.28, dots: Object.freeze({ small: 2, big: 3 }), marks: 4,
  small: Object.freeze({ ground: 2.5, air: 10, nest: 0.62, settles: 0.8, spare: 26 }),
  finest: 0.625, making: Object.freeze({ more: 0.8, bare: 2.5 }), open: Object.freeze({ bare: 24, still: 10, moving: 5 }), kept: Object.freeze({ small: 48, big: 340 }),
  on: Object.freeze({ looks: 6, glides: 9, stays: 0.25 }),
  veil: Object.freeze({ small: 0.55, big: 0.8 }), veiled: Object.freeze([5, 60] as const), resources: 12, waypoints: 12,
  smart: Object.freeze({ under: 0.3, over: 0.6 }),
});

/**
 * LIGHT IN A NEST (`nest/nestLight.ts`). `sky`: how far in, cm, the light of the sky falls to a third. `sun`: how far in a sunbeam
 * begins to fade, and where it is gone. Where none of that comes there is a dim light everywhere, `base`, and more of it
 * round her, `near`, which has halved `reach` cm off. Ants take `ants` times as much of it.
 * `wakes`: with the eye farther than this from every mouth, cm, the ground outside and what lies on it aren't kept up as she goes.
 * Daylight is seen from 24 cm at the most, and catching up takes a few frames.
 */
export const CAVE = Object.freeze({ sky: 7, sun: Object.freeze([9, 18] as const), base: 0.08, near: 0.46, reach: 5.5, ants: 2, wakes: 32 });

/**
 * LIGHT IN THE TUTORIAL ANTHILL, which has no daylight and is to be a friendly place: `glow` more than the dim light everywhere, and
 * glowing fungus on its walls. A lamp has halved `reach` cm off, and `strong` is how bright it is close to. The nearest to her are
 * lit: they come in over the last `fades` cm before one is among those. Of what `CAVE.ants` gives ants more, they get `ants` here: they are seen well enough.
 */
export const LAMPS = Object.freeze({ glow: 0.12, strong: 0.62, reach: 4.6, fades: 8, ants: 0.2 });

/**
 * WHAT SHE DISCOVERS as she goes (`discovery/`), for the fog on the maps. `island`: so far round her, cm, the map of the island is known: 500 m. Walking it takes her
 * well over an hour and flying it 12 minutes, so in the air the fog gives way every few minutes, and where a beacon takes her
 * there is a clearing one can see on the map of the whole island. v0's 2 km would hardly ever have moved.
 * `ground`: the map round her, in cells of so many cm, known to `radius` cm from her, in at most so many `squares` of 32 by 32 cells: one is 6.4 m across, so that is a kilometre in a line.
 * `nest`: cm of tunnel known to either side of where she is (`ahead`) and out of a room she is in (`glimpse`), and how near a `mouth` she has to come.
 * Farther than `jump` cm in one frame she was put there, and saw nothing on the way. `every`: written down that often at the most, s.
 */
export const DISCOVERY = Object.freeze({
  island: 50_000, ground: Object.freeze({ cell: 20, radius: 110, squares: 160 }), nest: Object.freeze({ ahead: 4, glimpse: 5, mouth: 5 }), jump: 100, every: 4,
});

/**
 * THE MAP OF A NEST (`map/nestMap.ts`), by how much higher or lower than she a place is, cm: to `own` it is as bright as can be, and at `far` as dim as it gets.
 * It is drawn anew when she is `step` higher or lower. `through`: how much of what is on her own level shows through what lies over it, 0..1.
 * Where she hasn't gone on yet a tunnel is seen for another `stub` cm. `dots`: the most a kept picture may have.
 */
export const NEST_MAP = Object.freeze({ own: 2, far: 11, step: 1, through: 0.62, stub: 6, dots: 2_400_000 });

/** The soft spot under her where no shadow map draws her own shade: how dark in the middle, and how wide, in body lengths. */
export const SPOT = Object.freeze({ dark: 0.95, wide: 0.8 });

/**
 * WHAT IS BETWEEN THE CAMERA AND HER (`ground/SeeThrough.ts`). `keep` is the share of a leaf still drawn there, about TOTL's:
 * one dot in every four, which is the one share that leaves an even grid.
 * It goes in a cone: `atCamera` and `atHer` are how far round it reaches at either end, and it stops `before` her, all in
 * body lengths. From far off it is never narrower round her than `share` of the way to her. Nothing lower than `floor` over what she stands on goes. `soft` is the share of the cone its edge takes.
 * `speed` is how quickly things fade, a second, and `linger` how long they stay so once nothing is in the way, seconds.
 */
export const SEE_THROUGH = Object.freeze({ keep: 0.25, atCamera: 1, atHer: 3.4, share: 0.5, before: 0.12, floor: 0.12, soft: 0.45, speed: 12, linger: 0.25 });

/**
 * HOW MUCH OF AN INSECT IS DRAWN (`engine/fauna/detail.ts`, `detailLevel.ts`), any insect, a player's or a wild one.
 * `steps` are the triangles of the lighter shapes, and `shade` those of the one that throws the shadow, whatever is seen.
 * `dots` is how tall, tail to jaws, she must come out on the screen for the whole model, for the first step and so on, and
 * `lengths` how far off, in her own lengths, each may be at most. With fewer dots than the last, or farther, she is the still
 * shape, which is the last step in her resting pose: Joshua saw ants glide along with legs that didn't move until he was close (2026-12-31), so
 * that is twice as far off as it was, and `moves` says that a phone which can't keep up doesn't bring it nearer. Legs cost next to nothing, triangles do.
 */
export const INSECT_DETAIL = Object.freeze({
  steps: Object.freeze([26_000, 9_000, 3_200, 1_200]), shade: 2_600,
  dots: Object.freeze([300, 110, 48, 11]), lengths: Object.freeze([4, 16, 30, 100]), moves: true,
});

/** A fly's legs and wings move from so many times as far off as the engine has it for everybody small (`farther` in `FaunaView.ts`), from 0.9 m: Joshua, 2026-12-31. Of an aphid nobody sees the legs from as far off as half a metre, and there are many. */
export const SMALL_LEGS = Object.freeze({ housefly: 2 });

/**
 * THE EARTHWORM (`insects/worm/`), which is drawn by the game itself. `long` and `thick`, its radius, are those of the worm in
 * the species table, cm; a bigger one is bigger all over. `segments` are its rings, `belt` the three pale ones that are grown
 * together, and `joints` how many places it bends at. Crawling, a wave runs down it from head to tail, `wave` of its length
 * long: where it is thick it is shorter by `squeeze`, where it is thin longer by as much. `pull` is how much of its length the
 * front shrinks back by when it is touched. `dots` is how tall one ring must come out on the screen for the whole shape, and
 * for the next lighter one; under that it is the lightest.
 */
export const WORM = Object.freeze({
  long: 15, thick: 0.3, segments: 100, belt: 14, joints: 64, sides: 20,
  wave: 0.6, squeeze: 0.35, pull: 0.13, dots: Object.freeze([6, 1.2]),
});

/** As thick as it ever gets where its muscles draw tight, its radius, cm: that is what its tunnel has to be wide enough for. */
export const WORM_THICKEST = WORM.thick / Math.sqrt(1 - WORM.squeeze);

/**
 * THE ANIMALS THAT FIGHT BACK, as they are drawn (`hunters/`; how long their acts are is in `data/hunters.json`). `dots`: how long, front to end, one has to come out on the screen for its finest shape, for the next, and so on; under the
 * last it is the lightest. Farther from the eye than `seen`, cm, or shorter than `least`, dots, none is drawn, and nearer than `shades` it throws a shadow. Shorter than `legs`, dots, nobody can tell whether its legs move, so they don't,
 * but for whoever is nearer than `close`, cm, to her or to the eye. One that lies dead lies on the stones there only once she has come nearer to it than `stones`, cm: a mind goes by them as near as that, and its feet with it (`NEAR` in
 * `hunters/mind/Minds.ts`).
 */
export const HUNTER_LOOK = Object.freeze({ dots: Object.freeze([230, 105, 46, 20]), seen: 900, least: 2, legs: 3.5, close: 80, shades: 14, stones: 50 });

/**
 * WATCHING THE ANIMALS (`dev/AnimalWatch.ts`): the lines over them say something about the nearest `smallMost` small ones no farther from her than `small`, cm, and about the nearest `bigMost` of those that fight back, no farther than `big`.
 * What each of them is at is looked at `every` so many seconds.
 */
export const WATCH = Object.freeze({ small: 100, smallMost: 8, big: 500, bigMost: 6, every: 0.15 });

/**
 * THE NAMES OVER OTHER PLAYERS (`scene/Names.ts`): seen by whoever is no farther than `within`, cm, from the eye. Up to `whole` one is as big and as clear as it gets, and from there on it goes down to `least` of its size and `faint` of
 * how clearly it shows. Whether anything hides one is felt for every `every` s, one player a frame, and what has just gone behind something keeps its name for `lingers` s, or every blade of grass would blink it.
 */
export const NAMES = Object.freeze({ within: 200, whole: 25, least: 0.72, faint: 0.5, most: 12, every: 0.2, lingers: 0.3 });

/** A MARK ON ANOTHER PLAYER (`scene/Whereabouts.ts`) goes along with her as long as she could be seen, no farther off than `sees`, cm, and for `lingers` s more. It is looked `every` so many seconds. */
export const MARKED = Object.freeze({ sees: 300, every: 0.25, lingers: 1.5 });

/**
 * OTHER ANTS (`ants/crowd.ts`), in body lengths of the bigger of the two insects. Joshua's numbers: they fade from `fadeFrom`
 * and are gone at `goneAt`, 27 and 60 cm between two workers. Under `slow` frames a second, looked at every so many seconds,
 * they get simpler sooner, down to `least` of the way; over `quick` that is taken back. Within `stand` cm of her those whom other
 * phones walk are put on what they walk on, between two reports as well (`net/Others.ts`).
 */
export const OTHERS = Object.freeze({ fadeFrom: 60, goneAt: 134, slow: 28, quick: 34, every: 0.5, least: 0.4, stand: 60 });

/**
 * AUTO SHARPNESS (`scene/holdFps.ts`), in dots to a point of the screen, along a side: from `least` to `most`, and never more
 * than the screen has. It goes by `step`, or by `stride` when it is far off. Every `every` seconds the frames are held against
 * what she asked for: under `slow` of it the picture gets softer, from `quick` on it gets sharper, and between `fair` and
 * `quick` a step up is a try. `tries`, in seconds: how long the first step up waits, how long one that may well fail does,
 * how long it takes to be proven, and the longest wait after several that failed.
 */
export const SHARPNESS_AUTO = Object.freeze({
  least: 1, most: 3, start: 1.5, step: 0.05, stride: 0.1, every: 0.5, slow: 0.95, fair: 0.985, quick: 1.12,
  tries: Object.freeze({ first: 1, unsure: 3, proven: 3, longest: 20 }),
});

/**
 * Sharper deep in the nest (`tune/Sharper.ts`), where that was measured. `after`: so long she has been in there first, s. `up`
 * and `back`: dots a point at a time, and how often, s. Back is quicker: from where it begins to the mouth it is a second or two.
 */
export const SHARPER_INSIDE = Object.freeze({ after: 8, up: Object.freeze({ step: 0.05, every: 0.5 }), back: Object.freeze({ step: 0.1, every: 0.2 }) });

/**
 * THE FILM FINISH (`scene/filmLook.ts`, `scene/Film.ts`), the last thing done to a finished picture. Brightness here is light,
 * 0 to 1, which is what is on the screen times itself. All of it is at 100% of the player's strength.
 * `toe`: under about `at` the dark gets darker, down to `slope` of what it was and no further, so that what is in the dark
 * can still be told apart, in a nest and at night too. `grey` comes out as it went in, so what is brighter than grey gets
 * brighter. From `knee` on the bright is bent over so that nothing gets to white by itself: white comes out at 0.94, which is
 * 247 of 255 on the screen. `rich`: how much farther a colour is from grey than it was, all of that from a light of
 * `richFrom` on and less the darker it is, or a nest's brown would turn orange.
 * `cool` and `warm`: what red, green and blue are multiplied by in the dark (wholly under `shadows[0]`, not at all over
 * `shadows[1]`) and in the bright (from `lights[0]`, wholly at `lights[1]`); each leaves the brightness as it was. Only what
 * isn't blue is warmed, or a sky would lose its blue: `warms` is red less blue, over the brightness, from where there is none
 * of it to where there is all.
 * `glow`: only what is brighter than `from` glows, and wholly only at white; `strength` is how much of it is added, and `wide`
 * how far it reaches, as a share of the picture's height. `corners`: how much light the very corner loses, and from how far
 * out of the middle (1 is the corner) that begins. `grain`: the most a dot is moved, of the screen's 0 to 1, which is two steps
 * of its 255; it also hides the steps in a sky. `fringe`: how far red and blue part at the very corner, as a share of the
 * picture's height: one dot of a phone's screen.
 */
export const FILM = Object.freeze({
  toe: Object.freeze({ at: 0.045, slope: 0.78 }), grey: 0.18, knee: 0.8, rich: 0.22, richFrom: 0.25,
  cool: Object.freeze([0.97, 1.0, 1.05] as const), warm: Object.freeze([1.06, 1.0, 0.9] as const), warms: Object.freeze([-0.1, 0.15] as const),
  shadows: Object.freeze([0.0, 0.3] as const), lights: Object.freeze([0.3, 0.8] as const),
  glow: Object.freeze({ from: 0.8, strength: 0.7, wide: 0.012 }),
  corners: Object.freeze({ dark: 0.14, from: 0.55 }),
  grain: 0.008, fringe: 0.0011,
});

/**
 * SHAFTS OF SUNLIGHT (`scene/shaftLook.ts`, `scene/Shafts.ts`), worked out in the picture itself and only while the sun is in it
 * or just outside. What lets light through is what is bright (`bright`: nothing under the first, all of it from the second,
 * as light) and near the sun (`round`: half as much at so many degrees from it; no wider, or a whole bright evening sky
 * lays a grey veil over everything under it and there are no shafts to be seen in it). A shaft is at most `long` of the picture's
 * height, and `strength` is the most light it adds, in the sun's colour. `outside`: so far out of the picture, in halves of its
 * height, the sun still throws them; they fade over that. Who gets the light: what is `dark` (all of it under the first, as
 * light, none from the second on, so neither sky nor sand is washed over) and stands up against the sky (`ground`: none at
 * the first, all from the second, in how steeply the eye looks up at it, 0 level; what she looks down on is the ground close
 * before her, with no air to speak of in between). `rises`, in degrees over the horizon: none under the first, all from
 * the second. `high`: from the first on they thin out, down to `highShare` of themselves at the second.
 */
export const SHAFTS = Object.freeze({
  bright: Object.freeze([0.2, 0.48] as const), round: 12, long: 0.42, strength: 0.28, outside: 0.7,
  dark: Object.freeze([0.06, 0.26] as const), ground: Object.freeze([-0.12, 0.02] as const),
  rises: Object.freeze([-2, 3] as const), high: Object.freeze([30, 65] as const), highShare: 0.45,
});

/**
 * HAZE (`world/haze.ts`): with it, what is far fades into the sky's colour from the eye on, as air does, and no longer only
 * from a quarter of the way to where the fog is whole. It leaves a twentieth of a thing at the very distance the sky's fog
 * does (the visibility), so the two are one fog. `high`: the air is thinner higher up, a third of itself every so many cm, so
 * a ridge's top fades less than its foot. `share`: how much of the air's true haze there is; 1 is what the visibility says.
 */
export const HAZE = Object.freeze({ high: 120_000, share: 1 });

/**
 * THE CHAT IN A ROOM (`chat/`). One thing that is said has `letters` at the most, and one player says `most` of them `within` so many ms. The room remembers the last `kept`, none older than `lasts` ms, and of those no more than `comings` are about who came and went.
 * A phone has the last `shown`. A small message at the top `stays` for so many s, and there are never more than `toasts` of them. After an @ no more than `names` are offered.
 */
export const CHAT = Object.freeze({ letters: 200, most: 5, within: 10_000, kept: 50, lasts: 24 * 3_600_000, comings: 15, shown: 200, stays: 5, toasts: 2, names: 4 });

export const DEFAULT_SETTINGS: WorldSettings = Object.freeze(
  Object.fromEntries(SETTING_SPECS.map((s) => [s.id, s.value])) as unknown as WorldSettings,
);

/**
 * Turn anything (a save, a message from another phone, a half-filled form)
 * into settings that are safe to use. A missing or unreadable number becomes
 * the default; one outside its range is pulled to the nearest end; and what
 * is no setting any more is left out (`wildHome`, up to v3.0.82).
 */
export function readSettings(raw: unknown, base: WorldSettings = DEFAULT_SETTINGS): WorldSettings {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const out: Record<string, number> = {};
  for (const s of SETTING_SPECS) {
    const v = from[s.id];
    out[s.id] = typeof v === 'number' && Number.isFinite(v) ? Math.min(s.max, Math.max(s.min, v)) : base[s.id];
  }
  return Object.freeze(out as unknown as WorldSettings);
}

/** Only what differs from the defaults, for writing down: a default that is improved later still reaches everyone who left it alone. */
export function changedSettings(now: WorldSettings): Partial<WorldSettings> {
  return Object.fromEntries(SETTING_SPECS.filter((s) => now[s.id] !== s.value).map((s) => [s.id, now[s.id]]));
}

/** Settings that can change while everyone keeps a reference to the same box. */
export class SettingsBox {
  private value: WorldSettings;
  private readonly listeners = new Set<(s: WorldSettings) => void>();

  constructor(initial: WorldSettings = DEFAULT_SETTINGS) {
    this.value = initial;
  }

  get now(): WorldSettings {
    return this.value;
  }

  replace(next: unknown): void {
    this.value = readSettings(next, this.value);
    for (const cb of [...this.listeners]) cb(this.value);
  }

  set(id: SettingId, value: number): void {
    this.replace({ ...this.value, [id]: value });
  }

  onChange(cb: (s: WorldSettings) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}

/**
 * NIGHT VISION (`scene/nightLook.ts`). `curve`: how much of an edge there is, to the power of that, as in Joshua's Neon Borders lens. `ends`: how far something has to stand out before what is behind it, as a share of how far off it
 * is, for an outline to begin and to be there wholly. `bends`: the same for where a thing only bends, in how much steeper it gets, with how `much` of an outline, and no farther off than `to`, cm. `light`: the same for what is so far
 * that it goes by light and dark, against how light it is, and at least `dark`. `reach`: over that stretch, cm, the one goes over into the other. `fades`: an outline is whole up to `whole` cm, and at `faint` it has only `least` of it
 * left. `dusk` and `dawn`: how high the sun is, degrees, when it comes on by itself
 * and goes. `kinds`: how much of its outline each sort of thing gets, %, and for the sky how much of
 * its own stars and moon shows. `step`: from an edge that is only a small step back, as a share of how far off it is, to one with nothing near behind it: `within` is how much is left of the small ones, for a plant to be one shape and not every
 * leaf of it, and `ridge` how much more a hill's own edge gets than what lies about on the ground. `flat`: with every step away the ground has so much `less` of it.
 * `comes`: turned on it spreads from her in so many seconds, `from` so far off `to` so far, cm. `silk`: a web's outline is whole up to `from` cm and gone at `to`: it is a trap, not a banner.
 */
export const NIGHT = Object.freeze({
  curve: 0.5, dusk: -4, dawn: -2,
  ends: Object.freeze({ low: 0.008, high: 0.07 }), bends: Object.freeze({ low: 1.2, high: 4, much: 0.45, to: 60 }), light: Object.freeze({ low: 0.35, high: 1.4, dark: 0.02 }),
  reach: Object.freeze({ from: 800, to: 1150 }), fades: Object.freeze({ whole: 12, faint: 400, least: 0.2 }), silk: Object.freeze({ from: 8, to: 120 }), flat: Object.freeze({ from: 25, to: 220, less: 0.6 }), comes: Object.freeze({ in: 0.6, from: 4, to: 1300 }), step: Object.freeze({ from: 0.12, to: 0.5 }),
  // As Joshua and ChatGPT set them out on 2026-12-29. Each has a slider on the DEV page.
  kinds: Object.freeze({ sky: 50, insect: 100, rock: 90, resource: 85, anthill: 80, stem: 70, leaf: 50, ground: 25, silk: 12, water: 15, hunter: 100 }),
  within: Object.freeze({ stem: 0.5, leaf: 0.4 }), ridge: 3.2,
});

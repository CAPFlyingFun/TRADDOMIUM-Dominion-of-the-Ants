/**
 * THE PLAYED WORLD: the island, the ground detail, your ant, everybody else's,
 * the camera and the controls, joined together. This is the only file that knows
 * all of them. Each of them knows only its own job.
 *
 * ONE FRAME, IN ORDER: read the thumbs → turn the camera → move the ant → tell
 * the host → place the camera → stream and light the island → draw everyone.
 */
import * as THREE from 'three';
import { local, world as worldPoint, type WorldPoint } from '../../engine/world/coords';
import { UNITS_PER_METRE } from '../../engine/world/dem';
import type { HabitatKind } from '../../engine/world/habitat';
import { PLANT_FAMILIES, plantSourcesOf } from '../../engine/world/objects/plants';
import { toLocal, toWorld } from '../../engine/world/origin';
import { insectCopy } from '../../engine/fauna/insects';
import { WORLD_SEED } from '../../engine/world/objects/seed';
import { InSight } from '../../engine/view/InSight';
import { View } from '../../engine/view/View';
import { fadeFrom } from '../ants/antFade';
import { AntView, prepareAnt, prepareOthers, type JawWork } from '../ants/AntView';
import { CrowdDetail, fadeReach, isBefore } from '../ants/crowd';
import { arrive } from '../ants/arrive';
import { apartFrom } from '../control/both';
import type { Steered } from '../control/contract';
import { HerAnt } from '../control/HerAnt';
import { Flown } from '../control/Flown';
import { farWords, helpOf, type Help } from '../control/help';
import type { SolidList } from '../ground/solidBox';
import { Afoot } from '../control/Afoot';
import { Guarding } from '../control/Guarding';
import type { Jointed } from '../hunters/bodies';
import { perchOn, wingOf } from '../hunters/perches';
import { Clings } from '../control/Clings';
import { SaysStands, Stander } from '../control/Stands';
import type { Footholds } from '../control/Footholds';
import { newAboard, Passenger, type Aboard } from '../control/Passenger';
import { antWeighs, ridesAs } from '../control/hold';
import { HOWS, isRideable, leaps, NEEDS, RIDE, rides as ridesAny, whyNotRide, type How } from '../control/ride';
import { Saddle, sits } from '../control/Saddle';
import { Mount, shareAt as shareAtPace } from '../control/Mount';
import { newSeat } from '../fight/quarry';
import type { Ways } from '../inspect/contract';
import { type AntPose, newBody, poseOf, STILL, type AntBody } from '../ants/body';
import { ANT_KIND_IDS, ANT_KINDS, type AntKindId, bodyLength, canFly, flightSpeedOf, type Living, sprintSpeedOf, topSpeedOf } from '../ants/kinds';
import { allowedSpeed, easyPace, levelAt, levelOf, PACES, speedAt } from '../ants/paces';
import { isFlying, stepAnt } from '../ants/motion';
import { notesOf } from '../ants/notes';
import { tire } from '../ants/stamina';
import { Highlight } from '../aim/Highlight';
import { Loads } from '../carry/Loads';
import type { Gauge } from '../carry/team';
import { burdenOf, mostFor, packFor } from '../carry/weight';
import { Colony } from '../colony/Colony';
import { COLONY, isMate, QUIET, type CallNow } from '../colony/contract';
import { dangerNear, type Danger } from '../colony/danger';
import { COLONY_NUMBERS } from '../colony/mind';
import { COMPANIONS } from '../companions/contract';
import type { Companion } from '../companions/Companion';
import { Companions } from '../companions/Companions';
import { smallOnes, Theirs } from '../companions/Theirs';
import { BAG, bearsOf, isRotting } from '../bag/bag';
import { LOOK } from '../ground/things';
import { clockWords } from '../knock/cards';
import { UNCLAIMED } from '../knock/Drowsy';
import { foodWord, likesBest, OF_CROP, OF_LITTER, reachTo, takesFood, TORPOR } from '../knock/numbers';
import { Pupils, type PupilsFrame } from '../knock/Pupils';
import { sumOf } from '../life/points';
import { HARVEST } from '../settings';
import type { Gift } from '../tame/contract';
import { FarOff } from '../guide/FarOff';
import type { BagDoes, BagNow, BagOther } from '../controls/BagPage';
import { siteOf } from '../nest/catalog';
import { inCrop } from '../life/crop';
import { isUp } from '../tame/own';
import { AnimalWatch, type AnimalTag } from '../dev/AnimalWatch';
import { Helpers } from '../dev/Helpers';
import { AntCamera } from '../controls/AntCamera';
import { Controls } from '../controls/Controls';
import { Course, STEER_RATE } from '../controls/course';
import { isEquipped, putAway, whyKept, type Equipped } from '../abilities/loadout';
import { glassWords } from '../controls/glass';
import { LayoutBox } from '../controls/layout';
import { Hotbar, mainBefore } from '../hotbar/Hotbar';
import { PlayerKeys } from '../keys/keys';
import { Cruise } from '../controls/cruise';
import { Pacing } from '../controls/pacing';
import { cockpit, hushed, type ItsVitals } from '../controls/cockpit';
import { ringOf, shareOfPush } from '../controls/thumbs';
import { Hud } from '../controls/Hud';
import { faceOf } from '../controls/Vitals';
import { Discovery } from '../discovery/Discovery';
import { allOf } from '../discovery/NestSense';
import { Recorder } from '../dev/Recorder';
import { bearingOf, type Moment } from '../dev/recording';
import { SlowBench, type SlowPart } from '../dev/SlowBench';
import { StressBench } from '../dev/StressBench';
import { StressRun, type StressRunOptions } from '../dev/StressRun';
import type { StressConditions } from '../dev/stressReport';
import { WildlifeRun } from '../dev/WildlifeRun';
import { asksFor } from '../dev/wildlifeCrowd';
import { FINEST, FPS_LIMITS, LEVELS, presetOf, SHADOWS } from '../graphics';
import { GroundDetail, NO_GROUND } from '../ground/GroundDetail';
import { plantShapes } from '../ground/plantShapes';
import { GroundLook } from '../ground/look';
import type { GroundPiece } from '../ground/paintFast';
import { TEXTURE_CHOICES } from '../ground/materials';
import { Pictures, reachUniforms } from '../ground/Pictures';
import { reachesOf, reachWords } from '../ground/reach';
import { setShine, shineUniforms } from '../ground/shine';
import { Wetness } from '../ground/wet';
import { CombinedSurface, newHit } from '../ground/surface';
import { GROUND_SHADERS, MineBox, POWER_CHOICES, nightKinds, type GroundShader, type MySettings } from '../mine';
import { curlAt } from '../fight/attach';
import { Fight } from '../fight/Fight';
import { barsOf } from '../fight/inTheWay';
import type { Hunt } from '../fight/contract';
import type { Threat } from '../fight/threat';
import { isGuard, untilBy } from '../guard/contract';
import { Guards, isOwn } from '../guard/Guards';
import { Carcasses } from '../harvest/Carcasses';
import { isPiece } from '../harvest/contract';
import { Forage } from '../forage/Forage';
import type { Offer } from '../forage/offers';
import { farTo, placesOf, type Aim } from '../guide/aims';
import { Guide, nameOfFood, type Prey } from '../guide/Guide';
import { Near } from '../guide/Near';
import type { Target } from '../aim/contract';
import { Firsts, type Around } from '../lessons/Firsts';
import { MarkView } from '../guide/MarkView';
import { packLine } from '../harvest/carcass';
import { isHunter } from '../hunters/acts';
import { worstOf } from '../hunters/blows';
import { statsOfOwn } from '../tame/own';
import { Beasts, type BeastsOptions } from '../hunters/Beasts';
import type { HunterKey } from '../hunters/contract';
import { Hunters } from '../hunters/Hunters';
import type { HunterSeat } from '../hunters/mind/contract';
import { seatsBy } from '../hunters/mind/lairs';
import { Insects, type InsectsOptions } from '../insects/Insects';
import type { WebFacts } from '../inspect/contract';
import { SharedSmall } from '../insects/SharedSmall';
import { SharedWorms } from '../insects/SharedWorms';
import { SleepingWorms } from '../insects/SleepingWorms';
import { hasPrey, nameOf as wormNameOf } from '../insects/wild';
import { seePast } from '../insects/worm/skin';
import { Maps, type Below } from '../map/Maps';
import type { Neighbour } from '../map/marks';
import { aimOf, goesAbout, WAYPOINT_TINT, type Waypoint } from '../map/waypoints';
import { pictureOf as picturedAs, type PictureAsk } from '../map/pictured';
import { toneOf } from '../aim/style';
import { isTrackable } from '../controls/Crosshair';
import type { Mover, Shine } from '../ground/MovedView';
import { middleOf } from '../map/plants';
import { MyLife } from '../life/MyLife';
import { pointsLeft } from '../life/life';
import { mostOf, STAMINA } from '../life/stats';
import { insectIdOf, insectParts, sortOf } from '../life/names';
import type { Mine } from '../net/BeastLine';
import type { Known, NestKnown } from '../map/contract';
import { wordsFor } from '../merit/words';
import { HomeNest } from '../nest/HomeNest';
import { prepareResidents } from '../nest/Residents';
import { queenPlace, wakePlace, type NestPlan } from '../nest/plan';
import { cleared, homeOf, moundAt, SCHOOL_SITE, wakeSpot } from '../nest/site';
import type { Identity, RemoteAnt, WorldLink } from '../net/link';
import { hereNow, journalOf, type Here } from '../quest/journal';
import type { Profile } from '../quest/profile';
import type { Journal, QuestRow } from '../quest/view';
import type { SchoolNow } from '../controls/SchoolCard';
import { asks, hasCome, hasReached, isThrough as hasLearnedAll, NEAR } from '../quest/quests';
import { isIn, isSchool, isVisiting, SCHOOL, type SchoolWay } from '../school/contract';
import { roomIn } from '../school/place';
import { Legs } from '../school/Legs';
import { HUSK_NAME, Practice } from '../school/Practice';
import { homeWords } from '../ui/placeNames';
import { WayFinder } from '../ui/ways';
import { GUIDE, INSECT_DETAIL, OTHERS, NIGHT, SEA_MIRROR, WET, type SettingId, type WorldSettings } from '../settings';
import type { Buried } from '../senses/contract';
import { Beds } from '../sound/Beds';
import { mixAt, nightAt } from '../sound/ambience';
import { fetched, soundFiles } from '../sound/fetched';
import { hears } from '../sound/heard';
import { Hearing, wantsOf } from '../sound/Hearing';
import { isInRoom } from '../sound/nestSound';
import { sound } from '../sound/Sound';
import { NestWays } from '../nest/ways';
import { ORDERS } from '../orders/contract';
import { wordsOf } from '../orders/rules';
import type { Recruited } from '../life/recruited';
import { BORROWS, OWNING } from '../own/contract';
import type { Question } from '../controls/AskedCard';
import type { Offer as ClaimOffer } from '../controls/ClaimCard';
import { DROP, isOwnName } from '../tame/contract';
import { needOf, OWN } from '../tame/trust';
import { eatersOf, type Eaters } from '../tame/eaters';
import type { PathWorld } from '../trail/path';
import { Trails } from '../trail/Trails';
import { TrailView } from '../trail/TrailView';
import { shareThere } from '../travel/arriving';
import { BeaconView } from '../travel/BeaconView';
import { NO_TRAVEL } from '../travel/contract';
import { FOUGHT_MS, knownTo, whyNot } from '../travel/travel';
import { copy, set, v3, type Vec3 } from '../vec';
import { calledOf } from '../wild/numbers';
import { isCreature } from '../wild/species';
import { Budget, roomInFrame } from '../wildlife/budget';
import { Clockwork, isThere, type Told } from '../wildlife/clock';
import { Grounds } from '../wildlife/grounds';
import { habitsFor } from '../wildlife/habits';
import { whoLivesHere } from '../wildlife/here';
import type { Land } from '../wildlife/homes';
import { kindFor } from '../wildlife/kinds';
import { pieceAt, type Dead } from '../wildlife/larder';
import { Pantry } from '../wildlife/pantry';
import { Wildlife } from '../wildlife/Wildlife';
import { antBody, bodyOfPrey, type Body, type Lies } from '../webs/bodies';
import { standBefore } from '../webs/before';
import { middleOf as middleOfHer } from '../webs/Dangling';
import { Folk } from '../webs/Folk';
import type { Put } from '../webs/larder';
import { Rescue } from '../webs/Rescue';
import { threadsIn } from '../webs/contract';
import { Wet } from '../webs/dew';
import { SheetsNear } from '../webs/sheet';
import { Snares, type Hung } from '../webs/Snares';
import { Spinners, spinnersIn } from '../webs/Spinners';
import { SpinGround } from '../webs/SpinGround';
import { WebsView, type Line } from '../webs/WebsView';
import { Strays } from '../webs/Strays';
import { territoryAt, territoryName } from '../world/grid';
import { Island } from '../world/Island';
import { clockText, gameHour } from '../world/time';
import { drawEach } from './drawEach';
import { Feeding } from './Feeding';
import { eyeOf, isInView, Names, sizeAt } from './Names';
import { EYES, TRUNKS } from '../hunters/kinds';
import { Whereabouts } from './Whereabouts';
import { Inspector } from './Inspector';
import { InWeb, isFriend } from './InWeb';
import { Perils } from './Perils';
import { Pointer } from './Pointer';
import { Sensing } from './Sensing';
import { Film } from './Film';
import { filmStrength } from './filmLook';
import { NightVision } from './NightVision';
import { MOST_OUTLINED, Outline, type Outlined } from './Outline';
import { PictureCopy } from './PictureCopy';
import { Shafts } from './Shafts';
import { SpeedBlur } from './SpeedBlur';
import { screenHigh } from '../app/fullScreen';
import type { Shelf } from '../app/shelf';
import type { Updates } from '../app/updates';
import type { LookId } from '../ants/looks';
import { SPECIES } from '../ants/species';
import { shareAt } from '../life/growth';
import { gainsOf } from '../life/grown';
import { FrameCount } from './frameCount';
import { FrameWindow } from './frameWindow';
import { HoldFps } from './holdFps';
import { AutoBench } from '../tune/AutoBench';
import { spotOf, type Spot } from '../tune/places';
import { Sharper } from '../tune/Sharper';
import { dotsFor, mostDots, sharpnessWords } from './sharpness';
import { trianglesWords } from './triangles';
import { reachesFar, show, SPLIT, TwoPass } from './TwoPass';

export interface WorldOptions {
  readonly gl: THREE.WebGLRenderer;
  readonly host: HTMLElement;
  readonly ui: HTMLElement;
  readonly identity: Identity;
  readonly link: WorldLink;
  readonly version: string;
  /** What she keeps on this phone besides her world, and the colour she wears. */
  readonly shelf: Shelf;
  readonly look?: LookId;
  /** Whether there is a newer version. */
  readonly updates?: Updates;
  readonly onLeave: () => void;
  /** `coming`: bytes there are of a file that isn't all there. */
  readonly onProgress: (fraction: number, words: string, coming?: number) => void;
}

const SKYWARD = v3(0, 1, 0);
/** A picture for the page, there and unpacked. If it can't be had the page is none the worse. */
const pictureOf = async (src: string): Promise<void> => {
  const image = new Image();
  image.src = src;
  await image.decode().catch(() => undefined);
};
/** Milliseconds the loading screen waits for the pictures once everything else is there. */
/** So much of the way is the island itself, and the rest is whoever and whatever is on it. */
const ISLAND = 0.6;
const PICTURES_WAIT = 4000, HOUSEHOLD_WAIT = 15_000;
/** From here on the bar is the sounds'. And they are waited for no longer than this, ms. */
const SOUNDS = 0.985, SOUNDS_WAIT = 12_000;
/** How much higher she is in the picture with all of the bars at the bottom (`LayoutBox.low`), radians: clear of what she can do, which then stands over them. */
const RAISES = 0.085;
/** Seconds between two times she listens to what the place sounds like. */
const LISTENS = 0.25;
const NO_ANIMALS: readonly never[] = Object.freeze([]), NO_BEASTS = NO_ANIMALS;
/** In a nest she looks from so high over her feet, cm, whether there is a wall before something. */
const LOOKS_FROM = 0.5;
/** Slower than this over the ground, cm/s, she is going nowhere. */
const STANDS = 0.1;
/** Higher than this over the ground, cm, none of it is right before her eyes. */
const CLOSE_BY = 5;
/** Something fewer dots long than this is a speck. */
const MADE_OUT = 3;
/** Nearer to the queen than this, cm, is in her room; and how high over the floor her middle is. */
const BY_QUEEN = 8;
const QUEEN_MIDDLE = 0.25;
/** What is dangerous near her is looked for this often, s, and she can call about it for so long after it is gone. */
const DANGER_EVERY = 0.4, DANGER_FOR = 1.5;
/** ms of a frame for the webs about her that aren't made yet (`webs/Spinners.ts`). And behind the loading screen, where nothing has to run smoothly. */
const WEAVES = 1.2, WEAVES_FIRST = 14;
/** Down where webs hang there is so much of the wind that the weather tells of. */
const BREEZE = 0.35;
/** What her feelers light up of a web. */
const FELT = new THREE.Color(0.62, 0.86, 1);
const look_ = new THREE.Vector3(), NO_WEBS: readonly Hung[] = [], NO_LINES: readonly Line[] = [], NO_MINE: readonly Mine[] = [], NOT_TORN = (): boolean => false;
/** s after a fight until she is told of anything that takes up the middle of the picture. */
const CARDS_WAIT = 4;
/** cm: an animal the player has let go of farther from her ant than this is shown on the map and the compass until it is there. */
const SHOWS_FROM = 250;
/** cm: so far round somebody's feet there has to be something to stand on. */
const FOOTING = 0.5;
/** cm: so near a wing somebody's feet are on it. */
const ON_WING = 0.06;
/** She holds on to an animal and lies low there. */
const LYING = Object.freeze({ repose: 'rest' as const });
/** Nothing under her feet, and not on her wings either. */
const HANGING = Object.freeze({ mode: 'air' as const, falling: true });
/** So long after a call, s, whoever helps does so because she was called; and so near, cm, a nestmate in a web is one she can call them to. */
const CALLED_FOR = 45, FRIENDS = 60;
/** Seconds between two looks for something to hunt. */
const PREY_EVERY = 0.5;
/** The host is told once more after so long, s, that she is at a quest. */
const TAKES_AGAIN = 5;
/** Those who live in a nest, as they are fetched and drawn. */
const MATE_KINDS = [...new Set(COLONY)];
/** Those whose models are needed in a world of her own, besides her. */
const othersIn = ({ colonyWorkers, colonyMajors, guardWorkers, guardMajors }: WorldSettings): readonly AntKindId[] => (colonyWorkers + colonyMajors + guardWorkers + guardMajors === 0 ? [] : MATE_KINDS);
/** What things wear while it is measured what their colours take. */
const PLAIN = new THREE.MeshBasicMaterial({ color: 0x8a8578 });

/** Said of what needs the open ground. */
const NOT_IN_HERE = 'Not in the tutorial anthill';

const NOWHERE: readonly Aim[] = [];
/** The rim round a thing that is tracked. */
const TRACED: Shine = { color: new THREE.Color(WAYPOINT_TINT), over: 0.05, edge: 0.85 };
const NO_WORDS: readonly string[] = [];
const NO_QUESTS: readonly QuestRow[] = [];
/** It lies about, and says how many ants it takes. */
const isHeavy = (on: Target | null): boolean => on !== null && on.sort === 'thing' && (on.needs ?? 1) > 1;
/** s between two looks at what she meets for the first time. */
const FIRSTS_EVERY = 0.25;
/** What a waypoint that was set from somebody's card stands on. */
const LIVING: ReadonlySet<string | null> = new Set(['insect', 'mate', 'guard', 'player', 'own']);
const NO_OFFERS: readonly Offer[] = [];
const NOBODY: readonly Buried[] = [];
const NO_THREATS: readonly Threat[] = [];
const NO_SEATS: readonly HunterSeat[] = [];
/** cm: whoever is nearer to her than this is in the way of an animal of hers that looks for a place beside her. */
const FELLOWS = 25;
const MOUTH = new THREE.Matrix4();

interface Other {
  readonly view: AntView;
  travelled: number;
}

/** Has the chip built every shader it was told of? Where a phone can't say, it is told so, and builds the rest when they are drawn. */
const isThrough = (gl: THREE.WebGLRenderer): boolean => (gl.info.programs ?? []).every((program) => (program as unknown as { isReady(): boolean }).isReady());

const NO_ASKED: readonly Question[] = Object.freeze([]);
const NO_TEAM: readonly string[] = [];

export class World {
  readonly scene = new THREE.Scene();
  readonly passes: TwoPass;
  readonly body: AntBody;
  /** Her own ant as whom the player moves (`control/`), and an animal she sits on or goes about as, if there is one. */
  private readonly herAnt: HerAnt;
  private readonly saddle: Saddle;
  /** The animal she has had her feet on for a while, and everybody else who goes along on one, by her id (`control/Passenger.ts`). */
  private readonly afoot = new Afoot();
  private readonly passengers = new Map<string, { readonly rider: Passenger; readonly is: Aboard }>();
  /** Whoever else stands on one by herself (`control/Stands.ts`), and what of her own ant there is to say to them. */
  private readonly standers = new Map<string, { readonly on: string; readonly stander: Stander; readonly is: Aboard; stung: number | null }>();
  private readonly says = new SaysStands();
  /** How each of them holds on to it, she too, by her id, for those near enough to be drawn with legs (`control/Clings.ts`). And the feet of all of them: nobody stands in those of somebody else. */
  private readonly clings = new Map<string, Clings>();
  private footholds: readonly Footholds[] = [];
  /** Her own ant while the player goes about as an animal. */
  private readonly guarding: Guarding;
  private readonly seat = newSeat();
  /** s until it is looked again what is before that one. */
  private looksBefore = 0;
  private readonly me: AntView;
  private readonly others = new Map<string, Other>();
  /** One of each kind, only to have their skins built with. */
  private readonly samples: AntView[] = [];
  /** How much detail other people's ants get on this phone just now. */
  private readonly crowd = new CrowdDetail();
  private readonly controls: Controls;
  private readonly camera: AntCamera;
  private readonly hud: Hud;
  private readonly detail: GroundDetail;
  private readonly home: HomeNest;
  /** The marked place near her, if there is one. */
  private readonly beacon: BeaconView;
  private readonly surface: CombinedSurface;
  /** The ground alone: all that stops the camera behind her. What stands on it goes see-through instead. */
  private readonly bare: CombinedSurface;
  /** How she grows, and what happens when she dies. */
  private readonly life: MyLife;
  /** What there is to eat and drink round her. */
  private readonly forage: Forage;
  /** Her quests and milestones as the screen is told of them, and what that was made of. */
  private journal: Journal | null = null;
  /** How it is with her in the tutorial anthill, or null, and what was made of that last. */
  private school: SchoolNow | null = null;
  /** s since she called for help. */
  private called = Infinity;
  /** Her jaws on the husks there, and her legs. */
  private readonly practice: Practice;
  private readonly legs: Legs;
  /** What she meets and does for the first time, for the lessons about it. */
  private readonly firsts: Firsts;
  private readonly pupils: Pupils;
  private firstsAge = 0;
  private readonly journalFrom: { profile: Profile | null; home: string | null; here: Here | null } = { profile: null, home: null, here: null };
  /** Which quests stood on her screen when the host was last told that she is at them, those that come again by name, whatever their order, and how long ago that is, s. */
  private readonly taken: { pinned: readonly QuestRow[]; names: string; age: number } = { pinned: [], names: '', age: 0 };
  /** Where she could travel from here, for the screen. */
  private readonly ways = new WayFinder();
  /** Where the nearest of what her quests ask for is, and the marks over it. */
  private readonly guide: Guide;
  /** Which of her first quests she has come near to. */
  private readonly near = new Near(
    // A lesson about what she meets is about where she is, for as long as she is with it.
    (quest) => (quest.first !== undefined ? (this.firsts.meets(quest.first) ? this.body : null) : this.guide.nearTo(this.body, quest, this.options.link.settings.now)),
    ({ at, height }) => !this.home.hasIn(this.body) || isInView(this.surface, v3(this.body.at.wx, this.body.height + LOOKS_FROM, this.body.at.wz), v3(at.wx, height + LOOKS_FROM, at.wz), LOOKS_FROM * 3),
  );
  private readonly guideMarks: MarkView;
  /** The trails of scent that lead to it, and the ways through the nest they were laid along last. */
  private readonly trails = new Trails(() => this.trailGround, (aim) => this.fight?.trailOf(aim) ?? null);
  private readonly trailView = new TrailView();
  private nestWays: { readonly nest: HomeNest['nest']; readonly ways: NestWays } | null = null;
  /** Who has what in her jaws. */
  private readonly loads: Loads;
  /** Those who live in her nest, and one of each kind that is never drawn, for their measures. */
  private readonly colony: Colony;
  private readonly measures = new Map(MATE_KINDS.map((kind) => [kind, new AntView(kind, true)]));
  /** How many of them were drawn in the last picture, and ms their limbs took. */
  private readonly matesDrawn = { count: 0, ms: 0 };
  /** Those who go with her while she is young, how many guardians were drawn, hers and others', and her bites so far. */
  private readonly guards: Guards;
  private readonly guardsDrawn = { count: 0, ms: 0 };
  private bites = 0;
  private readonly sips = { reach: new THREE.Vector3(), gape: 0, yaw: 0, roll: 0 };
  /** Something much bigger than she is near her, and near her nest; seconds since it was there, and until it is looked for again. */
  private danger: { near: Danger | null; home: Danger | null; gone: number; wait: number } = { near: null, home: null, gone: Infinity, wait: 0 };
  /** Ants to try carrying together with, in a world of one's own. */
  private readonly helpers: Helpers | null;
  /** The ground with everything that lies and grows on it, but none of the animals. */
  private readonly still: CombinedSurface;
  /** Wild ones round her, in a world of her own. */
  private readonly insects: Insects | null;
  /** Flies and aphids that are somebody else's. */
  private readonly theirs: Theirs;
  /** Which of the worms another phone thinks for or fights. */
  private readonly sharedWorms: SharedWorms | null;
  /** Those that sleep where nobody fights them. */
  private readonly sleepingWorms: SleepingWorms | null;
  private readonly sharedSmall: SharedSmall | null;
  /** What all of them do where nobody is. */
  private readonly clockwork: Clockwork;
  /** Those that fight back, and what their blows leave with her. */
  private readonly perils: Perils | null;
  /** The animals that are hers. */
  private readonly companions: Companions | null;
  /** All of them who take something from her, by name (`tame/eaters.ts`). */
  readonly eaters: Eaters;
  /** The spiders' webs near her, whoever is in one of them, and she herself. As wild animals are only in worlds of one's own, so are they. */
  readonly spinners: Spinners | null;
  readonly snares: Snares | null;
  /** The sheets of the funnel webs near her: they bear whoever walks on them. */
  private readonly sheets = new SheetsNear();
  private readonly websView: WebsView | null;
  private readonly wet = new Wet();
  /** How wet the rain has made the ground, and what the island's big sheet was last told of it. */
  private readonly wetness = new Wetness();
  private farWet = -1;
  /** “What’s slow?” is drawing without it for a moment. */
  private dull = false;
  private readonly inWeb: InWeb | null;
  /** Guardians and nestmates in one, those who come to help, and the animals that stray in. */
  private readonly folk: Folk | null;
  private readonly rescue: Rescue | null;
  private readonly strays: Strays | null;
  /** Her jaws against one of them. */
  private readonly fight: Fight | null;
  /** What is left of dead animals. As wild ones are only in worlds of one's own, so are they. */
  readonly carcasses: Carcasses | null;
  /** What she is shown the way to: her quests' and what she fights, and what that was put together from. */
  private shownAims: { readonly quests: readonly Aim[]; readonly prey: readonly Aim[]; readonly all: readonly Aim[]; readonly marked: readonly Aim[] } = { quests: NOWHERE, prey: NOWHERE, all: NOWHERE, marked: NOWHERE };
  /** What she has discovered, for the maps. */
  readonly known: Known;
  private readonly discovery: Discovery;
  /** What both of her maps are drawn from. */
  private readonly maps: Maps;
  /** The place she has marked and is on the way to, as the compass is told of it, and what that was worked out from. */
  private marked: { readonly aims: readonly Aim[]; readonly of: string; readonly all: readonly Aim[] } = { aims: NOWHERE, of: '', all: NOWHERE };
  private tunnelKnown: { readonly plan: NestPlan; readonly dug: number; readonly all: NestKnown } | null = null;
  private readonly offCorrection: () => void;
  private readonly offFelled: () => void;
  private readonly offLeft: () => void;
  private readonly offNo: () => void;
  private readonly offObeyed: () => void;
  /** What she points at, and who hears her (`orders/`). */
  private readonly pointer: Pointer;
  /** Whom she is winning over, and what is hers and hungry (`tame/`). */
  private readonly feeding: Feeding;
  private readonly highlight: Highlight;
  private readonly outline: Outline;
  private readonly lines: Outlined[] = [];
  /** Her marks that are shown in the world, and as they were with what quests are about. */
  private tracks: { readonly version: number; readonly moves: number; readonly aims: readonly Aim[] } = { version: -1, moves: -1, aims: NOWHERE };
  private shownMarks: { readonly marked: readonly Aim[]; readonly tracks: readonly Aim[]; readonly all: readonly Aim[] } = { marked: NOWHERE, tracks: NOWHERE, all: NOWHERE };
  private readonly lay = { version: -1, all: new Map<string, Mover | null>() };
  /** Whom she looks at closely (`inspect/`). */
  private readonly inspector: Inspector;
  /** Her feelers down on the ground, and what they tell her (`senses/`). */
  private readonly sensing: Sensing;
  /** What is said over the animals near her (Settings → DEV). Null: there are none in a room. */
  private readonly watch: AnimalWatch | null;
  /** The names over other players, and where those are whom she has marked. */
  private readonly names = new Names(() => this.surface);
  /** Says when food or water is low and far away. */
  private readonly farOff = new FarOff();
  private readonly whereabouts: Whereabouts;
  private readonly offMine: () => void;
  private readonly offSettings: () => void;
  /** What is done to a picture once it is drawn: all of it reads one copy. */
  private readonly copy: PictureCopy;
  private readonly film: Film;
  private readonly shafts: Shafts;
  private readonly night: NightVision;
  /** Whether it was dark when that was looked at last, for Night Vision that comes on by itself. Null: not yet, or it isn't to. */
  private wasDark: boolean | null = null;
  private readonly blur: SpeedBlur;
  /** What this player set for herself. */
  private readonly mine: MineBox;
  private readonly layout: LayoutBox;
  readonly keys = new PlayerKeys();
  readonly hotbar: Hotbar;
  private readonly pacing = new Pacing();
  private readonly cruise = new Cruise();
  /** What she hears of the island, and seconds until somebody listens again. */
  private readonly beds: Beds;
  private listens = 0;
  /** And of what happens in it (`sound/Hearing.ts`). */
  readonly hearing: Hearing;
  /** Where a locked ant is headed, whether she was locked last frame, and whether she has flown since she last stood on something. */
  private readonly course = new Course();
  private wasLocked = false;
  private flew = false;
  /** How long she was in the last picture, cm. */
  private long = 0;
  /** Pictures drawn so far. */
  private drawn = 0;
  private readonly feet = new THREE.Vector3();
  /** The settings her graphics were last built for, whether anything has to be built anew since, and whether the chip is at it. */
  private builtFor = '';
  private outdated = false;
  private building = false;
  /** Nothing outside the nest is drawn. */
  private under = false;
  /** How she really moved over the last few frames, cm/s, world axes. And which way the thumb wants her to go. */
  private readonly going = v3();
  private readonly wants = v3();
  /** Which way her feet are to go, over the ground and one long, or null: nowhere. */
  private pushes: Vec3 | null = null;
  /** What the thumbs asked of her in the last frame, for the recorder. */
  private readonly asked = { right: 0, ahead: 0, locked: false, steer: 0 };
  /** Take-off was pressed in this frame. */
  private takesOff = false;
  private readonly frames = new FrameCount();
  /** The last two seconds of them. */
  private readonly pace = new FrameWindow();
  /** Time the page is out of sight is in neither of them. */
  private readonly onAway = (): void => {
    this.frames.away();
    this.pace.away();
  };
  /** What Auto sharpness has come to. */
  private readonly hold = new HoldFps();
  /** And how much sharper it is deep in the nest, where that was measured. */
  private readonly sharper = new Sharper();
  /** What the camera sees, and what of the plants and the things on the ground is in it. */
  private readonly view = new View();
  /** The same view and, while the sea mirrors the land, what the eye's twin under the water sees as well: for the island and its plants, which are what is mirrored. */
  private readonly wide = new View();
  /** Where on the island that was taken from. The view itself knows it only from the drawing origin, and that may have moved since. */
  private viewed: WorldPoint = worldPoint(0, 0);
  private readonly sight = new InSight();
  /** The stress test (`dev/`). Only in her own world: in a room it would be measuring other people. */
  private readonly stress: StressBench | null;
  /** Whether this phone holds as many animals as the creature sheet asks for where she stands. Only there as well. */
  private readonly wildlife: StressBench | null;
  /** The recorder, and what the game's own code took in the last frame, ms. */
  private readonly recorder: Recorder;
  /** What takes the time in a picture, part by part. */
  private readonly slow: SlowBench;
  private readonly slowGround: SlowBench;
  private readonly auto: AutoBench;
  /** The ground in bigger triangles, while it is timed. */
  private bigger: ReturnType<GroundDetail['otherTriangles']> | null = null;
  private readonly took = { update: 0, draw: 0 };
  /** She can see it. Until then it is behind the loading screen, and nothing about frames is counted or gone by. */
  private seen = false;

  static async open(options: WorldOptions): Promise<World> {
    options.onProgress(0, 'Finding your colony');
    await options.link.ready;
    // The pictures come along with the island. If they never do, there is still an island.
    const mine = new MineBox();
    // The sounds come along with it too, from the first moment, and are waited for at the end (Joshua, 2026-12-29). Whoever has them turned off needs none.
    let heard = 0;
    const sounds = mine.now.effects > 0 ? fetched.fetch(soundFiles(), (share) => { heard = share; }) : Promise.resolve();
    const pictures = new Pictures({ gl: options.gl, base: import.meta.env.BASE_URL });
    const dressed = pictures.use(mine.now.textures, mine.now.depth);
    try {
      const look = new GroundLook(), household = prepareResidents();
      const island = await Island.load(options.link.spawn, {
        graphics: mine.now, maxAnisotropy: options.gl.capabilities.getMaxAnisotropy(), onProgress: (f, words, coming) => options.onProgress(f * ISLAND, words, coming), look,
      });
      options.onProgress(ISLAND, 'Waking your ant');
      const face = pictureOf(faceOf(options.identity.kind));
      if (options.link.status.state !== 'solo') await prepareOthers();
      else for (const kind of new Set([options.identity.kind, ...othersIn(options.link.settings.now)])) await prepareAnt(kind);
      options.onProgress(0.7, 'Calling your colony');
      // Whoever lives in the nest is the first thing there is to see. If they can't be had the nest asks again by itself.
      await Promise.race([household, new Promise((done) => setTimeout(done, HOUSEHOLD_WAIT))]);
      options.onProgress(0.8, 'Unpacking the pictures');
      await Promise.race([dressed, new Promise((done) => setTimeout(done, PICTURES_WAIT))]);
      await Promise.race([face, new Promise((done) => setTimeout(done, PICTURES_WAIT))]);
      pictures.settle();
      options.onProgress(0.92, 'Digging the tunnels');
      const world = new World(options, island, look, mine, pictures);
      options.onProgress(0.97, 'Waking the insects');
      // Without them the island is only emptier.
      await Promise.race([Promise.all([world.insects?.ready(), world.perils?.beasts.quarry.ready()]), new Promise((done) => setTimeout(done, PICTURES_WAIT))]);
      // Most of them are there by now. On a slow line the bar says how many still are to come, and after a while she goes in without the rest: they keep coming.
      const listening = window.setInterval(() => options.onProgress(SOUNDS + (1 - SOUNDS) * heard, 'Listening for your colony'), 100);
      options.onProgress(SOUNDS + (1 - SOUNDS) * heard, 'Listening for your colony');
      await Promise.race([sounds, new Promise((done) => setTimeout(done, SOUNDS_WAIT))]);
      window.clearInterval(listening);
      return world;
    } catch (error) {
      pictures.dispose();
      throw error;
    }
  }

  private constructor(private readonly options: WorldOptions, readonly island: Island, look: GroundLook, mine: MineBox, readonly pictures: Pictures) {
    this.mine = mine;
    this.beds = new Beds(mine.now.ambience / 100);
    this.hearing = new Hearing({ me: options.link.me, life: () => options.link.life, happenings: options.link.happenings, onObeyed: (hear) => options.link.onObeyed(hear), wants: wantsOf(mine.now) });
    hears(() => this.beds.heard, () => this.hearing.words);
    this.offMine = mine.onChange((s) => {
      void pictures.use(s.textures, s.depth);
      this.sharpen();
      sound.want(s.ambience > 0 || s.effects > 0);
      this.beds.setVolume(s.ambience / 100);
      this.hearing.set(wantsOf(s));
      this.passes.setFov(s.fov);
      island.setGraphics(s);
      this.setGraphics(s);
      this.film.set(filmStrength(s));
      this.shafts.set(s.shafts);
      this.nightly(s);
      island.hazy = s.shafts;
    });
    const { link, identity } = options;
    document.addEventListener('visibilitychange', this.onAway);
    this.passes = new TwoPass(options.gl, island.seam.value);
    this.passes.setFov(mine.now.fov);
    this.sharpen();
    this.copy = new PictureCopy(options.gl);
    this.film = new Film(options.gl, this.copy);
    this.film.set(filmStrength(mine.now));
    this.shafts = new Shafts(options.gl, this.copy, this.film.shared);
    this.shafts.set(mine.now.shafts);
    island.hazy = mine.now.shafts;
    this.blur = new SpeedBlur(options.gl, this.copy, this.film.shared);
    this.night = new NightVision(options.gl);
    this.nightly(mine.now);
    this.scene.fog = island.fog;
    this.scene.add(island.group);
    this.detail = new GroundDetail({
      baseHeight: (at) => island.groundAt(at), habitatAt: (at) => island.habitat.at(at), look, pictures: pictures.uniforms, sun: island.sun, sea: island.swell,
    });
    shineUniforms.uShineSky.value = island.mirror.texture;
    this.setGraphics(mine.now);
    this.scene.add(this.detail.group);
    this.home = new HomeNest({ detail: this.detail, scene: this.scene, baseHeight: (at) => island.groundAt(at), settings: options.link.settings.now, at: options.link.spawn, closed: this.closed });
    this.practice = new Practice(this.home, link);
    this.legs = new Legs(link);
    this.firsts = new Firsts(link);
    this.pupils = new Pupils(link);
    const spot = { wx: 0, wz: 0 } as Parameters<GroundDetail['heightAt']>[0] & { wx: number; wz: number };
    island.objects.layOn((wx, wz) => {
      spot.wx = wx;
      spot.wz = wz;
      return this.detail.heightAt(spot);
    });
    this.beacon = new BeaconView(this.detail, (at) => this.detail.heightAt(at));
    this.scene.add(this.beacon.group);
    this.surface = new CombinedSurface(this.detail, this.beacon, (at) => island.waterAt(at));
    this.bare = new CombinedSurface(this.detail, this.home.standing, (at) => island.waterAt(at));

    // A life begins on the floor of the nest, before the queen. Anywhere else that height says nothing, and she is put on the ground.
    this.body = newBody(identity.kind, link.spawn, this.surface.groundAt(link.spawn, this.floorAt(link.spawn)));
    this.life = new MyLife(link, this.body);
    this.herAnt = new HerAnt({
      name: link.me, body: this.body, surface: this.surface, settings: () => link.settings.now, bars: () => barsOf(link.guards.wards(link.worldMs(), link), link.settings.now),
      carries: (dt) => this.perils?.carries(this.body, dt) === true || this.fight?.carry(this.body, dt, this.pushes) === true || this.inWeb?.carries(this.body, dt, this.asked.right, this.takesOff) === true,
    });
    this.known = this.discovery = new Discovery(options.shelf, { regions: link.profile.regions, home: homeOf(link.life.home).at });
    document.addEventListener('visibilitychange', this.putAway);
    window.addEventListener('pagehide', this.putAway);
    arrive(this.body, link.stood, this.surface);
    // Whoever else is here is drawn with her feet on the ground, as long as she is near enough to be drawn at all.
    link.standsOn({
      nearest: (at, height, out) => this.surface.nearest(at, height, out),
      isNear: (at, height) => Math.hypot(at.wx - this.body.at.wx, height - this.body.height, at.wz - this.body.at.wz) < OTHERS.stand && this.detail.isLaidOut(at, height, 0.5),
    });
    this.me = new AntView(identity.kind, false, options.look);
    this.scene.add(this.me.group);
    this.loads = new Loads(this.detail, link, { body: this.body, view: this.me }, this.viewOf, (ant) => this.measureOf(ant));
    this.forage = new Forage({ link, detail: this.detail, home: this.home, surface: this.surface, habitatAt: (at) => island.habitat.at(at) });
    this.scene.add(this.forage.group);
    this.guide = new Guide({ link, detail: this.detail, home: this.home, forage: this.forage, loads: this.loads, surface: this.surface, habitatAt: (at) => island.habitat.at(at), prey: () => this.preyAbout(), tames: () => this.pupilAbout() });
    this.guideMarks = new MarkView((at) => this.detail.heightAt(at));
    this.scene.add(this.guideMarks.group, this.trailView.group);
    this.helpers = link.guest === undefined ? null : new Helpers({ link, body: this.body, view: this.me, loads: this.loads, ground: this.surface });
    this.still = new CombinedSurface(this.detail, this.detail.still, (at) => island.waterAt(at));
    // Who lives where, for all wild animals alike, and how many of them all are awake at once.
    const habitatAt = (at: WorldPoint) => island.habitat.at(at), wildlife = new Wildlife({ seed: WORLD_SEED, habitatAt, settings: () => link.settings.now }), budget = new Budget(), grounds = new Grounds(habitatAt);
    // And what all of them do while nobody looks. Whoever wakes up near her was at that until now, or isn't there because somebody has eaten it.
    const land: Land = { habitatAt, groundAt: (at) => island.groundAt(at), suits: (kind, at) => grounds.suits(kind, at) }, clockwork = new Clockwork({ seed: WORLD_SEED, wildlife, land, settings: () => link.settings.now });
    const wakes = (name: string): boolean => isThere(name, link.worldMs(), link.wild, clockwork), told = (name: string): Told | null => clockwork.told(name, link.worldMs());
    this.clockwork = clockwork;
    const pantry = new Pantry({
      plantsOf: (cx, cz, families) => {
        const grown = island.objects.populationOf({ cx, cz });
        return grown === null ? null : plantSourcesOf(grown, families);
      },
      litterAt: (at) => grounds.at(at).litter,
    });
    this.insects = this.insectsHere({
      bump: (solids) => this.detail.setMoving(solids), others: (at, height, near, into) => this.hardens(at, height, near, into),
      who: { get changes() { return link.wild.changes; }, generationOf: (name) => link.wild.generationOf(name), isIn: (name) => link.wild.isIn(name, link.worldMs()), wakes, told }, settings: () => link.settings.now, wildlife, budget, claims: (name) => link.beasts.claims(name),
    });
    if (this.insects !== null) this.scene.add(this.insects.group);
    const { insects } = this;
    this.perils = insects === null ? null : new Perils(this.beastsHere({
      link, bodyOf: (name) => this.guards.bodyOf(name) ?? this.colony.bodyOf(name), strikes: (who, body, flung, by) => {
        if (who === link.me) this.saddle.struck(flung !== null);
        this.fight?.struck(who, body, flung, by);
      },
      seats: ({ generationOf, isIn }) => seatsBy({ seed: WORLD_SEED, sitters: { generationOf, isIn: (name) => isIn(name) && wakes(name) }, settings: () => link.settings.now, wildlife, told, webs: () => (this.spinners?.near ?? NO_WEBS).map(({ name }) => name), ...land }),
      room: (species, far) => budget.room(kindFor(species), far), insects, pantry, isFought: (name) => this.fight?.isAt(name) === true, goesWith: this.goesWith, lays: this.laysDown, hears: (name) => this.fight?.hears(name),
      own: { seats: () => this.companions?.seats ?? NO_SEATS, leftOf: (name) => this.companions?.leftOf(name) ?? 0 }, helps: (name, points, by) => this.fight?.helped(name, points, by),
      lodge: (name) => this.snares?.of(name) ?? null, winds: this.winds,
    }), link, this.body);
    const put = (what: string): Put => ({ what, body: bodyOfPrey(what, link.wild, link.settings.now) });
    const spinners = this.spinners = insects === null ? null : new Spinners({
      livesIn: (cell) => spinnersIn(cell, WORLD_SEED, wildlife, land), settings: () => link.settings.now, isFine: (at) => island.readyAt(at),
      ground: new SpinGround({ seed: WORLD_SEED, land, cleared, shapes: plantShapes(), heightAt: (at) => this.detail.heightAt(at) }),
    });
    this.snares = spinners === null ? null : new Snares({
      link, near: () => spinners.near, bodyOf: this.toWeb, walks: this.walksHer, sways: (web, at, out) => this.websView?.sways(web, at, out, false) ?? set(out, 0, 0, 0), stores: (name) => {
        const { doing, on = null, keeps = [] }: Partial<Told> = (wakes(name) ? told(name) : null) ?? {};
        return { meal: doing === 'eats' && on !== null ? put(on) : null, keeps: keeps.map(put) };
      },
    });
    const { snares } = this;
    this.websView = spinners === null || snares === null ? null : new WebsView({ near: () => spinners.near, of: (name) => snares.of(name), lines: () => this.perils?.beasts.lines() ?? NO_LINES, lies: this.liesIn });
    if (this.websView !== null) this.scene.add(this.websView.group);
    this.inWeb = snares === null ? null : new InWeb(snares, link, this.surface, this.body);
    this.folk = snares === null ? null : new Folk(snares, this.surface, () => link.settings.now);
    this.rescue = snares === null ? null : new Rescue({ snares, groundAt: (at) => this.detail.heightAt(at) });
    this.strays = snares === null ? null : new Strays(snares, link);
    const beasts = this.perils?.beasts ?? null;
    this.eaters = eatersOf([insects, beasts]);
    if (beasts !== null) this.scene.add(beasts.group);
    this.carcasses = insects === null ? null : new Carcasses({
      link, loads: this.loads, viewOf: (species) => (species === 'earthworm' ? insects.worms : isHunter(species) ? beasts?.quarry ?? null : null), ask: (who, ask) => {
        if (who === link.me) link.ask(ask);
        else link.mates.ask(who, ask);
      },
    });
    this.fight = insects === null || this.carcasses === null ? null : new Fight({
      insects, carcasses: this.carcasses, detail: this.detail, home: this.home, link, scene: this.scene, baseHeight: (at) => island.groundAt(at), fighters: beasts,
    });
    this.theirs = new Theirs(link, this.insects);
    this.sharedWorms = insects === null ? null : new SharedWorms({ link, insects, fight: () => this.fight });
    this.sleepingWorms = insects === null ? null : new SleepingWorms({ link, insects, fight: () => this.fight, groundAt: (at) => this.detail.heightAt(at) });
    this.sharedSmall = insects === null ? null : new SharedSmall({ link, insects, her: () => this.body.at });
    // In a room somebody else may have seen it fall, or come upon it first.
    this.offLeft = link.onLeft(({ carcass, tunnel }) => {
      if (tunnel !== undefined) this.fight?.hearsTunnel(tunnel);
      if (carcass === undefined || this.carcasses === null) return;
      const { name } = carcass, id = insectIdOf(name) ?? name;
      if (!this.carcasses.hears(carcass, isHunter(insectParts(name)?.species ?? '') ? name : id)) return;
      if (isHunter(insectParts(name)?.species ?? '')) this.perils?.beasts.leave(name);
      else this.insects?.away(id);
    });
    // What she did for it the host has seen, and what that is worth to her.
    this.offFelled = link.happenings.on('felled', (h) => {
      if (h.who !== link.me) return;
      const { words, gain } = wordsFor(h);
      this.hud.cheer(words, gain);
    });
    // She may have left the game down in a worm's tunnel, or on a dead worm, and neither was there yet.
    if (link.remains !== null && link.stood !== null) {
      const { at, up, forward } = link.stood;
      insects?.harden({ at: worldPoint(at.x, at.z), height: at.y, length: 1 });
      arrive(this.body, { at, up, forward }, this.surface);
    }
    this.colony = new Colony({
      link, detail: this.detail, home: this.home, forage: this.forage, loads: this.loads, surface: this.surface, habitatAt: (at) => island.habitat.at(at),
      path: () => this.trailGround, gauge: (kind) => this.measures.get(kind)?.gauge(link.settings.now) ?? null, hunt: () => this.hunt, harvest: () => this.carcasses, sets: (name) => void this.fight?.calledAbout(name, 'ordered'), tunnel: () => (this.fight?.burrow.open === true ? this.fight.burrow : null), besides: () => this.guards.walkers,
    });
    this.guards = new Guards({ link, colony: this.colony, hunt: () => this.hunt, sets: (name) => void this.fight?.calledAbout(name, 'ordered'), threats: () => this.perils?.beasts.threats ?? NO_THREATS });
    this.companions = insects === null || beasts === null ? null : new Companions({
      link, beasts, insects, still: this.still, country: this.colony, hunt: () => this.hunt, sets: (name) => void this.fight?.calledAbout(name, 'ordered'), bleeds: (at, within) => pantry.finds('sap', at, within) !== null, sees: this.sees, isLaidOut: this.detail.isLaidOut, onWing: this.onWing,
    });
    const { colony } = this;
    this.guarding = new Guarding({
      name: link.me, body: this.body, colony, get abilities() { return cockpit.abilities; }, hunt: () => this.fight?.hunt ?? null, sets: (name) => void this.fight?.calledAbout(name, 'attacked'), threats: () => this.perils?.beasts.threats ?? NO_THREATS,
      worst: (name) => {
        const who = link.wild.who(name, link.settings.now);
        return who === null ? 0 : worstOf(who);
      },
      left: (name) => link.wild.leftOf(name, link.worldMs()), fastest: (name) => {
        const who = link.wild.who(name, link.settings.now);
        return who === null || !isHunter(who.species) ? 0 : (COMPANIONS.paces[who.species] as readonly [number, number])[1] * Math.sqrt(who.size);
      },
      helpers: (name) => {
        const { saddle: { mount } } = this;
        return (this.fight?.hunt?.prey === name ? this.guards.fighting : 0) + (mount instanceof Mount && mount.animal.prey === name ? 1 : 0);
      },
      drowses: (name) => link.drowsy.isKnocked(name, link.worldMs()), health: () => ({ points: link.life.health * mostOf(link.life, 'health'), share: link.life.health }),
      carries: (dt) => this.perils?.carries(this.body, dt) === true || this.fight?.carry(this.body, dt, true) === true || this.inWeb?.carries(this.body, dt) === true, bars: () => barsOf(link.guards.wards(link.worldMs(), link), link.settings.now),
      isCaught: () => this.inWeb?.isCaught === true, pulls: (dt) => this.inWeb?.wishes(this.body, { pull: false, pulls: true, flies: false, lies: false, dt }), pace: () => this.loads.speed(link.settings.now) * (this.perils?.pace ?? 1) * (this.inWeb?.pace ?? 1),
    });
    this.saddle = new Saddle({ guarding: this.guarding, link, body: this.body, companions: this.companions, seatOf: (name, out) => this.perils?.beasts.quarry.saddleOf(name, out) === true, still: this.still, jawsOf: (name, long, out) => this.perils?.beasts.quarry.jawsOf(name, long, out) === true, weighs: () => antWeighs(this.body, this.body.bag ?? 0, this.loads.heavy, link.settings.now), kept: () => this.keptBy(),
      standsOn: () => this.afoot.on, jointsOf: this.jointsOf, others: () => [...link.others(), ...this.guards.ants(), ...link.guardsAbout()].map((ant) => ({ id: ant.id, at: ant.pose.at, height: ant.pose.height, weighs: () => antWeighs(ant, 0, 0, link.settings.now) })) });
    this.highlight = new Highlight(this.detail, this.scene);
    this.outline = new Outline(options.gl);
    this.scene.add(this.outline.group);
    this.watch = insects === null ? null : new AnimalWatch({ link, insects, beasts, groundAt: (at) => this.detail.heightAt(at) });
    this.pointer = new Pointer({ link, scene: this.scene, colony: this.colony, guards: this.guards, companions: this.companions, detail: this.detail, forage: this.forage, loads: this.loads, surface: this.surface, insects: this.insects, beasts, webs: () => this.spinners?.near ?? NO_WEBS, isTorn: (web) => this.snares?.of(web)?.isTorn ?? NOT_TORN, fight: () => this.fight, dead: () => this.carcasses?.offers ?? NO_OFFERS });
    this.feeding = new Feeding({ link, eaters: this.eaters, alive: () => this.pointer.alive(), loads: this.loads, fight: () => this.fight, still: this.still, won: (it) => this.hud.trusted(it) });
    const buried = (her: Vec3): Iterable<Buried> => this.insects?.buried(her) ?? NOBODY;
    this.inspector = new Inspector({ link, pointer: this.pointer, guards: this.guards, colony: this.colony, buried, doing: (name) => this.watch?.doingOf(name) ?? '', fight: () => this.fight, tells: (name) => this.perils?.beasts.tells(name) ?? null, gives: (species) => {
      const it = this.feeding.foodFor(species);
      return it === null ? null : it.of ?? OF_LITTER;
    }, web: (name) => this.webFacts(name), rides: this.waysOn });
    this.sensing = new Sensing({
      link, scene: this.scene, surface: this.surface, alive: () => this.pointer.alive(), buried, offers: () => [...this.forage.offers(), ...(this.carcasses?.offers ?? NO_OFFERS)],
      lying: this.detail.lying, colony: this.colony, hole: () => this.fight?.hole ?? null, home: this.home, path: () => this.trailGround,
    });
    this.whereabouts = new Whereabouts({
      link, her: () => this.body, eye: () => eyeOf(this.passes.near), surface: () => this.surface, home: this.home, colony: this.colony, guards: this.guards, companions: this.companions, insects, beasts, lying: this.detail.lying,
    });
    this.maps = new Maps({
      land: { heightAt: (at) => island.groundAt(at), habitatAt: (at) => island.habitat.at(at), moundAt, cleared, populationOf: (id) => island.objects.populationOf(id), changedNear: (at, reach) => island.field.revisionNear(at, reach) },
      known: this.known, shelf: options.shelf, base: import.meta.env.BASE_URL, look: options.look ?? 'natural', below: () => this.below, home: () => link.life.home, design: () => link.settings.now.nestDesign,
      on: () => this.standsOn, beacons: () => knownTo(link.profile, link.life.home).map((b) => b.name), offers: () => this.forage.offers(), has: (name) => link.stock.has(name, link.worldMs()), neighbours: () => this.neighbours, wishes: () => this.mine.now, noTravel: this.noTravel, which: this.whereabouts.which,
    });
    this.sample();

    this.hotbar = new Hotbar({
      shelf: options.shelf, who: () => this.her, world: () => link.settings.now, fought: () => this.fight?.fought ?? Infinity, items: () => [...cockpit.items.keys()],
    });
    this.layout = new LayoutBox(() => ({ main: mainBefore(options.shelf), each: this.mine.now.buttons === 'each' }));
    this.controls = new Controls(options.host, this.mine, this.layout, this.keys, this.hotbar);
    this.camera = new AntCamera(this.passes.near);
    if (link.stood === null) this.faceHome();
    this.hud = new Hud({
      settings: link.settings,
      updates: options.updates,
      shelf: options.shelf,
      mine: this.mine,
      layout: this.layout,
      keys: this.keys,
      hotbar: this.hotbar,
      pictures,
      changeSetting: (id, value) => link.requestSettings({ [id as SettingId]: value }),
      onNamed: (id, name) => link.ask({ ask: 'names', who: id, name }),
      onSpread: (id) => link.ask({ ask: 'train', who: id, way: 'natural' }),
      asked: link.status.state === 'solo' ? undefined : { now: () => this.questions(), on: ({ no, it }, answer) => link.ask({ ask: 'answers', who: it, no, ...answer }) },
      claims: link.status.state === 'solo' ? undefined : { now: () => this.offered(), on: ({ who, generation }, claims) => link.ask({ ask: 'knock', who, generation, does: claims ? 'claim' : 'pass' }) },
      helps: { now: () => this.help, fights: () => this.fightsNow, located: () => this.maps.waypoints.isSeeking, rescue: () => (this.saddle.whyNot !== '' || this.saddle.hold === 'has' || this.saddle.hold === 'never' ? 'none' : this.saddle.hold), on: (does) => this.helps(does) },
      chat: link.status.state === 'solo' ? undefined : { talk: link.chat, me: () => link.me, people: () => link.people },
      onStress: link.status.state === 'solo' ? () => {
        if (this.under) {
          this.say(this.school === null ? 'Go out of the nest first' : NOT_IN_HERE);
          return;
        }
        this.closeTests();
        void this.stress?.start();
      } : undefined,
      onWildlife: link.status.state === 'solo' ? () => {
        const words = this.under ? (this.school === null ? 'Go out of the nest first' : NOT_IN_HERE) : asksFor(this.land) === 0 ? 'Go on dry land first' : '';
        if (words !== '') {
          this.say(words);
          return;
        }
        this.closeTests();
        void this.wildlife?.start();
      } : undefined,
      onRecord: () => {
        this.closeSlow();
        this.auto.close();
        this.recorder.start();
      },
      onAuto: () => {
        const { why } = this.spot;
        if (why !== '') {
          this.say(why, 3500);
          return;
        }
        this.closeTests();
        this.sharper.rest();
        this.auto.start();
      },
      onSlow: () => {
        this.closeTests();
        this.slow.start();
      },
      onSlowGround: () => {
        const words = this.under ? (this.school === null ? 'Go out of the nest first' : NOT_IN_HERE) : this.body.mode !== 'surface' ? 'Stand on the ground first' : this.mine.now.groundShader === 'original' ? 'Set Ground shader to Painted once first' : '';
        if (words !== '') {
          this.say(words);
          return;
        }
        this.closeTests();
        this.slowGround.start();
      },
      trials: link.status.state === 'solo' ? { life: () => link.life, tryOut: (what) => link.tryOut(what), brings: (species) => this.brings(species), livesHere: () => (this.under || this.closed !== null ? null : whoLivesHere(this.body.at, wildlife, budget)) } : undefined,
      onTravel: (to) => {
        const why = this.noTravel(to);
        if (why === '') link.ask({ ask: 'travel', to });
        else this.say(why, 3500);
      },
      noTravel: this.noTravel,
      onSchool: (way) => this.goSchool(way),
      loadout: { her: () => this.her, world: () => link.settings.now, whyKept: this.whyKept, onEquip: (id, on) => link.ask({ ask: 'equip', id, on }) },
      bag: { now: (wants) => this.bagNow(wants), on: (what) => this.bagDoes(what) },
      stats: { life: () => link.life, world: () => link.settings.now, learning: () => !hasCome(link.profile, 'spend'), onSpend: (on) => link.ask({ ask: 'spend', on }), onReset: () => link.ask({ ask: 'respec' }) },
      maps: this.maps,
      antTriangles: (detail) => this.me.trianglesAt(FINEST[detail]),
      onLeave: options.onLeave,
      version: options.version,
    });
    options.ui.append(this.hud.element);
    const bench = { scene: this.scene, ui: this.hud.element, version: options.version }, alone = link.status.state === 'solo';
    this.stress = !alone ? null : new StressBench({ ...bench, name: 'Stress test', file: 'stress', waits: 'Bringing the insects in', setUp: () => new StressRun(this.stressHere()) });
    this.wildlife = !alone ? null : new StressBench({ ...bench, name: 'Wildlife test', file: 'wildlife', waits: 'Bringing the animals in', setUp: () => this.wildlifeHere(), onOver: () => this.sharpen() });
    this.recorder = new Recorder({ ui: this.hud.element, version: options.version, moment: () => this.moment(), setup: () => this.setup() });

    const report = { ui: this.hud.element, version: options.version, conditions: () => this.slowConditions() };
    this.slow = new SlowBench({ ...report, name: 'What’s slow?', file: 'slow', steady: false, parts: () => this.slowParts() });
    this.slowGround = new SlowBench({
      ...report, name: 'What’s slow in the ground?', file: 'slow-ground', steady: true, parts: () => this.groundParts(), onOver: () => {
        this.bigger?.dispose();
        this.bigger = null;
      },
    });

    this.auto = new AutoBench({
      ...report, mine: this.mine, most: () => mostDots(window.devicePixelRatio), say: (words) => this.say(words, 3500), spot: () => this.spot,
      // Deep in the nest the ground outside isn't painted, and so is never through.
      ready: () => this.arrived >= 1 && (this.home.deep || this.mine.now.groundShader !== 'new' || this.detail.paint.sheets.settled),
    });

    this.offSettings = link.settings.onChange((s) => {
      if (this.home.isOutdated(s)) this.digAnew(s);
    });
    this.offNo = link.onNo((words) => this.say(words, 3500));
    this.offObeyed = link.onObeyed((obeyed) => {
      const { signals } = cockpit;
      // The wheel lies over the line at the top. While it is open it says it itself. And who comes to help stands under the line that says how many it takes.
      if (signals.isOpen) signals.heard = wordsOf(obeyed);
      else if (obeyed.order === 'carry' && signals.lacks !== null) signals.comes = wordsOf(obeyed);
      else this.say(wordsOf(obeyed), 3200);
    });
    this.offCorrection = link.onCorrection((truth) => {
      this.body.at = worldPoint(truth.at.wx, truth.at.wz);
      this.body.height = truth.height;
      copy(this.body.up, truth.up);
      copy(this.body.forward, truth.forward);
      this.body.mode = truth.mode;
    });
  }

  /** Whom the stick, the camera, the crosshair and the big buttons move. */
  private get steered(): Steered {
    return this.saddle.mount ?? this.herAnt;
  }

  /** The player goes about as an animal, and her own ant is so far behind it that nothing round her can be seen from there. */
  private get isFarBehind(): boolean {
    const { body: { at, height }, steered: { body: it } } = this;
    return this.saddle.how === 'steer' && Math.hypot(at.wx - it.at.wx, height - it.height, at.wz - it.at.wz) > RIDE.stuck.watches[0];
  }

  /** The tutorial anthill while she is in it: there is no other way in or out than the host's word. */
  private get closed(): typeof SCHOOL_SITE | null {
    return isIn(this.options.link.profile) ? SCHOOL_SITE : null;
  }

  /** Out of the tutorial anthill or back in. The host has the last word, but of a fight only this phone knows. */
  private goSchool(way: SchoolWay): void {
    if (way === 'visit' && (this.fight?.fought ?? Infinity) * 1000 < FOUGHT_MS) this.say(NO_TRAVEL.fought, 3500);
    else this.options.link.ask({ ask: 'school', way });
  }

  /** A height a little over the floor of the room a life begins in, or goes on in. */
  private floorAt({ wx, wz }: WorldPoint): number {
    const { nest: { plan, base }, queen } = this.home;
    return base + (Math.hypot(queen.at.wx - wx, queen.at.wz - wz) < BY_QUEEN ? queenPlace(plan) : wakePlace(plan, 0)).floor + 1.2;
  }

  /** From her feet to the middle of the queen, or null when she isn't in her room. */
  private toQueen(): Vec3 | null {
    const { home: { queen }, body } = this, to = v3(queen.at.wx - body.at.wx, queen.height + QUEEN_MIDDLE - body.height, queen.at.wz - body.at.wz);
    return Math.hypot(to.x, to.y, to.z) < BY_QUEEN ? to : null;
  }

  /** Turned to the queen if she is right there, or to the beacon she has come to, and with that in the picture. */
  private faceHome(): void {
    const to = this.toQueen() ?? this.beacon.from(this.body), far = to === null ? 0 : Math.hypot(to.x, to.z);
    if (to !== null && far > 0) set(this.body.forward, to.x / far, 0, to.z / far);
    else set(this.body.forward, 0, 0, 1);
    this.camera.startAfresh(to);
  }

  /** What of the settings is not the island's own to see to. */
  private setGraphics({ view, foliage, shadows, water, reflections, groundShader, ...reach }: MySettings): void {
    reachUniforms(reachesOf(reach), this.pictures.uniforms);
    this.paintWay(groundShader);
    // What the painted ground takes on the chip is given back where it isn't used.
    if (groundShader !== 'new') this.detail.paint.sheets.letGo();
    this.detail.setFoliage(foliage);
    this.detail.setShadow(SHADOWS[shadows].near);
    const wanted = [view, foliage, shadows, water, reflections, groundShader].join(' ');
    // Before the first picture all of it is still to come.
    if (wanted !== this.builtFor && this.drawn > 1) {
      this.outdated = true;
      this.sample();
    }
    this.builtFor = wanted;
  }

  /** One of each kind that she may come to see, for `tryAnts`. */
  private sample(): void {
    const { link, identity } = this.options;
    for (const view of this.samples.splice(0)) view.dispose();
    for (const kind of link.status.state === 'solo' ? new Set([identity.kind, 'queen', ...othersIn(link.settings.now)] as const) : [...ANT_KIND_IDS, 'queen'] as const) this.samples.push(new AntView(kind, true));
  }

  /** The ground, the big sheet beyond it and a far mound share their shader. */
  private paintWay(way: GroundShader): boolean {
    if (!this.detail.paintWay(way)) return false;
    this.island.terrain.repaint();
    // It may not be there yet.
    (this.home as HomeNest | undefined)?.view.repaint();
    return true;
  }

  /** Have the chip get ready all that the close ground may come to wear. */
  private tryGround(): void {
    const { detail, passes } = this;
    for (const _ of detail.tryOn()) drawEach([detail.parts.ground], () => passes.render(this.scene, this.island.background));
  }

  /** How much of the graphics she chose is there, 0..1: plants grow and pictures load while she plays on. */
  private get arrived(): number {
    return Math.min(this.island.objects.arrived, this.pictures.arrived);
  }

  /** The most frames a second she wants, or `null` for as many as there are. */
  get fpsLimit(): number | null {
    const { maxFps } = this.mine.now;
    // What is held back can't be timed.
    if (this.timing) return null;
    return maxFps === 'none' ? null : Number(maxFps);
  }

  /** 0..1: how much of what is round her there is. At 1 there is nothing left to wait for. */
  get settled(): number {
    if (this.drawn < 3 || this.building) return 0;
    const { arrived } = this;
    if (this.island.status().loading > 0) return 0.5 * arrived;
    // A web that isn't there yet when she opens her eyes would come out of nothing.
    return this.isOut && this.spinners?.isReady(this.body.at) === false ? 0.95 * arrived : arrived;
  }

  /** The loading screen is about to go. */
  begin(): void {
    this.seen = true;
    this.frames.clear();
    this.pace.clear();
    // The picture that ends the wait took as long as the wait.
    this.onAway();
  }

  update(rawDt: number): void {
    const began = performance.now();
    this.recorder.frame(rawDt, this.took.update, this.took.draw);
    this.slow.frame(rawDt, this.took.update + this.took.draw);
    this.slowGround.frame(rawDt, this.took.update + this.took.draw);
    this.auto.frame(rawDt);
    this.move(rawDt);
    this.took.update = performance.now() - began;
  }

  private move(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    // How long a frame takes in which the game isn't drawn says nothing about the game.
    if (this.seen && !this.hud.covers) {
      this.frames.add(rawDt);
      this.pace.add(rawDt);
      this.keepUp(rawDt);
    }
    const { link } = this.options;
    const settings = link.settings.now;
    const body = this.body;

    this.life.update(dt, hushed());
    const { down } = this.life, { inWeb } = this;
    if (this.isOut) {
      // Round her own ant, and round whom the player goes about as, if that is somewhere else.
      const other = this.saddle.how === 'steer' ? apartFrom(this.body.at, this.steered.body) : undefined;
      this.spinners?.update(this.body.at, this.seen ? WEAVES : WEAVES_FIRST, dt, other?.at ?? null);
      // The sheet of a funnel web is something to stand on, from the moment it hangs near her.
      if (this.spinners !== null && this.sheets.sees(this.spinners.near)) this.detail.setSheets(this.sheets.all.length > 0 ? this.sheets : null);
      this.snares?.begins(dt);
      // A spider on somebody else's phone has thrown silk round her, or round one of hers.
      for (const { web, who, threads } of this.snares?.takeThrown() ?? []) this.winds(web, who, threads);
    }
    if (down) this.lieStill();
    const input = this.controls.read(dt);
    const { locked } = input;
    Object.assign(this.asked, { right: input.moveX, ahead: input.moveY, locked, steer: input.steer });
    this.takesOff = input.fly;
    this.rides(dt, down);
    // On an animal, or going about as one, she does nothing else.
    const { steered, saddle: { mount } } = this, isOn = mount !== null;
    if (locked && !this.wasLocked) this.course.begin(steered.body, this.camera.ahead, input.lockX, input.lockY);
    this.wasLocked = locked;
    // The camera is the player's own. Only steering brings it round, with her.
    const turn = input.steer * STEER_RATE * dt;
    const seen = this.camera.aim(input, turn);
    const { look, right } = locked ? this.course.update(steered.body, turn, dt) : seen;
    const { wx, wz } = body.at, { height } = body;
    // On her feet the stick's rings make her pace, and which way it points is only a direction. On her wings how far it is pushed is how fast.
    const push = Math.hypot(input.moveX, input.moveY), onX = look.x * input.moveY + right.x * input.moveX, onZ = look.z * input.moveY + right.z * input.moveX, on = Math.hypot(onX, onZ);
    // Whoever of hers she is about to climb holds still for that.
    this.pushes = isOn || push < 0.02 || on < 1e-3 ? null : { x: onX / on, y: 0, z: onZ / on };
    let share: number;
    if (isFlying(steered.body)) {
      this.cruise.off();
      share = shareOfPush(push);
      this.pacing.carryOn(Math.min(levelOf(this.mine.now.pace), levelAt(steered.body, steered.body.speed, settings)));
    } else share = this.pacing.step(input.moveX, input.moveY, Math.min(levelOf(this.mine.now.pace), isOn ? Infinity : this.breathes(locked, dt, settings)), dt) > 0 ? 1 : 0;
    if (input.fly && !down && !isOn) this.say(this.life.noWings);
    // An aphid of hers right at her mouth comes before whatever else lies there.
    if (input.grab && !down && !isOn && !(this.ownAtHand !== null && this.companions?.press() === true)) this.say(this.loads.press(settings));
    if (cockpit.collect && !down && !isOn) this.say(this.loads.collect(settings));
    cockpit.collect = false;
    body.burden = burdenOf(this.loads.heavy, body, settings);
    // With her jaws on something that others have hold of too, or that she can't lift, she keeps her feet on the ground.
    const { bound } = this.loads;
    if (bound && !isOn && (input.fly || input.jump || input.rest)) this.say('Let go of it first');
    // With a hurt wing she stays on the ground, or comes down to it.
    const grounded = this.perils?.grounded === true, pace = this.loads.speed(settings) * (this.perils?.pace ?? 1) * (inWeb?.pace ?? 1);
    if (grounded && input.fly && !isOn) this.say('Your wings are hurt');
    if (grounded || inWeb?.trips === true) notesOf(body).flying = false;
    // Whatever holds her in a web, nobody hops or lies down there, and more than one thread holds her wings.
    const isHeld = inWeb !== null && inWeb.held !== null, unfolds = !grounded && inWeb?.holdsWings !== true;
    if (!down && !isOn) inWeb?.wishes(body, { pull: input.pull || (input.jump && isHeld), pulls: input.pulls, flies: input.fly, lies: input.rest, dt });
    if (inWeb?.isCaught === true) this.loads.leaves();
    // What she carries slows her down, on foot and on her wings, and so does venom.
    // Whom she feeds she keeps still for.
    const still = !isOn && this.feeding.holds(push, input.fly || input.jump || input.rest), out = push > 0 && !still ? (share / push) * (isOn ? 1 : pace) : 0;
    // For anything with her jaws she gets up first, and nobody is taken along lying down.
    if (!isOn && (input.grab || input.eat || input.wake || this.loads.taken)) body.repose = 'up';
    if (mount?.how === 'ride') this.saddle.rests(dt);
    if (this.loads.taken) tire(body, 0, settings, dt);
    // Dead, she comes down from wherever she was. On her way home she isn't anywhere yet.
    else if (down) {
      if (this.life.sleepsAt === null && inWeb?.carries(body, dt) !== true) stepAnt(body, { ...STILL, fly: isFlying(body) }, this.surface, settings, dt);
    } else {
      const wasOn = body.mode === 'surface', leaps = input.jump || (input.fly && canFly(body) && unfolds);
      // Dangling by her jaws there is nothing to hop from. They open, and a Flyer may catch herself on her wings.
      if (!isOn && leaps && this.fight?.hangs === true) this.fight.drops(body);
      steered.step({
        moveX: input.moveX * out, moveY: input.moveY * out, look, right, pace: this.pacing.level, fly: input.fly && (isOn || (!bound && unfolds)), lift: input.lift, yoke: input.yoke, jump: input.jump && !bound && !isHeld, rest: input.rest && !bound && !isHeld, turn: this.loads.turn, slowed: pace,
        ...(still ? this.feeding.nears(body, settings) : {}),
      }, dt);
      // Off an animal that goes she hops as fast as it goes, and her own hop besides.
      if (!isOn && input.jump && wasOn && body.mode === 'air') this.fight?.hops(body);
    }
    // The player is somebody else: she goes along by herself, and is as real as ever.
    const alone = mount?.how === 'steer';
    if (alone && this.saddle.isAboard) this.saddle.rests(dt);
    else if (alone && !this.saddle.holds) {
      const { x, y, z } = this.passes.near.position;
      this.guarding.step(this.camera.firstPerson ? null : { at: toWorld(local(x, z)), height: y }, dt);
    }
    // Not in somebody's jaws, nor on her own jaws at an animal: there no web has her.
    if (inWeb !== null && !this.saddle.holds && (!isOn || alone) && this.life.journey === null && this.perils?.beasts.hasIn(link.me) !== true && this.fight?.hangs !== true) inWeb.meets(body, { wants: alone ? Number(body.speed > 0.2 || inWeb.isCaught) : down ? 0 : share, way: alone ? copy(this.wants, body.forward) : set(this.wants, look.x * input.moveY + right.x * input.moveX, 0, look.z * input.moveY + right.z * input.moveX), heavy: this.loads.heavy, dt });
    if (this.life.journey === null) this.helpers?.update(cockpit.testing || this.closed !== null ? 0 : Number(this.mine.now.helpers), dt, settings);
    this.live(dt, settings);
    this.listen(dt);
    const people = link.others(), others = [...people, ...link.matesAbout(), ...this.colony.ants(), ...link.guardsAbout(), ...this.guards.ants()];
    this.loads.step(dt, settings, others, this.surface);
    this.say(this.loads.news());
    if (inWeb !== null && !down) {
      const web = inWeb.held?.web ?? null;
      inWeb.hears(web === null ? null : this.perils?.beasts.towards(web) ?? null, dt);
      const news = inWeb.news();
      if (!alone) this.say(news, 2600);
      else if (inWeb.isCaught !== this.wasCaught) this.say((this.wasCaught = inWeb.isCaught) ? 'Your ant is caught in a web' : 'Your ant is free again', 2600);
    }
    if (!down && performance.now() > cockpit.noticeUntil) this.say(this.life.news());
    // Not over a fight, nor in a web: the card would be right before what she has to see. It keeps.
    const stage = inWeb?.isCaught === true || (this.fight?.fought ?? Infinity) < CARDS_WAIT || (this.perils?.beasts.hunter ?? '') !== '' ? null : this.life.newStage(), gains = stage === null ? null : gainsOf(link.life, stage, settings);
    if (gains !== null) this.hud.grew(gains);
    // In a world of her own the others are only her helpers.
    if (link.status.state !== 'solo') this.say(this.home.warn(body, people.map((o) => o.pose)));
    if (dt > 0) {
      const k = 1 - Math.exp(-dt / 0.12);
      const { going } = this;
      set(going, going.x + ((body.at.wx - wx) / dt - going.x) * k, going.y + ((body.height - height) / dt - going.y) * k, going.z + ((body.at.wz - wz) / dt - going.z) * k);
      const by = mount instanceof Flown ? mount.body : body, most = isFlying(by) ? flightSpeedOf(by, settings) : sprintSpeedOf(by, settings);
      this.blur.update(by.speed, most, this.mine.now, dt);
    }
    if (locked) this.mindLock(dt);
    this.flew = isFlying(body) || (this.flew && body.mode === 'air');
    const pose = poseOf(body);
    link.update(down ? null : pose, body.growth);

    const length = bodyLength(body, settings), inTheWay = !this.camera.firstPerson ? this.bare : alone ? this.still : this.surface;
    // The smaller she is the nearer the camera, and then what is before her is over the top of the picture: never the queen (Joshua, 2026-12-25).
    const queen = length < this.long ? this.toQueen() : null;
    if (queen !== null) this.camera.keepIn(queen, length);
    this.long = length;
    // The picture is of whom the player moves, and by that one's length.
    // Out of her own eyes it is from where she sits.
    const byHer = !isOn || (this.camera.firstPerson && mount.how === 'ride'), shot = !byHer ? steered.body : isOn ? body : this.fight?.steady(body, dt) ?? body, long = byHer ? length : steered.length;
    // Down a worm's tunnel the camera keeps to the middle of that, and hanging on to something that throws her about it stands back.
    const rail = this.fight?.burrow.rail(shot) ?? null, full = rail !== null && this.fight?.isBeside(shot) === true, lay = { rail, full, eyes: alone ? this.eyesOf(mount) : undefined, farther: isOn ? 1 : Math.max(shareAt(body.growth, 'away'), rail === null && this.fight?.hangs === true ? 1.8 : 1) };
    this.camera.raises = this.layout.low ? RAISES : 0;
    this.camera.follow(shot, long, inTheWay, dt, lay);
    const hour = gameHour(link.worldMs(), settings);
    this.passes.sync();
    this.island.update(steered.body.at, this.passes.near.position.y, this.passes.far, hour, dt);
    this.wets(hour, dt);
    // The island may have moved the drawing origin; the camera has to follow it.
    this.camera.follow(shot, long, inTheWay, 0, lay);
    this.detail.also = alone ? apartFrom(steered.body.at, body)?.at ?? null : null;
    this.detail.update(steered.body.at, steered.body.height, dt, isOn ? steered.length : long);
    // In the air nothing is so near her eyes, and the far end is the better for it.
    this.passes.lookOut(this.camera.firstPerson && !(steered.body.mode === 'air' && steered.body.height - this.detail.heightAt(steered.body.at) > CLOSE_BY));
    this.passes.sync();
    this.stayIn(dt);
    this.discovery.update(body, this.home, dt);
    this.detail.clearTheView(this.passes.near, steered.body, long, !this.camera.firstPerson, dt);
    this.duskAndDawn();
    this.beacon.update({ at: body.at, height: body.height, eye: this.passes.near.position, sun: this.island.sunElevation, under: this.under, dt });
    this.pictures.tick(dt);

    this.me.finest = FINEST[this.mine.now.myAnt];
    this.me.growth = body.growth;
    this.me.stings = this.fight?.stings ?? 0;
    this.me.feels = Math.max(this.sensing.head, this.feeding.feels);
    this.me.work = this.loads.workOf(link.me, settings, this.me) ?? this.practice.work ?? this.feeding.work ?? this.fight?.work ?? this.forage.work;
    // On an animal's back or in its jaws she is drawn when that has moved.
    if (!this.saddle.isAboard) this.letsGo(link.me, this.me);
    if (!this.isTaken) this.me.update(this.fight?.hangs === true ? { ...pose, ...HANGING } : body.mode === 'air' && !isFlying(body) ? { ...pose, falling: true } : this.loads.taken ? { ...pose, led: true } : pose, body.travelled, settings, dt, undefined, this.surface);
    // From behind her own eyes, a wing would fill the picture.
    this.me.group.visible = (!this.camera.firstPerson || mount?.how === 'steer') && this.life.journey === null;
    this.me.closeTo(this.passes.near.position, length);
    if (this.insects !== null) {
      const { x, y, z } = this.passes.near.position;
      seePast(this.passes.near, this.me.group.visible ? this.me.group.position : null, body.up, length * 0.35, this.insects.worms.gapTo(toWorld(local(x, z)), y));
    }
    this.drawOthers(others, dt);
    const own = this.ownAtHand;
    this.loads.resting = cockpit.testing || own !== null;
    this.loads.wantsSeed = this.hud.pinned.some((q) => q.seeks?.sort === 'seed');
    this.loads.update(dt, settings, !this.camera.firstPerson);
    cockpit.grab = own === null ? this.loads.state : own === this.companions?.carries ? 'full' : 'ready';
    cockpit.hasBag = hasReached(link.profile, 'many-at-once');
    cockpit.collects = cockpit.hasBag && own === null && !down && this.loads.collects(settings);
    cockpit.cuts = this.loads.cuts;
    cockpit.stores = this.loads.stores;
    cockpit.grabs = this.loads.offers;
    // What was handed in before and is only being moved is no business of a lesson's.
    cockpit.carries = this.loads.moves ? '' : this.loads.carrying;
    this.say(this.forage.update({ body, view: this.me, length, dt, held: input.eat, own: input.reserve, here: true, idle: down || isOn || this.loads.taken || cockpit.testing }));
    this.battle(down || this.isTaken, length, settings, dt);
    const stood = this.afoot.on;
    this.afoot.sees(mount === null && body.mode === 'surface' ? this.fight?.standsOn(link.me) ?? null : null, dt);
    if (this.afoot.on !== null && this.afoot.on !== stood) cockpit.climbs += 1;
    this.saysStands();
    this.harvest(dt);
    this.stir(others, dt);
    if (mount !== null) this.followsIt(mount, shot, long, inTheWay, lay, dt, settings);
    this.drawRiders(others, settings, dt);
    this.hear(others, length, down, settings, dt);
    const sees = !down && this.life.journey === null && !cockpit.testing;
    // Going about as an animal the player points at what is before that one, and nobody hears her ant from there.
    const eyes = mount?.how === 'steer' ? mount.body : body;
    this.pointer.update({ her: eyes, dt, camera: this.passes.near, firstPerson: this.camera.firstPerson, sees, signals: sees && this.closed === null && eyes === body, under: this.under, moves: mount?.name ?? null, far: this.mine.now.glowFar });
    this.say(this.feeding.update({ body, view: this.me, length, dt, hunted: (this.perils?.beasts.hunter ?? '') !== '', idle: !sees || isOn || this.closed !== null || this.under || this.loads.taken || cockpit.caught }), 3000);
    this.inspector.update(eyes, dt, sees && this.closed === null);
    this.seesToSleepers();
    this.say(this.sensing.update({ her: body, length, not: !sees || eyes !== body ? 'Not now' : '', within: this.home.hasIn(body) || this.fight?.burrow.hasIn(body) === true, dt }));
    if (sees && this.closed === null && !this.isFarBehind) this.hud.comesNear(this.near.update(body, this.journal?.quests ?? NO_QUESTS, this.hud.pinned, this.home.hasIn(body), this.loads.carrying !== '' || this.fight?.busy === true || body.mode === 'air', dt));
    const { all: aims, marked } = this.aimsOf(down || cockpit.testing, settings, dt);
    this.guideMarks.update({ aims: this.inWorld(marked), her: eyes, eye: this.passes.near.position, dt });
    if (!this.isFarBehind) this.trails.update(aims, body, this.home.hasIn(body), dt);
    this.trailView.update(this.trails.all, length, dt);
    if (this.stress?.on === true || this.wildlife?.on === true) {
      const { x, y, z } = this.passes.near.position, eye = toWorld(local(x, z));
      this.stress?.update(rawDt, dt, eye, y);
      this.wildlife?.update(rawDt, dt, eye, y);
    }

    this.followMarks(dt);
    if (!down && !cockpit.testing && !cockpit.panelOpen && this.life.journey === null && !isIn(link.profile) && this.fight?.busy !== true)
      this.say(this.farOff.update(link.life, allowedSpeed(body, levelOf(this.mine.now.pace), body.spent, settings) * this.loads.speed(settings), dt, (bar) => this.guide.nearestFor(body, bar, settings)), BAG.far.shows * 1000);
    this.maps.update({ body: eyes, looks: cockpit.bearing, aims, needs: link.life, shown: this.mine.now.minimap || cockpit.panelOpen }, dt);
    const online = link.status.state === 'online', ways = this.closed !== null ? null : this.ways.look(body.at, link.life.home, link.profile, online ? link.regions : undefined, online ? link.status.players : undefined);
    cockpit.travel = ways !== null && body.mode === 'surface' && !down && !isHeld;
    // A few times a second is often enough for what she meets, and for what she has just done.
    if ((this.firstsAge += dt) >= FIRSTS_EVERY) {
      this.minds_();
      this.firsts.update(this.around(ways !== null, down), this.firstsAge);
      this.firstsAge = 0;
    }
    // It is filled in when she first sees it, so that nothing it says is over before then.
    if (!this.seen) this.hud.warm();
    else this.hud.update({
      body, ...(alone ? { looks: eyes } : {}), life: link.life, end: this.life.end, topSpeed: topSpeedOf(body, settings), place: this.placeWords, clock: clockText(hour),
      link: link.status, fps: this.frames.now, slowest: this.frames.slowest, lately: this.pace, sharpness: this.sharpness, triangles: this.passes.triangles.now, loadingSquares: this.closed !== null ? 0 : this.island.status().loading,
      arrived: this.arrived, prey: this.preyFar(dt), journal: this.herJournal(), aims: this.withMarked(aims, down || cockpit.testing), wayOf: this.wayOf, within: this.home.hasIn(body) || this.fight?.burrow.hasIn(body) === true, school: this.schoolNow(), worldMs: link.worldMs(), bears: { jaws: this.loads.heavy, bag: body.bag ?? 0, pack: packFor(body, settings) }, foe: this.fight?.now ?? null, call: this.heedCall(down), guards: this.mine.now.guardWords ? [...this.guards.lines, ...(this.companions?.lines ?? NO_WORDS)] : NO_WORDS, ways, journey: this.life.journey,
    });
    this.takeUp(dt);
  }

  /** Why she can't travel there just now, as far as this phone knows, or ''. The host is asked all the same, and has the last word. */
  private readonly noTravel = (to: string): string => {
    if (this.closed !== null) return isVisiting(this.options.link.profile) ? 'Leave the tutorial anthill first' : 'Finish the tutorial first';
    const { body, loads, options: { link } } = this, fought = (this.fight?.fought ?? Infinity) * 1000;
    const no = whyNot({ dead: this.life.down, profile: link.profile, home: link.life.home, at: body.at, holds: loads.taken || loads.carrying !== '', still: body.mode === 'surface' && body.speed < STANDS ? Infinity : 0, since: Infinity, fought }, to);
    return no === null ? '' : no === 'fought' ? `You’ve just been in a fight. Wait ${Math.ceil((FOUGHT_MS - fought) / 1000)} s` : NO_TRAVEL[no];
  };

  /** What she is in under the ground, for her maps. Of a worm's tunnel she knows all there is of it by now. */
  private get below(): Below | null {
    const { body, home, fight, known } = this, tunnel = fight?.burrow.hasIn(body) === true ? fight.burrow.nest : null, dug = fight?.burrow.pieces ?? 0;
    if (tunnel !== null) {
      const { plan } = tunnel;
      if (this.tunnelKnown?.plan !== plan || this.tunnelKnown.dug !== dug) this.tunnelKnown = { plan, dug, all: allOf(plan, dug) };
      return { name: 'tunnel', at: tunnel.at, base: tunnel.base, plan, known: this.tunnelKnown.all };
    }
    return home.hasIn(body) ? { name: home.site.name, at: home.nest.at, base: home.nest.base, plan: home.nest.plan, known: known.nest(home.site.name) } : null;
  }

  /** The other ants, for her maps. In a world of her own they are her helpers, out of her own nest. In a room nobody is anybody's friend until there are groups. */
  private get neighbours(): readonly Neighbour[] {
    const { body, home, colony, options: { link } } = this, within = home.hasIn(body), alone = link.status.state === 'solo';
    // Of those who live in her nest she knows where they are as long as there is no ground between.
    const mates = [...link.matesAbout(), ...colony.ants(), ...this.guards.ants()].filter(({ pose }) => home.hasIn(pose) === within);
    return [...link.others(), ...mates].map(({ id, name, pose: { at, height } }) => ({ id, name, at, height, friend: alone || isMate(id) || isOwn(id, link.me) ? 'nest' as const : undefined })).concat(this.saddle.how === 'steer' ? [{ id: link.me, name: 'Your ant', at: body.at, height: body.height, friend: 'nest' as const }] : []).concat((this.companions?.left ?? []).map(({ name: id, r: { name }, at, height }) => ({ id, name, at, height, friend: 'nest' as const })));
  }

  /** Those who live in her nest go about their business. */
  private live(dt: number, settings: WorldSettings): void {
    const { body, home, shownAims } = this;
    this.mindDanger(dt, bodyLength(body, settings));
    // On her way somewhere, and while something is measured, nobody else stirs.
    if (this.life.journey !== null || cockpit.testing) return;
    const { x, y, z } = this.passes.near.position, isCaught = this.inWeb?.isCaught === true;
    this.rescue?.aims(isCaught ? this.options.link.me : this.friendInWeb(), this.called < CALLED_FOR ? 'called' : isCaught ? 'attacked' : 'hers');
    this.called += dt;
    this.colony.update({
      her: body, length: bodyLength(body, settings), dt, eye: { at: toWorld(local(x, z)), height: y }, outside: home.outside,
      shown: shownAims.quests.flatMap((a) => (a.sort === 'seed' ? [a.at] : [])), trouble: this.danger.home?.at ?? null,
    });
    // Whoever goes with her sees by herself that a web has her.
    const { landed } = cockpit.abilities.now('bite'), bit = landed !== this.bites || this.fight?.hangs === true || isCaught;
    this.bites = landed;
    this.guards.update({ her: body, dt, eye: this.camera.firstPerson ? null : { at: toWorld(local(x, z)), height: y }, fights: bit, gone: this.life.down, young: body.growth < untilBy(settings), gathers: settings.guardGathers === 1 });
    this.folk?.update([...this.guards.walkers, ...this.colony.awake], this.isElse, dt);
    const news = this.guards.takeNews();
    if (news?.queen === true) this.hud.queenSays(news.words);
    else if (news !== null) this.say(news.words, 2500);
  }

  /** What there is to bite for those who help. While a web has HER that comes first: whatever is after her comes along the threads, where nobody on the ground gets at it. */
  private get hunt(): Hunt | null {
    const fight = this.fight?.hunt ?? null, web = this.rescue?.hunt ?? null;
    return this.inWeb?.isCaught === true ? web ?? fight : fight ?? web;
  }

  /** Somebody else has that one just now, and no web does. */
  private readonly isElse = (who: string): boolean => this.rescue?.holds(who) === true || this.perils?.beasts.hasIn(who) === true || (this.fight?.hangsOn(who) ?? null) !== null;

  /** What one of hers, or she herself, is to a web, by name. Null: she isn't here. */
  private readonly toWeb = (who: string): Body | null => {
    const { link } = this.options, body = who === link.me ? this.body : this.guards.bodyOf(who) ?? this.colony.bodyOf(who) ?? this.elsewhere(who);
    return body === null ? null : antBody(body, link.settings.now);
  };

  /** An ant that another phone walks, or null: there is none of that name near. */
  private elsewhere(who: string): RemoteAnt | null {
    const { link } = this.options, is = ({ id }: RemoteAnt): boolean => id === who;
    return link.others().find(is) ?? link.guardsAbout().find(is) ?? link.matesAbout().find(is) ?? null;
  }

  /** Does this phone say how that one is held in a web: she herself, whoever goes with her, and every animal it thinks for? */
  private readonly walksHer = (who: string): boolean => {
    const { link } = this.options;
    return who === link.me || (sortOf(who) === 'insect' ? link.beasts.isMine(who) : isOwnName(who) ? link.beasts.ownOf(who) === null : this.guards.bodyOf(who) !== null || this.colony.bodyOf(who) !== null);
  };

  /** How somebody with silk round her lies there, as she is drawn. Null: nobody here knows. */
  private readonly liesIn = (who: string): Lies | null => {
    const { link: { me, settings } } = this.options, body = who === me ? this.body : this.guards.bodyOf(who) ?? this.colony.bodyOf(who);
    if (body !== null) {
      const long = bodyLength(body, settings.now);
      return { at: middleOfHer(body, long, v3()), up: body.up, ahead: body.forward, long };
    }
    const ant = this.elsewhere(who);
    if (ant !== null) {
      const { pose: { at, height, up, forward } } = ant, long = bodyLength(ant, settings.now);
      return { at: middleOfHer({ at, height, up }, long, v3()), up, ahead: forward, long };
    }
    return this.strays?.lies(who) ?? null;
  };

  /** The spider of that web has thrown silk round somebody. Whoever held on to something lets go of it. */
  private readonly winds = (web: string, who: string, threads: number): void => {
    if (this.snares?.winds(web, who, threads) !== true) return;
    this.fight?.wrapped(who);
    this.rescue?.leave(who);
  };

  /** The nestmate or guardian near her whom a web holds, by name, or null. */
  private friendInWeb(): string | null {
    const { body, snares, options: { link: { me } } } = this;
    return snares === null || snares.isQuiet ? null : snares.nearestHeld(v3(body.at.wx, body.height, body.at.wz), FRIENDS, FRIENDS, isFriend(me))?.who ?? null;
  }

  /** What the place she is at sounds like. It changes slowly, so a few times a second will do. */
  private listen(dt: number): void {
    this.listens += dt;
    if (this.listens < LISTENS) return;
    const { body, home, fight, island } = this, habitat = island.habitat.at(body.at), nest = home.hasIn(body) ? home.nest : fight?.burrow.hasIn(body) === true ? fight.burrow.nest : null;
    const out = nest === null ? 0 : Math.min(...nest.plan.mouths.map(({ at }) => Math.hypot(nest.at.wx + at.x - body.at.wx, nest.base + at.y - body.height, nest.at.wz + at.z - body.at.wz)));
    const ground = Math.max(0, habitat.elevation), queen = nest === home.nest ? nest.plan.rooms.find((r) => r.name === 'queen') : undefined;
    // In a nest the outside is dull and soon gone, and the nest has sounds of its own (`sound/nestSound.ts`).
    const within = this.hearing.nest({ toMouth: nest === null ? null : out, sees: !this.under, queen: queen !== undefined && nest !== null && isInRoom(queen, body.at.wx - nest.at.wx, body.height - nest.base, body.at.wz - nest.at.wz), rain: island.weather.rainMmHr }, this.listens);
    this.beds.dull(within.dull);
    this.beds.play(mixAt({
      habitat, height: ground / UNITS_PER_METRE, shore: habitat.coastDistance / UNITS_PER_METRE, over: Math.max(0, body.height - ground) / UNITS_PER_METRE, night: nightAt(island.sunElevation), inside: within.inside,
    }), this.listens);
    this.listens = 0;
  }

  /** What of this frame can be heard: her own body, her jaws, and whoever is near (`sound/Hearing.ts`). */
  private hear(ants: readonly RemoteAnt[], length: number, down: boolean, settings: WorldSettings, dt: number): void {
    const { body, island, detail, home, fight, insects, perils } = this, flying = isFlying(body);
    this.hearing.frame({
      body, flying, climb: this.going.y, length, top: flying ? flightSpeedOf(body, settings) : sprintSpeedOf(body, settings), still: down || this.life.journey !== null || cockpit.testing, eye: this.passes.near, dt,
      ants, lengthOf: (ant) => bodyLength(ant, settings), insects: () => (this.under ? NO_ANIMALS : insects?.about ?? NO_ANIMALS), beasts: () => (this.under ? NO_BEASTS : perils?.beasts.about ?? NO_BEASTS),
      caught: this.inWeb?.isCaught === true, carrying: this.loads.carrying, foe: fight?.now?.name ?? null,
      footing: () => {
        const habitat = island.habitat.at(body.at);
        return { inside: home.hasIn(body) || fight?.burrow.hasIn(body) === true, on: detail.underfoot(body.at, body.height)?.batch.family ?? null, shore: habitat.coastDistance / UNITS_PER_METRE, height: Math.max(0, habitat.elevation) / UNITS_PER_METRE, bare: habitat.bare, forest: habitat.forest };
      },
    });
  }

  /** Is there something near that she had better not go up to by herself? */
  private mindDanger(dt: number, length: number): void {
    const { insects, danger, body, fight, home: { nest }, options: { link } } = this;
    danger.gone += dt;
    danger.wait -= dt;
    if (insects === null || danger.wait > 0) return;
    danger.wait = DANGER_EVERY;
    const { sees } = COLONY_NUMBERS.call, worm = this.under ? null : dangerNear(insects, body.at, body.height, length, sees), near = this.under ? null : this.perils?.beasts.nearest(body.at, body.height, worm?.far ?? sees) ?? worm;
    if (near !== null) danger.gone = 0;
    if (near !== null || danger.gone > DANGER_FOR) {
      const who = near === null ? null : link.wild.who(near.name, link.settings.now);
      // How strong it is she had better know before she goes for it.
      danger.near = near === null || who === null ? near : { ...near, what: calledOf(who) };
    }
    // One of hers looks for trouble, and there it is.
    if (danger.near !== null && danger.near.far < ORDERS.prowls && fight?.hunt === null && (this.guards.prowls || this.colony.prowls || this.companions?.prowls === true)) fight.calledAbout(danger.near.name, 'prowls');
    danger.home = this.under ? null : dangerNear(insects, nest.at, nest.base + nest.plan.mound.height, length, COLONY_NUMBERS.ranges.far);
  }

  /** What there is to call her nestmates about, and what has come of a call. In the tutorial anthill that is a husk, once it is time to learn it. */
  private toCallAbout(down: boolean): { readonly about: string; readonly now: CallNow } {
    const { danger, fight, options: { link: { mates: { callNow }, profile } } } = this;
    if (this.closed !== null) return { about: this.practice.beside && asks(profile, 'call') ? HUSK_NAME : '', now: callNow };
    if (fight?.now?.health === 0) return { about: '', now: QUIET };
    // What has hold of her comes before whatever else is near.
    const inWeb = this.inWeb?.isCaught === true || (danger.near === null && this.rescue?.hunt != null);
    return { about: down ? '' : inWeb ? 'Spider’s web' : danger.near?.what ?? (fight?.hunt == null ? '' : fight.now?.name ?? ''), now: this.guards.answering(callNow) };
  }

  private callForHelp(): void {
    const { body, danger } = this, { mates } = this.options.link, near = this.inWeb?.isCaught === true ? null : danger.near;
    if (mates.callNow.state !== 'quiet') return;
    this.called = 0;
    this.guards.called();
    mates.call(v3(body.at.wx, body.height, body.at.wz), near?.name ?? '');
    this.fight?.calledAbout(near?.name ?? '');
  }

  /** Where she is, for the top of the screen. */
  private get placeWords(): string {
    const { closed } = this;
    return closed === null ? territoryName(territoryAt(this.steered.body.at)) : homeWords(closed.name);
  }

  /** The same one until something in it changes. */
  private schoolNow(): SchoolNow | null {
    const { profile } = this.options.link, was = this.school;
    if (!isIn(profile)) return (this.school = null);
    const visits = isVisiting(profile), through = hasLearnedAll(profile), mayGo = visits || this.options.link.settings.now.allowSkipping > 0;
    if (was === null || was.visits !== visits || was.through !== through || was.mayGo !== mayGo) this.school = { visits, through, mayGo };
    return this.school;
  }

  /** What she is, and what she has put away. */
  private get her(): Equipped {
    const { caste, speciesId, growth, unequipped } = this.options.link.life;
    return { kind: caste, speciesId, growth, unequipped };
  }

  /** Why she can't put anything away (`on` false) or take it up just now, in words, or ''. The host goes by the same, but doesn't know the ground. */
  private readonly whyKept = (on: boolean): string => {
    const { home, body, closed, options: { link: { life } } } = this, own = home.site.name === homeOf(life.home).name && home.hasIn(body);
    return whyKept({ dead: this.life.down, shelter: closed !== null ? 'school' : own ? 'nest' : null, fought: (this.fight?.fought ?? Infinity) * 1000 }, on);
  };

  /** Her jaws, and what they have hold of. */
  private battle(down: boolean, length: number, settings: WorldSettings, dt: number): void {
    const { fight, body, me } = this, { abilities } = cockpit, busy = down || cockpit.testing || this.loads.taken || this.loads.carrying !== '' || this.life.journey !== null;
    // In the tutorial anthill there is nobody to fight, and there are husks to try it on.
    abilities.step(dt, body, settings, this.options.link.life);
    this.practice.update({ body, view: me, length, dt, idle: busy || this.closed === null });
    this.legs.update(body, this.mine.now.pace);
    cockpit.foe = abilities.now('bite').shown;
    if (fight === null || this.closed !== null) return;
    // With something in her jaws already, and down in her own nest, there is nothing to bite.
    const idle = busy || this.under, full = this.loads.carrying !== '' && !(down || cockpit.testing || this.loads.taken || this.life.journey !== null || this.under);
    const said = fight.update({ body, view: me, length, dt, idle, full, snag: (jaws) => this.inWeb?.snagAt(jaws) ?? null });
    // What her ant is at by herself isn't told as if the player did it.
    if (this.saddle.how !== 'steer') this.say(said);
    cockpit.foe = !idle && fight.targets;
  }

  /** Is there anything to call her nestmates about, and does she? */
  private heedCall(down: boolean): { readonly about: string; readonly now: CallNow } {
    const { abilities } = cockpit, call = this.toCallAbout(down), can = call.about !== '' && call.now.state === 'quiet' && isEquipped(this.options.link.life, 'call');
    abilities.offer('call', can, can);
    cockpit.signals.noHelp = can ? '' : !isEquipped(this.options.link.life, 'call') ? putAway('call') : call.now.state === 'none' ? 'Nobody can come just now' : call.now.state !== 'quiet' ? 'They’re on their way already' : 'There’s nothing dangerous near';
    if (abilities.wish('call') === 'does' && can) {
      this.callForHelp();
      abilities.did('call');
    }
    return call;
  }

  /** What is left of dead animals, and what of it her mouth is at. */
  private harvest(dt: number): void {
    const { carcasses, forage, loads } = this;
    if (carcasses === null) return;
    carcasses.update(dt);
    forage.carcass = carcasses.offers;
    loads.carrion = this.under ? null : carcasses.carrionAt(forage.at);
  }

  /** What she is shown the way to, each place once. The same lists until something in them changes. */
  private aimsOf(none: boolean, settings: WorldSettings, dt: number): World['shownAims'] {
    const { body, fight, shownAims: was } = this, prey = none ? NOWHERE : fight?.aims(body) ?? NOWHERE;
    // In a fight, and down a worm's tunnel, there is only that and the way out.
    // Far behind her animal she seeks nothing: what her quests ask for is where it was last seen from here. To look round both would cost the phone twice.
    const quests = none || fight?.busy === true || fight?.burrow.hasIn(body) === true ? NOWHERE : this.isFarBehind ? was.quests : placesOf(this.guide.update(body, this.hud.pinned, settings, dt));
    if (quests !== was.quests || prey !== was.prey) {
      const all = prey.length === 0 ? quests : [...prey, ...quests];
      this.shownAims = { quests, prey, all, marked: all.filter((a) => a.quest !== 'prey' || a.shape !== 'take') };
    }
    return this.shownAims;
  }

  /** Her marks go where what they are on is by now. And with the card of somebody open she can mark that one, or take the mark off again. */
  /** How things stand with what the lessons for a first time are about (`lessons/Firsts.ts`). `ways`: she could travel from here. */
  private around(ways: boolean, down: boolean): Around {
    const { body, options: { link }, maps: { waypoints } } = this, { signals, looks } = cockpit, heard = signals.isOn && signals.count('all') > 0, aimed = signals.live;
    // A web is met when her crosshair is on one, or she is nearly in it.
    let tracked = 0, web = cockpit.sees.on?.sort === 'web';
    for (const { on } of waypoints.all) if (on !== null && LIVING.has(sortOf(on))) tracked += 1;
    for (const { web: { at } } of this.spinners?.near ?? NO_WEBS) web ||= Math.hypot(at.x - body.at.wx, at.y - body.height, at.z - body.at.wz) < NEAR.web;
    return {
      up: !down,
      meets: {
        // She has hold of it and it stays where it is, or she points at something that says how many ants it takes.
        heavy: heard && (signals.lacks !== null || isHeavy(aimed) || isHeavy(cockpit.sees.near)), allies: heard, points: pointsLeft(link.life) > 0, hurt: link.life.health <= NEAR.hurt,
        hunter: (this.perils?.beasts.hunter ?? '') !== '', tameable: this.feeding.winnable, sleeper: this.pupils.now.awake || this.pupils.now.asleep, ways: ways && this.life.journey === null, web,
      },
      does: { sense: this.sensing.isOn, mark: waypoints.all.length - tracked, track: tracked, tend: this.feeding.beside, ways: this.hud.travels, web: looks.whom?.sort === 'web' && looks.card !== null, likes: this.sensing.isOn && looks.card !== null && looks.whom?.sort === 'insect' && this.pupils.isOne(looks.whom.name) },
    };
  }

  // ---- Her bag (`bag/`) --------------------------------------------------------------------------------

  /** What stands on its page: what she has, and who is near enough to give something to. Null: she has none where she is. */
  private bagNow(wants = ''): BagNow | null {
    const { body, loads, options: { link } } = this, { life } = link, settings = link.settings.now;
    if (this.life.down) return null;
    const others: BagOther[] = [], farTo = (at: WorldPoint, height: number): number => Math.hypot(at.wx - body.at.wx, height - body.height, at.wz - body.at.wz);
    // Hers and those of others that she may use, wherever each of them is walked.
    const near = [...(link.hers.now ?? []), ...link.hers.lent.map(({ it }) => it)].flatMap((r) => {
      const at = this.companions?.find(r.id) ?? link.beasts.placeOf(r.id);
      return at === null || at === undefined || !(['deposit', 'withdraw', 'train'] as const).some((what) => link.hers.may(r.id, what)) ? [] : [{ r, far: farTo(at.at, at.height) }];
    }).filter(({ far }) => far <= BAG.reach).sort((a, b) => a.far - b.far);
    for (const { r } of near) others.push({ ...this.sharingOf(r), id: r.id, title: r.name, sort: 'creature', bag: r.bag ?? [], most: bearsOf(r, sumOf(r.points.wild, r.points.bonus, r.points.earned), settings), why: !link.hers.may(r.id, 'deposit') && !link.hers.may(r.id, 'withdraw') ? 'You may not use its inventory' : isUp(r) ? '' : 'It can’t take anything just now', own: r });
    const asked = others.some(({ id }) => id === wants) ? undefined : link.hers.now?.find(({ id }) => id === wants);
    if (asked !== undefined) others.push({ ...this.sharingOf(asked), id: asked.id, title: asked.name, sort: 'creature', bag: asked.bag ?? [], most: bearsOf(asked, sumOf(asked.points.wild, asked.points.bonus, asked.points.earned), settings), why: 'It is too far away to give it anything', own: asked });
    // One that sleeps and that she may feed: what lies before it is its bag, and nothing is taken back.
    for (const name of link.drowsy.names()) {
      const now = link.drowsy.of(name, link.worldMs(), settings), spot = now?.d.spot, attempt = now?.d.attempt;
      if (now?.asleep !== true || attempt === undefined || spot === undefined || farTo(worldPoint(spot.x, spot.z), spot.y) > reachTo(now.who)) continue;
      const { species } = now.who;
      others.unshift({
        id: name, title: calledOf(now.who), sort: 'sleeper', most: 0, why: '', wants: foodWord(species), eats: (it) => (it.of !== '' ? takesFood(species, it.of) : isRotting(it.look) && takesFood(species, OF_LITTER)), drinks: takesFood(species, OF_CROP),
        bag: attempt.bag.flatMap(({ of, many }, i) => Array.from({ length: many }, (_, k) => ({ name: `${i} ${k}`, mg: TORPOR.food.portion / HARVEST.perMg, ...(of === OF_LITTER ? { look: LOOK.leaf } : { look: LOOK.meat, piece: { of, mg: 1, worth: TORPOR.food.portion } }) }))),
        says: `Taming ${Math.floor(100 * Math.min(1, attempt.trust / needOf(now.who.species, now.who.level)))}% · effectiveness ${Math.floor(100 * attempt.well)}% · likes ${likesBest(species).toLowerCase()}`,
      });
    }
    if (isIn(link.profile)) {
      const { at, wide } = roomIn('food');
      if (Math.hypot(at.wx - body.at.wx, at.wz - body.at.wz) <= wide) others.push({ id: SCHOOL, title: 'Food store', sort: 'store', bag: [], most: Infinity, why: '', onlyFood: true });
    }
    const on = cockpit.sees.on, home = life.home, site = home === null ? null : siteOf(home);
    const ant = on !== null && on.sort === 'ant' && Math.hypot(on.at.x - body.at.wx, on.at.y - body.height, on.at.z - body.at.wz) <= BAG.reach ? on : null;
    if (ant !== null) others.push({ id: ant.name, title: ant.title.split(' · ')[0], sort: 'ant', bag: [], most: 0, why: '' });
    if (home !== null && site !== null && !isSchool(home) && Math.hypot(site.at.wx - body.at.wx, site.at.wz - body.at.wz) <= BAG.near) others.push({ id: home, title: 'Colony storage', sort: 'store', says: `Colony food ${Math.floor(link.stock.left(home, link.worldMs()))}`, bag: link.stores.get(home) ?? [], most: Infinity, why: '' });
    const jaws = loads.inJaws, piece = jaws === null ? undefined : link.things.get(jaws.name)?.piece;
    return { bag: life.bag ?? [], jaws: jaws === null ? null : { ...jaws, ...(piece === undefined ? {} : { piece }) }, most: packFor(body, settings), lifts: mostFor(body, settings), food: inCrop(life, 'honeydew'), water: inCrop(life, 'water'), others, settings };
  }

  /** In a room: who else may do what with one of hers, for its page. And of one that is somebody else's, whose it is. */
  private sharingOf({ id }: Recruited): Pick<BagOther, 'sharing' | 'theirs'> {
    const { link } = this.options, own = link.hers.of(id), lent = own === null ? link.hers.lentOf(id) : null;
    if (lent !== null) return { theirs: { by: this.nameOf(lent.by), trains: lent.may.includes('train'), puts: lent.may.includes('deposit'), takes: lent.may.includes('withdraw') } };
    return own === null || !link.beasts.isShared ? {} : { sharing: { people: link.people.filter((p) => p.id !== link.me), team: own.team ?? NO_TEAM, shares: own.shares, worldMs: link.worldMs() } };
  }

  /** What the player of that name is called. */
  private nameOf(who: string): string {
    return this.options.link.people.find(({ id }) => id === who)?.name ?? 'somebody else';
  }

  /** What others ask her about her animals, for the card. */
  private questions(): readonly Question[] {
    const { link } = this.options, { asked } = link.hers;
    return asked.length === 0 ? NO_ASKED : asked.map(({ no, by, it, what, until }) => ({ no, it, called: link.hers.of(it)?.name ?? 'it', by: this.nameOf(by), what, left: (until - link.worldMs()) / (OWNING.asks.waits * 1000) }));
  }

  /** One that is tamed and that she is asked about before anybody else, for its card. */
  private offered(): ClaimOffer | null {
    const { link } = this.options, { drowsy, settings } = link;
    if (drowsy.size > 0) for (const name of drowsy.names()) {
      const claim = drowsy.claimOf(name), who = claim?.mine === true ? link.wild.who(name, settings.now) : null, seconds = ((claim?.till ?? 0) - link.worldMs()) / 1000;
      if (who !== null && seconds > 0) return { who: name, generation: who.generation, called: calledOf(who), seconds, left: seconds / Math.max(1, settings.now.claimFirst) };
    }
    return null;
  }

  private bagDoes(what: BagDoes): void {
    const { loads, options: { link } } = this, { inJaws } = loads;
    switch (what.does) {
      case 'collect': return this.say(loads.collect(link.settings.now));
      case 'lays':
        if (inJaws !== null && sortOf(what.with) === 'insect') return this.lays(what.with, [inJaws.name]);
        if (inJaws !== null) link.ask({ ask: 'bag', does: 'lays', thing: inJaws.name, mg: inJaws.mg, look: inJaws.look, with: what.with });
        return;
      case 'drop': return link.ask({ ask: 'bag', does: 'out', names: what.names, at: loads.beforeHer, ...(what.with === undefined ? {} : { with: what.with }) });
      case 'share':
        if (sortOf(what.with) !== 'insect') return link.ask({ ask: 'share', what: what.what, to: what.with });
        return this.lays(what.with, [DROP]);
      case 'train': return link.ask({ ask: 'train', who: what.with, on: { [what.stat]: 1 } });
      case 'spreads': return link.ask({ ask: 'train', who: what.with, way: 'natural' });
      case 'anew': return link.ask({ ask: 'train', who: what.with, anew: true });
      case 'gives':
        if (sortOf(what.with) === 'insect') return this.lays(what.with, what.names);
        return link.ask({ ask: 'bag', does: 'gives', names: what.names, with: what.with });
      case 'shares': return link.ask({ ask: 'shares', who: what.with, what: what.what, whom: what.whom });
      case 'recalls': return link.ask({ ask: 'recalls', who: what.with, from: what.from });
      default: link.ask({ ask: 'bag', does: what.does, names: what.names, with: what.with });
    }
  }

  /** Before one that sleeps she lays these, one after another. */
  private lays(who: string, gives: readonly Gift[]): void {
    const { link } = this.options, d = link.drowsy.written(who);
    if (d !== null) for (const one of gives) link.ask({ ask: 'knock', who, generation: d.generation, does: 'food', gives: one });
  }

  /** Over those that sleep near her, that they do. Not over the one whose card is open, nor the one the crosshair is on: there it stands already. */
  private sleepers(camera: THREE.PerspectiveCamera): readonly AnimalTag[] {
    const { link } = this.options, high = 2 * Math.tan((camera.fov * Math.PI) / 360), out: AnimalTag[] = [];
    /** Its middle, and how big it is there. */
    const over = (name: string, at: WorldPoint, height: number, round: number): void => {
      const claim = link.drowsy.claimOf(name);
      if (cockpit.looks.whom?.name === name || (claim !== null && cockpit.sees.on?.name === name)) return;
      const { lx, lz } = toLocal(at), p = new THREE.Vector3(lx, height + round, lz), far = p.distanceTo(camera.position), look = sizeAt(far), r = round / (high * Math.max(1, far));
      p.project(camera);
      const x = (p.x + 1) / 2, y = (1 - p.y) / 2, now = link.drowsy.of(name, link.worldMs(), link.settings.now), trust = now?.d.attempt?.trust ?? 0;
      if (look === null || now === null || p.z >= 1 || x < 0 || x > 1 || y < 0 || y > 1) return;
      out.push({ name, x, y, round: r, low: r, words: claim !== null ? `${UNCLAIMED} · ${clockWords((claim.until - link.worldMs()) / 1000)}` : trust > 0 ? `Unconscious · ${Math.floor((100 * trust) / needOf(now.who.species, now.who.level))}%` : 'Unconscious', strong: false, player: { color: '#cdb2f8', ...look } });
    };
    for (const { name, at, height, species, size, act } of this.perils?.beasts.about ?? []) if (act === 'sleeps' || link.drowsy.isUnclaimed(name)) over(name, at, height + TRUNKS[species].middle * size, TRUNKS[species].round * size);
    for (const { name, at, round } of this.sleepingWorms?.seen() ?? []) over(name, worldPoint(at.x, at.z), at.y, round);
    return out;
  }

  /** Portions each of them has eaten, as far as it has been told. */
  private readonly ate = new Map<string, number>();

  // ---- On an animal, and as one (`control/`) ----------------------------------------------------------

  /** Before anybody moves: is she on one, and what do the buttons want of it? */
  private rides(dt: number, down: boolean): void {
    const { saddle, options: { link } } = this, { steers } = cockpit;
    const inJaws = this.perils?.beasts.hasIn(link.me) === true, was = saddle.mount;
    if (was !== null && inJaws) saddle.struck(true);
    if (inJaws) saddle.torn();
    if (this.inWeb?.isCaught === true) saddle.slips();
    if (was?.how === 'steer' && inJaws && !this.wasInJaws) this.say('Something has hold of your ant', 3000);
    this.wasInJaws = inJaws;
    if (steers?.leaves === true) saddle.ends();
    if (steers?.lifts === true) saddle.takes();
    saddle.update(dt, down || this.life.journey !== null || !this.isOut, link.life);
    const { mount } = saddle;
    if (mount !== was && (mount ?? was)?.how === 'steer') this.goesOver(was?.body ?? this.body, mount?.body ?? this.body, mount === null);
    if (mount === null) {
      this.help = null;
      if (was?.how === 'steer') this.leavesIt(was.name);
      // Or somebody else has had it, and it is where that one left it.
      const back = this.companions?.takeReturned() ?? null;
      if (back !== null) this.leavesIt(back);
      this.locatesIt();
      cockpit.steers = null;
      this.say(saddle.news(), 3000);
      return;
    }
    if (this.left !== null) {
      this.left = null;
      this.maps.waypoints.locate(null);
    }
    const { animal, how } = mount;
    if ((this.looksBefore -= dt) <= 0) {
      this.looksBefore = mount instanceof Flown ? RIDE.flies.looks : LISTENS;
      this.preyBefore = saddle.before;
      this.feedsHere = mount instanceof Flown && mount.animal.isFedHere;
      this.isBeset = !(mount instanceof Flown) && mount.animal.isBeset;
    }
    if (steers?.bites === true) {
      if (mount instanceof Flown) saddle.feeds();
      else saddle.strikes(this.preyBefore);
    }
    if (steers?.shakes === true) saddle.shakes();
    const fastest = mount instanceof Flown ? mount.animal.fastest : mount.animal.most, settings = link.settings.now, paces = steers !== null && this.pacesFor === fastest ? steers.paces : PACES.map((_, i) => (mount instanceof Flown ? speedAt(mount.body, i + 1, settings) : shareAtPace(i + 1) * fastest));
    this.pacesFor = fastest;
    cockpit.steers = { how, name: animal.r.name, species: animal.r.species, leaps: leaps(animal.r.species), near: this.preyBefore !== null || this.feedsHere, speed: mount.body.speed, wings: mount instanceof Flown ? { flying: isFlying(mount.body), spent: mount.body.spent, feeds: mount.reins.feeds } : null, paces, vitals: this.vitalsOf(animal), beset: this.isBeset, takes: saddle.hold, rides: saddle.isAboard, bites: false, shakes: false, lifts: false, leaves: false };
    animal.rider = how === 'ride' ? ridesAs(this.weighs(), link.settings.now) : 0;
    this.say(saddle.news(), 3000);
    if (how === 'steer') this.seesToHer();
  }

  // ---- Her own ant meanwhile ---------------------------------------------------------------------------

  /** That she needs somebody, as the player is told (`controls/HelpCard.ts`). Null: she doesn't, or the player is in her. */
  private help: Help | null = null;
  private get fightsNow(): boolean {
    const { saddle: { mount } } = this;
    return (this.fight?.fought ?? Infinity) < CARDS_WAIT || (mount instanceof Mount && mount.reins.strikes) || this.isBeset;
  }

  private seesToHer(): void {
    const { body, steered: { body: it }, guarding, options: { link } } = this, was = this.help;
    this.help = helpOf({ health: link.life.health, isStuck: guarding.stuck.isOn && !this.isTaken, far: Math.hypot(it.at.wx - body.at.wx, it.height - body.height, it.at.wz - body.at.wz) }, was);
    // In a fight the card waits. That she is about to die does not.
    if (this.help?.need === 'danger' && was?.need !== 'danger' && this.fightsNow) this.say(this.help.title, 3000);
    const strong = guarding.warns(), who = strong === null ? null : link.wild.who(strong, link.settings.now);
    if (who !== null) this.say(`${calledOf(who)} is too strong for your ant. She keeps away from it`, 3500);
    if (this.maps.waypoints.isSeeking) this.locatesHer();
  }

  private helps(does: 'locate' | 'rescue' | 'return'): void {
    const { maps: { waypoints }, saddle } = this;
    if (does === 'return') saddle.ends();
    else if (does === 'rescue') {
      // From too far off it says so, and she is shown where she is.
      saddle.takes();
      if (saddle.hold === 'far' && saddle.whyNot === '') this.locatesHer();
    }
    else if (waypoints.isSeeking) waypoints.locate(null);
    else this.locatesHer();
  }

  private locatesHer(): void {
    const { body: { at, height }, maps: { waypoints }, options: { link: { me } } } = this;
    waypoints.locate({ name: 'Your ant', on: me, at, height, picture: picturedAs(me, this.pictured) });
  }
  /** The one the player has let go of far from her ant. The map and the compass show where it is until it is near her again, or nobody wants to know any more. */
  private left: string | null = null;
  private leavesIt(name: string): void {
    const { companions, body } = this, c = companions?.left.find((one) => one.name === name);
    if (c === undefined) return;
    const far = Math.hypot(c.at.wx - body.at.wx, c.at.wz - body.at.wz);
    if (far < SHOWS_FROM) return;
    this.left = name;
    this.pinsIt(c);
    this.say(far < COMPANIONS.awake && c.follows ? `${c.r.name} is ${farWords(far)} away and comes to you` : `${c.r.name} waits where it is, ${farWords(far)} away. The compass shows where`, 4500);
  }

  private locatesIt(): void {
    const { left, companions, body: { at }, maps: { waypoints } } = this;
    if (left === null) return waypoints.locate(null);
    const c = companions?.left.find(({ name }) => name === left);
    // Taken off the map it isn't put there again.
    if (c !== undefined && waypoints.isSeeking && Math.hypot(c.at.wx - at.wx, c.at.wz - at.wz) > SHOWS_FROM * 0.8) return this.pinsIt(c);
    this.left = null;
    waypoints.locate(null);
  }

  private pinsIt({ name, at, height, r }: Companion): void {
    this.maps.waypoints.locate({ name: r.name, on: name, at, height, picture: picturedAs(name, this.pictured) });
  }

  /** What has her own ant just now, so that no animal of hers could take her up, in words, or ''. */
  private keptBy(): string {
    if (this.perils?.beasts.hasIn(this.options.link.me) === true) return 'Something else has hold of your ant';
    if (this.inWeb?.isCaught === true) return 'A web holds your ant';
    return this.body.mode === 'surface' ? '' : 'Your ant has to stand on the ground first';
  }
  private preyBefore: string | null = null;
  private feedsHere = false;
  private isBeset = false;
  private wasInJaws = false;
  private wasCaught = false;

  /** The player is somebody else from now on. Back in her own ant, the picture is behind her and looks the way she does. */
  private goesOver(from: AntBody, to: AntBody, back: boolean): void {
    this.camera.glides(Math.hypot(to.at.wx - from.at.wx, to.height - from.height, to.at.wz - from.at.wz));
    if (back) this.camera.startAfresh();
    this.wasCaught = false;
  }

  private vitalsOf({ r, breath, hunger }: NonNullable<Saddle['mount']>['animal']): ItsVitals {
    // A fly fights nobody, so no stats of it say how long its breath is. It is as long as an ant's.
    const { health: most = 1, stamina = STAMINA } = statsOfOwn(r) ?? {};
    return { species: r.species, level: r.life.level, health: r.life.health, most, stamina, breath, food: 1 - hunger, spent: breath <= 0.01 };
  }

  /** Where its eyes are. */
  private eyesOf(mount: NonNullable<Saddle['mount']>): { readonly up: number; readonly ahead: number } | undefined {
    const { animal: { r: { species, size } } } = mount;
    if (mount instanceof Flown) return { up: RIDE.flies.eyes[0] * mount.length, ahead: RIDE.flies.eyes[1] * mount.length };
    if (!isHunter(species)) return undefined;
    const { up, ahead } = EYES[species];
    return { up: up * size, ahead: ahead * size };
  }
  private pacesFor = 0;

  /** What she weighs with all she has on her, mg. */
  private weighs(): number {
    const { body, options: { link: { settings: { now } } } } = this, grown = { worker: now.massWorker, soldier: now.massSoldier, flyer: now.massFlyer }[body.kind];
    return grown * (bodyLength(body, now) / bodyLength({ ...body, growth: 1 }, now)) ** 3 + (body.bag ?? 0) + this.loads.heavy;
  }

  /** The animals have moved, and she with the one she is on. The picture goes along with it. */
  private followsIt(mount: NonNullable<Saddle['mount']>, shot: AntBody, long: number, inTheWay: CombinedSurface, lay: Parameters<AntCamera['follow']>[4], dt: number, settings: WorldSettings): void {
    this.saddle.follows(dt);
    if (this.isTaken) {
      const { body, me, saddle: { going, holds } } = this, moves = going === null ? null : this.jointsOf(mount.name);
      me.update(holds ? { ...poseOf(body), ...HANGING } : going !== null && moves !== null ? this.holdsOn(this.options.link.me, me, moves, going.is, going.since, bodyLength(body, settings), dt) : poseOf(body), body.travelled, settings, dt, undefined, this.surface);
    }
    this.camera.follow(shot, long, inTheWay, 0, lay);
    this.passes.sync();
    // Out of its own eyes nothing of it is before them.
    const mesh = mount.how === 'steer' && this.camera.firstPerson ? this.perils?.beasts.quarry.meshOf(mount.name) ?? this.insects?.bodyOf(mount.name) ?? null : null;
    if (mesh !== null) mesh.visible = false;
  }

  /** How somebody is drawn who holds on to an animal by her own feet: with all six where they stand, as long as her legs can be seen. */
  private holdsOn(id: string, view: AntView, moves: Jointed, is: Aboard, since: number, long: number, dt: number): AntPose {
    const { stance, hasLegs } = view;
    let own = this.clings.get(id);
    if (stance === null || !hasLegs) {
      own?.forget();
      view.held = null;
      return { at: worldPoint(is.at.x, is.at.z), height: is.at.y, up: is.up, forward: is.forward, mode: 'surface', speed: is.speed, ...(is.isThere ? LYING : {}) };
    }
    if (own === undefined) {
      this.clings.set(id, own = new Clings(stance, (since / 1618) % 1));
      this.footholds = [...this.clings.values()].map(({ footholds }) => footholds);
    }
    own.step(moves, is, long, this.options.link.worldMs(), dt, this.footholds);
    view.held = own;
    const { held: { at, up, forward } } = own;
    return { at: worldPoint(at.x, at.z), height: at.y, up, forward, mode: 'surface', speed: is.speed, ...(is.isThere ? LYING : {}) };
  }

  /** She doesn't any more, or is gone. */
  private letsGo(id: string, view: AntView | null = null): void {
    if (view !== null) view.held = null;
    if (!this.clings.delete(id)) return;
    this.footholds = [...this.clings.values()].map(({ footholds }) => footholds);
  }

  /** An animal that is somebody's, with its joints as it is drawn, for whoever holds on to it. Null: it isn't here, or has none. */
  private readonly jointsOf = (name: string): Jointed | null => this.perils?.beasts.quarry.jointsOf(name) ?? this.insects?.jointsOf(name) ?? null;

  /** Why a fly can't take off with somebody on it, in words, or ''. Her own ant is on a wing as long as her way over it goes there, and of everybody else it counts where her feet are. */
  private readonly onWing = (name: string): string => {
    const { saddle, body, options: { link } } = this, parts = this.jointsOf(name), steers = saddle.mount?.name === name;
    if (parts === null) return '';
    const isOn = (at: WorldPoint, height: number): boolean => {
      const { frame: { at: mid, size }, reach, kind: { key } } = parts;
      if (Math.hypot(at.wx - mid.x, height - mid.y, at.wz - mid.z) > reach * size) return false;
      const perch = perchOn(parts, v3(at.wx, height, at.wz), ON_WING);
      return perch !== null && wingOf(key, perch.part) !== null;
    };
    if (steers && saddle.isAboard) {
      if (saddle.keepsDown !== '') return saddle.keepsDown;
    } else if (body.mode === 'surface' && isOn(body.at, body.height)) return 'Your ant is on its wing';
    for (const { name: who, pose } of [...link.others(), ...this.guards.ants(), ...link.guardsAbout()]) if (pose.mode === 'surface' && isOn(pose.at, pose.height)) return `${who} is on its wing`;
    return '';
  };

  /** To those who can see her: where on an animal she stands. */
  private saysStands(): void {
    const { fight, options: { link } } = this, hung = fight?.dangling ?? null, on = hung === null ? this.afoot.touches : fight?.attached.on ?? null, now = on !== null && link.others().length > 0 ? on : null;
    const said = this.says.step(now, now === null ? null : this.jointsOf(now), hung ?? this.body, link.worldMs(), hung !== null ? 'jaws' : fight?.attached.is === 'both' ? 'both' : undefined);
    if (said !== undefined) link.ask({ ask: 'stands', now: said });
  }

  /** Does an animal take her own ant along, on it or in its jaws? */
  private get isTaken(): boolean {
    return this.saddle.how === 'ride' || this.saddle.holds || this.saddle.isAboard;
  }

  /** She holds on to an animal that isn't here any more: the phone that walks it has fallen silent. Nobody hangs in the air for that. */
  private isLeftBehind({ id, pose }: RemoteAnt): boolean {
    const now = this.options.link.beasts.rideOf(id);
    return now?.sits !== undefined && this.isOut && pose.mode === 'surface' && this.jointsOf(now.on) === null;
  }

  /** Does somebody else sit on an animal that can be seen here, or hang in its jaws? Then `seat` is where. Or does she hold on to it by her own feet? */
  private isRiding({ id, kind, growth, speciesId, pose }: RemoteAnt): boolean {
    const { options: { link }, perils, seat } = this, rides = link.beasts.rideOf(id);
    if (!this.isOut || perils === null) return false;
    if (rides === null) {
      const stands = pose.mode === 'surface' ? link.beasts.standsOf(id, link.worldMs()) : null;
      return stands !== null && this.jointsOf(stands.on) !== null;
    }
    if (rides.sits !== undefined) return this.jointsOf(rides.on) !== null;
    return rides.how === 'ride' ? perils.beasts.quarry.saddleOf(rides.on, seat) : rides.jaws === id && perils.beasts.quarry.jawsOf(rides.on, bodyLength({ kind, growth, speciesId }, link.settings.now), seat);
  }

  /** What of them is solid near her, and under whoever else goes along on one: or her feet would hold on to nothing there. */
  private hardens(at: WorldPoint, height: number, near: number, into: SolidList): number {
    const { passengers, perils } = this;
    let laid = perils?.beasts.harden(at, height, near, into) ?? 0;
    // Whoever is drawn with her feet where they stand needs none of it.
    for (const [id, { is: { at: { x, y, z } } }] of passengers) if (!this.clings.has(id) && Math.hypot(x - at.wx, y - height, z - at.wz) > near / 2) laid += perils?.beasts.harden(worldPoint(x, z), y, FOOTING, into) ?? 0;
    return laid;
  }

  /** Whoever else sits on an animal is drawn on that, where it is drawn, and never beside it. */
  private drawRiders(all: readonly RemoteAnt[], settings: WorldSettings, dt: number): void {
    const { seat, others, passengers, standers, options: { link } } = this;
    for (const id of passengers.keys()) if (link.beasts.rideOf(id)?.sits === undefined) passengers.delete(id);
    for (const [id, { on }] of standers) if (link.beasts.standsOf(id, link.worldMs())?.on !== on) {
      standers.delete(id);
      const view = others.get(id)?.view;
      if (view !== undefined) view.stings = 0;
    }
    for (const ant of all) {
      const other = others.get(ant.id);
      if (other === undefined || !other.view.group.visible || !this.isRiding(ant)) continue;
      const { on, sits: way } = link.beasts.rideOf(ant.id) ?? {}, moves = way === undefined || on === undefined ? null : this.jointsOf(on);
      if (way !== undefined && moves !== null) {
        // Her own phone says where she is as well, and a little later. Here she is where that animal is here.
        let it = passengers.get(ant.id);
        if (it?.rider.sits.since !== way.since) passengers.set(ant.id, it = { rider: new Passenger(way), is: newAboard() });
        const { rider, is } = it as NonNullable<typeof it>;
        rider.step(moves, bodyLength(ant, settings), link.worldMs(), dt, is);
        other.travelled += is.speed * dt;
        other.view.update(this.holdsOn(ant.id, other.view, moves, is, way.since, bodyLength(ant, settings), dt), other.travelled, settings, dt, undefined, this.surface, this.crowd.now);
        continue;
      }
      const stands = link.beasts.rideOf(ant.id) === null ? link.beasts.standsOf(ant.id, link.worldMs()) : null, under = stands === null ? null : this.jointsOf(stands.on);
      if (stands !== null && under !== null) {
        let it = standers.get(ant.id);
        if (it === undefined) standers.set(ant.id, it = { on: stands.on, stander: new Stander(), is: newAboard(), stung: null });
        const long = bodyLength(ant, settings), now = link.worldMs() / 1000, { at: was } = it.is, { view } = other;
        it.stander.step(under, stands, (ant.pose.repose ?? 'up') !== 'up', dt, it.is, stands.how === 'jaws' ? { long, floor: this.detail.heightAt(ant.pose.at), clock: now } : null);
        // Her feet are set and her jaws are shut on it: so she stings.
        it.stung = stands.how !== 'both' ? null : it.stung ?? now;
        view.stings = it.stung === null ? 0 : curlAt(now - it.stung);
        other.travelled += it.is.speed * dt;
        if (stands.how === 'jaws') {
          this.letsGo(ant.id, view);
          view.update({ at: worldPoint(was.x, was.z), height: was.y, up: it.is.up, forward: it.is.forward, speed: 0, ...HANGING }, other.travelled, settings, dt, undefined, this.surface, this.crowd.now);
          continue;
        }
        other.view.update(this.holdsOn(ant.id, other.view, under, it.is, 0, bodyLength(ant, settings), dt), other.travelled, settings, dt, undefined, this.surface, this.crowd.now);
        continue;
      }
      this.letsGo(ant.id, other.view);
      const pose = { at: ant.pose.at, height: 0, up: v3(), forward: v3(), mode: 'surface' as const, speed: 0 };
      sits(pose, seat);
      other.view.update(this.options.link.beasts.rideOf(ant.id)?.how === 'steer' ? { ...pose, ...HANGING } : pose, other.travelled, settings, dt, undefined, this.surface, this.crowd.now);
    }
  }

  /** Which of the two ways there are with this one, and why not just now, or ''. */
  private readonly waysOn = (name: string): Ways => {
    const out: Partial<Record<How, string>> = {}, species = this.options.link.hers.known(name)?.species ?? '';
    if (this.saddle.mount === null) for (const how of HOWS) if ((how === 'steer' || ridesAny(this.body.kind)) && isRideable(species, how) && this.options.link.hers.may(name, NEEDS[how].right)) out[how] = this.whyNotOn(name, how);
    return out;
  };

  private whyNotOn(name: string, how: How): string {
    const { body, loads, options: { link } } = this, r = link.hers.known(name), at = this.companions?.find(name) ?? link.beasts.placeOf(name), by = link.beasts.riderOf(name);
    if (r === null || at === null) return 'It is too far away';
    if (loads.bound || loads.taken) return 'Let go of it first';
    if (body.mode !== 'surface' || this.fight?.hangs === true) return 'Stand on the ground first';
    if (this.inWeb?.isCaught === true) return 'The web holds you';
    if (how === 'steer') {
      // She is to guard it, and for that she has to have her jaws free and be out in the open. It never comes in after her.
      if (this.under || this.home.hasIn(body)) return 'Go outside first';
      if (loads.carrying !== '' || this.companions?.carries != null) return 'Put down what you carry first';
      if (link.life.health < RIDE.steer.dying * 2) return 'Your ant is too badly hurt';
    }
    return whyNotRide({
      how, kind: body.kind, species: r.species, size: r.size, name: r.name, length: bodyLength(body, link.settings.now), far: Math.hypot(at.at.wx - body.at.wx, at.height - body.height, at.at.wz - body.at.wz), isDown: !isUp(r), may: true,
      by: by === null || by === link.me ? null : this.nameOf(by), settings: link.settings.now,
    });
  }

  /** Mount or Control was pressed on its card. */
  private getsOn(name: string, how: How): void {
    const why = this.whyNotOn(name, how);
    if (why !== '') this.say(why, 3000);
    else {
      this.saddle.asks(name, how);
      cockpit.looks.close();
    }
  }

  /** A button on the card of one that sleeps was pressed. And whoever goes for one that is hers to feed is gone for by those who guard it. */
  private seesToSleepers(): void {
    const { looks } = cockpit, { link } = this.options, { does, whom } = looks, now = whom === null ? null : link.drowsy.of(whom.name, link.worldMs(), link.settings.now);
    looks.does = null;
    if (whom !== null && does === 'ask') link.ask({ ask: 'asks', who: whom.name, what: BORROWS });
    else if (whom !== null && (does === 'ride' || does === 'steer')) this.getsOn(whom.name, does);
    else if (whom !== null && does === 'back') link.ask({ ask: 'recalls', who: whom.name, from: link.me });
    else if (whom !== null && does === 'share') this.hud.opensShares(whom.name);
    else if ((does === 'claim' || does === 'pass') && now?.d.claim !== undefined) link.ask({ ask: 'knock', who: now.d.name, generation: now.d.generation, does });
    else if ((does === 'food' || does === 'calm') && now?.asleep === true) {
      const { name, generation } = now.d;
      link.ask(does === 'calm' ? { ask: 'knock', who: name, generation, does } : { ask: 'knock', who: name, generation, does, gives: this.feeding.foodFor(now.who.species)?.name ?? DROP });
    }
    if (link.drowsy.size === 0) {
      this.ate.clear();
      return;
    }
    // What the host says it has eaten its own hunger hears of.
    for (const name of link.drowsy.names()) {
      const ate = link.drowsy.written(name)?.attempt?.ate ?? 0, was = this.ate.get(name) ?? ate;
      for (let i = was; i < ate; i += 1) this.perils?.beasts.had(name, OWN.fills);
      this.ate.set(name, ate);
    }
    // Where it lies the host only knows from here.
    for (const { name, generation, spot } of this.perils?.beasts.slept() ?? []) link.ask({ ask: 'knock', who: name, generation, does: 'lies', ...spot });
    const by = this.perils?.beasts.after((name) => link.drowsy.of(name, link.worldMs(), link.settings.now)?.d.attempt?.mine === true) ?? null;
    if (by !== null) this.fight?.calledAbout(by, 'attacked');
  }

  private followMarks(dt: number): void {
    const { maps: { waypoints }, whereabouts } = this, { looks, sees: { on } } = cockpit, { whom } = looks;
    for (const { name, how } of waypoints.follow(whereabouts.of, dt)) this.say(`${name} is ${how}, and so is your mark`, 3500);
    waypoints.paint((name) => picturedAs(name, this.pictured));
    if (looks.marks && whom !== null && whom.sort !== 'web') this.mark(whom);
    if (looks.pins !== null && isTrackable(looks.pins)) this.mark(looks.pins);
    looks.marks = false;
    looks.pins = null;
    looks.marked = whom !== null && waypoints.onto(whom.name) !== null;
    looks.tracked = on !== null && this.markOn(on) !== null;
    if (this.tracks.version === waypoints.version && this.tracks.moves === waypoints.moves) return;
    // What goes about, or can be carried off, is shown where it is. A place on the map stays on the map.
    this.tracks = { version: waypoints.version, moves: waypoints.moves, aims: waypoints.all.filter((w) => goesAbout(w.on) || (w.on !== null && w.picture !== null && w.picture !== 'mouth' && w.picture !== 'beacon') || w.picture === 'meat').map((w) => ({ ...aimOf(w), round: w.on === null ? 0.4 : this.bulkOf(w.on) })) };
  }

  /** Her mark on that. What lies dead goes by the name of an animal that will be there again, and so its mark is on the place. */
  private markOn({ sort, name, title, at }: Pick<Target, 'sort' | 'name' | 'title'> & Partial<Pick<Target, 'at'>>): Waypoint | null {
    const { waypoints } = this.maps;
    return sort === 'food' && sortOf(name) === 'insect' ? (at === undefined ? null : waypoints.at(title, worldPoint(at.x, at.z))) : waypoints.onto(name);
  }

  /** She tracks that from now on, or not any more. */
  private mark(it: Pick<Target, 'sort' | 'name' | 'title'> & Partial<Pick<Target, 'at'>>): void {
    const { maps: { waypoints }, whereabouts } = this, had = this.markOn(it), { sort, name, title, at } = it, dead = sort === 'food' && sortOf(name) === 'insect';
    if (had !== null) {
      waypoints.remove(had.id);
      return;
    }
    const now = dead ? 'still' : whereabouts.of(name), there = typeof now === 'object' ? now : now === 'still' && at !== undefined ? { at: worldPoint(at.x, at.z), height: at.y } : null;
    // How strong a wild one is stands behind its name, and there is no room for that on the compass.
    if (there !== null && waypoints.add(there.at, there.height, dead ? title : title.split(' · ')[0], { id: dead ? null : name, kind: 'colony', picture: dead ? 'meat' : picturedAs(name, this.pictured) }, dead ? undefined : whereabouts.which(name)) === null) this.say('No room for more waypoints. Remove one on the map first', 3000);
  }

  /** What only the world knows of whoever is marked. */
  private readonly pictured: PictureAsk = {
    ant: (name) => {
      const { link } = this.options, all = [...link.others(), ...this.colony.ants(), ...this.guards.ants(), ...link.matesAbout(), ...link.guardsAbout()];
      return name === link.me ? this.body.kind : all.find(({ id }) => id === name)?.kind ?? null;
    },
    species: (name) => this.options.link.hers.known(name)?.species ?? null,
    look: (name) => this.detail.lies(name)?.load.look ?? null,
  };

  /** How far round its middle the most of it goes, without the legs, cm: so far out is the ring of its mark, and over that hangs the badge. */
  private bulkOf(name: string): number {
    return LIVING.has(sortOf(name)) ? (this.bodyOf(name)?.round ?? 0.6) * 0.36 : sortOf(name) === 'thing' || sortOf(name) === 'piece' ? (this.lies(name)?.load.size ?? 0.3) * 0.6 : 0.3;
  }

  /** What somebody is seen as, and how far round its middle that goes, cm, or null: there is nothing of it to be seen. */
  private bodyOf(name: string): { readonly body: THREE.Object3D; readonly round: number } | null {
    const { settings, me } = this.options.link, other = this.others.get(name);
    if (name === me && this.saddle.how === 'steer') return { body: this.me.group, round: bodyLength(this.body, settings.now) };
    if (other !== undefined) return other.view.group.visible ? { body: other.view.group, round: bodyLength(other.view, settings.now) } : null;
    const beast = this.perils?.beasts.quarry.meshOf(name) ?? null;
    if (beast !== null) return { body: beast, round: (beast as THREE.SkinnedMesh).boundingSphere?.radius ?? 3 };
    const id = sortOf(name) === 'insect' ? insectIdOf(name) ?? name : name, body = this.insects?.bodyOf(id) ?? null;
    if (body === null) return null;
    const { boundingSphere: ball } = body as THREE.SkinnedMesh;
    return { body, round: ball?.radius ?? ((this.insects?.about.find((c) => c.id === id)?.lengthMm ?? 5) / 10) * 1.2 };
  }

  /** Whom she looks at and whom she tracks has a shining line round it, and a thing she tracks a rim. And in Night Vision whoever has noticed her has a warmer outline than the others. */
  private outlineThem(camera: THREE.PerspectiveCamera): void {
    const { mine: { now: mine }, maps: { waypoints }, outline, lines, detail, perils } = this, { sees, signals } = cockpit, on = signals.isOpen ? signals.target : sees.on, add = (name: string, color: string, much: number): void => {
      const it = this.bodyOf(name);
      if (it === null) return;
      const { body, round } = it, ball = (body as THREE.SkinnedMesh).boundingSphere, at = new THREE.Vector3();
      body.updateWorldMatrix(true, false);
      if (ball !== undefined && ball !== null) at.copy(ball.center);
      lines.push({ body, at: at.applyMatrix4(body.matrixWorld), round, color, much });
    };
    lines.length = 0;
    const rims: Mover[] = [];
    if (!cockpit.testing) {
      if (on !== null && on.foot !== undefined && (signals.isOpen || mine.crosshair !== 'off')) add(on.name, toneOf(mine, on.stance), on.name === this.fight?.foeName ? 0.4 : 0.95);
      for (const { on: name, lost } of waypoints.all) {
        if (name === null || lost === true) continue;
        if (LIVING.has(sortOf(name))) {
          if (name !== on?.name && lines.length < MOST_OUTLINED) add(name, WAYPOINT_TINT, 0.8);
        } else if ((sortOf(name) === 'thing' || sortOf(name) === 'piece') && this.options.link.things.get(name)?.by === undefined) {
          const it = this.lies(name);
          if (it !== null) rims.push(it);
        }
      }
    }
    detail.trace(rims, TRACED);
    outline.draw(lines, camera);
    if (perils === null || !this.night.on) return;
    const { beasts } = perils;
    for (const { name } of beasts.about) {
      const mesh = beasts.quarry.meshOf(name);
      if (mesh !== null) mesh.userData.hunts = beasts.coming.some((c) => c.name === name) || beasts.nearing.some((c) => c.name === name) || beasts.hunter === name;
    }
  }

  /** The same until something lies elsewhere: to make one anew as nature made it takes a while. */
  private lies(name: string): Mover | null {
    const { detail, lay } = this, version = detail.movedVersion;
    if (lay.version !== version) {
      lay.version = version;
      lay.all.clear();
    }
    let it = lay.all.get(name);
    if (it === undefined) lay.all.set(name, it = detail.lies(name));
    return it;
  }

  /** What quests are about, and what she tracks. The same list until something in it changes. */
  private inWorld(marked: readonly Aim[]): readonly Aim[] {
    const { shownMarks: was, tracks: { aims } } = this, tracks = cockpit.testing ? NOWHERE : aims;
    if (was.marked !== marked || was.tracks !== tracks) this.shownMarks = { marked, tracks, all: tracks.length === 0 ? marked : [...marked, ...tracks] };
    return this.shownMarks.all;
  }

  /** The same with the place she has marked and is on the way to: that is on the compass alone. The same list until something in it changes. */
  private withMarked(aims: readonly Aim[], none: boolean): readonly Aim[] {
    const { maps: { waypoints }, home, body, fight, mine } = this, to = waypoints.active, inIt = to !== null && home.hasIn(body) && to.on?.split(' ')[0] === home.site.name;
    const of = to === null || none || inIt || (!mine.now.mapPins && !waypoints.isSeeking) || fight?.busy === true || fight?.burrow.hasIn(body) === true ? '' : `${to.id} ${waypoints.version} ${waypoints.moves}`;
    if (this.marked.of !== of || this.marked.aims !== aims) {
      const pin: Aim | null = of === '' || to === null ? null : aimOf(to);
      this.marked = { of, aims, all: pin === null ? aims : waypoints.isSeeking ? [pin, ...aims] : [...aims, pin] };
    }
    return this.marked.all;
  }

  /** Made anew only when something in it has changed. */
  private herJournal(): Journal {
    const { journalFrom: from, options: { link } } = this, { profile, life: { home, level } } = link, here = hereNow(from.here, this.body.at, link.worldMs(), level, hasPrey(link.settings.now));
    if (this.journal === null || from.profile !== profile || from.home !== home || from.here !== here) {
      this.journal = journalOf(profile, homeOf(home).name, here);
      Object.assign(from, { profile, home, here });
    }
    return this.journal;
  }

  /** Whatever of the quests that come again stands on her screen she is at, and it stays hers when there are new ones. The host is told whenever that has changed, and once more if it hasn't heard. */
  private takeUp(dt: number): void {
    const { hud: { pinned }, taken } = this;
    taken.age += dt;
    if (pinned === taken.pinned && taken.age < TAKES_AGAIN) return;
    const hers = pinned.filter((q) => q.again !== undefined && !q.finished), names = hers.map((q) => q.id).sort().join(' '), others = names !== taken.names;
    Object.assign(taken, { pinned, names, age: 0 });
    for (const { id, again } of hers) if (others || again?.mine === false) this.options.link.ask({ ask: 'take', quest: id });
  }

  /** How far off the nearest one is that she could hunt, cm, or Infinity. For a tip, so it is looked now and then. */
  private preyFar(dt: number): number {
    const { stalks } = this;
    if ((stalks.wait -= dt) > 0) return stalks.far;
    stalks.wait = PREY_EVERY;
    const prey = this.closed !== null ? null : this.preyAbout();
    return (stalks.far = prey === null ? Infinity : farTo(this.body, prey));
  }

  /** Whom the lesson about taming is about just now (`knock/Pupils.ts`), for its lines and its trail. */
  private minds_(): void {
    const { body, pupils, life, options: { link } } = this, { on } = cockpit.sees;
    if (this.under || life.down || isIn(link.profile)) return;
    pupils.update({
      me: link.me, her: body, level: link.life.level, about: this.pupilsAbout(), on: on?.sort === 'insect' ? on.name : null, worldMs: link.worldMs(), settings: link.settings.now,
      hasFood: (species) => this.feeding.foodFor(species) !== null || (inCrop(link.life, 'honeydew') >= TORPOR.food.portion && takesFood(species, OF_CROP)),
    });
    cockpit.taming = pupils.now;
  }

  /** Everybody near her who could be put to sleep and won over: whoever fights back, and worms that are out of the ground. */
  private *pupilsAbout(): Generator<PupilsFrame['about'] extends Iterable<infer One> ? One : never> {
    const { insects } = this;
    yield* this.perils?.beasts.about ?? NO_BEASTS;
    for (const { id, species, tier } of insects?.about ?? NO_ANIMALS) {
      const name = species !== 'earthworm' || tier === 'far' || insects?.worms.meshOf(id) == null ? null : wormNameOf(id), worm = name === null ? null : insects?.worms.jointsOf(id) ?? null;
      if (name === null || worm === null || worm.shown < 0.5) continue;
      const i = worm.x.length >> 1;
      yield { name, species: 'earthworm', at: worldPoint(worm.x[i], worm.z[i]), height: worm.y[i], act: 'walks' };
    }
  }

  private pupilAbout(): Prey | null {
    const { to } = this.pupils, { link } = this.options, who = to === null ? null : link.wild.who(to.name, link.settings.now);
    return to === null || who === null ? null : { at: to.at, height: to.height, name: to.name, what: calledOf(who) };
  }

  /** The nearest wild animal that is about, for a quest that is about one. */
  private preyAbout(): Prey | null {
    const { insects, body, under } = this, near = insects === null || under ? null : dangerNear(insects, body.at, body.height, bodyLength(body, this.options.link.settings.now), GUIDE.preyWithin);
    if (near === null) return null;
    const { link } = this.options, who = link.wild.who(near.name, link.settings.now);
    // With how strong it is, for she is led to whichever is nearest.
    return { ...near.at, name: near.name, what: who === null ? near.what : calledOf(who) };
  }

  private readonly stalks = { wait: 0, far: Infinity };

  private readonly wayOf = (aim: Aim): ReturnType<Trails['wayOf']> => this.trails.wayOf(aim);

  /** What lies and stands on the ground, by itself, and a worm as well. */
  private readonly lying = new CombinedSurface(NO_GROUND, { solidsNear: (at, height, reach) => this.detail.solidsNear(at, height, reach) });

  /** What a trail is laid on. */
  private get trailGround(): PathWorld {
    const { home: { nest }, detail, surface } = this;
    if (this.nestWays?.nest !== nest) this.nestWays = { nest, ways: new NestWays(nest.plan, nest.hollow) };
    return { surface, things: this.lying, nest, ways: this.nestWays.ways, heightAt: (at) => detail.heightAt(at) };
  }

  /** The nest, and whether there is anything to be seen outside it. */
  private stayIn(dt: number): void {
    const { home, detail, body } = this, { lx, lz } = toLocal(body.at);
    home.eye = this.passes.near;
    home.update(this.feet.set(lx, body.height, lz), this.passes.near.position, this.options.link.settings.now, dt);
    detail.resting = home.deep;
    this.fight?.burrow.update(this.feet, this.passes.near.position);
    if (this.under === !home.outside) return;
    this.under = !home.outside;
    this.showOutside(!this.under);
  }

  private showOutside(on: boolean): void {
    this.detail.hide(!on);
    this.island.shown = on;
    this.passes.shades = on;
    if (this.websView !== null) this.websView.group.visible = on;
  }

  /** The nest is dug to another design. Whoever was in the old one wakes up in the new one's nursery. */
  private digAnew(settings: WorldSettings): void {
    const { body, home } = this, within = home.hasIn(body);
    home.build(settings);
    if (within) this.wakeAtHome(wakeSpot(0, settings.nestDesign, home.site));
  }

  /** Dead, or on her way to waking up at home or to a beacon: once the ground there has come, she is there. */
  private lieStill(): void {
    const { life, body, controls, island } = this, travels = life.journey !== null, bed = life.wakes((at) => (travels ? shareThere(island, at) : island.readyAt(at))), at = bed ?? life.sleepsAt;
    controls.unlock('player');
    body.speed = 0;
    if (at !== null) this.wakeAtHome(at, life.stood);
    if (bed === null) return;
    body.repose = 'up';
    // A journey is no rest.
    if (travels) return;
    body.stamina = 1;
    body.spent = false;
  }

  /** For trying it out (Settings, DEV): one of these comes right before her. Whoever lives in a web stays there, and she comes to that. */
  private brings(species: HunterKey): void {
    const { body, spinners, surface, perils, options: { link } } = this;
    if (this.under || this.closed !== null) {
      this.say(this.school === null ? 'Go out of the nest first' : NOT_IN_HERE);
      return;
    }
    if (habitsFor(species)?.hunts !== 'web') {
      perils?.beasts.brings(species, body, link.life.level);
      return;
    }
    const web = spinners?.nearestTo(body.at, species) ?? null, to = web === null ? null : standBefore(web, surface);
    if (web === null || to === null) {
      this.say('No web round here. Walk on and try again', 2600);
      return;
    }
    const x = web.at.x - to.x, z = web.at.z - to.z, far = Math.hypot(x, z);
    body.at = worldPoint(to.x, to.z);
    body.height = to.y;
    set(body.up, 0, 1, 0);
    set(body.forward, x / far, 0, z / far);
    set(body.velocity, 0, 0, 0);
    body.mode = 'surface';
    body.speed = 0;
    this.camera.startAfresh(v3(x, web.at.y - to.y, z));
  }

  /** On the floor of that room, on her feet. Or as she `stood` there before. */
  private wakeAtHome(at: WorldPoint, stood: WorldLink['stood'] = null): void {
    const { body } = this;
    this.home.closed = this.closed;
    this.home.settle(at);
    body.at = worldPoint(at.wx, at.wz);
    body.height = this.surface.groundAt(body.at, this.floorAt(at));
    set(body.up, 0, 1, 0);
    body.mode = 'surface';
    arrive(body, stood, this.surface);
    if (stood === null) this.faceHome();
    else this.camera.startAfresh(null);
  }

  /** The ant of this id as she is drawn, or null when she isn't. */
  private readonly viewOf = (id: string): AntView | null => {
    if (id === this.options.link.me) return this.me;
    const view = this.others.get(id)?.view;
    return view?.group.visible === true ? view : null;
  };

  /** The measures of somebody who isn't to be seen just now: like any other of her kind, as big as she is. */
  private measureOf(ant: Living): Gauge | null {
    const { now } = this.options.link.settings, one = this.measures.get(ant.kind)?.gauge(now) ?? null;
    if (one === null) return null;
    const { length, height, neck, jaw } = one, k = bodyLength(ant, now) / length;
    return { length: length * k, height: height * k, neck: neck * k, jaw: jaw * k };
  }

  /** A few words over the game for a moment. */
  say(words: string, ms = 1800): void {
    if (words === '') return;
    cockpit.notice = words;
    cockpit.noticeUntil = performance.now() + ms;
  }

  /** How many dots tall one so long comes out so far from the eye, cm. */
  private readonly dotsAt = (length: number, distance: number): number => (this.passes.near.projectionMatrix.elements[5] * this.options.gl.domElement.height * length) / (2 * distance);

  /** May anything of a ball there be in the picture? By the view of the frame before, with the room it leaves for that (`View`). */
  private readonly sees = (at: WorldPoint, height: number, radius: number): boolean => {
    const { view, viewed } = this;
    return view.sees(at.wx - viewed.wx, height - view.eye.y, at.wz - viewed.wz, radius);
  };
  /** Something so long, cm, is in the picture there, and big enough on it to be made out. */
  private readonly shows = (at: WorldPoint, height: number, length: number): boolean =>
    this.sees(at, height, length / 2) && this.dotsAt(length, Math.max(0.1, Math.hypot(at.wx - this.viewed.wx, height - this.view.eye.y, at.wz - this.viewed.wz))) >= MADE_OUT;

  /** What kind of land she stands on. */
  private get land(): HabitatKind {
    return this.island.habitat.at(this.body.at).kind;
  }

  /** What insects go by, wild ones and a stress test's. */
  private get wildGround(): Pick<InsectsOptions, 'groundAt' | 'normalAt' | 'habitatAt' | 'plantsOf' | 'weather'> {
    const { island, detail } = this;
    return {
      groundAt: (at) => detail.heightAt(at), normalAt: (at) => island.field.normalAt(at), habitatAt: (at) => island.habitat.at(at),
      plantsOf: (cx, cz) => {
        const grown = island.objects.populationOf({ cx, cz });
        return grown === null ? null : plantSourcesOf(grown, PLANT_FAMILIES);
      },
      weather: () => ({ rainMmHr: island.weather.rainMmHr, windX: island.weather.windX, windZ: island.weather.windZ, night: island.sunElevation < 0 }),
    };
  }

  /** What lies about dead: animals that were brought down, and what of them somebody has put down outside a nest. */
  private readonly lyingDead = (): readonly Dead[] => {
    const { detail, carcasses, options: { link } } = this, all: Dead[] = [...(carcasses?.remains ?? [])];
    for (const [name, { at }] of detail.lying.lying) if (isPiece(name) && link.things.get(name)?.in === undefined) all.push(pieceAt(name, at));
    return all;
  };

  /** Insects on this ground: the wild ones, or a test's. */
  private insectsHere(more: Pick<InsectsOptions, 'bump'> & Partial<InsectsOptions>): Insects {
    const { detail, home, mine, island } = this;
    return new Insects({
      ...this.wildGround, rootsAt: (at) => island.groundAt(at), dead: this.lyingDead, leaves: (at, within) => detail.lying.leaves(at, within), seed: WORLD_SEED, rung: mine.now.foliage, loadModel: (path, standIn) => insectCopy(path, standIn, INSECT_DETAIL), dotsAt: this.dotsAt, sees: this.sees, isLaidOut: detail.isLaidOut,
      still: this.still, lying: new CombinedSurface(NO_GROUND, detail.still), nest: () => ({ at: home.nest.at, radius: home.nest.plan.mound.radius }), ...more,
    });
  }

  /** And animals that fight back. A test's wear what the wild ones do. */
  private beastsHere(more: Omit<BeastsOptions, 'bodies' | 'ground'>): Beasts {
    const { still, detail, detail: { isLaidOut } } = this;
    return new Beasts({
      ...more, ground: still, isLaidOut,
      bodies: new Hunters({ still, isLaidOut, groundAt: (at) => detail.heightAt(at), dotsAt: this.dotsAt, skinOf: (name) => this.options.link.hers.known(name)?.born?.seat ?? this.options.link.beasts.ownOf(name)?.seat ?? name, like: this.perils?.beasts.quarry, sees: this.sees, her: () => this.body, budget: () => roomInFrame(this.mine.now.foliage), sways: (web, at, out) => this.websView?.sways(web, at, out) ?? out }),
    });
  }

  /** Those this phone thinks for, in a room: whoever fights back, and worms. */
  private *walkedHere(): Generator<Mine> {
    yield* this.perils?.beasts.mine() ?? NO_MINE;
    yield* this.sharedWorms?.mine() ?? NO_MINE;
    yield* this.sharedSmall?.mine() ?? NO_MINE;
    if (this.companions !== null) yield* smallOnes(this.companions.small, this.companions.lying, (id) => (this.saddle.mount instanceof Flown && this.saddle.mount.name === id ? this.saddle.mount.body.speed : null));
  }

  /** One that was brought down in a room, and nobody who fought it has said how it lies: this phone does. */
  private readonly laysDown = (name: string): void => {
    const { carcasses, perils, options: { link } } = this, line = perils?.beasts.lineOf(name) ?? null, who = link.wild.who(name, link.settings.now);
    if (line !== null && who !== null && link.stock.has(name, link.worldMs()) && carcasses?.hears({ name, size: Number(who.size.toFixed(3)), line: packLine(line) }, name) === true) link.ask({ ask: 'lies', carcass: { name, size: Number(who.size.toFixed(3)), line: packLine(line) } });
  };

  /** Whose jaws are in which animal: of those this phone walks the fight knows it, of all others the host has said so. */
  private readonly hangsOn = (who: string): string | null => {
    const { fight, guards, colony, options: { link } } = this;
    return who === link.me || guards.bodyOf(who) !== null || colony.bodyOf(who) !== null ? fight?.hangsOn(who) ?? null : link.beasts.holdOf(who);
  };

  /** And who stands on which: of those this phone walks the fight knows it as well, and of all others their own phones have said so (`control/Stands.ts`). */
  private readonly feetOn = (who: string): string | null => {
    const { fight, guards, colony, options: { link } } = this;
    return who === link.me || guards.bodyOf(who) !== null || colony.bodyOf(who) !== null ? fight?.standsOn(who) ?? null : link.beasts.standsOf(who, link.worldMs())?.on ?? null;
  };

  /** The wild ones live on while anything outside can be seen. A stress test and a wildlife test bring their own. */
  private stir(others: readonly RemoteAnt[], dt: number): void {
    const { insects, perils, companions, body } = this;
    if (insects === null) return;
    if (!this.isOut) {
      insects.rest();
      perils?.rest(dt);
      this.snares?.rest();
      this.inWeb?.rest(body);
      companions?.rest();
      this.say(companions?.takeNews() ?? '');
      // Under the ground she sees none of them: whoever is up there goes on with them.
      this.options.link.beasts.tell(() => NO_MINE);
      return;
    }
    const { link } = this.options, settings = link.settings.now, { x, y, z } = this.passes.near.position;
    // Before anybody near her wakes up.
    this.clockwork.nears(this.steered.body.at, link.worldMs());
    companions?.update({
      her: body, length: bodyLength(body, settings), isHere: !this.life.down && this.life.journey === null && !cockpit.testing, mouth: this.mouthAt, eye: this.camera.firstPerson ? null : { at: toWorld(local(x, z)), height: y },
      fellows: () => others.filter(({ pose: { at } }) => Math.hypot(at.wx - body.at.wx, at.wz - body.at.wz) < FELLOWS).map((ant) => ({ at: ant.pose.at, length: bodyLength(ant, settings) })), standsOn: this.fight?.standsOn(link.me) ?? null, pushes: this.pushes, dt,
    });
    this.sharedSmall?.update(dt);
    // What strays into a web pulls at it before its spider listens.
    this.strays?.update(insects.about, perils?.beasts.about ?? [], dt);
    this.fears(others, dt);
    this.sharedWorms?.update(dt);
    this.sleepingWorms?.update(dt);
    this.theirs.update();
    insects.keeps(this.options.link.drowsy.names().filter((name) => this.options.link.drowsy.isUnclaimed(name)));
    insects.update({
      passers: [body, ...others].map((ant) => {
        const { at, height, speed } = 'pose' in ant ? ant.pose : ant;
        return { at, height, speed, length: bodyLength(ant, settings), isHers: 'id' in ant && this.goesWith(ant.id) };
      }),
      // None of them does her ant any harm, so they are where the player looks.
      centre: this.saddle.how === 'steer' ? this.steered.body.at : undefined,
      stirs: perils?.beasts.stirs, carried: [...(perils?.beasts.carried ?? []), ...(companions?.lying ?? [])], own: this.theirs.small.length === 0 ? companions?.small : [...(companions?.small ?? []), ...this.theirs.small], held: this.strays?.held, led: this.sharedSmall?.led,
      eye: toWorld(local(x, z)), eyeHeight: y, dt,
    });
    companions?.after();
    this.say(companions?.takeNews() ?? '');
    this.snares?.ends(dt);
    this.inWeb?.shows();
    this.showWebs(dt);
  }

  /** The aphid of hers she has in her jaws, or could take up, by name. Null: there is none, or she has something else in them. */
  private get ownAtHand(): string | null {
    const { companions, loads } = this;
    return companions === null || loads.carrying !== '' || loads.taken ? null : companions.carries ?? companions.lifts;
  }

  /** Where her mouth is, as she is drawn, or null: there is nothing of her yet. */
  private readonly mouthAt = (): Vec3 | null => {
    if (!this.me.mouth(MOUTH)) return null;
    const { elements: e } = MOUTH, { wx, wz } = toWorld(local(e[12], e[14]));
    return v3(wx, e[13], wz);
  };

  /** What there is to be said of a web near her, by the seat of its spider. Null: it isn't here. */
  private webFacts(name: string): Omit<WebFacts, 'isLivedIn'> | null {
    const snare = this.snares?.of(name) ?? null, species = insectParts(name)?.species ?? '';
    if (snare === null || !isCreature(species)) return null;
    const { web, torn, held } = snare, keeps = held.filter(({ isStill }) => isStill).length;
    return { sort: 'web', species, pattern: web.pattern, across: web.across, threads: threadsIn(web), torn: torn.size, caught: held.length - keeps, keeps };
  }

  /** After everybody has moved: the webs, with whoever is in them. */
  private showWebs(dt: number): void {
    const { websView, sensing: { front }, passes: { near }, island: { background, weather }, options: { gl, link } } = this, { x, y, z } = near.position, { wx, wz } = toWorld(local(x, z)), ahead = near.getWorldDirection(look_);
    websView?.update({
      eye: v3(wx, y, wz), ahead, dot: 2 / (near.projectionMatrix.elements[5] * gl.domElement.height), sharp: gl.getPixelRatio(), wind: v3(weather.windX * BREEZE, 0, weather.windZ * BREEZE), air: background,
      dew: this.wet.update(gameHour(link.worldMs(), link.settings.now), weather), felt: front === null ? null : { ...front, tint: FELT }, dt,
    });
  }

  /** Those that fight back. They leave nobody alone for being young, only her while she is on her way somewhere or something is measured. When one goes for her, whoever is with her goes for it. When one has struck a nestmate, her nest's soldiers do. */
  private fears(others: readonly RemoteAnt[], dt: number): void {
    const { perils, fight, body } = this;
    if (perils === null || fight === null) return;
    const { beasts } = perils, { hangsOn, feetOn: standsOn } = this, isHere = !this.life.down && this.life.journey === null && !cockpit.testing;
    perils.update({ her: body, ...(this.saddle.how === 'steer' ? { about: this.steered.body } : {}), isHere, folk: others, hangsOn, standsOn, brings: this.feeding.brings, bars: beasts.threats.length > 0 ? barsOf(this.guards.barring(), this.options.link.settings.now) : undefined, light: 1 - nightAt(this.island.sunElevation), camera: this.passes.near, warned: this.companions?.warns === true, dt });
    this.options.link.beasts.tell(() => this.walkedHere());
    // What a blow does to her ant is seen at her own small bar, and not all over the picture.
    if (this.saddle.how === 'steer') {
      cockpit.perils.hurt = null;
      cockpit.perils.ails = [];
    }
    if (beasts.coming.length > 0) fight.calledAbout(beasts.coming[0].name, 'attacked');
    for (const { by, on } of beasts.minds.blows) if (isMate(on) && fight.calledAbout(by, 'struck')) this.colony.struck(on, by);
  }

  /** Does this one go with her just now, or belong to her: a guardian, a nestmate she has told something, an animal she has won over? */
  private readonly goesWith = (name: string): boolean => {
    const { link } = this.options;
    return isOwn(name, link.me) || (isOwnName(name) && link.beasts.ownOf(name) === null) || link.mates.toldOf(name)?.by === link.me;
  };

  /** The wild ones and their webs are about: she can see something of outside, and nothing is being measured there. */
  private get isOut(): boolean {
    return !this.under && this.closed === null && !this.brought;
  }

  /** A test with animals of its own is on: nobody else is to be there. */
  private get brought(): boolean {
    return this.stress?.on === true || this.wildlife?.on === true;
  }

  /** What a stress test that starts now stands on, and what it was like there. */
  private stressHere(): StressRunOptions {
    const { surface, body } = this;
    return {
      rung: this.mine.now.foliage, loadModel: (path, standIn) => insectCopy(path, standIn, INSECT_DETAIL),
      dotsAt: this.dotsAt,
      triangles: () => this.passes.triangles.now,
      ground: { ...this.wildGround, centre: worldPoint(body.at.wx, body.at.wz), waterAt: (at) => surface.waterAt(at) },
      conditions: this.conditions(),
    };
  }

  /**
   * And a wildlife test. On Auto the picture is made as soft for it as it may get by itself: with more animals than the phone has room for the game would go there anyway, and up to then Auto takes whatever a phone has to spare, so that it
   * would seem to have no room for any.
   */
  private wildlifeHere(): WildlifeRun {
    const { surface, body, land, home, options: { gl, link }, mine: { now: { sharpness, leastSharp } }, passes: { triangles } } = this, isAuto = sharpness === 'auto';
    if (isAuto) gl.setPixelRatio(Math.min(mostDots(window.devicePixelRatio), leastSharp));
    return new WildlifeRun({
      centre: worldPoint(body.at.wx, body.at.wz), her: body, settings: link.settings, asks: asksFor(land), nest: () => ({ at: home.nest.at, radius: home.nest.plan.mound.radius }),
      ground: { groundAt: (at) => this.detail.heightAt(at), habitatAt: (at) => this.island.habitat.at(at), waterAt: (at) => surface.waterAt(at) },
      insects: (more) => this.insectsHere(more), beasts: (more) => this.beastsHere(more),
      took: () => this.took, picture: () => ({ ...triangles.now, draws: triangles.draws }), shows: this.shows,
      conditions: { ...this.conditions(false), land, ...(isAuto ? { sharpness: `Auto, for this at its softest: ${gl.getPixelRatio().toFixed(2)}x` } : {}) },
    });
  }

  /** What it was like there, for the report of either. `held`: the frames a second she lets there be at the most count for it. */
  private conditions(held = true): StressConditions {
    const { body, options, pictures } = this, { settings } = options.link, textures = TEXTURE_CHOICES.find((c) => c.id === pictures.now)?.label ?? '';
    return {
      version: options.version, when: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
      place: territoryName(territoryAt(body.at)), clock: clockText(gameHour(options.link.worldMs(), settings.now)),
      ant: `${ANT_KINDS[body.kind].name}, ${this.camera.firstPerson ? 'seen through her own eyes' : 'seen from behind'}`,
      graphics: this.graphicsWords(held), textures: pictures.now === 'original' ? 'Original' : `${textures}, ${pictures.sideOf('soil')} pixels, ${Math.round(pictures.bytes / 1_048_576)} MB, depth maps ${pictures.deep ? 'on' : 'off'}`, detail: [...this.detailWords(), ['Set up with', this.setUpWords], ['Small map', this.smallMapWords]],
      screen: glassWords(this.mine.now.screen), sharpness: this.sharpness,
    };
  }

  /** The pace her breath lets her go at just now. Cruise control saves it for her, and says so. */
  private breathes(locked: boolean, dt: number, settings: WorldSettings): number {
    const { body, cruise } = this, saved = cruise.eases, easy = easyPace(body, settings), most = Math.min(cruise.most(body, locked, settings, dt), this.sensing.most(easy)), chosen = levelOf(this.mine.now.pace);
    if (locked && cruise.eases !== saved && chosen > easy) this.say(cruise.eases ? `Low on stamina. Cruising at ${PACES[easy - 1].name} for a while` : `Rested. Back to ${PACES[chosen - 1].name}`);
    return cockpit.most = most;
  }

  /** Everything outside the thumbs that ends a locked run. */
  private mindLock(dt: number): void {
    const { body, controls } = this;
    const { state } = this.options.link.status;
    const settings = this.options.link.settings.now;
    const speed = (isFlying(body) ? sprintSpeedOf(body, settings) : allowedSpeed(body, this.pacing.level, body.spent, settings)) * this.loads.speed(settings);
    if (state !== 'solo' && state !== 'online') controls.unlock('connection');
    // Out of it again she isn't to run right on into the next thread.
    else if (this.inWeb?.isCaught === true) controls.unlock('caught');
    else if (body.mode === 'water') controls.unlock('water');
    else if (this.flew && body.mode === 'surface') controls.unlock('landed');
    else if (this.feeding.isOn) controls.unlock('player');
    else if (controls.lock.stuck(body.at.wx, body.height, body.at.wz, speed, dt)) controls.unlock('stuck');
  }

  /** The middle of the tree, stone or stick she is on, as her maps show it, or null. */
  private get standsOn(): WorldPoint | null {
    const { body, detail } = this, on = body.mode === 'surface' ? detail.underfoot(body.at, body.height) : null;
    return on === null ? null : middleOf(on.batch, on.i, body.at);
  }

  /** How wet things are just now, and whether that shows: for every shader that shines (`ground/shine.ts`) and for the island's big sheet. */
  private wets(hour: number, dt: number): void {
    const { island } = this, wetShine = this.mine.now.wetShine && !this.dull, rain = this.wetness.update(island.weather.rainMmHr, dt);
    setShine(wetShine, rain, this.wet.update(hour, island.weather));
    // −1: switched off, and the sand by the sea is as dark as it always was.
    const far = wetShine ? rain : -1;
    if (far !== this.farWet) island.rained(Math.max(0, this.farWet = far), wetShine ? WET.deepens : 1);
  }

  render(): void {
    // Behind the big map there is nothing to see, and the phone has all of itself for that.
    if (this.seen && this.hud.covers) {
      this.took.draw = 0;
      return;
    }
    const began = performance.now(), apart = this.recorder.wantsTriangles;
    this.markFar();
    this.getReady();
    this.drawn += 1;
    this.look();
    this.detail.paintAhead(this.options.gl, this.passes.near.position);
    // The sky that wet things show, every few seconds, and where the sea's edge is in this picture.
    if (this.mine.now.wetShine) this.island.mirror.ahead(this.options.gl);
    this.detail.paint.seaNow();
    if (this.night.on) this.drawNight();
    else this.passes.render(this.scene, this.island.background, apart ? this.partOf : null, this.mirrors);
    if (apart) this.recorder.drawn(this.passes.triangles.parts);
    this.copy.stale();
    const { island } = this;
    if (this.night.on) {
      this.took.draw = performance.now() - began;
      return;
    }
    // In a nest there is no sun to look at.
    this.film.draw(!this.under && this.shafts.draw(this.passes.near, island.sunWay, island.sun.color, island.sunElevation, island.sunThrough));
    if (this.blur.showing) {
      const { body } = this;
      this.blur.draw(this.passes.near, {
        going: this.going, up: body.mode === 'air' ? SKYWARD : body.up,
        above: body.mode === 'air' ? this.passes.near.position.y - this.detail.heightAt(body.at) : null, her: this.me.group.position, length: bodyLength(body, this.options.link.settings.now), seen: !this.camera.firstPerson,
      });
    }
    this.took.draw = performance.now() - began;
  }

  private nightly(mine: MySettings): void {
    this.night.weigh(nightKinds(mine));
    this.night.set(mine.night, mine.nightColor, mine.nightStrength / 100, mine.nightLine);
  }

  /** Outlines on black. Whatever only makes light is not to be seen in it and is left out. */
  private drawNight(): void {
    const { passes } = this, { shades } = passes;
    passes.shades = false;
    this.night.draw(passes, this.scene, this.island.background, { stars: nightAt(this.island.sunElevation), feels: this.sensing.front?.reach ?? 0 });
    passes.shades = shades;
  }

  /** At nightfall and at dawn, if she wants that. In between it is hers to turn on and off. */
  private duskAndDawn(): void {
    const { mine } = this, { sunElevation: sun } = this.island;
    if (!mine.now.nightAuto) {
      this.wasDark = null;
      return;
    }
    const dark = this.wasDark === true ? sun < NIGHT.dawn : sun < NIGHT.dusk;
    if (dark === this.wasDark) return;
    this.wasDark = dark;
    if (mine.now.night !== dark) mine.change({ night: dark });
  }

  /** Where she is for automatic settings. */
  private get spot(): Spot {
    const { life, fight, body, home } = this;
    return spotOf({ down: life.down, inTunnel: fight?.burrow.hasIn(body) === true, onGround: body.mode === 'surface', within: home.hasIn(body), alone: this.under && home.deep });
  }

  /** Pictures are being timed. */
  private get timing(): boolean {
    return this.slow.on || this.slowGround.on || this.auto.on || this.wildlife?.on === true;
  }

  private closeTests(): void {
    this.recorder.close();
    this.closeSlow();
    this.auto.close();
  }

  private closeSlow(): void {
    this.slow.close();
    this.slowGround.close();
  }

  /** The fine ground in one color without any light, as cheap as it can be. */
  private readonly plainGround = (): (() => void) => {
    this.detail.wearInstead(PLAIN);
    return () => this.detail.wearInstead(null);
  };

  /** What the close ground's colors are made of, to see what each of it takes. */
  private groundParts(): readonly SlowPart[] {
    const { detail, body, options: { gl }, mine: { now: { groundShader, foliage } } } = this, coarse = foliage !== 'low', sharp = gl.getPixelRatio(), once = groundShader === 'new';
    const without = (piece: GroundPiece) => (): (() => void) => {
      detail.leaveOut(piece);
      return () => detail.leaveOut(null);
    };
    const painted = (way: GroundShader) => (): (() => void) => {
      this.paintWay(way);
      return () => this.paintWay(groundShader);
    };
    // Painted once, what is on the sheets costs the same whatever it is.
    const bigger = coarse ? detail.otherTriangles(body.at, body.height, 'low') : null;
    this.bigger = bigger;
    return [
      { label: 'Depth in the pictures', without: without('depth') },
      { label: 'The light on their bumps', without: without('bumps') },
      ...(once ? [] : [
        { label: 'The pictures, bumps and all', without: without('pictures') },
        { label: 'Lumps, crumbs and fine grain', without: without('grain') },
        { label: 'Blending soil, sand, rock, leaves', without: without('sorts') },
      ]),
      { label: 'Sharpness along a slant', without: without('slant') },
      { label: 'Shadows falling on it', without: without('shadows') },
      { label: 'Cutting out the nest and the rim', without: without('edges') },
      { label: 'With twice the work at corners', swap: true, without: without('corners') },
      ...(bigger === null ? [] : [{ label: 'With bigger triangles, as on Low', swap: true, without: bigger.wear }]),
      ...(once ? [{ label: 'With it all worked out every frame', swap: true, without: painted('each') }] : []),
      { label: 'With the original ground shader', swap: true, without: painted('original') },
      // Of the whole picture, not only the ground: does it go by the number of dots at all?
      ...(sharp <= 1 ? [] : [{ label: `All at 1x sharpness and not ${Number(sharp.toFixed(2))}x`, swap: true, without: () => {
        gl.setPixelRatio(1);
        return () => gl.setPixelRatio(sharp);
      } }]),
      { label: 'All its colors and light', way: true, without: this.plainGround },
    ];
  }

  /** What can be left out of the picture to see what it takes. */
  private slowParts(): readonly SlowPart[] {
    const { island, detail: { parts }, scene, passes, hud, options: { gl } } = this;
    // Taken out of the scene and not made invisible: its owner may say in every frame that it shows.
    const gone = (...roots: THREE.Object3D[]) => (): (() => void) => {
      const was: [THREE.Object3D, THREE.Object3D | null][] = roots.map((o) => [o, o.parent]);
      for (const o of roots) o.removeFromParent();
      return () => {
        for (const [o, parent] of was) parent?.add(o);
      };
    };
    const sharp = gl.getPixelRatio(), { now } = this.mine, mine = now.groundShader, other = mine === 'new' ? 'each' : 'new';
    return [
      { label: 'The ground close by', without: gone(parts.ground) },
      { label: 'Pebbles, twigs and seeds', without: gone(parts.things, parts.moved) },
      { label: 'Plants and trees', without: gone(island.objects.group) },
      { label: 'The rest of the island', without: gone(island.terrain.group) },
      // Asked for when it is left out: turning the reflections off and on, below, makes the sea anew.
      { label: 'The sea', without: () => gone(island.ocean.group)() },
      // What the sea mirrors (Settings → Water → Reflections): the island drawn once more for it, and all of it against the plain sheen.
      ...(now.reflections !== 'land' || this.under ? [] : [{ label: 'The land in the sea’s mirror', without: () => island.withoutLandMirror(gl) }]),
      ...(now.reflections === 'off' || this.under ? [] : [{ label: 'With the sea’s reflections off', swap: true, without: () => {
        island.setGraphics({ ...now, reflections: 'off' });
        return () => island.setGraphics(now);
      } }]),
      { label: 'The sky', without: gone(island.dome) },
      { label: 'Dew and honeydew', without: gone(this.forage.group) },
      ...(this.insects === null ? [] : [{ label: 'Wild insects', without: gone(this.insects.group) }]),
      ...(this.perils === null ? [] : [{ label: 'Spiders and beetles', without: gone(this.perils.beasts.group) }]),
      ...(this.websView === null ? [] : [{ label: 'Webs', without: gone(this.websView.group) }]),
      { label: 'The nest', without: gone(...this.home.parts) },
      { label: 'The beacon', without: gone(this.beacon.group) },
      { label: 'Quest marks and trails', without: gone(this.guideMarks.group, this.trailView.group) },
      { label: 'Antenna Sense', without: gone(this.sensing.view.group) },
      { label: 'Your ant', without: gone(this.me.group) },
      ...(this.others.size === 0 ? [] : [{ label: 'Other ants', without: gone(...[...this.others.values()].map((o) => o.view.group)) }]),
      { label: 'The panels at the top', without: () => {
        hud.element.classList.add('is-testing');
        return () => hud.element.classList.remove('is-testing');
      } },
      ...(now.wetShine ? [{ label: 'Wet and shiny', without: () => {
        const was = shineUniforms.uWetShine.value.clone();
        this.dull = true;
        shineUniforms.uWetShine.value.set(0, 0, 0, 0);
        return () => {
          this.dull = false;
          shineUniforms.uWetShine.value.copy(was);
        };
      } }] : []),
      { label: 'Drawing the shadows', without: () => {
        passes.shades = false;
        return () => { passes.shades = !this.under; };
      } },
      ...(this.film.on ? [{ label: 'The film finish', without: () => {
        this.film.leaveOut(true);
        return () => this.film.leaveOut(false);
      } }] : []),
      ...(this.night.on ? [{ label: 'Night Vision', without: () => {
        this.night.set(false, this.mine.now.nightColor, 1, 1);
        return () => this.nightly(this.mine.now);
      } }] : []),
      ...(this.shafts.on ? [{ label: 'Sun shafts, when the sun is ahead', without: () => {
        this.shafts.leaveOut(true);
        return () => this.shafts.leaveOut(false);
      } }, { label: 'Haze over what is far', without: () => {
        island.hazy = false;
        return () => { island.hazy = this.mine.now.shafts; };
      } }] : []),
      { label: 'Only the close ground’s colors', way: true, without: this.plainGround },
      { label: 'All colors, textures and light', way: true, without: () => {
        scene.overrideMaterial = PLAIN;
        return () => { scene.overrideMaterial = null; };
      } },
      ...(sharp <= 1 ? [] : [{ label: `Sharpness ${Number(sharp.toFixed(2))}x instead of 1x`, way: true, without: () => {
        gl.setPixelRatio(1);
        return () => gl.setPixelRatio(sharp);
      } }]),
      { label: 'Everything', way: true, without: () => {
        scene.visible = false;
        return () => { scene.visible = true; };
      } },
      ...(this.under ? [] : [{ label: other === 'new' ? 'With the ground painted once' : 'With the ground worked out every frame', swap: true, without: () => {
        this.paintWay(other);
        return () => this.paintWay(mine);
      } }]),
      ...(now.textureReach === 100 && now.materialReach === 100 && Object.keys(now.ownReach).length === 0 ? [] : [{ label: 'With both distances at 100%', swap: true, without: () => {
        reachUniforms(reachesOf({ textureReach: 100, materialReach: 100, ownReach: {} }), this.pictures.uniforms);
        return () => reachUniforms(reachesOf(now), this.pictures.uniforms);
      } }]),
    ];
  }

  private slowConditions(): readonly (readonly [string, string])[] {
    const { body, passes: { near }, options: { link }, pictures } = this, { textures } = this.setup() as { textures: { pixels: number; depthMaps: boolean } };
    const tilt = (Math.asin(-near.getWorldDirection(new THREE.Vector3()).y) * 180) / Math.PI;
    return [
      ['Where', `${territoryName(territoryAt(body.at))}, ${clockText(gameHour(link.worldMs(), link.settings.now))}, ${(body.height - this.detail.heightAt(body.at)).toFixed(0)} cm up`],
      ['Ant, and how far down she looks', `${ANT_KINDS[body.kind].name}, ${tilt.toFixed(0)} degrees`],
      ['Sharpness', this.sharpness], ['Graphics', this.graphicsWords()],
      ['Textures', pictures.now === 'original' ? 'Original' : `${textures.pixels} pixels, depth maps ${textures.depthMaps ? 'on' : 'off'}`],
      ...this.detailWords(), ['Set up with', this.setUpWords], ['Triangles', trianglesWords(this.passes.triangles.now)], ['Small map', this.smallMapWords],
    ];
  }

  /** What the small map took. In a test it isn't there, so that was before it. */
  private get smallMapWords(): string {
    return this.mine.now.minimap ? `${this.maps.cost.words}, before the test` : 'off';
  }

  /** What a thing in the scene belongs to, in words for the recorder. */
  private readonly partOf = (o: THREE.Object3D): string => {
    const { island, detail } = this, thing = (o.userData.of as THREE.Object3D | undefined) ?? o;
    for (let p: THREE.Object3D | null = thing; p !== null; p = p.parent) {
      if (p === this.me.group) return 'ant';
      if (p === detail.parts.things || p === detail.parts.moved) return 'ground things';
      if (p === detail.parts.ground) return 'close ground';
      if (this.home.parts.includes(p)) return 'nest';
      if (p === this.beacon.group) return 'beacon';
      if (p === this.guideMarks.group || p === this.trailView.group) return 'quest marks';
      if (p === this.sensing.view.group) return 'antenna sense';
      if (p === this.forage.group) return 'dew and honeydew';
      if (p === this.insects?.group) return 'wild insects';
      if (p === this.perils?.beasts.group) return 'spiders and beetles';
      if (p === this.websView?.group) return 'webs';
      if (p === island.objects.group) return `plants: ${thing.name}`;
      if (p === island.terrain.group) return 'island ground';
      if (p === island.ocean.group) return 'sea';
      if (p === island.group) return 'sky and weather';
    }
    return 'other ants';
  };

  /** How things are now, for the recorder. */
  private moment(): Moment {
    const { island, detail, body, going, asked, passes: { near }, options: { gl, link } } = this, { x, y, z } = near.position;
    const push = Math.hypot(asked.right, asked.ahead), away = Math.hypot(going.x, going.z);
    const eye = toWorld(local(x, z)), look = near.getWorldDirection(new THREE.Vector3()), habitat = island.habitat.at(body.at), { parts } = detail;
    const sent = (root: THREE.Object3D): number => {
      let n = 0;
      root.traverse((o) => {
        const { geometry, instanceMatrix, instanceColor } = o as THREE.InstancedMesh;
        for (const a of [...Object.values(geometry?.attributes ?? {}), geometry?.index, instanceMatrix, instanceColor]) n += (a as THREE.BufferAttribute | null | undefined)?.version ?? 0;
      });
      return n;
    };
    return {
      place: territoryName(territoryAt(body.at)), clock: clockText(gameHour(link.worldMs(), link.settings.now)),
      at: v3(body.at.wx, body.height, body.at.wz), aboveGround: body.height - detail.heightAt(body.at),
      on: body.mode === 'surface' ? this.surface.nearest(body.at, body.height, newHit()).kind : null, land: { kind: habitat.kind, slope: habitat.slopeDegrees },
      ant: { mode: body.mode, flying: isFlying(body), speed: body.speed, going: away < STANDS ? null : bearingOf(going.x, going.z), climbing: going.y, facing: bearingOf(body.forward.x, body.forward.z), up: copy(v3(), body.up), stamina: body.stamina },
      stick: { ...asked, push, ring: ringOf(push), pace: this.mine.now.pace },
      camera: {
        at: v3(eye.wx, y, eye.wz), facing: bearingOf(look.x, look.z), tilt: (Math.asin(-look.y) * 180) / Math.PI,
        fromHer: Math.hypot(eye.wx - body.at.wx, y - body.height, eye.wz - body.at.wz), fov: near.fov, herOwnEyes: this.camera.firstPerson,
      },
      sharpness: gl.getPixelRatio(), dots: gl.domElement.width * gl.domElement.height,
      around: { groundThings: parts.thingCount, plants: island.objects.cost.drawn, otherAnts: this.others.size, colony: this.colony.cost(this.matesDrawn.count, this.matesDrawn.ms), guards: this.guards.cost(this.guardsDrawn.count, link.guardsAbout().length, this.guardsDrawn.ms), wildInsects: this.insects?.about.filter((c) => c.tier !== 'far').length ?? 0 },
      now: { ...(this.fight?.burrow.cost ?? {}), seeThrough: parts.seeThrough, speedBlur: this.blur.showing, menuOpen: cockpit.panelOpen, squaresLoading: island.status().loading, graphicsThere: Number(this.arrived.toFixed(2)), textureDistance: this.mine.now.textureReach, materialComplexityDistance: this.mine.now.materialReach, groundShader: this.mine.now.groundShader, groundOff: detail.paint.style },
      minimap: { draws: this.maps.cost.draws, drawMs: this.maps.cost.drawMs, allMs: this.maps.cost.allMs },
      rewrites: { plantLists: island.objects.work.refreshes, groundThingLists: detail.parts.thingLists, plants: sent(island.objects.group), groundThings: sent(parts.things), closeGround: sent(parts.ground), groundDotsPainted: detail.paint.sheets.allDots, islandGround: sent(island.terrain.group), sea: sent(island.ocean.group) },
    };
  }

  /** How everything that doesn't change from second to second was set, for the recorder. */
  private setup(): Readonly<Record<string, unknown>> {
    const { options: { gl, link }, mine, pictures, body } = this, { sharpness, holdFps, leastSharp, maxFps, fov, blur, shadows, foliage, view, water } = mine.now;
    const context = gl.getContext(), told = context.getExtension('WEBGL_debug_renderer_info');
    return {
      ant: ANT_KINDS[body.kind].name, bodyLength: bodyLength(body, link.settings.now), growth: body.growth, graphics: { preset: presetOf(mine.now), shadows, foliage, viewDistance: view, water, maxFps, yourAnt: mine.now.myAnt, otherAnts: mine.now.otherAnts },
      textures: { choice: mine.now.textures, pixels: pictures.sideOf('soil'), megabytes: Math.round(pictures.bytes / 1_048_576), depthMaps: pictures.deep },
      advancedDetail: Object.fromEntries(this.detailWords()), setUpWith: this.setUpWords,
      sharpness: sharpness === 'auto' ? `auto, holding ${holdFps} FPS, no lower than ${leastSharp}x` : sharpness, fov, motionBlur: blur, filmFinish: mine.now.film ? mine.now.filmStrength : 0, nightVision: mine.now.night, sunShafts: mine.now.shafts, room: link.status.state !== 'solo',
      screen: { width: window.innerWidth, height: screenHigh(), dotsToAPoint: window.devicePixelRatio }, chip: told === null ? '' : String(context.getParameter(told.UNMASKED_RENDERER_WEBGL)), browser: navigator.userAgent,
    };
  }

  /** The names over other players. In a world of her own there are only her helpers. */
  private namesOf(camera: THREE.PerspectiveCamera): readonly AnimalTag[] {
    const { mine: { now: mine }, options: { link } } = this, { on } = cockpit.sees;
    const names = !mine.playerNames || link.status.state === 'solo' ? [] : this.names.look(camera, this.named(), link.settings.now, mine.crosshair !== 'off' && on?.sort === 'player' ? on.name : null);
    return link.drowsy.size === 0 || on?.stance === 'asleep' ? names : [...this.sleepers(camera), ...names];
  }

  /** Only what is in the picture is drawn. The rest is still there. */
  private look(): void {
    const { island, detail, view, sight, passes: { near } } = this, { version } = view;
    view.look(near);
    if (view.version !== version) this.viewed = toWorld(local(view.eye.x, view.eye.z));
    // What she carries goes with her into the nest. The rest of it stays outside, and nobody asks what of it is in view.
    detail.look(view, sight);
    const length = bodyLength(this.body, this.options.link.settings.now);
    this.forage.look(view, this.under);
    if (this.saddle.how !== 'steer') this.fight?.look(near, length);
    this.pointer.look(near, this.mine.now);
    const { aims, sees } = cockpit, tastes = aims.food ? this.forage.at : null;
    this.outlineThem(near);
    this.controls.tag(this.highlight.look({
      camera: near, her: this.body, length, most: mostFor(this.body, this.options.link.settings.now), sees, mine: this.mine.now, wantsSeed: this.loads.wantsSeed,
      grabs: aims.things ? this.loads.lit : null, tastes: tastes === null ? null : { offer: tastes, title: nameOfFood(tastes.food, tastes.name), touch: this.forage.touches },
    }), [...this.namesOf(near), ...(this.mine.now.animalWords && !this.under ? this.watch?.look(near, this.body) ?? [] : [])]);
    if (this.under) return;
    const { wide } = this;
    // Only while the land's picture is being drawn: far from the sea the twin sees nothing that anybody will.
    wide.look(near, island.mirrored.land ? 0 : null, 1 + SEA_MIRROR.room);
    island.terrain.look(wide);
    sight.cut(island.objects.group, island.objects.work.refreshes, wide, detail.shades());
  }

  /** What the sea mirrors, drawn before the picture is begun (`TwoPass.render`). */
  private readonly mirrors = (): void => {
    const { gl } = this.options;
    this.island.drawMirrors(gl, this.scene, this.passes.far, this.drawn, gl.domElement.width, gl.domElement.height);
  };

  /**
   * Everything she may come to see is got ready for her before she sees it: behind the loading screen, and again after she
   * has chosen other graphics. Another choice of shadows is another shader for nearly everything. Half of them were built at
   * once with the first rock between her and the camera, and the phone stood still for five seconds (Joshua, 2026-12-25). Now
   * the chip begins on all of them right away and builds them beside the game. Until it is through nothing goes see-through.
   */
  private getReady(): void {
    const { detail, options: { gl } } = this;
    // The second picture is the last one behind the loading screen (`app/Game.ts`).
    if (this.drawn === 1) {
      const { x, y, z } = this.passes.near.position;
      this.insects?.tryOn(toWorld(local(x, z)), y);
      this.perils?.beasts.quarry.tryOn(toWorld(local(x, z)), y);
      this.websView?.tryOn(this.passes.near.position);
      this.drawAll();
    } else if (this.outdated) {
      // While she lets the game find her settings they change all the time, and what is timed must not be held up.
      if (this.timing || !this.samples.every((view) => view.ready)) return;
      this.outdated = false;
      this.building = detail.keepWhole = true;
      for (const other of [false, true]) {
        detail.wearThinned(other);
        gl.compile(this.scene, this.passes.near);
      }
      detail.wearThinned(false);
      for (const _ of detail.tryOn()) gl.compile(detail.parts.ground, this.passes.near, this.scene);
      this.tryAnts();
    } else if (this.building && isThrough(gl)) {
      this.building = detail.keepWhole = false;
      this.drawAll();
    }
  }

  /** A picture of a little of everything, good for nothing but having the chip get it ready. Without that it would stop the picture as she comes out, and again with the first leaf in the way. */
  private drawAll(): void {
    const { island, detail, passes } = this, outside = [island.terrain.group, island.ocean.group, island.objects.group, detail.group, this.beacon.group, ...this.home.parts];
    this.showOutside(true);
    for (const other of [false, true]) {
      detail.wearThinned(other);
      drawEach(outside, () => passes.render(this.scene, island.background));
    }
    this.tryGround();
    this.tryAnts();
    detail.wearThinned(detail.see.on);
    this.showOutside(!this.under);
  }

  /** And whatever she and other ants wear from farther off, whole and fading. */
  private tryAnts(): void {
    for (const view of this.samples) {
      view.tryOn();
      this.scene.add(view.group);
    }
    this.options.gl.compile(this.scene, this.passes.near);
    for (const view of this.samples.splice(0)) view.dispose();
  }

  /** As many dots as she asked for and the screen has. */
  private sharpen(): void {
    const { gl } = this.options, dots = Math.min(mostDots(window.devicePixelRatio), dotsFor(this.mine.now.sharpness, window.devicePixelRatio, this.hold.now) + this.sharper.more);
    if (gl.getPixelRatio() !== dots) gl.setPixelRatio(dots);
  }

  /** Auto: a little softer or sharper, to hold the frames she asked for. A stress test measures the insects, so there it stays as it is. */
  private keepUp(rawDt: number): void {
    const { sharpness, leastSharp } = this.mine.now;
    if (this.stress?.on === true || this.timing) return;
    if (sharpness === 'auto') {
      this.sharper.rest();
      this.hold.add(rawDt, this.holding, mostDots(window.devicePixelRatio), leastSharp);
    } else if (!this.sharper.update(Math.min(rawDt, 0.1), this.under && this.home.deep, this.mine.now, this.mine.tuned.now)) return;
    this.sharpen();
  }

  private get sharpness(): string {
    return sharpnessWords(this.mine.now.sharpness, this.options.gl.getPixelRatio(), this.holding);
  }

  /** The frames Auto holds: what she asked for, but no more than she lets there be. */
  private get holding(): number {
    return Math.min(this.mine.now.holdFps, this.fpsLimit ?? Infinity);
  }

  /** Advanced Detail and the ground's shader, a line for each, for every report. */
  private detailWords(): readonly (readonly [string, string])[] {
    const { now } = this.mine, painted = this.detail.paint.sheets.bytes;
    return [['Texture distance', reachWords(now, 'texture')], ['Ground complexity', reachWords(now, 'material')], ['Ground shader', `${GROUND_SHADERS.find((g) => g.id === now.groundShader)?.label ?? ''}${painted > 0 ? `, ${Math.round(painted / 1_048_576)} MB` : ''}`]];
  }

  /** What the browser gave when the picture was set up, which is what counts, whatever is chosen for the next start. */
  private get setUpWords(): string {
    const { antialias, powerPreference } = this.options.gl.getContextAttributes() ?? {}, power = POWER_CHOICES.find((p) => p.id === powerPreference)?.label ?? String(powerPreference);
    return `${power} power, edge smoothing ${antialias === true ? 'on' : 'off'}`;
  }

  /** For the reports. `held`: with the most frames a second she lets there be. */
  private graphicsWords(held = true): string {
    const { now } = this.mine, preset = presetOf(now), label = (id: string): string => LEVELS.find((l) => l.id === id)?.label ?? 'Off';
    const parts = preset !== 'custom' ? label(preset) : `Custom (shadows ${label(now.shadows)}, foliage ${label(now.foliage)}, view distance ${label(now.view)}, water ${label(now.water)})`;
    return !held || now.maxFps === 'none' ? parts : `${parts}, at most ${FPS_LIMITS.find((l) => l.id === now.maxFps)?.label} FPS`;
  }

  /** Every frame, because the sea and the sky make parts of themselves as they need them. It is a few dozen objects. */
  private markFar(): void {
    const { island, home, detail, passes: { near: eye } } = this, { nest } = home;
    // The island and all that grows on it: from the air even the blade right below her is past the split. And what somebody has moved, wherever it lies.
    reachesFar(this.scene, (o) => {
      let p: THREE.Object3D | null = o;
      while (p !== null && p !== island.group && p !== detail.parts.moved) p = p.parent;
      return p !== null;
    });
    // The nest is so small that it is seldom in both. What is so far from the eye may be nearer along its view, toward the corners.
    const local = toLocal(nest.at), off = Math.hypot(local.lx - eye.position.x, nest.base - eye.position.y, local.lz - eye.position.z), wide = nest.plan.mound.radius * 2;
    for (const part of home.parts) part.traverse((o) => { if ((o as THREE.Light).isLight !== true) show(o, off * 0.6 - wide < SPLIT, off + wide > SPLIT * 0.4); });
    const { near, far } = island.ocean.sheets;
    for (const o of near.pieces) show(o, island.seaNear, island.ocean.nearReach > SPLIT);
    for (const o of far.pieces) show(o, island.seaNear, true);
  }

  resize(width: number, height: number): void {
    this.passes.resize(width, height);
  }

  /** The other players, by name. Of one who goes about as an animal her ant is there by herself, and that is said. */
  private named(): readonly RemoteAnt[] {
    const { link } = this.options, others = link.others(), guards = (id: string): string | null => {
      const rides = link.beasts.rideOf(id);
      return rides?.how === 'steer' ? `${rides.jaws === id ? 'carried by' : rides.sits !== undefined && rides.sits.to !== null ? 'rides' : 'guards'} ${link.hers.known(rides.on)?.name ?? link.beasts.ownOf(rides.on)?.name ?? ''}`.trim() : null;
    };
    return others.some(({ id }) => guards(id) !== null) ? others.map((o) => (guards(o.id) === null ? o : { ...o, name: `${o.name} · ${guards(o.id)}` })) : others;
  }

  private readonly about = new THREE.Vector3();
  private drawOthers(list: readonly RemoteAnt[], dt: number): void {
    // Whoever is near the one the player moves can be seen, wherever her own ant is.
    const { link } = this.options, settings = link.settings.now, { saddle: { mount } } = this, away = mount?.how === 'steer', body = away ? mount.body : this.body;
    const mine = bodyLength(this.body, settings), here = away ? toLocal(body.at) : null, center = here === null ? this.me.group.position : this.about.set(here.lx, body.height, here.lz);
    const seen = new Set<string>();
    let drawn = 0;
    this.matesDrawn.count = this.matesDrawn.ms = this.guardsDrawn.count = this.guardsDrawn.ms = 0;
    fadeFrom(center, mine, this.passes.near.position);
    for (const ant of list) {
      seen.add(ant.id);
      let other = this.others.get(ant.id);
      if (other === undefined || other.view.kind !== ant.kind) {
        other?.view.dispose();
        this.letsGo(ant.id);
        other = { view: new AntView(ant.kind, true, ant.speciesId === undefined ? undefined : SPECIES[ant.speciesId].look), travelled: 0 };
        this.others.set(ant.id, other);
        this.scene.add(other.view.group);
      }
      other.travelled += ant.pose.speed * dt;
      const { from, gone } = fadeReach(bodyLength(ant, settings), mine), pose = this.loads.poseOf(ant), mate = isMate(ant.id), guard = !mate && isGuard(ant.id);
      const apart = Math.hypot(pose.at.wx - body.at.wx, pose.height - body.height, pose.at.wz - body.at.wz);
      const { view } = other;
      view.group.visible = apart < gone && !((mate || guard) && (this.brought || (mate ? this.colony : this.guards).hides(ant.id)));
      if (!view.group.visible) continue;
      drawn += 1;
      view.fading = apart > from;
      view.finest = FINEST[this.mine.now.otherAnts];
      view.growth = ant.growth;
      view.work = this.loads.workOf(ant.id, settings, view) ?? (mate ? this.sipOf(ant) : null);
      const began = performance.now();
      // Whoever sits on an animal is drawn when that has moved (`drawRiders`).
      const rides = this.isRiding(ant);
      if (!rides) this.letsGo(ant.id, view);
      if (!rides) view.update(this.isLeftBehind(ant) ? { ...pose, height: this.detail.heightAt(pose.at), up: SKYWARD } : pose, other.travelled, settings, dt, undefined, this.surface, this.crowd.now);
      view.before = this.me.group.visible && isBefore(this.passes.near.position, this.me.group.position, view.group.position, bodyLength(ant, settings), mine, view.before);
      if (!mate && !guard) continue;
      const those = mate ? this.matesDrawn : this.guardsDrawn;
      those.count += 1;
      those.ms += performance.now() - began;
    }
    this.crowd.update(this.frames.now, drawn, dt);
    for (const [id, other] of this.others) {
      if (seen.has(id)) continue;
      other.view.dispose();
      this.letsGo(id);
      this.others.delete(id);
    }
  }

  /** A nestmate with her mouth at something. */
  private sipOf({ id, kind }: RemoteAnt): JawWork | null {
    const at = this.colony.sipsOf(id);
    if (at === null) return null;
    const { lx, lz } = toLocal(worldPoint(at.x, at.z));
    this.sips.reach.set(lx, at.y, lz);
    this.sips.gape = 0.05 * bodyLength(kind, this.options.link.settings.now);
    return this.sips;
  }

  /** The game is put away, and may never come back. */
  private readonly putAway = (): void => this.discovery.save();

  dispose(): void {
    document.removeEventListener('visibilitychange', this.onAway);
    // The sky's small picture goes with the island: whatever is drawn after this world, the menu's ant for one, has nothing to mirror.
    if (shineUniforms.uShineSky.value === this.island.mirror.texture) {
      setShine(false, 0, 0);
      shineUniforms.uShineSky.value = null;
    }
    document.removeEventListener('visibilitychange', this.putAway);
    window.removeEventListener('pagehide', this.putAway);
    this.discovery.save();
    this.offCorrection();
    this.offNo();
    this.offObeyed();
    this.pointer.dispose();
    this.sensing.dispose();
    this.feeding.dispose();
    this.highlight.dispose();
    this.outline.dispose();
    this.offFelled();
    this.offLeft();
    this.helpers?.dispose();
    this.colony.dispose();
    for (const view of this.measures.values()) view.dispose();
    this.life.dispose();
    this.loads.dispose();
    this.forage.dispose();
    this.fight?.dispose();
    this.perils?.dispose();
    this.insects?.dispose();
    this.websView?.dispose();
    this.offMine();
    this.offSettings();
    this.stress?.dispose();
    this.wildlife?.dispose();
    this.recorder.dispose();
    this.slow.dispose();
    this.slowGround.dispose();
    this.auto.dispose();
    this.blur.dispose();
    this.shafts.dispose();
    this.night.dispose();
    this.film.dispose();
    this.copy.dispose();
    hears(null);
    this.beds.dispose();
    this.hearing.dispose();
    this.controls.dispose();
    this.hud.dispose();
    this.me.dispose();
    for (const other of this.others.values()) other.view.dispose();
    this.home.dispose();
    this.beacon.dispose();
    this.maps.dispose();
    this.guideMarks.dispose();
    this.trailView.dispose();
    this.detail.dispose();
    this.pictures.dispose();
    this.island.dispose();
  }
}

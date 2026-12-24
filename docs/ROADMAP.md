> Written by Joshua with ChatGPT on December 24, 2026, and kept here word for word. **A plan, not a description of the game.** What gets built first, and in what order, is in [BUILD-PLAN.md](BUILD-PLAN.md).

# TRADDOMIUM: Dominion of the Ants
## General Gameplay & Development Plan

**Design draft 1.0 — December 24, 2026**

This is a companion to the existing Technical Game Design Document and Game Plan Draft 2, not a replacement. It defines the direction for the next gameplay phase after the movement, environment and mobile graphics work. It incorporates Joshua's newer survival, progression, recruitment and character-switching ideas. Values labeled suggested or provisional are tuning candidates, not locked balance requirements.

## 1. Creative vision

TRADDOMIUM is a third-person and first-person survival RPG set in a living island ecosystem at insect scale. Begin as a fire ant, explore, survive, grow, gather resources, fight when necessary, recruit allies, and build a colony that can endure dangerous environments. Each creature has a meaningful role, individual progression, and natural abilities. Players may enjoy the story, explore freely, build a colony, or cooperate with friends in the same world.

The design draws broad inspiration from the growth and creature-focused survival of Path of Titans, the ally recruitment and persistent creature roster of ARK: Survival Ascended, and the environmental scale and exploration of Smalland. TRADDOMIUM's identity is its original ant-scale world, tactile climbing and carrying, insect senses, pheromones, colony dynamics, and original story. Do not reproduce another game's assets, interface, maps, characters, or proprietary content.

### Core pillars

- **One living world:** no separate campaign and multiplayer rulesets. Solo is a world with one human player; online adds human players to the same simulation.
- **Insect-scale freedom:** walk, climb, explore above and below ground, and fly where the species permits. Preserve existing movement and custom controls.
- **Survival with purpose:** food, water, stamina, shelter, weather, predators and territory matter. Give every resource a practical use.
- **Progression through choices:** growth, levels, abilities and creature relationships reward different playstyles, not only combat.
- **A colony that feels alive:** wild insects pursue their own needs, while recruited allies help, grow and can become playable.
- **Mobile first, PC capable:** recognizable insects and meaningful nearby terrain at every graphics setting. Keep simulation and rendering budgets separate.

## 2. One world, many ways to play

### The island and ecosystem

Retain the current seamless island; do not resize or rebuild it merely to implement gameplay. Existing streamable squares and smaller territories provide invisible world bookkeeping. Build a dense starter territory first with landmarks, safe shelters, food, water, aphids and predators. Expand curated content outward while leaving the entire island explorable. Distant lands can be simulated coarsely until players approach.

Use the previous territory model: awake near a player, drowsy in adjacent areas, asleep as persistent aggregate state elsewhere. Wild insects cluster around nests, water, food, pheromone trails and habitats, not evenly across the entire island. Weather and time of day influence activity. Introduce hazards progressively. Preserve the existing travel and camera systems, with optional insect-themed travel points later; never use teleportation as a substitute for interesting local exploration.

### Solo and online

The same host-authoritative gameplay rules apply offline and online. A solo player must have a meaningful world populated with AI. The room's population limits and spawn rules respond to human occupancy; if more players join, reduce replaceable world AI first, without removing persistent named allies or changing gameplay outcomes solely because a client uses Low graphics. Keep player characters, recruited allies and ordinary wild creatures separate in the simulation.

Players may start or join a colony, form a group, cooperate on quests, share authorized resources, or explore alone. Preserve the original design's optional story progress and respect private ownership. A remote host should eventually allow online play without the owner's PC or phone remaining online; reuse the existing host architecture, with production hosting a separate decision.

## 3. Player character, controls and interactions

### Starting playable creatures

| Creature | Intended role | Natural strengths and trade-offs |
|---|---|---|
| Fire ant Worker | Generalist, gatherer | Efficient carrying, exploration, stamina and nest tasks. |
| Fire ant Soldier (major) | Defender, fighter | Strong mandibles, greater durability and carrying force; less agile. |
| Winged queen / Flyer | Scout | Aerial reconnaissance and mobility; limited carrying and ground combat relative to a Soldier. |

Retain current rigged models, animation, grip and surface physics. Preserve the joystick rings, cruise-control movement lock (no automatic steering), movable HUD, camera modes, motion blur options and the selected pace as the movement ceiling. Current requested Worker pace targets are Creep 0.5, Forage 2, Scout 5, March 10 and Rush 16 cm/s. Verify actual repository defaults before modifying them; species may differ, and the existing world settings govern the authoritative values.

### Next implementation: grab, carry, drop

Build a shared interaction layer using the older TRADDOMIUM grab/carry test room as a read-only reference. All three playable ant types must be able to use their rigged mandibles to pick up suitable items. Do not implement three independent versions of the same system.

- Use a contextual Grab/Release action; show it only when meaningful. Keep the current mobile HUD and existing controls intact.
- Identify the reachable object's stable ID, grip point, mass, dimensions, collision shape, and carry category. Attach it to the mandible socket while held; animate the jaws and body pose where appropriate.
- Carry one physical object at a time initially. Weight and dimensions determine eligibility, speed, stamina use and the effect on climbing or flight. A suggested 1 cm/s carry pace may serve as an initial heavy-load reference, not a universal forced speed.
- Preserve manual movement. A heavy load may reduce the selected speed ceiling, but must not steer the player. Restrict or disable airborne carrying only when the item's weight or size makes it inappropriate.
- Release places the item at a valid reachable position, restores normal movement and collision, and cannot duplicate or lose the object. Death, character switching and disconnection must resolve held items consistently.
- Begin with seeds, food pieces, leaves, small stones and twigs. Later add corpses, eggs, larvae, injured allies and eligible live prey. Deposit objects in storage by interacting with a valid nest or collection point.

Acceptance: each ant can grab, carry and release light objects; grip remains attached on terrain and climbable surfaces; too-heavy objects are rejected clearly; carrying modifies speed according to the same shared rules; two players cannot claim the same item; and existing movement, jumping, flight and control layouts still work.

## 4. Survival, growth and progression

### Survival attributes

Add health, stamina, hunger and hydration first. Stamina already exists; integrate it rather than replace it. Food and water change survival state, and resting supports recovery. Future attributes can include attack, defense, carrying strength, venom resistance, recovery and sensory range. Weather, terrain, stress and injury affect relevant attributes. Keep the initial HUD uncluttered; show the player's own important vitals and use detail panels for additional stats.

Build a simple food economy: nectar, seeds, fruit, honeydew, dead insects and appropriate small prey. An aphid may be a source of food or a valuable living partner, depending on its relationship and the situation. Allied aphids should be protected for honeydew rather than treated as disposable food. Prefer natural resource handling over human-like tools: no requirement for ants to craft or wield twig clubs, armor or weapons. Nest building and resource processing remain appropriate.

### Growth stages and levels

Preserve the five-stage growth model from Draft 2: Hatchling, Juvenile, Adolescent, Sub-adult and Adult. These are game progression stages; direct growth of a fully emerged ant is a deliberate game abstraction, not a claim of exact biology. The story may correspond to stages but is never required to advance. Growth and experience have different jobs:

- **Growth** tracks development to adulthood, unlocks physical and role-related capabilities, and can affect scale within appropriate game bounds.
- **Experience and levels** track individual creature training and accomplishments; continue after adulthood. Default level range 1–150. Private/custom worlds may later allow higher caps such as 2,000 or more using controlled server settings.
- **Stat points and ability unlocks** let players specialize. Use data-driven species/caste defaults, diminishing or bounded scaling where needed, and world-defined caps. Avoid a single stat dominating every role.
- **Colony progression** separately represents nest size, storage, population, upgrades and shared unlocks. Individual levels do not disappear when switching characters.

Award XP for meaningful quests, exploration, gathering, delivery, defense, combat and assisting the colony; don't make killing the only viable path. Higher-risk creatures and higher-level recruits can grant greater rewards without requiring players to grind trivial encounters. The precise XP curves, growth rates, damage, carrying capacity, stat point allocation and reward values remain balancing work. Keep normal online settings consistent for everyone.

### Quests from the first survival release

Use real nearby resources and locations so objectives are achievable. Start with food/water discovery, seed delivery, climbing a landmark, and returning to shelter. Later add scouting, rescuing allies, protecting aphid partners, escorting loaded workers, defending a nest and exploring territory. Make quests optional, repeatable when appropriate, and shared with eligible nearby group members. Keep rewards and quest state persistent, with no duplicate completion on reconnect.

## 5. Combat, sensory behavior and allied insects

### Combat and stealth

Combat uses species-appropriate natural abilities: mandible bites, stings, venom, grapples, defensive actions, movement and flight. Ground and surface orientation matter; permit climbing around or under larger creatures where collision and grip allow. Design contact/hit regions so attacking a leg, abdomen or head can cause different effects where justified. Start with a simple validated bite, cooldown and stamina cost before adding complex localized injuries or abilities.

Host-authoritative damage and status effects must not depend on client visual LOD. Clear animation, reactions, slowed movement and behavioral changes communicate injury; hostile insects do not continually display HP bars. Same-group allies may have vitals and markers. Preserve the Hiding and Senses design: line-of-sight tests against leaves, rocks and terrain; scent trails; surface vibrations. An occluded creature should not know the player's precise location merely because the player is nearby. Different species prioritize different senses, and AI can be calm, suspicious, pursuing, searching or lose the target.

Antenna Sense is a proposed short-range awareness ability: 25.4 cm radius, active up to 20 seconds with a fade beginning after 10 seconds, and a 30-second cooldown (confirm final cooldown timing in playtests). Show limited detectable context, not unconditional enemy positions through cover. Trail colors may indicate green friendly, yellow unknown and red hostile; use icons or patterns as well so color is not the sole signal. Apply host-side visibility filtering for online encounters.

### Recruit and tame

Recruitment extends the earlier colony-helper idea. Keep wild insects, raised colony helpers, recruited non-ant allies and human teammates distinct. Raised helpers are family; recruited insects are allies with persistent individual identities. Provide both a peaceful trust/food route when appropriate and a clearly fictional knockout-and-recovery taming route for suitable creatures. An illustrative threshold is incapacitation or under 20% health, not an approved universal requirement. Do not make depleted HP alone guarantee recruitment.

| Ally | Potential useful role |
|---|---|
| Worker / Soldier / Flyer | Gather and build; defend; scout and transport respectively. |
| Aphid | Honeydew partner and small resource-producing ally. |
| Earthworm | Soil and underground ecology tasks where supported. |
| Housefly | Fast scouting or lightweight transport. |
| Spider | Hunting, ambush and defense; requires suitable future model and locomotion. |
| Beetle / caterpillar | Defense or resource handling, depending on the species. Future models. |

Each named ally remembers species, caste, stage, level, stats, experience, injuries, trait/ability data, owner or colony, and current task. Start with Follow, Stay, Gather, Return and Defend commands. Add hunt, escort and scout after the basic behavior works. Commands cannot control creatures belonging to another player or colony without explicit game permissions. Allow the primary player to switch into eligible owned or shared allies through a creature roster; the previous active creature resumes AI behavior. Introduce remote switching and permissions carefully to prevent teleport abuse, griefing, and duplicate characters. Keep progress with the creature, not the currently controlled model.

### Incapacitation, rescue and loss

When the controlled creature is incapacitated and another eligible ally is available, automatically switch to that ally. The incapacitated creature remains in the world, with a valid rescue/recovery route. The player may return to revive, retrieve or help it recover according to the game state. Rescue costs, timing and hazards are provisional. If the player has no eligible creatures left, restart at the beginning as Joshua proposed. Decide the exact persistence of colony resources, rewards, and any legacy growth-loss penalty before implementing irreversible outcomes. Never silently delete persistent allies. Multiplayer must apply the same ownership and recovery rules as solo.

## 6. Story, colonies and the expansion of the world

Retain the original working story, **Washed Ashore**, from Game Plan Draft 2: a storm separates a fire-ant raft, survivors wash ashore, and the player searches for the missing queen. Cinder, Brick, Pip and Sable are existing working character names. The rival colony has its own motives. The five chapters can follow the previous growth-stage outline, culminating in a choice between dominance and cooperation. Keep the opening skippable, story progress personal, and the shared island accessible independently of story missions. This is an original TRADDOMIUM storyline; character names and final story beats may be refined later.

Begin colony gameplay with a shelter, a food drop-off and a shared storage counter. Expand to excavated tunnels, brood care, resource rooms, nest defense, colony population, rival territories, alliances and world events. Do not make construction depend on human-style crafting or force players to micro-manage every helper. Provide both manual actions and optional AI tasks. Store persistent colony data and named allies independently from transient wild insect populations. Add limits and permission checks so online groups can cooperate fairly.

## 7. Development order: playable increments

Treat these as feature milestones rather than promises of fixed version numbers or deadlines. Each update should be small enough to test on mobile, with accepted features preserved.

| Milestone | Deliverable | Definition of done |
|---|---|---|
| 1. Interaction | Shared Grab/Carry/Release | All three ants carry eligible objects with valid weight, grip, drop and shared ownership. |
| 2. Survival + quests | Vitals, eating, drinking, small shelter/drop-off, first tasks | Gather food, deliver it, recover and receive a reward; save/rejoin works. |
| 3. Progression | Five stages, levels, XP and species stats | Earn XP, level up, advance growth and retain individual progress. Initial balance configurable. |
| 4. Living world | Persistent nearby wild AI, habitats and sensing | Worker, Soldier, queen, aphid, earthworm and fly use available models/brains appropriately. Safe spawning; budgeted simulation. |
| 5. Combat | Natural attacks, defense, injury and stealth | Valid hits, stamina, species response and occlusion; no free omniscient tracking. |
| 6. Allies | Trust/taming, personal roster, orders and switching | Recruit one suitable creature, give it a task, switch control, and recover an incapacitated ally. |
| 7. Colonies | Nest construction, storage, brood care and shared tasks | A small colony can gather, store food, raise helpers and defend its territory. |
| 8. Story + exploration | Washed Ashore chapters, quest landmarks and hazards | Intro and chapter progression work without restricting free exploration or multiplayer. |
| 9. Expanded online | Remote hosting, invite rooms, permissions, persistence, custom world settings | Players can cooperate and retain progress; server validates authority and limits; cost/load tested. |

Online compatibility is a requirement throughout, not deferred to milestone 9. Add host/local test coverage with each feature; deployment and public rooms can wait until the hosting decision is made.

### First playable RPG milestone

After milestones 1–2 and a minimal XP reward from milestone 3: start as a Worker, find and gather edible food, carry it to a shelter, eat or deposit it, complete a delivery quest, gain XP and save progress. Repeat as Soldier and Flyer with appropriate capabilities, and verify the equivalent actions using two simulated clients. The next milestone can introduce a living resource partner or first recruit rather than requiring a huge ecosystem immediately.

## 8. Engineering guardrails and testing

- Preserve the existing TypeScript/Three.js architecture, island streaming, surface grip, flight, HUD customization, graphics tiers, texture quality and depth-map toggles. Inspect the repository before reusing modules; the old grab/carry test room is a reference, not a reason to fork the whole engine.
- Keep authoritative world state separate from local visual settings. Render LOD must not change species stats, collisions, movement, item ownership, AI awareness or combat results. Use shared schemas and stable entity IDs, then let player input request actions.
- Prefer reuse and data-driven configuration, with one source of truth for each creature, resource, item and ability. Validate ranges and server ownership; save versioned data and provide migration for new fields.
- Use spatial queries, simulation activation around players, tiered AI updates, visibility culling and silhouette-preserving insect LOD. Keep full-resolution grip and collision where interactions matter. Do not remove solid nearby hiding places merely for graphics performance.
- Measure sustained frame time and frame pacing on the iPhone 15 Plus. Target a stable 30 FPS on a suitable Balanced preset before raising active creature budgets. The December 24 v3.0.29 recording averaged 24.6 FPS (High graphics, 1024px textures, depth on, 2x sharpness, Flyer, 60 seconds, no other ants). It is a movement recording, not a population-capacity benchmark.
- Repeat fixed-location and moving tests with matched settings. Include flight, blur, camera direction, nearby terrain, and several minutes of gameplay. Use the existing stress test to measure the 30 FPS crossing instead of treating its under-10-FPS breaking point as safe capacity. Budget additional headroom for AI, combat, and networking; validate a device-specific ceiling before publishing a fixed limit.
- Report frame rate, frame-time percentiles, draw calls, triangles, CPU work, memory estimates, active creature count and settings. Keep the stress/debug tools accessible for tuning while normal players receive a clean HUD.
- Use the existing claude-work workflow. Keep the original/reference repositories read-only, use separate commits per system, document APIs, run typecheck/build/tests and gameplay checks, and wait for Joshua's approval before merging/deploying to main. Parallel agents may work on separate modules once shared interaction and state contracts are agreed; integrate and test centrally.

## 9. Decisions to confirm later

The direction above is approved for planning; specific mechanics and balance choices still need playtesting. Confirm species-specific mass/strength values, biological versus fictional growth artwork, level/XP curves, persistence and death penalties, eligible recruitment and character-switch rules, exact revive rules, nest/group caps, server hosting strategy, and the safe performance budget. Keep the current graphics and movement defaults unless a specific change is approved.

**Immediate instruction for the development agent:** implement only milestone 1 next (shared Grab/Carry/Release), using the existing test room and mandible rigs as references. Preserve the current gameplay, performance and HUD. Put the rest of this roadmap in the repository's design documentation for future discussion; do not implement every milestone at once.

### Design references

- Technical Game Design Document Outline — TRADDOMIUM: Dominion of the Ants (existing design document).
- TRADDOMIUM Dominion of the Ants — Game Plan 2 (December 22, 2026).
- Dominion of the Ants — Hiding and Senses (existing design notes).
- Joshua's gameplay discussion and approved direction, December 22–24, 2026.
- dominion-recording-v3.0.29-20261224-1652.json (recorded performance conditions and baseline).

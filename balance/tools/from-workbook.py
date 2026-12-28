"""
THE WORKBOOK, AS DATA. Reads TRADDOMIUM-Global-Creature-Stats and writes `balance/master/workbook.json`, which the simulator reads and anything else can
(Godot reads JSON as it is). Run it again for the next version of the workbook:

    python3 -I balance/tools/from-workbook.py path/to/workbook.xlsx balance/master/workbook.json v0.2

Only the inputs are taken, never a result: what a creature comes to is worked out in one place, `balance/sim/sheet.ts`.
Left out on purpose: "Magna Reference" (numbers from Joshua's own Path of Titans server; this repository is public) and "ASA Reference" (another game's).
"""
import json, sys
import openpyxl

STATS = ['health', 'armor', 'combatWeight', 'stamina', 'attack', 'speed', 'flight', 'carry', 'food', 'water', 'torpor', 'air', 'heals', 'recovers', 'moveDrain', 'foodDrain', 'waterDrain', 'gripDrain',
         'bleedTaken', 'venomTaken', 'poisonTaken', 'burnTaken', 'shockTaken', 'injuryTaken', 'webTaken']
TORPOR = ['torporFadesAwake', 'torporFadesAsleep', 'torporTaken']

src, dst, version = sys.argv[1:4]
wb = openpyxl.load_workbook(src, data_only=True)
clean = lambda v: round(v, 6) if isinstance(v, float) else v

def rows(sheet, first=8, col=2):
    ws = wb[sheet]
    r = first
    while ws.cell(r, col).value not in (None, ''):
        yield [clean(ws.cell(r, c).value) for c in range(col, ws.max_column + 1)]
        r += 1

def pick(names, values):
    assert all(isinstance(v, (int, float)) for v in values[:len(names)]), (names, values)
    return dict(zip(names, values))

groups = {r[0]: {'name': r[1], 'taxon': r[2], 'role': r[3], 'stats': {**pick(STATS, r[4:29]), **pick(TORPOR, r[30:33])}} for r in rows('Group Stats')}
species = {}
for r in rows('Species Mods'):
    times = {**pick(STATS, r[7:32]), **pick(TORPOR, r[34:37]), 'damageTaken': r[37]}
    species[r[0]] = {'group': r[1], 'lineage': r[2], 'name': r[3], 'latin': r[4], 'role': r[5], 'ability': r[6], 'status': r[33],
                     'times': {k: v for k, v in times.items() if v != 1}, 'levelRates': {'wild': r[38], 'player': r[39], 'recruited': r[40]}}
mult = lambda sheet: {r[0].lower().replace('-', ''): {'times': {k: v for k, v in pick(STATS, r[2:27]).items() if v != 1}, 'role': r[1]} for r in rows(sheet)}
effect = lambda k, p, s: None if k in (None, 'none') else {'effect': k, 'potency': p, 'seconds': s}
abilities = {r[0]: {'name': r[1], 'for': r[2], 'nature': r[3], 'times': r[4], 'flat': r[5], 'cooldown': r[6], 'stamina': r[7], 'theirStamina': r[8],
                    'effects': [e for e in (effect(*r[9:12]), effect(*r[12:15])) if e], 'torpor': {'atOnce': r[15], 'slowly': r[17], 'seconds': r[18], 'stacks': r[19]}} for r in rows('Abilities')}
effects = {r[0]: {'name': r[1], 'unit': r[2], 'stacks': r[4], 'rule': r[5]} for r in rows('Effects')}
zones = {r[0]: dict(zip(['body', 'head', 'abdomen', 'limbs', 'wings', 'tail'], r[2:8])) for r in rows('Hit Zones')}
ID = {'Health': 'health', 'Stamina': 'stamina', 'Base attack': 'attack', 'Food capacity': 'food', 'Water capacity': 'water', 'Carry capacity': 'carry', 'Air reserve': 'air'}
points = {ID[r[0]]: {'wild': [r[1], r[2]], 'player': [r[3], r[4]], 'recruited': [r[5], r[6]]} for r in rows('Progression')}
RULE = {'Max wild level': 'wildMost', 'Max player level': 'playerMost', 'Max recruited XP points': 'recruitedPoints', 'Max bonus level rate': 'tameBonus', 'Wild torpor gain / level': 'wildTorporPerLevel',
        'Wild torpor cap ×': 'wildTorporMost', 'Player torpor gain / level': 'playerTorporPerLevel', 'Player torpor cap ×': 'playerTorporMost', 'Player KO max (s)': 'playerAsleepMost',
        'Player KO immunity (s)': 'playerImmune', 'Drowsy threshold': 'drowsy', 'Disoriented threshold': 'disoriented', 'Combat travel lock (s)': 'travelLock'}
rules = {RULE[r[0]]: r[1] for r in rows('Progression', 17)}
TAME = ['method', 'food', 'affinity', 'perLevel', 'perFeed', 'interval', 'lossPerFeed']
taming = {r[0]: dict(zip(TAME, r[2:9])) for r in rows('Taming Profiles')}
own = {}
for r in rows('Taming Profiles', 30):
    o = {k: v for k, v in {'method': r[3], 'food': r[4]}.items() if v}
    o.update({k: v for k, v in zip(['affinity', 'perFeed', 'interval', 'lossPerFeed'], r[5:9]) if v != 1})
    if o: own[r[0]] = o
out = {'source': f'TRADDOMIUM-Global-Creature-Stats {version}', 'status': 'PROPOSED. Nothing in the game reads this file.',
       'hierarchy': 'effective = group.stats × species.times × castes.times × growth.times, each once; armor at most 0.8; then levels (points)',
       'units': {'health': 'points', 'armor': 'share of a hit taken away', 'speed': 'cm/s', 'flight': 'cm/s', 'recovers': 'share of all stamina a second', 'moveDrain': 'share a second, flat out', 'torporFadesAwake': 'share a second'},
       'weight': {'least': 0.5, 'most': 1.5, 'rule': 'sqrt(attacker / defender)'}, 'armorMost': 0.8,
       'groups': groups, 'species': species, 'castes': mult('Castes'), 'growth': mult('Growth'), 'abilities': abilities, 'effects': effects, 'zones': zones, 'points': points, 'rules': rules, 'taming': {'groups': taming, 'species': own}}
json.dump(out, open(dst, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print({k: len(v) for k, v in out.items() if isinstance(v, dict)})

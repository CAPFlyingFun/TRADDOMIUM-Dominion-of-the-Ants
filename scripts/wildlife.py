"""
WHO LIVES WHERE, OUT OF THE WORKBOOK. Reads Joshua's and ChatGPT's Global Creature Stats and writes `src/game/data/wildlife.json`, which the game goes by (`src/game/wildlife/`). For the next version of the workbook:

    python3 -I scripts/wildlife.py path/to/workbook.xlsx        and then look at `git diff src/game/data/wildlife.json`
    python3 -I scripts/wildlife.py --table                      only the table in docs/WILDLIFE.md anew, when something of ours has changed

The same workbook always makes the same file, to the last letter, so what a new version changes is what the diff shows.

IT TAKES OVER NOTHING IT DOESN'T UNDERSTAND. An id, a kind of land, a region, a ground, a word nobody knows, a number that is none: it says which and writes nothing. What lands, regions and grounds there are it reads out of the
game's own files, so there is no second list of them in here.

WHAT IS OURS IS NOT IN THERE: which of the game's animals one is, whether it is switched on, how many times as many there are of the three that quests need, and corrections until the workbook has them. That is
`wildlife-ours.json`, which this never touches.

ONLY THESE FIVE SHEETS ARE OPENED, and nothing is taken from any other: not the numbers for fights, which are decided elsewhere, and not what is private in it. This repository is public, and the workbook itself never goes in here.
"""
import json, math, os, re, sys

HOME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
TO, OURS, PAGE = os.path.join(HOME, 'src', 'game', 'data', 'wildlife.json'), os.path.join(HOME, 'src', 'game', 'data', 'wildlife-ours.json'), os.path.join(HOME, 'docs', 'WILDLIFE.md')
SHEETS = REGISTRY, LANDS, REGIONS, GROUNDS, WAYS = 'Species Registry', 'Habitat Populations', 'Regional Modifiers', 'Ground Preferences', 'Wildlife Behavior'
# So many times as many a region may have, by the workbook's own rule.
TIMES = (0, 0.25, 0.5, 1, 2, 3)

# How dangerous it is, how many of it are met together, and how long a grown one is. They stand in two sheets, because only the second has the other names there are for an animal.
DANGER, TOGETHER, LONG = 'Danger tier (0–3)', ('Group min', 'Group typical', 'Group max'), ('Adult length min (mm)', 'Average / typical adult (mm)', 'Adult length max (mm)')
SIZE = [DANGER, *TOGETHER, *LONG]

# When one is about: by day, by night, from dusk into the night, at any time, or whenever it is damp and otherwise by night.
ABOUT = {
    'Day': 'day', 'Day (moths dusk/night)': 'day',
    'Night': 'night', 'Night (local reference)': 'night', 'Often night': 'night',
    'Often dusk/night': 'dusk', 'Dusk/night': 'dusk',
    'Moist / often night': 'moist',
    'Day and night': 'any', 'Day and night by species': 'any', 'Varies': 'any', 'Mostly sheltered': 'any',
}
# What it lives on. `insects`: anything small with legs. `fliers`: only what flies. `rot`: whatever is dead and falls apart.
EATS = {
    'Omnivore / honeydew / prey': ['anything', 'honeydew', 'insects'],
    'Omnivore / plants / detritus': ['anything', 'plants', 'rot'],
    'Aphids / nectar': ['aphids', 'flowers'],
    'Small arthropods': ['insects'], 'Arthropod prey': ['insects'], 'Arthropods / small prey': ['insects'],
    'Flying insects': ['fliers'], 'Flying prey': ['fliers'],
    'Nectar / prey': ['flowers', 'insects'],
    'Nectar / pollen': ['flowers'], 'Nectar; larvae feed on hosts': ['flowers'], 'Nectar; larvae host plants': ['flowers'],
    'Nectar; females of many species blood-feed': ['flowers', 'blood'],
    'Vegetation / detritus / small prey': ['plants', 'rot', 'insects'], 'Vegetation / detritus': ['plants', 'rot'],
    'Decaying wood / sap; life-stage dependent': ['wood', 'sap'], 'Decaying wood / plant matter; varies': ['wood', 'plants'], 'Wood / cellulose': ['wood'],
    'Decaying matter / nectar / fruit': ['rot', 'flowers', 'fruit'], 'Fermenting fruit': ['fruit'],
    'Plant sap': ['sap'],
    'Dung / organic matter': ['rot'], 'Organic matter / soil': ['rot'], 'Decaying vegetation': ['rot'], 'Detritus / food scraps': ['rot'],
}


def stop(words):
    sys.exit(f'Nothing written. {words}')


def of_the_game(path, inside, each):
    """The ids that stand in one of the game's own files, in its order."""
    text = open(os.path.join(HOME, *path.split('/')), encoding='utf8').read()
    part = re.search(inside, text, re.S)
    found = re.findall(each, part.group(0)) if part else []
    return found or stop(f'{path} looks different from what this script knows.')


KINDS_OF_LAND = of_the_game('src/engine/world/habitat.ts', r'export const HABITAT_KINDS.*?\n\]\);', r"'([a-z]+)'")
REGION_IDS = of_the_game('src/engine/world/spawn.ts', r'export const REGIONS.*?\n\]\);', r"\{ id: '([a-z-]+)'")
GROUND_IDS = of_the_game('src/game/ground/materials.ts', r'export const MATERIALS.*?\n\}\);', r"file: '([a-z-]+)'")


def table(book, sheet, columns):
    """The rows of a sheet, each by the names of its columns: wherever those stand, and whatever stands above them."""
    if sheet not in book.sheetnames:
        stop(f'There is no sheet "{sheet}".')
    rows, at = book[sheet].iter_rows(values_only=True), None
    for row in rows:
        words = [str(v).strip() if v is not None else '' for v in row]
        if at is None:
            if all(c in words for c in columns):
                at = {c: words.index(c) for c in columns}
        elif words[at[columns[0]]]:
            yield {c: (row[i] if isinstance(row[i], (int, float)) else words[i]) for c, i in at.items()}
    if at is None:
        stop(f'"{sheet}" has no row with the columns {", ".join(columns)}.')


def by_id(book, sheet, columns):
    out = {}
    for row in table(book, sheet, columns):
        if row[columns[0]] in out:
            stop(f'"{sheet}" has {row[columns[0]]} twice.')
        out[row[columns[0]]] = row
    return out


def number(v, where):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0:
        stop(f'{where} should be a number, 0 or more, and is "{v}".')
    return int(v) if v == int(v) else v


def span(row, columns, where, whole):
    """The least, the usual and the most."""
    v = [number(row[c], f'{where}, {c}') for c in columns]
    if not 0 < v[0] <= v[1] <= v[2] or (whole and any(not isinstance(n, int) for n in v)):
        stop(f'{where}: {", ".join(columns)} should go up, {"whole numbers " if whole else ""}from more than 0, and are {", ".join(map(str, v))}.')
    return v


def grounds(row, asides):
    """Which grounds it likes, and which will do. One with a condition to it, "sand (species dependent)", counts one less: it will do, or it won't."""
    likes, takes = [], []
    for column, plain, less in (('Preferred ground / surface IDs', likes, takes), ('Secondary ground / surface IDs', takes, None)):
        for part in filter(None, (p.strip() for p in str(row[column]).split(';'))):
            ground = next((g for g in GROUND_IDS if re.match(rf'{g}(?![a-z-])', part)), None)
            if ground is None:
                stop(f'{row["Species ID"]}: nobody knows the ground "{part}".')
            to = plain if part == ground else less
            if part != ground:
                asides.setdefault(f'"{part}" {"will do" if less is not None else "is left out"}', []).append(row['Species ID'])
            if to is not None and ground not in likes + takes:
                to.append(ground)
    return {'likes': likes, 'takes': takes}


def read(path):
    import openpyxl
    book = openpyxl.load_workbook(path, data_only=True, read_only=True)
    title = next(book[REGISTRY].iter_rows(max_row=1, values_only=True))[0] if REGISTRY in book.sheetnames else ''
    version = re.search(r'v\d+(\.\d+)*', str(title or ''))
    species = by_id(book, REGISTRY, ['Species ID', 'Group', 'Common name', *SIZE])
    lands = by_id(book, LANDS, ['Species ID / alias', 'Name', *KINDS_OF_LAND])
    likes = by_id(book, GROUNDS, ['Species ID', 'Preferred ground / surface IDs', 'Secondary ground / surface IDs'])
    ways = by_id(book, WAYS, ['Species ID', 'Diet', 'Disposition', 'Activity period', *SIZE])
    # `engine.aphid` and the like: another name for an animal the game has already, and no kind of its own.
    others = [i for i in lands if i not in species and i.startswith('engine.')]
    for sheet, there in ((LANDS, lands), (GROUNDS, likes), (WAYS, ways)):
        for i in [*species, *others]:
            if i not in there:
                stop(f'"{sheet}" has nothing on {i}.')
        for i in there:
            if i not in species and i not in others:
                stop(f'"{sheet}" has {i}, and "{REGISTRY}" hasn\'t.')

    everywhere, own = {}, {i: {} for i in [*species, *others]}
    for row in table(book, REGIONS, ['Region ID', 'Species ID (* = default)', 'Multiplier']):
        region, who, where = row['Region ID'], row['Species ID (* = default)'], f'"{REGIONS}", {row["Region ID"]}, {row["Species ID (* = default)"]}'
        times = number(row['Multiplier'], where)
        if region not in REGION_IDS:
            stop(f'{where}: there is no such region.')
        if who != '*' and who not in own:
            stop(f'{where}: there is no such kind.')
        if times not in TIMES:
            stop(f'{where}: {times} is none of {", ".join(map(str, TIMES))}.')
        to = everywhere if who == '*' else own[who]
        if region in to:
            stop(f'{where} stands there twice.')
        to[region] = times

    asides = {}

    def size(i):
        row = ways[i]
        for c in SIZE:
            if i in species and species[i][c] != row[c]:
                stop(f'{i}: "{REGISTRY}" and "{WAYS}" don\'t say the same about {c}.')
        if row[DANGER] not in (0, 1, 2, 3):
            stop(f'{i}: the danger tier is 0, 1, 2 or 3, and not "{row[DANGER]}".')
        return {'danger': int(row[DANGER]), 'together': span(row, TOGETHER, i, True), 'lengthMm': span(row, LONG, i, False)}

    def entry(i, name, group):
        dense = {k: number(lands[i][k], f'"{LANDS}", {i}, {k}') for k in KINDS_OF_LAND}
        if dense['sea'] != 0:
            stop(f'{i} would live in the sea.')
        diet, about = ways[i]['Diet'], ways[i]['Activity period']
        if diet not in EATS:
            stop(f'{i} lives on "{diet}". Say in EATS what that is.')
        if about not in ABOUT:
            stop(f'{i} is about "{about}". Say in ABOUT when that is.')
        here = {r: own[i].get(r, everywhere.get(r, 1)) for r in REGION_IDS}
        return {'id': i, 'name': name, 'group': group, 'perHectare': dense, 'grounds': grounds(likes[i], asides), 'regions': {r: t for r, t in here.items() if t != 1}, 'eats': EATS[diet], 'temper': ways[i]['Disposition'], 'about': ABOUT[about], **size(i)}

    kinds = [entry(i, row['Common name'], row['Group']) for i, row in species.items()]
    also = [entry(i, lands[i]['Name'], i.split('.')[1]) for i in others]
    return version.group(0) if version else '', kinds, also, asides


def written(version, kinds, also):
    """Laid out by hand, a few lines to a kind: that is what makes a diff easy to read."""
    def say(v):
        if isinstance(v, dict) and v:
            return '{ ' + ', '.join(f'{say(k)}: {say(x)}' for k, x in v.items()) + ' }'
        return json.dumps(v, ensure_ascii=False)
    line = lambda o, *keys: ', '.join(f'{say(k)}: {say(o[k])}' for k in keys)
    one = lambda o: '    { ' + ',\n      '.join([line(o, 'id', 'name', 'group'), line(o, 'perHectare'), line(o, 'grounds'), line(o, 'regions'), line(o, 'danger', 'together', 'lengthMm'), line(o, 'eats', 'about', 'temper')]) + ' }'
    return '\n'.join([
        '{',
        '  "says": "Out of the workbook by scripts/wildlife.py. Never change it by hand: the next import would undo it. What is ours is in wildlife-ours.json",',
        f'  "workbook": {say(version)},',
        '  "kinds": [', ',\n'.join(map(one, kinds)), '  ],',
        '  "also": [', ',\n'.join(map(one, also)), '  ]',
        '}', ''])


def table_of_all():
    """The table at the end of docs/WILDLIFE.md, out of the two files the game goes by."""
    begin, end = '<!-- all of them, by scripts/wildlife.py -->\n', '<!-- and no farther -->'
    data, ours = (json.load(open(p, encoding='utf8')) for p in (TO, OURS))
    three = lambda v: str(v[0]) if v[0] == v[2] else ' / '.join(map(str, v))
    rows = ['| Kind | Id | Danger | Met together | Length, mm | Ours |', '|---|---|---|---|---|---|']
    more = ours.get('more', {}).get('all', [])
    for k in data['kinds'] + data['also'] + more:
        own = ours['kinds'].get(k['id'], {})
        words = [w for w in (
            k in more and 'ours: the workbook hasn’t got it',
            own.get('on') and 'in the game',
            'times' in own and f'{own["times"]} times as many',
            'most' in own and f'{own["most"]} awake at the most',
            'lengthMm' in own and f'{three(own["lengthMm"])} mm',
        ) if w]
        rows.append(f'| {k["name"]} | `{k["id"]}` | {k["danger"]} | {three(k["together"])} | {three(k["lengthMm"])} | {", ".join(words)} |')
    text = open(PAGE, encoding='utf8').read()
    a, b = text.index(begin) + len(begin), text.index(end)
    with open(PAGE, 'w', encoding='utf8', newline='\n') as f:
        f.write(text[:a] + '\n'.join(rows) + '\n' + text[b:])


if __name__ == '__main__':
    if sys.argv[1:] == ['--table']:
        table_of_all()
        sys.exit()
    if len(sys.argv) != 2:
        sys.exit('python3 -I scripts/wildlife.py path/to/workbook.xlsx')
    version, kinds, also, asides = read(sys.argv[1])
    text = written(version, kinds, also)
    json.loads(text)
    with open(TO, 'w', encoding='utf8', newline='\n') as f:
        f.write(text)
    print(f'{os.path.relpath(TO)}: workbook {version or "without a number"}, {len(kinds)} kinds and {len(also)} besides, and {sum(len(k["regions"]) for k in kinds)} times a region has more or fewer of one than the rest of the island')
    for words, who in asides.items():
        print(f'  {words}: {len(who)} kinds, {who[0]}' + (' and others' if len(who) > 1 else ''))
    table_of_all()

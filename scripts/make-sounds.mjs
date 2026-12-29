/**
 * THE GAME'S SOUNDS, MADE BY ELEVENLABS (Joshua, 2026-12-29: "was wanting you to make the SFX and sounds using ElevenLabs… Use the API in GitHub Actions Secrets"). `scripts/sounds.json` says in words what each sound is; this asks ElevenLabs for every take that isn't there yet and lays it into `sounds/raw/<id>-<n>.mp3`, as it came. What the game plays is cut and levelled from those by hand, into `public/audio/sfx/`. GitHub runs it, with his key, which is one of the repository's secrets and is given to this script alone:
 *
 *   gh workflow run "Build & Deploy" --ref claude-work -f sounds=look     what would be made, and whether the key works. Costs nothing
 *   gh workflow run "Build & Deploy" --ref claude-work -f sounds=make     makes what is missing, and the job commits the files to claude-work
 *
 * A take that is there is never made again, whatever its words say by now: every take costs him credits. To have one made anew, delete its file first.
 *
 * Everybody can read what is printed here. So nothing of the key, and of what ElevenLabs answers only its numbers.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const API = 'https://api.elevenlabs.io/v1', MODEL = 'eleven_text_to_sound_v3', OUT = 'sounds/raw';
/** What one list and one run may hold at the most: a slip in the list mustn't empty his account. */
const MOST_SOUNDS = 60, MOST_TAKES = 4, MOST_A_RUN = 150, MOST_LETTERS = 450;
const key = process.env.ELEVENLABS_API_KEY ?? '', what = process.argv[2] ?? 'look';
if (what !== 'look' && what !== 'make') throw new Error('this can look, or make');

const said = [];
const say = (words) => {
  said.push(words);
  console.log(words);
};
/** No key, no id and nobody's address belongs where everybody can read it, not even in the words of an error. */
const clean = (words) => String(words).replaceAll(key === '' ? '\u0000' : key, '(key)').replace(/[0-9a-f]{32,}|sk_\w+/gi, '(id)').replace(/[^\s"'(]+@[^\s"')]+/g, '(address)').slice(0, 200);

/** The list, checked: a wrong line is left out and said. */
function wanted() {
  const list = JSON.parse(readFileSync('scripts/sounds.json', 'utf8')), good = [], ids = new Set();
  if (!Array.isArray(list) || list.length > MOST_SOUNDS) throw new Error(`scripts/sounds.json has to be a list of at most ${MOST_SOUNDS} sounds`);
  for (const { id, text, seconds, loop = false, takes = 1 } of list) {
    const wrong = typeof id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 40 ? 'its id'
      : ids.has(id) ? 'it is there twice'
        : typeof text !== 'string' || text.trim() === '' || text.length > MOST_LETTERS ? 'its words'
          : seconds !== undefined && !(seconds >= 0.5 && seconds <= 30) ? 'its seconds'
            : !Number.isInteger(takes) || takes < 1 || takes > MOST_TAKES ? 'its takes'
              : typeof loop !== 'boolean' ? 'its loop' : '';
    if (wrong !== '') say(`BAD ${clean(id)}: ${wrong}`);
    else {
      ids.add(id);
      good.push({ id, text: text.trim(), seconds, loop, takes });
    }
  }
  return good;
}

/** One take, as MP3, and what it cost in credits. Null: it wasn't made, and `words` says why. */
async function take({ text, seconds, loop }) {
  for (let tries = 0; ; tries += 1) {
    let res;
    try {
      res = await fetch(`${API}/sound-generation?output_format=mp3_44100_128`, {
        method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(120_000),
        body: JSON.stringify({ text, model_id: MODEL, prompt_influence: 0.3, loop, ...(seconds === undefined ? {} : { duration_seconds: seconds }) }),
      });
    } catch (e) {
      // Nobody knows whether it was made and charged: so it isn't asked for again in this run.
      return { words: `no answer (${clean(e.name)})` };
    }
    if (res.ok) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      // An MP3 begins with ID3 or with a frame.
      const isSound = bytes.length > 400 && ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0));
      return isSound ? { bytes, cost: Number(res.headers.get('character-cost')) || 0 } : { words: 'what came was no sound' };
    }
    const detail = await res.json().then((b) => b?.detail?.status ?? b?.detail?.message ?? b?.detail ?? '', () => '');
    // Too many at once isn't charged: wait and ask again, three times at the most.
    if (res.status === 429 && tries < 3) await new Promise((r) => setTimeout(r, 5000 * (tries + 1)));
    else return { words: `${res.status} ${clean(typeof detail === 'string' ? detail : JSON.stringify(detail))}`, stop: res.status === 401 || res.status === 402 || res.status === 403 };
  }
}

const list = wanted(), missing = list.flatMap((s) => Array.from({ length: s.takes }, (_, i) => ({ ...s, file: `${OUT}/${s.id}-${i + 1}.mp3` })).filter(({ file }) => !existsSync(file)));
say(`${list.length} sounds in the list, ${list.reduce((n, s) => n + s.takes, 0)} takes, of which ${missing.length} are still to be made`);
say(key === '' ? 'BAD there is no secret called ELEVENLABS_API_KEY' : 'ok  the secret ELEVENLABS_API_KEY is there');

if (key !== '') {
  // How much he has left. A key that may only make sounds isn't told, and that is fine.
  const res = await fetch(`${API}/user/subscription`, { headers: { 'xi-api-key': key } }).catch(() => null), plan = res?.ok === true ? await res.json() : null;
  if (plan !== null) say(`ok  ElevenLabs knows the key: ${plan.character_limit - plan.character_count} credits left of ${plan.character_limit}`);
  else say(res?.status === 401 && what === 'look' ? 'BAD ElevenLabs doesn’t know this key, or it may not read the account (then making sounds can still work)' : `    how many credits are left isn’t told to this key (${res?.status ?? 'no answer'})`);
}

if (what === 'make' && key !== '' && missing.length > 0) {
  mkdirSync(OUT, { recursive: true });
  let made = 0, cost = 0, failed = 0;
  for (const one of missing.slice(0, MOST_A_RUN)) {
    const got = await take(one);
    if (got.bytes === undefined) {
      failed += 1;
      say(`BAD ${one.file}: ${got.words}`);
      // A key that is wrong or an account that is empty stays so for the rest.
      if (got.stop === true || failed > 5) {
        say('BAD stopped here: nothing more would come of it');
        break;
      }
      continue;
    }
    writeFileSync(one.file, got.bytes);
    made += 1;
    cost += got.cost;
    console.log(`made ${one.file}, ${Math.round(got.bytes.length / 1024)} KB, ${got.cost} credits`);
  }
  say(`${made} takes made for ${cost} credits, ${failed} failed, ${missing.length - made} still missing`);
}

// A note at the top of the run, which can be read without opening the log.
console.log(`::notice title=Sounds::${said.join('\n').replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`);

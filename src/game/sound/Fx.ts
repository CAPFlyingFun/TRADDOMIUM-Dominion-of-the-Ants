/**
 * THE SOUNDS OF WHAT HAPPENS, PLAYING, beside the beds of the place (`Beds.ts`): a dozen voices at the most, each a volume and a side that are made once and used
 * again and again. A sound is laid on a free voice; with none free, the voice that plays what is farthest off gives way to something nearer (`placeFor`). In a
 * frame in which nothing is wanted nothing is done here.
 *
 * Everything goes through `Sound.ts` and nothing else, so it starts with her first touch, plays through the silent switch, follows earphones in and out, and is
 * quiet behind another app. With her Effects turned all the way down nothing is played and nothing is worked out.
 *
 * In a nest a share of every voice goes through one short echo of packed soil besides (`echo.ts`).
 */
import { joinLoop, LOOP_IN } from './ambience';
import { rngOf } from './dsp';
import { choose, placeFor, type Heard, type Taken } from './ear';
import { echoOf } from './echo';
import { filesOf, SFX, SFX_IDS, VOICES, type Made, type SfxId } from './sfx';
import { sound, type Sound } from './Sound';

interface Voice extends Taken {
  free: boolean;
  loop: boolean;
  far: number;
  readonly gain: GainNode;
  readonly side: StereoPannerNode | null;
  source: AudioBufferSourceNode | null;
  /** When it is over, by the sound's own clock. And which of the things that go round and round it is, or ''. */
  until: number;
  key: string;
}

/** One take, ready to play. Of one that goes round and round, from where to where in it, s. */
interface Clip {
  readonly buffer: AudioBuffer;
  readonly from: number;
  readonly to: number;
}

export interface FxOptions {
  readonly from?: Pick<Sound, 'context'>;
  /** Fetches a file of the game's by its path, or says null: it isn't there. */
  readonly read?: (path: string) => Promise<ArrayBuffer | null>;
}

/** A sound that goes round and round comes and goes in so long, s, and tried out in Settings it is played for so long. */
const EASE = 0.12, TRIED = 2.5;
/** So many sounds are fetched at a time. What is quieter than this share of a take's loudest point, at its ends, is silence and is cut off. */
const AT_ONCE = 3, SILENT = 0.004;

const fromTheNet = async (path: string): Promise<ArrayBuffer | null> => {
  const answer = await fetch(`${import.meta.env.BASE_URL}${path}`);
  // A server that has no such file may hand out the game's own page instead, and say all is well.
  return answer.ok && !(answer.headers.get('content-type') ?? '').startsWith('text/') ? answer.arrayBuffer() : null;
};

/** A sound made for one rate of samples, at another: for the echo, which a phone only takes at its own rate. It is dull, so going straight from one sample to the next does it no harm. */
function atRate(x: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return x;
  const n = Math.round((x.length * to) / from), out = new Float32Array(n), gain = Math.sqrt(from / to);
  for (let i = 0; i < n; i += 1) {
    const at = (i * from) / to, a = Math.floor(at), w = at - a;
    out[i] = ((x[a] ?? 0) * (1 - w) + (x[a + 1] ?? 0) * w) * gain;
  }
  return out;
}

export class Fx {
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private wet: GainNode | null = null;
  private voices: Voice[] = [];
  /** The takes of each sound, once they have come. One with none is silent. */
  private readonly clips = new Map<SfxId, readonly Clip[]>();
  private readonly from: Pick<Sound, 'context'>;
  private readonly read: (path: string) => Promise<ArrayBuffer | null>;
  private readonly lastTake = new Map<SfxId, number>();
  private readonly lot = rngOf(92);
  private echoes = 0;
  private gone = false;
  /** For whoever counts (Settings, the tests, a look at the running game): how often each was played, and the most voices there ever were at once. */
  readonly played = new Map<SfxId, number>();
  most = 0;

  /** `volume`: hers, 0..1. */
  constructor(private volume: number, { from = sound, read = fromTheNet }: FxOptions = {}) {
    this.from = from;
    this.read = read;
  }

  /** How many of the sounds have come, and how many of those have something to play. */
  get there(): { readonly asked: number; readonly found: number } {
    let found = 0;
    for (const clips of this.clips.values()) if (clips.length > 0) found += 1;
    return { asked: this.clips.size, found };
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.out !== null && this.context !== null) this.out.gain.setTargetAtTime(volume, this.context.currentTime, 0.05);
    if (volume <= 0) this.hush();
  }

  /** How many voices are sounding. */
  get count(): number {
    const now = this.context?.currentTime ?? 0;
    return this.voices.reduce((n, v) => n + (v.loop || v.until > now ? 1 : 0), 0);
  }

  /** Is there anything to play for it? Null: not known yet, its files are on their way. */
  has(id: SfxId): boolean | null {
    const clips = this.clips.get(id);
    return clips === undefined ? null : clips.length > 0;
  }

  /** Have the sounds fetched now, if there is something to play into, so that the first one asked for is there. */
  prepare(): void {
    this.ready();
  }

  /** What there is to play into, if she can hear it now. */
  private ready(): AudioContext | null {
    const { context } = this.from;
    if (this.gone || this.volume <= 0 || context === null) return null;
    if (context !== this.context) this.moveTo(context);
    return context.state === 'running' ? context : null;
  }

  /** What is wanted in this frame, as it reaches her. The nearest get the voices. */
  play(all: readonly Heard[]): void {
    if (all.length === 0) return;
    const context = this.ready();
    if (context === null) return;
    const now = context.currentTime;
    this.tidy(now);
    for (const h of choose(all, VOICES)) {
      const clip = this.take(h.id), i = clip === null ? -1 : placeFor(this.voices, h.far);
      if (clip !== null && i >= 0) this.start(this.voices[i], h, clip, context, now);
    }
    this.most = Math.max(this.most, this.count);
  }

  /**
   * Something that goes on for as long as it is wanted: her wings, a fly, the nest's own tone. Called a few times a second with how loud, how high and where it is
   * now; with `gain` 0 it dies away. `key` tells two of the same sound apart.
   */
  loop(key: string, id: SfxId, gain: number, rate = 1, pan = 0, far = 0): void {
    let voice = this.voices.find((v) => v.loop && v.key === key);
    if (gain <= 0 || this.volume <= 0) {
      if (voice !== undefined && this.context !== null) this.fade(voice, this.context.currentTime);
      return;
    }
    const context = this.ready();
    if (context === null) return;
    const now = context.currentTime;
    if (voice === undefined) {
      this.tidy(now);
      // It comes in when its file has come.
      const clip = this.take(id), i = clip === null ? -1 : placeFor(this.voices, far);
      if (clip === null || i < 0) return;
      voice = this.voices[i];
      this.start(voice, { id, gain: 0, rate, pan, far }, clip, context, now, key);
      this.most = Math.max(this.most, this.count);
    }
    voice.far = far;
    voice.gain.gain.setTargetAtTime(gain, now, EASE);
    voice.source?.playbackRate.setTargetAtTime(rate, now, EASE);
    voice.side?.pan.setTargetAtTime(pan, now, EASE);
  }

  /** How much of everything goes through the echo of packed soil, 0..1. */
  echo(share: number): void {
    if (Math.abs(share - this.echoes) < 0.01) return;
    this.echoes = share;
    if (this.wet !== null && this.context !== null) this.wet.gain.setTargetAtTime(share, this.context.currentTime, 0.25);
  }

  /** She leaves the world, or closes the list she tried them out on. */
  dispose(): void {
    this.gone = true;
    this.hush();
    const { out } = this;
    if (out !== null && typeof window !== 'undefined') window.setTimeout(() => out.disconnect(), 600);
  }

  private hush(): void {
    const now = this.context?.currentTime ?? 0;
    for (const v of this.voices) if (v.loop || v.until > now) this.fade(v, now);
  }

  /** What has played to its end is free again. */
  private tidy(now: number): void {
    for (const v of this.voices) if (!v.free && !v.loop && v.until <= now) {
      v.free = true;
      v.source = null;
    }
  }

  private fade(v: Voice, now: number): void {
    v.gain.gain.setTargetAtTime(0, now, EASE / 2);
    try {
      v.source?.stop(now + EASE * 4);
    } catch {
      // It went with its context.
    }
    v.loop = false;
    v.key = '';
    v.until = now + EASE * 4;
  }

  /** The sound was made anew, or this is the first one: voices are made, once, and whatever was playing is gone with the old one. */
  private moveTo(context: AudioContext): void {
    this.context = context;
    this.clips.clear();
    const out = this.out = context.createGain(), wet = this.wet = context.createGain(), room = context.createConvolver(), echo = echoOf();
    out.gain.value = this.volume;
    wet.gain.value = this.echoes;
    out.connect(context.destination);
    room.normalize = false;
    room.buffer = this.bufferOf(context, { rate: context.sampleRate, left: atRate(echo.left, echo.rate, context.sampleRate), right: atRate(echo.right ?? echo.left, echo.rate, context.sampleRate) });
    wet.connect(room).connect(out);
    this.voices = Array.from({ length: VOICES }, (): Voice => {
      const gain = context.createGain(), side = typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : null, last = side ?? gain;
      gain.gain.value = 0;
      if (side !== null) gain.connect(side);
      last.connect(out);
      last.connect(wet);
      return { free: true, loop: false, far: 0, gain, side, source: null, until: 0, key: '' };
    });
    void this.fetchAll(context);
  }

  private bufferOf(context: AudioContext, { rate, left, right }: Made): AudioBuffer {
    const buffer = context.createBuffer(right === undefined ? 1 : 2, left.length, rate);
    buffer.getChannelData(0).set(left);
    if (right !== undefined) buffer.getChannelData(1).set(right);
    return buffer;
  }

  /** One take of it, by lot, and never the one that was played last. Null: it has no takes, or they haven't come yet. */
  private take(id: SfxId): Clip | null {
    const all = this.clips.get(id);
    if (all === undefined || all.length === 0) return null;
    const last = this.lastTake.get(id) ?? -1, n = all.length, pick = n < 2 ? 0 : (last + 1 + Math.floor(this.lot() * (n - 1))) % n;
    this.lastTake.set(id, pick);
    return all[pick];
  }

  /** All the sounds are fetched one after another, a few at a time, from the first moment there is something to play into. */
  private async fetchAll(context: AudioContext): Promise<void> {
    const left = [...SFX_IDS], one = async (): Promise<void> => {
      for (let id = left.shift(); id !== undefined && this.context === context && !this.gone; id = left.shift()) this.clips.set(id, await this.fetch(id, context));
    };
    await Promise.all(Array.from({ length: AT_ONCE }, one));
  }

  /** The takes of one sound. A file that isn't there, or isn't a sound, is no take and nothing worse. */
  private async fetch(id: SfxId, context: AudioContext): Promise<readonly Clip[]> {
    const clips: Clip[] = [], { loop } = SFX[id];
    for (const path of filesOf(id)) {
      try {
        const bytes = await this.read(path);
        if (bytes === null) continue;
        // The older way, with two functions: the one that gives a promise came to iPhones late. Where it does give one, that one fails too, and is heard out.
        const buffer = await new Promise<AudioBuffer>((yes, no) => {
          (context.decodeAudioData(bytes, yes, no) as Promise<AudioBuffer> | undefined)?.catch(() => undefined);
        });
        if (loop === undefined) clips.push(this.trimmed(buffer, context));
        else if (buffer.duration >= LOOP_IN + loop) {
          for (let i = 0; i < buffer.numberOfChannels; i += 1) joinLoop(buffer.getChannelData(i), buffer.sampleRate, loop);
          clips.push({ buffer, from: LOOP_IN, to: LOOP_IN + loop });
        }
      } catch {
        // Not there, or not a sound.
      }
    }
    return clips;
  }

  /** A take without the silence an MP3 has before its first sound and after its last, so that a bite is heard when her jaws shut. */
  private trimmed(buffer: AudioBuffer, context: AudioContext): Clip {
    const sides = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)), n = buffer.length;
    let most = 0, first = n, last = 0;
    for (const x of sides) for (let i = 0; i < n; i += 1) most = Math.max(most, Math.abs(x[i]));
    for (const x of sides) {
      let a = 0, b = n - 1;
      while (a < n && Math.abs(x[a]) < most * SILENT) a += 1;
      while (b > a && Math.abs(x[b]) < most * SILENT) b -= 1;
      first = Math.min(first, a);
      last = Math.max(last, b);
    }
    const from = Math.max(0, first - 16), to = Math.min(n, last + Math.round(buffer.sampleRate * 0.004));
    if (most === 0 || (from < 64 && to > n - 64)) return { buffer, from: 0, to: buffer.duration };
    const cut = context.createBuffer(sides.length, to - from, buffer.sampleRate), end = Math.min(to - from, Math.round(buffer.sampleRate * 0.004));
    sides.forEach((x, i) => {
      const y = cut.getChannelData(i);
      y.set(x.subarray(from, to));
      // What is cut begins and ends at nothing.
      for (let k = 0; k < 16 && k < y.length; k += 1) y[k] *= k / 16;
      for (let k = 0; k < end; k += 1) y[y.length - 1 - k] *= k / end;
    });
    return { buffer: cut, from: 0, to: cut.duration };
  }

  private start(v: Voice, h: Heard, { buffer, from, to }: Clip, context: AudioContext, now: number, key = ''): void {
    const { tune, sway } = SFX[h.id], loop = SFX[h.id].loop !== undefined, source = context.createBufferSource(), lot = this.lot;
    // Never twice quite the same: a little higher or lower, a little louder or softer.
    const rate = h.rate * (1 + tune * (lot() * 2 - 1)), gain = h.gain * 10 ** ((sway * (lot() * 2 - 1)) / 20);
    if (v.source !== null) {
      try {
        v.source.stop();
      } catch {
        // It was over already.
      }
    }
    source.buffer = buffer;
    source.loop = loop;
    if (loop) [source.loopStart, source.loopEnd] = [from, to];
    source.playbackRate.value = rate;
    source.onended = () => source.disconnect();
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setValueAtTime(gain, now);
    v.side?.pan.cancelScheduledValues(now);
    v.side?.pan.setValueAtTime(h.pan, now);
    source.connect(v.gain);
    source.start(now, loop ? from + ((now * 3.7) % (to - from)) : 0);
    Object.assign(v, { free: false, loop: key !== '', far: h.far, source, key, until: now + (loop ? TRIED : buffer.duration / rate) + 0.02 });
    // One that goes round and round and was only asked for once (Settings → Sound test) is played for a while and dies away.
    if (loop && key === '') {
      v.gain.gain.setTargetAtTime(0, now + TRIED - EASE * 4, EASE);
      source.stop(now + TRIED);
    }
    this.played.set(h.id, (this.played.get(h.id) ?? 0) + 1);
  }
}

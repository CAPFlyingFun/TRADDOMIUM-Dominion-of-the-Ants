/**
 * THE SOUNDS OF THE PLACE, PLAYING: up to a few loops at a time, each as loud as `ambience.ts` says, coming and going softly. A sound is fetched when it is first wanted, and given
 * back when it hasn't been heard for a while: unpacked, one takes 8 MB.
 */
import { BED_IDS, BEDS, joinLoop, LOOP_IN, type BedId, type Mix } from './ambience';
import { sound, type Sound } from './Sound';

/** Time constant of a sound coming or going, s. How long an unheard one goes on, and how long it is kept, s. */
const EASE = 1.1, LINGERS = 6, KEPT = 60;
/** A file that wouldn't come is asked for again after so long, s. */
const AGAIN = 20;

interface One {
  readonly id: BedId;
  buffer: AudioBuffer | null;
  loading: boolean;
  /** Seconds before it may be asked for again. */
  wait: number;
  playing: { readonly source: AudioBufferSourceNode; readonly gain: GainNode } | null;
  level: number;
  /** Seconds nobody has wanted it. */
  idle: number;
}

export class Beds {
  private readonly all: readonly One[] = BED_IDS.map((id) => ({ id, buffer: null, loading: false, wait: 0, playing: null, level: 0, idle: 0 }));
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  /** Heard from inside a nest the outside is dull: what is above so many Hz is cut off. */
  private muffle: BiquadFilterNode | null = null;
  private dullAt = 20_000;
  private gone = false;

  /** `volume`: hers, 0..1. */
  constructor(private volume: number, private readonly from: Sound = sound, private readonly base = import.meta.env.BASE_URL) {}

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.out !== null && this.context !== null) this.out.gain.setTargetAtTime(volume, this.context.currentTime, 0.05);
  }

  /** From how many Hz up there is nothing left of them: all of it under the sky, less and less on the way into a nest (`nestSound.ts`). */
  dull(hz: number): void {
    if (Math.abs(hz - this.dullAt) < this.dullAt * 0.03) return;
    this.dullAt = hz;
    if (this.muffle !== null && this.context !== null) this.muffle.frequency.setTargetAtTime(hz, this.context.currentTime, 0.2);
  }

  /** What can be heard now, the loudest first. */
  get heard(): readonly BedId[] {
    return this.all.filter((one) => one.playing !== null && one.level > 0).sort((a, b) => b.level - a.level).map((one) => one.id);
  }

  /** Some times a second. `dt`: seconds since the last one. */
  play(mix: Mix, dt: number): void {
    const { context } = this.from;
    if (this.gone || context === null) return;
    if (context !== this.context) this.moveTo(context);
    if (context.state !== 'running') return;
    for (const one of this.all) {
      const bed = BEDS[one.id], level = this.volume > 0 ? mix[one.id] * bed.level : 0;
      one.wait = Math.max(0, one.wait - dt);
      one.idle = level > 0 ? 0 : one.idle + dt;
      if (level > 0 && one.buffer === null && !one.loading && one.wait === 0) void this.fetch(one, context);
      if (level > 0 && one.buffer !== null && one.playing === null) this.start(one, one.buffer, context);
      if (one.playing !== null && Math.abs(level - one.level) > 0.004) {
        one.playing.gain.gain.setTargetAtTime(level, context.currentTime, EASE);
        one.level = level;
      }
      if (one.idle > LINGERS) this.stop(one);
      if (one.idle > KEPT) one.buffer = null;
    }
  }

  /** She leaves the world. */
  dispose(): void {
    this.gone = true;
    const { context, out, all } = this;
    if (context === null || out === null) return;
    out.gain.setTargetAtTime(0, context.currentTime, 0.2);
    window.setTimeout(() => {
      for (const one of all) this.stop(one);
      out.disconnect();
      this.muffle?.disconnect();
    }, 1200);
  }

  /** The sound was made anew: what was playing is gone with the old one, what was fetched still counts. */
  private moveTo(context: AudioContext): void {
    for (const one of this.all) this.stop(one);
    this.context = context;
    this.out = context.createGain();
    this.out.gain.value = this.volume;
    this.muffle = context.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.Q.value = 0.5;
    this.muffle.frequency.value = this.dullAt;
    this.out.connect(this.muffle).connect(context.destination);
  }

  private start(one: One, buffer: AudioBuffer, context: AudioContext): void {
    const source = context.createBufferSource(), gain = context.createGain(), { loop } = BEDS[one.id];
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = LOOP_IN;
    source.loopEnd = LOOP_IN + loop;
    gain.gain.value = 0;
    source.connect(gain).connect(this.out as GainNode);
    // Somewhere in it, or coming back to a place it would always begin with the same bird.
    source.start(0, LOOP_IN + (context.currentTime * 7.3) % loop);
    one.playing = { source, gain };
    one.level = 0;
  }

  private stop(one: One): void {
    if (one.playing === null) return;
    try {
      one.playing.source.stop();
    } catch {
      // It went with its context.
    }
    one.playing.gain.disconnect();
    one.playing = null;
    one.level = 0;
  }

  private async fetch(one: One, context: AudioContext): Promise<void> {
    one.loading = true;
    try {
      const answer = await fetch(`${this.base}audio/${BEDS[one.id].file}.mp3`);
      if (!answer.ok) throw new Error(`${answer.status}`);
      const bytes = await answer.arrayBuffer();
      // The older way, with two functions: the one that gives a promise came to iPhones late.
      const buffer = await new Promise<AudioBuffer>((yes, no) => {
        void context.decodeAudioData(bytes, yes, no);
      });
      for (let i = 0; i < buffer.numberOfChannels; i += 1) joinLoop(buffer.getChannelData(i), buffer.sampleRate, BEDS[one.id].loop);
      one.buffer = buffer;
    } catch {
      one.wait = AGAIN;
    } finally {
      one.loading = false;
    }
  }
}

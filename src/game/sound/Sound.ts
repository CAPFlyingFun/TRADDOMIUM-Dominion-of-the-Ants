/**
 * THE GAME'S ONE SOUND: what everything that is heard is played through. From TOTL (`src/audio/sound.ts`), which has it from Anthill Airways, for the two things Joshua asked for:
 *
 *   THE SILENT SWITCH. The game tells iOS that it plays media, as a video does (`navigator.audioSession`, iOS 17 and later; before that a silent <audio> that goes round
 *   and round). Then only the volume buttons change it, and it is heard with the phone on silent.
 *
 *   EARPHONES IN AND OUT. When what the phone plays through changes, iOS stops a page's sound, and it stays stopped. So it is looked after: whenever the
 *   phone says that something changed, and every two seconds, for there are changes nothing tells of. A sound that has stopped while the game is before her is woken, which plays it on
 *   whatever the phone uses now. If it won't wake within a second it is made anew, once; after that the next touch tries again.
 *
 * A page may make no sound before the first touch, so everything begins there. While the game is behind another app it is quiet.
 *
 * Media of ours stops somebody else's: her own music pauses for it. So with her sounds turned all the way down the game makes none and claims nothing (`want`).
 */
interface AudioSession extends Partial<EventTarget> {
  type: string;
  readonly state?: string;
}

/** What a page of ours needs of the browser. Handed in, so that it can be tried without one. */
export interface SoundHost {
  makeContext(): AudioContext | null;
  readonly session: AudioSession | null;
  makeSilence(): HTMLAudioElement | null;
  readonly hidden: () => boolean;
  after(ms: number, then: () => void): void;
}

/** `asleep`: nobody has touched the screen yet. `none`: this browser has no sound. `off`: she wants none. */
export type SoundState = 'asleep' | 'on' | 'stopped' | 'none' | 'off';

/** Half a second of silence, made here. */
function silence(): string {
  const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), text = (at: number, s: string): void => {
    for (let i = 0; i < s.length; i += 1) b.setUint8(at + i, s.charCodeAt(i));
  };
  text(0, 'RIFF');
  b.setUint32(4, 36 + n, true);
  text(8, 'WAVEfmt ');
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true);
  b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true);
  b.setUint32(28, 8000, true);
  b.setUint16(32, 1, true);
  b.setUint16(34, 8, true);
  text(36, 'data');
  b.setUint32(40, n, true);
  for (let i = 0; i < n; i += 1) b.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
}

const page = (): SoundHost => ({
  makeContext: () => {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    try {
      return Context === undefined ? null : new Context();
    } catch {
      return null;
    }
  },
  session: (navigator as Navigator & { audioSession?: AudioSession }).audioSession ?? null,
  makeSilence: () => {
    const el = document.createElement('audio');
    el.src = silence();
    el.loop = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('x-webkit-airplay', 'deny');
    return el;
  },
  hidden: () => document.hidden,
  after: (ms, then) => {
    window.setTimeout(then, ms);
  },
});

/** Milliseconds a stopped sound has to wake, before it is made anew, and between two looks at it. */
const WAKES = 1000, LOOKS = 2000, SETTLES = 300;

export class Sound {
  /** What there is to play into, or null. It can become another one: whoever plays something looks every time. */
  context: AudioContext | null = null;
  private quiet: HTMLAudioElement | null = null;
  /** The phone plays us as media. */
  private asMedia = false;
  private waking = false;
  private renewed = 0;
  private away = false;
  private none = false;
  private begun = false;
  private wanted = true;

  constructor(private readonly host: SoundHost = page()) {}

  get state(): SoundState {
    if (!this.wanted) return 'off';
    if (this.none) return 'none';
    if (!this.begun) return 'asleep';
    return this.context?.state === 'running' ? 'on' : 'stopped';
  }

  /** She has touched something: the browser allows it now. Every touch calls this, so it wakes a sound that has stopped too. */
  touched(): void {
    this.begun = true;
    if (!this.wanted) return;
    this.beMedia();
    this.renewed = 0;
    if (this.context === null) this.make();
    else this.look();
  }

  /** Does she want any sound at all? Turned on again from Settings, it is a touch that does it. */
  want(on: boolean): void {
    if (on === this.wanted) return;
    this.wanted = on;
    if (on) {
      if (this.begun) this.touched();
      return;
    }
    this.quiet?.pause();
    this.asMedia = false;
    if (this.host.session !== null) this.host.session.type = 'auto';
    void this.context?.suspend().catch(() => undefined);
  }

  /** Is it still playing? If not, wake it. */
  look(): void {
    const { context, host } = this;
    if (context === null || !this.wanted || this.away || host.hidden() || context.state === 'running' || this.waking) return;
    this.waking = true;
    // The silent file stops with the rest; what iOS was told it keeps.
    if (host.session === null) this.asMedia = false;
    this.beMedia();
    void context.resume().catch(() => undefined);
    host.after(WAKES, () => {
      this.waking = false;
      if (this.context !== context || context.state === 'running' || !this.wanted || this.away || host.hidden() || this.renewed > 0) return;
      this.renewed += 1;
      context.onstatechange = null;
      void context.close().catch(() => undefined);
      this.context = null;
      this.make();
    });
  }

  /** The game goes behind another app, or comes back. */
  goAway(away: boolean): void {
    this.away = away;
    const { context } = this;
    if (away) {
      this.quiet?.pause();
      if (this.quiet !== null) this.asMedia = false;
      void context?.suspend().catch(() => undefined);
      return;
    }
    if (!this.wanted) return;
    void context?.resume().catch(() => undefined);
    this.host.after(SETTLES, () => this.look());
  }

  /** Listen to the page: touches, going away and coming back, and what the phone plays through. Call what comes back to stop. */
  attend(): () => void {
    const touched = (): void => this.touched(), changed = (): void => this.host.after(SETTLES, () => this.look()), seen = (): void => this.goAway(document.hidden);
    const kinds = ['pointerdown', 'touchend', 'keydown'] as const, devices = navigator.mediaDevices as MediaDevices | undefined, { session } = this.host;
    for (const kind of kinds) window.addEventListener(kind, touched, true);
    document.addEventListener('visibilitychange', seen);
    devices?.addEventListener?.('devicechange', changed);
    session?.addEventListener?.('statechange', changed);
    const every = window.setInterval(() => this.look(), LOOKS);
    return () => {
      for (const kind of kinds) window.removeEventListener(kind, touched, true);
      document.removeEventListener('visibilitychange', seen);
      devices?.removeEventListener?.('devicechange', changed);
      session?.removeEventListener?.('statechange', changed);
      window.clearInterval(every);
    };
  }

  private make(): void {
    const context = this.host.makeContext();
    this.context = context;
    this.none = context === null;
    if (context === null) return;
    context.onstatechange = () => {
      if (this.context === context && context.state !== 'running') this.look();
    };
    void context.resume().catch(() => undefined);
  }

  /** Through the silent switch. */
  private beMedia(): void {
    if (this.asMedia) return;
    const { session } = this.host;
    if (session !== null) {
      try {
        session.type = 'playback';
        this.asMedia = true;
      } catch {
        // Not allowed: then the switch counts.
      }
      return;
    }
    if (this.quiet === null) {
      this.quiet = this.host.makeSilence();
      this.quiet?.addEventListener('pause', () => {
        this.asMedia = false;
      });
    }
    void this.quiet?.play().then(() => {
      this.asMedia = true;
    }, () => undefined);
  }
}

export const sound = new Sound();

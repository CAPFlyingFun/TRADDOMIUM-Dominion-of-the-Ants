/**
 * WHAT HER PHONE HAS HEARD of the wild ones that begin to trust her, and of all that are hers: the host's word on it, kept until it says something else. And the way back, as with her guardians (`net/GuardLine.ts`): this phone walks what
 * is hers, and says where they are and what they are at.
 *
 * Pure.
 */
import type { Recruited } from '../life/recruited';
import type { MateLineOptions } from '../net/MateLine';
import { TrustBook } from './book';
import type { OwnReport, Trusting } from './contract';

/** Where they are is told this often, ms, for it is only written down. So many of them at once, or the message would be too long. */
const TOLD_MS = 1_000, AT_ONCE = 20;
/** Nobody has to hear of less than this: cm, and a share of its breath. */
const MOVED = 0.05, BREATH = 0.02;

const round = (v: number, by: number): number => Math.round(v * by) / by;
const isNews = (was: OwnReport | undefined, { at, doing, stamina }: OwnReport): boolean =>
  was === undefined || was.doing !== doing || Math.abs(was.stamina - stamina) > BREATH || Math.hypot(was.at.x - at.x, was.at.y - at.y, was.at.z - at.z) > MOVED;

export class Hers {
  /** Goes up whenever the host has said anything of it. */
  changes = 0;
  /** Her own pages of the host's book. */
  readonly trust = new TrustBook();
  /** All that are hers, the longest hers first. Another list whenever one of them has changed, and null as long as the host hasn't spoken of any since she came in. */
  now: readonly Recruited[] | null = null;
  private readonly told = new Map<string, OwnReport>();
  private toldAt = -Infinity;
  /** What they have eaten and the host doesn't know yet, by name. */
  private readonly eaten = new Map<string, number>();

  constructor(private readonly line: MateLineOptions | null = null) {}

  of(id: string): Recruited | null {
    return this.now?.find((r) => r.id === id) ?? null;
  }

  // ---- What the host says ----------------------------------------------------------------------------

  trusts(all: readonly Trusting[]): void {
    for (const { by: _, ...t } of all) this.trust.put(t);
    this.changes += 1;
  }

  hears(some: readonly Recruited[], gone: readonly string[] = []): void {
    const news = new Map(some.map((r) => [r.id, r])), all = this.now ?? [], known = new Set(all.map(({ id }) => id));
    this.now = [...all.filter(({ id }) => !gone.includes(id)).map((r) => news.get(r.id) ?? r), ...some.filter(({ id }) => !known.has(id))];
    for (const id of gone) {
      this.told.delete(id);
      this.eaten.delete(id);
    }
    this.changes += 1;
  }

  /** Let in, for the first time or again: the host is about to say all of it, and has to be told anew where they are. */
  clear(): void {
    this.now = null;
    this.trust.clear();
    this.told.clear();
    this.toldAt = -Infinity;
    this.changes += 1;
  }

  // ---- What this phone says ----------------------------------------------------------------------------

  /** Where they are and what they are at. Called every frame; it is sent now and then, and only of those there is something new of. What one has eaten (`ate`) is what it has since this was called last. `atOnce`: something has changed that the host is waiting for. */
  tell(reports: readonly OwnReport[], atOnce = false): void {
    const { line, eaten, told } = this;
    for (const { id, ate = 0 } of reports) if (ate > 0) eaten.set(id, (eaten.get(id) ?? 0) + ate);
    if (line === null || (!atOnce && line.now() - this.toldAt < TOLD_MS)) return;
    const news = reports.filter((r) => eaten.has(r.id) || isNews(told.get(r.id), r));
    if (news.length === 0) return;
    this.toldAt = line.now();
    const all = news.map(({ id, at: { x, y, z }, doing, stamina }): OwnReport => {
      const ate = eaten.get(id);
      return { id, at: { x: round(x, 100), y: round(y, 100), z: round(z, 100) }, doing, stamina: round(stamina, 100), ...(ate === undefined ? {} : { ate: Math.min(1, round(ate, 1e4)) }) };
    });
    eaten.clear();
    for (const one of all) told.set(one.id, one);
    for (let i = 0; i < all.length; i += AT_ONCE) line.send({ kind: 'ask', ask: { ask: 'walked', all: all.slice(i, i + AT_ONCE) } });
  }

  /** One of them has done what it was told (`orders/`). */
  done(who: string, no: number, strays = false): void {
    this.line?.send({ kind: 'done', who, no, ...(strays ? { strays: true as const } : {}) });
  }
}

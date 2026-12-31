/**
 * WHAT HER PHONE HAS HEARD of the wild ones that begin to trust her, and of all that are hers: the host's word on it, kept until it says something else. And the way back, as with her guardians (`net/GuardLine.ts`): this phone walks what
 * is hers, and says where they are and what they are at.
 *
 * IN A ROOM there are animals of others besides with which she may do something (`lent`, `own/wire.ts`), and one of hers can go along with somebody else (`led`). What this phone walks is `walks`, whoever they belong to. What is hers is `now`, wherever it goes.
 *
 * Pure.
 */
import type { Recruited } from '../life/recruited';
import type { MateLineOptions } from '../net/MateLine';
import type { Right } from '../own/contract';
import type { Asked, Lent } from '../own/wire';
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
  /** Those this phone walks: hers that go with nobody else, and those of others that go along with her. Another list whenever one of them has changed, and null as long as nothing is known. */
  walks: readonly Recruited[] | null = null;
  /** Animals of others with which she may do something. Another list whenever one of them has changed. */
  lent: readonly Lent[] = [];
  /** What others ask her about hers, the oldest first. */
  asked: readonly Asked[] = [];
  private readonly told = new Map<string, OwnReport>();
  private toldAt = -Infinity;
  /** What they have eaten and the host doesn't know yet, by name. */
  private readonly eaten = new Map<string, number>();

  constructor(private readonly line: MateLineOptions | null = null) {}

  of(id: string): Recruited | null {
    return this.now?.find((r) => r.id === id) ?? null;
  }

  lentOf(id: string): Lent | null {
    return this.lent.find(({ it }) => it.id === id) ?? null;
  }

  /** All that is known of it: one of hers, or one with which she may do something. */
  known(id: string): Recruited | null {
    return this.of(id) ?? this.lentOf(id)?.it ?? null;
  }

  /** May she do that with it, as far as this phone has heard? With hers everything. */
  may(id: string, what: Right): boolean {
    return this.of(id) !== null || this.lentOf(id)?.may.includes(what) === true;
  }

  /** Does this phone walk it? */
  readonly isWalked = (id: string): boolean => this.walks?.some((r) => r.id === id) === true;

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
    this.sorts();
  }

  /** Those of others: how it is with these from now on, and those that are none of her business any more. */
  lends(some: readonly Lent[], gone: readonly string[] = []): void {
    const news = new Set(some.map(({ it }) => it.id));
    // The host has spoken: whatever isn't among them doesn't go along with her.
    this.walks ??= [];
    this.lent = [...this.lent.filter(({ it: { id } }) => !news.has(id) && !gone.includes(id)), ...some];
    this.sorts();
  }

  asks(all: readonly Asked[]): void {
    this.asked = all;
  }

  private sorts(): void {
    const along = this.lent.filter(({ leads }) => leads === true).map(({ it }) => it);
    // Once there was one she knows of all of them, though it is none any more.
    this.walks = this.now === null && this.walks === null && along.length === 0 ? null : [...(this.now ?? []).filter(({ led }) => led === undefined), ...along];
    // What the host has heard of one while another phone walked it isn't what this one has said.
    for (const id of this.told.keys()) if (!this.isWalked(id)) this.told.delete(id);
    this.changes += 1;
  }

  /** Let in, for the first time or again: the host is about to say all of it, and has to be told anew where they are. */
  clear(): void {
    this.now = this.walks = null;
    this.lent = [];
    this.asked = [];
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

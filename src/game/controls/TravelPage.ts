/**
 * WHERE TO? The island with every place she knows the way to, over the whole screen like the settings. What she doesn't
 * know yet is a faint dot without a name.
 *
 * It is made anew when it is opened and is empty the rest of the time.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { siteOf } from '../nest/catalog';
import { BEACONS, beaconOf } from '../travel/beacons';
import { IslandMap, type MapDot } from '../ui/IslandMap';
import { beaconWords, counted, farWords, homeWords } from '../ui/placeNames';
import type { Ways } from '../ui/ways';

export interface TravelOptions {
  /** Off she goes, to the place of this name. */
  readonly onTravel: (to: string) => void;
  /** Why she can't go there just now, in words, or ''. */
  readonly noTravel?: (to: string) => string;
  /** Back to the game. */
  readonly onResume: () => void;
}

interface Goal {
  readonly name: string;
  readonly words: string;
  readonly at: WorldPoint;
  readonly region: string;
  readonly far: number;
}

/** Everywhere she can go: home first, then the nearest. */
export function goalsOf({ from, here, home, known }: Ways): readonly Goal[] {
  const far = (at: WorldPoint): number => Math.hypot(at.wx - here.wx, at.wz - here.wz), out: Goal[] = [], nest = siteOf(home);
  for (const name of known) {
    const beacon = beaconOf(name);
    if (beacon !== null && name !== from) out.push({ name, words: beaconWords(name), at: beacon.at, region: beacon.region, far: far(beacon.at) });
  }
  out.sort((a, b) => a.far - b.far);
  return nest === null || home === from ? out : [{ name: home, words: 'Home', at: nest.at, region: nest.region, far: far(nest.at) }, ...out];
}

export class TravelPage {
  readonly element = document.createElement('section');
  private readonly body: HTMLElement;
  private readonly go: HTMLButtonElement;
  private ways: Ways | null = null;
  private map: IslandMap | null = null;
  private to: string | null = null;

  constructor(private readonly options: TravelOptions) {
    const { element } = this;
    element.className = 'set travel';
    element.hidden = true;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('aria-label', 'Travel');
    element.innerHTML = `
      <header class="set-head">
        <button type="button" class="set-back">Back</button>
        <h2>Where to?</h2>
        <span class="travel-all"></span>
        <button type="button" class="set-resume travel-go">Travel</button>
      </header>
      <div class="travel-body"></div>`;
    this.body = element.querySelector('.travel-body') as HTMLElement;
    this.go = element.querySelector('.travel-go') as HTMLButtonElement;
    (element.querySelector('.set-back') as HTMLElement).addEventListener('click', () => options.onResume());
    this.go.addEventListener('click', () => {
      const { to } = this;
      if (to === null) return;
      options.onResume();
      options.onTravel(to);
    });
  }

  show(on: boolean): void {
    this.element.hidden = !on;
    if (on) this.draw();
    else {
      this.map = null;
      this.body.replaceChildren();
    }
  }

  /** What she can choose from has changed. While she isn't at a place any more, what was there stays to be seen. */
  tell(ways: Ways | null): void {
    if (ways === null) return;
    this.ways = ways;
    if (!this.element.hidden) this.draw();
  }

  /** Now and then while it is open: whether she can go changes by itself. */
  pass(): void {
    if (!this.element.hidden) this.allow();
  }

  dispose(): void {
    this.element.remove();
  }

  private draw(): void {
    const { ways } = this, goals = ways === null ? [] : goalsOf(ways), { players } = ways ?? {};
    if (!goals.some((g) => g.name === this.to)) this.to = goals[0]?.name ?? null;
    const map = (this.map = new IslandMap((id) => this.pick(id, true))), left = document.createElement('div'), list = document.createElement('div'), key = document.createElement('p');
    left.className = 'travel-map';
    key.className = 'map-key';
    key.innerHTML = [['here', 'You'], ['home', 'Home'], ['known', 'You know the way'], ['faint', 'Not found yet']].map(([look, words]) => `<span><i class="key-${look}"></i>${words}</span>`).join('');
    left.append(map.element, key);
    list.className = 'travel-list';
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-label', 'Places you know');
    list.append(...goals.map((g) => {
      const row = document.createElement('button'), here = players?.[g.region];
      row.type = 'button';
      row.dataset.to = g.name;
      row.setAttribute('role', 'radio');
      row.innerHTML = '<strong></strong><span></span><small></small>';
      (row.querySelector('strong') as HTMLElement).textContent = g.words;
      (row.querySelector('span') as HTMLElement).textContent = farWords(g.far);
      (row.querySelector('small') as HTMLElement).textContent = [...(g.name === ways?.home ? [homeWords(g.name)] : []), ...(here === undefined ? [] : [`${counted(here, 'player')} in the region`])].join(' · ');
      row.addEventListener('click', () => this.pick(g.name, false));
      return row;
    }));
    this.body.replaceChildren(left, list);
    this.mark();
  }

  /** The button, and what stands in the way. */
  private allow(): void {
    const { to, ways } = this, why = to === null ? '' : this.options.noTravel?.(to) ?? '', { everybody } = ways ?? {};
    this.go.disabled = to === null || why !== '';
    const all = this.element.querySelector('.travel-all') as HTMLElement, now = why !== '' ? why : everybody === undefined ? '' : `${counted(everybody, 'player')} on the island`;
    if (all.textContent !== now) all.textContent = now;
  }

  private pick(to: string, bring: boolean): void {
    this.to = to;
    this.mark();
    if (bring) this.body.querySelector(`[data-to="${to}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }

  /** The one she has chosen, on the map and in the list. */
  private mark(): void {
    const { ways, to } = this;
    for (const row of this.body.querySelectorAll<HTMLElement>('[data-to]')) row.setAttribute('aria-checked', String(row.dataset.to === to));
    this.allow();
    if (ways === null) return;
    const goals = goalsOf(ways), known = new Set(ways.known), nest = siteOf(ways.home);
    const dots: MapDot[] = BEACONS.filter((b) => !known.has(b.name)).map((b) => ({ id: b.name, at: b.at, look: 'faint', still: true }));
    dots.push(...goals.filter((g) => g.name !== ways.home).map((g) => ({ id: g.name, at: g.at, look: 'plain' })));
    if (nest !== null) dots.push({ id: ways.home, at: nest.at, look: 'bright', still: ways.home === ways.from });
    dots.push({ id: 'here', at: ways.here, look: 'here', still: true });
    this.map?.show(dots, to);
  }
}

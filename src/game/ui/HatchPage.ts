/**
 * WHERE WILL YOU COME OUT? For somebody new: the island, its regions, and the nests in the one she picks. She hatches in the tutorial
 * anthill, wherever that is (`school/contract.ts`); what is picked here is where she comes out of it, and lives from then on.
 * Plain DOM. It is made when it is needed and gone when it is left.
 */
import { FIRST_HOME, nestsIn, type NestSite } from '../nest/catalog';
import { RECOMMENDED, regionOf, REGIONS, type Region } from '../world/regions';
import { IslandMap } from './IslandMap';
import { counted, hardnessOf, landOf, LANDS, nestLabel } from './placeNames';

export interface HatchOptions {
  /** The nest chosen last time, or ''. */
  readonly last: string;
  /** How many players are in each region, by id, where that is known. */
  readonly players?: Readonly<Record<string, number>>;
  readonly nestsIn?: (region: string) => readonly NestSite[];
  readonly onChoose: (nest: string) => void;
  readonly onBack: () => void;
}

export class HatchPage {
  readonly element = document.createElement('section');
  private readonly map = new IslandMap((id) => this.turnTo(id));
  private readonly list: HTMLSelectElement;
  private readonly nestsIn: (region: string) => readonly NestSite[];
  /** Those of the recommended ones that have a nest. */
  private readonly first: readonly Region[];
  /** The regions that have a nest at all. */
  private readonly open: ReadonlySet<string>;
  private region: Region;
  private nest: string | null;

  constructor(private readonly options: HatchOptions) {
    const { element } = this;
    this.nestsIn = options.nestsIn ?? nestsIn;
    this.first = RECOMMENDED.map(regionOf).filter((r): r is Region => r !== null && this.nestsIn(r.id).length > 0);
    this.open = new Set(REGIONS.filter((r) => this.nestsIn(r.id).length > 0).map((r) => r.id));
    element.className = 'hatch';
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-label', 'Where will you come out?');
    element.innerHTML = `
      <header><button type="button" class="hatch-back">Back</button><h2>Where will you come out?</h2><button type="button" class="hatch-go">Live here</button></header>
      <div class="hatch-side">
        <div class="hatch-regions"><div class="hatch-first" role="radiogroup" aria-label="Good places to begin"></div><select class="hatch-list" aria-label="All regions"></select></div>
        <div class="hatch-about" role="status"><h3></h3><p class="hatch-facts"></p><p class="hatch-words"></p></div>
        <div class="hatch-nests" role="radiogroup" aria-label="Nests"></div>
        <p class="hatch-friends"></p>
      </div>`;
    this.list = this.find<HTMLSelectElement>('.hatch-list');
    element.querySelector('header')?.after(this.map.element);
    for (const r of this.first) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = r.name;
      chip.dataset.region = r.id;
      chip.setAttribute('role', 'radio');
      chip.addEventListener('click', () => this.turnTo(r.id));
      this.find('.hatch-first').append(chip);
    }
    this.list.add(new Option('All regions', ''));
    for (const { id, label } of LANDS) {
      const group = document.createElement('optgroup');
      group.label = label;
      group.append(...REGIONS.filter((r) => r.environment === id).map((r) => new Option(r.name, r.id)));
      this.list.add(group);
    }
    this.list.addEventListener('change', () => {
      if (this.list.value !== '') this.turnTo(this.list.value);
      else this.draw();
    });
    this.find('.hatch-back').addEventListener('click', () => options.onBack());
    this.find('.hatch-go').addEventListener('click', () => {
      if (this.nest !== null) options.onChoose(this.nest);
    });
    const last = REGIONS.flatMap((r) => this.nestsIn(r.id)).find((n) => n.name === options.last);
    this.region = regionOf(last?.region ?? '') ?? this.first[0] ?? REGIONS[0];
    this.nest = last?.name ?? this.usual();
    this.draw();
  }

  dispose(): void {
    this.element.remove();
  }

  private find<E extends HTMLElement>(what: string): E {
    return this.element.querySelector(what) as E;
  }

  /** The nest that is chosen to begin with, so that whoever picks nothing starts beside others who don't. */
  private usual(): string | null {
    const nests = this.nestsIn(this.region.id);
    return (nests.find((n) => n.name === FIRST_HOME) ?? nests[0])?.name ?? null;
  }

  private turnTo(id: string): void {
    const region = regionOf(id);
    if (region === null || region === this.region) return;
    this.region = region;
    this.nest = this.usual();
    this.draw();
  }

  private draw(): void {
    const { region, first, open, options: { players } } = this, nests = this.nestsIn(region.id), here = players?.[region.id];
    this.map.show(REGIONS.map((r) => ({ id: r.id, at: r.at, look: !open.has(r.id) ? 'faint' : first.includes(r) ? 'bright' : 'plain' })), region.id);
    for (const chip of this.element.querySelectorAll<HTMLElement>('[data-region]')) chip.setAttribute('aria-checked', String(chip.dataset.region === region.id));
    this.list.value = first.includes(region) ? '' : region.id;
    this.list.classList.toggle('is-on', this.list.value !== '');
    this.find('h3').textContent = region.name;
    this.find('.hatch-facts').textContent = [landOf(region), hardnessOf(region), ...(nests.length === 0 ? [] : [counted(nests.length, 'nest')]), ...(here === undefined ? [] : [`${counted(here, 'player')} here`])].join(' · ');
    this.find('.hatch-words').textContent = region.description;
    this.find('.hatch-nests').replaceChildren(...nests.map((n) => {
      const chip = document.createElement('button'), label = nestLabel(n.name);
      chip.type = 'button';
      chip.textContent = n.name === FIRST_HOME ? label : label.replace('Nest ', '');
      chip.setAttribute('role', 'radio');
      chip.setAttribute('aria-label', label);
      chip.setAttribute('aria-checked', String(n.name === this.nest));
      chip.addEventListener('click', () => {
        this.nest = n.name;
        for (const other of this.find('.hatch-nests').children) other.setAttribute('aria-checked', String(other === chip));
      });
      return chip;
    }));
    this.find('.hatch-friends').textContent = nests.length === 0 ? 'There are no nests here yet. Pick another region.' : 'You learn to be an ant in the tutorial anthill first. Then you come out here, and this nest is your home. Friends who pick the same one come out in the same place.';
    this.find<HTMLButtonElement>('.hatch-go').disabled = this.nest === null;
  }
}

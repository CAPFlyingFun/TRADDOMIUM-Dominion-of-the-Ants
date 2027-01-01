/**
 * WHO HOLDS ON TO ONE ANIMAL BY HER OWN FEET, AND WHAT THEY ALL WEIGH (Joshua, 2027-01-01: “When a passenger attaches or detaches, update the host’s cached passenger mass”). The sum is made anew when somebody gets on or off, or when one of them weighs something
 * else than before, and never in between. There may be any number of them.
 *
 * Pure.
 */
export class Riders {
  private readonly all = new Map<string, number>();
  private sum = 0;
  /** How often the sum has been made. Whoever goes by it can see by this that it is another one. */
  changes = 0;

  /** All of them together, mg. */
  get mg(): number {
    return this.sum;
  }
  get many(): number {
    return this.all.size;
  }
  has(id: string): boolean {
    return this.all.has(id);
  }
  ids(): readonly string[] {
    return [...this.all.keys()];
  }

  /** She is on it and weighs so much, mg. */
  on(id: string, mg: number): void {
    if (this.all.get(id) === mg) return;
    this.all.set(id, mg);
    this.adds();
  }

  off(id: string): void {
    if (this.all.delete(id)) this.adds();
  }

  private adds(): void {
    this.sum = 0;
    for (const mg of this.all.values()) this.sum += mg;
    this.changes += 1;
  }
}

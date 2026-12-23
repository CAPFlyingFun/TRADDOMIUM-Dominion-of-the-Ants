/**
 * WHAT THE STRESS TEST SHOWS: one line with a Stop button while it runs, and the
 * report with ways to take it along when it is over.
 */
import type { StressReadout } from '../../engine/lab/stressTest';

export interface StressCardOptions {
  readonly onStop: () => void;
  readonly onAgain: () => void;
  readonly onDone: () => void;
}

/** Milliseconds between two writes to the page: the page must not be what is measured. */
const EVERY = 250;

/** How it is getting on, in words. Pure. */
export function progressWords(r: StressReadout | null): string {
  if (r === null) return 'Bringing the insects in';
  if (r.phase === 'warmup' || r.phase === 'idle') return 'Measuring without insects';
  const now = `${r.creatures} ${r.creatures === 1 ? 'insect' : 'insects'} · ${r.fps.toFixed(0)} FPS`;
  return r.phase === 'recovery' ? `${now} · done in ${Math.ceil(r.recoveryLeftS)}` : `${now} · ${r.rate} a second`;
}

export class StressCard {
  readonly element = document.createElement('div');
  private readonly live: HTMLElement;
  private readonly words: HTMLElement;
  private readonly stop: HTMLButtonElement;
  private readonly over: HTMLElement;
  private readonly text: HTMLElement;
  private readonly said: HTMLElement;
  private wroteAt = -Infinity;
  private name = 'stress-test.txt';

  constructor(options: StressCardOptions) {
    const { element } = this;
    element.className = 'stress';
    element.innerHTML = `
      <div class="stress-live"><span></span><button type="button">Stop</button></div>
      <div class="panel" hidden>
        <div class="panel-card" role="dialog" aria-modal="true" aria-label="Stress test">
          <section class="stress-over">
            <h2></h2>
            <pre tabindex="0"></pre>
            <p class="stress-said" role="status"></p>
            <div class="stress-row">
              <button type="button" class="panel-big stress-copy">Copy</button>
              <button type="button" class="panel-big stress-save">Save</button>
              <button type="button" class="panel-big stress-again">Run again</button>
              <button type="button" class="panel-big stress-done">Done</button>
            </div>
          </section>
        </div>
      </div>`;
    const find = (name: string): HTMLElement => element.querySelector(name) as HTMLElement;
    this.live = find('.stress-live');
    this.words = find('.stress-live span');
    this.stop = find('.stress-live button') as HTMLButtonElement;
    this.over = find('.panel');
    this.text = find('pre');
    this.said = find('.stress-said');
    this.stop.addEventListener('click', options.onStop);
    find('.stress-copy').addEventListener('click', () => void this.copy());
    find('.stress-save').addEventListener('click', () => void this.save());
    find('.stress-again').addEventListener('click', options.onAgain);
    find('.stress-done').addEventListener('click', options.onDone);
  }

  /** While it runs. `null`: the insects are still on their way. */
  progress(r: StressReadout | null): void {
    const now = performance.now();
    if (r !== null && now - this.wroteAt < EVERY) return;
    this.wroteAt = now;
    this.over.hidden = true;
    this.live.hidden = false;
    this.words.textContent = progressWords(r);
    this.stop.hidden = r?.phase === 'recovery';
  }

  /** It is over. `name` is what the file is called. */
  result(headline: string, report: string, name: string): void {
    this.name = name;
    this.live.hidden = true;
    this.over.hidden = false;
    (this.over.querySelector('h2') as HTMLElement).textContent = headline;
    this.text.textContent = report;
    this.text.scrollTop = 0;
    this.said.textContent = '';
  }

  private get report(): string {
    return this.text.textContent ?? '';
  }

  private async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.report);
      this.said.textContent = 'Copied';
    } catch {
      this.said.textContent = 'Copying didn’t work. Press and hold the text to select it.';
    }
  }

  /** The phone's own sheet, where it can be sent or put in Files. Where there is none, a download. */
  private async save(): Promise<void> {
    const file = new File([this.report], this.name, { type: 'text/plain' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        this.said.textContent = 'Saved or sent';
        return;
      } catch (error) {
        // Closing the sheet is not a failure.
        if ((error as Error).name === 'AbortError') return;
      }
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = this.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    this.said.textContent = `Saved as ${this.name}`;
  }

  dispose(): void {
    this.element.remove();
  }
}

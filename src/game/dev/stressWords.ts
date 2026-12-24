/** What the stress test says while it runs. The card it is shown on is `RunCard`. Pure. */
import type { StressReadout } from '../../engine/lab/stressTest';

/** How it is getting on, in words. */
export function progressWords(r: StressReadout | null): string {
  if (r === null) return 'Bringing the insects in';
  if (r.phase === 'warmup' || r.phase === 'idle') return 'Measuring without insects';
  const now = `${r.creatures} ${r.creatures === 1 ? 'insect' : 'insects'} · ${r.fps.toFixed(0)} FPS`;
  return r.phase === 'recovery' ? `${now} · done in ${Math.ceil(r.recoveryLeftS)}` : `${now} · ${r.rate} a second`;
}

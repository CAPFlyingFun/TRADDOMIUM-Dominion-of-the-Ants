/**
 * HOW WET WEBS ARE, 0..1, by the hour and the weather. Dew falls in the last hours of a still, clear night, lies until the sun is well up, and is gone by the middle of the morning. Wind and clouds keep it away. Rain hangs its drops in them
 * within minutes, and after it they dry by and by.
 *
 * Only for the eye. Nobody sticks any less for it, so no two phones need to agree on it.
 *
 * Pure.
 */
import type { WeatherNow } from '../../engine/world/weather/weather';

/** O'clock: from when on it falls, when there is most of it, how long that stays, and when it is gone. And the most of it. */
const FALLS = 2, MOST = 5.5, LIES = 7.6, GONE = 9.8, ALL = 0.75;
/**
 * Wind that is weaker than the first, cm/s, does it no harm, and with the second there is none. And so much of it a closed sky keeps away. It is the wind ten metres up that is told here, and down among the stems there is far less of it. The second
 * was 700 until v3.0.90, and dew that shows came seldom (Joshua): with 1250 it comes about twice as often, on one morning in two instead of one in four, reckoned for trade winds of 20 km/h in the mean under a half-covered sky.
 */
const STILL = 150, WINDY = 1250, CLOUDS = 0.7;
/** mm an hour that hang webs as full as can be, and how full that is. */
const RAINS = 1.5, DROPS = 0.9;
/** Hours it takes them to get wet in the rain, and to dry again. */
const WETS = 0.08, DRIES = 0.9;

const ramp = (x: number, from: number, to: number): number => Math.min(1, Math.max(0, (x - from) / (to - from)));

/** The dew of that hour, 0..24, if the weather stays as it is. */
export function dewOf(hour: number, { cloud, windX, windZ }: Pick<WeatherNow, 'cloud' | 'windX' | 'windZ'>): number {
  if (hour < FALLS || hour >= GONE) return 0;
  const there = hour < MOST ? ramp(hour, FALLS, MOST) : 1 - ramp(hour, LIES, GONE), calm = 1 - ramp(Math.hypot(windX, windZ), STILL, WINDY);
  return ALL * there * there * (3 - 2 * there) * calm * (1 - CLOUDS * ramp(cloud, 0.3, 1));
}

export class Wet {
  /** How wet they are just now. */
  now = 0;
  private hour: number | null = null;

  /** Once a frame, or whenever somebody looks: at that hour, 0..24. */
  update(hour: number, weather: Pick<WeatherNow, 'cloud' | 'windX' | 'windZ' | 'rainMmHr'>): number {
    const wants = Math.max(dewOf(hour, weather), DROPS * ramp(weather.rainMmHr, 0, RAINS)), was = this.hour, gone = was === null ? Infinity : (hour - was + 24) % 24;
    this.hour = hour;
    // The clock was set, or nobody has looked for a long time: it is as it would be by now.
    if (gone > 6) return (this.now = wants);
    const most = gone / (wants > this.now ? WETS : DRIES);
    return (this.now += Math.max(-most, Math.min(most, wants - this.now)));
  }
}

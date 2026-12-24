/** HOW BIG THE SHADOW MAP ROUND HER IS (`NearShadow.ts`). Pure. */
export interface NearShadowSize {
  /** Dots a side. */
  readonly map: number;
  /** Half the patch, cm. */
  readonly reach: number;
  /** Drawn afresh every this many frames. */
  readonly every: number;
}

export const NEAR_SHADOW: Readonly<Record<'medium' | 'high', NearShadowSize>> = Object.freeze({
  medium: { map: 1024, reach: 6.5, every: 2 },
  high: { map: 1536, reach: 8, every: 1 },
});

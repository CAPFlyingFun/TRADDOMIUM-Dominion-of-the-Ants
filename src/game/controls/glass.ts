/** THE SCREEN, in points, and what the phone's own edges (the notch, the corners, the home bar) take of it. */
export interface Glass {
  readonly wide: number;
  readonly high: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

let edges: HTMLElement | null = null;

/** Measured afresh: turning the phone or the browser's own bars change it. */
export function measureGlass(): Glass {
  if (edges === null || !edges.isConnected) {
    edges = document.createElement('div');
    edges.style.cssText = 'position:fixed;width:0;height:0;visibility:hidden;pointer-events:none;padding:var(--safe-t,0) var(--safe-r,0) var(--safe-b,0) var(--safe-l,0)';
    document.body.append(edges);
  }
  const style = getComputedStyle(edges);
  const of = (side: string): number => parseFloat(style.getPropertyValue(`padding-${side}`)) || 0;
  return { wide: window.innerWidth, high: window.innerHeight, left: of('left'), right: of('right'), top: of('top'), bottom: of('bottom') };
}

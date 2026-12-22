/**
 * WHO MAY CONNECT. A browser always says which site a page came from, and a page
 * can't lie about it, so this keeps other people's sites off our server. It isn't
 * a lock: a program that isn't a browser can say anything.
 *
 * Pure.
 */
const THIS_MACHINE = new Set(['localhost', '127.0.0.1', '[::1]']);

/** `allowed` is a list of origins such as `https://example.github.io`, separated by spaces. */
export function mayConnect(origin: string | null, allowed: string): boolean {
  if (origin === null) return false;
  if (allowed.split(/\s+/).includes(origin)) return true;
  try {
    const { protocol, hostname } = new URL(origin);
    return (protocol === 'http:' || protocol === 'https:') && THIS_MACHINE.has(hostname);
  } catch {
    return false;
  }
}

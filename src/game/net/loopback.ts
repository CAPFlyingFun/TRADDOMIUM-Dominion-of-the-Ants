/** Joining a host to a wire, and the wire used when both ends are in this phone. Pure. */
import { LoopbackTransport } from '../../engine/net/LoopbackTransport';
import type { Transport } from '../../engine/net/Transport';
import type { Host } from './Host';

/** Hand the host one end of an open wire. */
export function plugIn(host: Host, end: Transport, now: () => number): void {
  const link = host.connect({
    send: (message) => {
      if (end.state === 'open') end.send(message);
    },
    close: () => end.disconnect(),
  }, now());
  end.onMessage((raw) => host.receive(link, raw, now()));
  end.onClose(() => host.disconnect(link, now()));
}

/** A perfect wire to a host in this phone. Returns the player's end, not yet opened. */
export function localWire(host: Host, now: () => number): Transport {
  const [phone, far] = LoopbackTransport.pair();
  void far.connect();
  plugIn(host, far, now);
  return phone;
}

/**
 * The smallest thing the wire itself has to know about a message: it is a
 * plain object with a `kind`. Which kinds exist and what each one holds is the
 * game's business (`src/game/net/protocol.ts`), checked again on arrival.
 */
export interface WireMessage {
  readonly kind: string;
}

export interface HelloMessage extends WireMessage {
  readonly kind: 'hello';
}

export function isMessage(value: unknown): value is WireMessage {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && typeof (value as { kind?: unknown }).kind === 'string';
}

/** The first thing a client says. The socket remembers it so a dropped link can say it again. */
export function isHello(value: unknown): value is HelloMessage {
  return isMessage(value) && value.kind === 'hello';
}

import type { ClientID } from "@openfront/engine-api/Schemas";

export interface Verdict {
  client: ClientID;
  turn: number;
  yours: number;
  theirs: number;
}

/** Compares the state hashes clients report. */
export class Desync {
  private readonly votes = new Map<number, Map<ClientID, number>>();
  /** The hash that stands for a turn, for clients who get there later. */
  private readonly settled = new Map<number, number>();
  private settledTo = -1;

  report(client: ClientID, turn: number, hash: number): Verdict | null {
    const theirs = this.settled.get(turn);
    if (theirs !== undefined) {
      return hash === theirs ? null : { client, turn, yours: hash, theirs };
    }
    if (turn <= this.settledTo) {
      this.settled.set(turn, hash);
      return null;
    }
    const votes = this.votes.get(turn) ?? new Map<ClientID, number>();
    this.votes.set(turn, votes.set(client, hash));
    return null;
  }

  /** Settles the turns up to `turn` and names who had another hash. */
  settle(turn: number): Verdict[] {
    this.settledTo = Math.max(this.settledTo, turn);
    const verdicts: Verdict[] = [];
    for (const [t, votes] of this.votes) {
      if (t > turn) continue;
      this.votes.delete(t);
      const counts = new Map<number, number>();
      for (const h of votes.values()) counts.set(h, (counts.get(h) ?? 0) + 1);
      const [top, next] = [...counts].sort((a, b) => b[1] - a[1]);
      // On a tie nobody can be trusted: each side hears the other's.
      const tie = next !== undefined && next[1] === top[1];
      if (!tie) this.settled.set(t, top[0]);
      for (const [client, yours] of votes) {
        const theirs = yours !== top[0] ? top[0] : tie ? next[0] : yours;
        if (theirs !== yours) verdicts.push({ client, turn: t, yours, theirs });
      }
    }
    return verdicts;
  }
}

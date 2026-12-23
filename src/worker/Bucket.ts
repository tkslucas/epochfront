/** Lets `burst` through at once and `perSecond` on average. */
export class Bucket {
  private tokens: number;

  constructor(
    private readonly burst: number,
    private readonly perSecond: number,
    private at: number,
  ) {
    this.tokens = burst;
  }

  take(now: number): boolean {
    const seconds = Math.max(0, now - this.at) / 1000;
    this.at = now;
    this.tokens = Math.min(this.burst, this.tokens + seconds * this.perSecond);
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

/** How long a game has been played, in ms, leaving out pauses */
export class Clock {
  private before: number;
  private since: number | null = null;

  constructor (before = 0) {
    this.before = before;
  }

  get now (): number {
    return this.before + (this.since === null ? 0 : performance.now() - this.since);
  }

  run (running: boolean): void {
    this.before = this.now;
    this.since = running ? performance.now() : null;
  }
}

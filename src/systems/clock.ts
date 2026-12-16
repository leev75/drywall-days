// Game clock: a workday runs 7:00 to 17:00. By default one real second is one game minute.
export class GameClock {
  minutes: number;
  constructor(public startHour = 7, public endHour = 17, public gameMinutesPerSecond = 1) {
    this.minutes = startHour * 60;
  }
  tick(realSeconds: number) { this.minutes += realSeconds * this.gameMinutesPerSecond; }
  get overtime() { return this.minutes >= this.endHour * 60; }
  label() {
    const h = Math.floor(this.minutes / 60), m = Math.floor(this.minutes % 60);
    return `${h}:${String(m).padStart(2, '0')}`;
  }
}

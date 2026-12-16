// Every mini-game follows the same shape: one main action, a clear target, instant feedback, a 1-3 star grade.
export interface TaskEvents {
  pop(text: string, color: string): void;
  progress(done: number, goal: number, avgStars: number): void;
  finished(grade: 1 | 2 | 3): void;
  money(amount: number): void;
}
export interface Task {
  readonly title: string;
  readonly hint: string;
  primaryDown(): void;
  primaryUp(): void;
  update(dt: number): void;
  /** true while the task owns the controls (the player cannot walk) */
  readonly busy: boolean;
  readonly done: boolean;
}

export type RecognitionMode = "static" | "phrase";
export interface OwnedRecognitionSession { start(): void | Promise<void>; stop(): void; release(): Promise<void>; }
/** One meeting owns one inference lease. Invalidate callbacks synchronously;
 * drain the previous detector before another engine can start. Never owns media. */
export class RecognitionSessionOwner {
  private current?: { mode: RecognitionMode; session: OwnedRecognitionSession };
  private queue: Promise<void> = Promise.resolve();
  private running: RecognitionMode | "stopped" = "stopped";
  private listeners = new Set<() => void>();
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => this.running;
  owns(mode: RecognitionMode) { return this.current?.mode === mode; }
  private update(mode: RecognitionMode | "stopped") { this.running = mode; this.listeners.forEach(listener => listener()); }
  activate(mode: RecognitionMode, session: OwnedRecognitionSession) {
    this.cancel();
    const entry = { mode, session }; this.current = entry;
    this.queue = this.queue.catch(() => undefined).then(async () => {
      if (this.current !== entry) return;
      this.update(mode);
      try { await session.start(); }
      catch { if (this.current === entry) this.cancel(); }
    });
    return () => { if (this.current === entry) this.cancel(); };
  }
  cancel() {
    const previous = this.current; this.current = undefined;
    if (!previous) return;
    previous.session.stop();
    this.queue = this.queue.catch(() => undefined).then(async () => {
      try { await previous.session.release(); }
      finally { this.update("stopped"); }
    });
  }
  async settled() { await this.queue; }
}
export interface RecognitionControl { enabled: boolean; owner: RecognitionSessionOwner; onUnavailable?: () => void; }

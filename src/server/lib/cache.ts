interface Entry<T> {
  value: T;
  expiresAt: number;
}

/** Fast isolate-level TTL + LRU cache paired with MySQL persistence where needed. */
export class TtlCache<T> {
  private readonly max: number;
  private readonly ttlMs: number;
  private readonly map = new Map<string, Entry<T>>();

  constructor(max: number, ttlMs: number) {
    this.max = max;
    this.ttlMs = ttlMs;
  }

  get(key: string): T | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T): void {
    if (this.map.size >= this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

export class InFlight<T> {
  private readonly map = new Map<string, Promise<T>>();

  run(key: string, factory: () => Promise<T>): Promise<T> {
    const existing = this.map.get(key);
    if (existing) return existing;
    const promise = factory().finally(() => this.map.delete(key));
    this.map.set(key, promise);
    return promise;
  }

  get size(): number {
    return this.map.size;
  }
}

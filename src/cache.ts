import fs from "node:fs";
import path from "node:path";

export interface CacheEntry {
  key: string;
  response: string;
  tokensSaved: number;
  createdAt: number;
}

export class ResponseCache {
  private store = new Map<string, CacheEntry>();
  private readonly ttlMs: number;
  private readonly filePath: string | null;

  constructor(ttlMs = 1000 * 60 * 60, filePath: string | null = null) {
    this.ttlMs = ttlMs;
    this.filePath = filePath;
    this.load();
  }

  private load(): void {
    if (!this.filePath || !fs.existsSync(this.filePath)) return;
    try {
      const raw = fs.readFileSync(this.filePath, "utf-8");
      const entries = JSON.parse(raw) as CacheEntry[];
      const now = Date.now();
      for (const entry of entries) {
        if (now - entry.createdAt <= this.ttlMs) {
          this.store.set(entry.key, entry);
        }
      }
    } catch {
      // Ignore corrupted cache file on startup
    }
  }

  private save(): void {
    if (!this.filePath) return;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(
        this.filePath,
        JSON.stringify(Array.from(this.store.values()), null, 2),
        "utf-8"
      );
    } catch {
      // Non-fatal persistence error
    }
  }

  normalizeKey(prompt: string): string {
    return prompt
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  get(prompt: string): CacheEntry | null {
    const key = this.normalizeKey(prompt);
    const entry = this.store.get(key);
    if (!entry) return null;

    if (Date.now() - entry.createdAt > this.ttlMs) {
      this.store.delete(key);
      this.save();
      return null;
    }
    return entry;
  }

  set(prompt: string, response: string, tokensSaved: number): void {
    const key = this.normalizeKey(prompt);
    this.store.set(key, {
      key,
      response,
      tokensSaved,
      createdAt: Date.now(),
    });
    this.save();
  }

  clear(): void {
    this.store.clear();
    this.save();
  }

  size(): number {
    return this.store.size;
  }
}

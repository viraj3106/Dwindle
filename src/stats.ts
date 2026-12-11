import fs from "node:fs";
import path from "node:path";

export interface UsageStats {
  totalRequests: number;
  cacheHits: number;
  totalOriginalTokens: number;
  totalOptimizedTokens: number;
  totalTokensSaved: number;
  totalEstimatedCostSavedUsd: number;
}

const EMPTY_STATS: UsageStats = {
  totalRequests: 0,
  cacheHits: 0,
  totalOriginalTokens: 0,
  totalOptimizedTokens: 0,
  totalTokensSaved: 0,
  totalEstimatedCostSavedUsd: 0,
};

export class StatsTracker {
  private stats: UsageStats = { ...EMPTY_STATS };
  private readonly filePath: string | null;

  constructor(filePath: string | null = null) {
    this.filePath = filePath;
    this.load();
  }

  private load(): void {
    if (!this.filePath || !fs.existsSync(this.filePath)) return;
    try {
      const raw = fs.readFileSync(this.filePath, "utf-8");
      this.stats = { ...EMPTY_STATS, ...(JSON.parse(raw) as Partial<UsageStats>) };
    } catch {
      // Ignore corrupted stats file
    }
  }

  private save(): void {
    if (!this.filePath) return;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.stats, null, 2), "utf-8");
    } catch {
      // Non-fatal persistence error
    }
  }

  record(
    originalTokens: number,
    optimizedTokens: number,
    costSavedUsd: number,
    cacheHit = false
  ): void {
    this.stats.totalRequests += 1;
    if (cacheHit) {
      this.stats.cacheHits += 1;
    }
    this.stats.totalOriginalTokens += originalTokens;
    this.stats.totalOptimizedTokens += optimizedTokens;
    this.stats.totalTokensSaved += Math.max(0, originalTokens - optimizedTokens);
    this.stats.totalEstimatedCostSavedUsd = Number(
      (this.stats.totalEstimatedCostSavedUsd + costSavedUsd).toFixed(6)
    );
    this.save();
  }

  getStats(): UsageStats {
    return { ...this.stats };
  }

  reset(): void {
    this.stats = { ...EMPTY_STATS };
    this.save();
  }
}

export const statsTracker = new StatsTracker(
  process.env.NODE_ENV === "test"
    ? null
    : path.resolve(process.cwd(), "data", "stats.json")
);

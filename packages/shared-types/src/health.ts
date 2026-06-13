export interface ScrapeHealth {
  status: "ok" | "stale" | "error";
  lastScrape: string | null;
  categoryCounts: Record<string, number>;
  nextScheduled: string;
}

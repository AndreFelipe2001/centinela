import "server-only"
import { startInlineScrapingWorker } from "@/lib/scraping-worker"

export function ensureBackgroundRuntimeStarted() {
  void startInlineScrapingWorker()
}

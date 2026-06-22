import { startInlineScrapingWorker } from "@/lib/scraping-worker"

void startInlineScrapingWorker(process.env.WORKER_ID ?? "centinela-worker")

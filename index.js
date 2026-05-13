#!/usr/bin/env node
/**
 * Amazon Competitor Scraper
 *
 * Usage:
 *   node index.js --run-now     # Run once immediately
 *   node index.js --schedule    # Start daily scheduler (stays alive)
 *   node index.js               # Same as --schedule
 */

const args = process.argv.slice(2);
const logger = require("./src/logger");

process.on("unhandledRejection", (reason) => {
  logger.error(`Unhandled rejection: ${reason}`);
});

if (args.includes("--run-now")) {
  const { runScrapeJob } = require("./src/scheduler");
  runScrapeJob().then(() => process.exit(0)).catch(() => process.exit(1));
} else {
  const { startScheduler } = require("./src/scheduler");
  startScheduler();
}

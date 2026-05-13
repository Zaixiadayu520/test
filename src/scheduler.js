const cron = require("node-cron");
const config = require("../config");
const logger = require("./logger");
const { scrapeAll } = require("./scraper");
const { exportToCsv, exportDailySummary } = require("./csvExporter");

async function runScrapeJob() {
  const startTime = Date.now();
  logger.info("=== Scrape job started ===");

  try {
    const { results, errors } = await scrapeAll();

    if (results.length > 0) {
      const csvPath     = await exportToCsv(results);
      const summaryPath = await exportDailySummary(results);

      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      logger.info(`=== Job complete in ${elapsed}s | ${results.length} products | CSV: ${csvPath} ===`);
      if (summaryPath) logger.info(`Summary: ${summaryPath}`);
    } else {
      logger.warn("=== Job finished with no results ===");
    }
  } catch (err) {
    logger.error(`=== Job failed: ${err.message} ===`);
    logger.error(err.stack);
  }
}

function startScheduler() {
  const { schedule } = config;

  if (!cron.validate(schedule)) {
    logger.error(`Invalid cron expression: "${schedule}"`);
    process.exit(1);
  }

  logger.info(`Scheduler started. Cron: "${schedule}"`);
  logger.info("Next runs will be logged when triggered.");

  cron.schedule(schedule, () => {
    logger.info("Cron triggered — starting scrape job");
    runScrapeJob();
  });
}

module.exports = { startScheduler, runScrapeJob };

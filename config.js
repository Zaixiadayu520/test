/**
 * Amazon Competitor Scraper Configuration
 *
 * Edit this file to configure target competitors and scraper behavior.
 */

module.exports = {
  // ============================================================
  // Target Competitors
  // Add ASINs of competitor products you want to track daily.
  // ============================================================
  competitors: [
    {
      name: "竞品A",
      asin: "B08N5WRWNW",   // <-- 替换为实际 ASIN
      marketplace: "amazon.com",
    },
    {
      name: "竞品B",
      asin: "B09G9FPHY6",   // <-- 替换为实际 ASIN
      marketplace: "amazon.com",
    },
    // 继续添加更多竞品...
    // {
    //   name: "竞品C",
    //   asin: "XXXXXXXXXX",
    //   marketplace: "amazon.co.jp",  // 日本站
    // },
  ],

  // ============================================================
  // Marketplace URL templates
  // ============================================================
  marketplaces: {
    "amazon.com":    "https://www.amazon.com/dp/{asin}",
    "amazon.co.jp":  "https://www.amazon.co.jp/dp/{asin}",
    "amazon.co.uk":  "https://www.amazon.co.uk/dp/{asin}",
    "amazon.de":     "https://www.amazon.de/dp/{asin}",
    "amazon.fr":     "https://www.amazon.fr/dp/{asin}",
    "amazon.es":     "https://www.amazon.es/dp/{asin}",
    "amazon.it":     "https://www.amazon.it/dp/{asin}",
    "amazon.ca":     "https://www.amazon.ca/dp/{asin}",
  },

  // ============================================================
  // Schedule (cron syntax)
  // Default: every day at 08:00 AM server time
  // ============================================================
  schedule: "0 8 * * *",

  // ============================================================
  // Output directory for CSV files
  // ============================================================
  outputDir: "./data",

  // ============================================================
  // Proxy configuration (optional)
  // Leave proxyList empty to disable proxy rotation.
  // Format: "http://user:pass@host:port" or "http://host:port"
  // ============================================================
  proxyList: [
    // "http://proxy1.example.com:8080",
    // "http://user:pass@proxy2.example.com:3128",
  ],

  // ============================================================
  // Scraper behavior
  // ============================================================
  scraper: {
    // Delay range between requests (ms) to reduce detection risk
    minDelay: 3000,
    maxDelay: 7000,

    // Page load timeout (ms)
    timeout: 30000,

    // Retries on failure
    maxRetries: 3,

    // Run browser in headless mode (true = no visible window)
    headless: true,

    // Viewport size
    viewport: { width: 1366, height: 768 },

    // User-agent rotation pool
    userAgents: [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
    ],
  },
};

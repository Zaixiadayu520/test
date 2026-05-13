const puppeteer = require("puppeteer-extra");
const StealthPlugin = require("puppeteer-extra-plugin-stealth");
const config = require("../config");
const logger = require("./logger");

puppeteer.use(StealthPlugin());

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomDelay() {
  const { minDelay, maxDelay } = config.scraper;
  return sleep(Math.floor(Math.random() * (maxDelay - minDelay + 1)) + minDelay);
}

function randomUserAgent() {
  const agents = config.scraper.userAgents;
  return agents[Math.floor(Math.random() * agents.length)];
}

function randomProxy() {
  const list = config.proxyList;
  if (!list || list.length === 0) return null;
  return list[Math.floor(Math.random() * list.length)];
}

function buildUrl(asin, marketplace) {
  const template = config.marketplaces[marketplace] || config.marketplaces["amazon.com"];
  return template.replace("{asin}", asin);
}

// ----------------------------------------------------------------
// Browser management
// ----------------------------------------------------------------

async function launchBrowser(proxy) {
  const args = [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-accelerated-2d-canvas",
    "--disable-gpu",
    "--window-size=1366,768",
  ];

  if (proxy) {
    args.push(`--proxy-server=${proxy}`);
    logger.info(`Using proxy: ${proxy}`);
  }

  return puppeteer.launch({
    headless: config.scraper.headless ? "new" : false,
    args,
    defaultViewport: config.scraper.viewport,
  });
}

// ----------------------------------------------------------------
// Page extraction helpers
// ----------------------------------------------------------------

function safeText(el) {
  return el ? el.innerText.trim() : "";
}

async function extractProductData(page, asin, marketplace) {
  return page.evaluate((asin, marketplace) => {
    function q(selector) {
      const el = document.querySelector(selector);
      return el ? el.innerText.trim() : "";
    }
    function qAttr(selector, attr) {
      const el = document.querySelector(selector);
      return el ? (el.getAttribute(attr) || "").trim() : "";
    }
    function qAll(selector) {
      return Array.from(document.querySelectorAll(selector)).map((el) =>
        el.innerText.trim()
      );
    }

    // Title
    const title =
      q("#productTitle") ||
      q("h1.a-size-large") ||
      q("span#title");

    // Price — try several selectors Amazon uses
    const priceSelectors = [
      ".a-price .a-offscreen",
      "#priceblock_ourprice",
      "#priceblock_dealprice",
      "#corePrice_feature_div .a-price .a-offscreen",
      "#corePriceDisplay_desktop_feature_div .a-price .a-offscreen",
      ".apexPriceToPay .a-offscreen",
    ];
    let price = "";
    for (const sel of priceSelectors) {
      price = q(sel);
      if (price) break;
    }

    // Original / list price
    const originalPrice =
      q(".basisPrice .a-offscreen") ||
      q(".a-text-strike") ||
      q("#listPrice");

    // Rating
    const ratingText =
      qAttr("span.a-icon-alt", "innerText") ||
      q("span.a-icon-alt") ||
      q("#acrPopover .a-size-base.a-color-base");
    const rating = ratingText.match(/[\d.]+/)?.[0] || "";

    // Review count
    const reviewCount =
      q("#acrCustomerReviewText") ||
      q("#acrCustomerReviewLink .a-size-base") ||
      q("span#acrCustomerReviewText");

    // BSR (Best Seller Rank)
    const bsrRows = Array.from(
      document.querySelectorAll(
        "#productDetails_db_sections tr, #productDetails_detailBullets_sections1 tr, .po-bestseller-rank td"
      )
    );
    let bsr = "";
    for (const row of bsrRows) {
      const text = row.innerText || "";
      if (text.toLowerCase().includes("best seller") || text.toLowerCase().includes("rank")) {
        bsr = text.replace(/\s+/g, " ").trim();
        break;
      }
    }
    // Also check the feature bullets area
    if (!bsr) {
      const detail = Array.from(document.querySelectorAll("#detailBulletsWrapper_feature_div li"))
        .map((li) => li.innerText)
        .find((t) => t.toLowerCase().includes("best seller") || t.toLowerCase().includes("rank"));
      if (detail) bsr = detail.replace(/\s+/g, " ").trim();
    }

    // Stock / availability
    const availability =
      q("#availability span") ||
      q("#outOfStock") ||
      q(".a-declarative[data-action='s-show-more-text']") ||
      "Unknown";

    // Main product image
    const mainImage =
      qAttr("#landingImage", "data-old-hires") ||
      qAttr("#landingImage", "src") ||
      qAttr("#imgBlkFront", "src") ||
      qAttr(".a-dynamic-image", "src");

    // All image thumbnails
    const imageUrls = Array.from(
      document.querySelectorAll("#altImages .a-button-thumbnail img, #imageBlock_feature_div .a-button-thumbnail img")
    ).map((img) => img.getAttribute("src") || "").filter(Boolean);

    // Bullet points (key features)
    const bulletPoints = qAll("#feature-bullets li span.a-list-item").filter(
      (t) => t && !t.includes("Make sure this fits")
    );

    // Product description
    const description =
      q("#productDescription p") ||
      q("#productDescription") ||
      q("#aplus_feature_div .aplus-module");

    // Brand
    const brand =
      q("#bylineInfo") ||
      q("a#bylineInfo") ||
      q(".po-brand td.a-span9 span");

    // Category breadcrumb
    const categories = qAll("#wayfinding-breadcrumbs_feature_div li a").filter(Boolean);

    // Number of answered questions
    const questionsAnswered = q("#askATFLink span") || "";

    return {
      asin,
      marketplace,
      title,
      brand,
      price,
      originalPrice,
      rating,
      reviewCount,
      bsr,
      availability,
      mainImage,
      additionalImages: imageUrls.slice(0, 5).join(" | "),
      bulletPoints: bulletPoints.join(" | "),
      description: description.substring(0, 1000),
      categories: categories.join(" > "),
      questionsAnswered,
      scrapedAt: new Date().toISOString(),
      url: window.location.href,
    };
  }, asin, marketplace);
}

// ----------------------------------------------------------------
// Single product scraper
// ----------------------------------------------------------------

async function scrapeProduct(browser, competitor) {
  const { asin, marketplace = "amazon.com", name } = competitor;
  const url = buildUrl(asin, marketplace);
  const page = await browser.newPage();

  try {
    await page.setUserAgent(randomUserAgent());
    await page.setExtraHTTPHeaders({
      "Accept-Language": "en-US,en;q=0.9",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    });

    logger.info(`Scraping [${name}] ${url}`);
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: config.scraper.timeout,
    });

    // Wait for critical element
    await page
      .waitForSelector("#productTitle, #title, h1", { timeout: 15000 })
      .catch(() => {});

    // Check for CAPTCHA / robot check
    const pageContent = await page.content();
    if (
      pageContent.includes("Type the characters you see in this image") ||
      pageContent.includes("Enter the characters you see below") ||
      pageContent.includes("robot check")
    ) {
      throw new Error("CAPTCHA detected — consider using a proxy");
    }

    const data = await extractProductData(page, asin, marketplace);
    data.competitorName = name;
    logger.info(`Done [${name}]: title="${data.title.substring(0, 50)}..." price=${data.price}`);
    return data;
  } finally {
    await page.close();
  }
}

// ----------------------------------------------------------------
// Main scrape-all function
// ----------------------------------------------------------------

async function scrapeAll() {
  const proxy = randomProxy();
  const browser = await launchBrowser(proxy);
  const results = [];
  const errors = [];

  try {
    for (const competitor of config.competitors) {
      let attempt = 0;
      let success = false;

      while (attempt < config.scraper.maxRetries && !success) {
        attempt++;
        try {
          const data = await scrapeProduct(browser, competitor);
          results.push(data);
          success = true;
        } catch (err) {
          logger.warn(`Attempt ${attempt}/${config.scraper.maxRetries} failed for [${competitor.name}]: ${err.message}`);
          if (attempt < config.scraper.maxRetries) {
            await sleep(attempt * 5000);
          } else {
            errors.push({ competitor: competitor.name, asin: competitor.asin, error: err.message });
          }
        }
      }

      // Polite delay between products
      if (config.competitors.indexOf(competitor) < config.competitors.length - 1) {
        await randomDelay();
      }
    }
  } finally {
    await browser.close();
  }

  if (errors.length > 0) {
    logger.warn(`Completed with ${errors.length} error(s):`);
    errors.forEach((e) => logger.warn(`  [${e.competitor}] ${e.asin}: ${e.error}`));
  }

  logger.info(`Scraping complete. Success: ${results.length}, Errors: ${errors.length}`);
  return { results, errors };
}

module.exports = { scrapeAll };

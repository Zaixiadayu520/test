const { createObjectCsvWriter } = require("csv-writer");
const path = require("path");
const fs = require("fs");
const config = require("../config");
const logger = require("./logger");

// CSV column definitions
const CSV_HEADERS = [
  { id: "scrapedAt",          title: "采集时间" },
  { id: "competitorName",     title: "竞品名称" },
  { id: "asin",               title: "ASIN" },
  { id: "marketplace",        title: "站点" },
  { id: "title",              title: "产品标题" },
  { id: "brand",              title: "品牌" },
  { id: "price",              title: "当前价格" },
  { id: "originalPrice",      title: "原价/划线价" },
  { id: "rating",             title: "评分" },
  { id: "reviewCount",        title: "评论数" },
  { id: "bsr",                title: "BSR排名" },
  { id: "availability",       title: "库存状态" },
  { id: "categories",         title: "类目路径" },
  { id: "bulletPoints",       title: "卖点 (Bullet Points)" },
  { id: "description",        title: "产品描述" },
  { id: "mainImage",          title: "主图URL" },
  { id: "additionalImages",   title: "副图URL" },
  { id: "questionsAnswered",  title: "问答数量" },
  { id: "url",                title: "产品链接" },
];

function getOutputDir() {
  const dir = path.resolve(config.outputDir);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function buildFilename(prefix = "competitors") {
  const date = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  return path.join(getOutputDir(), `${prefix}_${date}.csv`);
}

/**
 * Export an array of product records to a dated CSV file.
 * If a file for today already exists, it appends (no duplicate headers).
 */
async function exportToCsv(records, filenamePrefix = "competitors") {
  if (!records || records.length === 0) {
    logger.warn("No records to export.");
    return null;
  }

  const filePath = buildFilename(filenamePrefix);
  const fileExists = fs.existsSync(filePath);

  const writer = createObjectCsvWriter({
    path: filePath,
    header: CSV_HEADERS,
    append: fileExists,
    encoding: "utf8",
    // BOM for Excel compatibility
    ...(fileExists ? {} : { alwaysQuote: true }),
  });

  // Prepend BOM on first write so Excel opens Chinese text correctly
  if (!fileExists) {
    fs.writeFileSync(filePath, "﻿", { encoding: "utf8" });
  }

  await writer.writeRecords(records);
  logger.info(`Exported ${records.length} record(s) → ${filePath}`);
  return filePath;
}

/**
 * Export a daily summary comparing price/rating changes vs. previous day.
 */
async function exportDailySummary(todayRecords) {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const yesterdayFile = path.join(getOutputDir(), `competitors_${yesterday}.csv`);

  if (!fs.existsSync(yesterdayFile)) {
    logger.info("No yesterday data found — skipping summary.");
    return;
  }

  // Parse yesterday CSV
  const lines = fs.readFileSync(yesterdayFile, "utf8").replace(/^﻿/, "").split("\n");
  const headers = lines[0].split(",").map((h) => h.replace(/"/g, "").trim());
  const asinIdx   = headers.indexOf("ASIN");
  const priceIdx  = headers.indexOf("当前价格");
  const ratingIdx = headers.indexOf("评分");

  const yesterdayMap = {};
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    if (cols.length < headers.length) continue;
    const asin  = (cols[asinIdx]  || "").replace(/"/g, "").trim();
    const price = (cols[priceIdx] || "").replace(/"/g, "").trim();
    const rating = (cols[ratingIdx] || "").replace(/"/g, "").trim();
    if (asin) yesterdayMap[asin] = { price, rating };
  }

  const summaryHeaders = [
    { id: "asin",            title: "ASIN" },
    { id: "competitorName",  title: "竞品名称" },
    { id: "title",           title: "产品标题" },
    { id: "priceToday",      title: "今日价格" },
    { id: "priceYesterday",  title: "昨日价格" },
    { id: "priceChange",     title: "价格变化" },
    { id: "ratingToday",     title: "今日评分" },
    { id: "ratingYesterday", title: "昨日评分" },
    { id: "reviewCount",     title: "评论数" },
    { id: "availability",    title: "库存状态" },
    { id: "bsr",             title: "BSR排名" },
  ];

  const summaryRecords = todayRecords.map((r) => {
    const prev = yesterdayMap[r.asin] || {};
    const prevPrice = parseFloat((prev.price || "").replace(/[^0-9.]/g, "")) || null;
    const curPrice  = parseFloat((r.price || "").replace(/[^0-9.]/g, ""))  || null;
    let priceChange = "";
    if (prevPrice && curPrice) {
      const diff = curPrice - prevPrice;
      priceChange = diff === 0 ? "持平" : diff > 0 ? `↑ +${diff.toFixed(2)}` : `↓ ${diff.toFixed(2)}`;
    }
    return {
      asin:            r.asin,
      competitorName:  r.competitorName,
      title:           r.title,
      priceToday:      r.price,
      priceYesterday:  prev.price || "N/A",
      priceChange:     priceChange || "N/A",
      ratingToday:     r.rating,
      ratingYesterday: prev.rating || "N/A",
      reviewCount:     r.reviewCount,
      availability:    r.availability,
      bsr:             r.bsr,
    };
  });

  const summaryPath = path.join(getOutputDir(), `summary_${today}.csv`);
  fs.writeFileSync(summaryPath, "﻿", { encoding: "utf8" });

  const writer = createObjectCsvWriter({
    path: summaryPath,
    header: summaryHeaders,
    append: true,
    alwaysQuote: true,
  });
  await writer.writeRecords(summaryRecords);
  logger.info(`Daily summary → ${summaryPath}`);
  return summaryPath;
}

module.exports = { exportToCsv, exportDailySummary };

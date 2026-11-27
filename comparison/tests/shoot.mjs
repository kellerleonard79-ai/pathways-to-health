// Full-page screenshots of every page at three widths.
// usage: node shoot.mjs <baseUrl> <outDir> [page ...]
import { chromium } from "playwright-core";
import fs from "node:fs";

const [base, out, ...only] = process.argv.slice(2);
const pages = only.length
  ? only
  : ["index", "about", "speakers", "schedule", "register", "ask", "feedback"];
const widths = { desktop: [1440, 900], tablet: [768, 1024], mobile: [375, 812] };

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });

for (const [label, [width, height]] of Object.entries(widths)) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  // Never let a screenshot run reach the form backend
  await ctx.route(/supabase\.co/, (route) => route.abort());
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`[${label}] pageerror:`, e.message));
  for (const name of pages) {
    await page.goto(`${base}/${name}.html`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${name}-${label}.png`, fullPage: true });
  }
  await ctx.close();
}
await browser.close();
console.log("done");

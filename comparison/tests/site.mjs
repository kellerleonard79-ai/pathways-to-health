// Links, keyboard, countdown, speaker rendering, contrast. Backend is blocked.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";

const NEW = "http://127.0.0.1:4001";
const ROOT = decodeURIComponent(new URL("../..", import.meta.url).pathname).replace(/\/$/, "");
const OUT = process.argv[2];
const pages = ["index", "about", "speakers", "schedule", "register", "ask", "feedback"];
const b = await chromium.launch({ channel: "chrome" });
let passed = 0;
const ok = (m) => { passed++; console.log("  ✓", m); };

const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.route(/supabase\.co/, (r) => r.abort());
const page = await ctx.newPage();

// ---- Links and anchors ----
console.log("Links");
const broken = [];
for (const n of pages) {
  await page.goto(`${NEW}/${n}.html`);
  const links = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
  for (const href of links) {
    if (/^(https?:|mailto:)/.test(href)) continue;
    const [file, hash] = href.split("#");
    const target = file || `${n}.html`;
    if (!fs.existsSync(`${ROOT}/${target}`)) { broken.push(`${n}: ${href}`); continue; }
    if (hash) {
      const html = fs.readFileSync(`${ROOT}/${target}`, "utf8");
      if (!html.includes(`id="${hash}"`)) broken.push(`${n}: ${href} (no #${hash})`);
    }
  }
  // headings: exactly one h1, no skipped levels
  const hs = await page.$$eval("h1,h2,h3,h4", (h) => h.map((e) => Number(e.tagName[1])));
  assert.equal(hs.filter((l) => l === 1).length, 1, `${n}: one h1`);
  for (let i = 1; i < hs.length; i++) assert.ok(hs[i] - hs[i - 1] <= 1, `${n}: heading jump ${hs[i - 1]}→${hs[i]}`);
  assert.ok(await page.$("a.skip-link[href='#main']") && await page.$("main#main"), `${n}: skip link`);
  assert.equal(await page.$$eval("[id]", (e) => { const ids = e.map((x) => x.id); return ids.length - new Set(ids).size; }), 0, `${n}: duplicate ids`);
}
assert.deepEqual(broken, []);
ok("every internal link and #anchor resolves on all 7 pages");
ok("one h1 per page, no skipped heading levels, skip link, no duplicate ids");
assert.equal(fs.readFileSync(`${ROOT}/index.html`, "utf8").includes("contact@example.com"), false);
for (const n of pages) assert.equal(fs.readFileSync(`${ROOT}/${n}.html`, "utf8").includes("example.com\">"), false);
ok("no placeholder contact address in any page");

// ---- Countdown ----
console.log("Countdown");
for (const [now, want] of [
  [[2026, 10, 26, 9], ["72", "days to go"]],
  [[2026, 10, 26, 23, 59], ["72", "days to go"]],
  [[2027, 1, 5, 0, 1], ["1", "day to go"]],
  [[2027, 1, 6, 12], ["Today", "See you there"]],
  [[2027, 2, 14, 2, 30], ["hidden"]], // after the date
  [[2027, 2, 13, 12], ["hidden"]],
]) {
  const c = await b.newContext({ timezoneId: "America/Chicago" });
  await c.addInitScript((n) => {
    const D = Date; const fixed = new D(...n).getTime();
    globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } };
  }, now);
  const p = await c.newPage();
  await p.goto(`${NEW}/index.html`);
  const got = await p.evaluate(() => {
    const el = document.querySelector("[data-countdown]");
    return el.hidden ? ["hidden"] : [el.querySelector("[data-countdown-days]").textContent, el.querySelector("[data-countdown-label]").textContent];
  });
  assert.deepEqual(got, want, JSON.stringify(now));
  await c.close();
}
// Real "today" against an independent calculation
{
  const t = new Date();
  const expect = Math.round((Date.UTC(2027, 1, 6) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
  await page.goto(`${NEW}/index.html`);
  assert.equal(await page.textContent("[data-countdown-days]"), String(expect));
  ok(`today it shows ${expect} days (Feb 6, 2027, local time); 1-day, day-of, after-the-date and late-night cases correct`);
}

// ---- Mobile menu by keyboard ----
console.log("Keyboard");
{
  const c = await b.newContext({ viewport: { width: 375, height: 800 } });
  await c.route(/supabase\.co/, (r) => r.abort());
  const p = await c.newPage();
  await p.goto(`${NEW}/schedule.html`);
  assert.equal(await p.isVisible("#site-nav .nav__link"), false);
  await p.focus(".nav__toggle");
  await p.keyboard.press("Enter");
  assert.equal(await p.getAttribute(".nav__toggle", "aria-expanded"), "true");
  await p.waitForTimeout(100);
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute("href")), "about.html");
  const box = await p.$eval(".nav__link", (e) => e.getBoundingClientRect().height);
  assert.ok(box >= 44, "touch target");
  await p.keyboard.press("Escape");
  assert.equal(await p.getAttribute(".nav__toggle", "aria-expanded"), "false");
  assert.equal(await p.evaluate(() => document.activeElement.className), "nav__toggle");
  await p.waitForTimeout(300);
  assert.equal(await p.isVisible("#site-nav .nav__link"), false);
  ok("toggle opens with Enter, focus moves to first link, links ≥44px, Escape closes and returns focus");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(100);
  for (let i = 0; i < 5; i++) await p.keyboard.press("Tab");
  assert.equal(await p.evaluate(() => document.activeElement.className), "nav__toggle");
  ok("Tab past the last item wraps to the toggle while the menu is open");
  await c.close();
}
{
  await page.goto(`${NEW}/about.html`);
  await page.focus(".faq summary");
  await page.keyboard.press("Enter");
  assert.equal(await page.$eval(".faq details", (d) => d.open), true);
  await page.keyboard.press("Space");
  assert.equal(await page.$eval(".faq details", (d) => d.open), false);
  ok("FAQ opens and closes from the keyboard (native <details>)");
  // Focus is visible
  await page.goto(`${NEW}/index.html`);
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.className), "skip-link");
  await page.keyboard.press("Tab");
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  assert.equal(outline, "solid");
  ok("first Tab reaches the skip link; focused links get a visible outline");
}

// ---- Speakers with sample data (test only; js/speakers.js stays empty) ----
console.log("Speaker cards");
for (const count of [1, 3, 8]) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await c.route(/supabase\.co/, (r) => r.abort());
  await c.route(/speakers\.js$/, (r) => r.fulfill({
    contentType: "text/javascript",
    body: `window.PTH_SPEAKERS = Array.from({length: ${count}}, (_, i) => ({
      name: "Sample Speaker " + (i + 1), title: "Title placeholder", organization: "Organization placeholder",
      session: ["Keynote", "Panel", "Breakout"][i % 3], field: ["Medicine", "Nursing", "Research"][i % 3],
      expertise: ["Topic A", "Topic B"], bio: "Test bio used only to check the card layout. It is never published."
    }));`,
  }));
  const p = await c.newPage();
  await p.goto(`${NEW}/speakers.html`, { waitUntil: "networkidle" });
  assert.equal(await p.$$eval(".speakers > li", (l) => l.length), count);
  assert.equal(await p.isHidden("[data-speakers-empty]"), true);
  if (count === 3 && OUT) await p.screenshot({ path: `${OUT}/test-speakers-3.png`, fullPage: true });
  await p.goto(`${NEW}/index.html`, { waitUntil: "networkidle" });
  assert.equal(await p.$$eval("#speakers .speakers > li", (l) => l.length), Math.min(count, 3));
  await c.close();
}
await page.goto(`${NEW}/speakers.html`);
assert.equal(await page.isVisible("[data-speakers-empty]"), true);
assert.equal(await page.isHidden("[data-speakers-list]"), true);
ok("1, 3 and 8 speakers render (home shows the first 3); with the real, empty list the notice shows");

// ---- Contrast of every text node against its effective background ----
console.log("Contrast");
const fails = [];
for (const n of pages) {
  for (const w of [1440, 375]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(`${NEW}/${n}.html`, { waitUntil: "networkidle" });
    const f = await page.evaluate(() => {
      const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
      const canvas = document.createElement("canvas").getContext("2d");
      const toRgb = (c) => { canvas.fillStyle = "#000"; canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); const d = canvas.getImageData(0, 0, 1, 1).data; canvas.clearRect(0,0,1,1); return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 }; };
      const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const mix = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
      const bgOf = (el) => {
        const stack = [];
        for (let e = el; e; e = e.parentElement) { const c = toRgb(getComputedStyle(e).backgroundColor); if (c.a > 0) stack.push(c); if (c.a === 1) break; }
        let bg = { r: 255, g: 255, b: 255, a: 1 };
        for (const c of stack.reverse()) bg = mix(c, bg);
        return bg;
      };
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const seen = new Set();
      while (walker.nextNode()) {
        const el = walker.currentNode.parentElement;
        if (!walker.currentNode.textContent.trim() || seen.has(el)) continue;
        seen.add(el);
        const cs = getComputedStyle(el);
        if (el.closest("[hidden], .register__trap, .visually-hidden, .skip-link") || cs.visibility === "hidden" || el.offsetParent === null && cs.position !== "fixed") continue;
        let op = 1; for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
        const bg = bgOf(el);
        const fgc = toRgb(cs.color); fgc.a *= op;
        const fg = mix(fgc, bg);
        const L1 = lum(fg), L2 = lum(bg);
        const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
        const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
        const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
        if (ratio < need) out.push(`${el.tagName}.${el.className} "${walker.currentNode.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)} < ${need}`);
      }
      return out;
    });
    f.forEach((x) => fails.push(`${n}@${w}: ${x}`));
  }
}
if (fails.length) console.log(fails.join("\n"));
assert.equal(fails.length, 0);
ok("every visible text element meets WCAG AA contrast against its background (7 pages × 2 widths)");

await b.close();
console.log(`\n${passed} checks passed`);

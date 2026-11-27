// Report pages wider than the viewport, and elements sticking out past it
import { chromium } from "playwright-core";
const base = process.argv[2];
const pages = ["index","about","speakers","schedule","register","ask","feedback"];
const b = await chromium.launch({ channel: "chrome" });
for (const w of [320, 375, 768, 1024, 1440]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 } });
  await ctx.route(/supabase\.co/, (r) => r.abort());
  const p = await ctx.newPage();
  for (const n of pages) {
    await p.goto(`${base}/${n}.html`, { waitUntil: "networkidle" });
    const r = await p.evaluate(() => {
      const W = document.documentElement.clientWidth;
      const bad = [...document.querySelectorAll("body *")].filter((e) => {
        const rc = e.getBoundingClientRect();
        return rc.width && rc.right > W + 1 && getComputedStyle(e).visibility !== "hidden" && !e.closest(".register__trap");
      }).slice(0, 4).map((e) => e.tagName + "." + [...e.classList].join("."));
      return { sw: document.documentElement.scrollWidth, W, bad };
    });
    if (r.sw > r.W || r.bad.length) console.log(w, n, JSON.stringify(r));
  }
  await ctx.close();
}
await b.close();
console.log("overflow check done");

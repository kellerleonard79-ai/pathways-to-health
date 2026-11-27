// Functional tests for the forms against a MOCKED backend.
// Every request to *.supabase.co is answered here; nothing reaches production.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const ORIG = "http://127.0.0.1:4000";
const NEW = "http://127.0.0.1:4001";
const b = await chromium.launch({ channel: "chrome" });
let passed = 0;
const ok = (msg) => { passed++; console.log("  ✓", msg); };

async function open(base, path, mock = { status: 200, body: { ok: true, emailed: true } }) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const sent = [];
  const outside = [];
  ctx.on("request", (r) => {
    const u = new URL(r.url());
    if (!["127.0.0.1", "fonts.googleapis.com", "fonts.gstatic.com"].includes(u.hostname) && !u.hostname.endsWith("supabase.co")) outside.push(r.url());
  });
  await ctx.route(/supabase\.co/, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "apikey, content-type" } });
    sent.push({ url: req.url(), headers: req.headers(), body: JSON.parse(req.postData() || "null") });
    if (mock.abort) return route.abort("failed");
    return route.fulfill({ status: mock.status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(mock.body) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + path, { waitUntil: "networkidle" });
  return { ctx, page, sent, errors, outside };
}

async function fillRegistration(page, { minor = true } = {}) {
  await page.fill("#reg-name", "TEST Student");
  await page.fill("#reg-email", "test-student@example.com");
  await page.fill("#reg-phone", "850-555-0100");
  await page.fill("#reg-school", "TEST High School");
  await page.selectOption("#reg-grade", "11");
  await page.check('input[name=interests][value="Nursing"]');
  await page.check('input[name=interests][value="Research"]');
  if (minor) {
    await page.check("[data-minor-toggle]");
    await page.fill("#reg-parent-name", "TEST Parent");
    await page.fill("#reg-parent-email", "test-parent@example.com");
    await page.fill("#reg-parent-phone", "850-555-0101");
  }
  await page.fill("#reg-dietary", "TEST vegetarian");
}

// ---- 1. Registration payload is identical to the original ----
console.log("Registration: payload matches the original");
for (const minor of [true, false]) {
  const payloads = [];
  for (const base of [ORIG, NEW]) {
    const t = await open(base, "/register.html");
    await fillRegistration(t.page, { minor });
    await t.page.click(".register button[type=submit]");
    await t.page.waitForSelector(".register__done:not([hidden])");
    assert.equal(t.sent.length, 1);
    assert.equal(t.outside.length, 0, "no requests outside localhost/fonts/mock");
    assert.deepEqual(t.errors, []);
    payloads.push(t.sent[0]);
    if (base === NEW) {
      assert.equal(await t.page.isVisible("[data-done-emailed]"), true);
      assert.equal(await t.page.textContent("[data-done-email]"), "test-student@example.com");
      assert.equal(await t.page.isHidden("form.register"), true);
    }
    await t.ctx.close();
  }
  assert.equal(payloads[0].url, payloads[1].url);
  assert.equal(payloads[0].headers.apikey, payloads[1].headers.apikey);
  assert.deepEqual(payloads[1].body, payloads[0].body);
  ok(`minor=${minor}: same endpoint, apikey and body ${JSON.stringify(payloads[1].body)}`);
}

// ---- 2. Empty submit: inline errors, focus, nothing sent ----
console.log("Registration: validation");
{
  const t = await open(NEW, "/register.html");
  await t.page.click(".register button[type=submit]");
  assert.equal(t.sent.length, 0);
  const errs = await t.page.$$eval(".field__error", (n) => n.map((e) => e.id));
  assert.deepEqual(errs.sort(), ["reg-email-error", "reg-grade-error", "reg-name-error", "reg-phone-error", "reg-school-error"].sort());
  assert.equal(await t.page.evaluate(() => document.activeElement.id), "reg-name");
  assert.match(await t.page.getAttribute("#reg-phone", "aria-describedby"), /reg-phone-hint reg-phone-error/);
  assert.equal(await t.page.getAttribute("#reg-name", "aria-invalid"), "true");
  assert.match(await t.page.textContent(".register__status"), /5 fields need attention/);
  ok("5 required fields flagged, focus on first, errors linked by aria-describedby, nothing sent");

  await t.page.fill("#reg-email", "not-an-email");
  await t.page.press("#reg-email", "Tab");
  assert.equal(await t.page.textContent("#reg-email-error"), "Enter an email address like name@example.com.");
  await t.page.fill("#reg-email", "fixed@example.com");
  assert.equal(await t.page.$("#reg-email-error"), null);
  assert.equal(await t.page.getAttribute("#reg-email", "aria-invalid"), "false");
  ok("type error message, cleared as soon as it's fixed");

  await t.page.fill("#reg-phone", "123");
  await t.page.press("#reg-phone", "Tab");
  assert.match(await t.page.textContent("#reg-phone-error"), /full phone number/);
  ok("too-short phone flagged (matches server's 7-character minimum)");

  // Parent fields: required only while shown
  await t.page.check("[data-minor-toggle]");
  assert.equal(await t.page.isVisible("#reg-parent"), true);
  assert.equal(await t.page.evaluate(() => document.activeElement.id), "reg-parent-name");
  await t.page.click(".register button[type=submit]");
  assert.ok(await t.page.$("#reg-parent-name-error"));
  await t.page.uncheck("[data-minor-toggle]");
  assert.equal(await t.page.isHidden("#reg-parent"), true);
  assert.equal(await t.page.$("#reg-parent-name-error"), null);
  assert.equal(await t.page.$eval("#reg-parent-name", (e) => e.disabled), true);
  ok("parent fields: shown + required when under 18; hidden, disabled and errors cleared otherwise");
  await t.ctx.close();
}

// ---- 3. Server error and network failure keep the answers ----
console.log("Registration: failures");
for (const [label, mock, re] of [
  ["409 already registered", { status: 409, body: { error: "This email is already registered." } }, /already registered/],
  ["500 server error", { status: 500, body: {} }, /Something went wrong on our end/],
  ["network failure", { abort: true }, /couldn't reach the server/],
]) {
  const t = await open(NEW, "/register.html", mock);
  await fillRegistration(t.page);
  await t.page.click(".register button[type=submit]");
  await t.page.waitForFunction(() => document.querySelector(".register__status").classList.contains("is-error"));
  assert.match(await t.page.textContent(".register__status"), re);
  assert.equal(await t.page.isVisible("form.register"), true);
  assert.equal(await t.page.isHidden(".register__done"), true);
  assert.equal(await t.page.inputValue("#reg-name"), "TEST Student");
  assert.equal(await t.page.inputValue("#reg-parent-email"), "test-parent@example.com");
  assert.equal(await t.page.$eval(".register button[type=submit]", (e) => e.disabled), false);
  ok(`${label}: message shown, no success, answers kept, button re-enabled`);
  await t.ctx.close();
}

// ---- 4. Busy state while sending ----
{
  const t = await open(NEW, "/register.html");
  let release;
  await t.ctx.unroute(/supabase\.co/);
  await t.ctx.route(/supabase\.co/, async (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "apikey, content-type" } });
    await new Promise((r) => (release = r));
    route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"ok":true}' });
  });
  await fillRegistration(t.page);
  await t.page.click(".register button[type=submit]");
  await t.page.waitForSelector('.register button[aria-busy="true"]');
  assert.equal(await t.page.$eval(".register button[type=submit]", (e) => e.disabled), true);
  release();
  await t.page.waitForSelector(".register__done:not([hidden])");
  assert.equal(await t.page.isHidden("[data-done-emailed]"), true);
  ok("button disabled + busy while sending; 'emailed' line hidden when the server says no email went out");
  await t.ctx.close();
}

// ---- 5. Honeypot ----
{
  const t = await open(NEW, "/register.html");
  const hp = await t.page.evaluate(() => {
    const i = document.querySelector("#reg-company");
    const r = i.getBoundingClientRect();
    return { hidden: i.closest("[aria-hidden=true]") !== null, tab: i.tabIndex, ac: i.getAttribute("autocomplete"), right: r.right };
  });
  assert.deepEqual([hp.hidden, hp.tab, hp.ac, hp.right < 0], [true, -1, "off", true]);
  await fillRegistration(t.page);
  await t.page.evaluate(() => (document.querySelector("#reg-company").value = "bot"));
  await t.page.click(".register button[type=submit]");
  await t.page.waitForSelector(".register__done:not([hidden])");
  assert.equal(t.sent[0].body.company, "bot");
  ok("honeypot: off-screen, aria-hidden, tabindex -1, autocomplete off; still sent as `company` so the server check works");
  await t.ctx.close();
}

// ---- 6. Ask and Feedback payloads match the original ----
console.log("Ask and Feedback");
for (const [path, fill] of [
  ["/ask.html", async (p) => { await p.fill("#ask-name", "TEST Asker"); await p.fill("#ask-email", "test-ask@example.com"); await p.fill("#ask-speaker", "Nursing"); await p.fill("#ask-question", "TEST question?"); }],
  ["/feedback.html", async (p) => { await p.selectOption("#fb-rating", "5"); await p.selectOption("#fb-role", "student"); await p.fill("#fb-useful", "TEST"); }],
]) {
  const bodies = [];
  for (const base of [ORIG, NEW]) {
    const t = await open(base, path);
    await fill(t.page);
    await t.page.click(".register button[type=submit]");
    await t.page.waitForSelector(".register__done:not([hidden])");
    bodies.push(t.sent[0]);
    await t.ctx.close();
  }
  assert.equal(bodies[0].url, bodies[1].url);
  assert.deepEqual(bodies[1].body, bodies[0].body);
  ok(`${path}: same endpoint and body ${JSON.stringify(bodies[1].body)}`);
}
{
  const t = await open(NEW, "/ask.html");
  await t.page.click(".register button[type=submit]");
  assert.deepEqual((await t.page.$$eval(".field__error", (n) => n.map((e) => e.id))).sort(), ["ask-email-error", "ask-name-error", "ask-question-error"]);
  assert.equal(t.sent.length, 0);
  ok("ask: required fields flagged, nothing sent");
  await t.ctx.close();
}
{
  // Feedback email is optional, but a malformed one is flagged
  const t = await open(NEW, "/feedback.html");
  await t.page.selectOption("#fb-rating", "4");
  await t.page.fill("#fb-email", "nope");
  await t.page.click(".register button[type=submit]");
  assert.ok(await t.page.$("#fb-email-error"));
  assert.equal(t.sent.length, 0);
  ok("feedback: malformed optional email flagged");
  await t.ctx.close();
}
{
  // Ask form closes from data-closes on
  const ctx = await b.newContext();
  await ctx.addInitScript(() => {
    const D = Date;
    const fixed = new D(2027, 0, 19, 9).getTime();
    globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } };
  });
  await ctx.route(/supabase\.co/, (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(NEW + "/ask.html");
  assert.equal(await p.isHidden("form.register"), true);
  assert.equal(await p.isVisible(".register__closed"), true);
  ok("ask: on Jan 19, 2027 the form is replaced by the closed notice");
  await ctx.close();
}

await b.close();
console.log(`\n${passed} checks passed`);

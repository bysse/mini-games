// Browser smoke tests: every page loads cleanly, and a couple of Doll House
// trips to other games still work end to end.
//
// Starts its own Vite dev server (the games' test hooks, window.dollHouse and
// friends, only exist in dev) and drives the system Chrome with playwright-core.
// Chrome: $CHROME_PATH, else /usr/bin/google-chrome.
//
//   node tests/smoke.mjs            run everything
//   node tests/smoke.mjs doll       only tests whose name contains "doll"

import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const chromePath = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const filter = process.argv[2] ?? "";

// Two critters in the shared collection, so the Doll House has someone home.
const COLLECTION_KEY = "mini-games:collection";
const PIP = { id: "pip", name: "Pip", look: { species: "bunny", color: 0xffb3c8, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "bow", pattern: "none" }, source: "made", born: 1 };
const MOSS = { id: "moss", name: "Moss", look: { species: "frog", color: 0xb8e6c9, eyes: "dot", mouth: "open", cheeks: false, accessory: "none", pattern: "spots" }, source: "hatched", born: 2 };

// --- Tiny test harness

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

function assert(ok, message) {
  if (!ok) throw new Error(message);
}

/** A fresh browser context (own localStorage) with page and console errors collected. */
async function openPage(browser, { collection } = {}) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: false });
  if (collection) {
    // Only seed once per context, so what the games save survives page changes.
    await context.addInitScript(
      ([key, value]) => {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
      },
      [COLLECTION_KEY, JSON.stringify(collection)],
    );
  }
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`page error on ${page.url()}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console error on ${page.url()}: ${m.text()}`);
  });
  page.setDefaultTimeout(10_000);
  return { context, page, errors };
}

/** Wait a couple of animation frames so the first game ticks have run. */
const frames = (page, n = 10) =>
  page.evaluate(
    (n) =>
      new Promise((done) => {
        const step = (left) => (left ? requestAnimationFrame(() => step(left - 1)) : done());
        step(n);
      }),
    n,
  );

function assertNoErrors(errors) {
  assert(errors.length === 0, errors.join("\n"));
}

// --- Every page loads without errors

const gameIds = readdirSync(resolve(root, "games"), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(resolve(root, "games", d.name, "index.html")))
  .map((d) => d.name)
  .sort();

test("overview loads", async ({ browser, base }) => {
  const { context, page, errors } = await openPage(browser);
  try {
    await page.goto(`${base}/`);
    await page.waitForSelector("#games a.card");
    await frames(page);
    assertNoErrors(errors);
  } finally {
    await context.close();
  }
});

for (const id of gameIds) {
  test(`${id} loads`, async ({ browser, base }) => {
    const { context, page, errors } = await openPage(browser, { collection: [PIP, MOSS] });
    try {
      await page.goto(`${base}/games/${id}/`);
      await page.waitForSelector("canvas");
      await frames(page);
      assertNoErrors(errors);
    } finally {
      await context.close();
    }
  });
}

// --- Doll House flows

/** Doll House is up: its test hook is there and the seeded critters have moved in. */
async function waitForDollHouse(page) {
  await page.waitForFunction(() => {
    const d = window.dollHouse;
    if (!d) return false;
    try {
      d.critter("pip");
      return true;
    } catch {
      return false;
    }
  });
}

test("overview card opens the Doll House", async ({ browser, base }) => {
  const { context, page, errors } = await openPage(browser, { collection: [PIP, MOSS] });
  try {
    await page.goto(`${base}/`);
    await page.click('#games a.card[href="./games/doll-house/"]');
    await page.waitForURL(/\/games\/doll-house\/$/);
    await waitForDollHouse(page);
    await frames(page);
    assertNoErrors(errors);
  } finally {
    await context.close();
  }
});

test("doll house: a poorly critter visits Critter Clinic and comes home", async ({ browser, base }) => {
  const { context, page, errors } = await openPage(browser, { collection: [PIP, MOSS] });
  try {
    await page.goto(`${base}/games/doll-house/`);
    await waitForDollHouse(page);

    // Pip feels poorly: a thought bubble pops up over her.
    const made = await page.evaluate(() => window.dollHouse.wish("pip", "sick"));
    assert(made, "dollHouse.wish refused to make a wish");
    await page.waitForFunction(() => window.dollHouse.wishing?.kind === "sick" && window.dollHouse.wishing.id === "pip");

    // Tap the bubble: a doctor's bag appears over Pip. The Doll House has no hook
    // for the bag, so read it from the portals module (Vite serves the same instance).
    const portalAt = () =>
      page.evaluate(async () => {
        const m = await import("/games/doll-house/portals.ts");
        if (!m.portal || m.portalTime < 0.4) return null;
        const p = m.portal.getGlobalPosition();
        return { x: Math.round(p.x), y: Math.round(p.y) };
      });
    let bag = null;
    for (let tries = 0; tries < 5 && !bag; tries++) {
      // The bubble grows in and follows Pip around, so tap where it is now.
      await frames(page, 30);
      const bubble = await page.evaluate(() => window.dollHouse.wishing);
      assert(bubble, "the wish ended before it could be tapped");
      await page.mouse.click(bubble.x, bubble.y);
      const until = Date.now() + 1500;
      while (!bag && Date.now() < until) {
        bag = await portalAt();
        if (!bag) await frames(page, 2);
      }
    }
    assert(bag, "tapping the sick wish showed no doctor's bag");

    // The bag opens the clinic with Pip as the patient.
    await page.mouse.click(bag.x, bag.y);
    await page.waitForURL(/\/games\/critter-clinic\//);
    const url = new URL(page.url());
    assert(url.searchParams.get("critter") === "pip", `clinic opened with critter=${url.searchParams.get("critter")}`);
    assert(url.searchParams.get("from") === "doll-house", `clinic opened with from=${url.searchParams.get("from")}`);
    await page.waitForFunction(() => window.clinic?.state);
    const visit = await page.evaluate(() => window.clinic.state);
    assert(visit.name === PIP.name, `clinic patient is ${visit.name}, not Pip`);
    assert(visit.state === "care" && visit.ailments.length > 0, `clinic visit looks wrong: ${JSON.stringify(visit)}`);

    // The back button returns to the Doll House.
    await page.click("a.mg-back");
    await page.waitForURL(/\/games\/doll-house\/$/);
    await waitForDollHouse(page);
    await frames(page);
    assertNoErrors(errors);
  } finally {
    await context.close();
  }
});

// --- Runner

async function freePort() {
  const { createServer: netServer } = await import("node:net");
  return new Promise((done, fail) => {
    const s = netServer();
    s.once("error", fail);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });
}

async function main() {
  if (!existsSync(chromePath)) {
    console.error(`Chrome not found at ${chromePath}; set CHROME_PATH.`);
    process.exit(1);
  }
  const chosen = tests.filter((t) => t.name.includes(filter));
  const started = Date.now();
  const port = await freePort();
  const server = await createServer({ root, logLevel: "warn", clearScreen: false, server: { host: "127.0.0.1", port, strictPort: true, hmr: false } });
  await server.listen();
  const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
  const base = `http://127.0.0.1:${port}`;

  // A few at a time keeps it quick without starving the dev server.
  const failures = [];
  const queue = [...chosen];
  const worker = async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      const t0 = Date.now();
      try {
        await t.fn({ browser, base });
        console.log(`ok    ${t.name} (${Date.now() - t0} ms)`);
      } catch (e) {
        failures.push(t.name);
        console.log(`FAIL  ${t.name}\n      ${String(e?.stack ?? e).split("\n").join("\n      ")}`);
      }
    }
  };
  try {
    await Promise.all([worker(), worker(), worker(), worker()]);
  } finally {
    await browser.close();
    await server.close();
  }
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  if (failures.length) {
    console.log(`\n${failures.length} of ${chosen.length} failed in ${secs} s`);
    process.exit(1);
  }
  console.log(`\nall ${chosen.length} passed in ${secs} s`);
}

await main();

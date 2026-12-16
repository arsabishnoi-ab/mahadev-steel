import puppeteer from "puppeteer-core";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const url = pathToFileURL(path.join(root, "index.html")).href;
const shots = path.join(import.meta.dirname, "shots");
const widths = (process.argv[2] || "360,768,1024,1440").split(",").map(Number);

const browser = await puppeteer.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text()));

for (const w of widths) {
  const h = w < 768 ? 780 : 900;
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: w < 768, hasTouch: w < 768 });
  await page.goto(url, { waitUntil: "networkidle2", timeout: 60000 });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: `${shots}/${w}-hero.png` });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const small = await page.evaluate(() => {
    const bad = [];
    document.querySelectorAll("a, button").forEach((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (!r.width || cs.visibility === "hidden" || el.closest("[hidden]") || el.closest(".dropdown") || el.closest(".site-footer")) return;
      if (r.height < 32 || r.width < 32) bad.push(`${el.tagName} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    });
    return bad;
  });
  const navFit = await page.evaluate(() => {
    const inner = document.querySelector(".header-inner");
    return inner.scrollWidth - inner.clientWidth;
  });
  console.log(`w=${w} overflowX=${overflow} headerOverflow=${navFit} smallTargets=${small.length}`, small.slice(0, 8));

  await page.evaluate(() => window.scrollTo(0, 300));
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: `${shots}/${w}-scrolled.png` });

  for (const id of ["about", "services", "products", "videos", "why", "reviews", "contact"]) {
    await page.evaluate((i) => document.getElementById(i).scrollIntoView({ behavior: "instant" }), id);
    await new Promise((r) => setTimeout(r, 600));
    await page.screenshot({ path: `${shots}/${w}-${id}.png`, fullPage: false });
  }
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: `${shots}/${w}-footer.png` });
}
await browser.close();

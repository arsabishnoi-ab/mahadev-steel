import puppeteer from "puppeteer-core";
import { pathToFileURL } from "node:url";
import path from "node:path";

const url = pathToFileURL(path.resolve(import.meta.dirname, "../index.html")).href;
const shots = path.join(import.meta.dirname, "shots");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
const p = await b.newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
const check = (name, ok) => console.log(ok ? "PASS" : "FAIL", name);

await p.setViewport({ width: 375, height: 780, isMobile: true, hasTouch: true });
await p.goto(url, { waitUntil: "networkidle2" });

check("header visible at top", await p.$eval("#siteHeader", (h) => getComputedStyle(h).transform === "none" && h.getBoundingClientRect().top === 0));
await p.evaluate(() => window.scrollTo(0, 100));
await wait(400);
check("header stays visible after scroll", await p.$eval("#siteHeader", (h) => getComputedStyle(h).transform === "none" && h.classList.contains("is-scrolled")));

const counts = await p.evaluate(() => {
  const per = {};
  window.GALLERY.photos.forEach((x) => (per[x.cat] = (per[x.cat] || 0) + 1));
  return { per, shown: document.querySelectorAll(".gallery-item").length, total: window.GALLERY.photos.length };
});
const expectAll = Object.values(counts.per).reduce((s, n) => s + Math.min(n, 10), 0);
check(`"All" shows first 10 per category (${counts.shown}/${expectAll})`, counts.shown === expectAll);

const order = await p.$$eval(".gallery-item img", (imgs) => imgs.slice(0, 12).map((i) => i.src.split("/").pop()));
console.log("  first items:", order.join(" "));

await p.click("#menuToggle");
await wait(200);
check("mobile menu opens", await p.$eval("#mobileMenu", (m) => !m.hidden && m.getBoundingClientRect().width === window.innerWidth));
await p.screenshot({ path: `${shots}/375-menu.png` });
await p.click('.mobile-cats a[data-filter="gates"]');
await wait(1200);
const afterCat = await p.evaluate(() => ({
  menuHidden: document.getElementById("mobileMenu").hidden,
  items: document.querySelectorAll(".gallery-item").length,
  pressed: document.querySelector('.filter-pill[aria-pressed="true"]').dataset.filter,
  galleryTop: Math.round(document.getElementById("gallery").getBoundingClientRect().top),
}));
check(`category tap closes menu, filters gates and scrolls (${JSON.stringify(afterCat)})`, afterCat.menuHidden && afterCat.pressed === "gates" && afterCat.items === counts.per.gates && afterCat.galleryTop < 200);

await p.click(".gallery-item");
await wait(300);
check("lightbox opens", await p.$eval("#lightbox", (l) => !l.hidden));
const cap1 = await p.$eval("#lbCaption", (c) => c.textContent);
await p.click(".lb-next");
const cap2 = await p.$eval("#lbCaption", (c) => c.textContent);
check("lightbox next", cap1 !== cap2);
await p.screenshot({ path: `${shots}/375-lightbox.png` });
await p.keyboard.press("Escape");
check("lightbox Escape closes", await p.$eval("#lightbox", (l) => l.hidden));

await p.evaluate(() => window.scrollTo(0, 0));
await wait(300);
const before = await p.$eval("#heroTitle", (t) => t.textContent);
const hero = await p.$(".hero");
const box = await hero.boundingBox();
const cdp = await p.createCDPSession();
const touch = async (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: box.y + 300 }] });
await touch("touchStart", 300);
await touch("touchMove", 200);
await touch("touchMove", 80);
await touch("touchEnd", 80);
await wait(300);
const after = await p.$eval("#heroTitle", (t) => t.textContent);
check(`hero swipe changes caption (${before} -> ${after})`, before !== after);
check("hero arrows hidden on phone", await p.$eval(".hero-next", (e) => getComputedStyle(e).display === "none"));
check("5 dots with 44px hit area", await p.$$eval(".hero-dot", (d) => d.length === 5 && d.every((x) => x.getBoundingClientRect().width >= 44)));

await p.click("#moreReviews");
check("more reviews loads 5", await p.$$eval(".review", (r) => r.length === 10));

await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
await p.goto(url, { waitUntil: "networkidle2" });
const t0 = await p.$eval("#heroTitle", (t) => t.textContent);
await wait(6800);
check("reduced motion stops autoplay", t0 === (await p.$eval("#heroTitle", (t) => t.textContent)));

await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
await p.setViewport({ width: 1280, height: 860 });
await p.goto(url, { waitUntil: "networkidle2" });
await p.evaluate(() => window.scrollTo(0, 200));
await wait(400);
await p.hover(".has-dropdown > a");
await wait(400);
check("desktop products dropdown shows", await p.$eval(".dropdown", (d) => getComputedStyle(d).visibility === "visible"));
await p.screenshot({ path: `${shots}/1280-dropdown.png` });
const href = await p.$eval(".nav-catalog", (a) => a.href);
check("catalog link points to PDF", href.endsWith("catalog/Mahadev-Steel-Catalog.pdf"));
await b.close();

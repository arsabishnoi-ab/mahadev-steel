import puppeteer from "puppeteer-core";
import { pathToFileURL } from "node:url";
const b = await puppeteer.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
const p = await b.newPage();
for (const w of [993, 1100, 1101, 1240, 1280, 1366, 1440]) {
  await p.setViewport({ width: w, height: 800 });
  await p.goto(pathToFileURL("../index.html").href, { waitUntil: "networkidle2" });
  const r = await p.evaluate(() => {
    const i = document.querySelector(".header-inner");
    const parts = [".brand", ".desktop-nav", ".header-actions"].map(s => Math.round(document.querySelector(s).getBoundingClientRect().width));
    return { over: i.scrollWidth - i.clientWidth, inner: i.clientWidth, parts, logo: document.querySelector(".brand img").getBoundingClientRect().width };
  });
  console.log(w, JSON.stringify(r));
}
await b.close();

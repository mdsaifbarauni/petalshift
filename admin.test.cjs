const {test} = require("node:test");
const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const path = require("node:path");

test("admin restores reviews from history and retries failed media without duplicates", async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}});
    page.setDefaultTimeout(3500);
    const review = {
      id: "demo", created: "2026-12-01", expires: "2026-12-31",
      settings: {shape:"Rose", theme:"Blush", ratio:"9:16", density:24000, seconds:8, spread:50, glow:10},
      files: [{type:"image/png",parts:1},{type:"image/png",parts:1}]
    };
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
    let lists=0, fail=true, expired=false;
    await page.route("**/*", route => {
      const url=new URL(route.request().url());
      if (url.origin!=="https://studio.test") return route.abort();
      if (["/admin.html","/admin.js","/studio.css"].includes(url.pathname))
        return route.fulfill({path:path.join(__dirname,url.pathname)});
      if (url.pathname!=="/api/review") return route.abort();
      if (expired) return route.fulfill({status:401,json:{error:"Admin sign-in required"}});
      if (url.searchParams.get("action")==="list") {
        lists++;
        return route.fulfill({json:{reviews:[review],analytics:[]}});
      }
      if (fail && url.searchParams.get("file")==="1") {
        fail=false;
        return route.fulfill({status:503,json:{error:"Unavailable"}});
      }
      return route.fulfill({body:png,contentType:"application/octet-stream"});
    });
    await page.goto("https://studio.test/admin.html");
    await page.waitForSelector("#reviews article");
    await page.evaluate(()=>{
      dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true}));
      dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}));
    });
    await page.waitForSelector("#reviews article");
    assert.equal(lists,2);
    await page.getByRole("button",{name:"Load private media"}).click();
    await page.getByRole("button",{name:"Retry media"}).click();
    await page.waitForFunction(()=>document.querySelectorAll("#reviews img").length===2 &&
      [...document.querySelectorAll("#reviews img")].every(img=>img.naturalWidth===1));
    assert.equal(await page.locator("#reviews figure").count(),2);
    expired=true;
    await page.click("#refresh");
    await page.waitForSelector("#login");
    assert.equal(await page.locator("#reviews article").count(),0);
  } finally { await browser.close(); }
});

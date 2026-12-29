const test = require("node:test"),
  assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
test("local rendering, mobile layout, photo order and PNG download", async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const allowed = new Set([
      "index.html",
      "studio.css",
      "studio.js",
      "review-client.js",
      "bloom.js",
      "portrait.jpg",
      "mp4-muxer.js",
      "dm-sans.woff2",
      "mark.svg",
    ]);
    const headers = Object.fromEntries(
      require("./vercel.json").headers[0].headers.map(({ key, value }) => [
        key,
        value,
      ]),
    );
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url()),
        file = u.pathname.slice(1) || "index.html";
      if (u.origin !== "https://studio.test" || !allowed.has(file)) {
        errors.push(u.href);
        return route.abort();
      }
      return route.fulfill({ path: path.join(__dirname, file), headers });
    });
    await page.goto("https://studio.test/");
    await page.waitForSelector("#play:enabled");
    assert.equal(await page.locator("#shapes button").count(), 6);
    for (const width of [320, 390, 820, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    const snapshots = new Set();
    await page.locator("#seek").evaluate((el) => {
      el.value = 5500;
      el.dispatchEvent(new Event("input"));
    });
    for (const item of await page.locator("#shapes button").all()) {
      await item.click();
      snapshots.add(
        await page
          .locator("#video")
          .evaluate((el) => el.toDataURL("image/jpeg", 0.45)),
      );
    }
    assert.equal(snapshots.size, 6);
    const img = path.join(__dirname, "portrait.jpg");
    await page.setInputFiles("#files", [
      img,
      path.join(__dirname, "preview.jpg"),
    ]);
    await page.waitForFunction(
      () => document.getElementById("count").textContent === "2 / 8",
    );
    await page.click("#next");
    assert.ok(
      await page
        .locator("#photos .thumb")
        .nth(1)
        .evaluate((el) => el.classList.contains("active")),
    );
    await page.selectOption("#ratio", "9:16");
    await page.click("#export");
    await page.selectOption("#format", "png");
    await page.click("#render");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#result"),
    ]);
    const bytes = require("node:fs").readFileSync(await download.path());
    assert.equal(bytes.readUInt32BE(16), 1080);
    assert.equal(bytes.readUInt32BE(20), 1920);
    assert.equal(await page.locator('dialog input[type=checkbox]').count(),0);
    assert.equal(await page.locator('#save #reviewBox, #save #shareNotice, #save #shareReview').count(),0);
    assert.deepEqual(await page.locator('#save button:visible, #save a:visible').allTextContents(),['Close','Download PNG']);
    assert.ok(await page.locator('#shareReview').isHidden());
    assert.ok(await page.locator('#sendStats').isHidden());
    await page.click('#cancel');
    await page.click('#help');
    assert.equal(await page.locator('#shareReview').innerText(),'Share for Review');
    assert.ok(await page.locator('#shareReview').isVisible());
    assert.ok(await page.locator('#shareNotice').isVisible());
    assert.deepEqual(errors, []);
    const actions=[];
    await page.route('**/api/review?*', route=>{
      const action=new URL(route.request().url()).searchParams.get('action');
      actions.push(action);
      return route.fulfill({json:action==='start'?{id:'mock'}:{ok:true}});
    });
    await page.click('#shareReview');
    await page.waitForFunction(()=>document.querySelector('#reviewStatus').textContent.includes('Shared privately'));
    assert.equal(actions[0],'start');
    assert.ok(actions.includes('upload'));
    assert.equal(actions.at(-1),'finish');
    assert.ok(!actions.includes('analytics'));
    assert.ok(await page.locator('#receipt').isVisible());
    assert.ok(await page.locator('#deleteReview').isVisible());
    await page.click('#sendStats');
    await page.waitForFunction(()=>document.querySelector('#statsStatus').textContent.includes('result sent'));
    assert.equal(actions.at(-1),'analytics');
    await page.click('#gotit');
    await page.click("#export");
    await page.selectOption("#format", "video");
    await page.click("#render");
    await page.click("#cancel");
    await page.waitForSelector("dialog[open]", { state: "hidden" });
    await page.locator(".remove").first().click();
    await page.locator(".remove").first().click();
    assert.equal(await page.innerText("#count"), "Sample");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

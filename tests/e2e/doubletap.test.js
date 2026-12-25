// End-to-end: a quick double tap on a save button saves one record, not two.
// Field tablets are used with gloves and in the sun; a second tap often lands
// while the first save is still running, or while the next screen is drawing.
process.env.TZ = 'Pacific/Auckland';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startServer } = require('../support/dev-server');

/** Reads one IndexedDB store on the page. */
const readStore = (page, store) => page.evaluate((name) => new Promise((res) => {
  const r = indexedDB.open('hopfarm');
  r.onsuccess = () => { const q = r.result.transaction(name).objectStore(name).getAll(); q.onsuccess = () => res(q.result); };
}), store);

/** Taps a form's save twice, as fast as a double tap. */
const doubleSubmit = (page, selector) => page.evaluate((sel) => {
  const f = document.querySelector(sel);
  f.requestSubmit(); f.requestSubmit();
}, selector);

test('double taps save one record (sample, leaf, plant check, completion)', { timeout: 120000 }, async () => {
  const { server, url } = await startServer();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(url);
    await page.waitForSelector('#login');
    await page.fill('#login', 'ana');
    await page.fill('#code', '111111');
    if (!(await page.isVisible('#apiUrl'))) await page.click('summary:has-text("Server address")');
    await page.fill('#apiUrl', '/api');
    await page.fill('#tabletName', 'Field tablet 1');
    await page.click('button:has-text("Sign in")');
    await page.waitForSelector('.tiles');
    await context.setOffline(true); // in the field: no signal

    // ---- New sample ----
    await page.goto(`${url}/#/new`);
    await page.waitForSelector('#SampleNumber');
    await page.fill('#SampleNumber', '77');
    const blocks = await page.$$eval('#BlockVarietyID option', (o) => o.map((x) => x.value).filter(Boolean));
    await page.selectOption('#BlockVarietyID', blocks[0]);
    await doubleSubmit(page, 'main form');
    await page.waitForSelector('text=Record another sample');
    await page.waitForTimeout(500);
    const samples = await readStore(page, 'samples');
    assert.deepEqual(samples.map((s) => String(s.SampleNumber)), ['77'], 'one sample saved');
    assert.equal(new URL(page.url()).search, '', 'the page was not reloaded by the ignored tap');
    const sampleId = samples[0].SampleID;

    // ---- Next leaf ----
    await page.goto(`${url}/#/leaf/${sampleId}/new`);
    await page.waitForSelector('.leaf-form');
    // On a phone, Sample finished and Next leaf sit side by side, and the first four counts fit on screen.
    const [fin, next] = await Promise.all(['#sampleFinished', '#nextLeaf'].map((sel) => page.$eval(sel, (e) => e.getBoundingClientRect().top)));
    assert.ok(Math.abs(fin - next) < 4, 'leaf buttons on one row on a phone');
    const counts = await page.$$eval('.leaf-form .count-grid:not(.beneficials) .counter', (els) => els.map((e) => e.getBoundingClientRect().bottom));
    assert.ok(counts[3] < next, 'four counts are above the buttons without scrolling');
    await page.fill('#TetranychusCount', '3');
    await doubleSubmit(page, '.leaf-form');
    await page.waitForSelector('#leafNumber:has-text("2")');
    await page.waitForTimeout(500);
    let leaves = await readStore(page, 'leaves');
    assert.deepEqual(leaves.map((l) => l.LeafNumber), [1], 'one leaf saved');
    assert.equal(leaves[0].TetranychusCount, 3);
    // Enter pressed twice on the last count field
    await page.focus('#BeneficialOtherCount');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#leafNumber:has-text("3")');
    await page.waitForTimeout(500);
    leaves = await readStore(page, 'leaves');
    assert.deepEqual(leaves.map((l) => l.LeafNumber).sort(), [1, 2], 'Enter twice saves leaf 2 once');


    // ---- Complete analysis ----
    await page.goto(`${url}/#/complete/${sampleId}`);
    await page.waitForSelector('#EarlyCompletionReason');
    const reasons = await page.$$eval('#EarlyCompletionReason option', (o) => o.map((x) => x.value).filter(Boolean));
    await page.selectOption('#EarlyCompletionReason', reasons[0]);
    await doubleSubmit(page, 'main form');
    await page.waitForSelector('text=Analysis Complete');
    await page.waitForTimeout(500);
    const ops = await readStore(page, 'outbox');
    assert.equal(ops.filter((o) => o.table === 'Samples' && o.patch.Status === 'Analysis Complete').length, 1, 'completed once');
    // Result boxes two to a row on a phone
    const tops = await page.$$eval('.stats .stat', (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    assert.equal(tops[0], tops[1], 'first two result boxes share a row on a phone');

    // ---- Plant check ----
    await page.goto(`${url}/#/plant/new`);
    await page.waitForSelector('#BlockVarietyID');
    await page.selectOption('#BlockVarietyID', blocks[0]);
    await page.fill('#Row input, input#Row', '3');
    await page.fill('#Bay input, input#Bay', '5');
    await page.click('button:has-text("Spring Emergence")');
    // Fingertip-sized targets on a phone
    const small = await page.$$eval('.swatch, .switch-person, .sync-badge', (els) => els
      .map((e) => e.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 44).length);
    assert.equal(small, 0, 'colour swatches and header buttons are at least 44px');
    await doubleSubmit(page, 'form.plant-form');
    await page.waitForTimeout(1200);
    const checks = await readStore(page, 'plantChecks');
    assert.equal(checks.length, 1, 'one plant check saved');

    // ---- The saved message goes once the person moves on ----
    await page.waitForSelector('#toast.show');
    await page.waitForTimeout(900);
    await page.goto(`${url}/#/sync`);
    await page.waitForSelector('#syncNow');
    assert.equal(await page.$('#toast.show'), null, 'the saved message is not left over the next screen');

    // ---- Hazard Register readable outdoors: no text under 15px ----
    await context.setOffline(false);
    await page.goto(`${url}/#/hs/hazard-register`);
    await page.waitForSelector('.hazard-card');
    await page.click('.hazard-card summary');
    const smallest = await page.$$eval('.hazard-list *', (els) => Math.min(...els
      .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getBoundingClientRect().width)
      .map((e) => parseFloat(getComputedStyle(e).fontSize))));
    assert.ok(smallest >= 15, `smallest Hazard Register text is ${smallest}px`);

    // ---- Hazard Register risk in words: card line, key, and numbers in the detail ----
    const riskText = (id) => page.$eval(`#hazard-${id} .hz-risk`, (e) => e.textContent.replace(/\s+/g, ' ').trim());
    const checkRegister = async () => {
      assert.equal(await page.$eval('#riskKey', (e) => e.textContent.replace(/\s+/g, ' ').trim()), 'Low 1–4 · Medium 5–9 · High 10+');
      assert.deepEqual(await page.$$eval('#riskKey .risk-word', (els) => els.map((e) => e.className)), ['risk-word green', 'risk-word amber', 'risk-word red']);
      assert.equal(await riskText(1), 'Risk: High → Medium with controls');
      assert.deepEqual(await page.$$eval('#hazard-1 .hz-risk .risk-word', (els) => els.map((e) => e.className)), ['risk-word red', 'risk-word amber']);
      assert.equal(await riskText(2), 'Risk: Medium → Low with controls');
      assert.equal(await riskText(22), 'Risk: Medium (controls in place)');
      assert.equal(await page.$$eval('.hazard-card summary', (els) => els.filter((e) => /Before|After/.test(e.textContent)).length), 0, 'no Before/After pills');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling on a phone');
      await page.click('#hazard-5 summary');
      const detail = await page.$$eval('#hazard-5 .hz-rating', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      assert.deepEqual(detail, ['Without controls: 9 (Medium)How likely: Possible · How bad: Moderate', 'With controls: 4 (Low)How likely: Unlikely · How bad: Minor']);
    };
    await checkRegister();
    // Offline: the copy saved on this tablet shows the same
    await context.setOffline(true);
    await page.goto(`${url}/#/hs`);
    await page.goto(`${url}/#/hs/hazard-register`);
    await page.waitForSelector('#hazard-1 .hz-risk');
    assert.match(await page.textContent('main'), /Showing the copy saved on this tablet/);
    await checkRegister();
    await context.setOffline(false);

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

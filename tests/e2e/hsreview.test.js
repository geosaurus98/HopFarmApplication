// End-to-end: an admin completes page 2 of an accident report and signs it off.
process.env.TZ = 'Pacific/Auckland';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { chromium } = require('playwright');
const { startServer } = require('../support/dev-server');

const SHOTS = process.env.SHOTS_DIR;

test('accident page 2: save, cannot close until done, sign off, reopen', { timeout: 120000 }, async () => {
  const { server, g, url } = await startServer();
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    const rep = g.post({ action: 'hsReport', login: 'ana', code: '111111', report: { type: 'accident', reportId: 'acc-e2e', eventDate: new Date(Date.now() - 3600000).toISOString(),
      location: 'Shed', site: 'Main farm', people: 'Sam', who: 'Employee', what: 'Cut', severity: 'Major injury', treatment: 'First aid', treatmentDetails: 'x', treatedBy: 'Bea' } });
    assert.equal(rep.ok, true, rep.error);
    await page.goto(`${url}/#/login/code`);
    await page.waitForSelector('#login');
    await page.fill('#login', 'ana'); await page.fill('#code', '111111');
    if (await page.isEnabled('#apiUrl')) { if (!(await page.isVisible('#apiUrl'))) await page.click('summary:has-text("Server address")'); await page.fill('#apiUrl', '/api'); }
    await page.click('button:has-text("Sign in")');
    await page.waitForSelector('.tiles');
    // Time Sheets is held back: no home button, and its old addresses land on the home screen.
    await page.goto(`${url}/#/`);
    await page.waitForSelector('#goHs');
    assert.equal(await page.isVisible('#goTimesheets'), false);
    for (const hash of ['#/timesheets', '#/timesheets/fortnight', '#/timesheets/leave', '#/help/timesheets']) {
      await page.goto(`${url}/${hash}`);
      await page.waitForTimeout(300);
      assert.equal(await page.locator('h1:has-text("Time Sheets"), h1:has-text("Leave")').count(), 0, `${hash} shows nothing`);
    }
    // The home button and the Reports button show how many are waiting to be checked.
    await page.goto(`${url}/#/`);
    await page.waitForSelector('#hsAlert');
    assert.match(await page.textContent('#hsAlert'), /^1 to check/);
    await page.goto(`${url}/#/hs`);
    await page.waitForSelector('#hsReportsAlert');
    assert.match(await page.textContent('#hsReportsAlert'), /^1 to check/);
    await page.goto(`${url}/#/hs/reports`);
    await page.waitForSelector('#hsGroup-open');
    assert.equal(await page.locator('#hsGroup-open .report-row').count(), 1);
    assert.equal(await page.locator('#hsGroup-closed .report-row').count(), 0);
    await page.goto(`${url}/#/hs/report/acc-e2e`);
    await page.waitForSelector('#accidentPage2');
    // A major injury pre-ticks "formal investigation needed".
    assert.equal(await page.isChecked('#p2Investigation input[value="Yes"]'), true);
    await page.fill('.p2-action >> nth=0', 'Fit a guard'); await page.fill('.p2-person >> nth=0', 'Cole');
    await page.fill('.p2-due >> nth=0', '2026-12-20');
    await page.check('#p2NewRisk input[value="No"]'); await page.check('#p2Notifiable input[value="No"]');
    await page.fill('#p2Position', 'General Manager');
    await page.click('#p2Close');
    await page.waitForFunction(() => /marked complete/.test(document.querySelector('#p2Msg').textContent));
    await page.fill('.p2-done >> nth=0', '2026-12-18');
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/hs-page2.png`, fullPage: true }); }
    await page.click('#p2Close');
    await page.waitForSelector('#p2Reopen');
    assert.equal(g.table('HsReports', g.setup).find((x) => x.ReportID === 'acc-e2e').Status, 'Closed');
    await page.goto(`${url}/#/hs/reports`);
    await page.waitForSelector('#hsGroup-closed');
    assert.equal(await page.locator('#hsGroup-closed .report-row').count(), 1);
    assert.equal(await page.locator('#hsGroup-open .report-row').count(), 0);
    await page.goto(`${url}/#/hs/report/acc-e2e`);
    await page.waitForSelector('#p2Reopen');
    assert.match(await page.textContent('#hsPrint'), /Signed off[\s\S]*General Manager/);
    await page.click('#p2Reopen');
    await page.waitForSelector('#p2Close');
    assert.equal(g.table('HsReports', g.setup).find((x) => x.ReportID === 'acc-e2e').Status, 'In review');
    // Meeting minutes: add one, see it listed.
    await page.goto(`${url}/#/hs/meetings`);
    await page.waitForSelector('#meetingForm');
    await page.fill('#mtDate', '2026-12-02'); await page.fill('#mtTitle', 'December meeting'); await page.fill('#mtLink', 'https://example.com/minutes.pdf');
    await page.click('#mtSave');
    await page.waitForSelector('#meetingList .report-row');
    assert.match(await page.textContent('#meetingList'), /December meeting/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close(); server.close();
  }
});

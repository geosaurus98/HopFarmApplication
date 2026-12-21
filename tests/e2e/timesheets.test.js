// End-to-end: Time Sheets in a real browser against the real Apps Script code.
process.env.TZ = 'Pacific/Auckland';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { chromium } = require('playwright');
const { startServer } = require('../support/dev-server');

const SHOTS = process.env.SHOTS_DIR;

test('time sheets: enter a split day, see warnings, save offline, sync, see the fortnight total', { timeout: 120000 }, async () => {
  const { server, g, url } = await startServer();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1024, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(m.text()); });
  const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
  try {
    await page.goto(`${url}/#/login/code`);
    await page.waitForSelector('#login');
    await page.fill('#login', 'ana'); await page.fill('#code', '111111');
    if (await page.isEnabled('#apiUrl')) { if (!(await page.isVisible('#apiUrl'))) await page.click('summary:has-text("Server address")'); await page.fill('#apiUrl', '/api'); }
    await page.click('button:has-text("Sign in")');
    await page.waitForSelector('.tiles');
    await page.goto(`${url}/#/switch`);
    await page.waitForSelector('#whoSelect');
    await page.selectOption('#whoSelect', { label: 'Cole Collector' });
    await page.waitForSelector('.tiles');

    await page.click('#goTimesheets');
    await page.waitForSelector('#tsDaily');
    await shot('ts-01-menu');
    await page.click('#tsDaily');
    await page.waitForSelector('#tsTable');
    await page.click('#tsToday');
    await page.waitForSelector('#tsSave');
    // A split shift, the second one past midnight, with no tasks yet: allocation is short.
    await page.selectOption('#tsStart0', '06:00'); await page.selectOption('#tsFinish0', '11:00');
    await page.click('#tsAddShift');
    await page.selectOption('#tsStart1', '19:00'); await page.selectOption('#tsFinish1', '04:00'); await page.selectOption('#tsBreak1', '30');
    assert.equal(await page.textContent('#tsWorked'), '13.5');
    assert.match(await page.textContent('#tsSummary'), /Allocation short 13.5 hrs/);
    await page.click('#tsAddTask');
    await page.selectOption('#tsTask0', 'Weed Spraying'); await page.selectOption('#tsBlock0', 'All'); await page.selectOption('#tsHours0', '13.5');
    assert.equal(/Allocation|Over allocated/.test(await page.textContent('#tsSummary')), false);
    await shot('ts-02-day');
    await page.click('#tsSave');
    await page.waitForSelector('#tsTable');
    await page.waitForSelector('tr.filled');
    assert.equal(await page.textContent('#tsTotal'), '13.5');
    // On a phone the fortnight fits the screen: no sideways scrolling, hours and checks visible.
    const size = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    const fit = await page.$eval('#tsTable', (t) => {
      const day = t.querySelector('tr.filled');
      const right = Math.max(...[...day.children].map((c) => c.getBoundingClientRect().right));
      return { tableWider: t.scrollWidth - t.parentElement.clientWidth, right, vw: innerWidth };
    });
    assert.ok(fit.tableWider <= 0 && fit.right <= fit.vw, `fortnight fits a phone (${JSON.stringify(fit)})`);
    await page.setViewportSize(size);
    assert.equal(g.table('Timesheets', g.setup).length, 1);
    assert.equal(g.table('TimesheetShifts', g.setup).length, 2);

    // Yesterday, with no internet: kept on the tablet, then sent.
    await context.setOffline(true);
    const yesterday = await page.evaluate(() => { const d = new Date(Date.now() - 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
    await page.goto(`${url}/#/timesheets/day/${yesterday}`);
    await page.waitForSelector('#tsSave');
    await page.selectOption('#tsStart0', '07:00'); await page.selectOption('#tsFinish0', '12:00');
    await page.click('#tsSave');
    await page.waitForSelector('#tsTable');
    await page.waitForSelector('text=Waiting to send');
    assert.equal(g.table('Timesheets', g.setup).length, 1);
    await context.setOffline(false);
    await page.reload();
    await page.waitForSelector('#tsTable');
    await page.waitForFunction(() => !document.body.textContent.includes('Waiting to send'), null, { timeout: 15000 });
    assert.equal(g.table('Timesheets', g.setup).length, 2);
    await shot('ts-03-fortnight');

    // Help for Time Sheets and Leave, and clearing a mistaken day.
    await page.goto(`${url}/#/timesheets/fortnight`);
    await page.click('#tsHelp');
    await page.waitForSelector('text=Help — Time Sheets');
    assert.ok(await page.isVisible('text=Entering your day'));
    await shot('ts-07-help');
    await page.goto(`${url}/#/timesheets/day/${yesterday}`);
    await page.waitForSelector('#tsClear');
    await page.click('#tsClear');
    await page.click('.dialog button:has-text("Clear day")');
    await page.waitForSelector('#tsTable');
    await page.waitForFunction(() => !document.querySelector('tr[data-date].filled')?.textContent.includes('07:00–12:00'));
    assert.equal(g.table('Timesheets', g.setup).filter((x) => x.WorkDate === yesterday).length, 0);

    // ---- Leave: request as Cole, approve as the owner, see it approved ----
    await page.goto(`${url}/#/timesheets/leave`);
    await page.waitForSelector('#leaveNew');
    await page.click('#leaveNew');
    await page.waitForSelector('#lvSend');
    await page.selectOption('#lvType', 'Annual Leave');
    await page.fill('#lvFirst', '2027-02-01');
    await page.fill('#lvLast', '2027-02-05');
    await page.dispatchEvent('#lvLast', 'change');
    // Mon 1 Feb is the Nelson Anniversary: four working days, back on Tue 9 Feb (Mon 8 is Waitangi Day observed).
    await page.waitForSelector('#lvDaysText:has-text("4 working days")');
    assert.match(await page.textContent('#leaveInfo'), /Nelson Anniversary Day/);
    await shot('ts-05-leave-form');
    await page.click('#lvSend');
    await page.waitForSelector('#leaveList .leave-card');
    await page.waitForSelector('#leaveList .pill:has-text("Pending")');
    assert.equal(g.table('LeaveRequests', g.setup).length, 1);
    await page.goto(`${url}/#/login/code`);
    await page.fill('#login', 'ana'); await page.fill('#code', '111111');
    await page.click('button:has-text("Sign in")');
    await page.waitForSelector('.tiles');
    await page.goto(`${url}/#/timesheets`);
    await page.waitForSelector('#leaveBadge:has-text("1 waiting")');
    await page.click('#tsLeaveBtn');
    await page.waitForSelector('#leaveWaiting [data-approve]');
    assert.match(await page.textContent('#leaveWaiting .leave-card strong'), /^Cole Collector · /);
    await shot('ts-06-leave-approve');
    await page.click('#leaveWaiting [data-approve]');
    await page.waitForFunction(() => !document.querySelector('#leaveWaiting [data-approve]'));
    assert.equal(g.table('LeaveRequests', g.setup)[0].Status, 'Approved');

    // Phone width: no sideways scrolling.
    await page.setViewportSize({ width: 390, height: 800 });
    for (const hash of ['#/timesheets', '#/timesheets/leave', '#/timesheets/leave/new', '#/timesheets/fortnight', `#/timesheets/day/${yesterday}`]) {
      await page.goto(`${url}/${hash}`);
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${hash} scrolls sideways`);
    }
    await shot('ts-04-phone');
    assert.deepEqual(errors, []);
  } catch (e) { console.log('PAGE:', page.url(), errors, (await page.textContent('main').catch(() => ''))?.slice(0, 300)); throw e;
  } finally {
    await browser.close();
    server.close();
  }
});

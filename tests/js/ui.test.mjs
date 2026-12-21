// Double-tap protection for save buttons (ui.js guarded / savesOnce).
import test from 'node:test';
import assert from 'node:assert/strict';
import { guarded, savesOnce } from '../../app/js/ui.js';

const tick = () => new Promise((r) => setTimeout(r, 5));
const fakeEvent = () => ({ prevented: false, preventDefault() { this.prevented = true; } });

test('guarded ignores a second tap while the first is running, then allows another', async () => {
  let runs = 0;
  const fn = guarded(async () => { runs++; await tick(); });
  const second = fakeEvent();
  await Promise.all([fn(fakeEvent()), fn(second)]);
  assert.equal(runs, 1);
  assert.ok(second.prevented, 'an ignored form submit is still stopped (no page reload)');
  await fn(fakeEvent());
  assert.equal(runs, 2);
});

test('savesOnce stays locked after a successful save', async () => {
  let runs = 0;
  const fn = savesOnce(async () => { runs++; await tick(); return true; });
  await Promise.all([fn(fakeEvent()), fn(fakeEvent())]);
  const late = fakeEvent();
  await fn(late); // a tap that lands while the next screen is drawing
  assert.equal(runs, 1);
  assert.ok(late.prevented);
});

test('savesOnce allows another try after a failed check (not saved)', async () => {
  let runs = 0;
  const fn = savesOnce(async () => { runs++; return runs > 1; });
  await fn(fakeEvent()); // e.g. "Please fix the highlighted fields"
  await fn(fakeEvent()); // fixed and saved
  await fn(fakeEvent()); // ignored
  assert.equal(runs, 2);
});

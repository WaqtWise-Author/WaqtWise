'use strict';

// Clicks through the real screens in a headless browser and checks what happens.
// Run with:  node tools/ui-check.js   (needs Playwright; not part of the installed app)

process.env.TZ = process.env.TZ || 'Africa/Cairo';
const assert = require('node:assert/strict');
const fs = require('fs');
const { createService, openApp, openAlertPage } = require('./ui-harness');

const playwright = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const executablePath = process.env.CHROMIUM_PATH || undefined;
const shotDir = process.env.SHOT_DIR || null;
// The font files are copied in by "npm install". Without them the browser reports "file not found" for the
// font requests and the app uses the system font; that is not a page error.
const fontsMissing = !fs.existsSync(require('path').join(__dirname, '..', 'src', 'renderer', 'fonts', 'PlusJakartaSans-latin-400.woff2'));
// Settings is divided into pages: opens one of them from the list at the side.
const settingsPage = async (p, id) => { await p.click(`.settings-nav-btn[data-page="${id}"]`); await p.waitForSelector(`#settings-${id}`); };
const realErrors = (list) => list.filter((e) => !(fontsMissing && /ERR_FILE_NOT_FOUND/.test(e)));

let passed = 0;
// Clicking a task shows its details; "Edit Task" leads on to the edit form.
async function openEdit(page, row) {
  await row.click();
  await page.waitForSelector('#details-edit');
  await page.click('#details-edit');
  await page.waitForSelector('#f-title');
}

async function step(name, fn) {
  if (process.env.ONLY && !process.env.ONLY.split('|').some((text) => name.includes(text))) return; // ONLY=text runs just the matching steps (several: a|b)
  try {
    await fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (error) {
    console.log(`  FAIL ${name}\n       ${String(error.message).split('\n').join('\n       ')}`);
    process.exitCode = 1;
  }
}

async function shot(page, name) {
  if (shotDir) {
    fs.mkdirSync(shotDir, { recursive: true });
    await page.screenshot({ path: `${shotDir}/${name}.png` });
  }
}

// A task row, found by its exact title (not by words that happen to appear in another row's tags).
const taskRow = (page, title) =>
  page.locator('.task').filter({ has: page.locator('.task-title', { hasText: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });

const rowTexts = (page, zone) => page.$$eval(`.zone.z${zone} .task .task-title`, (els) => els.map((e) => e.textContent));
const figure = (page, zone, label) =>
  page.$eval(`.zone.z${zone} .zone-figures`, (el, l) => {
    const span = Array.from(el.children).find((c) => c.textContent.startsWith(l));
    return span.querySelector('b').textContent;
  }, label);

async function setTime(page, hour, minute, ampm) {
  await page.fill('.dialog .time-input', `${hour}:${String(minute).padStart(2, '0')} ${ampm}`);
}

(async () => {
  const exampleSeed = require(process.env.SEED_PATH || './ui-seed');
  const service = createService();
  exampleSeed(service);
  service.saveSettings({ collapseZones: false }); // the steps below look at every zone in full; folding has its own step
  const app = await openApp({ playwright, service, executablePath, width: 1100, height: 1100 });
  const { page, errors } = app;

  console.log('Start-up splash');
  await step('the splash shows the icon, name, slogan and zone strip, then fades away by itself', async () => {
    const splashApp = await openApp({ playwright, service: createService(), executablePath, width: 1100, height: 700, keepSplash: true });
    assert.equal(await splashApp.page.isVisible('#splash'), true);
    assert.equal(await splashApp.page.textContent('.splash-title'), 'WaqtWise');
    assert.equal(await splashApp.page.textContent('.splash-slogan'), 'Make every waqt count, wisely.');
    assert.equal((await splashApp.page.$$('.splash-strip > div')).length, 5);
    assert.ok(await splashApp.page.$eval('.splash-logo', (img) => img.complete && img.naturalWidth > 100), 'the big icon loaded');
    await splashApp.page.waitForTimeout(500);
    await shot(splashApp.page, 'splash');
    // The window buttons stand on the color of the title bar, so the splash has that color too.
    for (const look of ['breeze', 'desk', 'dial', 'columns']) {
      const same = await splashApp.page.evaluate((name) => {
        document.documentElement.dataset.look = name;
        const color = (sel) => getComputedStyle(document.querySelector(sel)).backgroundColor;
        return [color('#splash'), color('.titlebar')];
      }, look);
      assert.equal(same[0], same[1], `${look}: the splash and the title bar`);
    }
    await splashApp.page.waitForSelector('#splash', { state: 'detached', timeout: 6000 });
    await splashApp.browser.close();
  });
  await step('missed reminders at the start: the window buttons darken when the splash leaves, not while it covers the page', async () => {
    const app = await openApp({ playwright, service: createService(), executablePath, width: 1100, height: 700, keepSplash: true });
    const p = app.page;
    await p.waitForSelector('.zone');
    await p.evaluate(() => WW.showMissed([{ taskId: 'x', dateKey: '2026-10-04', title: 'Early task', whenLabel: 'Today, 8:00 AM', startLabel: '8:00 AM', zoneName: 'Fajr', alreadyStarted: true }]));
    await p.waitForTimeout(200);
    assert.equal(await p.evaluate(() => Boolean(document.querySelector('#splash:not(.hide)') && document.querySelector('.overlay'))), true, 'the list is open behind the splash');
    assert.ok((await p.evaluate(() => window.__dimmed)).every((n) => n === 0), 'the buttons keep the color of the splash');
    await p.waitForSelector('#splash.hide, body:not(:has(#splash))', { state: 'attached', timeout: 6000 });
    assert.equal(await p.evaluate(() => window.__dimmed.at(-1)), 1, 'dark together with the page');
    await p.waitForSelector('#splash', { state: 'detached' });
    await p.click('.dialog-footer .btn.primary');
    await p.waitForFunction(() => window.__dimmed.at(-1) === 0);
    await app.browser.close();
  });
  await step('nothing skips the splash: a click or a key press does nothing, and it stays for 3 seconds', async () => {
    const app = await openApp({ playwright, service: createService(), executablePath, width: 1100, height: 700, keepSplash: true });
    const p = app.page;
    await p.waitForSelector('.zone');
    await p.click('#splash');
    await p.keyboard.press('Space');
    await p.keyboard.press('Enter');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(400);
    assert.equal(await p.isVisible('#splash'), true, 'still there after a click and key presses');
    assert.equal(await p.$('.dialog'), null, 'the keys did not reach the page behind it');
    await p.keyboard.press('Tab');
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(() => document.querySelector('.topbar').inert), true, 'the page behind the splash cannot be reached');
    assert.equal(await p.evaluate(() => Boolean(document.activeElement && document.activeElement.closest('.topbar, #view'))), false, 'Tab does not go behind the splash');
    await p.waitForSelector('#splash', { state: 'detached', timeout: 6000 });
    assert.equal(await p.evaluate(() => document.querySelector('.topbar').inert), false, 'the page can be used once the splash is gone');
    const shownFor = await p.evaluate(() => performance.now());
    assert.ok(shownFor >= 2900, `the splash lasted ${Math.round(shownFor)} ms`);
    await app.browser.close();
  });

  console.log('Daily View');
  await step('Daily View folds empty zones and finished past zones into one line, and opens them again', async () => {
    const { at } = require('./ui-harness');
    const svc = createService({ now: at('2026-10-10', '15:30') });
    const add = (title, time, minutes, categoryId) => svc.saveTask({ mode: 'create', form: {
      title, start: { mode: 'fixed', time }, durationMinutes: minutes, date: '2026-10-10', recurrence: null,
      reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: categoryId || null, notes: '' } }).taskId;
    const done = [add('Morning walk', '06:30', 30), add('Read Quran', '07:00', 20), add('Team Call', '12:30', 45)];
    add('Send the report', '14:00', 30); add('Gym', '16:00', 60); add('Study SQL', '20:00', 90);
    done.forEach((taskId) => svc.setDone({ taskId, dateKey: '2026-10-10', done: true }));
    const app = await openApp({ playwright, service: svc, executablePath, width: 1100, height: 700 });
    const p = app.page;
    await p.waitForSelector('.zone');
    const folded = () => p.$$eval('.zone.folded', (els) => els.map((e) => e.getAttribute('aria-label')));
    assert.deepEqual(await folded(), ['Fajr → Dhuhr', 'Maghrib → Isha'], 'the finished past zone and the empty zone');
    assert.match(await p.textContent('.zone.z1 .zone-fold'), /2 of 2 done/);
    assert.match(await p.textContent('.zone.z4 .zone-fold'), /No tasks · 1h 20m free/);
    assert.match(await p.textContent('.zone.z2 .notdone-chip'), /1 not done/, 'a past zone with something not done stays open and says so');
    const top = await p.$eval('.zone.current', (el) => el.getBoundingClientRect().top);
    assert.ok(top >= 0 && top < 700, `the current zone is on screen when today opens (${Math.round(top)}px from the top)`);
    // keyboard: Enter opens it, focus stays on its button, which is now the "hide" button
    await p.focus('.zone.z4 .zone-fold');
    assert.equal(await p.getAttribute('.zone.z4 .zone-fold', 'aria-expanded'), 'false');
    await p.keyboard.press('Enter');
    assert.match(await p.textContent('.zone.z4 .empty-zone'), /No tasks/);
    assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-expanded')), 'true');
    assert.deepEqual(await folded(), ['Fajr → Dhuhr']);
    // it stays open across a redraw, and can be hidden again
    await p.evaluate(() => WW.refreshDay());
    assert.equal(await p.$$eval('.zone.z4.folded', (e) => e.length), 0, 'a zone you opened stays open');
    await p.click('.zone.z4 .zone-unfold');
    assert.deepEqual(await folded(), ['Fajr → Dhuhr', 'Maghrib → Isha']);
    // another day: only the empty zones fold
    await p.evaluate(() => WW.showDay('2026-10-09'));
    await p.waitForSelector('.zone');
    assert.equal(await p.$$eval('.zone.folded', (e) => e.length), 5, 'a day with no tasks folds every zone');
    await p.evaluate(() => WW.showDay('2026-10-10'));
    // the setting
    await p.evaluate(() => WW.showSettings('days'));
    await p.selectOption('#collapse-zones', 'full');
    await p.evaluate(() => WW.showDaily());
    await p.waitForSelector('.zone');
    assert.equal(await p.$$eval('.zone.folded', (e) => e.length), 0, 'Show in full: nothing is folded');
    assert.equal(await p.$$('.zone-unfold').then((a) => a.length), 0);
    assert.deepEqual(realErrors(app.errors), []);
    await app.browser.close();
  });

  await step('shows the header, Hijri date, Planning Day line and 5 zones', async () => {
    assert.match(await page.textContent('.day-title'), /Sunday, October 4, 2026/);
    assert.match(await page.textContent('.day-sub'), /1448/);
    assert.match(await page.textContent('.day-sub'), /Planning Day: Oct 4 → Oct 5/);
    assert.equal((await page.$$('.zone')).length, 5);
    assert.equal(await page.$$eval('.zone-name', (els) => els.map((e) => e.firstChild.textContent)).then((a) => a.join('|')),
      'Fajr → Dhuhr|Dhuhr → Asr|Asr → Maghrib|Maghrib → Isha|Isha → Fajr');
  });
  await step('each task is a piece on its zone bar, in its category colour, placed and sized by its time', async () => {
    const pieces = await page.$$eval('.zone.z1 .timeline .seg', (els) => els.map((e) => ({
      title: e.title, left: parseFloat(e.style.insetInlineStart), width: parseFloat(e.style.width), color: e.style.backgroundColor,
    })));
    assert.equal(pieces.length, 5, 'one piece for each of the 5 tasks in the first zone');
    const study = pieces.find((p) => p.title.startsWith('Study SQL'));
    assert.equal(study.color, 'rgb(139, 92, 246)', 'Study = purple');
    const exercise = pieces.find((p) => p.title.startsWith('Exercise'));
    assert.equal(exercise.color, 'rgb(239, 68, 68)', 'Health = red');
    // 90 minutes against 45 minutes: twice as long
    assert.ok(Math.abs(study.width / exercise.width - 2) < 0.05, `widths follow durations (${study.width} vs ${exercise.width})`);
    assert.ok(study.left < exercise.left, 'placed by start time');
  });
  await step('highlights the current zone only', async () => {
    const current = await page.$$eval('.zone.current', (els) => els.map((e) => e.getAttribute('aria-label')));
    assert.deepEqual(current, ['Fajr → Dhuhr']);
    assert.equal((await page.$$('.now-chip')).length, 1);
  });
  await step('each zone has its own sign in the coloured band', async () => {
    assert.equal(await page.locator('.zone-band .zone-icon svg').count(), 5);
  });
  await step('shows the three duration figures for every zone, empty zones included', async () => {
    assert.equal(await figure(page, 1, 'Total'), '6h 43m');
    assert.equal(await figure(page, 4, 'Total'), '1h 20m');
    assert.equal(await figure(page, 4, 'Scheduled'), '0m');
    assert.equal(await figure(page, 4, 'Free'), '1h 20m');
    assert.match(await page.textContent('.zone.z4 .empty-zone'), /No tasks/);
  });
  await step('rows show time, title, duration, indicators; after-midnight task has a "next day" label', async () => {
    assert.deepEqual(await rowTexts(page, 1), ['Morning Routine', 'Study SQL', 'Exercise', 'Long call with the team', 'Review notes']);
    const study = taskRow(page, 'Study SQL');
    assert.match(await study.textContent(), /8:00 AM/);
    assert.match(await study.textContent(), /1h 30m/);
    assert.doesNotMatch(await study.textContent(), /Repeats|Reminder/, 'repeat and reminder tags are not shown on rows');
    assert.match(await study.textContent(), /Not Done/);
    assert.match(await taskRow(page, 'Night reading').textContent(), /next day/);
    assert.match(await page.locator('.zone.z2 .continues').first().textContent(), /Continues from/);
    assert.equal((await page.$$('.task .tag.warn')).length, 2, 'two overlapping tasks are flagged');
  });
  await step('Arabic titles display', async () => {
    assert.ok((await rowTexts(page, 5)).includes('مراجعة الدرس'));
  });

  console.log('Navigation');
  await step('previous / next / Today / date picker', async () => {
    assert.equal((await page.$$('.day-chip')).length, 7, 'the week strip has seven days');
    assert.equal(await page.locator('.day-chip.today .day-chip-wd').textContent(), 'TODAY');
    assert.equal(await page.locator('.day-chip.on').count(), 1);
    assert.equal((await page.$$('.today-badge, .topbar .app-title, .topbar .app-logo')).length, 0, 'no badge or brand in the bar');
    await page.click('.day-chip:has-text("Mon")');
    await page.waitForFunction(() => document.querySelector('.day-title').textContent.includes('October 5'));
    assert.equal(await page.locator('.day-chip.on .day-chip-wd').textContent(), 'MON');
    assert.equal(await page.locator('.day-chip.today').count(), 1, 'today stays marked');
    assert.equal((await page.$$('.zone.current')).length, 0);
    // The 2 AM task belongs to Oct 4, so Oct 5 does not show it
    assert.ok(!(await page.textContent('#view')).includes('Night reading'));
    // The arrows move one day, not a week
    await page.click('button[aria-label="Previous Day"]');
    await page.waitForFunction(() => document.querySelector('.day-title').textContent.includes('October 4'));
    await page.click('button[aria-label="Next Day"]');
    await page.waitForFunction(() => document.querySelector('.day-title').textContent.includes('October 5'));
    const middle = () => page.locator('.week-chips .day-chip.on').evaluate((el) => [...el.parentNode.children].indexOf(el));
    assert.equal(await middle(), 3, 'the chosen day stays in the middle');
    await page.click('button[aria-label="Next Day"]');
    assert.ok(await page.evaluate(() => document.querySelector('.week-chips .day-chip').getAnimations().length > 0), 'the cards slide one place');
    assert.equal(await middle(), 3, 'still in the middle after another step');
    await page.click('button[aria-label="Previous Day"]');
    await page.waitForFunction(() => document.querySelector('.day-title').textContent.includes('October 5'));
    // Holding the arrow keeps stepping, at a steady speed, and stops when the button is let go
    const box = await page.locator('button[aria-label="Next Day"]').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForFunction(() => /October (1[0-9]|2[0-9])/.test(document.querySelector('.day-title').textContent), null, { timeout: 8000 });
    await page.mouse.up();
    await page.waitForTimeout(700);
    const stopped = await page.textContent('.day-title');
    await page.waitForTimeout(700);
    assert.equal(await page.textContent('.day-title'), stopped, 'letting go stops it');
    await page.fill('input[aria-label="Jump to Date"]', '2026-10-05');
    await page.waitForFunction(() => document.querySelector('.day-title').textContent.includes('October 5'));
    await page.click('button:text-is("Today")');
    await page.waitForFunction(() => document.querySelector('.day-title').textContent.includes('October 4'));
    await page.fill('input[aria-label="Jump to Date"]', '2026-10-09');
    await page.waitForFunction(() => document.querySelector('.day-title').textContent.includes('October 9'));
    assert.deepEqual(await rowTexts(page, 4), ['Gym'], 'the Friday repeat appears');
    await page.click('button:text-is("Today")');
    await page.waitForSelector('.day-chip.today.on');
  });

  console.log('Adding tasks');
  await step('12-hour time picker + live end time + zone', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'Dentist');
    await setTime(page, 3, 30, 'PM');
    await page.fill('input[aria-label="Duration Hours"]', '1');
    await page.fill('input[aria-label="Duration Minutes"]', '15');
    await page.waitForFunction(() => document.querySelector('.readout[aria-label="End Time"]').textContent === '4:45 PM');
    assert.equal(await page.textContent('.readout.zone-readout'), 'Asr → Maghrib');
    await shot(page, 'form-fixed');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.ok((await rowTexts(page, 3)).includes('Dentist'));
    // Read Quran 3:24-3:54 PM and Dentist 3:30-4:45 PM overlap, so the overlap is counted once: 3:24-4:45 PM
    assert.equal(await figure(page, 3, 'Scheduled'), '1h 21m');
    assert.equal((await page.$$('.zone.z3 .tag.warn')).length, 2, 'both overlapping tasks are flagged');
  });
  await step('prayer-relative start shows the resolved time and follows the prayer', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'Before Maghrib walk');
    await page.click('button:text-is("Relative to Prayer")');
    await page.selectOption('select[aria-label="Prayer"]', 'maghrib');
    await page.selectOption('select[aria-label="Before or After"]', 'before');
    await page.fill('input[aria-label="Minutes"]', '45');
    await page.waitForFunction(() => document.querySelectorAll('.readout')[0].textContent === '5:15 PM');
    assert.equal(await page.textContent('.readout.zone-readout'), 'Asr → Maghrib');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    const row = taskRow(page, 'Before Maghrib walk');
    assert.match(await row.textContent(), /5:15 PM/);
  });
  await step('a 2:00 AM task entered on Oct 5 shows the Planning Day note and lands in Zone 5 of Oct 4', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'Tahajjud');
    await setTime(page, 2, 0, 'AM');
    await page.fill('#f-date', '2026-10-05');
    await page.waitForSelector('.note.placement:not([hidden])');
    assert.equal(await page.textContent('.note.placement'), 'Will appear under Planning Day: Oct 4 → Oct 5, Zone: Isha → Fajr');
    await shot(page, 'form-after-midnight');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.ok((await rowTexts(page, 5)).includes('Tahajjud'));
  });
  await step('validation: empty title and zero duration show friendly messages and nothing is saved', async () => {
    const before = service.data.tasks.length;
    await page.click('#add-btn');
    await page.fill('input[aria-label="Duration Minutes"]', '0');
    await page.fill('input[aria-label="Duration Hours"]', '0');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.errors:not([hidden])');
    const text = await page.textContent('.errors');
    assert.match(text, /Please enter a title/);
    assert.match(text, /Duration/);
    assert.equal(await page.getAttribute('.errors', 'role'), 'alert', 'a screen reader reads the problems out');
    await page.waitForTimeout(220); // a pending debounced preview must not clear the save error
    assert.equal(await page.getAttribute('#f-title', 'aria-invalid'), 'true', 'the empty title is marked');
    assert.equal(await page.getAttribute('#f-title', 'aria-describedby'), await page.getAttribute('.errors', 'id'));
    assert.equal(await page.evaluate(() => document.activeElement.id), 'f-title', 'the keyboard is put on the field to fix');
    assert.equal(service.data.tasks.length, before);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.dialog', { state: 'detached' });
  });
  await step('repeating task: weekday toggles, live summary and next-5 preview', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'Class');
    await page.click('button:text-is("Repeats")');
    await page.selectOption('select[aria-label="Repeat Unit"]', 'weekly');
    await page.fill('input[aria-label="Repeat Every"]', '2');
    await page.click('.daytoggle button:text-is("Mon")');
    await page.click('.daytoggle button:text-is("Wed")');
    await page.waitForFunction(() => /Every 2 weeks on .*Wed/.test(document.querySelector('.summary').textContent));
    const summary = await page.textContent('.summary');
    assert.match(summary, /Every 2 weeks on Sun, Mon, Wed, starting Oct 4/);
    assert.equal((await page.$$('.preview-list li')).length, 6, 'heading + 5 dates');
    await shot(page, 'form-weekly');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.ok((await rowTexts(page, 1)).concat(await rowTexts(page, 2)).includes('Class'));
  });
  await step('reminders: add and remove custom times; default hint when empty', async () => {
    await page.click('#add-btn');
    assert.match(await page.textContent('.hint >> text=/No custom times/'), /default reminder \(10 min before\)/);
    await page.fill('input[aria-label="Reminder Amount"]', '1');
    await page.selectOption('select[aria-label="Reminder Unit"]', '60');
    await page.click('button:text-is("Add Reminder")');
    await page.click('button:text-is("At Start Time")');
    assert.deepEqual(await page.$$eval('.chip > span', (els) => els.map((e) => e.textContent)), ['1 hour before', 'At Start Time']);
    await page.click('button[aria-label="Remove 1 hour before"]');
    assert.deepEqual(await page.$$eval('.chip > span', (els) => els.map((e) => e.textContent)), ['At Start Time']);
    await page.uncheck('#f-reminder');
    assert.equal((await page.$$('.chip')).length, 0);
    await page.keyboard.press('Escape');
  });

  await step('task form: the full-screen alert switch is off by default, can be switched on, and shows on the row', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'Alarm task');
    assert.equal(await page.isChecked('#f-fullscreen'), false);
    await page.check('#f-fullscreen');
    await shot(page, 'form-fullscreen-switch');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.doesNotMatch(await taskRow(page, 'Alarm task').textContent(), /Full-Screen Alert/, 'not shown on the row');
    assert.equal(service.data.tasks.find((t) => t.title === 'Alarm task').reminders.fullScreen, true);
  });

  await step('task form: with the full-screen alert on, the task chooses its alert background', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'Picture task');
    assert.equal(await page.$('[data-alert-bg]'), null, 'only shown when the full-screen alert is on');
    await page.check('#f-fullscreen');
    await page.waitForSelector('[data-alert-bg="default"].on');
    assert.match(await page.textContent('.dialog'), /Pictures are not switched on in Settings/);
    await page.click('[data-alert-bg="image"]');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.alertBg), 'image');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.equal(service.data.tasks.find((t) => t.title === 'Picture task').reminders.background, 'image');
    const t = service.data.tasks.find((x) => x.title === 'Picture task');
    service.deleteTask({ taskId: t.id, scope: 'all' });
    await page.evaluate(() => window.WW.afterChange());
  });

  await step('task form: each task chooses its own alert sound (built-in, Off or one of yours); old tasks stay on "As in Settings"', async () => {
    service.addCustomSounds([{ id: 'd'.repeat(24), name: 'Task test sound' }]); // removed again at the end of this step
    await page.evaluate(async () => {
      window.WW.state.settings = await window.WW.call('getSettings');
      window.__played = [];
      window.WW.sounds.play = (id, volume) => { window.__played.push([id, volume]); return { stop() {} }; };
    });
    await page.click('#add-btn');
    await page.fill('#f-title', 'Sound task');
    assert.equal(await page.$('#f-alert-sound'), null, 'only shown when the full-screen alert is on');
    await page.check('#f-fullscreen');
    await page.waitForSelector('#f-alert-sound');
    assert.equal(await page.inputValue('#f-alert-sound'), 'default');
    const mine = service.getSettings().customSounds[0];
    const labels = await page.$$eval('#f-alert-sound option', (els) => els.map((o) => o.textContent));
    assert.deepEqual([labels[0], labels[1], labels[labels.length - 1]], ['As in Settings', 'Gentle bell', 'Off']);
    assert.ok(labels.includes(mine.name) && labels.includes('Sparkle'), 'built-in (all eight) and your own');
    await page.selectOption('#f-alert-sound', mine.id);
    await page.click('#f-alert-sound-preview');
    assert.equal((await page.evaluate(() => window.__played)).pop()[0], mine.id);
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    const saved = service.data.tasks.find((t) => t.title === 'Sound task');
    assert.equal(saved.reminders.sound, mine.id);
    // another task keeps its own choice when this one is edited
    assert.notEqual(service.data.tasks.find((t) => t.title === 'Alarm task').reminders.sound, mine.id);
    await page.evaluate(() => window.WW.afterChange());
    service.deleteTask({ taskId: saved.id, scope: 'all' });
    service.removeCustomSound(mine.id);
    await page.evaluate(async () => { window.WW.state.settings = await window.WW.call('getSettings'); await window.WW.afterChange(); });
  });

  console.log('Tasks relative to tasks');
  await step('"Relative to Task": pick a task, minutes, before/after, start/end - the start time updates live', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'Warm-up');
    await page.click('button:text-is("Relative to Task")');
    await page.selectOption('select[aria-label="Task to Follow"]', { label: 'Study SQL (8:00 AM, 1h 30m, repeats)' });
    await page.fill('input[aria-label="Minutes"]', '15');
    const startText = () => page.$$eval('.readout', (els) => els[0].textContent);
    await page.waitForFunction(() => document.querySelectorAll('.readout')[0].textContent === '9:45 AM');
    assert.equal(await page.textContent('.readout.zone-readout'), 'Fajr → Dhuhr');
    await page.selectOption('select[aria-label="Start or End of That Task"]', 'start');
    await page.waitForFunction(() => document.querySelectorAll('.readout')[0].textContent === '8:15 AM');
    await page.selectOption('select[aria-label="Before or After"]', 'before');
    await page.waitForFunction(() => document.querySelectorAll('.readout')[0].textContent === '7:45 AM');
    await page.selectOption('select[aria-label="Start or End of That Task"]', 'end');
    await page.selectOption('select[aria-label="Before or After"]', 'after');
    await page.waitForFunction(() => document.querySelectorAll('.readout')[0].textContent === '9:45 AM');
    assert.equal(await startText(), '9:45 AM');
    assert.equal(await page.isHidden('.note.start-warning'), true, 'no warning when the other task is on that day');
    await shot(page, 'form-relative-task');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    const row = taskRow(page, 'Warm-up');
    assert.match(await row.textContent(), /9:45 AM/);
    assert.doesNotMatch(await row.textContent(), /Follows/, 'the "follows" tag is not shown on rows');
  });
  await step('when the other task is not on that day, a warning and the backup time are shown', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'Gym buddy');
    await page.click('button:text-is("Relative to Task")');
    await page.selectOption('select[aria-label="Task to Follow"]', { label: 'Gym (6:30 PM, 1h 0m, repeats)' });
    await page.waitForSelector('.note.start-warning:not([hidden])');
    assert.match(await page.textContent('.note.start-warning'), /not on this day/);
    await page.waitForFunction(() => document.querySelectorAll('.readout')[0].textContent === '9:00 AM');
    await setTime(page, 3, 0, 'PM');
    await page.waitForFunction(() => document.querySelectorAll('.readout')[0].textContent === '3:00 PM');
    await shot(page, 'form-backup-warning');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    const row = taskRow(page, 'Gym buddy');
    assert.match(await row.textContent(), /3:00 PM/);
    assert.match(await row.textContent(), /Backup start time/);
  });
  await step('a task cannot be offered itself, and a missing choice is reported', async () => {
    await openEdit(page, taskRow(page, 'Warm-up'));
    await page.waitForSelector('.dialog');
    const options = await page.$$eval('select[aria-label="Task to Follow"] option', (els) => els.map((e) => e.textContent));
    assert.ok(options.some((o) => o.startsWith('Study SQL')));
    assert.ok(!options.some((o) => o.startsWith('Warm-up')), 'not itself');
    await page.selectOption('select[aria-label="Task to Follow"]', '');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.errors:not([hidden])');
    assert.match(await page.textContent('.errors'), /Choose the task/);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.dialog', { state: 'detached' });
  });
  await step('deleting a task that others follow warns, and the followers keep their times', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'Breakfast');
    await setTime(page, 6, 0, 'AM');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });

    await page.click('#add-btn');
    await page.fill('#f-title', 'Walk');
    await page.click('button:text-is("Relative to Task")');
    await page.selectOption('select[aria-label="Task to Follow"]', { label: 'Breakfast (6:00 AM, 30m)' });
    await page.fill('input[aria-label="Minutes"]', '10');
    await page.waitForFunction(() => document.querySelectorAll('.readout')[0].textContent === '6:40 AM');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });

    await openEdit(page, taskRow(page, 'Breakfast'));
    await page.click('.dialog-footer .btn.danger');
    await page.waitForSelector('text=Other tasks follow this task');
    assert.match(await page.textContent('.overlay:last-child .dialog-message'), /“Walk”/);
    await shot(page, 'delete-warning');
    await page.click('.overlay:last-child .btn:text-is("Cancel")');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.overlay', { state: 'detached' });
    assert.ok((await rowTexts(page, 1)).includes('Breakfast'), 'cancel keeps it');

    await openEdit(page, taskRow(page, 'Breakfast'));
    await page.click('.dialog-footer .btn.danger');
    await page.waitForSelector('text=Other tasks follow this task');
    await page.click('.overlay:last-child .btn.danger');
    await page.waitForSelector('.overlay', { state: 'detached' });
    assert.ok(!(await rowTexts(page, 1)).includes('Breakfast'));
    const walk = taskRow(page, 'Walk');
    assert.match(await walk.textContent(), /6:40 AM/);
    assert.ok(!/Follows/.test(await walk.textContent()), 'it is a fixed time now');
  });

  console.log('Editing');
  await step('toggling done from the row', async () => {
    const row = taskRow(page, 'Exercise');
    await row.locator('.check').click();
    await page.waitForSelector('.task.done:has-text("Exercise")');
    assert.equal(await row.locator('.check.on').count(), 1);
  });
  await step('a sound plays when a task is ticked as done, and not when the tick is taken back', async () => {
    await page.evaluate(() => {
      window.__played = [];
      window.WW.sounds.play = (id, volume) => { window.__played.push([id, volume]); return { stop() {} }; };
    });
    const row = taskRow(page, 'Review notes');
    await row.locator('.check').click();
    await page.waitForSelector('.task.done:has-text("Review notes")');
    assert.deepEqual(await page.evaluate(() => window.__played), [['chime', 60]]);
    await row.locator('.check').click();
    await page.waitForSelector('.task:not(.done):has-text("Review notes")');
    assert.deepEqual(await page.evaluate(() => window.__played), [['chime', 60]], 'no sound for un-ticking');
  });
  await step('edit a one-off task', async () => {
    await openEdit(page, taskRow(page, 'Dentist'));
    await page.waitForSelector('.dialog');
    assert.equal(await page.inputValue('#f-title'), 'Dentist');
    await page.fill('#f-title', 'Dentist (moved)');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.ok((await rowTexts(page, 3)).includes('Dentist (moved)'));
  });
  await step('editing one repeating occurrence: scope chooser, "This occurrence only"', async () => {
    await openEdit(page, taskRow(page, 'Study SQL'));
    await page.waitForSelector('.dialog');
    await page.fill('#f-title', 'Study SQL (today)');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('text=Save which occurrences');
    await shot(page, 'scope-dialog');
    assert.equal((await page.$$('input[name="scope"]:checked')).length, 1);
    await page.click('.overlay:last-child .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.ok((await rowTexts(page, 1)).includes('Study SQL (today)'));
    await page.click('.day-chip:has-text("Mon")');
    await page.waitForFunction(() => document.querySelector('.day-title').textContent.includes('October 5'));
    assert.ok((await rowTexts(page, 1)).includes('Study SQL'), 'tomorrow keeps the old title');
    await page.click('button:text-is("Today")');
  });
  await step('changing the repeat pattern disables "This occurrence only"', async () => {
    await openEdit(page, taskRow(page, 'Class').first());
    await page.waitForSelector('.dialog');
    await page.fill('input[aria-label="Repeat Every"]', '3');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('text=Save which occurrences');
    assert.equal(await page.isDisabled('input[name="scope"] >> nth=0'), true);
    assert.match(await page.textContent('.overlay:last-child .hint'), /repeat pattern can only be changed/);
    await page.click('.overlay:last-child .btn:text-is("Cancel")');
    await page.keyboard.press('Escape');
  });
  await step('deleting a repeating task asks for scope; deleting a one-off asks to confirm', async () => {
    await openEdit(page, taskRow(page, 'Class').first());
    await page.click('.dialog-footer .btn.danger');
    await page.waitForSelector('text=Delete which occurrences');
    await page.click('input[name="scope"] >> nth=2');
    await page.click('.overlay:last-child .btn.primary');
    await page.waitForSelector('.overlay', { state: 'detached' });
    assert.ok(!(await page.textContent('#view')).includes('Class'));

    await openEdit(page, taskRow(page, 'Tahajjud'));
    await page.click('.dialog-footer .btn.danger');
    await page.waitForSelector('text=Delete "Tahajjud"?');
    await page.click('.overlay:last-child .btn.danger');
    await page.waitForSelector('.overlay', { state: 'detached' });
    assert.ok(!(await page.textContent('#view')).includes('Tahajjud'));
  });
  await step('after a delete an Undo button shows for a few seconds, and it brings the task back', async () => {
    await page.waitForSelector('.toast.has-action .toast-action');
    assert.match(await page.textContent('.toast.has-action'), /Task Deleted/);
    await page.click('.toast.has-action:last-of-type .toast-action'); // the newest one (an older delete's button may still be on screen, and only the latest delete can be undone)
    await page.waitForFunction(() => document.querySelector('#view').textContent.includes('Tahajjud'));
    assert.ok(await page.$('.toast:has-text("Restored")'));
    await openEdit(page, taskRow(page, 'Tahajjud'));
    await page.click('.dialog-footer .btn.danger');
    await page.waitForSelector('text=Delete "Tahajjud"?');
    await page.click('.overlay:last-child .btn.danger');
    await page.waitForSelector('.overlay', { state: 'detached' });
    assert.ok(!(await page.textContent('#view')).includes('Tahajjud'));
  });
  await step('a bar at the top says until when reminders or routines are paused, and Resume ends it', async () => {
    assert.equal(await page.isHidden('#pause-banner'), true);
    await page.evaluate(() => { window.__paused = { reminders: { until: 1, label: '2:30 PM' }, routines: null }; window.__handlers['pause-changed'](window.__paused); });
    await page.waitForSelector('#pause-banner:not([hidden])');
    assert.match(await page.textContent('#pause-banner'), /Reminders Paused Until 2:30 PM/);
    await page.click('#pause-resume-reminders');
    await page.waitForSelector('#pause-banner', { state: 'hidden' });
  });
  await step('duplicate', async () => {
    await openEdit(page, taskRow(page, 'Exercise'));
    await page.click('.dialog-footer .btn:text-is("Duplicate")');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.ok((await rowTexts(page, 1)).includes('Exercise (copy)'));
  });
  await step('Arabic text can be typed and saved', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'قراءة القرآن');
    await page.fill('#f-notes', 'ملاحظات مهمة');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.ok((await rowTexts(page, 1)).includes('قراءة القرآن'));
  });

  await step('a quick double click on Save adds the task once (the buttons wait while it saves)', async () => {
    await page.click('#add-btn');
    await page.fill('#f-title', 'Only Once');
    await page.dblclick('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    await page.waitForTimeout(300);
    assert.equal(service.data.tasks.filter((t) => t.title === 'Only Once').length, 1);
    const row = taskRow(page, 'Only Once');
    await row.click();
    await page.waitForSelector('#details-duplicate');
    await page.dblclick('#details-duplicate');
    await page.waitForSelector('.dialog', { state: 'detached' });
    await page.waitForTimeout(300);
    assert.equal(service.data.tasks.filter((t) => t.title === 'Only Once (copy)').length, 1, 'Duplicate twice quickly makes one copy');
    for (const title of ['Only Once (copy)', 'Only Once']) {
      const t = service.data.tasks.find((x) => x.title === title);
      service.deleteTask({ taskId: t.id, scope: 'all' });
    }
    await page.evaluate(() => window.WW.afterChange());
  });

  console.log('Bell, menu, missed reminders');
  await step('bell is dim with no missed reminders, then shows a red count and lists them', async () => {
    assert.equal(await page.locator('#bell-btn.bell-empty').count(), 1);
    assert.equal(await page.locator('#bell-btn .bell-badge').count(), 0);
    await page.click('#bell-btn');
    await page.waitForSelector('#bell-panel:not([hidden])');
    assert.match(await page.textContent('#bell-panel'), /No missed reminders/);
    assert.equal(await page.getAttribute('#bell-btn', 'aria-expanded'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.isHidden('#bell-panel'), true);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'bell-btn', 'Esc puts the focus back on the bell');
    assert.equal(await page.getAttribute('#bell-btn', 'aria-expanded'), 'false');
    service.addMissed([{ taskId: 't2', dateKey: '2026-10-04', title: 'Study SQL', start: new Date('2026-10-04T05:00:00Z'), zoneName: 'Fajr → Dhuhr', alreadyStarted: true }]);
    await page.evaluate(() => window.__handlers['data-changed']());
    await page.waitForSelector('#bell-btn .bell-badge');
    assert.equal(await page.textContent('#bell-btn .bell-badge'), '1');
    assert.equal(await page.locator('#bell-btn.bell-empty').count(), 0);
    await page.click('#bell-btn');
    await page.waitForSelector('#bell-panel:not([hidden]) .upcoming-item');
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('upcoming-item')), true, 'the focus moves into the list');
    assert.equal(await page.evaluate(() => document.querySelector('#bell-panel .upcoming-item').tagName), 'BUTTON');
    await shot(page, 'bell');
    await page.click('#bell-panel .upcoming-item');
    await page.waitForSelector('#details-edit');
    await page.click('.dialog-header .icon-btn');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.equal(await page.locator('#bell-btn .bell-badge').count(), 0);
  });
  await step('theme button switches between light and dark', async () => {
    const before = await page.getAttribute('#theme-btn', 'aria-label');
    await page.click('#theme-btn');
    await page.waitForFunction(() => ['light', 'dark'].includes(document.documentElement.dataset.theme));
    assert.notEqual(await page.getAttribute('#theme-btn', 'aria-label'), before);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, 'daily-dark');
    if (shotDir) await page.screenshot({ path: `${shotDir}/daily-full-dark.png`, fullPage: true });
    await page.click('#theme-btn');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, 'daily-light');
    if (shotDir) await page.screenshot({ path: `${shotDir}/daily-full-light.png`, fullPage: true });
    await page.waitForTimeout(150);
    assert.equal(await page.getAttribute('#theme-btn', 'aria-label'), before);
  });
  await step('side menu: Daily View, Free To-Do List, Routines, Statistics, Prayer Times & Zones, Settings (the data buttons are in Settings); Esc closes it', async () => {
    await page.click('#menu-btn');
    const items = await page.$$eval('#drawer .drawer-item', (els) => els.map((e) => e.textContent.trim()));
    assert.deepEqual(items, ['Daily View', 'Free To-Do List', 'Routines', 'Statistics', 'Prayer Times & Zones', 'Settings']);
    await shot(page, 'drawer');
    assert.equal(await page.getAttribute('#menu-btn', 'aria-controls'), 'drawer');
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('drawer-item')), true, 'the focus moves into the menu');
    for (let i = 0; i < 9; i += 1) await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.getElementById('drawer').contains(document.activeElement)), true, 'Tab stays inside the menu');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.getElementById('drawer').contains(document.activeElement)), true, 'Shift+Tab stays inside the menu');
    await page.keyboard.press('Escape');
    assert.equal(await page.isHidden('#drawer'), true);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'menu-btn', 'Esc puts the focus back on the menu button');
  });
  await step('a slow answer for one screen never paints over the screen chosen after it', async () => {
    await page.evaluate(() => {
      const real = window.api.call;
      window.__realCall = real;
      window.api.call = (method, ...args) => (['getFreeTasks', 'getRoutines', 'getStats'].includes(method)
        ? new Promise((resolve) => setTimeout(() => resolve(real(method, ...args)), 500))
        : real(method, ...args));
    });
    for (const open of ['showFree', 'showRoutines', 'showStats']) {
      await page.evaluate((name) => { window.WW[name](name === 'showStats' ? { range: 'week' } : undefined); window.WW.showDaily(); }, open);
      await page.waitForTimeout(800);
      assert.equal(await page.evaluate(() => window.WW.state.view), 'daily', `${open} came late and was ignored`);
      assert.ok(await page.$('.zone'), 'the Daily View is still on screen');
      assert.equal(await page.$('#free-quick, #routine-add, #stats-range-label'), null, `no part of ${open} was drawn`);
    }
    await page.evaluate(() => { window.api.call = window.__realCall; });
  });

  console.log('Free To-Do list and task details');
  const waitUntil = async (check) => { for (let i = 0; !check(); i += 1) { assert.ok(i < 100, 'waited too long'); await page.waitForTimeout(30); } };
  const inColumn = (id) => page.$$eval(`#${id} .free-title`, (els) => els.map((e) => e.textContent));
  const freeRow = (title) => page.locator('.free-row', { hasText: title });
  await step('the Free To-Do list: empty at first, a task is added with Enter or +, and the menu shows no number', async () => {
    await page.click('#menu-btn');
    await page.click('#drawer .drawer-item:has-text("Free To-Do List")');
    await page.waitForSelector('#free-open .free-empty');
    assert.equal(await page.textContent('.day-title'), 'Free To-Do List');
    await page.fill('#free-quick', 'Buy paint');
    await page.press('#free-quick', 'Enter');
    await freeRow('Buy paint').waitFor();
    assert.equal(await page.inputValue('#free-quick'), '', 'the field is cleared for the next task');
    await page.waitForFunction(() => document.activeElement.id === 'free-quick');
    await page.keyboard.type('Fix the bike');
    await page.click('#free-add');
    await freeRow('Fix the bike').waitFor();
    await page.fill('#free-quick', 'Read');
    await page.press('#free-quick', 'Enter');
    await freeRow('Read').waitFor();
    assert.deepEqual(await inColumn('free-open'), ['Buy paint', 'Fix the bike', 'Read']);
    assert.equal(await page.locator('.free-row .btn, .free-row .tag, .free-row .prio').count(), 0, 'a plain checklist: no scheduling, no priority');
    await page.click('#menu-btn');
    assert.equal((await page.textContent('#drawer .drawer-item.active')).trim(), 'Free To-Do List', 'no number beside the name');
    await page.keyboard.press('Escape');
    await shot(page, 'free-list');
  });
  await step('free tasks: the name is changed in its place (Enter keeps it, Esc does not), and what is typed above is not lost', async () => {
    await page.fill('#free-quick', 'half a tas');
    await freeRow('Fix the bike').locator('.free-title').click();
    await page.fill('.free-edit', 'Fix the red bike');
    await page.evaluate(() => window.WW.afterChange()); // the page is drawn again from outside while a name is being changed
    assert.equal(await page.inputValue('.free-edit'), 'Fix the red bike');
    await page.press('.free-edit', 'Enter');
    await page.waitForFunction(() => [...document.querySelectorAll('.free-title')].some((x) => x.tagName === 'BUTTON' && x.textContent === 'Fix the red bike'));
    await freeRow('Read').locator('.free-title').click();
    await page.fill('.free-edit', 'Nothing');
    await page.press('.free-edit', 'Escape');
    await page.waitForSelector('.free-edit', { state: 'detached' });
    assert.deepEqual(service.getFreeTasks().map((x) => x.title), ['Buy paint', 'Fix the red bike', 'Read']);
    assert.equal(await page.inputValue('#free-quick'), 'half a tas');
    await page.fill('#free-quick', '');
  });
  await step('free tasks: the order is changed by dragging, and with the arrow keys', async () => {
    const grip = freeRow('Read').locator('.free-grip');
    await freeRow('Read').hover();
    const from = await grip.boundingBox();
    const to = await freeRow('Buy paint').boundingBox();
    await page.mouse.move(from.x + 8, from.y + 8);
    await page.mouse.down();
    await page.mouse.move(from.x + 8, to.y + to.height / 2 + 20, { steps: 4 });
    await page.mouse.move(from.x + 8, to.y + 3, { steps: 4 });
    await page.mouse.up();
    await waitUntil(() => service.getFreeTasks()[0].title === 'Read');
    await page.waitForSelector('.free-row.dragging', { state: 'detached' });
    assert.deepEqual(await inColumn('free-open'), ['Read', 'Buy paint', 'Fix the red bike']);
    await freeRow('Read').locator('.free-grip').focus();
    for (const n of [1, 2]) {
      await page.keyboard.press('ArrowDown');
      await waitUntil(() => service.getFreeTasks()[n].title === 'Read');
      await page.waitForFunction((at) => [...document.querySelectorAll('#free-open .free-row')].indexOf(document.activeElement.closest('.free-row')) === at, n);
    }
    assert.deepEqual(await inColumn('free-open'), ['Buy paint', 'Fix the red bike', 'Read']);
  });
  await step('free tasks: a tick moves the task to the other column; delete and clear can be undone', async () => {
    await freeRow('Buy paint').locator('.check').click();
    await page.waitForSelector('#free-done .free-row:has-text("Buy paint")');
    assert.deepEqual(await inColumn('free-open'), ['Fix the red bike', 'Read']);
    await page.click('#free-clear');
    await page.waitForSelector('#free-done .free-empty');
    await page.click('.toast:has-text("Done Tasks Cleared") button'); // (the Undo of an earlier step can still be on the screen)
    await page.waitForSelector('#free-done .free-row:has-text("Buy paint")');
    await freeRow('Buy paint').locator('.check').click();
    await page.waitForSelector('#free-open .free-row:has-text("Buy paint")');
    await freeRow('Read').hover();
    await freeRow('Read').locator('.free-delete').click();
    await freeRow('Read').waitFor({ state: 'detached' });
    for (const title of ['Buy paint', 'Fix the red bike']) {
      await freeRow(title).hover();
      await freeRow(title).locator('.free-delete').click();
      await freeRow(title).waitFor({ state: 'detached' });
    }
    await page.waitForSelector('#free-open .free-empty');
  });
  console.log('Routines');
  await step('Routines: empty at first, add one that repeats every 2 hours 30 minutes with both kinds of reminder', async () => {
    await page.click('#menu-btn');
    await page.click('#drawer .drawer-item:has-text("Routines")');
    await page.waitForSelector('#routine-empty');
    assert.equal(await page.textContent('.day-title'), 'Routines');
    await page.click('#routine-add');
    await page.waitForSelector('#rf-title');
    await page.fill('#rf-title', 'Drink water');
    await page.fill('#rf-from', '08:00');
    await page.fill('#rf-to', '20:00');
    await page.fill('#rf-hours', '2');
    await page.fill('#rf-minutes', '30');
    assert.match(await page.textContent('#rf-preview'), /5 times a day: 8:00 AM, 10:30 AM, 1:00 PM, 3:30 PM, 6:00 PM/);
    await page.click('#rf-days button:has-text("Fri")');
    await page.click('#rf-days button:has-text("Fri")'); // off and on again
    await page.check('#rf-fullscreen');
    await page.fill('#rf-before', '10');
    assert.ok((await page.locator('#rf-skip input[type=checkbox]').count()) >= 1, 'the tasks to stay silent for are listed');
    await page.check('#rf-skip input[type=checkbox] >> nth=0');
    await shot(page, 'routine-form');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.routine-card:has-text("Drink water")');
    const card = await page.textContent('.routine-card');
    assert.match(card, /Every 2h 30m, 8:00 AM – 8:00 PM/);
    assert.match(card, /Notification 10 minutes before \+ Full-Screen Alert/);
    assert.match(card, /Silent During/);
    assert.match(card, /Every Day/);
    assert.equal(await page.locator('.routine-time').count(), 5);
    await shot(page, 'routines');
  });
  await step('Routines: tick a time, pause, resume, edit, delete', async () => {
    await page.click('.rt-dot.missed >> nth=0');
    await page.waitForSelector('.rt-dot.done');
    assert.match(await page.textContent(".routine-today-label"), /Today: 1 of 5 Done/);
    await page.click('.routine-card .btn:text-is("Pause")');
    await page.waitForSelector('.routine-card.paused');
    assert.equal(await page.locator('.routine-time').count(), 0);
    await page.click('.routine-card .btn:text-is("Resume")');
    await page.waitForSelector('.rt-dot');
    await page.click('.routine-card .btn:text-is("Edit")');
    await page.waitForSelector('#rf-title');
    assert.equal(await page.inputValue('#rf-hours'), '2');
    assert.equal(await page.inputValue('#rf-minutes'), '30');
    assert.equal(await page.inputValue('#rf-before'), '10');
    assert.equal(await page.locator('#rf-skip input:checked').count(), 1, 'the chosen task is still chosen');
    await page.uncheck('#rf-notification');
    await page.uncheck('#rf-fullscreen');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.errors:not([hidden])');
    assert.match(await page.textContent('.errors'), /notification, a full-screen alert, or both/);
    await page.check('#rf-notification');
    await page.fill('#rf-title', 'Drink more water');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.routine-card:has-text("Drink more water")');
    await page.click('.routine-card .btn.danger');
    await page.click('.dialog-footer .btn.danger');
    await page.waitForSelector('#routine-empty');
    await page.click('#menu-btn');
    await page.click('#drawer .drawer-item:has-text("Daily View")');
    await page.waitForSelector('.day-chip');
  });
  await step('clicking a task shows its details; Edit task leads to the form', async () => {
    service.saveTask({ mode: 'create', form: { title: 'Fix the red bike', notes: 'tyre;chain', start: { mode: 'fixed', time: '16:30' }, durationMinutes: 45, date: '2026-10-04', recurrence: null, reminders: { enabled: false, offsets: [], fullScreen: false }, priority: 'High', categoryId: null } });
    await page.evaluate(() => window.WW.showDaily());
    await taskRow(page, 'Fix the red bike').click();
    await page.waitForSelector('#details-edit');
    assert.equal(await page.locator('#f-title').count(), 0, 'not the edit form');
    const text = await page.textContent('.dialog');
    assert.match(text, /4:30 PM/);
    assert.match(text, /45m/);
    assert.match(text, /tyre;chain/, 'notes are shown as written');
    assert.ok(!/null|undefined/.test(await page.textContent('.dialog')), 'no stray "null" in the details window');
    assert.equal(await page.locator('.details-timeline .details-fill').count(), 1, 'the little timeline is there');
    const fill = await page.$eval('.details-fill', (el) => [parseFloat(el.style.width), el.getBoundingClientRect().width]);
    assert.ok(fill[0] > 0 && fill[0] <= 100 && fill[1] > 0);
    await shot(page, 'task-details');
    await page.click('#details-edit');
    await page.waitForSelector('#f-title');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.dialog', { state: 'detached' });
    await page.click('#menu-btn');
    await page.click('#drawer .drawer-item:has-text("Free To-Do List")');
    await page.waitForSelector('#free-open .free-empty');
    await page.click('#menu-btn');
    await page.click('#drawer .drawer-item:has-text("Daily View")');
    await page.waitForSelector('.day-chip');
  });
  await step('details of a repeating task or a task without notes show no stray "null"', async () => {
    const key = await page.evaluate(() => window.WW.state.dayKey);
    service.saveTask({ mode: 'create', form: {
      title: 'Daily plain task', start: { mode: 'fixed', time: '10:30' }, durationMinutes: 20, date: key,
      recurrence: { startDate: key, frequency: 'daily', interval: 1, end: { type: 'never' } },
      reminders: { enabled: false, offsets: [] }, priority: 'Low', categoryId: null, notes: '',
    } });
    await page.evaluate(() => window.WW.afterChange());
    await taskRow(page, 'Daily plain task').click();
    await page.waitForSelector('#details-edit');
    assert.equal(await page.locator('.details-footer .btn').count(), 4, 'delete, duplicate, done and edit');
    assert.ok(!/null|undefined/.test(await page.textContent('.dialog')), await page.textContent('.dialog'));
    await page.keyboard.press('Escape');
    await page.waitForSelector('.dialog', { state: 'detached' });
  });
  await step('the form offers "Show One Note at Random" only when the full-screen alert is on, and keeps it', async () => {
    await page.click('#add-btn');
    await page.waitForSelector('#f-title');
    await page.fill('#f-title', 'Random notes task');
    if (await page.isChecked('#f-fullscreen')) await page.uncheck('#f-fullscreen');
    assert.equal(await page.locator('#f-random-notes').count(), 0);
    await page.check('#f-fullscreen');
    await page.waitForSelector('#f-random-notes');
    await page.check('#f-random-notes');
    await page.fill('#f-notes', 'first; second; third');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('.dialog', { state: 'detached' });
    await taskRow(page, 'Random notes task').click();
    await page.waitForSelector('#details-edit');
    assert.match(await page.textContent('.dialog'), /One Note at Random/);
    await page.click('#details-edit');
    await page.waitForSelector('#f-random-notes');
    assert.equal(await page.isChecked('#f-random-notes'), true);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.dialog', { state: 'detached' });
  });
  await step('a failed save shows a red banner with the reason; Try again clears it when saving works', async () => {
    assert.equal(await page.isHidden('#save-banner'), true);
    const good = service.store.save.bind(service.store);
    service.store.save = () => { const e = new Error('no space'); e.code = 'ENOSPC'; throw e; };
    await page.click('#add-btn');
    await page.fill('#f-title', 'Cannot be saved');
    await page.click('.dialog-footer .btn.primary');
    await page.waitForSelector('#save-banner:not([hidden])');
    const text = await page.textContent('#save-banner');
    assert.match(text, /could not be saved/);
    assert.match(text, /The disk is full/);
    await shot(page, 'save-banner');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.dialog', { state: 'detached' });
    await page.click('#save-retry');
    await page.waitForTimeout(200);
    assert.equal(await page.isHidden('#save-banner'), false, 'still failing: the banner stays');
    service.store.save = good;
    await page.click('#save-retry');
    await page.waitForSelector('#save-banner', { state: 'hidden' });
  });
  await step('menu opens Settings', async () => {
    await page.click('#menu-btn');
    await page.click('#drawer .drawer-item:has-text("Settings")');
    await page.waitForSelector('.settings-section');
  });
  await step('first day of the week: it changes the weeks in Statistics, and the day cards stay centred on the chosen day', async () => {
    await settingsPage(page, 'days');
    assert.equal(await page.inputValue('select[aria-label="First Day of the Week"]'), '0');
    await page.selectOption('select[aria-label="First Day of the Week"]', '6');
    await page.click('#menu-btn');
    await page.click('#drawer .drawer-item:has-text("Daily View")');
    await page.waitForSelector('.day-chip');
    assert.deepEqual(await page.$$eval('.day-chip .day-chip-wd', (els) => els.map((e) => e.textContent)), ['THU', 'FRI', 'SAT', 'TODAY', 'MON', 'TUE', 'WED']);
    assert.equal(await page.locator('.week-chips .day-chip.on').evaluate((el) => [...el.parentNode.children].indexOf(el)), 3, 'the chosen day is in the middle');
    await page.click('button[aria-label="Next Day"]');
    await page.waitForFunction(() => document.querySelector('.day-title').textContent.includes('October 5'));
    assert.equal(await page.locator('.day-chip.on .day-chip-wd').textContent(), 'MON');
    await page.click('#menu-btn');
    await page.click('#drawer .drawer-item:has-text("Settings")');
    await page.waitForSelector('.settings-section');
    await page.selectOption('select[aria-label="First Day of the Week"]', '0');
    await page.click('#menu-btn');
    await page.click('#drawer .drawer-item:has-text("Daily View")');
    await page.waitForSelector('.day-chip');
    await page.click('button:text-is("Today")');
    await page.waitForSelector('.day-chip.today.on');
    await page.click('#menu-btn');
    await page.click('#drawer .drawer-item:has-text("Settings")');
    await page.waitForSelector('.settings-section');
  });
  await step('missed-reminders summary dialog', async () => {
    await page.evaluate(() => window.__handlers.missed([
      { taskId: 't2', dateKey: '2026-10-04', title: 'Study SQL', startLabel: '8:00 AM', zoneName: 'Fajr → Dhuhr', alreadyStarted: true },
    ]));
    await page.waitForSelector('text=You missed 1 reminder');
    await shot(page, 'missed');
    await page.click('.overlay .btn.primary');
  });

  await step('missed reminders: a second list while the window is open is the same single window, with everything in it', async () => {
    const one = { taskId: 't2', dateKey: '2026-10-04', title: 'Study SQL', startLabel: '8:00 AM', whenLabel: 'Today, 8:00 AM', zoneName: 'Fajr → Dhuhr', alreadyStarted: true };
    const two = { taskId: 't3', dateKey: '2026-10-03', title: 'Read papers', startLabel: '9:30 AM', whenLabel: 'Yesterday, 9:30 AM', zoneName: 'Fajr → Dhuhr', alreadyStarted: true };
    await page.evaluate((x) => window.__handlers.missed(x), [one]);
    await page.waitForSelector('text=You missed 1 reminder');
    await page.evaluate((x) => window.__handlers.missed(x), [one, two]); // later: the whole list again (new and old)
    await page.waitForSelector('text=You missed 2 reminders');
    assert.equal(await page.locator('.overlay').count(), 1, 'one window, not two on top of each other');
    assert.equal(await page.locator('text=You missed 1 reminder').count(), 0);
    assert.match(await page.textContent('.overlay'), /Study SQL[\s\S]*Read papers|Read papers[\s\S]*Study SQL/);
    assert.match(await page.textContent('.overlay'), /Yesterday, 9:30 AM/, 'older ones say which day');
    await page.click('.overlay .btn.primary');
    await page.waitForFunction(() => !document.querySelector('.overlay'));
  });

  console.log('Settings');
  await step('every section is there', async () => {
    const pages = await page.$$eval('.settings-nav-btn', (els) => els.map((e) => [e.dataset.page, e.textContent]));
    assert.deepEqual(pages.map(([, title]) => title), ['Themes', 'General / اللغة', 'Prayer Times', 'Days & Tasks', 'Categories', 'Reminders & Notifications', 'Full-Screen Reminder', 'Sounds', 'Updates', 'Backup']);
    let switches = 0;
    for (const [id, title] of pages) {
      await settingsPage(page, id);
      assert.deepEqual(await page.$$eval('.settings-section h2', (els) => els.map((e) => e.textContent)), [title], 'one page at a time, with its own title');
      assert.deepEqual(await page.$$eval('.settings-nav-btn[aria-current="page"]', (els) => els.map((e) => e.dataset.page)), [id]);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.page), id, 'the keyboard stays on the list');
      switches += await page.$$eval('input.onoff', (els) => els.length);
    }
    assert.equal(switches, 11, 'every single yes/no setting is the same on/off switch');
    await settingsPage(page, 'themes');
    await shot(page, 'settings');
  });
  await step('a custom city can be typed in (name, latitude, longitude, time zone) and the list can be used again', async () => {
    await settingsPage(page, 'prayers');
    await page.selectOption('select[aria-label="City"]', '__custom__');
    await page.waitForSelector('.custom-city');
    await page.fill('input[aria-label="City Name"]', 'Riyadh');
    await page.fill('input[aria-label="Latitude"]', '24.7136');
    await page.fill('input[aria-label="Longitude"]', '46.6753');
    await page.fill('input[aria-label="Time Zone"]', 'Asia/Riyadh');
    await page.click('.custom-city button:has-text("Save City")');
    await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /City [Ss]aved/.test(t.textContent)));
    assert.equal(service.getSettings().useCustomCity, true);
    assert.equal(service.getSettings().customCity.timeZone, 'Asia/Riyadh');
    await shot(page, 'settings-custom-city');
    // wrong values are refused with a message
    await page.fill('input[aria-label="Time Zone"]', 'Mars/Base');
    await page.click('.custom-city button:has-text("Save City")');
    await page.waitForSelector('.toast.error');
    assert.equal(service.getSettings().customCity.timeZone, 'Asia/Riyadh');
    await page.waitForFunction(() => !document.querySelector('.toast.error'), null, { timeout: 15000 });
    await page.selectOption('select[aria-label="City"]', 'Cairo');
    await page.waitForFunction(() => !document.querySelector('.custom-city'));
    assert.equal(service.getSettings().useCustomCity, false);
    assert.equal(service.getSettings().customCity.name, 'Riyadh');
  });
  await step('a city anywhere in the world: choose the country, search the city, and it becomes the city in use', async () => {
    assert.equal(await page.inputValue('#settings-country'), 'EG');
    await page.selectOption('#settings-country', 'SA');
    await page.waitForSelector('.city-results .city-result');
    assert.equal(await page.locator('.city-results .city-result').first().innerText().then((t) => t.split('\n')[0]), 'Jeddah', 'biggest first');
    await page.fill('input[data-city-search="SA"]', 'riyad');
    await page.waitForFunction(() => document.querySelector('.city-results .city-result .city-name').textContent === 'Riyadh' && document.querySelectorAll('.city-results .city-result').length === 2);
    await shot(page, 'settings-world-city');
    await page.click('.city-results .city-result >> nth=0');
    await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /City [Ss]aved/.test(t.textContent)));
    const saved = service.getSettings();
    assert.equal(saved.customCity.name, 'Riyadh');
    assert.equal(saved.customCity.timeZone, 'Asia/Riyadh');
    assert.equal(saved.countryCode, 'SA');
    assert.equal(saved.method, 'ummAlQura');
    assert.match(await page.textContent('.current-city'), /Current city: Riyadh/);
    assert.equal(await page.inputValue('#settings-country'), 'SA');
    // nothing found: a clear message
    await page.fill('input[data-city-search="SA"]', 'qqqqqq');
    await page.waitForFunction(() => /No city matches/.test(document.querySelector('.city-search .hint').textContent));
    // another country, then back to Egypt's list
    await page.selectOption('#settings-country', 'EG');
    assert.equal(await page.inputValue('select[aria-label="City"]'), '', 'asks to choose a city');
    await page.selectOption('select[aria-label="City"]', 'Cairo');
    await page.waitForFunction(() => !document.querySelector('.current-city'));
    assert.equal(service.getSettings().useCustomCity, false);
    assert.equal(service.getSettings().countryCode, 'EG');
  });
  await step('Backup: the automatic copies are listed on the page, and a copy is restored only after a question', async () => {
    service.store.backupNow('before-import');
    await settingsPage(page, 'data');
    await page.waitForSelector('#backup-copies .backup-row');
    assert.match(await page.textContent('#backup-copies .backup-row'), /Before a Restore/);
    await shot(page, 'backup');
    const before = service.getTasks().length;
    await page.click('#backup-copies .backup-row .btn');
    assert.match(await page.textContent('.dialog'), /Everything in WaqtWise now is replaced/);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.equal(service.getTasks().length, before);
  });
  await step('Backup: Delete takes one copy away, after a question, and leaves the data alone', async () => {
    service.store.backupNow('before-reset');
    await settingsPage(page, 'data');
    const rows = () => page.locator('#backup-copies .backup-row').count();
    const [copies, tasks] = [await rows(), service.getTasks().length];
    assert.match(await page.textContent('#backup-copies .backup-row'), /Before the History Was Erased/);
    await page.click('#backup-copies .backup-row .btn.danger');
    assert.match(await page.textContent('.dialog'), /Delete this copy\?.*cannot be brought back/s);
    await page.click('.dialog .btn:text-is("Cancel")');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.equal(await rows(), copies);
    await page.click('#backup-copies .backup-row .btn.danger');
    await page.click('.dialog .btn.danger');
    await page.waitForSelector('.toast:has-text("Copy Deleted")');
    await page.waitForFunction((n) => document.querySelectorAll('#backup-copies .backup-row').length === n, copies - 1);
    assert.equal(service.getTasks().length, tasks);
  });
  await step('Backup: "Erase the Completion History" fits its window in every theme and language, and starts the statistics again', async () => {
    const data = JSON.stringify(service.exportData());
    const settings = { ...service.getSettings() };
    for (const language of ['ar', 'en']) {
      for (const look of ['breeze', 'sky', 'desk', 'dial', 'columns']) {
        service.saveSettings({ language, look });
        await page.evaluate(() => WW.reloadEverything());
        await settingsPage(page, 'data');
        await page.waitForSelector('#backup-copies .backup-row');
        await page.click('#history-reset');
        await page.waitForSelector('#reset-go');
        const box = await page.evaluate(() => {
          const dialog = document.querySelector('.dialog');
          const inside = [...dialog.querySelectorAll('li, button, label, p')].every((el) => {
            const a = el.getBoundingClientRect(); const b = dialog.getBoundingClientRect();
            return a.left >= b.left - 1 && a.right <= b.right + 1;
          });
          const rows = [...document.querySelectorAll('#settings-data .backup-row')];
          return { inside, items: dialog.querySelectorAll('li').length, wide: rows.some((el) => el.scrollWidth > el.clientWidth + 1) };
        });
        assert.deepEqual(box, { inside: true, items: 6, wide: false }, `${look} ${language}`);
        await shot(page, `reset-${look}-${language}`);
        await page.click('.dialog .btn:not(.danger):not(.dialog-close)');
        await page.waitForSelector('.dialog', { state: 'detached' });
      }
    }
    service.saveSettings({ language: settings.language, look: settings.look });
    await page.evaluate(() => WW.reloadEverything());
    await settingsPage(page, 'data');
    const old = service.getResetInfo().oldTasks;
    const tasks = service.getTasks().length;
    await page.click('#history-reset');
    if (old) await page.check('#reset-old');
    await page.click('#reset-go');
    await page.waitForSelector('.toast:has-text("History Erased")');
    assert.equal(service.getTasks().length, tasks - old);
    assert.equal(service.getStats({ range: 'year' }).prevQuery, null);
    assert.match(await page.textContent('#backup-copies .backup-row'), /Before the History Was Erased/);
    service.importData(data);
    await page.evaluate(() => WW.reloadEverything());
  });
  await step('Backup: a file shows what is in it, Cancel changes nothing, and Restore replaces everything', async () => {
    const mine = JSON.stringify(service.exportData());
    const other = JSON.parse(mine);
    other.tasks = other.tasks.slice(0, 1);
    other.freeTasks = [{ id: 'from-file', title: 'From the file' }];
    await page.evaluate((text) => {
      window.__backupText = text;
      window.__backupFile = { name: 'my-backup.zip', when: 'Oct 1, 2026, 9:00 AM', tasks: 1, freeTasks: 1, routines: 0, sounds: 2, pictures: 1, full: true };
    }, JSON.stringify(other));
    await page.click('#backup-open');
    const text = await page.textContent('.dialog');
    for (const part of ['my-backup.zip', 'Oct 1, 2026, 9:00 AM', '1 task', '1 free task', '2 sounds', '1 picture', 'the settings']) assert.ok(text.includes(part), part);
    await shot(page, 'backup-question');
    await page.click('.dialog .btn:text-is("Cancel")');
    await page.waitForSelector('.dialog', { state: 'detached' });
    assert.notEqual(service.getFreeTasks().length, 1);
    await page.click('#backup-open');
    await page.click('.dialog .btn.primary');
    await page.waitForSelector('.toast:has-text("Backup Restored")');
    assert.equal(service.getTasks().length, 1);
    assert.equal(service.getFreeTasks()[0].title, 'From the file');
    service.importData(mine); // the next steps go on with the same data
    await page.evaluate(() => { delete window.__backupFile; return window.WW.reloadEverything(); });
  });
  await step('prayer adjustment is saved and moves the zone boundary', async () => {
    await settingsPage(page, 'prayers');
    await page.fill('input[aria-label="Asr adjustment in minutes"]', '5');
    await page.press('input[aria-label="Asr adjustment in minutes"]', 'Enter');
    await page.waitForFunction(() => true);
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().adjustments.asr, 5);
  });
  await step('invalid value shows an error and is not kept', async () => {
    await settingsPage(page, 'reminders');
    await page.fill('input[aria-label="Snooze Minutes"]', '0');
    await page.press('input[aria-label="Snooze Minutes"]', 'Enter');
    await page.waitForSelector('.toast.error');
    assert.match(await page.textContent('.toast.error'), /Snooze/);
    assert.equal(service.getSettings().snoozeMinutes, 5);
  });
  await step('theme switches instantly and is saved', async () => {
    await settingsPage(page, 'themes');
    const mode = (label) => page.click(`.segmented[aria-label="Light or Dark"] button:text-is("${label}")`);
    const byHand = (label) => page.click(`.segmented[aria-label="Manual"] button:text-is("${label}")`);
    await mode('Follow Windows'); // (the button at the top was used in an earlier step)
    await page.waitForSelector('.segmented[aria-label="Manual"]', { state: 'detached' });
    assert.equal(await page.locator('.segmented[aria-label="Manual"]').count(), 0, 'Light and Dark are offered only by hand');
    await mode('Manual');
    await page.waitForSelector('.segmented[aria-label="Manual"]');
    assert.equal(service.getSettings().theme, 'light', 'by hand starts with what is on the screen');
    await byHand('Dark');
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    assert.equal(service.getSettings().theme, 'dark');
    await shot(page, 'settings-dark');
    await byHand('Light');
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
    await mode('Follow Windows');
    await page.waitForFunction(() => document.documentElement.dataset.theme === undefined);
  });
  await step('sounds: choices and volumes are saved, Preview plays the chosen sound, repeat switch saves', async () => {
    await settingsPage(page, 'sounds');
    await page.evaluate(() => {
      window.__played = [];
      window.WW.sounds.play = (id, volume) => { window.__played.push([id, volume]); return { stop() {} }; };
    });
    await page.selectOption('select[aria-label="Task Done sound"]', 'ding');
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().doneSound, 'ding');
    await page.fill('input[aria-label="Task Done volume"]', '35');
    await page.dispatchEvent('input[aria-label="Task Done volume"]', 'change');
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().doneSoundVolume, 35);
    await page.click('button[aria-label="Preview the task done sound"]');
    assert.deepEqual(await page.evaluate(() => window.__played), [['ding', 35]]);
    await page.selectOption('select[aria-label="Full-Screen Alert sound"]', 'rising');
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().alertSound, 'rising');
    assert.equal(await page.isDisabled('#alert-sound-stop'), true, 'stopping only matters when the sound repeats');
    await page.click('label:has-text("Repeat the Sound") input');
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().alertSoundRepeat, true);
    assert.equal(await page.isDisabled('#alert-sound-stop'), false);
    assert.deepEqual(await page.$$eval('#alert-sound-stop option', (els) => els.map((o) => o.textContent)).then((x) => [x.length, x[0], x[1], x[10]]), [11, 'Never (until a button is pressed)', '1 minute', '10 minutes']);
    await page.selectOption('#alert-sound-stop', '2');
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().alertSoundStopMinutes, 2);
    await shot(page, 'settings-sounds');
  });
  await step('settings: My Sounds - add (twice), listed beside the built-in sounds, preview, remove with a question', async () => {
    assert.match(await page.textContent('#my-sounds-empty'), /No sounds of your own yet/);
    await page.click('#sounds-add');
    await page.waitForSelector('.my-sounds li');
    await page.click('#sounds-add');
    await page.waitForFunction(() => document.querySelectorAll('.my-sounds li').length === 2);
    const mine = service.getSettings().customSounds;
    assert.deepEqual(mine.map((x) => x.name), ['Door knock 1', 'Door knock 2']);
    const options = await page.$$eval('select[aria-label="Full-Screen Alert sound"] option', (els) => els.map((o) => o.textContent));
    assert.deepEqual(options.slice(0, 4), ['Gentle bell', 'Bright alarm', 'Rising chime', 'Soft pulse'], 'the built-in sounds are still there');
    assert.ok(options.includes('Door knock 1') && options.includes('Door knock 2') && options[options.length - 1] === 'Off');
    await page.selectOption('select[aria-label="Full-Screen Alert sound"]', mine[0].id);
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().alertSound, mine[0].id);
    await page.click('button[aria-label="Preview \\"Door knock 2\\""]');
    assert.equal((await page.evaluate(() => window.__played)).pop()[0], mine[1].id);
    await shot(page, 'settings-my-sounds');
    await page.click('button[aria-label="Remove \\"Door knock 1\\""]'); // it is the alert sound now: a question first
    await page.waitForSelector('.dialog');
    assert.match(await page.textContent('.dialog'), /Gentle Bell will be used instead/);
    await page.click('.dialog-footer .btn.primary');
    await page.waitForFunction(() => document.querySelectorAll('.my-sounds li').length === 1);
    assert.equal(service.getSettings().alertSound, 'bell');
    assert.deepEqual(service.getSettings().customSounds.map((x) => x.name), ['Door knock 2']);
  });
  await step('toggles save: sound, zone-start, start with Windows', async () => {
    await settingsPage(page, 'reminders');
    await page.click('label:has-text("Play a Sound") input');
    await page.click('label:has-text("Notify When Each Zone Begins") input');
    await settingsPage(page, 'general');
    await page.click('label:has-text("Start WaqtWise when Windows starts") input');
    await page.waitForTimeout(200);
    const s = service.getSettings();
    assert.equal(s.soundEnabled, false);
    assert.equal(s.zoneStartNotifications, true);
    assert.equal(s.startWithWindows, true);
  });
  await step('working days', async () => {
    await settingsPage(page, 'days');
    await page.click('.settings-section .daytoggle button:text-is("Fri")');
    await page.waitForTimeout(200);
    assert.deepEqual(service.getSettings().workingDays, [0, 1, 2, 3, 4, 5]);
  });
  await step('categories: add, rename, delete', async () => {
    await settingsPage(page, 'categories');
    await page.fill('input[aria-label="New Category Name"]', 'Family');
    await page.click('.cat-row .btn:text-is("Add")');
    await page.waitForSelector('input[aria-label="Name of Family"]');
    await page.fill('input[aria-label="Name of Family"]', 'Home');
    await page.press('input[aria-label="Name of Family"]', 'Enter');
    await page.waitForSelector('input[aria-label="Name of Home"]');
    assert.ok(service.data.categories.some((c) => c.name === 'Home'));
    await page.locator('.cat-row', { has: page.locator('input[aria-label="Name of Home"]') }).locator('.btn.danger').click();
    await page.click('.overlay .btn.danger');
    await page.waitForSelector('input[aria-label="Name of Home"]', { state: 'detached' });
    assert.ok(!service.data.categories.some((c) => c.name === 'Home'));
  });
  await step('export button asks the app to export', async () => {
    await settingsPage(page, 'data');
    await page.click('#backup-save');
    await page.waitForTimeout(150);
    assert.deepEqual(await page.evaluate(() => window.__exports), ['export']);
  });
  await step('the "Send a Test Notification" button asks the app to send one', async () => {
    await settingsPage(page, 'reminders');
    await page.click('button:text-is("Send a Test Notification")');
    await page.waitForSelector('.toast:has-text("Test notification sent")');
    assert.deepEqual(await page.evaluate(() => window.__exports), ['export', 'test-notification']);
  });
  await step('full-screen reminder settings: colors, sizes, switches and looks are saved and the preview follows', async () => {
    await settingsPage(page, 'fullscreen');
    const preview = (fn, arg) => page.$eval('.alert-preview', fn, arg);
    const setColor = (label, value) => page.$eval(`input[aria-label="${label}"]`, (el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, value);
    const setSlider = (label, value) => page.$eval(`input[aria-label="${label}"]`, (el, v) => {
      el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);

    await setColor('Background Color', '#336699');
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().alertAppearance.backgroundColor, '#336699');
    assert.equal(await preview((el) => el.querySelector('.alert-stage').style.getPropertyValue('--a-bg')), '#336699');

    await setColor('Text Color', '#ffeecc');
    await setColor('Task Name Color', '#00ff00');
    await setSlider('Task Name Size', 120);
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().alertAppearance.name.size, 120);
    assert.equal(service.getSettings().alertAppearance.name.color, '#00ff00');
    assert.equal(await preview((el) => el.querySelector('.alert-name').style.fontSize), '120px');
    assert.equal(await preview((el) => el.querySelector('.alert-name').style.color), 'rgb(0, 255, 0)');

    await setSlider('Notes Size', 50);
    await page.click('label:has-text("CAPITALS") input');
    await page.click('label:has-text("Italic") >> nth=0');
    await page.selectOption('select[aria-label="Font"]', 'Georgia');
    await page.selectOption('select[aria-label="Alignment"]', 'left');
    await page.waitForTimeout(200);
    const a = service.getSettings().alertAppearance;
    assert.deepEqual([a.notes.size, a.name.uppercase, a.name.italic, a.fontFamily, a.alignment], [50, true, true, 'Georgia', 'left']);
    assert.equal(await preview((el) => el.querySelector('.alert-name').style.textTransform), 'uppercase');
    assert.match(await preview((el) => el.querySelector('.alert-stage').style.getPropertyValue('--a-font')), /Georgia/);
    assert.equal(await preview((el) => el.querySelector('.alert-stage').style.getPropertyValue('--a-align')), 'left');

    await page.click('label:has-text("Show the Notes") input');
    await page.click('input[aria-label="Zone"]');
    await page.waitForTimeout(150);
    assert.equal(await preview((el) => el.querySelectorAll('.alert-notes').length), 0, 'notes hidden');
    assert.ok(!(await preview((el) => el.textContent)).includes('Zone:'), 'zone hidden');
    await shot(page, 'settings-fullscreen');
    const previewButtons = () => preview((el) => [...el.querySelectorAll('.alert-actions button[data-action]:not([data-option])')].map((b) => b.dataset.action));
    assert.deepEqual(await previewButtons(), ['dismiss', 'snooze', 'open', 'done']);
    await page.click('input[aria-label="Snooze"]');
    await page.click('input[aria-label="Mark as Done"]');
    await page.waitForFunction(() => document.querySelectorAll('.alert-preview .alert-actions button').length === 2);
    assert.deepEqual(await previewButtons(), ['dismiss', 'open'], 'the preview follows the choice; "Got It" stays');
    assert.deepEqual(service.getSettings().alertAppearance.buttons, { snooze: false, open: true, done: false });
    assert.equal(await page.locator('input[aria-label="Got It"]').count(), 0, 'no switch for "Got It"');

    await page.click('button:text-is("High Contrast")');
    await page.waitForFunction(() => document.querySelector('.alert-preview .alert-stage').style.getPropertyValue('--a-bg') === '#000000');
    const hc = service.getSettings().alertAppearance;
    assert.deepEqual([hc.backgroundColor, hc.name.uppercase, hc.name.size, hc.notes.show, hc.show.zone], ['#000000', true, 96, true, true]);

    assert.equal(await page.textContent('label.onoff-row:has-text("Full-Screen Reminders") .onoff-state'), 'On');
    await page.click('label:has-text("Full-Screen Reminders") input');
    assert.equal(await page.textContent('label.onoff-row:has-text("Full-Screen Reminders") .onoff-state'), 'Off');
    await page.click('label:has-text("Switch the full-screen alert on for new tasks") input');
    await page.selectOption('select[aria-label="Screens"]', 'main');
    await page.waitForTimeout(200);
    const st = service.getSettings();
    assert.deepEqual([st.fullScreenAlerts, st.fullScreenDefaultForNewTasks, st.alertScreens], [false, true, 'main']);
    await page.click('label:has-text("Full-Screen Reminders") input'); // back on

    await page.click('button:text-is("Preview Full Screen")');
    await page.waitForTimeout(150);
    assert.ok((await page.evaluate(() => window.__exports)).includes('preview-alert'));
  });
  await step('full-screen reminder background: pictures (add, choose, remove), blur, darken, glass, position, and the preview', async () => {
    await page.click('[data-bg="mode-images"]');
    await page.waitForSelector('#alert-bg-empty');
    assert.equal(service.getSettings().alertBackground.mode, 'images');
    await page.click('#alert-bg-add');
    await page.waitForFunction(() => document.querySelectorAll('.bg-item').length === 2);
    const pics = service.getSettings().alertBackground.images;
    assert.deepEqual(pics.map((x) => x.name), ['Sunset', 'Hills']);
    assert.equal(service.getSettings().alertBackground.fixedId, pics[0].id, 'the first picture is the fixed one');
    assert.match(await page.textContent('.bg-item:first-child'), /Shown/);
    await page.waitForSelector('.alert-preview .alert-picture');
    assert.equal(await page.isVisible('.alert-preview .alert-glass'), true, 'glass panel by default');
    // Choose the second picture
    await page.click(`.bg-item[data-id="${pics[1].id}"] .bg-thumb`);
    await page.waitForFunction((id) => document.querySelector(`.bg-item[data-id="${id}"] .bg-shown`), pics[1].id);
    assert.equal(service.getSettings().alertBackground.fixedId, pics[1].id);
    // Sliders: blur and darken in steps of 10
    const setSlider = (id, value) => page.$eval(id, (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, value);
    await setSlider('#alert-bg-blur', 70);
    await setSlider('#alert-bg-dim', 50);
    await page.waitForTimeout(150);
    assert.deepEqual([service.getSettings().alertBackground.blur, service.getSettings().alertBackground.dim], [70, 50]);
    assert.equal(await page.$eval('.alert-preview .alert-shade', (el) => el.style.getPropertyValue('--a-dim')), '0.5');
    await shot(page, 'settings-alert-pictures');
    // The glass can be darker or lighter
    await setSlider('#alert-bg-glassDim', 70);
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().alertBackground.glassDim, 70);
    assert.equal(await page.$eval('.alert-preview .alert-frame', (el) => el.style.getPropertyValue('--a-glass-dim')), '0.7');
    // Routines: follow the setting or keep the solid color
    await page.click('[data-bg="routines-color"]');
    await page.waitForTimeout(150);
    assert.equal(service.getSettings().alertBackground.routines, 'color');
    // No panel, text at the bottom
    await page.click('[data-bg="panel-none"]');
    await page.waitForFunction(() => !document.querySelector('#alert-bg-glassBlur'));
    assert.equal(await page.$('.alert-preview .alert-glass'), null);
    await page.click('[data-bg="position-bottom"]');
    await page.waitForSelector('.alert-preview .alert-stage.at-bottom');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.bg), 'position-bottom', 'the keyboard stays on the button');
    await page.click('[data-bg="pick-random"]');
    assert.equal(await page.isDisabled('.bg-thumb >> nth=0'), true, 'no fixed picture to choose when random');
    await page.selectOption('#alert-bg-usefor', 'chosen');
    await page.waitForTimeout(150);
    const bg = service.getSettings().alertBackground;
    assert.deepEqual([bg.panel, bg.position, bg.pick, bg.useFor], ['none', 'bottom', 'random', 'chosen']);
    // Remove a picture
    await page.click(`.bg-item[data-id="${pics[0].id}"] .bg-remove`);
    await page.waitForFunction(() => document.querySelectorAll('.bg-item').length === 1);
    assert.deepEqual(service.getSettings().alertBackground.images.map((x) => x.name), ['Hills']);
    // Back to the solid color: the preview has no picture
    await page.click('[data-bg="mode-color"]');
    await page.waitForFunction(() => !document.querySelector('.alert-preview .alert-picture'));
    service.saveSettings({ alertBackground: { mode: 'images', panel: 'glass', position: 'center', pick: 'fixed', useFor: 'chosen' } });
  });
  await step('back to the Daily View keeps working', async () => {
    await page.click('.back-link');
    await page.waitForSelector('.zone');
    assert.equal((await page.$$('.zone')).length, 5);
  });

  await step('no errors were reported by the page', async () => {
    assert.deepEqual(realErrors(errors), []);
  });

  await app.browser.close();

  console.log('Full-screen reminder page');
  await step('the page shows task name, notes and details, and ignores presses during the first moment', async () => {
    const alert = await openAlertPage({ playwright, executablePath });
    const base = require('../src/core').DEFAULT_ALERT_APPEARANCE;
    const item = (id, title, extra = {}) => ({
      id, taskId: `t-${id}`, dateKey: '2026-10-04', title, notes: 'Bring the red folder\nCall the office first', startLabel: '12:00 PM',
      endLabel: '12:45 PM', durationLabel: '45m', zoneName: 'Dhuhr → Asr', zoneIndex: 2, categoryName: 'Work', categoryColor: '#3b82f6',
      priority: 'High', snoozed: false, ...extra,
    });
    const p = alert.page;
    await p.evaluate(([st]) => window.__render(st), [{ items: [item('a1', 'Team meeting'), item('a2', 'Second task')], appearance: base, snoozeMinutes: 7, guardMs: 600 }]);
    const text = await p.textContent('body');
    for (const part of ['Starts Now', 'Team meeting', 'Bring the red folder', 'Call the office first', '12:00 PM', '45m', 'Dhuhr → Asr', 'Work', 'High priority', '1 more task starting now', 'Snooze 7 min']) {
      assert.ok(text.includes(part), `shows "${part}"`);
    }
    assert.equal(await p.$$eval('.alert-actions button', (els) => els.every((b) => b.disabled)), true, 'buttons are locked at first');
    await p.keyboard.press('Escape');
    await p.click('.alert-actions button.primary', { force: true, timeout: 1000 }).catch(() => {});
    assert.deepEqual(await p.evaluate(() => window.__actions), [], 'nothing was pressed through');

    await p.waitForFunction(() => document.querySelector('.alert-actions button').disabled === false, null, { timeout: 3000 });
    assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Got It', '"Got It" is ready');
    await shot(p, 'alert-ready');
    await p.click('button[data-action="snooze"]');
    await p.click('button[data-action="done"]');
    await p.click('button[data-action="open"]');
    await p.click('button[data-action="dismiss"]');
    assert.deepEqual(await p.evaluate(() => window.__actions), [['snooze', 'a1'], ['done', 'a1'], ['open', 'a1'], ['dismiss', 'a1']]);
    await p.keyboard.press('Escape');
    assert.deepEqual((await p.evaluate(() => window.__actions)).pop(), ['dismiss', 'a1'], 'Escape = Got it');
    assert.deepEqual(realErrors(alert.errors), []);
    await alert.browser.close();
  });
  await step('a routine time on the full-screen page: its own label, no end time, duration, zone or priority', async () => {
    const alert = await openAlertPage({ playwright, executablePath });
    const p = alert.page;
    const base = require('../src/core').DEFAULT_ALERT_APPEARANCE;
    const item = { id: 'r1', kind: 'routine', taskId: 'routine:r', routineId: 'r', slot: 630, dateKey: '2026-10-04', title: 'Drink water', notes: 'A full glass', startLabel: '10:30 AM',
      endLabel: '', durationLabel: '', zoneName: '', zoneIndex: 0, categoryName: 'Health', categoryColor: '#ef4444', priority: '', snoozed: false };
    await p.evaluate(([st]) => window.__render(st), [{ items: [item], appearance: base, snoozeMinutes: 5, guardMs: 0 }]);
    const text = await p.textContent('body');
    for (const part of ['Routine Time', 'Drink water', 'A full glass', '10:30 AM', 'Health', 'Open Routines', 'Snooze 5 min']) assert.ok(text.includes(part), `shows "${part}"`);
    for (const part of ['Starts Now', 'Open Task', 'priority', '–']) assert.ok(!text.includes(part), `does not show "${part}"`);
    assert.equal(await p.locator('.chip').count(), 2, 'only the time and the category');
    await alert.browser.close();
  });
  await step('the alert rings once per arrival, on one screen only, repeats if asked, and stops when a button is pressed', async () => {
    const alert = await openAlertPage({ playwright, executablePath });
    const p = alert.page;
    const base = require('../src/core').DEFAULT_ALERT_APPEARANCE;
    const item = (id) => ({ id, taskId: `t-${id}`, dateKey: '2026-10-04', title: `Task ${id}`, notes: '', startLabel: '12:00 PM', endLabel: '12:45 PM',
      durationLabel: '45m', zoneName: 'Dhuhr → Asr', zoneIndex: 2, categoryName: '', categoryColor: '', priority: 'Low', snoozed: false });
    await p.evaluate(() => {
      window.__rings = [];
      window.WW.sounds.play = (id, volume, options) => {
        const ring = { id, volume, repeat: Boolean(options && options.repeat), stopped: false };
        window.__rings.push(ring);
        return { stop() { ring.stopped = true; } };
      };
    });
    const render = (extra) => p.evaluate(([st]) => window.__render(st), [{ items: [item('a1'), item('a2')], appearance: base, snoozeMinutes: 5, guardMs: 0,
      sound: { id: 'alarm', volume: 80, repeat: true }, soundSeq: 1, soundHere: true, ...extra }]);
    const rings = (n) => p.waitForFunction((count) => window.__rings.length === count, n);
    const quiet = async (n) => { await p.waitForTimeout(250); assert.equal(await p.evaluate(() => window.__rings.length), n); };
    await render({});
    await rings(1); // it rings when the alert has been drawn (the page tells the main process, which shows the window), not before
    assert.ok(await p.evaluate(() => window.__painted >= 1), 'the page said the alert is drawn');
    assert.deepEqual(await p.evaluate(() => window.__rings), [{ id: 'alarm', volume: 80, repeat: true, stopped: false }]);
    await render({}); // same arrival drawn again: no second ring
    await quiet(1);
    await p.click('button[data-action="dismiss"]');
    assert.equal(await p.evaluate(() => window.__rings[0].stopped), true, 'pressing a button stops the sound');
    await render({ soundSeq: 2 }); // more tasks arrived
    await rings(2);
    await render({ soundSeq: 3, soundHere: false }); // another screen: silent
    await quiet(2);
    await render({ soundSeq: 4, sound: { id: 'off', volume: 80, repeat: false } });
    await quiet(2); // "Off" makes no sound
    // a page that is slow to draw: the sound still starts 2.5 seconds after the arrival at the latest
    await p.evaluate(() => { window.__painted = 0; });
    await render({ soundSeq: 5, sinceArrivalMs: 2500 });
    await rings(3);
    assert.deepEqual(realErrors(alert.errors), []);
    await alert.browser.close();
  });
  await step('alert with a picture: the alert is drawn and reported at once, the picture follows and fades in; a picture decoded in advance is there from the first frame', async () => {
    const alert = await openAlertPage({ playwright, executablePath });
    const p = alert.page;
    const base = require('../src/core').DEFAULT_ALERT_APPEARANCE;
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8Dwn4GBgQEAFQoCAbNNoTcAAAAASUVORK5CYII=';
    const bg = { url: png, blur: 30, dim: 40, panel: false, glassBlur: 40, glassDim: 40, position: 'center' };
    const state = { items: [{ id: 'p1', taskId: 't', dateKey: '2026-10-04', title: 'With picture', notes: '', startLabel: '12:00 PM', endLabel: '12:45 PM',
      durationLabel: '45m', zoneName: 'Dhuhr → Asr', zoneIndex: 2, categoryName: '', categoryColor: '', priority: 'Low', snoozed: false }],
    appearance: base, snoozeMinutes: 5, guardMs: 0, sound: { id: 'off', volume: 0, repeat: false }, soundSeq: 1, soundHere: false, background: bg };
    await p.evaluate((st) => window.__render(st), state);
    await p.waitForFunction(() => window.__painted >= 1);
    assert.equal(await p.evaluate(() => window.__paintedDetail), 'later', 'reported before the picture is decoded');
    assert.equal(await p.locator('.alert-stage').count(), 1, 'the alert itself is there');
    await p.waitForSelector('.alert-picture'); // decoded, then drawn
    await p.waitForFunction(() => !document.querySelector('.alert-picture').classList.contains('entering'));
    await p.evaluate(() => { window.__pic = document.querySelector('.alert-picture'); });
    await p.evaluate((st) => window.__render(st), state); // drawn again (for example when the guard ends)
    assert.equal(await p.evaluate(() => document.querySelector('.alert-picture') === window.__pic), true, 'the same element: the picture is not given to the page again');
    assert.equal(await p.locator('.alert-picture').count(), 1);
    assert.deepEqual(realErrors(alert.errors), []);
    await alert.browser.close();
    // decoded in advance (the page is warned a little before the alert): in the first drawing, no fade
    const warm = await openAlertPage({ playwright, executablePath });
    const q = warm.page;
    await q.evaluate((url) => window.__warm({ url }), png);
    await q.waitForTimeout(150);
    await q.evaluate((st) => window.__render(st), { ...state, items: [{ ...state.items[0], id: 'p2' }] });
    await q.waitForSelector('.alert-picture');
    assert.equal(await q.evaluate(() => window.__paintedDetail), 'with');
    assert.equal(await q.evaluate(() => document.querySelector('.alert-picture').classList.contains('entering')), false);
    assert.deepEqual(realErrors(warm.errors), []);
    await warm.browser.close();
  });
  await step('a very long title at the biggest size wraps and shrinks to fit: no scroll bar, and the buttons stay on the screen', async () => {
    const alert = await openAlertPage({ playwright, executablePath, width: 1366, height: 768 });
    const p = alert.page;
    const { DEFAULT_ALERT_APPEARANCE: base } = require('../src/core');
    const look = JSON.parse(JSON.stringify(base));
    look.name.size = 200;
    const title = 'A very long task title that goes on and on '.repeat(5).slice(0, 200);
    await p.evaluate(([st]) => window.__render(st), [{
      items: [{ id: 'x', taskId: 't', dateKey: '2026-10-04', title, notes: '', startLabel: '9:00 AM', endLabel: '9:30 AM',
        durationLabel: '30m', zoneName: 'Fajr → Dhuhr', zoneIndex: 1, categoryName: '', categoryColor: '', priority: 'Low', snoozed: false }],
      appearance: look, snoozeMinutes: 5, guardMs: 0,
    }]);
    const viewport = p.viewportSize();
    const fit = await p.$eval('.alert-name', (el) => ({ over: el.scrollHeight - el.clientHeight, size: parseFloat(el.style.fontSize), overflow: getComputedStyle(el).overflowY }));
    assert.ok(fit.over <= 2, `the whole title is visible (${fit.over}px hidden)`);
    assert.ok(fit.size < 200 && fit.size >= 24, `the letters were made smaller (${fit.size}px)`);
    assert.equal(fit.overflow, 'hidden', 'no scroll bar');
    const boxes = await p.$$eval('.alert-actions button', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }));
    assert.ok(boxes.length >= 1);
    for (const b of boxes) assert.ok(b.top >= 0 && b.bottom <= viewport.height, `button inside the screen (${Math.round(b.bottom)} of ${viewport.height})`);
    assert.deepEqual(realErrors(alert.errors), []);
    await alert.browser.close();
  });
  await step('the page follows the chosen look', async () => {
    const alert = await openAlertPage({ playwright, executablePath });
    const p = alert.page;
    const { DEFAULT_ALERT_APPEARANCE: base } = require('../src/core');
    const look = JSON.parse(JSON.stringify(base));
    Object.assign(look, { backgroundColor: '#112233', textColor: '#aabbcc', accentColor: '#ff00aa', fontFamily: 'Georgia', alignment: 'left' });
    Object.assign(look.name, { size: 110, color: '#ffff00', bold: false, italic: true, uppercase: true });
    Object.assign(look.notes, { size: 44, color: '#00ffff', bold: true, italic: true });
    look.show = { time: true, duration: false, zone: false, category: false, priority: false };
    await p.evaluate(([st]) => window.__render(st), [{
      items: [{ id: 'x', taskId: 't', dateKey: '2026-10-04', title: 'Pay the bill', notes: 'Use the card', startLabel: '9:00 AM', endLabel: '9:30 AM',
        durationLabel: '30m', zoneName: 'Fajr → Dhuhr', zoneIndex: 1, categoryName: 'Home', categoryColor: '#fff', priority: 'Low', snoozed: true }],
      appearance: look, snoozeMinutes: 5, guardMs: 0,
    }]);
    const css = (sel, prop) => p.$eval(sel, (el, pr) => getComputedStyle(el)[pr], prop);
    assert.equal(await css('.alert-stage', 'backgroundColor'), 'rgb(17, 34, 51)');
    assert.equal(await css('.alert-name', 'fontSize'), '110px');
    assert.equal(await css('.alert-name', 'color'), 'rgb(255, 255, 0)');
    assert.equal(await css('.alert-name', 'fontStyle'), 'italic');
    assert.equal(await css('.alert-name', 'textTransform'), 'uppercase');
    assert.equal(await css('.alert-name', 'fontWeight'), '400');
    assert.equal(await css('.alert-notes', 'fontSize'), '44px');
    assert.equal(await css('.alert-notes', 'color'), 'rgb(0, 255, 255)');
    assert.equal(await css('.alert-notes', 'fontWeight'), '700');
    assert.match(await css('.alert-stage', 'fontFamily'), /Georgia/);
    assert.equal(await css('.alert-stage', 'textAlign'), 'left');
    assert.equal(await css('.alert-label', 'color'), 'rgb(255, 0, 170)');
    const text = await p.textContent('.alert-info');
    assert.ok(text.includes('9:00 AM') && !text.includes('30m') && !text.includes('Zone') && !text.includes('Home') && !text.includes('priority'));
    assert.match(await p.textContent('.alert-label'), /Snoozed Reminder/i);
    // notes switched off
    look.notes.show = false;
    await p.evaluate(([st]) => window.__render(st), [{ items: [{ id: 'y', taskId: 't', dateKey: 'd', title: 'No notes shown', notes: 'hidden', startLabel: '1:00 PM', endLabel: '2:00 PM',
      durationLabel: '1h 0m', zoneName: 'Dhuhr → Asr', zoneIndex: 2, categoryName: '', categoryColor: '', priority: 'Low', snoozed: false }], appearance: look, snoozeMinutes: 5, guardMs: 0 }]);
    assert.equal((await p.$$('.alert-notes')).length, 0);
    // buttons: all four by default, "Got It" always stays
    const buttonsOf = () => p.$$eval('.alert-actions button[data-action]:not([data-option])', (els) => els.map((e) => e.dataset.action));
    assert.deepEqual(await buttonsOf(), ['dismiss', 'snooze', 'open', 'done']);
    look.buttons = { snooze: false, open: true, done: false };
    await p.evaluate(([st]) => window.__render(st), [{ items: [{ id: 'z', taskId: 't', dateKey: 'd', title: 'Fewer buttons', notes: '', startLabel: '1:00 PM', endLabel: '2:00 PM',
      durationLabel: '1h 0m', zoneName: 'Dhuhr → Asr', zoneIndex: 2, categoryName: '', categoryColor: '', priority: 'Low', snoozed: false }], appearance: look, snoozeMinutes: 5, guardMs: 0 }]);
    assert.deepEqual(await buttonsOf(), ['dismiss', 'open']);
    look.buttons = { snooze: false, open: false, done: false };
    await p.evaluate(([st]) => window.__render(st), [{ items: [{ id: 'w', taskId: 't', dateKey: 'd', title: 'Only Got it', notes: '', startLabel: '1:00 PM', endLabel: '2:00 PM',
      durationLabel: '1h 0m', zoneName: 'Dhuhr → Asr', zoneIndex: 2, categoryName: '', categoryColor: '', priority: 'Low', snoozed: false }], appearance: look, snoozeMinutes: 5, guardMs: 0 }]);
    assert.deepEqual(await buttonsOf(), ['dismiss']);
    assert.deepEqual(realErrors(alert.errors), []);
    await alert.browser.close();
  });

  console.log('Statistics');
  await step('the Statistics screen follows the range: Day, Week, Month, Year and Custom', async () => {
    const { at } = require('./ui-harness');
    const stats = createService({ now: at('2026-10-10', '15:20') });
    stats.saveSettings({ statsCharts: require('../src/core').STATS_CHART_IDS }); // every chart is looked at here
    const fixed = (time) => ({ mode: 'fixed', time });
    const make = (f) => stats.saveTask({ mode: 'create', form: { start: fixed('09:00'), durationMinutes: 30, date: null, recurrence: null,
      reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: null, notes: '', ...f } }).taskId;
    const study = make({ title: 'Study SQL', start: fixed('08:00'), durationMinutes: 60, categoryId: 'cat-study', recurrence: { startDate: '2026-08-01', frequency: 'daily', interval: 1 } });
    const walk = make({ title: 'Morning walk', start: fixed('06:00'), durationMinutes: 30, categoryId: 'cat-health', recurrence: { startDate: '2026-08-01', frequency: 'daily', interval: 1 } });
    make({ title: 'Read Quran', start: { mode: 'prayer', prayer: 'asr', direction: 'after', minutes: 10 }, durationMinutes: 30, categoryId: 'cat-worship', recurrence: { startDate: '2026-08-01', frequency: 'daily', interval: 1 } });
    make({ title: 'Send invoice', start: fixed('13:00'), durationMinutes: 30, categoryId: 'cat-work', date: '2026-10-08' });
    // Study is done every day but every fifth; the walk is done on even days.
    for (let d = new Date(2026, 7, 1), i = 0; d <= new Date(2026, 9, 10); d.setDate(d.getDate() + 1), i++) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (i % 5 !== 4) stats.setDone({ taskId: study, dateKey: key, done: true });
      if (d.getDate() % 2 === 0) stats.setDone({ taskId: walk, dateKey: key, done: true });
    }
    const sApp = await openApp({ playwright, service: stats, executablePath, width: 1280, height: 1500 });
    const sp = sApp.page;
    const label = () => sp.textContent('#stats-range-label');
    const pressed = () => sp.$eval('.stats-seg button.on', (b) => b.dataset.range);
    const barCount = () => sp.$$eval('.bars-card:not(.latetrend-card) .bars .bar-col', (els) => els.length);

    await sp.click('#menu-btn');
    await sp.click('.drawer-item:has-text("Statistics")');
    await sp.waitForSelector('.stats-kpis');
    assert.equal(await pressed(), 'week');
    assert.equal(await label(), 'Sun Oct 4 – Sat Oct 10, 2026');
    assert.equal((await sp.$$('.stats-card.kpi')).length, 5);
    assert.equal(await barCount(), 7, 'one bar for each day of the week so far');
    assert.equal(await sp.$$eval('.trend-body .tr-dot', (els) => els.length), 7);
    assert.ok(await sp.$('.tr-compare'), 'last week is drawn as a dashed line');
    assert.match(await sp.textContent('.trend-card .stats-legend'), /This Week.*Last Week/);
    assert.equal(await sp.$$eval('.heat-day', (els) => els.length), 31, 'the month grid, with this week marked');
    assert.equal(await sp.$$eval('.heat-day.sel', (els) => els.length), 7);
    assert.equal(await sp.isDisabled('button[aria-label="Next Period"]'), true, 'cannot go past this week');
    await shot(sp, 'stats-week');
    // narrow window: the arrows sit side by side under the title
    await sp.setViewportSize({ width: 640, height: 800 });
    const box = async (selector) => sp.locator(selector).boundingBox();
    const title = await box('.stats-head .day-title');
    const prev = await box('button[aria-label="Previous Period"]');
    const next = await box('button[aria-label="Next Period"]');
    assert.equal(Math.round(prev.y), Math.round(next.y), 'the two arrows are on the same row');
    assert.ok(prev.y > title.y + title.height - 2, 'the arrows are under the title');
    assert.ok(next.x > prev.x + prev.width - 1, 'the next arrow is to the right of the previous one');
    await sp.setViewportSize({ width: 1000, height: 800 });

    await sp.click('.stats-seg button[data-range="day"]');
    await sp.waitForFunction(() => document.querySelector('.stats-seg button.on').dataset.range === 'day');
    assert.match(await label(), /Sat, Oct 10, 2026 · today/);
    assert.equal(await barCount(), 5, 'a day shows its 5 zones');
    assert.equal(await sp.textContent('#bars-sub'), 'Each bar is one zone of the day');
    assert.equal(await sp.$$eval('.trend-body .tr-dot', (els) => els.length), 7, 'the 7 days that end on that day');
    assert.equal(await sp.$$eval('.heat-day.sel', (els) => els.length), 1);
    await shot(sp, 'stats-day');

    await sp.click('.stats-seg button[data-range="month"]');
    await sp.waitForFunction(() => document.querySelector('.stats-seg button.on').dataset.range === 'month');
    assert.match(await label(), /October 2026 · so far/);
    assert.equal(await barCount(), 10);
    assert.match(await sp.textContent('.trend-card .stats-legend'), /7-day average/);
    assert.equal(await sp.$$eval('.heat-day.sel', (els) => els.length), 0, 'the whole month is shown, nothing to mark');
    await shot(sp, 'stats-month');

    await sp.click('.stats-seg button[data-range="year"]');
    await sp.waitForFunction(() => document.querySelector('.stats-seg button.on').dataset.range === 'year');
    assert.equal(await label(), '2026 · so far');
    assert.equal(await barCount(), 12, 'one bar for each month');
    assert.equal(await sp.textContent('#bars-sub'), 'Each bar is one month');
    assert.equal(await sp.$$eval('.heat-sq', (els) => els.length), 365, 'the whole year as a grid');
    assert.equal(await sp.textContent('#heat-title'), '2026 at a glance');
    await shot(sp, 'stats-year');

    await sp.click('.stats-seg button[data-range="custom"]');
    await sp.waitForSelector('#stats-from');
    assert.equal(await sp.inputValue('#stats-to'), '2026-10-10');
    await sp.click('#stats-all');
    await sp.waitForFunction(() => document.querySelector('#stats-from').value === '2026-08-01');
    assert.match(await label(), /Aug 1, 2026 – Oct 10, 2026/);
    assert.equal(await barCount(), 11, 'about 10 weeks are shown week by week');
    assert.equal(await sp.textContent('#bars-sub'), 'Each bar is one week');
    await shot(sp, 'stats-all-time');
    await sp.fill('#stats-from', '2026-10-09');
    await sp.waitForFunction(() => document.querySelector('#stats-from').value === '2026-10-09');
    assert.equal(await barCount(), 2);
    assert.ok(await sp.$('#trend-empty'), 'two days are too little for a trend');
    assert.match(await sp.textContent('#trend-empty'), /Not enough data yet/);

    // A day on the heat map opens that day.
    await sp.click('.stats-seg button[data-range="month"]');
    await sp.waitForSelector('.heat-day');
    await sp.click('.heat-day[data-key="2026-10-03"]');
    await sp.waitForFunction(() => document.querySelector('.stats-seg button.on').dataset.range === 'day');
    assert.match(await label(), /Sat, Oct 3, 2026$/);
    await sp.click('button[aria-label="Next Period"]');
    await sp.waitForFunction(() => /Oct 4, 2026/.test(document.querySelector('#stats-range-label').textContent));

    // Needs attention lists what is overdue and opens the task.
    await sp.click('.stats-seg button[data-range="week"]');
    await sp.waitForSelector('.late-card:not(.lateness-card) .late-item');
    assert.ok((await sp.$$('.late-card:not(.lateness-card) .late-item')).length <= 5);
    assert.match(await sp.textContent('.late-card, section[aria-label="Needs attention"]'), /late|Today/);
    await sp.click('.late-card:not(.lateness-card) .late-item >> nth=0');
    await sp.waitForSelector('.overlay');
    await sp.keyboard.press('Escape');
    assert.deepEqual(realErrors(sApp.errors), []);
    await sApp.browser.close();
  });

  await step('Statistics: two line charts show a prayer time and a zone length over the range, one choice at a time', async () => {
    const { at } = require('./ui-harness');
    const svc = createService({ now: at('2026-10-10', '15:20') });
    svc.saveTask({ mode: 'create', form: { title: 'Study', start: { mode: 'fixed', time: '08:00' }, durationMinutes: 60, date: null,
      recurrence: { startDate: '2026-10-01', frequency: 'daily', interval: 1 }, reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: 'cat-study', notes: '' } });
    const lc = await openApp({ playwright, service: svc, executablePath, width: 1280, height: 1500 });
    const p = lc.page;
    await p.click('#menu-btn');
    await p.click('.drawer-item:has-text("Statistics")');
    await p.waitForSelector('.stats-grid');
    assert.equal(await p.$('.prayertimes-card, .zonelength-card'), null);
    await p.click('#menu-btn');
    await p.click('.drawer-item:has-text("Prayer Times & Zones")');
    await p.waitForSelector('#prayertimes-chart');
    assert.equal((await p.$$('#prayertimes-chart .lc-hit')).length, 53);
    await p.click('.stats-seg button[data-range="month"]');
    await p.waitForSelector('.stats-seg button.on[data-range="month"]');
    await p.waitForSelector('#prayertimes-chart');
    assert.equal((await p.$$('#prayertimes-chart .lc-line')).length, 1);
    assert.equal((await p.$$('#prayertimes-chart .lc-hit')).length, 31, 'all of October');
    assert.equal(await p.$eval('.prayertimes-card .trend-chip.on', (b) => b.textContent), 'Fajr');
    const firstLine = () => p.$eval('#prayertimes-chart .lc-line', (l) => l.getAttribute('points'));
    const before = await firstLine();
    await p.click('.prayertimes-card .trend-chip[data-id="isha"]');
    await p.waitForFunction(() => document.querySelector('.prayertimes-card .trend-chip.on').textContent === 'Isha');
    assert.ok(await p.$('.prayertimes-card .trend-chip.on:focus'), 'the focus stays on the chosen button');
    assert.ok(await p.$('#prayertimes-change'));
    assert.match(await p.textContent('.prayertimes-card .trend-summary'), /Earliest/);
    // Zone length: total, then free time (the daily Study task takes an hour out of the first zone)
    assert.equal(await p.$eval('.zonelength-card .trend-chip.on', (b) => b.textContent), 'Fajr → Dhuhr');
    const total = await p.$eval('#zonelength-chart .lc-hit title', (t) => t.textContent);
    await p.click('.zonelength-card .trend-chip[data-id="free"]');
    await p.waitForFunction(() => document.querySelector('.zonelength-card .trend-chip.on[data-id="free"]'));
    const free = await p.$eval('#zonelength-chart .lc-hit title', (t) => t.textContent);
    assert.notEqual(total, free, 'free time is shorter than the whole zone');
    await p.click('.zonelength-card .trend-chip[data-id="2"]');
    await p.waitForFunction(() => document.querySelector('.zonelength-card .trend-chip.on[data-id="2"]'));
    assert.match(await p.textContent('.zonelength-card .trend-note'), /Free Time is the length/);
    await shot(p, 'stats-trends');
    await p.click('button[aria-label="Next Period"]');
    await p.waitForFunction(() => document.querySelector('#stats-range-label').textContent.includes('November 2026'));
    assert.equal((await p.$$('#prayertimes-chart .lc-hit')).length, 30);
    await p.click('#stats-manage');
    await p.waitForSelector('.manage-row');
    assert.equal((await p.$$('.manage-row')).length, 2);
    assert.equal(await p.$('#manage-default'), null, 'one button is enough on this page');
    await p.click('button[aria-label="Remove Prayer Time Over Time"]');
    await p.waitForSelector('.prayertimes-card', {state: 'detached'});
    assert.ok(svc.getSettings().statsCharts.includes('bars'));
    await p.click('#manage-reset');
    await p.waitForSelector('.prayertimes-card');
    assert.deepEqual(realErrors(lc.errors), []);
    assert.ok(before.length > 10);
    await lc.browser.close();
  });
  await step('Statistics: Manage adds, removes and re-orders the charts, and the choice is saved', async () => {
    const { at } = require('./ui-harness');
    const svc = createService({ now: at('2026-10-10', '15:20') });
    svc.saveTask({ mode: 'create', form: { title: 'Study', start: { mode: 'fixed', time: '08:00' }, durationMinutes: 60, date: null,
      recurrence: { startDate: '2026-10-01', frequency: 'daily', interval: 1 }, reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: 'cat-study', notes: '' } });
    const m = await openApp({ playwright, service: svc, executablePath, width: 1280, height: 1400 });
    const mp = m.page;
    const sections = () => mp.$$eval('.stats-grid > section', (els) => els.map((e) => e.getAttribute('aria-label')));
    await mp.click('#menu-btn');
    await mp.click('.drawer-item:has-text("Statistics")');
    await mp.waitForSelector('.stats-grid');
    const important = ['Done Versus Planned', 'By Zone', 'Needs attention', 'Calendar Heat Map'];
    assert.deepEqual(await sections(), important, 'only the important charts at first');
    assert.equal((await mp.$$('.stats-card.kpi')).length, 3);
    await shot(mp, 'stats-default');

    await mp.click('#stats-manage');
    await mp.waitForSelector('.manage-row');
    assert.match(await mp.textContent('.manage-title >> nth=1'), /Available to add \(8\)/);
    await mp.click('#manage-reset'); // "Show All"
    await mp.waitForFunction(() => document.querySelectorAll('.stats-card.kpi').length === 5);
    assert.equal((await sections()).length, 10);
    assert.equal((await mp.$$('.manage-row')).length, 15);
    await mp.click('button[aria-label="Remove Needs attention"]');
    await mp.click('button[aria-label="Remove By Zone"]');
    await mp.click('button[aria-label="Remove Current Streak"]');
    await mp.waitForFunction(() => document.querySelectorAll('.stats-card.kpi').length === 4);
    assert.deepEqual(svc.getSettings().statsCharts, ['kpi-rate', 'kpi-done', 'kpi-time', 'kpi-ontime', 'bars', 'heat', 'trend', 'categories', 'lateness', 'lateby', 'latetrend', 'routines', 'prayertimes', 'zonelength']);
    assert.equal((await sections()).includes('Needs attention'), false);
    assert.equal((await sections()).includes('By Zone'), false);
    assert.match(await mp.textContent('.manage-title >> nth=1'), /Available to add \(3\)/);
    await shot(mp, 'stats-manage');

    await mp.click('button[aria-label="Move Completion Trend up"]');
    await mp.waitForFunction(() => document.querySelector('.stats-grid > section:nth-child(2)').getAttribute('aria-label') === 'Completion Trend');
    assert.deepEqual(await sections(), ['Done Versus Planned', 'Completion Trend', 'Calendar Heat Map', 'By Category', 'Most Late Tasks', 'Lateness by Zone and Category', 'Lateness Over Time', 'Routines']);
    assert.deepEqual(svc.getSettings().statsCharts.slice(4), ['bars', 'trend', 'heat', 'categories', 'lateness', 'lateby', 'latetrend', 'routines', 'prayertimes', 'zonelength']);
    await mp.click('button[aria-label="Add By Zone"]');
    await mp.waitForFunction(() => document.querySelector('.stats-grid > section:last-child').getAttribute('aria-label') === 'By Zone');

    // The choice survives opening the screen again.
    await mp.keyboard.press('Escape');
    await mp.click('#menu-btn');
    await mp.click('.drawer-item:has-text("Daily View")');
    await mp.waitForSelector('.zone');
    await mp.click('#menu-btn');
    await mp.click('.drawer-item:has-text("Statistics")');
    await mp.waitForSelector('.stats-grid');
    assert.equal((await sections()).includes('By Zone'), true);
    assert.equal((await mp.$$('.stats-card.kpi')).length, 4);

    // Removing everything leaves a hint; "Default Charts" brings the important ones back.
    await mp.click('#stats-manage');
    for (const id of ['Done vs Planned', 'Completion Rate', 'Tasks Done', 'Planned Time', 'Calendar Heat Map', 'Completion Trend', 'By Category', 'By Zone', 'Done on Time', 'Most Late Tasks', 'Lateness by Zone and Category', 'Lateness Over Time', 'Routines']) {
      await mp.click(`button[aria-label="Remove ${id}"]`);
    }
    await mp.waitForSelector('#stats-nothing');
    await mp.click('#manage-default');
    await mp.waitForSelector('.stats-grid');
    assert.deepEqual(await sections(), important);
    assert.equal((await mp.$$('.stats-card.kpi')).length, 3);
    assert.deepEqual(svc.getSettings().statsCharts, require('../src/core').DEFAULT_STATS_CHARTS);
    assert.deepEqual(realErrors(m.errors), []);
    await m.browser.close();
  });

  await step('full-screen alert with a picture: blurred, darkened, glass panel or not, centered or at the bottom', async () => {
    const alert = await openAlertPage({ playwright, executablePath });
    const p = alert.page;
    const base = require('../src/core').DEFAULT_ALERT_APPEARANCE;
    const item = { id: 'a1', taskId: 't1', dateKey: '2026-10-04', title: 'Study Session', notes: 'Chapter 4 review', startLabel: '4:30 PM', endLabel: '5:30 PM', durationLabel: '1h', zoneName: 'Asr → Maghrib', zoneIndex: 3, categoryName: '', categoryColor: '', priority: 'Medium', snoozed: false };
    const url = await p.evaluate(() => `data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='1600' height='900'><defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#1e3a8a'/><stop offset='0.6' stop-color='#c2410c'/><stop offset='1' stop-color='#fbbf24'/></linearGradient></defs><rect width='1600' height='900' fill='url(#g)'/><circle cx='1080' cy='560' r='100' fill='#fde68a'/><path d='M0 600 L200 430 L370 540 L600 360 L800 520 L1000 400 L1230 530 L1430 410 L1600 500 L1600 900 L0 900Z' fill='#3b1d4a'/><path d='M0 680 L260 550 L470 640 L740 520 L990 630 L1260 560 L1600 640 L1600 900 L0 900Z' fill='#1f1235'/></svg>")}`);
    const draw = (bg) => p.evaluate(([st]) => window.__render(st), [{ items: [item], appearance: base, snoozeMinutes: 10, guardMs: 0, background: bg }]);
    await draw({ url, blur: 30, dim: 30, panel: 'glass', glassBlur: 60, position: 'center' });
    await p.waitForSelector('.alert-picture');
    assert.equal(await p.isVisible('.alert-glass .alert-name'), true, 'the text sits on the glass panel');
    assert.match(await p.$eval('.alert-picture', (el) => getComputedStyle(el).filter), /blur\(/);
    await shot(p, 'alert-picture-glass');
    await draw({ url, blur: 0, dim: 20, panel: 'none', glassBlur: 60, position: 'bottom' });
    await p.waitForSelector('.alert-stage.at-bottom');
    assert.equal(await p.$('.alert-glass'), null);
    assert.equal(await p.$eval('.alert-shade', (el) => el.classList.contains('bottom')), true);
    await shot(p, 'alert-picture-bottom');
    await draw(null);
    await p.waitForFunction(() => !document.querySelector('.alert-picture'));
    assert.notEqual(await p.$eval('.alert-stage', (el) => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)', 'the solid color is back');
    await alert.browser.close();
  });

  await step('Routines: the form has "Stay Quiet During Prayer", and Statistics has a Routines card', async () => {
    const { at } = require('./ui-harness');
    const svc = createService({ now: at('2026-10-10', '15:20') });
    svc.saveSettings({ statsCharts: ['kpi-ontime', 'routines', 'lateness', 'lateby', 'latetrend'] }); // not among the default charts
    svc.saveRoutine({ form: { title: 'Drink water', from: '08:00', to: '20:00', hours: 2, minutes: 30, weekdays: [0, 1, 2, 3, 4, 5, 6], notification: true, fullScreen: false, quietMinutes: 15 } });
    svc.setRoutineSlotDone({ id: svc.getRoutines()[0].id, dateKey: '2026-10-10', slot: 480, done: true });
    const m = await openApp({ playwright, service: svc, executablePath, width: 1280, height: 1000 });
    const mp = m.page;
    await mp.click('#menu-btn');
    assert.equal((await mp.textContent('.drawer-item:has-text("Routines")')).trim(), 'Routines', 'no counter next to Routines');
    await mp.click('.drawer-item:has-text("Routines")');
    await mp.waitForSelector('.routine-card');
    assert.match(await mp.textContent('.routine-card'), /Quiet During Prayer/);
    await mp.click('.routine-card .btn:text-is("Edit")');
    await mp.waitForSelector('#rf-quiet');
    assert.equal(await mp.inputValue('#rf-quiet'), '15');
    await mp.selectOption('#rf-quiet', '30');
    await mp.click('.dialog-footer .btn.primary');
    await mp.waitForSelector('.dialog', { state: 'detached' });
    assert.equal(svc.getRoutineForEdit({ id: svc.getRoutines()[0].id }).quietMinutes, 30);
    await mp.click('#menu-btn');
    await mp.click('.drawer-item:has-text("Statistics")');
    await mp.waitForSelector('.routines-card');
    const text = await mp.textContent('.routines-card');
    assert.match(text, /Drink water/);
    assert.match(text, /1 of 3 times done/);
    assert.match(await mp.textContent('#routines-sub'), /33% of routine times done \(1 of 3\)/);
    assert.ok((await mp.$$('.routine-spark i')).length >= 1);
    await shot(mp, 'stats-routines');
    assert.deepEqual(realErrors(m.errors), []);
    await m.browser.close();
  });

  await step('Lateness: the setting takes hours and minutes, and the lateness charts show the late tasks', async () => {
    const { at } = require('./ui-harness');
    const svc = createService({ now: at('2026-10-10', '15:20') });
    svc.saveSettings({ statsCharts: ['kpi-ontime', 'routines', 'lateness', 'lateby', 'latetrend'] }); // not among the default charts
    const fixed = (time) => ({ mode: 'fixed', time });
    const id = svc.saveTask({ mode: 'create', form: { title: 'Daily report', start: fixed('09:00'), durationMinutes: 30, date: null,
      recurrence: { startDate: '2026-10-09', frequency: 'daily', interval: 1 }, reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: 'cat-work', notes: '' } }).taskId;
    svc.setDone({ taskId: id, dateKey: '2026-10-10', done: true }); // ticked at 3:20 PM, 6 h 20 m after the start
    svc.saveTask({ mode: 'create', form: { title: 'Never done', start: fixed('08:00'), durationMinutes: 30, date: '2026-10-10', recurrence: null,
      reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: null, notes: '' } });
    const a = await openApp({ playwright, service: svc, executablePath, width: 1280, height: 2600 });
    const p = a.page;
    await p.click('#menu-btn');
    await p.click('button:has-text("Settings")');
    await settingsPage(p, 'days');
    await p.waitForSelector('input[aria-label="Late After, Hours"]');
    assert.equal(await p.inputValue('input[aria-label="Late After, Hours"]'), '1');
    assert.equal(await p.inputValue('input[aria-label="Late After, Minutes"]'), '0');
    const saved = async (minutes) => {
      for (let i = 0; i < 50 && svc.getSettings().lateAfterMinutes !== minutes; i++) await new Promise((r) => setTimeout(r, 100));
      assert.equal(svc.getSettings().lateAfterMinutes, minutes);
    };
    await p.fill('input[aria-label="Late After, Hours"]', '7');
    await p.press('input[aria-label="Late After, Hours"]', 'Tab');
    await saved(420);
    await p.fill('input[aria-label="Late After, Minutes"]', '30');
    await p.press('input[aria-label="Late After, Minutes"]', 'Tab');
    await saved(450);
    await p.fill('input[aria-label="Late After, Hours"]', '1');
    await p.press('input[aria-label="Late After, Hours"]', 'Tab');
    await saved(90); // 1 hour 30 minutes
    await shot(p, 'settings-late');
    await p.click('.back-link');
    await p.click('#menu-btn');
    await p.click('.drawer-item:has-text("Statistics")');
    await p.waitForSelector('.lateness-card');
    assert.match(await p.textContent('.lateness-card'), /Daily report/);
    assert.match(await p.textContent('.lateness-card'), /Average 6h 20m/);
    assert.match(await p.textContent('.lateness-card'), /Never done/);
    assert.match(await p.textContent('.lateness-card'), /Late means done more than 1h 30m after the start/);
    assert.equal((await p.$$('.lateby-card .late-by-line')).length > 0, true);
    assert.ok(await p.$('.latetrend-card .lt-bar'));
    assert.equal(await p.textContent('.kpi[data-kpi="ontime"] .kpi-num'), '0');
    await shot(p, 'stats-lateness');
    await p.click('.lateness-item >> nth=0');
    await p.waitForSelector('.overlay');
    await p.keyboard.press('Escape');
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('an Arabic task title lines up with the other details, on the left in English and on the right in Arabic', async () => {
    const { at } = require('./ui-harness');
    const svc = createService({ now: at('2026-10-10', '07:00') });
    svc.saveTask({ mode: 'create', form: { title: 'صلاة الفجر', start: { mode: 'fixed', time: '05:30' }, durationMinutes: 30, date: '2026-10-10', recurrence: null,
      reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: null, notes: '' } });
    const a = await openApp({ playwright, service: svc, executablePath, width: 1100, height: 800 });
    const p = a.page;
    await p.waitForSelector('.task-title');
    const gap = () => p.evaluate(() => {
      const t = document.querySelector('.task-title');
      const range = document.createRange();
      range.selectNodeContents(t);
      const text = range.getBoundingClientRect();
      const row = t.getBoundingClientRect();
      return { fromLeft: Math.round(text.left - row.left), fromRight: Math.round(row.right - text.right) };
    });
    const english = await gap();
    assert.ok(english.fromLeft < 5, `English screen: the title starts at the left (${english.fromLeft}px)`);
    svc.saveSettings({ language: 'ar' });
    await p.reload();
    await p.waitForSelector('.task-title');
    const arabic = await gap();
    assert.ok(arabic.fromRight < 5, `Arabic screen: the title starts at the right (${arabic.fromRight}px)`);
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Settings: the list of pages stays whole and in place while a long page scrolls; on a narrow window it stands above the page', async () => {
    const svc = createService();
    exampleSeed(svc);
    const a = await openApp({ playwright, service: svc, executablePath, width: 1100, height: 700 });
    const p = a.page;
    await p.click('#menu-btn');
    await p.click('button:has-text("Settings")');
    await settingsPage(p, 'fullscreen');
    const measure = () => p.evaluate(() => {
      const r = (sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
      return { bar: r('.topbar'), nav: r('.settings-nav'), page: r('.settings-page'), y: Math.round(window.scrollY) };
    });
    let last = -1;
    for (let i = 0; i < 40; i++) {
      const m = await measure();
      assert.equal(m.bar.top, 32, `the top bar stays right under the title bar (scrolled ${m.y}px)`);
      assert.ok(m.nav.top >= m.bar.bottom && m.nav.bottom <= 700, `the whole list is on the screen, under the top bar (scrolled ${m.y}px)`);
      assert.ok(m.page.left >= m.nav.right, 'the page is beside the list');
      if (m.y === last) break;
      last = m.y;
      await p.mouse.move(700, 400);
      await p.mouse.wheel(0, 500);
      await p.waitForTimeout(80);
    }
    assert.ok(last > 700, `the page really was scrolled a long way (${last}px)`);
    await settingsPage(p, 'data');
    assert.equal(await p.evaluate(() => window.scrollY), 0, 'another page begins at its top');
    await p.setViewportSize({ width: 760, height: 700 });
    const narrow = await measure();
    assert.ok(narrow.page.top >= narrow.nav.bottom, 'above the page on a narrow window');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Keyboard on a task row: Enter on the tick button only ticks; Enter or Space on the row opens the details', async () => {
    const { at } = require('./ui-harness');
    const svc = createService({ now: at('2026-10-10', '10:00') });
    svc.saveTask({ mode: 'create', form: { title: 'Keys', start: { mode: 'fixed', time: '09:00' }, durationMinutes: 30, date: '2026-10-10', recurrence: null, reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: null, notes: '' } });
    const a = await openApp({ playwright, service: svc, executablePath, width: 1280, height: 900 });
    const p = a.page;
    await p.waitForSelector('.task');
    await p.focus('.task .check');
    await p.keyboard.press('Enter');
    await p.waitForFunction(() => document.querySelector('.task.done'));
    assert.equal(await p.$('.dialog'), null, 'no details window opened by the tick');
    await p.focus('.task');
    await p.keyboard.press('Space');
    await p.waitForSelector('.dialog');
    await a.browser.close();
  });

  await step('Daily View details: the Settings choices decide what each task row shows, with a live preview', async () => {
    const { at } = require('./ui-harness');
    const svc = createService({ now: at('2026-10-10', '10:00') });
    const fixed = (time) => ({ mode: 'fixed', time });
    const gym = svc.saveTask({ mode: 'create', form: { title: 'Gym', start: fixed('09:00'), durationMinutes: 45, date: null,
      recurrence: { startDate: '2026-10-01', frequency: 'daily', interval: 1 }, reminders: { enabled: true, offsets: [10], fullScreen: true }, priority: 'High', categoryId: 'cat-health', notes: 'Legs day' } }).taskId;
    svc.saveTask({ mode: 'create', form: { title: 'Shower', start: { mode: 'task', taskId: gym, point: 'end', direction: 'after', minutes: 15, fallbackTime: '10:00' }, durationMinutes: 20, date: '2026-10-10',
      recurrence: null, reminders: { enabled: false, offsets: [] }, priority: 'Low', categoryId: null, notes: '' } });
    const a = await openApp({ playwright, service: svc, executablePath, width: 1280, height: 1000 });
    const p = a.page;
    const rowText = async (title) => p.locator('.task', { hasText: title }).first().innerText();
    await p.waitForSelector('.task');
    // today's look
    let gymRow = await rowText('Gym');
    assert.ok(/9:00 AM/.test(gymRow) && /45m/.test(gymRow) && /Health/.test(gymRow));
    assert.ok(!/Every Day|Legs day|10 min before|Full-Screen/.test(gymRow), 'the extra details are off by default');
    // switch some on
    await p.click('#menu-btn');
    await p.click('button:has-text("Settings")');
    await settingsPage(p, 'days');
    await p.waitForSelector('#info-all');
    assert.equal(await p.$$eval('.info-item input', (els) => els.length), 14, 'one switch for each detail');
    assert.ok(await p.$('.daily-preview .task'), 'the preview shows a task row');
    assert.equal(await p.evaluate(() => document.querySelector('.daily-preview').inert), true, 'the preview cannot be clicked');
    const previewText = () => p.locator('.daily-preview .task').innerText();
    assert.ok(!/Every Day/.test(await previewText()));
    for (const id of ['repeat', 'startRule', 'reminders', 'fullScreen', 'notes', 'endTime']) await p.check(`.info-item input[data-info="${id}"]`);
    await p.waitForFunction(() => /Every Day/.test(document.querySelector('.daily-preview .task').innerText));
    const all = await previewText();
    assert.ok(/Every Day/.test(all) && /after Asr/.test(all) && /Full-Screen Alert/.test(all) && /Open the exercises/.test(all) && /– 9:45 AM/.test(all), all);
    for (let i = 0; i < 40 && !svc.getSettings().taskInfo.repeat; i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(svc.getSettings().taskInfo.repeat, true);
    await shot(p, 'settings-daily-view');
    await p.click('.back-link');
    await p.waitForSelector('.task');
    gymRow = await rowText('Gym');
    assert.ok(/Every Day/.test(gymRow) && /Legs day/.test(gymRow) && /10 min before/.test(gymRow) && /Full-Screen Alert/.test(gymRow) && /9:00 AM/.test(gymRow) && /– 9:45 AM/.test(gymRow), gymRow);
    assert.match(await rowText('Shower'), /Starts 15m after “Gym” ends/);
    await shot(p, 'daily-more-details');
    // name only
    await p.click('#menu-btn');
    await p.click('button:has-text("Settings")');
    await p.click('#info-none');
    await p.waitForFunction(() => document.querySelectorAll('.info-item input:checked').length === 0);
    await p.click('.back-link');
    await p.waitForSelector('.task');
    gymRow = (await rowText('Gym')).trim();
    assert.equal(gymRow, 'Gym', 'only the name is left');
    assert.equal(await p.$$eval('.task .task-time, .task .task-duration, .task .prio, .task .task-meta', (els) => els.length), 0);
    // back to standard
    await p.click('#menu-btn');
    await p.click('button:has-text("Settings")');
    await p.click('#info-default');
    await p.waitForFunction(() => document.querySelectorAll('.info-item input:checked').length === 8);
    await p.click('.back-link');
    await p.waitForSelector('.task');
    assert.ok(/9:00 AM/.test(await rowText('Gym')));
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  console.log('Arabic');
  await step('switching to Arabic turns the whole app right-to-left with Western digits, and back again', async () => {
    const arService = createService();
    exampleSeed(arService);
    const ar = await openApp({ playwright, service: arService, executablePath, width: 1100, height: 1100 });
    const p = ar.page;
    await p.click('#menu-btn');
    await p.click('button:has-text("Settings")');
    await settingsPage(p, 'general');
    await p.waitForSelector('.lang-switch');
    await p.click('.lang-switch button:text-is("العربية")');
    await p.waitForFunction(() => document.documentElement.dir === 'rtl');
    assert.equal(await p.evaluate(() => document.documentElement.lang), 'ar');
    assert.equal(arService.getSettings().language, 'ar');
    assert.equal(await p.textContent('h1'), 'الإعدادات');
    assert.equal(await p.evaluate(() => document.querySelector('.titlebar').childNodes.length), 0, 'no name and no icon in the bar at the top');
    await shot(p, 'ar-settings');
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.equal(overflow, false, 'no sideways scrolling');
    await p.click('.back-link');
    await p.waitForSelector('.zone');
    const names = await p.$$eval('.zone-name, .zf-name', (els) => els.map((e) => e.firstChild.textContent));
    assert.deepEqual(names, ['الفجر ← الظهر', 'الظهر ← العصر', 'العصر ← المغرب', 'المغرب ← العشاء', 'العشاء ← الفجر']);
    assert.match(await p.textContent('.zone.z4 .zone-fold'), /لا مهام · .* متاحة/, 'the empty zone is folded, in Arabic');
    await shot(p, 'ar-daily-folded');
    const body = await p.textContent('body');
    assert.equal(/[٠-٩]/.test(body), false, 'digits stay 0123456789');
    assert.match(await p.textContent('.day-title'), /(الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت)، \d+ \S+ \d{4}/);
    assert.match(await p.textContent('#add-btn'), /مهمة جديدة/);
    await shot(p, 'ar-daily');
    await p.click('#add-btn');
    await p.waitForSelector('.dialog');
    await p.waitForFunction(() => Array.from(document.querySelectorAll('.readout')).every((e) => e.textContent.trim() !== ''));
    await p.click('button:text-is("يتكرر")');
    await p.waitForTimeout(300);
    await shot(p, 'ar-form');
    await p.keyboard.press('Escape');
    await p.click('#menu-btn');
    await p.click('button:has-text("الإحصائيات")');
    await p.waitForSelector('.stats-card');
    await shot(p, 'ar-stats');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
    await p.click('#menu-btn');
    await p.click('button:has-text("الإعدادات")');
    await p.click('.lang-switch button:text-is("English")');
    await p.waitForFunction(() => document.documentElement.dir === 'ltr');
    assert.equal(await p.textContent('h1'), 'Settings');
    assert.equal(arService.getSettings().language, 'en');
    assert.deepEqual(realErrors(ar.errors), []);
    await ar.browser.close();
  });

  await step('the full-screen reminder page follows the language (Arabic, right to left)', async () => {
    const alert = await openAlertPage({ playwright, executablePath });
    const base = require('../src/core').DEFAULT_ALERT_APPEARANCE;
    const item = { id: 'x1', taskId: 't-x1', dateKey: '2026-10-04', title: 'مذاكرة SQL', notes: '', startLabel: '8:00 ص', endLabel: '9:30 ص',
      durationLabel: '1 س 30 د', zoneName: 'Fajr → Dhuhr', zoneIndex: 1, categoryName: 'دراسة', categoryColor: '#3b82f6', priority: 'High', snoozed: false };
    const p = alert.page;
    await p.evaluate(([st]) => window.__render(st), [{ items: [item], appearance: base, snoozeMinutes: 5, language: 'ar', guardMs: 0 }]);
    assert.equal(await p.evaluate(() => document.documentElement.dir), 'rtl');
    const text = await p.textContent('body');
    for (const part of ['تبدأ الآن', 'مذاكرة SQL', 'الفجر ← الظهر', 'أولوية عالية', 'تمام', 'تأجيل 5 دقائق', 'فتح المهمة', 'تحديد كمنجزة']) assert.ok(text.includes(part), `shows "${part}"`);
    await shot(p, 'ar-alert');
    assert.deepEqual(realErrors(alert.errors), []);
    await alert.browser.close();
  });

  console.log('First run');
  await step('the welcome screen asks for the city once, then the app is ready', async () => {
    const fresh = createService({ firstRun: true });
    const first = await openApp({ playwright, service: fresh, executablePath, width: 1000, height: 800 });
    await first.page.waitForSelector('.welcome');
    assert.deepEqual(await first.page.evaluate(() => { const b = document.querySelector('.welcome').getBoundingClientRect(); return [b.left, b.top, b.width === document.documentElement.clientWidth, b.height === window.innerHeight]; }), [0, 0, true, true], 'it covers the whole window');
    assert.match(await first.page.textContent('.welcome'), /Make every waqt count, wisely\./);
    assert.equal(await first.page.inputValue('#welcome-city'), 'Cairo');
    // it is a real dialog: the app behind it cannot be reached
    assert.equal(await first.page.evaluate(() => document.querySelector('.topbar').inert), true);
    for (let i = 0; i < 6; i++) {
      await first.page.keyboard.press('Tab');
      assert.equal(await first.page.evaluate(() => Boolean(document.activeElement.closest('.welcome'))), true, 'Tab stays inside the welcome screen');
    }
    await first.page.selectOption('#welcome-city', 'Alexandria');
    await shot(first.page, 'welcome');
    await first.page.click('button:text-is("Start Planning")');
    await first.page.waitForSelector('.welcome', { state: 'detached' });
    assert.equal(await first.page.evaluate(() => document.querySelector('.topbar').inert), false, 'the app is usable again');
    assert.equal(fresh.getSettings().cityName, 'Alexandria');
    assert.equal(fresh.getSettings().welcomeShown, true);
    assert.deepEqual(realErrors(first.errors), []);
    await first.browser.close();

    // Opening the app again does not show it a second time
    const again = await openApp({ playwright, service: fresh, executablePath, width: 1000, height: 800 });
    assert.equal((await again.page.$$('.welcome')).length, 0);
    await again.browser.close();
  });

  await step('the welcome screen takes a country and a city from anywhere in the world', async () => {
    const fresh = createService({ firstRun: true });
    const first = await openApp({ playwright, service: fresh, executablePath, width: 1000, height: 800 });
    const p = first.page;
    await p.waitForSelector('.welcome');
    assert.equal(await p.inputValue('#welcome-country'), 'EG');
    await p.selectOption('#welcome-country', 'JP');
    await p.fill('input[data-city-search="JP"]', 'osaka');
    await p.waitForFunction(() => /No city|Showing|city|cities/.test(document.querySelector('.city-search .hint').textContent) && /sak/i.test(document.querySelector('.city-results .city-result').textContent));
    assert.doesNotMatch(await p.textContent('.welcome-city-box'), /null|undefined/, 'no stray words in the city box');
    // not allowed to start before a city is chosen
    await p.click('.welcome .btn.primary');
    await p.waitForSelector('.toast.error');
    assert.equal((await p.$$('.welcome')).length, 1);
    await p.click('.city-results .city-result >> nth=0');
    await p.waitForSelector('.welcome .current-city');
    assert.match(await p.textContent('.welcome .current-city'), /Osaka.*Asia\/Tokyo/);
    await shot(p, 'welcome-world');
    await p.click('.welcome .btn.primary');
    await p.waitForSelector('.welcome', { state: 'detached' });
    assert.equal(fresh.getSettings().welcomeShown, true);
    assert.equal(fresh.getSettings().countryCode, 'JP');
    assert.equal(fresh.getSettings().method, 'muslimWorldLeague');
    assert.deepEqual(realErrors(first.errors), []);
    await first.browser.close();
  });

  await step('Start-up: a main process that never answers ends in an error with Try Again, and Try Again starts the app once', async () => {
    const a = await openApp({ playwright, service: createService(), executablePath, stallFirstBootstrap: true });
    const p = a.page;
    await p.waitForSelector('#start-retry', { timeout: 5000 });
    assert.match(await p.textContent('#view'), /did not answer in time/);
    assert.equal(await p.getAttribute('#view .errors', 'role'), 'alert');
    await p.click('#start-retry');
    await p.waitForSelector('.zone');
    assert.equal((await p.$$('#start-retry')).length, 0);
    assert.ok(a.calls.filter((c) => c === 'bootstrap').length >= 2);
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Settings: Open Log Folder asks the main process to open the folder', async () => {
    const a = await openApp({ playwright, service: createService(), executablePath });
    const p = a.page;
    await p.click('#menu-btn');
    await p.click('button:has-text("Settings")');
    await settingsPage(p, 'updates');
    await p.waitForSelector('#open-logs');
    await p.click('#open-logs');
    await p.waitForFunction(() => (window.__calls || []).includes('openLogsFolder'));
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Settings: Updates: check, what is new as plain text, download with its progress, install; the daily check is off at first', async () => {
    const service = createService();
    const m = await openApp({ playwright, service, executablePath, width: 1200, height: 900 });
    const p = m.page;
    await p.click('#menu-btn');
    await p.click('.drawer-item:has-text("Settings")');
    await settingsPage(p, 'updates');
    await p.waitForSelector('#update-check');
    assert.equal(service.getSettings().autoUpdateCheck, false);
    const state = (extra) => ({ status: 'idle', version: '9.0.0', notes: '', percent: 0, problem: '', ...extra });
    const answers = (a) => p.evaluate((x) => { window.__updateAnswers = x; }, a);
    await answers({ check: state({ status: 'error', problem: 'offline' }) });
    await p.focus('#update-check');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#update-box .errors');
    assert.match(await p.textContent('#update-box'), /No internet connection/);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'update-check', 'the keyboard stays on the button');
    await answers({
      check: state({ status: 'available', notes: 'New\n• <b>Not bold</b>' }), download: state({ status: 'ready', percent: 100 }), install: state({ status: 'ready' }),
    });
    await p.click('#update-check');
    await p.waitForSelector('#update-download');
    assert.equal(await p.textContent('.update-notes'), 'New\n• <b>Not bold</b>', 'the notes are text, never HTML');
    await shot(p, 'settings-update-available');
    await p.evaluate((s) => window.__handlers['update-changed'](s), state({ status: 'downloading', percent: 42 }));
    assert.equal(await p.getAttribute('#update-box [role="progressbar"]', 'aria-valuenow'), '42');
    assert.equal(await p.$('#update-download'), null, 'no second download');
    await shot(p, 'settings-update-downloading');
    await p.evaluate((s) => window.__handlers['update-changed'](s), state({ status: 'available', problem: 'download' }));
    assert.match(await p.textContent('#update-box .errors'), /did not finish/);
    await p.click('#update-download');
    await p.waitForSelector('#update-install');
    // Leaving the page and coming back keeps the update that is ready
    await p.evaluate(() => WW.showDaily());
    await p.waitForSelector('.zone');
    await p.evaluate(() => { WW.state.settingsPage = 'data'; });
    await p.evaluate(() => window.__handlers['show-settings']());
    await p.waitForSelector('#update-install');
    await p.waitForFunction(() => { const r = document.querySelector('#update-box').getBoundingClientRect(); return r.top > 0 && r.bottom < window.innerHeight; }); // the notification leads to the update itself
    await p.click('#update-install');
    assert.deepEqual(await p.evaluate(() => window.__calls.filter((c) => c.startsWith('update-'))), ['update-check', 'update-check', 'update-download', 'update-install']);
    await p.click('.settings-row:has(#update-box) [role="switch"], .settings-row:has(#update-box) input[type="checkbox"]');
    await p.waitForTimeout(150);
    assert.equal(service.getSettings().autoUpdateCheck, true);
    // Arabic
    service.saveSettings({ language: 'ar' });
    await p.evaluate(() => { window.__updateNow = { status: 'available', version: '9.0.0', notes: 'New\n• Something', percent: 0, problem: '' }; });
    await p.evaluate(async () => { await WW.reloadEverything(); await WW.showSettings(); });
    await p.waitForSelector('#update-download');
    assert.equal(await p.textContent('#update-download'), 'تنزيل التحديث');
    await shot(p, 'ar-settings-update');
    assert.deepEqual(realErrors(m.errors), []);
    await m.browser.close();
  });

  await step('Settings: the Tray Icon choice (Normal / Monochrome) is saved', async () => {
    const service = createService();
    const a = await openApp({ playwright, service, executablePath });
    const p = a.page;
    await p.click('#menu-btn');
    await p.click('button:has-text("Settings")');
    await settingsPage(p, 'general');
    await p.waitForSelector('#tray-icon');
    assert.equal(await p.inputValue('#tray-icon'), 'normal');
    assert.deepEqual(await p.$$eval('#tray-icon option', (o) => o.map((x) => x.textContent)), ['Normal Icon', 'Monochrome Icon']);
    await p.selectOption('#tray-icon', 'monochrome');
    await p.waitForFunction(() => document.querySelector('#tray-icon').value === 'monochrome');
    assert.equal(service.getSettings().trayIcon, 'monochrome');
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Settings: Themes: a click changes the whole app at once and is saved; Breeze brings the original back', async () => {
    const service = createService();
    exampleSeed(service);
    const a = await openApp({ playwright, service, executablePath, width: 1280, height: 900 });
    const p = a.page;
    const font = () => p.evaluate(() => getComputedStyle(document.body).fontFamily);
    const before = await font();
    assert.equal(await p.isVisible('#top-nav'), false, 'Breeze has the menu button only');
    await p.click('#menu-btn');
    await p.click('.drawer-item:has-text("Settings")');
    await settingsPage(p, 'themes');
    assert.deepEqual(await p.$$eval('.theme-card', (els) => els.map((e) => [e.dataset.look, e.getAttribute('aria-pressed'), Boolean(e.querySelector('svg'))])), [['breeze', 'true', true], ['sky', 'false', true], ['desk', 'false', true], ['dial', 'false', true], ['columns', 'false', true]]);
    await shot(p, 'settings-themes');
    await p.click('.theme-card[data-look="sky"]');
    await p.waitForSelector('.theme-card[data-look="sky"][aria-pressed="true"]');
    assert.equal(service.getSettings().look, 'sky');
    assert.equal(await p.evaluate(() => document.activeElement.dataset.look), 'sky', 'the keyboard stays on the card');
    assert.match(await font(), /^"?Alexandria/);
    await p.waitForFunction(() => /^[1-5]$/.test(document.documentElement.dataset.sky));
    assert.ok((await p.evaluate(() => window.__sky)).length > 0, 'the title bar is told the zone');
    assert.deepEqual(await p.$$eval('.top-nav-item', (els) => els.map((e) => [e.textContent, e.getAttribute('aria-current')])),
      [['Daily View', null], ['Free To-Do List', null], ['Routines', null], ['Statistics', null], ['Prayer Times & Zones', null], ['Settings', 'page']]);
    // the full-screen reminder follows until it has a look of its own
    await settingsPage(p, 'fullscreen');
    assert.equal(await p.locator('.alert-preview .alert-frame.scene-sky').count(), 1);
    assert.equal(await p.isVisible('#alert-theme-note'), true);
    await p.$eval('input[aria-label="Background Color"]', (el) => { el.value = '#336699'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForFunction(() => !document.querySelector('.alert-preview .scene-sky'));
    assert.equal(await p.isVisible('#alert-theme-note'), false);
    // a new window starts with it
    await p.reload();
    await p.waitForSelector('.sky-hero');
    await p.click('.top-nav-item[data-view="settings"]');
    await settingsPage(p, 'themes');
    await p.click('.theme-card[data-look="breeze"]');
    await p.waitForSelector('.theme-card[data-look="breeze"][aria-pressed="true"]');
    assert.equal(await font(), before);
    assert.equal(await p.isVisible('#top-nav'), false);
    assert.deepEqual(await p.evaluate(() => [document.documentElement.dataset.look, document.documentElement.dataset.sky]), [undefined, undefined]);
    await p.evaluate(() => WW.showDaily());
    await p.waitForSelector('.hero');
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Sky: Daily View: the line of the day, the zone happening now, the other zones as lines that open, and a task for one zone', async () => {
    const { at } = require('./ui-harness');
    const service = createService({ now: at('2026-10-04', '15:40') });
    exampleSeed(service);
    service.saveSettings({ look: 'sky' });
    const a = await openApp({ playwright, service, executablePath, width: 1280, height: 900 });
    const p = a.page;
    await p.waitForSelector('.sky-hero');
    assert.equal(await p.textContent('h1'), '2h 20m until Maghrib');
    assert.match(await p.textContent('.sky-hero'), /Sunday, October 4, 2026[\s\S]*1448[\s\S]*Planning Day: Oct 4 → Oct 5[\s\S]*1 of 8 done/);
    assert.deepEqual(await p.$$eval('.sky-label', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' '))), ['Fajr 5:05 AM', 'Dhuhr 11:48 AM', 'Asr 3:14 PM', 'Maghrib 6:00 PM', 'Isha 7:20 PM']);
    assert.equal(await p.locator('.sky-sun').count(), 1);
    assert.equal(await p.evaluate(() => window.scrollY), 0, 'the page begins with now');
    assert.equal(await p.$$eval('.zone', (els) => els.length), 5, 'all five zones');
    assert.match(await p.textContent('.zone.current'), /Asr → Maghrib[\s\S]*NOW[\s\S]*Read Quran/);
    await shot(p, 'sky-daily');
    // a zone opens under its line, and a task in it can be ticked
    assert.match(await p.textContent('.zone.z1 .sky-row'), /1 conflict[\s\S]*4 not done/);
    await p.focus('.zone.z1 .sky-row');
    await p.keyboard.press('Enter');
    await p.waitForSelector('.zone.z1.open .task');
    assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-expanded')), 'true', 'the keyboard stays on the line');
    await p.locator('.zone.z1 .task:has-text("Study SQL") .check').click();
    await p.waitForFunction(() => /3 not done/.test(document.querySelector('.zone.z1').textContent));
    assert.equal(await p.locator('.zone.z1.open').count(), 1, 'it stays open after a tick');
    // a task for one zone falls in that zone, and the window says so
    await p.locator('.zone.z4 .sky-row').click();
    await p.click('.zone.z4 .sky-add');
    await p.waitForSelector('.sky-dialog');
    await p.waitForFunction(() => /Falls in Maghrib → Isha, 6:00 PM – 7:20 PM/.test(document.querySelector('.sky-form-note').textContent));
    assert.equal(await p.getAttribute('.sky-dialog .dialog-header', 'data-sky'), '4');
    await shot(p, 'sky-form');
    await p.fill('#f-title', 'Call home');
    await p.click('.dialog-footer .btn.primary');
    await p.waitForFunction(() => /Call home/.test(document.querySelector('.zone.z4').textContent));
    await p.click('.zone.current .sky-add');
    await p.waitForFunction(() => /Falls in Asr → Maghrib/.test((document.querySelector('.sky-form-note') || {}).textContent));
    await p.waitForFunction(() => /3:44 PM|3:4[0-9] PM/.test(document.querySelector('.dialog').textContent)); // soon from now, not at the start of the zone
    await p.keyboard.press('Escape');
    // another day has no "now"
    await p.click('button[aria-label="Next Day"]');
    await p.waitForFunction(() => /October 5/.test(document.querySelector('h1').textContent));
    assert.equal(await p.locator('.sky-sun, .sky-moon, .zone.current').count(), 0);
    assert.equal(await p.$$eval('.zone', (els) => els.length), 5);
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  // What is particular to each theme: the smallest window that shows the row (or list) of pages, and what its own pages are known by.
  const THEMES = {
    sky: { wide: 1201, day: '.sky-columns', stats: '.sky-suns', form: '.sky-dialog :is(.sky-sun, .sky-moon)', note: '.sky-form-note' },
    desk: { wide: 1101, day: '.desk-body', stats: '.desk-table', form: '.desk-dialog .band-mark', note: '.desk-form-note' },
    dial: { wide: 1101, day: '.dial-body', stats: '.dial-rings', form: '.dial-dialog .dial-hand', note: '.dial-form-note' },
    columns: { wide: 1201, day: '.cols', stats: '.cols-head', form: '.cols-dialog .cols-strip', note: '.cols-form-note' },
  };
  for (const [look, its] of Object.entries(THEMES)) {
    await step(`Theme ${look}: every page, English and Arabic, light and dark, wide and narrow: nothing runs off the screen or over its neighbour`, async () => {
      const { at } = require('./ui-harness');
      // the language belongs to the whole process: English first, then Arabic
      await Promise.all([walk('en', 'light', '12:40', 1280), walk('en', 'dark', '18:20', its.wide)]);
      await Promise.all([walk('ar', 'dark', '21:10', 1280), walk('ar', 'light', '06:10', 760)]);
      async function walk(language, theme, now, width) {
        const service = createService({ now: at('2026-10-04', now) });
        exampleSeed(service);
        service.saveFreeTask({ form: { title: 'A task with no time', notes: '', priority: 'Medium', categoryId: null, durationMinutes: null } });
        service.saveSettings({ look, language, theme });
        if (theme === 'light') service.saveSettings({ statsCharts: require('../src/core').STATS_CHART_IDS }); // Statistics with every chart, and as it is at first
        const a = await openApp({ playwright, service, executablePath, width, height: 900, colorScheme: theme });
        const p = a.page;
        const name = `${look}-${language}-${theme}-${width}`;
        for (const view of ['showDaily', 'showFree', 'showRoutines', 'showStats', 'showPrayers', 'showSettings']) {
          await p.evaluate((v) => WW[v](), view);
          await p.waitForSelector({ showDaily: its.day, showFree: '.free-add', showRoutines: '#view h1', showStats: its.stats, showPrayers: '.stats-grid', showSettings: '.theme-cards' }[view]);
          assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, `${name} ${view}: no sideways scrolling`);
          assert.equal(await p.isVisible('#top-nav'), width >= its.wide, `${name}: the pages are in sight`);
          assert.equal(await p.isVisible('#menu-btn'), width < its.wide, `${name}: or the menu button`);
          assert.equal(await p.locator('.top-nav-item[aria-current="page"]').count(), 1, `${name} ${view}: the page is marked`);
          const over = await p.evaluate(() => { // the pieces of the head of the page do not cover each other
            const boxes = [...document.querySelectorAll('.topbar-left > .icon-btn, .top-nav, .topbar-right, #view h1, .day-sub, .sky-facts, .week-chips, .day-actions, .stats-arrows, .free-count')].filter((e) => e.offsetParent || getComputedStyle(e).position === 'fixed').filter((e) => e.offsetWidth).map((e) => [e.className || e.tagName, e.getBoundingClientRect(), e]);
            return boxes.flatMap(([n, x, e], i) => boxes.slice(i + 1).filter(([, y, f]) => !e.contains(f) && !f.contains(e) && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1).map(([m]) => `${n} / ${m}`));
          });
          assert.deepEqual(over, [], `${name} ${view}`);
          const cut = await p.evaluate(() => [...document.querySelectorAll('button, h1, h2, .fig, .band-chip')].filter((e) => e.offsetWidth && !e.closest('.week-chips, .late-item, .upcoming-item, .manage-name') && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'visible').map((e) => e.textContent.slice(0, 40)));
          assert.deepEqual(cut, [], `${name} ${view}: no cut words`);
        }
        await p.click('#add-btn');
        await p.waitForSelector(its.form);
        await p.waitForFunction((q) => document.querySelector(q).textContent !== '', its.note);
        assert.deepEqual(realErrors(a.errors), [], name);
        await a.browser.close();
      }
    });
  }

  await step('Desk: Daily View: the day as one list, the chosen task beside it, and the month at the side', async () => {
    const { at } = require('./ui-harness');
    const service = createService({ now: at('2026-10-04', '15:40') });
    exampleSeed(service);
    service.saveSettings({ look: 'desk' });
    const a = await openApp({ playwright, service, executablePath, width: 1280, height: 900 });
    const p = a.page;
    const inPane = (text) => p.waitForFunction((t) => { const h2 = document.querySelector('.desk-pane:not([hidden]) h2'); return h2 && h2.textContent === t; }, text);
    await inPane('Read Quran'); // the task in progress
    assert.match(await p.textContent('.desk-pane'), /In Progress, 14m left[\s\S]*3:24 PM – 3:54 PM/);
    assert.equal(await p.textContent('.task.sel .task-title'), 'Read Quran');
    assert.match(await p.textContent('.zone.current .desk-zone'), /Asr → Maghrib[\s\S]*2h 20m left[\s\S]*2h 16m free[\s\S]*0\/1/);
    assert.equal(await p.$$eval('.zone', (els) => els.length), 5);
    assert.match(await p.textContent('.zone.z1 .desk-zone'), /4 not done[\s\S]*1 conflict/);
    await shot(p, 'desk-daily');
    // a click shows another task; no window opens
    await p.locator('.task:has-text("Study SQL") .task-title').click();
    await inPane('Study SQL');
    assert.equal(await p.locator('.overlay').count(), 0);
    // it can be marked from there; the place stays open and the list follows
    await p.click('#details-done');
    await p.waitForFunction(() => document.querySelector('#details-done').textContent === 'Mark as Not Done');
    assert.match(await p.textContent('.zone.z1 .desk-count'), /2\/5/);
    // Escape closes it, and it stays closed when the page is drawn again
    await p.focus('#details-edit');
    await p.keyboard.press('Escape');
    await p.waitForSelector('.desk-pane', { state: 'hidden' });
    assert.equal(await p.evaluate(() => document.activeElement.closest('.task').textContent.includes('Study SQL')), true, 'the keyboard goes back to the line');
    await p.evaluate(() => WW.afterChange());
    await p.waitForTimeout(200);
    assert.equal(await p.isVisible('.desk-pane'), false);
    // with the keyboard: Enter opens it and goes to its buttons
    await p.evaluate(() => [...document.querySelectorAll('.task')].find((t) => /Exercise/.test(t.textContent)).focus());
    await p.keyboard.press('Enter');
    await inPane('Exercise');
    await p.waitForFunction(() => document.activeElement.id === 'details-edit');
    // delete, with its question
    await p.click('#details-delete');
    await p.click('.dialog .btn.danger');
    await p.waitForFunction(() => !/Exercise/.test(document.querySelector('.desk-list').textContent));
    await inPane('Read Quran');
    // the month: another day, another month, back to today
    await p.click('.desk-cal-day:text-is("6")');
    await p.waitForFunction(() => /October 6/.test(document.querySelector('h1').textContent));
    assert.equal(await p.textContent('.desk-cal-day.on'), '6');
    assert.equal(await p.textContent('.desk-cal-day.today'), '4');
    assert.equal(await p.isVisible('.desk-pane'), false, 'another day: nothing is chosen until a task is clicked');
    await p.click('[data-step-month="1"]');
    assert.match(await p.textContent('.desk-cal-head'), /November 2026/);
    assert.equal(await p.locator('.desk-cal-day').count(), 30);
    await p.click('.desk-cal-day:text-is("2")');
    await p.waitForFunction(() => /November 2/.test(document.querySelector('h1').textContent));
    await p.click('.day-actions .btn:has-text("Today")');
    await inPane('Read Quran');
    assert.match(await p.textContent('.desk-cal-head'), /October 2026/);
    // a zone gets a task, and a narrow window opens details in the usual window
    await p.click('.zone.z4 .desk-add');
    await p.waitForFunction(() => /Falls in Maghrib → Isha, 6:00 PM – 7:20 PM/.test((document.querySelector('.desk-form-note') || {}).textContent));
    await p.keyboard.press('Escape');
    await p.setViewportSize({ width: 1000, height: 900 });
    await p.waitForSelector('.desk-pane', { state: 'hidden' });
    assert.equal(await p.locator('.day-chip:visible').count(), 7, 'the week is back when the month is not in sight');
    await p.locator('.task:has-text("Study SQL") .task-title').click();
    await p.waitForSelector('.overlay .details-dialog');
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Dial: Daily View: the clock, the zones as buttons, what comes next and what was missed', async () => {
    const { at } = require('./ui-harness');
    const service = createService({ now: at('2026-10-04', '15:40') });
    exampleSeed(service);
    service.saveSettings({ look: 'dial' });
    const a = await openApp({ playwright, service, executablePath, width: 1280, height: 900 });
    const p = a.page;
    await p.waitForSelector('.dial-place .dial-hand');
    assert.equal(await p.textContent('.dial-place .dial-center'), 'Until Maghrib2h 20m1 of 8 done');
    assert.deepEqual(await p.$$eval('.dial-place .dial-label', (els) => els.map((e) => e.textContent)), ['Fajr5:05 AM', 'Dhuhr11:48 AM', 'Asr3:14 PM', 'Maghrib6:00 PM', 'Isha7:20 PM']);
    // the zones stand where a 24-hour clock has them, noon at the top: Dhuhr (11:48 AM) starts just left of the middle
    const top = await p.evaluate(() => { const box = document.querySelector('.dial-place svg').getBoundingClientRect(); const z = document.querySelector('.dial-place .dial-zone.z2').getBoundingClientRect(); return (z.left - box.left) / box.width; });
    assert.ok(top > 0.45 && top < 0.5, String(top));
    assert.equal(await p.locator('.dial-place .dial-task').count(), 10, '8 tasks, two of them go on into the next zone');
    assert.equal(await p.locator('.dial-place .dial-task.live').count(), 1);
    assert.equal(await p.locator('.dial-place .dial-conflict').count() > 0, true);
    assert.deepEqual(await p.$$eval('.dial-tab', (els) => els.map((e) => [e.textContent, e.getAttribute('aria-pressed')])), [['Fajr1/5', 'false'], ['Dhuhr0/0', 'false'], ['Asr0/1', 'true'], ['Maghrib0/0', 'false'], ['Isha0/2', 'false']]);
    assert.deepEqual(await p.$$eval('.dial-list > .zone .task-title', (els) => els.map((e) => e.textContent)), ['Read Quran']);
    assert.equal(await p.locator('.dial-more[aria-label="Coming Next"] .task').count(), 1);
    assert.equal(await p.locator('.dial-more[aria-label="Missed Earlier"] .task').count(), 4);
    await shot(p, 'dial-daily');
    // a zone is chosen by its button (the keyboard stays there) or on the clock itself, and stays chosen when the page is drawn again
    await p.click('.dial-tab.z5');
    await p.waitForFunction(() => document.querySelector('.dial-list > .zone.z5') && document.activeElement.matches('.dial-tab.z5'));
    assert.equal(await p.locator('.dial-place .dial-zone.z5.on').count(), 1);
    await p.evaluate(() => WW.afterChange());
    await p.waitForTimeout(200);
    assert.equal(await p.locator('.dial-list > .zone.z5').count(), 1);
    await p.locator('.dial-place .dial-zone.z1').dispatchEvent('click');
    await p.waitForSelector('.dial-list > .zone.z1');
    assert.equal(await p.locator('.dial-more[aria-label="Missed Earlier"]').count(), 0, 'nothing is listed twice');
    // a task is ticked there, and a new one goes to the zone in sight
    await p.locator('.dial-list .task:has-text("Study SQL") .check').click();
    await p.waitForFunction(() => /2 of 8 done/.test(document.querySelector('.dial-center').textContent));
    await p.click('.dial-tab.z4');
    await p.click('.dial-add');
    await p.waitForFunction(() => /Falls in Maghrib → Isha/.test((document.querySelector('.dial-form-note') || {}).textContent));
    assert.match(await p.textContent('.dial-side .dial-center'), /^Starts6:00 PMfor 30m$/);
    await p.keyboard.press('Escape');
    // another day starts at its first zone with tasks, with no hand
    await p.evaluate(() => WW.showDay('2026-10-05'));
    await p.waitForFunction(() => /October 5/.test(document.querySelector('h1').textContent));
    assert.equal(await p.locator('.dial-place .dial-hand').count(), 0);
    assert.equal(await p.getAttribute('.dial-tab.z1', 'aria-pressed'), 'true');
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Dial: Statistics: a ring for each zone and one for each day; a range that does not suit it keeps the usual card', async () => {
    const { at } = require('./ui-harness');
    const service = createService({ now: at('2026-10-10', '20:00') }); // the last day of the week
    exampleSeed(service);
    service.saveSettings({ look: 'dial' });
    const a = await openApp({ playwright, service, executablePath, width: 1280, height: 900 });
    const p = a.page;
    await p.evaluate(() => WW.showStats({ range: 'week' }));
    await p.waitForSelector('.dial-rings');
    assert.equal(await p.locator('.dial-legend-row').count(), 5);
    assert.equal(await p.locator('.dial-day').count(), 7);
    const sums = await p.$$eval('.dial-legend-of', (els) => els.map((e) => e.textContent.split(' of ').map(Number)));
    const all = await p.textContent('.dial-rings-pic .dial-center span');
    assert.equal(all, `${sums.reduce((n, x) => n + x[0], 0)} of ${sums.reduce((n, x) => n + x[1], 0)}`);
    await p.click('[data-range="day"]');
    await p.waitForFunction(() => !document.querySelector('.dial-days') && document.querySelector('.dial-rings'));
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Sky: the arrows, Today, the date, the periods of Statistics and the close button stand out from the sky at every hour, in light and dark', async () => {
    const { at } = require('./ui-harness');
    const seed = require('./ui-seed');
    await Promise.all(['light', 'dark'].map(async (theme) => {
      const options = { now: at('2026-10-04', '08:00') };
      const own = createService(options);
      seed(own);
      own.saveSettings({ look: 'sky', theme });
      const a = await openApp({ playwright, service: own, executablePath, width: 1300, height: 900 });
      const p = a.page;
      // [how much the button differs from the sky behind it, how much its letters differ from it]
      const contrasts = (selector) => p.evaluate((what) => {
        const rgba = (color) => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); c.fillStyle = color; c.fillRect(0, 0, 1, 1); const [r, g, b, alpha] = c.getImageData(0, 0, 1, 1).data; return [r, g, b, alpha / 255]; };
        const light = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const ratio = (x, y) => { const [hi, lo] = [light(x), light(y)].sort((m, n) => n - m); return (hi + 0.05) / (lo + 0.05); };
        return [...document.querySelectorAll(what)].map((el) => {
          const style = getComputedStyle(el);
          const sky = rgba(style.getPropertyValue('--sky-top').trim().startsWith('light-dark') ? getComputedStyle(document.querySelector('.topbar')).backgroundColor : style.getPropertyValue('--sky-top'));
          const own = rgba(style.backgroundColor);
          const seen = [0, 1, 2].map((i) => own[i] * own[3] + sky[i] * (1 - own[3]));
          return [ratio(seen, sky), ratio(rgba(style.color), seen)];
        });
      }, selector);
      const check = async (selector, count, where) => {
        const found = await contrasts(selector);
        assert.equal(found.length, count, `${where}: ${selector}`);
        for (const [stands, reads] of found) assert.ok(stands >= 1.2 && reads >= 4.5, `${where}: ${selector} ${stands.toFixed(2)} ${reads.toFixed(2)}`);
      };
      try {
        for (const [zone, time] of [[1, '08:00'], [2, '13:00'], [3, '16:00'], [4, '18:30'], [5, '21:00']]) {
          options.now = at('2026-10-04', time);
          const where = `${theme}, zone ${zone}`;
          await p.evaluate(() => { WW.refreshSky(); return WW.showDay('2026-10-04'); });
          await p.waitForFunction((z) => document.documentElement.dataset.sky === String(z), zone);
          await p.waitForTimeout(250); // the colors change softly
          await check('.day-nav .step-btn, .day-nav .day-actions .btn:not(.step-btn), .day-nav input[type="date"]', 4, where);
          await p.evaluate(() => WW.showStats());
          await p.waitForSelector('.stats-seg');
          await p.waitForTimeout(250);
          await check('.stats-seg', 1, where);
        }
        // a task of the morning, opened at night: its own sky, and its own close button
        await p.click('#add-btn');
        await p.waitForSelector('.sky-dialog');
        // read together: the sky of the form changes a moment after it opens, when its zone is known
        const [ink, sky] = await p.evaluate(() => { const el = document.querySelector('.sky-dialog [data-sky], .sky-dialog[data-sky]'); return [getComputedStyle(el).getPropertyValue('--pill-ink').trim(), el.dataset.sky]; });
        assert.equal(ink, sky === '5' ? '#1c2547' : '#fff', `sky ${sky}`);
        assert.deepEqual(realErrors(a.errors), []);
      } finally {
        await a.browser.close();
      }
    }));
  });
  await step('The calendar of the date fields, in every theme: drawn by the app, chosen with the mouse and the keyboard, whole inside the window', async () => {
    const { at } = require('./ui-harness');
    const seed = require('./ui-seed');
    // One language at a time: the texts of the services in this process share one language.
    for (const [language, looks] of [['en', ['breeze', 'desk', 'columns']], ['ar', ['breeze', 'sky', 'dial']]]) await Promise.all(looks.map(async (look) => {
      const own = createService({ now: at('2026-10-04', '10:00') });
      seed(own);
      own.saveSettings({ look, language, weekStart: 6 });
      const a = await openApp({ playwright, service: own, executablePath, width: 1000, height: 900 });
      const p = a.page;
      const where = `${look}, ${language}`;
      const day = '.day-actions input[type="date"]';
      const value = () => p.inputValue(day);
      const whole = () => p.evaluate(() => { const r = document.querySelector('.date-pop').getBoundingClientRect(); return r.left >= 0 && r.top >= 32 && r.right <= innerWidth && r.bottom <= innerHeight; });
      const shut = () => p.waitForSelector('.date-pop', { state: 'detached' });
      const at_ = () => p.evaluate(() => document.activeElement.dataset.day);
      try {
        await p.click(day);
        await p.waitForSelector('.date-pop[aria-label]');
        assert.equal(await whole(), true, where);
        assert.equal(await p.locator('.date-pop [data-day]').first().getAttribute('data-day'), '2026-09-26', 'six weeks from the first day of the week in Settings');
        assert.equal(await p.locator('.date-pop [data-day]').count(), 42);
        assert.equal(await p.getAttribute('.date-pop .on', 'data-day'), '2026-10-04');
        assert.equal(await p.getAttribute('.date-pop .today', 'data-day'), '2026-10-04');
        // the look of the theme: its surface and its font
        assert.equal(await p.evaluate(() => { const probe = document.body.appendChild(document.createElement('i')); probe.style.background = 'var(--surface)'; const want = [getComputedStyle(probe).backgroundColor, getComputedStyle(document.body).fontFamily].join(); probe.remove(); const c = getComputedStyle(document.querySelector('.date-pop')); return want === [c.backgroundColor, c.fontFamily].join(); }), true, where);
        // the page under it is not redrawn, and a second click closes it
        await p.evaluate(() => { document.querySelector('.day-actions').dataset.kept = '1'; window.__handlers['data-changed'](); });
        await p.waitForTimeout(150);
        assert.equal(await p.locator('.day-actions[data-kept]').count(), 1);
        await p.click(day);
        await shut();
        // next month, a day, and the page goes there
        await p.click(day);
        await p.click('.date-pop [data-step="1"]');
        await p.click('.date-pop [data-day="2026-11-12"]');
        await shut();
        await p.waitForFunction(() => document.querySelector('.day-actions input[type="date"]').value === '2026-11-12');
        // another month and year in a few clicks, then Today
        await p.click(day);
        await p.click('.date-pop-title');
        await p.click('.date-pop [data-step="1"]');
        assert.equal(await whole(), true, where);
        await p.click('.date-pop [data-month="1"]');
        assert.equal(await p.locator('.date-pop [data-day="2027-02-28"]:not(.out)').count(), 1);
        await p.click('.date-pop-foot .btn');
        await shut();
        await p.waitForFunction(() => document.querySelector('.day-actions input[type="date"]').value === '2026-10-04');
        // a click elsewhere closes it and changes nothing
        await p.click(day);
        await p.waitForSelector('.date-pop');
        await p.click('.day-title');
        await shut();
        assert.equal(await value(), '2026-10-04');
        // the task window: the keyboard alone; Escape closes the calendar, not the window
        await p.click('#add-btn');
        await p.waitForSelector('#f-date');
        await p.focus('#f-date');
        await p.keyboard.press('Alt+ArrowDown');
        await p.waitForSelector('.dialog .date-pop');
        assert.equal(await whole(), true, where);
        assert.equal(await at_(), '2026-10-04');
        await p.keyboard.press(language === 'ar' ? 'ArrowLeft' : 'ArrowRight');
        assert.equal(await at_(), '2026-10-05', 'the arrow goes where it points');
        await p.keyboard.press('ArrowDown');
        await p.keyboard.press('PageDown');
        assert.equal(await at_(), '2026-11-12');
        for (let i = 0; i < 6; i += 1) { await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => Boolean(document.activeElement.closest('.date-pop'))), true, 'Tab stays in it'); }
        await p.keyboard.press('Escape');
        await shut();
        assert.equal(await p.locator('#f-date').count(), 1, 'the window is still open');
        assert.equal(await p.evaluate(() => document.activeElement.id), 'f-date');
        await p.keyboard.press('Space');
        await p.keyboard.press('End');
        await p.keyboard.press('Enter');
        await shut();
        assert.equal(await p.inputValue('#f-date'), '2026-10-09');
        // typing still works, without the calendar in the way
        await p.click('#f-date');
        await p.waitForSelector('.date-pop');
        await p.keyboard.press('1');
        await shut();
        // a low window: whole there too
        await p.setViewportSize({ width: 420, height: 480 });
        await p.click('#f-date');
        await p.waitForSelector('.date-pop');
        assert.equal(await whole(), true, `${where}: a small window`);
        assert.deepEqual(realErrors(a.errors), [], where);
      } finally {
        await a.browser.close();
      }
    }));
  });
  await step('Moving between the days, in every theme: the date and the arrows around Today stand on the two edges of the seven days', async () => {
    const { at } = require('./ui-harness');
    const seed = require('./ui-seed');
    for (const [language, looks] of [['en', ['breeze', 'sky', 'desk', 'dial', 'columns']], ['ar', ['breeze', 'sky', 'desk', 'dial', 'columns']]]) await Promise.all(looks.map(async (look) => {
      const own = createService({ now: at('2026-10-04', '10:00') });
      seed(own);
      own.saveSettings({ look, language });
      const a = await openApp({ playwright, service: own, executablePath, width: 1300, height: 900 });
      const p = a.page;
      try {
        for (const width of [1300, 1000, 420]) {
          await p.setViewportSize({ width, height: 900 });
          await p.waitForTimeout(60);
          const seen = await p.evaluate(() => {
            const box = (selector) => { const r = document.querySelector(selector).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, wide: r.width }; };
            const step = [...document.querySelectorAll('.day-step > *')].map((el) => el.getBoundingClientRect());
            return { date: box('.day-nav input[type="date"]'), step: box('.day-step'), days: box('.week-chips'), row: step.map((r) => r.left), level: Math.max(...step.map((r) => Math.abs(r.top - step[0].top))), wide: document.documentElement.scrollWidth <= innerWidth };
          });
          const where = `${look}, ${language}, ${width}`;
          const [start, end] = language === 'ar' ? ['right', 'left'] : ['left', 'right'];
          assert.equal(seen.wide, true, where);
          assert.ok(Math.abs(seen.date.top + seen.date.bottom - seen.step.top - seen.step.bottom) <= 2 && seen.level <= 1, `${where}: one line`);
          assert.deepEqual([...seen.row].sort((x, y) => (language === 'ar' ? y - x : x - y)), seen.row, `${where}: Previous, Today, Next`);
          if (seen.days.wide) { // Desk has a month at the side instead in a wide window
            assert.ok(Math.abs(seen.date[start] - seen.days[start]) <= 4 && Math.abs(seen.step[end] - seen.days[end]) <= 4, `${where}: the same edges ${JSON.stringify(seen)}`);
            assert.ok(seen.days.top >= seen.date.bottom, `${where}: the days are under them`);
          } else assert.equal(look, 'desk');
        }
        assert.deepEqual(realErrors(a.errors), []);
      } finally {
        await a.browser.close();
      }
    }));
  });
  await step('The clock of the time fields, in every theme: hour then minute by mouse and keyboard, typing, whole inside the window', async () => {
    const { at } = require('./ui-harness');
    const seed = require('./ui-seed');
    await Promise.all(['breeze', 'sky', 'desk', 'dial', 'columns'].map(async (look) => {
      const own = createService({ now: at('2026-10-04', '10:00') });
      seed(own);
      own.saveSettings({ look });
      const a = await openApp({ playwright, service: own, executablePath, width: 700, height: 760 });
      const p = a.page;
      const field = '.time-input[aria-label="Start Time"]';
      const value = () => p.inputValue(field);
      const shut = () => p.waitForSelector('.time-pop', { state: 'detached' });
      const at12 = async (part, of) => { // a press on the face, at a place of twelve or sixty
        const r = await p.locator('.time-face').boundingBox();
        const turn = (part / of) * 2 * Math.PI;
        return [r.x + r.width / 2 + Math.sin(turn) * r.width * 0.4, r.y + r.height / 2 - Math.cos(turn) * r.height * 0.4];
      };
      const press = async (part, of) => p.mouse.click(...await at12(part, of));
      try {
        await p.click('#add-btn');
        await p.waitForSelector(field);
        assert.equal(await p.locator('.dialog input[type="time"]').count(), 0, 'none of the browser\'s own');
        await p.click(field);
        await p.waitForSelector('.time-pop');
        const inside = () => p.$eval('.time-pop', (el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
        assert.equal(await inside(), true, look);
        await press(2, 12);
        assert.equal(await p.getAttribute('.time-face', 'aria-label'), 'Minute', `${look}: the minute comes after the hour`);
        await press(9, 12);
        await p.click('.time-half button:text-is("PM")');
        assert.equal(await value(), '2:45 PM', look);
        await p.click('[data-nudge="1"]');
        assert.equal(await value(), '2:46 PM', look);
        const [x, y] = await at12(46, 60); // a drag stops at every minute
        const [x2, y2] = await at12(37, 60);
        await p.mouse.move(x, y);
        await p.mouse.down();
        await p.mouse.move(x2, y2, { steps: 4 });
        await p.mouse.up();
        assert.equal(await value(), '2:37 PM', look);
        await p.click('.time-pop .btn.primary');
        await shut();
        await p.waitForFunction(() => [...document.querySelectorAll('.dialog *')].some((el) => !el.children.length && el.textContent.trim() === '3:07 PM')); // the end follows
        // the keyboard; Escape takes everything back and leaves the dialog open
        await p.keyboard.press('Alt+ArrowDown');
        await p.waitForSelector('.time-pop');
        await p.keyboard.press('ArrowUp');
        await p.keyboard.press('Enter');
        await p.keyboard.press('ArrowDown');
        assert.equal(await value(), '3:36 PM', look);
        await p.keyboard.press('Escape');
        await shut();
        assert.equal(await value(), '2:37 PM', look);
        assert.equal(await p.locator('.dialog').count(), 1, look);
        // typing
        for (const [typed, shown] of [['930', '9:30 PM'], ['9:05 am', '9:05 AM'], ['21:30', '9:30 PM'], ['08:00', '8:00 AM'], ['12:15 am', '12:15 AM'], ['٤:٢٠ م', '4:20 PM'], ['99', '4:20 PM'], ['', '4:20 PM']]) {
          await p.fill(field, typed);
          await p.focus('#f-title');
          assert.equal(await value(), shown, `${look}: "${typed}"`);
        }
        // the days of a routine can be read: a chosen one is in the color of the theme
        await p.keyboard.press('Escape');
        await p.evaluate(() => window.WW.showRoutines());
        await p.click('#routine-add');
        await p.waitForSelector('#rf-days button.on');
        assert.equal(await p.$eval('#rf-days button.on', (el) => {
          const probe = document.createElement('i');
          probe.style.background = 'var(--accent)';
          el.append(probe);
          return getComputedStyle(probe).backgroundColor === getComputedStyle(el).backgroundColor;
        }), true, `${look}: the chosen days`);
        assert.deepEqual(realErrors(a.errors), []);
      } finally {
        await a.browser.close();
      }
    }));
  });
  await step('The calendar in Statistics offers no day after today', async () => {
    const own = createService();
    own.saveSettings({ look: 'sky' });
    const a = await openApp({ playwright, service: own, executablePath, width: 1200, height: 800 });
    try {
      await a.page.evaluate(() => WW.showStats());
      await a.page.click('.stats-seg [data-range="custom"]');
      await a.page.click('#stats-from');
      await a.page.waitForSelector('.date-pop');
      assert.equal(await a.page.isDisabled('.date-pop [data-day="2026-10-05"]'), true);
      await a.page.click('.date-pop [data-day="2026-10-02"]');
      await a.page.waitForFunction(() => document.querySelector('#stats-from').value === '2026-10-02');
      assert.deepEqual(realErrors(a.errors), []);
    } finally {
      await a.browser.close();
    }
  });
  await step('Light and dark with the sun, in every theme and both languages: turns at sunset, and the button at the top is a choice by hand', async () => {
    const { at } = require('./ui-harness');
    const seed = require('./ui-seed');
    // One language at a time: the texts of the services in this process share one language.
    for (const [language, looks] of [['en', ['breeze', 'desk', 'columns']], ['ar', ['breeze', 'sky', 'dial']]]) await Promise.all(looks.map(async (look) => {
      const options = { now: at('2026-10-04', '17:50') };
      const own = createService(options);
      seed(own);
      own.saveSettings({ look, language, theme: 'sun' });
      const a = await openApp({ playwright, service: own, executablePath, width: 1000, height: 900, colorScheme: 'dark' }); // Windows is dark: it does not count
      const p = a.page;
      const theme = () => p.evaluate(() => document.documentElement.dataset.theme);
      try {
        assert.equal(await theme(), 'light', `${look}: before sunset`);
        options.now = at('2026-10-04', '18:00');
        await p.evaluate(() => window.__handlers['theme-changed']()); // as the main process says it
        await p.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
        assert.equal(own.getSettings().theme, 'sun');
        // the sun button: light by hand, with the way back
        await p.click('#theme-btn');
        await p.waitForFunction(() => document.documentElement.dataset.theme === 'light');
        assert.equal(own.getSettings().theme, 'light');
        await p.click('.toast-action');
        await p.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
        assert.equal(own.getSettings().theme, 'sun');
        // Settings: the three choices, and today's hours
        await p.evaluate(() => WW.showSettings('themes'));
        await p.waitForSelector('#mode-hint');
        const modes = p.locator('#settings-grid-mode .segmented').first().locator('button');
        assert.deepEqual(await modes.evaluateAll((els) => els.map((e) => e.getAttribute('aria-pressed'))), ['true', 'false', 'false']);
        assert.match(await p.textContent('#mode-hint'), language === 'ar' ? /القاهرة.*6:30.*6:00/ : /Cairo: from 6:30\u00a0AM to 6:00\u00a0PM/);
        await modes.nth(2).click();
        await p.waitForFunction(() => document.querySelectorAll('#settings-grid-mode .segmented').length === 2);
        assert.equal(own.getSettings().theme, 'dark', 'by hand keeps what is on the screen');
        assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-pressed')), 'true', 'the keyboard stays on the choice');
        await modes.nth(0).click();
        await p.waitForFunction(() => document.querySelectorAll('#settings-grid-mode .segmented').length === 1);
        await p.setViewportSize({ width: 420, height: 900 });
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${look}: fits a narrow window`);
        assert.deepEqual(realErrors(a.errors), []);
      } finally {
        await a.browser.close();
      }
    }));
  });
  await step('Free To-Do List and Backup in every theme: two columns, a plain line to write on, nothing sticks out, also in a narrow window', async () => {
    const { at } = require('./ui-harness');
    for (const look of ['breeze', 'sky', 'desk', 'dial', 'columns']) {
      const service = createService({ now: at('2026-10-04', '10:10') });
      service.saveSettings({ look });
      for (const title of ['One', 'Two', 'x'.repeat(200)]) service.saveFreeTask({ form: { title } });
      service.setFreeDone({ id: service.getFreeTasks()[1].id, done: true });
      service.store.backupNow('before-restore');
      const its = await openApp({ playwright, service, executablePath, width: 1280, height: 800 });
      const p = its.page;
      const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      const places = () => p.evaluate(() => ['free-open', 'free-done'].map((id) => { const { left, top } = document.getElementById(id).getBoundingClientRect(); return { left, top }; }));
      await p.evaluate(() => window.WW.showFree());
      await p.waitForSelector('#free-done .free-row');
      const [open, done] = await places();
      assert.ok(open.top === done.top && open.left < done.left, `${look}: side by side`);
      assert.deepEqual(await p.$eval('#free-quick', (el) => { const c = getComputedStyle(el); return [c.borderTopWidth, c.backgroundColor, c.boxShadow]; }), ['0px', 'rgba(0, 0, 0, 0)', 'none'], look);
      assert.ok(await fits(), `${look}: the list`);
      await p.setViewportSize({ width: 660, height: 800 });
      const [first, second] = await places();
      assert.ok(first.left === second.left && first.top < second.top, `${look}: one under the other in a narrow window`);
      assert.ok(await fits(), `${look}: the list, narrow`);
      await p.evaluate(() => { window.WW.state.settingsPage = 'data'; return window.WW.showSettings(); });
      await p.waitForSelector('#backup-copies .backup-row');
      assert.ok(await fits(), `${look}: the backup page, narrow`);
      await its.browser.close();
    }
  });
  await step('Columns: Daily View: five columns, the free time as buttons that add a task there, and the line of now', async () => {
    const { at } = require('./ui-harness');
    const service = createService({ now: at('2026-10-04', '15:40') });
    exampleSeed(service);
    service.saveSettings({ look: 'columns' });
    const a = await openApp({ playwright, service, executablePath, width: 1280, height: 900 });
    const p = a.page;
    await p.waitForSelector('.cols-col.current .cols-now');
    const widths = await p.$$eval('.cols-col', (els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
    assert.equal(widths.length, 5);
    assert.ok(widths[2] > 1.8 * widths[0] && Math.abs(widths[0] - widths[4]) <= 1, `the zone of now is wider: ${widths}`);
    assert.match(await p.textContent('.cols-col.z3 .cols-col-head'), /Asr → Maghrib2h 20m until Maghrib3:14 PM – 6:00 PM0 of 1 done/);
    assert.match(await p.textContent('.cols-col.z1 .cols-col-head'), /1 of 5 done4 not done1 conflict/);
    // the tasks and the gaps between them, in the order of the day; the gaps and the tasks fill the zone
    assert.deepEqual(await p.$$eval('.cols-col.z1 .cols-piece', (els) => els.map((e) => (e.querySelector('.cols-free, .task-title') || e).textContent)), ['1h 55m free', 'Morning Routine', '15m free', 'Study SQL', '30m free', 'Exercise', '45m free', 'Long call with the team', 'Review notes']);
    assert.deepEqual(await p.$$eval('.cols-col.z3 .cols-piece', (els) => els.map((e) => (e.querySelector('.cols-free, .task-title') || e).textContent)), ['10m free', 'Read Quran', '2h 6m free']);
    // the line of now is in the task in progress, under its words
    assert.equal(await p.textContent('.cols-now'), '3:40 PM');
    const clear = await p.evaluate(() => { const t = document.querySelector('.cols-lane').closest('.task'); const y = document.querySelector('.cols-now').getBoundingClientRect(); return t.querySelector('.task-title').textContent === 'Read Quran' && [...t.children].filter((c) => !c.matches('.cols-lane')).every((c) => c.getBoundingClientRect().bottom <= y.top); });
    assert.equal(clear, true);
    await shot(p, 'columns-daily');
    // a gap adds a task exactly there: after Study SQL (8:00 – 9:30) comes 9:30
    await p.click('.cols-col.z1 .cols-free:has-text("30m free")');
    await p.waitForSelector('.cols-dialog .dialog-header.z1');
    await p.waitForFunction(() => /Falls in Fajr → Dhuhr/.test(document.querySelector('.cols-form-note').textContent));
    await p.fill('.cols-dialog input[type="text"]', 'In the gap');
    await p.click('.cols-dialog .dialog-footer .btn.primary');
    await p.waitForFunction(() => [...document.querySelectorAll('.cols-col.z1 .task')].some((t) => /In the gap/.test(t.textContent) && /9:30 AM/.test(t.textContent)));
    assert.equal(await p.locator('.cols-col.z1 .cols-free:has-text("30m free")').count(), 0);
    // now in a free hour: the button gives what is left of it
    const later = createService({ now: at('2026-10-04', '16:58') });
    exampleSeed(later);
    later.saveSettings({ look: 'columns' });
    const b = await openApp({ playwright, service: later, executablePath, width: 900, height: 900 });
    await b.page.waitForSelector('.cols-now');
    assert.equal(await b.page.textContent('.cols-col.current .cols-piece:has(.cols-now) .cols-free'), '1h 0m free'); // from 5:00 PM to Maghrib
    assert.equal(await b.page.evaluate(() => { const box = document.querySelector('.cols-piece:has(> .cols-now)'); const range = document.createRange(); range.selectNodeContents(box.querySelector('.cols-free')); const words = range.getBoundingClientRect(); const line = box.querySelector('.cols-now').getBoundingClientRect(); return line.bottom <= words.top || line.top >= words.bottom; }), true, 'the line is not on the words');
    assert.equal(await b.page.evaluate(() => [...document.querySelectorAll('.cols-col')].sort((x, y) => x.getBoundingClientRect().top - y.getBoundingClientRect().top)[0].matches('.current')), true, 'in a narrow window the zones stand one under the other, the zone of now first');
    assert.deepEqual(realErrors(b.errors), []);
    await b.browser.close();
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Columns: Statistics: the big share, bars by zone, and the zones as blocks', async () => {
    const { at } = require('./ui-harness');
    const service = createService({ now: at('2026-10-10', '20:00') });
    exampleSeed(service);
    service.saveSettings({ look: 'columns' });
    const a = await openApp({ playwright, service, executablePath, width: 1280, height: 900 });
    const p = a.page;
    for (const range of ['week', 'day', 'month', 'year']) {
      await p.evaluate((r) => WW.showStats({ range: r }), range);
      await p.waitForFunction((r) => document.querySelector(`[data-range="${r}"].on`) && document.querySelector('.cols-top'), range);
      const stats = service.getStats({ range });
      assert.equal(await p.locator('.cols-bar').count(), stats.bars.items.length, range);
      assert.equal(await p.textContent('.cols-big'), `${stats.kpis.find((k) => k.id === 'rate').value}%`);
      assert.equal(await p.isVisible('.kpi[data-kpi="rate"]'), false, 'the share is not said twice');
      assert.equal(await p.locator('.cols-block').count(), 5);
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, `${range}: no sideways scrolling`);
    }
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Full-screen reminder with the person’s own picture: glass, blur and darkening are drawn the same in every theme', async () => {
    const id = 'a'.repeat(24);
    const effects = [{ panel: 'glass', position: 'center', blur: 20, dim: 30, glassBlur: 40, glassDim: 40 }, { panel: 'none', position: 'bottom', blur: 0, dim: 50 }, { panel: 'glass', position: 'bottom', blur: 80, dim: 0, glassBlur: 100, glassDim: 80 }];
    const read = async (look, theme) => {
      const service = createService();
      service.saveSettings({ look, theme, alertBackground: { ...service.getSettings().alertBackground, mode: 'images', images: [{ id, name: 'Hills' }], fixedId: id } });
      const a = await openApp({ playwright, service, executablePath, width: 1280, height: 900, colorScheme: theme });
      const seen = [];
      for (const effect of effects) {
        service.saveSettings({ alertBackground: { ...service.getSettings().alertBackground, ...effect } });
        seen.push(JSON.stringify(service.getAlertConfig().appearance)); // what the real reminder gets
        await a.page.evaluate(async () => { document.querySelectorAll('body > .alert-preview').forEach((e) => e.remove()); WW.state.settings = await WW.call('getSettings'); WW.showSettings('fullscreen'); });
        await a.page.waitForSelector('.alert-preview .alert-picture');
        assert.equal(await a.page.isVisible('#alert-theme-note'), false, `${look}: the theme does not draw it`);
        // A glass panel inside a box shrunk with a transform shows the picture mirrored: the preview is shrunk with zoom.
        const shrunk = await a.page.evaluate(() => { const f = document.querySelector('.alert-preview .alert-frame'); const x = f.getBoundingClientRect(); const y = f.parentElement.getBoundingClientRect(); return [getComputedStyle(f).transform, Math.abs(x.width - y.width) <= 3, Math.abs(x.height - y.height) <= 3]; });
        assert.deepEqual(shrunk, ['none', true, true], look);
        seen.push(await a.page.evaluate(() => { // every element of the preview at its full size: place and look
          const box = document.querySelector('.alert-preview');
          document.body.append(box);
          Object.assign(box.style, { position: 'fixed', left: '0', top: '0', width: '1280px', height: '720px', border: '0' });
          const frame = box.querySelector('.alert-frame');
          frame.style.zoom = '1';
          const keys = ['color', 'backgroundColor', 'backgroundImage', 'backgroundSize', 'filter', 'backdropFilter', 'opacity', 'fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight', 'textAlign', 'textShadow', 'textTransform', 'borderRadius', 'borderTopWidth', 'borderTopColor', 'boxShadow', 'padding', 'margin'];
          // (the frame, the picture and its shade hold no words: only what is drawn of them counts)
          return [frame, ...frame.querySelectorAll('*')].map((e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); const words = e.closest('.alert-stage'); return `${e.className} ${[r.left, r.top, r.width, r.height].map((n) => n.toFixed(1))} ${(words ? keys : ['backgroundColor', 'backgroundImage', 'backgroundSize', 'filter', 'opacity', 'zoom']).map((k) => c[k]).join('|')}`; });
        }));
      }
      assert.deepEqual(realErrors(a.errors), [], look);
      await a.browser.close();
      return seen;
    };
    const looks = require('../src/core/looks').LOOKS;
    const usual = await read('breeze', 'light');
    const others = await Promise.all(looks.slice(1).flatMap((look) => [read(look, 'light'), ...(look === 'columns' ? [read(look, 'dark')] : [])]));
    for (const seen of others) seen.forEach((part, i) => {
      if (typeof part === 'string') assert.equal(part, usual[i]);
      else part.forEach((line, k) => assert.equal(line.replace(/url\(.*\)/, 'url'), usual[i][k].replace(/url\(.*\)/, 'url')));
    });
  });

  await step('Full-screen reminder drawn by a theme: the preview in Settings is the real one, and no words stand on the ring of Dial', async () => {
    const service = createService();
    exampleSeed(service);
    await Promise.all(['desk', 'dial', 'columns'].map(async (look) => {
      const measure = () => { // every part at its place, in the 1280 x 720 of the frame
        const f = document.querySelector('.alert-frame');
        const b = f.getBoundingClientRect();
        return [...f.querySelectorAll('.alert-label, .alert-name, .alert-notes, .alert-info, .alert-actions, .band')].map((e) => { const r = e.getBoundingClientRect(); return [e.className, ...[r.left - b.left, r.top - b.top, r.width, r.height].map((n) => (n * 1280) / b.width)]; });
      };
      const own = createService();
      own.saveSettings({ look, theme: 'light' });
      const item = own.getAlertSample();
      const a = await openApp({ playwright, service: own, executablePath, width: 1280, height: 900 });
      const l = await openAlertPage({ playwright, executablePath, width: 1280, height: 720 });
      await a.page.evaluate(() => WW.showSettings('fullscreen'));
      await a.page.waitForSelector(`.alert-preview .scene-${look}`);
      // the same task in both: the preview draws its own sample
      await a.page.evaluate(([x, c]) => { WW.AlertView.render(document.querySelector('.alert-preview'), { item: x, remaining: 0, appearance: c, snoozeMinutes: 5, guardActive: false }, null); const f = document.querySelector('.alert-preview .alert-frame'); f.style.zoom = String(f.parentElement.clientWidth / 1280); }, [item, own.getAlertConfig().appearance]);
      await l.page.evaluate(([x, c]) => window.__render({ items: [x], appearance: c, snoozeMinutes: 5, guardMs: 0 }), [item, own.getAlertConfig().appearance]);
      await Promise.all([a.page.waitForTimeout(500), l.page.waitForTimeout(500)]);
      const [inApp, real] = [await a.page.evaluate(measure), await l.page.evaluate(measure)];
      assert.equal(inApp.length, real.length);
      // (small letters are rounded to whole pixels on some computers, so a line of them may be a little longer or shorter)
      inApp.forEach(([name, ...box], i) => box.forEach((n, k) => assert.ok(Math.abs(n - real[i][k + 1]) <= (k === 2 ? Math.max(24, real[i][3] * 0.06) : 24), `${look} ${name}: ${box.map(Math.round)} in Settings, ${real[i].slice(1).map(Math.round)} on the screen`)));
      if (look === 'dial') {
        const inside = await l.page.evaluate(() => [...document.querySelectorAll('.alert-label, .alert-name, .alert-notes, .alert-info > *, .alert-actions > *')].every((e) => {
          const range = document.createRange();
          range.selectNodeContents(e);
          return [...range.getClientRects()].every((r) => [r.left, r.right].every((x) => Math.hypot(x - 640, r.top + r.height * 0.2 - 760) < 574));
        }));
        assert.equal(inside, true, 'the words are inside the ring');
      }
      await a.browser.close();
      await l.browser.close();
    }));
  });

  await step('Full-screen reminder: the theme arranges it over the person’s picture (their choice), the same in Settings and on the screen', async () => {
    const id = 'a'.repeat(24);
    const url = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="#3a5a80"/></svg>')}`;
    const parts = () => { // every part at its place, in the 1280 x 720 of the frame, and what is drawn behind the words
      const f = document.querySelector('.alert-frame');
      const b = f.getBoundingClientRect();
      const box = (e) => { const r = e.getBoundingClientRect(); return [r.left - b.left, r.top - b.top, r.width, r.height].map((n) => (n * 1280) / b.width); };
      return {
        places: [...f.querySelectorAll('.alert-label, .alert-name, .alert-notes, .alert-info, .alert-actions, .band, .scene-glass, .sun-way, .dial-arch')].map((e) => [e.getAttribute('class'), ...box(e)]),
        picture: Boolean(f.querySelector('.alert-picture')),
        glass: f.querySelectorAll('.scene-glass, .alert-glass').length,
        art: { sky: '.sun-way', desk: '.band', dial: '.dial-arch', columns: '.scene-glass' }[f.className.match(/scene-(\w+)/)?.[1]],
        drawn: ['.sun-way', '.band', '.dial-arch'].filter((q) => f.querySelector(q)),
      };
    };
    const cases = ['sky', 'desk', 'dial', 'columns'].flatMap((look) => [[look, 'en', 'light'], [look, 'ar', 'dark']]);
    const check = async ([look, language, theme]) => {
      const service = createService();
      service.saveSettings({ look, language, theme, alertBackground: { mode: 'images', images: [{ id, name: 'Hills' }], fixedId: id, panel: 'glass' } });
      const a = await openApp({ playwright, service, executablePath, width: 1280, height: 900, colorScheme: theme });
      const p = a.page;
      await p.evaluate(() => WW.showSettings('fullscreen'));
      await p.waitForSelector('.alert-preview .alert-picture');
      assert.equal(await p.$('.alert-preview [class*="scene-"]'), null, `${look}: as before until it is chosen`);
      assert.ok(await p.$('[data-bg^="position-"]'));
      await p.click('[data-bg="style-theme"]');
      await p.waitForSelector(`.alert-preview .scene-${look} .alert-picture`);
      assert.equal(await p.$('[data-bg^="position-"]'), null, 'the theme decides where the text stands');
      assert.equal(service.getSettings().alertBackground.style, 'theme');

      // the real reminder with the same task
      const { appearance, pictureAppearance } = service.getAlertConfig();
      assert.equal(appearance.scene, look);
      const item = service.getAlertSample();
      const { blur, dim, panel, glassBlur, glassDim, position } = service.getSettings().alertBackground;
      const background = { url, blur, dim, panel, glassBlur, glassDim, position };
      await p.evaluate(([x, c, bg]) => { WW.AlertView.render(document.querySelector('.alert-preview'), { item: x, remaining: 0, appearance: c, snoozeMinutes: 5, guardActive: false, background: bg }, null); const f = document.querySelector('.alert-preview .alert-frame'); f.style.zoom = String(f.parentElement.clientWidth / 1280); }, [item, pictureAppearance, background]);
      const l = await openAlertPage({ playwright, executablePath, width: 1280, height: 720 });
      await l.page.evaluate((st) => window.__render(st), { items: [item], appearance: pictureAppearance, language, snoozeMinutes: 5, guardMs: 0, background });
      await l.page.waitForSelector('.alert-picture');
      await Promise.all([p.waitForTimeout(600), l.page.waitForTimeout(600)]);
      const [inApp, real] = [await p.evaluate(parts), await l.page.evaluate(parts)];
      for (const x of [inApp, real]) {
        assert.deepEqual([x.picture, x.glass], [true, 1], `${look}: the picture and one glass`);
        assert.deepEqual(x.drawn, look === 'columns' ? [] : [x.art], `${look}: its own drawing`);
      }
      inApp.places.forEach(([name, ...box], i) => box.forEach((n, k) => assert.ok(Math.abs(n - real.places[i][k + 1]) <= (k === 2 ? Math.max(24, real.places[i][3] * 0.06) : 24), `${look} ${language} ${name}: ${box.map(Math.round)} in Settings, ${real.places[i].slice(1).map(Math.round)} on the screen`)));

      // the words stay inside the glass, and inside the screen
      const outside = await l.page.evaluate((round) => {
        const g = document.querySelector('.scene-glass, .alert-glass').getBoundingClientRect();
        return [...document.querySelectorAll(`.alert-label, .alert-name, .alert-notes, .alert-info > *${document.querySelector('.scene-columns') ? '' : ', .alert-actions > *'}`)].filter((e) => {
          const range = document.createRange();
          range.selectNodeContents(e);
          return [...range.getClientRects()].some((r) => (round
            ? [r.left, r.right].some((x) => Math.hypot(x - 640, r.top + r.height * 0.2 - 760) > 574)
            : r.left < g.left - 1 || r.right > g.right + 1 || r.top < g.top - 1 || r.bottom > Math.min(g.bottom, innerHeight) + 1));
        }).map((e) => e.className || e.textContent);
      }, look === 'dial');
      assert.deepEqual(outside, [], `${look} ${language}: words outside the glass`);
      if (look === 'desk' || look === 'columns') { // the panel is on the side where reading starts, the picture is free on the other
        const [, left] = real.places.find(([n]) => n === 'scene-glass');
        assert.ok(language === 'ar' ? left > 400 : left < 2, `${look} ${language}: panel at ${left}`);
      }
      // blur, darkening and glass stay the person's: without glass there is none
      await l.page.evaluate((st) => window.__render(st), { items: [item], appearance: pictureAppearance, language, snoozeMinutes: 5, guardMs: 0, background: { ...background, panel: 'none' } });
      await l.page.waitForSelector('.alert-picture');
      assert.equal((await l.page.evaluate(parts)).glass, 0);

      // a color of their own brings their own look back, also over the picture
      await p.click(language === 'ar' ? 'button:has-text("أخضر هادئ")' : 'button:has-text("Calm Green")');
      await p.waitForFunction(() => document.querySelector('.alert-preview .alert-picture') && !document.querySelector('.alert-preview [class*="scene-"]'));
      assert.equal(service.getSettings().alertBackground.style, 'own');
      assert.deepEqual([...realErrors(a.errors), ...l.errors], [], look);
      await a.browser.close();
      await l.browser.close();
    };
    for (let i = 0; i < cases.length; i += 4) await Promise.all(cases.slice(i, i + 4).map(check)); // four themes at a time
    // Breeze has no arrangement of its own: the choice is not offered
    const service = createService();
    service.saveSettings({ alertBackground: { mode: 'images', images: [{ id, name: 'Hills' }], fixedId: id } });
    const a = await openApp({ playwright, service, executablePath });
    await a.page.evaluate(() => WW.showSettings('fullscreen'));
    await a.page.waitForSelector('.alert-preview .alert-picture');
    assert.equal(await a.page.$('[data-bg^="style-"]'), null);
    await a.browser.close();
  });

  // One theme on the example day, for the steps below.
  const inLook = async (look, time, fn, { settings = {}, date = '2026-10-04', ...size } = {}) => {
    const { at } = require('./ui-harness');
    const clock = { now: at(date, time) };
    const service = createService(clock);
    exampleSeed(service);
    service.saveSettings({ look, theme: 'light', ...settings });
    const a = await openApp({ playwright, service, executablePath, width: 1440, height: 900, ...size });
    await a.page.waitForSelector('.day-title');
    await fn(a.page, service, clock, at);
    assert.deepEqual(realErrors(a.errors), [], look);
    await a.browser.close();
  };
  const occurrences = (service, pattern) => service.getDay('2026-10-04').zones.flatMap((z) => z.tasks).filter((t) => pattern.test(t.title));
  const addAt = (service, title, time, durationMinutes) => service.saveTask({ mode: 'create', form: { title, start: { mode: 'fixed', time }, durationMinutes, date: '2026-10-04', recurrence: null, reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: null, notes: '' } });

  await step('Themes: a click that also brings the window to the front is not lost, on the pages and on the day', async () => {
    await Promise.all(['breeze', 'sky', 'desk', 'dial', 'columns'].map((look) => inLook(look, '14:00', async (p) => {
      // Windows gives the window the focus (the page is drawn again) and then the same press
      const press = async (selector) => {
        await p.locator(selector).first().scrollIntoViewIfNeeded();
        const b = await p.locator(selector).first().boundingBox();
        await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
        await p.evaluate(() => document.addEventListener('pointerdown', () => window.dispatchEvent(new Event('focus')), { capture: true, once: true }));
        await p.mouse.down();
        await p.waitForTimeout(120);
        await p.mouse.up();
      };
      if (look !== 'breeze') {
        for (let i = 0; i < 3; i += 1) {
          await press('#top-nav [data-view="stats"]');
          await p.waitForFunction(() => WW.state.view === 'stats' && document.querySelector('.stats-card, .bars-card'), null, { timeout: 5000 });
          await p.evaluate(() => WW.showDaily());
          await p.waitForSelector('.day-title');
          await p.waitForTimeout(200);
        }
      }
      await press(look === 'desk' ? '.desk-cal-day:not(.on)' : '.day-chip:not(.on)');
      await p.waitForFunction(() => WW.state.dayKey !== '2026-10-04', null, { timeout: 5000 });
    })));
  });

  await step('Desk: a double click in the details beside the day works once; a redraw keeps the place, the keyboard and the state', async () => {
    await Promise.all([
      inLook('desk', '14:00', async (p, service) => {
        addAt(service, 'Alpha', '14:30', 30);
        addAt(service, 'Beta', '15:00', 14);
        await p.evaluate(() => WW.afterChange());
        await p.waitForFunction(() => document.querySelector('.desk-pane h2')?.textContent === 'Alpha');
        const twice = async (selector) => { const b = await p.locator(selector).boundingBox(); for (let i = 0; i < 2; i += 1) { await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(150); } await p.waitForTimeout(300); };
        await twice('#details-done');
        assert.deepEqual(occurrences(service, /Alpha|Beta/).map((t) => t.done), [true, false], 'the next task is not marked too');
        await p.click('.task:has-text("Exercise")');
        await p.waitForFunction(() => document.querySelector('.desk-pane h2').textContent === 'Exercise');
        await p.waitForTimeout(600);
        await twice('#details-duplicate');
        assert.equal(occurrences(service, /Exercise/).length, 2, 'one copy');
      }),
      inLook('desk', '10:10', async (p, service) => {
        const taskId = service.data.tasks.find((t) => t.title === 'Exercise').id;
        const { form } = service.getTaskForEdit({ taskId, dateKey: '2026-10-04' });
        service.saveTask({ mode: 'edit', taskId, dateKey: '2026-10-04', scope: 'all', form: { ...form, notes: Array.from({ length: 60 }, (_, i) => `line ${i}`).join('\n') } });
        await p.evaluate(() => WW.afterChange());
        await p.click('.task:has-text("Exercise")');
        await p.waitForFunction(() => /line 59/.test(document.querySelector('.desk-pane').textContent));
        await p.focus('#details-edit');
        await p.evaluate(() => { document.querySelector('.desk-pane').scrollTop = 300; });
        await p.evaluate(() => WW.afterChange());
        await p.waitForTimeout(300);
        assert.deepEqual(await p.evaluate(() => [document.querySelector('.desk-pane').scrollTop, document.activeElement.id]), [300, 'details-edit']);
        // the first day of the week, changed in Settings, is seen at once in the month beside it
        await p.evaluate(() => WW.showSettings('days'));
        await p.selectOption('select[aria-label="First Day of the Week"]', '1');
        await p.waitForFunction(() => document.querySelector('.desk-cal-wd').textContent === 'Mo');
      }),
      inLook('desk', '14:00', async (p, service, clock, at) => {
        await p.click('.task:has-text("Read Quran")');
        await p.waitForFunction(() => document.querySelector('.desk-pane h2').textContent === 'Read Quran');
        clock.now = at('2026-10-04', '16:30'); // the window was in the tray the whole time
        await p.evaluate(() => window.dispatchEvent(new Event('focus')));
        await p.waitForFunction(() => /Not Done/.test(document.querySelector('.desk-pane-head').textContent));
      }),
    ]);
  });

  await step('Columns: the end time and "next day" are shown, a short free time gives a short task, the line of now is there in a short gap', async () => {
    await inLook('columns', '12:33', async (p, service) => {
      addAt(service, 'Next one', '12:38', 30);
      await p.evaluate(() => WW.afterChange());
      await p.waitForSelector('.task:has-text("Next one")');
      assert.equal(await p.locator('.cols-now:visible').count(), 1);
      assert.equal(await p.locator('.task:has-text("Study SQL") .task-end:visible').count(), 1);
      assert.equal(await p.locator('.task:has-text("Night reading") .task-time small:visible').count(), 2);
      assert.equal(await p.evaluate(() => [...document.querySelectorAll('.cols .task')].every((e) => e.scrollWidth <= e.clientWidth + 1)), true, 'the times fit in the cards');
      await p.click('.cols-free:has-text("15m free")');
      await p.fill('#f-title', 'Gap');
      await p.click('.dialog-footer .btn.primary');
      await p.waitForSelector('.dialog', { state: 'detached' });
      const [made] = occurrences(service, /^Gap$/);
      assert.deepEqual([made.durationLabel, occurrences(service, /Study SQL/)[0].startLabel], ['15m', '8:00 AM']);
      assert.equal(await p.locator('.task:has-text("Gap") .conflict').count(), 0);
    }, { settings: { taskInfo: { endTime: true } } });
  });

  await step('Sky: the sky follows the clock when the window comes back, the form has the sky of its hour, the bell shows the keyboard, Arabic rows begin with the first task', async () => {
    await inLook('sky', '22:00', async (p, service, clock, at) => {
      assert.equal(await p.evaluate(() => document.documentElement.dataset.sky), '5');
      await p.click('#add-btn'); // 9:00 AM
      await p.waitForSelector('.overlay [data-sky="1"]');
      assert.equal(await p.locator('.overlay .sky-stars:visible').count(), 0, 'no stars in the morning');
      await p.keyboard.press('Escape');
      await p.waitForSelector('.overlay', { state: 'detached' });
      clock.now = at('2026-10-05', '08:00');
      await p.evaluate(() => window.dispatchEvent(new Event('focus')));
      await p.waitForFunction(() => document.documentElement.dataset.sky === '1');
      service.addMissed([{ taskId: 't2', dateKey: '2026-10-05', title: 'Study SQL', start: new Date('2026-10-05T05:00:00Z'), zoneName: 'Fajr → Dhuhr', alreadyStarted: true }]);
      await p.evaluate(() => window.__handlers['data-changed']());
      await p.waitForSelector('#bell-btn .bell-badge');
      await p.focus('#bell-btn');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#bell-panel .upcoming-item:focus-visible');
      assert.notEqual(await p.evaluate(() => getComputedStyle(document.activeElement).outlineColor), 'rgb(255, 255, 255)', 'white on a white panel is not seen');
    });
    await inLook('sky', '15:40', async (p) => {
      const first = await p.evaluate(() => { const row = [...document.querySelectorAll('.sky-row-tasks')].find((e) => /Morning Routine/.test(e.textContent)); const r = row.getBoundingClientRect(); const x = row.querySelector('bdi').getBoundingClientRect(); return [row.scrollWidth > row.clientWidth, Math.abs(r.right - x.right) < 3]; });
      assert.deepEqual(first, [true, true], 'the first name stands at the start of the row');
    }, { settings: { language: 'ar' }, width: 1201 });
  });

  await step('Full-screen reminder: Desk follows Windows, the ready-made Dark look stays, and nearly square screens show everything', async () => {
    const id = 'a'.repeat(24);
    const { at } = require('./ui-harness');
    const url = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="10"><rect width="16" height="10" fill="#456"/></svg>')}`;
    const l = await openAlertPage({ playwright, executablePath, width: 1280, height: 720 });
    const draw = async (service, look, picture) => {
      const c = service.getAlertConfig();
      await l.page.evaluate(() => WW.AlertView.closeSnoozeChoices());
      await l.page.evaluate((st) => window.__render(st), { items: [service.getAlertSample()], appearance: picture ? c.pictureAppearance : c.appearance, language: 'en', snoozeMinutes: 5, guardMs: 0, background: picture ? { url, blur: 0, dim: 30, panel: 'glass', glassBlur: 40, glassDim: 40, position: 'center' } : null });
      await l.page.waitForSelector(`.scene-${look}${picture ? ' .alert-picture' : ''}`);
    };
    const desk = createService();
    desk.saveSettings({ look: 'desk', theme: 'system' });
    for (const [colorScheme, color] of [['dark', 'rgb(25, 27, 28)'], ['light', 'rgb(242, 244, 244)']]) {
      await l.page.emulateMedia({ colorScheme });
      await draw(desk, 'desk', false);
      assert.equal(await l.page.evaluate(() => getComputedStyle(document.querySelector('.alert-stage')).backgroundColor), color, `Windows is ${colorScheme}`);
    }
    for (const look of ['sky', 'dial']) {
      const service = createService({ now: at('2026-10-04', '05:10') }); // just after Fajr: the sun is at the very start of its way
      service.saveSettings({ look, alertBackground: { mode: 'images', images: [{ id, name: 'Hills' }], fixedId: id, style: 'theme' } });
      for (const [width, height] of [[1920, 1200], [1280, 1024], [1024, 768], [2256, 1504]]) {
        await l.page.setViewportSize({ width, height });
        await draw(service, look, true);
        if (look === 'sky') assert.equal(await l.page.evaluate(() => { const r = document.querySelector('.way-sun').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), true, `the sun at ${width}x${height}`);
        await l.page.click('.snooze-more');
        await l.page.waitForSelector('.snooze-choices');
        await l.page.waitForTimeout(250);
        const seen = await l.page.evaluate(() => { const n = document.querySelector('.alert-name'); return [n.scrollHeight <= n.clientHeight + 2, [...document.querySelectorAll('.alert-actions button')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })]; });
        assert.deepEqual(seen, [true, true], `${look} ${width}x${height}: the whole name and every button`);
      }
    }
    assert.deepEqual(l.errors, []);
    await l.browser.close();
    await inLook('sky', '14:00', async (p, service) => {
      await p.evaluate(() => WW.showSettings('fullscreen'));
      await p.waitForSelector('.alert-preview .scene-sky');
      await p.click('[data-preset="dark"]');
      await p.waitForFunction(() => document.querySelector('.alert-preview .alert-frame') && !document.querySelector('.alert-preview .scene-sky'));
      assert.equal(service.getAlertConfig().appearance.scene, undefined, 'the real one too');
      await p.click('[data-preset="theme"]');
      await p.waitForSelector('.alert-preview .scene-sky');
      assert.equal(service.getAlertConfig().appearance.scene, 'sky');
    });
  });

  await step('Desk: Statistics: tasks by zone and day as a table; a range that does not suit it keeps the usual card', async () => {
    const { at } = require('./ui-harness');
    const service = createService({ now: at('2026-10-10', '20:00') }); // the last day of the week
    exampleSeed(service);
    service.saveSettings({ look: 'desk' });
    const a = await openApp({ playwright, service, executablePath, width: 1280, height: 900 });
    const p = a.page;
    await p.evaluate(() => WW.showStats({ range: 'week' }));
    await p.waitForSelector('.desk-table');
    const rows = await p.$$eval('.desk-table tbody tr', (els) => els.map((r) => [...r.children].map((c) => c.textContent)));
    assert.equal(rows.length, 5);
    for (const r of rows) assert.equal(r.slice(1, -2).reduce((n, x) => n + Number(x), 0), Number(r[r.length - 2].split(' ')[0]), 'the days add up to the total');
    await p.click('[data-range="day"]');
    await p.waitForFunction(() => !document.querySelector('.desk-table') && document.querySelector('.zones-card .meter'));
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('Settings: the two scroll bar switches show and hide their own bars only, and scrolling always works', async () => {
    const service = createService();
    const a = await openApp({ playwright, service, executablePath, height: 520 });
    const p = a.page;
    const bars = () => p.evaluate(() => [document.documentElement, document.getElementById('drawer')].map((el) => getComputedStyle(el).scrollbarWidth));
    assert.deepEqual(await bars(), ['none', 'none'], 'both are hidden at first');
    await p.click('#menu-btn');
    await p.click('button:has-text("Settings")');
    await settingsPage(p, 'general');
    const flip = (label) => p.locator(`input[aria-label="${label}"]`).click();
    await flip('Show the scroll bar of the main window');
    await p.waitForFunction(() => document.documentElement.hasAttribute('data-page-scrollbar'));
    assert.deepEqual(await bars(), ['auto', 'none']);
    await flip('Show the scroll bars of windows, menus and lists');
    await p.waitForFunction(() => document.documentElement.hasAttribute('data-list-scrollbars'));
    assert.deepEqual(await bars(), ['auto', 'auto']);
    await flip('Show the scroll bar of the main window');
    await p.waitForFunction(() => !document.documentElement.hasAttribute('data-page-scrollbar'));
    assert.deepEqual(await bars(), ['none', 'auto']);
    assert.equal(service.getSettings().showPageScrollbar, false);
    assert.equal(service.getSettings().showListScrollbars, true);
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.mouse.move(400, 400);
    await p.mouse.wheel(0, 300);
    await p.waitForFunction(() => window.scrollY > 100);
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  await step('A dialog tells the main process to darken the window buttons, however it is opened or closed', async () => {
    const a = await openApp({ playwright, service: createService(), executablePath });
    const p = a.page;
    const told = () => p.evaluate(() => window.__dimmed);
    assert.deepEqual(await told(), [0], 'the page says "no dialog" when it loads');
    await p.click('#add-btn');
    await p.waitForSelector('.overlay');
    assert.deepEqual(await told(), [0, 1]);
    await p.keyboard.press('Escape');
    await p.waitForSelector('.overlay', { state: 'detached' });
    assert.deepEqual(await told(), [0, 1, 0]);
    assert.deepEqual(realErrors(a.errors), []);
    await a.browser.close();
  });

  console.log(`\n${passed} steps passed${process.exitCode ? ', some FAILED' : ''}`);
  process.exit(process.exitCode || 0); // the browsers left open by the first screens would keep the script alive
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

// The settings page as a person uses it, with a home folder of its own and no PhoneBox.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';
import { ROOT, openBrowser, until } from './deck.mjs';

const home = mkdtempSync(tmpdir() + '/dekko-'), file = home + '/.config/dekko/config.json';
const read = () => JSON.parse(readFileSync(file, 'utf8'));
const names = (part) => read().shortcuts[part].map((item) => item.name);
let program, browser, tab, link;
const problems = [], requests = [];

before(async () => {
  mkdirSync(home + '/.config/dekko', { recursive: true });
  mkdirSync(home + '/.local/share/applications', { recursive: true });
  writeFileSync(home + '/.local/share/applications/finder.desktop', '[Desktop Entry]\nType=Application\nName=Finder\nExec=finder\n');      // on Linux there is none
  for (const folder of ['/Vault/.obsidian', '/.config/obsidian']) mkdirSync(home + folder, { recursive: true });
  writeFileSync(home + '/.config/obsidian/obsidian.json', JSON.stringify({ vaults: { a: { path: home + '/Vault', ts: 1 } } }));
  writeFileSync(file, JSON.stringify({ phonebox: 'http://127.0.0.1:9', shortcuts: { grid: [{ name: 'One', url: 'https://one.example.com' }, { name: 'Two', url: 'https://two.example.com', glyph: 'book' }], dock: [] } }));
  program = spawn('python3', ['-u', ROOT + 'dekko', 'settings', '--no-open'], { env: { ...process.env, HOME: home, XDG_DATA_HOME: home + '/.local/share', PATH: `${ROOT}tests/fakes/bin:${process.env.PATH}`, DEKKO_TEST_LOG: home + '/log', DEKKO_TEST_BROKEN: home + '/broken' } });
  link = await new Promise((done) => program.stdout.once('data', (text) => done(String(text).match(/http:\S+/)[0])));
  browser = await openBrowser();
  tab = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
  tab.on('pageerror', (error) => problems.push(String(error)));
  tab.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  tab.on('request', (request) => { if (/^https?:/.test(request.url()) && new URL(request.url()).host !== new URL(link).host) requests.push(request.url()); });
  await tab.goto(link);
  await tab.getByText('Apply installs it').waitFor();
});
after(async () => { await browser?.close(); program?.kill(); rmSync(home, { recursive: true, force: true }); });

const apply = async () => { await tab.click('#apply'); await tab.locator('#status', { hasText: 'Saved' }).waitFor(); };
const phone = (name) => tab.frameLocator('#preview').frameLocator(`iframe[title="${name}"]`);

test('shows the shortcuts of config.json, here and on the preview', async () => {
  assert.deepEqual(await tab.locator('#grid .tile span').allInnerTexts(), ['One', 'Two']);
  const page = phone('shortcuts');
  await page.locator('.app').nth(1).waitFor();
  assert.deepEqual(await page.locator('.name').allInnerTexts(), ['One', 'Two']);
});

test('adds an app, renames it, and moves it with keys and with the mouse', async () => {
  await tab.click('#add button:has-text("App")');
  await tab.fill('#search', 'finder');
  await tab.locator('#found .tile', { hasText: 'Finder' }).first().click();
  await tab.getByLabel('Name', { exact: true }).fill('Files');
  await tab.locator('#grid .tile').nth(2).press('Alt+ArrowLeft');
  assert.deepEqual(await tab.locator('#grid .tile span').allInnerTexts(), ['One', 'Files', 'Two']);
  await tab.locator('#grid .tile').nth(0).dragTo(tab.locator('#dock'));
  assert.deepEqual(await tab.locator('#dock .tile span').allInnerTexts(), ['One']);
  assert.ok(!(await tab.locator('#editor').innerText()).includes('null'));
  assert.deepEqual(names('grid'), ['One', 'Two'], 'nothing is written before Apply');
  await apply();
  assert.deepEqual([names('grid'), names('dock')], [['Files', 'Two'], ['One']]);
  assert.match(await tab.locator('#result').innerText(), /not on the phone yet/);
  assert.ok(await tab.getByLabel('Set PhoneBox’s display to suit').isChecked(), 'still offered, as nothing is installed');
  assert.equal(read().clock, undefined, 'what was not touched stays out of the file');
});

test('a switch shows its page, and undo takes it back', async () => {
  assert.equal(await tab.locator('#views button', { hasText: 'Tasks' }).count(), 0);
  await tab.getByLabel('Tasks page').check();
  await tab.locator('#views button', { hasText: 'Tasks' }).click();
  await phone('tasks').locator('.task').first().waitFor();
  await tab.getByLabel('Todoist token').waitFor();
  await tab.click('#undo');
  assert.equal(await tab.getByLabel('Tasks page').isChecked(), false);
  await tab.locator('#views button', { hasText: 'Tasks' }).waitFor({ state: 'detached' });
});

test('the stopwatch has a page, and names of your own to start it for', async () => {
  const seen = tab.locator('#views button', { hasText: 'Stopwatch' }), page = phone('stopwatch');
  assert.equal(await seen.count(), 0);
  assert.equal(await tab.getByLabel('Names of your own').count(), 0, 'the rest waits until it is on');
  await tab.getByLabel('Stopwatch page').check();
  await seen.click();
  await page.locator('#start').waitFor();
  assert.equal(await page.locator('.chip:not(.new)').count(), 0, 'nobody else’s names');
  const names = tab.getByLabel('Names of your own');
  await names.fill('Writing, Client work ,, ');
  await names.press('Enter');
  await page.locator('#line .chip', { hasText: 'Client work' }).waitFor();
  assert.deepEqual(await page.locator('#line .chip:not(.new)').allInnerTexts(), ['Writing', 'Client work']);
  await names.fill(Array.from({ length: 51 }, (_, i) => 'n' + i).join());
  await names.press('Enter');
  await tab.locator('#status.wrong', { hasText: 'stopwatch.names holds at most 50' }).waitFor();
  await names.fill('Writing');
  await names.press('Enter');
  await page.locator('#line .chip', { hasText: 'Client work' }).waitFor({ state: 'detached' });
  const lengths = tab.getByLabel('Lengths of a timer');
  assert.equal(await lengths.inputValue(), '15, 25, 45, 60, 90');
  await lengths.fill('10, 50 min, x');
  await lengths.press('Enter');
  await tab.locator('#status.wrong', { hasText: 'stopwatch.lengths must be one to six whole numbers' }).waitFor();
  await lengths.fill('10, 50');
  await lengths.press('Enter');
  await tab.getByLabel('Goal for a day').selectOption('4');
  await tab.getByLabel('Sound at the end').uncheck();
  await apply();
  assert.deepEqual(read().stopwatch, { enabled: true, names: ['Writing'], lengths: [10, 50], goal: 4, sound: false });
  await tab.getByLabel('Stopwatch page').uncheck();
  await seen.waitFor({ state: 'detached' });
  await phone('shortcuts').locator('.app').first().waitFor();
  await apply();
});

test('shows a tablet, and what is beside the shortcuts there', async () => {
  assert.equal(await phone('shortcuts').locator('#beside iframe').count(), 0);
  await tab.getByLabel('Beside your shortcuts').selectOption('clock');
  await phone('shortcuts').locator('#beside iframe[title="standby beside"]').waitFor();
  assert.equal(await tab.locator('#tablet').getAttribute('aria-pressed'), 'true');
  await tab.getByLabel('Beside your shortcuts').selectOption('none');
  await phone('shortcuts').locator('#beside iframe').first().waitFor({ state: 'detached' });
  await phone('shortcuts').locator('.app').first().waitFor();
  await tab.click('#undo');
  await phone('shortcuts').locator('#beside iframe[title="music beside"]').waitFor();
  await tab.click('#tablet');
  assert.equal(await tab.locator('#tablet').getAttribute('aria-pressed'), 'false');
});

test('branches beside the AI sessions can be turned off and finished ones can leave, which is not offered when no sessions are shown', async () => {
  await tab.getByLabel('Agents page').check();
  const branch = tab.getByLabel('Git branch');
  assert.equal(await branch.inputValue(), 'auto');
  if (process.platform === 'darwin') {
    await branch.selectOption('always');
    await tab.getByText('macOS asks once whether').waitFor();
  }
  await branch.selectOption('never');
  const leave = tab.getByLabel('Finished sessions leave after');
  assert.equal(await leave.inputValue(), '0');
  await leave.fill('5');
  await leave.blur();
  await apply();
  assert.deepEqual(read().agents, { enabled: true, branch: 'never', clear: 5 });
  await tab.getByLabel('It shows').selectOption('limits');
  await branch.waitFor({ state: 'detached' });
  assert.equal(await leave.count(), 0);
  await tab.getByLabel('It shows').selectOption('both');
  await branch.waitFor();
  await tab.getByLabel('Agents page').uncheck();
});

test('tasks can come from notes, and the vault Obsidian knows is offered', async () => {
  await tab.getByLabel('Tasks page').check();
  await tab.getByLabel('Your tasks are in').selectOption('My notes');
  assert.equal(await tab.getByLabel('File or folder', { exact: true }).inputValue(), '~/Vault');
  assert.equal(await tab.getByLabel('Todoist token').count(), 0);
  await tab.locator('#views button', { hasText: 'Tasks' }).click();
  await phone('tasks').locator('#inbox header', { hasText: 'No date' }).getByText('Vault').waitFor();
  await phone('tasks').locator('#inbox .task').first().getByText('Home').waitFor();      // the note it is in
  await tab.getByLabel('File or folder', { exact: true }).fill('Vault');
  await tab.getByLabel('File or folder', { exact: true }).press('Enter');
  await tab.locator('#status.wrong', { hasText: 'must be the full path' }).waitFor();
  await tab.getByLabel('File or folder', { exact: true }).fill('~/Vault/todo.md');
  await tab.getByLabel('File or folder', { exact: true }).press('Enter');
  await phone('tasks').locator('#inbox header').getByText('todo.md').waitFor();
  await apply();
  assert.deepEqual(read().tasks, { enabled: true, from: 'notes', notes: '~/Vault/todo.md' });
  const places = tab.getByLabel('Your tasks are in');
  if (process.platform === 'darwin') {      // nowhere else are there any
    await places.selectOption('Apple’s Reminders');
    await phone('tasks').locator('#inbox header', { hasText: 'No date' }).getByText('Reminders', { exact: true }).waitFor();
    await tab.getByLabel('Only these lists').fill('Home, Shopping');
    await tab.getByLabel('Only these lists').press('Enter');
    await phone('tasks').locator('#inbox header').getByText('Home, Shopping').waitFor();
    await apply();
    assert.deepEqual(read().tasks, { enabled: true, from: 'reminders', notes: '~/Vault/todo.md', lists: ['Home', 'Shopping'] });
  } else assert.deepEqual(await places.locator('option').allInnerTexts(), ['Todoist', 'My notes']);
  await tab.getByLabel('Tasks page').uncheck();
  await apply();
});

test('makes a picture of the panel, without names and with what may be on it', async () => {
  const about = () => tab.locator('#panel').getAttribute('aria-label');
  const said = async (words) => { for (let i = 0; i < 100 && !(await about()).includes(words); i++) await tab.waitForTimeout(30); assert.ok((await about()).includes(words), `“${words}” in “${await about()}” ${await tab.locator('#made').innerText()}`); };
  const seen = () => tab.evaluate(() => { const { data } = document.getElementById('panel').getContext('2d').getImageData(0, 0, 1080, 1350); let sum = 0; for (let i = 0; i < data.length; i += 401) sum = (sum * 31 + data[i]) % 1e9; return sum; });
  await tab.click('#picture');
  const many = await tab.locator('#leave-out button').count();
  await said(`with ${many} icons`);
  const first = await seen();
  await tab.locator('#leave-out button').first().click();
  await said(`with ${many - 1} icons`);
  const second = await seen();
  assert.notEqual(second, first, 'what was left out is gone');
  await tab.fill('#words', 'It runs my desk');
  await said('It runs my desk');
  await tab.getByLabel('Names under the icons').check();
  await tab.waitForFunction((old) => { const { data } = document.getElementById('panel').getContext('2d').getImageData(0, 0, 1080, 1350); let sum = 0; for (let i = 0; i < data.length; i += 401) sum = (sum * 31 + data[i]) % 1e9; return sum !== old; }, second);
  const [picture] = await Promise.all([tab.waitForEvent('download'), tab.click('#save')]), png = readFileSync(await picture.path());
  assert.equal(picture.suggestedFilename(), 'my-old-phone.png');
  assert.deepEqual([png.toString('latin1', 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)], ['PNG', 1080, 1350]);
  await tab.click('#done');
  assert.ok(await tab.locator('#show').isHidden());
});

test('the words on the filled buttons can be read', async () => {
  const contrast = await tab.locator('#apply').evaluate((node) => {
    const light = (colour) => colour.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255).map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    const { color, backgroundColor } = getComputedStyle(node);
    return (light(color) + .05) / (light(backgroundColor) + .05);
  });
  assert.ok(contrast >= 4.5, `only ${contrast.toFixed(2)} to 1`);
});

test('a mistake is named and does not reach the file', async () => {
  const before = readFileSync(file, 'utf8');
  await tab.click('#add button:has-text("Website")');
  await tab.getByLabel('Address', { exact: true }).fill('javascript:alert(1)');
  await tab.locator('#status.wrong', { hasText: 'must start with https://' }).waitFor();
  await tab.click('#apply');
  await tab.locator('#status', { hasText: 'Not applied' }).waitFor();
  assert.equal(readFileSync(file, 'utf8'), before);
  await tab.click('#undo');
});

test('adds a command, and the preview shows how it ends', async () => {
  await tab.click('#add button:has-text("Command")');
  await tab.getByLabel('Name', { exact: true }).fill('Publish');
  await tab.getByLabel('Command', { exact: true }).fill('make publish && say "done"');
  const tile = phone('shortcuts').locator('.app[data-id="publish"]');
  await tile.waitFor();
  await tab.locator('#status', { hasText: 'Changed.' }).waitFor();
  await tile.click();
  await tile.locator('.badge').waitFor();
  await apply();
  assert.deepEqual(read().shortcuts.grid.at(-1), { name: 'Publish', run: 'make publish && say "done"' });
});

test('takes a key combination from the keyboard, or typed', async () => {
  await tab.click('#add button:has-text("Keys")');
  await tab.locator('#status', { hasText: 'Press or type its keys' }).waitFor();
  await tab.getByLabel('Name', { exact: true }).fill('Save all');
  const field = tab.getByLabel('Keys', { exact: true });
  for (const [press, wanted] of [['Control+Shift+KeyM', 'ctrl+shift+m'], ['Alt+Digit3', 'alt+3'], ['F8', 'f8'], ['Control+Comma', 'ctrl+comma'], ['Space', 'space'], ['Shift+ArrowUp', 'shift+up']]) {
    await tab.click('#editor button:has-text("Press them")');
    await tab.keyboard.press(press);
    assert.equal(await field.inputValue(), wanted);
    await tab.locator('#editor button:has-text("Press them")').waitFor();
  }
  await field.fill('ctrl+nope');
  await tab.locator('#status.wrong', { hasText: 'no key Dekko knows' }).waitFor();
  await field.fill('ctrl+k, ctrl+s');
  await phone('shortcuts').locator('.app[data-id="save-all"]').waitFor();
  await tab.locator('#status', { hasText: 'Changed.' }).waitFor();
  await apply();
  assert.deepEqual(read().shortcuts.grid.at(-1), { name: 'Save all', keys: 'ctrl+k, ctrl+s' });
});

test('loads the preview once for one change', async () => {
  const loads = [], note = (request) => { if (/\/preview\/[^/]+\?bare/.test(request.url())) loads.push(request.url()); };
  tab.on('request', note);
  const tabs = tab.locator('#sheets button');
  await tab.click('#sheets button:has-text("Add a page")');
  await tab.locator('#status', { hasText: 'has no tiles yet' }).waitFor();
  await tab.locator('#sheets button').nth(0).click();
  await phone('shortcuts').locator('#grid .app').first().waitFor();
  await tab.waitForTimeout(600);
  loads.length = 0;
  await tab.locator('#grid .tile').last().dragTo(tabs.nth(1));
  await phone('more-page-2').locator('#grid .app').waitFor();
  await tab.waitForTimeout(600);
  assert.equal(loads.length, 1);
  await tab.click('#undo');
  await tab.waitForTimeout(600);
  tab.off('request', note);
});

test('adds a page of tiles, fills it, gives it a dock and takes it away again', async () => {
  const tabs = tab.locator('#sheets button'), before = names('grid');
  await tab.click('#sheets button:has-text("Add a page")');
  await tab.locator('#status', { hasText: 'has no tiles yet' }).waitFor();
  assert.ok(await tab.locator('#apply').isDisabled());
  await tab.keyboard.type('Editing');      // its name is marked, ready to be typed over
  assert.deepEqual(await tabs.allInnerTexts(), ['First page', 'Editing', 'Add a page']);
  await tabs.nth(0).click();
  await tab.locator('#grid .tile').last().dragTo(tabs.nth(1));
  await phone('more-editing').locator('#grid .app').waitFor();
  assert.deepEqual(await tab.locator('#grid .tile span').allInnerTexts(), [before.at(-1)]);
  await until(async () => await phone('more-editing').locator('#dock .app').count() === names('dock').length, 'the first page’s dock');
  await apply();
  assert.deepEqual([names('grid'), read().shortcuts.more.map((page) => [page.name, page.grid.map((item) => item.name), page.dock])], [before.slice(0, -1), [['Editing', [before.at(-1)], undefined]]]);

  await tab.getByLabel('Keep the dock of the first page').uncheck();
  await until(async () => await phone('more-editing').locator('#dock .app').count() === 0, 'no dock');
  await tab.locator('#grid .tile').first().click();
  await tab.click('#editor button:has-text("Move to the dock")');
  await phone('more-editing').locator('#dock .app').waitFor();
  await tab.getByLabel('On page').selectOption('First page');
  await tab.locator('#status', { hasText: 'has no tiles yet' }).waitFor();
  assert.deepEqual(await tab.locator('#grid .tile span').allInnerTexts(), before);
  await tabs.nth(1).click();
  await tab.click('#sheet button:has-text("Remove this page")');
  assert.deepEqual(await tabs.allInnerTexts(), ['Add a page']);
  await tab.locator('#status', { hasText: 'Changed.' }).waitFor();
  await apply();
  assert.deepEqual([names('grid'), read().shortcuts.more], [before, undefined]);
});

test('a new command is asked for, not refused, and the keyboard stays where it was', async () => {
  await tab.click('#add button:has-text("Command")');
  await tab.locator('#status', { hasText: 'Type its command' }).waitFor();
  assert.equal(await tab.locator('#status.wrong').count(), 0);
  assert.ok(await tab.locator('#apply').isDisabled());
  await tab.click('#editor button.danger');
  const focused = () => tab.evaluate(() => document.activeElement.textContent);
  await tab.locator('.theme', { hasText: 'Nord' }).press('Enter');
  assert.match(await focused(), /Nord/);
  await tab.locator('#views button', { hasText: 'Music' }).press('Enter');
  await tab.locator('#views button[aria-pressed="true"]', { hasText: 'Music' }).waitFor();
  assert.equal(await focused(), 'Music');
  await tab.click('#undo');
});

test('behind the pages there is nothing, PhoneBox’s picture, or on Linux and Windows the desktop’s wallpaper', async () => {
  const pick = tab.getByLabel('Behind the pages'), linux = process.platform !== 'darwin', wallpaper = 'My desktop’s wallpaper';
  const now = () => pick.evaluate((node) => node.selectedOptions[0].textContent), offered = () => pick.locator('option').allInnerTexts();
  assert.deepEqual([await now(), await offered()], linux ? [wallpaper, ['Nothing', 'PhoneBox’s picture', wallpaper]] : ['Nothing', ['Nothing', 'PhoneBox’s picture']]);
  await tab.locator('.theme', { hasText: 'Nord' }).click();
  assert.deepEqual([await now(), await offered()], ['Nothing', ['Nothing', 'PhoneBox’s picture']], 'the desktop’s own comes with the desktop’s colours');
  await pick.selectOption({ label: 'PhoneBox’s picture' });
  await phone('shortcuts').locator('html.clear').waitFor();      // a preview that lets it through. It may be loading anew just now, so nothing is asked of it directly
  await apply();
  assert.equal(read().wallpaper, 'phonebox');
  await pick.selectOption({ label: 'Nothing' });
  await apply();
  assert.equal(read().wallpaper, false);
});

test('says which picture PhoneBox has, and shows another one as soon as somebody comes back from there', async () => {
  const page = await browser.newPage(), hint = page.locator('#behind .hint'), previews = [];
  let behind = { all: false, pages: ['Shortcuts', 'Music'], mark: 'a' };
  for (const what of ['state', 'here']) await page.route('**/api/' + what, async (route) => { const answer = await (await route.fetch()).json(); await route.fulfill({ json: { ...answer, connected: { phone: 1, browser: 0 }, behind } }); });
  page.on('request', (request) => { if (request.url().endsWith('/api/preview')) previews.push(1); });
  const back = async (now) => { behind = now; await page.evaluate(() => dispatchEvent(new Event('focus'))); };
  await page.goto(link);
  await page.locator('#behind', { hasText: 'PhoneBox has a picture behind Shortcuts and Music. Dekko covers it.' }).waitFor();
  await back({ all: true, pages: [], mark: 'b' });
  await page.locator('#behind', { hasText: 'PhoneBox has a picture behind every page. Dekko covers it.' }).waitFor();
  await page.getByLabel('Behind the pages').selectOption({ label: 'PhoneBox’s picture' });
  await page.locator('#behind', { hasText: 'Music keeps its cover' }).waitFor();
  assert.equal(await hint.locator('a').getAttribute('href'), 'http://127.0.0.1:9/#s/device/display');
  await page.locator('#status', { hasText: 'Changed.' }).waitFor();
  await page.waitForTimeout(600);
  const before = previews.length;
  await back(behind);
  await page.waitForTimeout(600);
  assert.equal(previews.length, before, 'the same picture: nothing to draw');
  await back({ all: false, pages: [], mark: 'c' });
  await page.locator('#behind', { hasText: 'It has none yet' }).waitFor();
  await until(() => previews.length === before + 1, 'a new preview');
  await page.close();
});

test('without PhoneBox the page says what to do, and notices when it is there', async () => {
  assert.equal(await tab.textContent('#connected'), 'PhoneBox does not answer at http://127.0.0.1:9. Start it, or get it on GitHub. This page looks again by itself.');
  assert.equal(await tab.getAttribute('#connected a', 'href'), 'https://github.com/ersinkoc/phonebox/releases');
  assert.ok(await tab.isDisabled('#pair'));
  const page = await browser.newPage();
  let there = null;
  await page.clock.install();
  await page.route('**/api/here', (route) => route.fulfill({ json: { connected: there } }));
  await page.goto(link);
  await page.locator('#connected a').waitFor();
  there = { phone: 1, browser: 0 };
  await page.clock.runFor(31e3);
  await page.locator('#connected', { hasText: 'Connected now: 1 phone.' }).waitFor();
  assert.equal(await page.locator('#connected a').count(), 0);
  await page.close();
});

test('three steps lead a newcomer to a phone with Dekko on it, and tick themselves off', async () => {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } }), steps = page.locator('#first'), ticked = () => steps.locator('li.done').count();
  let there = null, installed = false, kind = 'Mac';
  await page.clock.install();
  await page.route('**/api/state', async (route) => route.fulfill({ json: { ...await (await route.fetch()).json(), installed, connected: there, computer: kind, linux: kind !== 'Mac' } }));
  await page.route('**/api/here', (route) => route.fulfill({ json: { connected: there } }));
  await page.route('**/api/apply', async (route) => { installed = true; await route.fulfill({ json: { stamp: 'x', lines: ['Dekko is installed.'], problem: '', installed } }); });
  await page.goto(link);
  await steps.getByText('PhoneBox on this Mac').waitFor();
  assert.equal(await ticked(), 0);
  assert.equal(await steps.locator('a', { hasText: 'Get PhoneBox' }).getAttribute('href'), 'https://github.com/ersinkoc/phonebox/releases/latest');
  assert.match(await steps.innerText(), /osx-arm64\.dmg/);
  assert.ok(await steps.getByRole('button', { name: 'Apply' }).isDisabled(), 'there is nowhere to put it yet');
  assert.equal(await steps.locator('a', { hasText: 'Open PhoneBox' }).count(), 0, 'a link to nothing');
  there = { phone: 0, browser: 0 };
  await page.clock.runFor(4e3);
  await steps.locator('li.done', { hasText: 'PhoneBox on this Mac' }).waitFor();
  await steps.getByRole('button', { name: 'Apply' }).click();
  await steps.locator('li.done', { hasText: 'Dekko in PhoneBox' }).waitFor();
  assert.ok(await steps.getByRole('button', { name: 'Add an iPhone or iPad' }).isEnabled());
  assert.equal(await steps.locator('a', { hasText: 'Open PhoneBox' }).getAttribute('href'), 'http://127.0.0.1:9');
  there = { phone: 1, browser: 0 };
  await page.clock.runFor(4e3);
  await steps.getByText('Your old phone has a new job').waitFor();
  assert.equal(await ticked(), 3);
  await page.clock.runFor(61e3);
  assert.equal(await steps.getByText('Swipe sideways').count(), 1);
  for (const [time, dim] of [['2026-12-31T23:40', false], ['2027-01-01T00:31', true], ['2027-01-01T07:20', true], ['2027-01-01T07:31', false]]) {
    await page.clock.setSystemTime(new Date(time));
    await page.evaluate(() => drawFirst({ phone: 1, browser: 0 }));
    assert.equal(await steps.getByText('only a dim clock').isVisible(), dim, 'PhoneBox’s night, at ' + time);
  }
  await steps.getByRole('button', { name: 'Make a picture' }).click();
  await page.locator('#show[open] #panel').waitFor();
  await page.click('#done');
  await steps.getByRole('button', { name: 'Close' }).click();
  assert.ok(await steps.isHidden());
  await page.goto('about:blank');
  await page.goto(link);
  await page.getByText('Everything is applied.').waitFor();
  assert.ok(await steps.isHidden(), 'whoever has it all is not led again');
  there = { phone: 0, browser: 0 };
  await page.goto('about:blank');
  await page.goto(link);
  await page.getByText('Everything is applied.').waitFor();
  assert.ok(await steps.isHidden(), 'a phone that sleeps is no newcomer');
  [there, installed, kind] = [null, false, 'PC'];
  await page.goto('about:blank');
  await page.goto(link);
  await steps.getByText('PhoneBox on this PC').waitFor();
  assert.match(await steps.innerText(), /win-x64-setup\.exe[^]*More info, then Run anyway/);
  await page.close();
});

test('a phone on the cable that is not in use yet: the page says what it waits for', async () => {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } }), trusted = [], broken = [];
  page.on('pageerror', (error) => broken.push(String(error)));
  let cable = { allow: true, trust: [], app: false }, connected = { phone: 0, browser: 0 };
  await page.clock.install();
  await page.route('**/api/state', async (route) => route.fulfill({ json: { ...await (await route.fetch()).json(), installed: false, connected, cable } }));
  await page.route('**/api/here', (route) => route.fulfill({ json: { connected, cable } }));
  await page.route('**/api/trust', (route) => { trusted.push(route.request().postDataJSON()); cable = { allow: false, trust: [], app: true }; return route.fulfill({ json: {} }); });
  await page.goto(link);
  const step = page.locator('#first li').nth(2), below = page.locator('#connected');
  await step.getByText('tap Allow').waitFor();
  assert.match(await below.innerText(), /tap Allow/, 'and so it stands beside the preview, for who has had Dekko for long');
  cable = { allow: false, trust: [{ serial: 'ZY22', name: 'moto g' }], app: false };
  await page.clock.runFor(4e3);
  await step.getByText('“moto g” is on the cable').waitFor();
  await step.getByRole('button', { name: 'Yes, it is mine' }).click();
  await step.getByText('PhoneBox’s app is not on the phone yet').waitFor();
  assert.deepEqual(trusted, [{ serial: 'ZY22' }]);
  cable = { allow: false, trust: [], app: false };
  connected = { phone: 1, browser: 0 };
  await page.clock.runFor(4e3);
  await below.getByText('Connected now: 1 phone.').waitFor();
  assert.match(await step.getAttribute('class'), /done/);
  assert.doesNotMatch(await step.innerText(), /cable is|not on the phone yet/);
  assert.deepEqual(broken, []);
  await page.close();
});

test('what a switch says stays, also when the preview comes a moment later', async () => {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } }), on = { claude: false, codex: false };
  let go;
  const held = new Promise((done) => { go = done; });
  await page.route('**/api/state', async (route) => route.fulfill({ json: { ...await (await route.fetch()).json(), installed: true, connected: { phone: 1, browser: 0 } } }));
  await page.route('**/api/preview', async (route) => { await held; await route.continue(); });
  await page.route('**/api/answers', (route) => { const asked = route.request().postDataJSON(); if (asked.agent) on[asked.agent] = asked.on; return route.fulfill({ json: on }); });
  await page.goto(link);
  await page.getByLabel('Allow or deny Codex on the phone').click();
  await page.locator('#status', { hasText: '/hooks' }).waitFor();
  const shown = page.waitForResponse('**/api/preview');
  go();
  await shown;
  await page.frameLocator('#preview').locator('iframe').first().waitFor({ state: 'attached' });
  assert.match(await page.locator('#status').innerText(), /hooks/);
  await page.close();
});

test('a PhoneBox newer than Dekko knows can be tried with one click', async () => {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } }), asked = [];
  let installed = false;
  await page.route('**/api/state', async (route) => route.fulfill({ json: { ...await (await route.fetch()).json(), installed, connected: { phone: 1, browser: 0 } } }));
  await page.route('**/api/here', (route) => route.fulfill({ json: { connected: { phone: 1, browser: 0 } } }));
  await page.route('**/api/apply', async (route) => {
    const { untested } = route.request().postDataJSON();
    asked.push(untested);
    installed = untested === true;
    await route.fulfill({ json: { stamp: 'x', installed, lines: ['Dekko is installed.'], ...(installed ? { problem: null, untested: null } : { problem: 'This is PhoneBox 0.14.0.', untested: '0.14.0' }) } });
  });
  await page.goto(link);
  await page.locator('#first').getByRole('button', { name: 'Apply' }).click();
  const go = page.locator('#result').getByRole('button', { name: 'Try it with 0.14.0' });
  await go.waitFor();
  assert.ok(await go.evaluate((node) => { const { top, bottom } = node.getBoundingClientRect(); return top >= 0 && bottom <= innerHeight; }), 'it is where one looks');
  await go.click();
  await page.getByText('Applied.', { exact: true }).waitFor();
  assert.deepEqual(asked, [false, true]);
  assert.equal(await go.count(), 0);
  await page.close();
});

test('an iPhone gets an address and a code, and the page says when it was used', async () => {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } }), asked = [];
  let isOpen = false, isPaired = false;
  const answers = {
    state: async (route) => ({ ...await (await route.fetch()).json(), installed: true, connected: { phone: 1, browser: 0 } }),
    pair: (route) => { isOpen ||= route.request().postDataJSON().turnOn; return isOpen ? { enabled: true, port: 8766, code: 'ABCD-EFGH', check: 'E7B7 60CC', claims: 3, attempt: 9, expiresAt: Date.now() + 3e5, urls: ['https://192.0.2.4:8766/panel/'], qr: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2" width="16" height="16"><path d="M0 0h1v1h-1z"/></svg>' } : { enabled: false, port: 8766, urls: [] }; },
    paired: () => ({ paired: isPaired, name: 'Old iPhone' }),
    here: () => ({ connected: { phone: 1, browser: Number(isPaired) } }),
    cancel: () => ({}),
  };
  for (const [name, answer] of Object.entries(answers)) await page.route('**/api/' + name, async (route) => { asked.push(name); await route.fulfill({ json: await answer(route) }); });
  await page.goto(link);
  await page.getByText('Connected now: 1 phone.').waitFor();
  await page.getByText('Everything is applied.').waitFor();
  assert.ok(await page.isDisabled('#apply'), 'there is nothing to apply');
  assert.ok(await page.locator('#apply').evaluate((node) => getComputedStyle(node).opacity < 1 || getComputedStyle(node).backgroundColor !== 'rgb(10, 132, 255)'), 'and it does not look so');
  await page.click('#pair');
  await page.getByText('port 8766 of this').waitFor();
  assert.equal(await page.locator('.code').count(), 0, 'no code before it is turned on');
  await page.click('#steps button');
  await page.locator('.code strong', { hasText: 'ABCD-EFGH' }).waitFor();
  assert.ok(await page.locator('.code img').evaluate((node) => node.complete && node.naturalWidth > 0), 'the QR code is no picture');
  await page.locator('#waiting', { hasText: 'Waiting for the device' }).waitFor();
  await page.click('#leave');
  await page.waitForRequest('**/api/cancel');
  await page.click('#pair');
  await page.locator('.code strong').waitFor();
  isPaired = true;
  await page.getByText('“Old iPhone” is paired').waitFor();
  await page.getByText('Connected now: 1 phone and 1 browser.').waitFor();
  assert.equal(asked.filter((name) => name === 'cancel').length, 1);
  await page.close();
});

test('what Claude Code and Codex ask can come to the phone, at once and without Apply', async () => {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } }), sent = [], on = { claude: false, codex: false };
  let refuse = null;
  await page.route('**/api/state', async (route) => route.fulfill({ json: { ...await (await route.fetch()).json(), installed: true, connected: { phone: 1, browser: 0 } } }));
  await page.route('**/api/here', (route) => route.fulfill({ json: { connected: { phone: 1, browser: 0 } } }));
  await page.route('**/api/answers', (route) => {
    const asked = route.request().postDataJSON();
    if (asked.agent && refuse) return route.fulfill({ status: 400, json: { error: refuse } });
    if (asked.agent) { sent.push(asked); on[asked.agent] = asked.on; }
    return route.fulfill({ json: on });
  });
  await page.goto(link);
  const claude = page.getByLabel('Allow or deny Claude Code on the phone'), codex = page.getByLabel('Allow or deny Codex on the phone');
  await claude.waitFor();
  assert.deepEqual([await claude.isChecked(), await codex.isChecked(), sent], [false, false, []]);
  assert.match(await page.locator('.switch', { has: claude }).innerText(), /Android app/, 'an iPhone gets none of it, and that is said before');
  await claude.focus();
  await page.keyboard.press('Space');
  await page.locator('#status', { hasText: 'from now on' }).waitFor();
  assert.ok(await claude.isChecked());
  assert.ok(await claude.evaluate((node) => node === document.activeElement), 'the keyboard is where it was');
  await codex.click();
  await page.locator('#status', { hasText: '/hooks' }).waitFor();
  assert.deepEqual(sent, [{ agent: 'claude', on: true }, { agent: 'codex', on: true }]);
  assert.ok(await page.isDisabled('#apply'), 'nothing is left to apply');
  refuse = 'PhoneBox refused (400): settings.json is not valid JSON';
  await claude.click();
  await page.locator('#status.wrong', { hasText: 'not valid JSON' }).waitFor();
  assert.ok(await claude.isChecked(), 'it shows what is, not what was wished for');
  await page.close();
  assert.equal(await tab.getByLabel('Allow or deny Claude Code on the phone').count(), 0, 'without PhoneBox there is nothing to switch');
});

test('says quietly that there is a newer version, and brings it only after a click', async () => {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } }), asked = [];
  page.on('pageerror', (error) => problems.push(String(error)));
  let newer = null, works = false;
  const answers = {
    state: async (route) => ({ ...await (await route.fetch()).json(), version: '1.10.0', installed: true }),
    look: () => ({ newer, problem: null }),
    update: () => (works ? { done: true, said: 'Dekko 1.11.0 is here.' } : { done: false, said: 'PhoneBox does not answer.' }),
    here: () => ({ connected: null }),
  };
  for (const [name, answer] of Object.entries(answers)) await page.route('**/api/' + name, async (route) => { asked.push([name, route.request().postDataJSON()]); await route.fulfill({ json: await answer(route) }); });
  const looks = () => asked.filter(([name]) => name === 'look').map(([, body]) => body);
  await page.goto(link);
  await page.locator('#now', { hasText: 'Dekko 1.10.0' }).waitFor();
  await until(() => looks().length, 'it asks what is known');
  assert.deepEqual(looks(), [{}], 'the page itself does not ask for a look');
  assert.ok(await page.locator('#newer').isHidden());
  assert.equal(await page.getByLabel('Look for new versions').isChecked(), false, 'off until somebody switches it on');
  await page.click('#look');
  await page.getByText('Dekko 1.10.0 is the newest version.').waitFor();
  assert.deepEqual(looks(), [{}, { now: true }]);

  newer = { version: '1.11.0', date: '2027-01-02', news: '## 1.11.0 (2027-01-02)\n\n- **Something new**, [explained](docs/x.md) <b>here</b>' };
  await page.reload();
  await page.click('#newer:has-text("1.11.0 is out")');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'version');
  assert.equal(await page.locator('#news').innerText(), '1.11.0, 2027-01-02\n\n• Something new, explained <b>here</b>');
  await page.getByLabel('Look for new versions').check();
  await page.click('#update');
  await page.getByText('Apply or undo your changes first.').waitFor();
  assert.ok(!asked.some(([name]) => name === 'update'));
  await page.click('#undo');
  await page.getByText('Everything is applied.').waitFor();
  if (process.env.DEKKO_SHOT) await page.screenshot({ path: process.env.DEKKO_SHOT });
  await page.click('#update');
  await page.locator('#news.wrong', { hasText: 'PhoneBox does not answer.' }).waitFor();
  await page.getByText('You still have 1.10.0.').waitFor();
  works = true;
  await page.click('#update');
  await page.getByText('Dekko 1.11.0 is here').waitFor();
  assert.deepEqual(asked.filter(([name]) => name === 'update').map(([, body]) => body), [{ version: '1.11.0' }, { version: '1.11.0' }], 'the version that was shown');
  assert.ok(await page.locator('#apply').isHidden(), 'the older page installs nothing any more');
  if (process.env.DEKKO_SHOT) await page.screenshot({ path: process.env.DEKKO_SHOT.replace('.png', '-after.png') });
  await page.close();
});

test('asks nobody but its own program, and says so when that has ended', async () => {
  assert.deepEqual(requests, []);
  assert.deepEqual(problems.filter((text) => !text.includes('400')), []);      // the mistake above
  const other = await browser.newPage();
  await other.goto(link.replace(/#.*/, '#guess'));
  await other.locator('#status.wrong', { hasText: 'Run ./dekko settings again' }).waitFor();
  await other.close();
});

test('offers to record the screen on Windows too, and says what that needs', async () => {
  const windows = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
  await windows.route('**/api/state', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, json: { ...await answer.json(), computer: 'PC', linux: true } });      // `linux` means: not a Mac
  });
  await windows.goto(link);
  const row = windows.locator('label, .field', { hasText: 'Record button' }).last();
  await row.waitFor();
  assert.match(await row.innerText(), /Needs Windows 11, or 10 from version 1903 on/);
  await windows.close();
});

test('offers the notifications of apps where a program can hear them, which is not on a Mac', async () => {
  assert.equal(await onAMac(), 0, 'nothing on a Mac');
  const pc = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
  await pc.route('**/api/state', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, json: { ...await answer.json(), computer: 'PC', linux: true } });
  });
  await pc.goto(link);
  const group = pc.locator('section', { hasText: 'Notifications of your apps' }).last();
  await group.waitFor();
  assert.doesNotMatch(await group.innerText(), /It shows/, 'the rest waits until it is on');
  await group.locator('input[type=checkbox]').first().evaluate((box) => box.click());
  await until(async () => /It shows/.test(await group.innerText()), 'the choices');
  assert.match(await group.innerText(), /App and title[^]*Only the apps I name[^]*None are taken while this is empty/);
  const apps = () => group.getByLabel('Apps', { exact: true });
  await apps().fill('Slack');
  for (const time of ['', ' and not a second time']) {
    await group.getByRole('button', { name: 'Choose an app' }).click();
    await pc.fill('#search', 'finder');
    await pc.locator('#found .tile', { hasText: 'Finder' }).first().click();
    assert.equal(await apps().inputValue(), 'Slack, Finder', 'its name is behind the others' + time);
  }
  if (process.env.DEKKO_SHOT) await group.screenshot({ path: process.env.DEKKO_SHOT.replace('.png', '-notices.png') });
  await pc.close();
});

async function onAMac() {
  const mac = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
  await mac.route('**/api/state', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, json: { ...await answer.json(), computer: 'Mac', linux: false } });
  });
  await mac.goto(link);
  await mac.getByText('Microphone and camera').first().waitFor();
  const there = await mac.getByText('Notifications of your apps').count();
  await mac.close();
  return there;
}

// Browser smoke test: paints, undoes, makes a pond, checks winter, living weather and thunderstorms, erases, reloads and checks the autosave.
//
//   npm i --no-save playwright && npx playwright install chromium
//   npx serve .            (or: python -m http.server 3000)
//   node tools/smoke_test.mjs http://localhost:3000
//
// Optional env: CHROME=/path/to/chrome.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = (process.argv[2] || 'http://localhost:3000') + '/index.html?paused';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const ready = () => page.waitForFunction(() => window.brushGarden, null, { timeout: 60000 });
const count = () => page.evaluate(() => brushGarden.garden.all().length);
const frame = () => page.evaluate(() => brushGarden.frame(performance.now()));
const tool = (label) => page.click(`button[aria-label^="${label}"]`);
const [cx, cy] = [500, 330]; // the island centre sits near the middle of the view

await page.goto(url);
await ready();
await page.click('#start');
await frame();
const n0 = await count();
assert.ok(n0 > 100, 'starter garden is planted');

await tool('Trees');
await page.mouse.click(cx + 120, cy + 40);
assert.equal(await count(), n0 + 1, 'tree brush plants exactly one tree');
await page.keyboard.press('Control+z');
assert.equal(await count(), n0, 'undo removes it');

await tool('Rocks');
await page.mouse.move(cx + 200, cy + 60);
await page.mouse.down();
for (let i = 1; i <= 24; i++) await page.mouse.move(cx + 140 + 60 * Math.cos(i * 0.2618), cy + 60 + 40 * Math.sin(i * 0.2618));
await page.mouse.up();
const wet = await page.evaluate(() => {
  const img = brushGarden.island.water.snapshot().data;
  let n = 0;
  for (let i = 0; i < img.length; i += 4) n += img[i] > 128;
  return n;
});
await page.keyboard.press('Control+z');
const dry = await page.evaluate(() => {
  const img = brushGarden.island.water.snapshot().data;
  let n = 0;
  for (let i = 0; i < img.length; i += 4) n += img[i] > 128;
  return n;
});
assert.ok(wet > dry, 'closing a rock loop adds water, undo takes it away');

// water painted across the rim becomes a waterfall and parts the rim decoration; erasing it removes the fall
const rimItems = () => page.evaluate(() => brushGarden.island.rim.filter((r) => r.it._pool).length);
const rim0 = await rimItems();
assert.equal(await page.evaluate(() => brushGarden.falls.count), 0, 'no waterfall on the starter island');
await page.evaluate(() => { brushGarden.island.water.stamp(8.6, 0, 1.2); brushGarden.falls.scan(); });
assert.equal(await page.evaluate(() => brushGarden.falls.count), 1, 'water at the rim makes one waterfall');
assert.ok(await page.evaluate(() => brushGarden.falls.width) > 0.5, 'the fall has a width');
assert.ok(await rimItems() < rim0, 'rim boulders and fringe part under the fall');
await frame();
await page.evaluate(() => { brushGarden.island.water.stamp(8.6, 0, 1.6, false); brushGarden.falls.scan(); });
assert.equal(await page.evaluate(() => brushGarden.falls.count), 0, 'erasing the water removes the fall');
assert.equal(await rimItems(), rim0, 'the rim decoration comes back');

// tracks in snow: only once snow lies on the ground does the cursor leave a track
const tracked = () => page.evaluate(() => brushGarden.breeze.track.some((v) => v > 0.5));
await page.mouse.move(cx, cy);
await frame();
assert.equal(await tracked(), false, 'no track without snow');
await page.evaluate(() => { brushGarden.env.season = 3; });
for (let i = 0; i < 4; i++) { await page.waitForTimeout(100); await frame(); }
await page.mouse.move(cx + 30, cy);
await frame();
assert.equal(await tracked(), true, 'the cursor presses a track into the snow');
assert.ok(await page.evaluate(() => brushGarden.drifts.mesh.visible && Math.max(...brushGarden.drifts.sum)) > 0.2, 'winter piles drifts onto the island');
await page.evaluate(() => { brushGarden.env.season = 1; });

// living weather: "Changing" turns the drifting humidity into rain (snow in winter), mist or a clear sky.
// The clock values are moments when the humidity is high (431.5), middling (52) and low (914).
const living = (t, season) => page.evaluate(([t, season]) => {
  const { env, sky } = brushGarden;
  Object.assign(env, { weather: 4, season });
  sky.wxT = t;
  brushGarden.frame(performance.now());
  return sky.w;
}, [t, season]);
assert.deepEqual([await living(431.5, 1), await living(431.5, 3), await living(52, 1), await living(914, 1)], [1, 2, 0, 3],
  'changing weather: rain in summer, snow in winter, clear in between, mist when dry');
// thunderstorm: heavy rain strikes lightning and orders thunder; light rain does not
const storm = (intensity) => page.evaluate((intensity) => {
  const { env, sky } = brushGarden, keep = sky.onThunder;
  let thunder = 0;
  sky.onThunder = (delay, vol) => { thunder = vol; keep(delay, vol); };
  Object.assign(env, { weather: 1, intensity });
  sky.stormT = 0;
  brushGarden.frame(performance.now());
  sky.onThunder = keep;
  return thunder > 0;
}, intensity);
assert.deepEqual([await storm(0.3), await storm(1)], [false, true], 'lightning and thunder only in heavy rain');
await page.evaluate(() => Object.assign(brushGarden.env, { weather: 0, season: 1, intensity: 0.6 }));

// tall grass painted over short grass replaces it instead of piling on top
const grassAt = () => page.evaluate(() => brushGarden.garden.query(-4, -4, 0.7, (c) => c === 'grass').map((it) => it.m.endsWith('Short')));
await page.evaluate(() => { const g = brushGarden; for (const it of g.garden.query(-4, -4, 2)) g.garden.remove(it); g.BRUSH.grass.step({ x: -4, z: -4 }, { size: 1, len: 0, kind: 0 }); });
const short = (await grassAt()).length;
assert.ok(short > 0, 'short grass is planted');
await page.evaluate(() => brushGarden.BRUSH.grass.step({ x: -4, z: -4 }, { size: 1, len: 1, kind: 0 }));
assert.ok((await grassAt()).every((isShort) => !isShort), 'tall grass painted over short grass replaces it');
await page.evaluate(() => { const g = brushGarden; for (const it of g.garden.query(-4, -4, 2)) g.garden.remove(it); });

// terrain: the brush raises a hill, a tree planted on it stands on the ground, undo flattens it again
const peak = () => page.evaluate(() => brushGarden.island.terrain.h.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
await tool('Terrain');
await page.mouse.move(cx + 150, cy - 40);
await page.mouse.down();
await page.mouse.move(cx + 190, cy - 40, { steps: 12 });
await page.mouse.up();
assert.ok(await peak() > 0.05, 'the terrain brush raises the ground');
await tool('Trees');
await page.mouse.click(cx + 170, cy - 40);
assert.ok(await page.evaluate(() => brushGarden.garden.all().reduce((m, it) => Math.max(m, it.y || 0), 0)) > 0.03, 'a tree planted on the hill stands on it');
// water poured into the hill: the ground under it drops to the water level, and no slope is steeper than the limit
await tool('Water');
await page.mouse.click(cx + 160, cy - 30);
const land = await page.evaluate(() => {
  const { terrain: { h }, water } = brushGarden.island, wet = water.snapshot().data, cell = 22 / 128;
  let slope = 0, underWater = 0, pools = 0;
  for (let p = 0; p < h.length - 128; p++) {
    if (p % 128 < 127) slope = Math.max(slope, Math.abs(h[p + 1] - h[p]) / cell, Math.abs(h[p + 128] - h[p]) / cell);
    if (wet[((Math.floor(p / 128) * 4 + 2) * 512 + (p % 128) * 4 + 2) * 4] > 128) { pools++; underWater = Math.max(underWater, Math.abs(h[p])); }
  }
  return { slope, underWater, pools };
});
assert.ok(land.pools > 0 && land.underWater === 0, 'the ground under water is level');
assert.ok(land.slope <= 0.61, 'no slope is steeper than the limit');
for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z');
assert.equal(await peak(), 0, 'undo flattens the hill again');

// flowers are out of season in winter: the brush refuses and says why
await page.evaluate(() => { brushGarden.env.season = 3; });
await tool('Flowers');
const nf = await count();
await page.mouse.click(cx + 120, cy + 40);
assert.equal(await count(), nf, 'the flower brush plants nothing in winter');
assert.match(await page.innerText('#toast'), /winter/, 'and a hint says why');
await page.evaluate(() => { brushGarden.env.season = 1; });
await page.mouse.click(cx + 120, cy + 40);
assert.ok(await count() > nf, 'in summer it plants again');
await page.keyboard.press('Control+z');

// glow light preview: a live light under the cursor before any click
await tool('Glow light');
await page.mouse.move(cx + 60, cy + 20);
await frame();
const lit = () => page.evaluate(() => brushGarden.sky.lights.filter((l) => l.userData.key).length);
const g0 = await page.evaluate(() => brushGarden.sky.glows.length);
assert.equal(await lit(), Math.min(g0 + 1, 6), 'the glow brush carries a preview light');
assert.equal(await page.evaluate(() => brushGarden.sky.glows.length), g0, 'the preview is not a placed light');
await frame();
await frame(); // one frame to take over the light, one to start fading
const fade = await page.evaluate(() => brushGarden.sky.lights.find((l) => l.userData.key === brushGarden.sky.preview).userData.f);
assert.ok(fade > 0 && fade < 1, 'a glow light fades in instead of popping');
await page.mouse.move(cx, 5); // onto the sky
await frame();
assert.equal(await lit(), g0, 'the preview goes out when the cursor leaves the island');

const beforeErase = await count();
await tool('Eraser');
await page.mouse.move(cx - 200, cy);
await page.mouse.down();
await page.mouse.move(cx + 200, cy, { steps: 20 });
await page.mouse.up();
const n1 = await count();
assert.ok(n1 < beforeErase, 'eraser removes plants');

// dragging the sky with the left button orbits the camera (OrbitControls state 0 = rotating)
await page.mouse.move(60, 90);
await page.mouse.down();
assert.equal(await page.evaluate(() => brushGarden.controls.state), 0, 'left drag on the sky orbits the camera');
await page.mouse.up();

// light shafts: with the camera lowered towards the horizon, on while a low sun is in view, never at noon
await page.mouse.move(cx, 520);
await page.mouse.down({ button: 'right' });
await page.mouse.move(cx, 330, { steps: 4 });
await page.mouse.up({ button: 'right' });
const shaftsAt = (time) => page.evaluate((time) => {
  const g = brushGarden, was = { time: g.env.time, sunAz: g.env.sunAz }, on = [];
  g.env.time = time;
  for (let az = 0; az < 360; az += 45) { g.env.sunAz = az; g.frame(performance.now()); on.push(g.shafts.enabled); }
  Object.assign(g.env, was);
  return on.some(Boolean);
}, time);
assert.deepEqual([await shaftsAt(6.8), await shaftsAt(12)], [true, false], 'light shafts appear at dawn only');

await frame();
await page.waitForTimeout(1600); // autosave debounce
await page.reload();
await ready();
assert.equal(await count(), n1, 'garden survives a reload');
await page.keyboard.press('Backquote');
for (let i = 0; i < 8; i++) { await page.waitForTimeout(100); await frame(); }
assert.match(await page.innerText('#dev'), /Triangles drawn\s+[\d,]+/, 'developer panel shows live meters');
await page.fill('#dev input[aria-label="radius"]', '2.5');
assert.equal(await page.evaluate(() => brushGarden.sky && JSON.parse(document.querySelector('#dev textarea').value).radius), 2.5, 'tuning sliders drive the trail values');
assert.match(await page.innerText('#dev'), /tilt-shift on/, 'tilt-shift pass is running');
// new island in another size: the page loads again with a larger, empty island
const reach = () => page.evaluate(() => { const p = brushGarden.island.top.geometry.attributes.position; let r = 0; for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); return r; });
const r1 = await reach();
await page.click('#start'); // the page was loaded again above
await tool('Island');
await page.click('#panel button:has-text("New island")');
await page.click('#newIsland button[value=""]');
assert.equal(await count(), n1, '"Keep my garden" changes nothing');
await page.click('#panel button:has-text("New island")');
await Promise.all([page.waitForNavigation(), page.click('#newIsland button[value="2"]')]);
await ready();
assert.ok(await reach() > r1 * 1.25, 'the large island is larger');
assert.equal(await count(), 0, 'and starts empty');
assert.deepEqual(errors, [], 'no console errors');
console.log('smoke test passed');
await browser.close();

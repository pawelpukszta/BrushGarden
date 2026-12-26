// Browser smoke test: paints, undoes, makes a pond, checks winter, living weather and thunderstorms, erases, reloads and checks the autosave, switches languages.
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
// a first visit: the starter garden is only a picture behind the start screen, and the way in is a new island
const startScreen = () => page.evaluate(() => { const dialog = /** @type {HTMLDialogElement} */ (document.getElementById('startScreen')); return [dialog.open, dialog.dataset.background, !!document.querySelector('#startScreen form')?.hidden, brushGarden.garden.all().length > 100]; });
assert.deepEqual(await startScreen(), [true, 'reference', true, true], 'a first visit shows the starter garden blurred and offers only a new island');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
assert.equal((await startScreen())[0], true, 'Escape on a first visit has nothing to continue to');
await page.click('#newIslandButton');
await page.click('#newIsland button[value="1"]'); // medium: the size already built, so the island is cleared in place
await page.waitForFunction(() => !(/** @type {HTMLDialogElement} */ (document.getElementById('startScreen'))).open, null, { timeout: 5000 });
await frame();
const n0 = await count();
assert.equal(n0, 0, 'the first island starts empty');
assert.deepEqual(await page.evaluate(() => Object.values(brushGarden.garden.pools).flatMap((pool) => pool.meshes)
  .filter((mesh) => mesh.material.map && !mesh.material.map.image).map((mesh) => mesh.material.map.name)), [], 'every model texture has its image (three r185 lost shared ones at random)');

// fireflies are not painted: the island grows them among trees that stand close together and over water
const fireflies = () => page.evaluate(() => { brushGarden.lights.settleFireflies(); return brushGarden.lights.fireflies.length; });
const plantPines = (spots) => page.evaluate((spots) => { for (const [x, z] of spots) brushGarden.garden.add({ model: 'Pine_1', x, z, y: 0, rotation: 0, scale: 1, scaleY: 1 }, false); }, spots);
assert.equal(await fireflies(), 0, 'an empty island has no fireflies');
await plantPines([[0, 0]]);
assert.equal(await fireflies(), 0, 'a lone tree draws none');
await plantPines([[1, 0], [0, 1], [1, 1]]);
assert.equal(await fireflies(), 12, 'four trees close together make a grove: three fireflies around each');
assert.deepEqual(await page.evaluate(() => brushGarden.lights.fireflies[0]), await page.evaluate(() => { brushGarden.lights.settleFireflies(); return brushGarden.lights.fireflies[0]; }), 'and they stay where they are from one look to the next');
await page.evaluate(() => brushGarden.garden.clear());
assert.equal(await fireflies(), 0, 'they leave with the trees');
assert.ok(await page.evaluate(() => {
  const { island, lights } = brushGarden, dry = island.water.snapshot();
  island.water.stamp(2, 2, 1.5);
  lights.settleFireflies();
  const overWater = lights.fireflies.length;
  island.water.restore(dry);
  lights.settleFireflies();
  return overWater > 0 && lights.fireflies.length === 0;
}), 'water draws fireflies too, and they leave with it');
assert.deepEqual(await page.evaluate(() => {
  const { sky, environment } = brushGarden, before = { ...environment };
  Object.assign(environment, { season: 1, weather: 0, wind: 0, dayCycle: false });
  const out = [12, 17.5, 18.5, 23, 3, 5, 6].map((hour) => { environment.time = hour; sky.update(0, true); return sky.season.fireflies; });
  Object.assign(environment, before);
  sky.update(0, true);
  return out;
}), [0, 0, 1, 1, 1, 1, 0], 'fireflies are out from 18:00 to 5:20 only');
// the scattering sky shows by day under a clear sky, and the palette alone at night
assert.deepEqual(await page.evaluate(() => {
  const { sky, environment } = brushGarden, before = { ...environment };
  const shareAt = (changes) => { Object.assign(environment, { weather: 0, time: 12, dayCycle: false }, changes); sky.update(0, true); return +sky.dome.material.uniforms.uScatter.value.w.toFixed(2); };
  const out = [shareAt({}), shareAt({ time: 0 }), shareAt({ time: 19 }), shareAt({ weather: 1, intensity: 1 })];
  Object.assign(environment, before);
  sky.update(0, true);
  return out;
}), [1, 0, 0, 0.15], 'scattering sky: full at noon, none at night, little in heavy rain');
// the rock under the island is darker when the sun is low or down, and the placed lights do not reach it
assert.deepEqual(await page.evaluate(() => {
  const { sky, island, environment } = brushGarden, before = { ...environment };
  const shadeAt = (hour) => { Object.assign(environment, { time: hour, dayCycle: false }); sky.update(0, true); return +island.cliffShade.value.toFixed(2); };
  const out = [shadeAt(12), shadeAt(17.4), shadeAt(0)];
  Object.assign(environment, before);
  sky.update(0, true);
  const compiled = { fragmentShader: '#include <lights_fragment_begin>\nvoid main() {\n#include <opaque_fragment>', vertexShader: 'void main() {', uniforms: {} };
  island.cliff.material.onBeforeCompile(compiled);
  const boulders = island.rim.filter((entry) => entry.item.under), pool = boulders[0].pool;
  return [...out, /NUM_POINT_LIGHTS/.test(compiled.fragmentShader), compiled.fragmentShader.includes('uCliffShade'), boulders.length > 20, pool.instanceData.array[pool.items.indexOf(boulders[0].item) * 4 + 3]];
}), [1, 0.4, 0.4, false, true, true, 1], 'cliff: bright at noon, shaded at 17:24 and at night, no placed lights in its shader; the rim boulders are marked as under the island');
// mist hangs over water on calm spring and autumn mornings, and only where there is water
assert.deepEqual(await page.evaluate(() => {
  const { island, sky, pondMist, environment } = brushGarden, before = { ...environment }, dry = island.water.snapshot();
  const mistAt = (changes) => { Object.assign(environment, { season: 0, weather: 0, wind: 0, time: 6, dayCycle: false }, changes); sky.update(0, true); pondMist.settle(); pondMist.update(100, sky); return [Math.round(pondMist.amount), pondMist.points.geometry.drawRange.count > 0, island.waterMaterial.uniforms.uMist.value.x > 0]; };
  const out = [mistAt({})];
  island.water.stamp(2, 2, 1.5);
  out.push(mistAt({}), mistAt({ time: 13 }), mistAt({ season: 1 }), mistAt({ wind: 1.5 }), mistAt({ weather: 1, intensity: 1 }), mistAt({ season: 2 }));
  island.water.restore(dry);
  Object.assign(environment, before);
  sky.update(0, true);
  pondMist.settle();
  pondMist.update(100, sky);
  return out;
}), [[1, false, true], [1, true, true], [0, true, false], [0, true, false], [0, true, false], [0, true, false], [1, true, true]], 'mist: a cool, calm, dry morning over water; the veil in the shaders follows');

// a rainbow stands in the spray of a waterfall in sun after rain, and at no other time
assert.deepEqual(await page.evaluate(() => {
  const { island, sky, waterfalls, rainbow, environment } = brushGarden, before = { ...environment }, dry = island.water.snapshot();
  const rainbowAt = (changes, seconds = 0) => { Object.assign(environment, { season: 1, weather: 0, time: 12, dayCycle: false }, changes); sky.update(0, true); rainbow.update(seconds, sky); return [Math.round(rainbow.wanted(sky)), rainbow.mesh.visible]; };
  const out = [rainbowAt({ weather: 1, intensity: 1 }, 30), rainbowAt({}, 5)]; // rain, then sun, but no fall
  island.water.stamp(8.6, 0, 1.2);
  waterfalls.scan();
  out.push(rainbowAt({}, 5), rainbowAt({ time: 0 }), rainbowAt({ weather: 1, intensity: 1 }), rainbowAt({}, 100)); // the last one: the rain is forgotten and the bow has faded
  island.water.restore(dry);
  waterfalls.scan();
  Object.assign(environment, before);
  sky.update(0, true);
  return out;
}), [[0, false], [0, false], [1, true], [0, true], [0, true], [0, false]], 'rainbow: after rain, in daylight, dry, with a waterfall that flows');

await tool('Trees');
// a panel that holds more than fits scrolls its controls; the picture and the close button stay outside the scroller
assert.deepEqual(await page.evaluate(() => {
  const panel = /** @type {HTMLElement} */ (document.getElementById('panel')), rows = /** @type {HTMLElement} */ (panel.querySelector('.rows'));
  panel.style.maxHeight = '260px';
  const out = [rows.scrollHeight > rows.clientHeight, getComputedStyle(rows).overflowY, panel.offsetHeight <= 260, !!panel.querySelector(':scope > .close'), !!panel.querySelector(':scope > .icon')];
  panel.style.maxHeight = '';
  return out;
}), [true, 'auto', true, true, true], 'a panel too tall for the screen scrolls inside');
assert.deepEqual(await page.evaluate(() => [+document.querySelector('#panel input').value, document.querySelectorAll('#panel .tiles [aria-pressed=true]').length]), [0.9, 2],
  'the tool panel shows the settings of the brush: its size, and one chosen dot each for kind and leaves');
// a pine does not blossom: with the pine chosen the pink leaf swatch is not offered, and a brush that held it falls back to a green
const leafTiles = () => page.evaluate(() => [document.querySelectorAll('#panel .tiles')[1].querySelectorAll('[data-part]').length, brushGarden.brushSettings.tree.leafColour]);
// rows and tiles that leave the panel stay for the length of their animation, without `data-part`: count only what is offered
const pressed = (/** @type {number} */ row, /** @type {number} */ tile) => page.waitForFunction(([row, tile]) => document.querySelectorAll('#panel .tiles')[row]?.children[tile]?.getAttribute('aria-pressed') === 'true', [row, tile], { timeout: 5000 });
await page.evaluate(() => document.querySelectorAll('#panel .tiles')[1].children[7].click());
await pressed(1, 7);
assert.deepEqual(await leafTiles(), [8, 7], 'a leafy tree can have the eighth, pink swatch');
await page.evaluate(() => document.querySelectorAll('#panel .tiles')[0].children[1].click());
await pressed(0, 1);
assert.deepEqual(await leafTiles(), [7, 0], 'a pine is offered the seven greens and falls back to the first');
await page.evaluate(() => document.querySelectorAll('#panel .tiles')[0].children[3].click());
assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('#panel .row[data-part] .tiles').length, document.querySelectorAll('#panel .row[data-part] input[type=range]').length, document.querySelectorAll('#panel .row:not([data-part])').length]), [1, 1, 2],
  'a bare tree is offered no leaf colours and no Fullness slider; the two rows are folding away');
await page.waitForFunction(() => document.querySelectorAll('#panel .row').length === 2, null, { timeout: 5000 }); // and then they are gone
await page.evaluate(() => document.querySelectorAll('#panel .tiles')[0].children[0].click());
await pressed(0, 0);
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
const rimItems = () => page.evaluate(() => brushGarden.island.rim.filter((decoration) => decoration.item.pool).length);
const rim0 = await rimItems();
assert.equal(await page.evaluate(() => brushGarden.waterfalls.count), 0, 'no waterfall on the new island');
await page.evaluate(() => { brushGarden.island.water.stamp(8.6, 0, 1.2); brushGarden.waterfalls.scan(); });
assert.equal(await page.evaluate(() => brushGarden.waterfalls.count), 1, 'water at the rim makes one waterfall');
assert.ok(await page.evaluate(() => brushGarden.waterfalls.width) > 0.5, 'the fall has a width');
assert.ok(await rimItems() < rim0, 'rim boulders and fringe part under the fall');
await frame();
await page.evaluate(() => { brushGarden.island.water.stamp(8.6, 0, 1.6, false); brushGarden.waterfalls.scan(); });
assert.equal(await page.evaluate(() => brushGarden.waterfalls.count), 0, 'erasing the water removes the fall');
assert.equal(await rimItems(), rim0, 'the rim decoration comes back');

// tracks in snow: only once snow lies on the ground does the cursor leave a track
const tracked = () => page.evaluate(() => brushGarden.pointerTrail.track.some((v) => v > 0.5));
await page.mouse.move(cx, cy);
await frame();
assert.equal(await tracked(), false, 'no track without snow');
await page.evaluate(() => { brushGarden.environment.season = 3; });
for (let i = 0; i < 4; i++) { await page.waitForTimeout(100); await frame(); }
await page.mouse.move(cx + 30, cy);
await frame();
assert.equal(await tracked(), true, 'the cursor presses a track into the snow');
assert.ok(await page.evaluate(() => brushGarden.snowdrifts.mesh.visible && Math.max(...brushGarden.snowdrifts.heightSum)) > 0.2, 'winter piles drifts onto the island');
await page.evaluate(() => { brushGarden.environment.season = 1; });

// living weather: "Changing" turns the drifting humidity into rain (snow in winter), mist or a clear sky.
// The clock values are moments when the humidity is high (431.5), middling (52) and low (914).
const living = (clock, season) => page.evaluate(([clock, season]) => {
  const { environment, sky } = brushGarden;
  Object.assign(environment, { weather: 4, season });
  sky.weatherClock = clock;
  sky.update(0, true); // at once: a frame would only start the change
  return sky.weather;
}, [clock, season]);
assert.deepEqual([await living(431.5, 1), await living(431.5, 3), await living(52, 1), await living(914, 1)], [1, 2, 0, 3],
  'changing weather: rain in summer, snow in winter, clear in between, mist when dry');
// the weather never jumps: what falls dies down first, then the next kind builds up (5 seconds from nothing to full)
assert.deepEqual(await page.evaluate(() => {
  const { environment, sky } = brushGarden, now = () => [sky.weather, Math.round(sky.weatherStrength * 10) / 10];
  Object.assign(environment, { weather: 0, season: 1, intensity: 1 });
  sky.update(0, true);
  const out = [now()];
  environment.weather = 1;
  for (const seconds of [1.5, 10]) { sky.update(seconds); out.push(now()); }
  environment.weather = 2;
  for (const seconds of [2, 3, 2.5]) { sky.update(seconds); out.push(now()); }
  environment.weather = 0;
  sky.update(0, true);
  return out;
}), [[0, 0], [1, 0.3], [1, 1], [1, 0.6], [1, 0], [2, 0.5]], 'weather builds up and dies down; rain is gone before snow begins');
// thunderstorm: heavy rain strikes lightning and orders thunder; light rain does not
const storm = (intensity) => page.evaluate((intensity) => {
  const { environment, sky } = brushGarden, keep = sky.onThunder;
  let thunder = 0;
  sky.onThunder = (delay, volume) => { thunder = volume; keep(delay, volume); };
  Object.assign(environment, { weather: 1, intensity });
  sky.secondsToLightning = 0;
  sky.update(0, true);
  sky.onThunder = keep;
  return thunder > 0;
}, intensity);
assert.deepEqual([await storm(0.3), await storm(1)], [false, true], 'lightning and thunder only in heavy rain');
await page.evaluate(() => Object.assign(brushGarden.environment, { weather: 0, season: 1, intensity: 0.6 }));

// every kind of grass plants its own model
assert.deepEqual(await page.evaluate(() => {
  const { garden, brushes } = brushGarden;
  const planted = [0, 1, 2, 3, 4].map((kind) => {
    const before = new Set(garden.all());
    brushes.grass.step({ x: -4, y: 0, z: 2 }, { size: 1, length: 0.4, density: 1, kind });
    const added = garden.all().filter((item) => !before.has(item));
    for (const item of added) garden.remove(item);
    return added.length > 0 && added[0].model;
  });
  return planted;
}), ['Grass_Common_Short', 'Grass_Wispy_Short', 'Grass_Common_Short', 'Grass_Ears', 'Grass_Reed'], 'five kinds of grass');
// mushrooms are not painted: in autumn they come up around tree trunks, and they go with the season or the tree
assert.deepEqual(await page.evaluate(() => {
  const { garden, brushes, environment, sky, wildMushrooms } = brushGarden, season = environment.season, out = [];
  const mushroomsIn = (/** @type {number} */ now) => { environment.season = now; sky.update(0, true); sky.update(0, true); wildMushrooms.settle(); return wildMushrooms.grown.size; };
  const before = new Set(garden.all());
  for (let i = 0; i < 6; i++) brushes.tree.step({ x: -3 + i, y: 0, z: 3 }, { size: 0.9, kind: 0, leafColour: 0, fullness: 1 });
  out.push(mushroomsIn(1) === 0, mushroomsIn(2) > 0);
  for (const item of garden.all()) if (!before.has(item)) garden.remove(item);
  out.push(mushroomsIn(2) === 0);
  mushroomsIn(season);
  return out;
}), [true, true, true], 'wild mushrooms: none in summer, some under trees in autumn, gone with the trees');
// tall grass painted over short grass replaces it instead of piling on top
const grassAt = () => page.evaluate(() => brushGarden.garden.query(-4, -4, 0.7, (category) => category === 'grass').map((item) => item.model.endsWith('Short')));
await page.evaluate(() => { const g = brushGarden; for (const it of g.garden.query(-4, -4, 2)) g.garden.remove(it); g.brushes.grass.step({ x: -4, z: -4 }, { size: 1, length: 0, density: 1, kind: 0 }); });
const short = (await grassAt()).length;
assert.ok(short > 0, 'short grass is planted');
await page.evaluate(() => brushGarden.brushes.grass.step({ x: -4, z: -4 }, { size: 1, length: 1, density: 1, kind: 0 }));
assert.ok((await grassAt()).every((isShort) => !isShort), 'tall grass painted over short grass replaces it');
// grass keeps a least distance between clumps, so painting the same spot again adds almost nothing
const paintTall = (times) => page.evaluate((times) => { for (let i = 0; i < times; i++) brushGarden.brushes.grass.step({ x: -4, z: -4 }, { size: 1, length: 1, density: 1, kind: 0 }); }, times);
await paintTall(60); // until the spot is about full
const full = (await grassAt()).length;
await paintTall(60);
assert.ok((await grassAt()).length < full * 1.2, 'painting over grass does not pile up clumps (without the least distance it would double)');
await page.evaluate(() => { const g = brushGarden; for (const it of g.garden.query(-4, -4, 2)) g.garden.remove(it); });

// terrain: the brush raises a hill, a tree planted on it stands on the ground, undo flattens it again
const peak = () => page.evaluate(() => brushGarden.island.terrain.heights.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
await tool('Terrain');
await page.mouse.move(cx + 150, cy - 40);
await page.mouse.down();
await page.mouse.move(cx + 190, cy - 40, { steps: 12 });
await page.mouse.up();
assert.ok(await peak() > 0.05, 'the terrain brush raises the ground');
await tool('Trees');
await page.mouse.click(cx + 170, cy - 40);
assert.ok(await page.evaluate(() => brushGarden.garden.all().reduce((m, it) => Math.max(m, it.y || 0), 0)) > 0.03, 'a tree planted on the hill stands on it');
// water poured into the hill: the ground under it drops to a shallow bed below the water level, no slope is steeper than
// the limit, and holding the brush still digs the bed deeper, never past the deepest hollow
await tool('Water');
await page.mouse.click(cx + 160, cy - 30);
const land = () => page.evaluate(() => {
  const { terrain: { heights: h }, water } = brushGarden.island, wet = water.snapshot().data, cell = 22 / 128;
  let slope = 0, above = 0, deepest = 0, pools = 0;
  for (let p = 0; p < h.length - 128; p++) {
    if (p % 128 < 127) slope = Math.max(slope, Math.abs(h[p + 1] - h[p]) / cell, Math.abs(h[p + 128] - h[p]) / cell);
    if (wet[((Math.floor(p / 128) * 4 + 2) * 512 + (p % 128) * 4 + 2) * 4] > 128) { pools++; above = Math.max(above, h[p]); deepest = Math.max(deepest, -h[p]); }
  }
  return { slope, above, deepest, pools };
});
const pond = await land();
assert.ok(pond.pools > 0 && pond.above === 0 && pond.deepest > 0.15, 'the ground under water is a bed below the water level');
assert.ok(pond.slope <= 0.61, 'no slope is steeper than the limit');
await page.mouse.move(cx + 160, cy - 30);
await page.mouse.down();
await page.waitForTimeout(700);
await page.mouse.up();
const dug = await land();
assert.ok(dug.deepest > pond.deepest + 0.05 && dug.deepest <= 1 && dug.slope <= 0.61 && dug.above === 0, 'holding the water brush still digs the bed deeper, within the limits');
// the Water brush's reeds can be painted in the shallows and stand on the bed; meadow grass stays on land;
// water lilies and duckweed lie on the water, and nowhere else
const inWater = (brush, kind) => page.evaluate(([brush, kind]) => {
  const g = brushGarden, before = new Set(g.garden.all());
  const spot = g.island.water.paintedSquares(0.2).find((square) => { const depth = -g.island.terrain.height(square.x, square.z); return depth > 0.1 && depth < 0.3; });
  for (let i = 0; i < 40; i++) g.brushes[brush].step({ x: spot.x, y: 0, z: spot.z }, { size: 0.4, length: 0.8, density: 1, kind }); // a small dab is one or two tries at random spots: enough of them that one lands well
  g.brushes[brush].step({ x: -4, y: 0, z: -4 }, { size: 0.5, length: 0.8, density: 1, kind });
  const planted = g.garden.all().filter((item) => !before.has(item) && g.island.water.sample(item.x, item.z) > 0.5);
  const all = g.garden.all().filter((item) => !before.has(item)), onLand = all.some((item) => g.island.water.sample(item.x, item.z) < 0.4);
  all.forEach((item) => g.garden.remove(item));
  return [planted.length > 0, planted.every((item) => item.y < 0), onLand];
}, [brush, kind]);
assert.deepEqual([await inWater('grass', 0), await inWater('water', 1), await inWater('water', 2), await inWater('water', 3)],
  [[false, true, true], [true, true, true], [true, false, false], [true, false, false]], 'reeds wade and grow on land, meadow grass stays on land, lilies and duckweed float on water only');
// waves: the water shader compiled with its wind and cursor parts and reads the wind's and the pointer trail's own values
const waves = await page.evaluate(() => {
  const g = brushGarden, uniforms = g.island.waterMaterial.uniforms, program = g.renderer.properties.get(g.island.waterMaterial).currentProgram;
  return { compiled: !!program && program.diagnostics === undefined, look: uniforms.uWave.value.x > 0, field: uniforms.uField.value === g.pointerTrail.leanTexture, gusts: uniforms.uGustMap.value !== null };
});
assert.deepEqual(waves, { compiled: true, look: true, field: true, gusts: true }, 'the water shader draws waves from the wind and the pointer trail');
// a rock standing in the water gets foam and rings: the contact map is bright at it; a rock on dry land leaves no mark;
// the Water brush's Density thins its plants
const contact = await page.evaluate(() => {
  const g = brushGarden, { water } = g.island, map = g.waterContact.map, spot = water.paintedSquares(0.2)[0];
  const at = (x, z) => map.context.getImageData(Math.round(map.toPixel(x)), Math.round(map.toPixel(z)), 1, 1).data[0];
  const before = new Set(g.garden.all());
  g.brushes.rock.step({ x: spot.x, y: 0, z: spot.z }, { size: 0.5 });
  g.brushes.rock.step({ x: -4, y: 0, z: -4 }, { size: 0.5 });
  g.waterContact.draw();
  const rocks = g.garden.all().filter((item) => !before.has(item)), marks = [at(spot.x + 0.1, spot.z), at(-4, -4)];
  const count = (density) => { const had = g.garden.all().length; for (let i = 0; i < 6; i++) g.brushes.water.step({ x: spot.x, y: 0, z: spot.z }, { size: 0.6, kind: 3, density, length: 0.7 }); const planted = g.garden.all().slice(had); planted.forEach((item) => g.garden.remove(item)); return planted.length; };
  const counts = [count(1.75), count(0.25)];
  rocks.forEach((item) => g.garden.remove(item));
  return { marks, counts, bound: g.island.waterMaterial.uniforms.uStand.value === map.texture };
});
assert.ok(contact.bound && contact.marks[0] > 150 && contact.marks[1] === 0, 'what stands in water is in the contact map, what stands on land is not');
assert.ok(contact.counts[0] > contact.counts[1] && contact.counts[1] > 0, 'the Density of the Water brush sets how close its plants lie');
// erasing water fills its bed again: no dry pit is left where the water was
await tool('Eraser');
await page.mouse.click(cx + 160, cy - 30);
const erased = await page.evaluate(() => { const { terrain, water } = brushGarden.island; let lowestDry = 0; terrain.forEachCell(0, 0, undefined, (cell, cellX, cellZ) => { if (water.sample(cellX, cellZ) < 0.02) lowestDry = Math.min(lowestDry, terrain.heights[cell]); }); return lowestDry; });
assert.ok(erased > -0.01, 'erasing water brings the ground back up');
for (let i = 0; i < 5; i++) await page.keyboard.press('Control+z');
assert.equal(await peak(), 0, 'undo flattens the hill again');

// flowers are out of season in winter: the brush refuses and says why
await page.evaluate(() => { brushGarden.environment.season = 3; });
await tool('Flowers');
const nf = await count();
await page.mouse.click(cx + 120, cy + 40);
assert.equal(await count(), nf, 'the flower brush plants nothing in winter');
assert.match(await page.innerText('#toast'), /winter/, 'and a hint says why');
await page.evaluate(() => { brushGarden.environment.season = 1; });
await page.mouse.click(cx + 120, cy + 40);
assert.ok(await count() > nf, 'in summer it plants again');
await page.keyboard.press('Control+z');

// glow light preview: a live light under the cursor before any click
await tool('Glow light');
await page.mouse.move(cx + 60, cy + 20);
await frame();
const lit = () => page.evaluate(() => brushGarden.lights.pointLights.filter((light) => light.userData.assigned).length);
const g0 = await page.evaluate(() => brushGarden.lights.glows.length);
assert.equal(await lit(), Math.min(g0 + 1, 6), 'the glow brush carries a preview light');
assert.equal(await page.evaluate(() => brushGarden.lights.glows.length), g0, 'the preview is not a placed light');
await frame();
await frame(); // one frame to take over the light, one to start fading
const fade = await page.evaluate(() => brushGarden.lights.pointLights.find((light) => light.userData.assigned === brushGarden.lights.preview).userData.fade);
assert.ok(fade > 0 && fade < 1, 'a glow light fades in instead of popping');
await page.mouse.move(cx, 5); // onto the sky
await frame();
assert.equal(await lit(), g0, 'the preview goes out when the cursor leaves the island');

await tool('Grass'); // the island started empty: something to erase
await page.mouse.move(cx - 160, cy); // right of the tool panel
await page.mouse.down();
await page.mouse.move(cx + 200, cy, { steps: 20 });
await page.mouse.up();
const beforeErase = await count();
await tool('Eraser');
await page.mouse.move(cx - 160, cy);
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
const shaftsAt = (height) => page.evaluate((height) => {
  const { environment, frame, lightShafts } = brushGarden, was = { lightHeight: environment.lightHeight, sunAzimuth: environment.sunAzimuth }, on = [];
  environment.lightHeight = height;
  for (let azimuth = 0; azimuth < 360; azimuth += 45) { environment.sunAzimuth = azimuth; frame(performance.now()); on.push(lightShafts.enabled); }
  Object.assign(environment, was);
  return on.some(Boolean);
}, height);
assert.deepEqual([await shaftsAt(8), await shaftsAt(70)], [true, false], 'light shafts appear while the light is low only');

await frame();
await page.waitForTimeout(1600); // autosave debounce
await page.reload();
await ready();
assert.equal(await count(), n1, 'garden survives a reload');
await page.click('#start'); // the start screen is modal: the developer panel behind it does not take clicks
await page.keyboard.press('Backquote');
for (let i = 0; i < 8; i++) { await page.waitForTimeout(100); await frame(); }
const devRow = (label) => page.locator('#dev .tp-lblv').filter({ has: page.locator('.tp-lblv_l', { hasText: new RegExp(`^${label}`) }) });
assert.match(await devRow('Triangles').locator('.tp-lblv_l').innerText(), /^Triangles\s+[\d,]+$/, 'developer panel shows live counters');
await page.click('#dev .tp-tbiv_b:has-text("Wind")');
await page.click('#dev .tp-fldv_b:has-text("Pointer trail")');
await devRow('radius').locator('input').fill('2.5');
await devRow('radius').locator('input').press('Enter');
assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('brush-garden-tuning-3')).radius), 2.5, 'tuning sliders drive the trail values');
assert.match(await devRow('Effects').locator('textarea').inputValue(), /tilt-shift on/, 'tilt-shift pass is running');
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
await page.click('#dev .tp-btnv_b:has-text("Copy measurements and settings")');
const report = await page.evaluate(() => navigator.clipboard.readText());
assert.match(report, /^Measured: [\d.]+ FPS, frame [\d.]+ ms .*GPU /m, 'the copied report holds the measurements');
assert.match(report, /^Garden: medium island .*painted triangles [\d,]+ \/ /m, 'the copied report holds the garden');
await page.evaluate(() => { document.getElementById('dev').hidden = true; }); // the developer panel covers the tool panel
// new island in another size: the page loads again with a larger, empty island
const reach = () => page.evaluate(() => { const p = brushGarden.island.ground.geometry.attributes.position; let r = 0; for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); return r; });
const r1 = await reach();
await page.click('#settingsButton');
await page.click('#panel button:has-text("New island")');
await page.click('#newIsland button[value=""]');
assert.equal(await count(), n1, '"Keep my garden" changes nothing');
await page.click('#panel button:has-text("New island")');
await Promise.all([page.waitForNavigation(), page.click('#newIsland button[value="2"]')]);
await ready();
assert.ok(await reach() > r1 * 1.25, 'the large island is larger');
assert.deepEqual(await startScreen(), [true, 'own', false, false], 'after a game the start screen shows the player\'s own island, even an empty one');
await page.click('#start');
assert.equal(await count(), 0, 'and it starts empty');
// a save written before the settings got their full names (save format 1) still loads, converted
await page.evaluate(() => localStorage.setItem('brush-garden-v1', JSON.stringify({
  v: 1, items: { Pine_1: [[1, 1, 0.5, 1.2, 1.3, -1, 0.8]], Pine_2: [[2, 1, 0, 1, 1, 0x27673e, 1]], CommonTree_1: [[-2, 1, 0, 1, 1, 0xd9a441, 1]],
    Flower_4_Single: [[0, 2, 0, 1, 1, 0xf0563c, 1]], Grass_Wispy_Short: [[0, -2, 0, 1, 1, 0x5fb878, 1]] },
  ff: [{ x: 0, y: 1, z: 0, s: 1.5, b: 0.7 }], glows: [{ x: 1, z: 1, s: 1.1, b: 0.9, c: 0xffb45e }],
  env: { sunAz: 123, auto: false, windDir: 77, season: 2 }, params: { tree: { tsize: 1.25, leaf: 2, full: 0.5 }, glow: { gsize: 1.7, bright: 0.4, col: 3 } },
})));
await page.reload();
await ready();
// formats 1 and 2 stored a colour per tree and flower, format 3 the index of its swatch (pines were stored darker than their swatch)
assert.deepEqual(await page.evaluate(() => Object.fromEntries(brushGarden.garden.all().map((item) => [item.model, item.tint ?? null]))),
  { Pine_1: null, Pine_2: 2, CommonTree_1: 3, Flower_4_Single: 4, Grass_Wispy_Short: null }, 'saved colours became swatch indices');
assert.deepEqual(await page.evaluate(() => {
  const { garden, lights, environment, brushSettings } = brushGarden, [tree] = garden.all();
  return { tree: [tree.model, tree.rotation, tree.scale, tree.scaleY, tree.fullness], glow: lights.glows[0],
    sky: [environment.sunAzimuth, environment.dayCycle, environment.windDirection, environment.season], treeBrush: brushSettings.tree, glowBrush: brushSettings.glow };
}), {
  tree: ['Pine_1', 0.5, 1.2, 1.3, 0.8], glow: { x: 1, z: 1, size: 1.1, brightness: 0.9, colour: 0xffb45e },
  sky: [123, false, 77, 2], treeBrush: { size: 1.25, kind: 0, leafColour: 2, fullness: 0.5 }, glowBrush: { size: 1.7, brightness: 0.4, colour: 3 },
}, 'a save in the old format is converted when it loads');
// petals come off the flowers when the wind picks up in spring, and at no other time
assert.deepEqual(await page.evaluate(() => {
  const { garden, sky, windPetals, environment } = brushGarden, before = { ...environment };
  const flowers = Array.from({ length: 200 }, (_, n) => ({ model: 'Flower_4_Single', x: -3 + (n % 20) * 0.1, z: -3 + Math.floor(n / 20) * 0.1, y: 0, rotation: 0, scale: 1, scaleY: 1, tint: 1 }));
  for (const flower of flowers) garden.add(flower, false);
  brushGarden.frame(performance.now()); // the gust settings reach the shaders in the frame loop
  const gustAt = windPetals.gustAt;
  windPetals.gustAt = () => 1; // one long gust over the whole island: the counts below depend on the rule only
  const petalsAt = (changes) => { Object.assign(environment, { season: 0, weather: 0, wind: 2, dayCycle: false }, changes); sky.update(0, true); const before = windPetals.emitted; windPetals.update(1, sky); return windPetals.emitted - before; };
  const out = [petalsAt({}), petalsAt({ wind: 1.7 }), petalsAt({ wind: 1.2 }), petalsAt({ season: 1 }), petalsAt({ weather: 1, intensity: 1 })];
  for (const flower of flowers) garden.remove(flower);
  out.push(petalsAt({}));
  Object.assign(environment, before);
  sky.update(0, true);
  // the cursor frees petals too, in any wind, but only over flowers in bloom
  const stirAt = (x, changes) => { Object.assign(environment, { season: 1, weather: 0, wind: 0 }, changes); sky.update(0, true); const before = windPetals.emitted; windPetals.stir(1, x, -2.5, 2, 0); return windPetals.emitted - before; };
  for (const flower of flowers) garden.add(flower, false);
  out.push(stirAt(-2.5, {}), stirAt(4, {}), stirAt(-2.5, { season: 3 }));
  for (const flower of flowers) garden.remove(flower);
  windPetals.gustAt = () => 0;
  garden.add(flowers[0], false);
  out.push(petalsAt({}));
  garden.remove(flowers[0]);
  windPetals.gustAt = gustAt;
  const gusts = Array.from({ length: 400 }, (_, n) => gustAt(n % 20 - 10, Math.floor(n / 20) - 10));
  out.push(windPetals.meshes.length, Math.min(...gusts) >= 0 && Math.max(...gusts) <= 1 && Math.max(...gusts) - Math.min(...gusts) > 0.5);
  return out;
}), [4, 1, 0, 0, 0, 0, 5, 0, 0, 0, 3, true], 'petals: spring, a strong wind and flowers together (200 flowers give 4 a second at full wind, fewer in less wind), none in a calm patch; the three petal models are loaded; gusts differ from place to place; the cursor frees 5 over summer flowers, none beside them or in winter');
// languages: the whole interface follows the choice at once, numbers too, and the choice survives a reload
await page.click('#start');
await page.click('#settingsButton');
await page.click('#panel button[lang="pl"]');
assert.deepEqual(await page.evaluate(() => [document.documentElement.lang, document.querySelector('#panel h2')?.textContent,
  document.querySelector('.tool')?.getAttribute('aria-label'), document.querySelector('#controls span')?.textContent, document.activeElement?.getAttribute('lang')]),
['pl', 'Ustawienia', 'Trawa', 'Maluj', 'pl'], 'Polish: page language, panel, toolbar and controls box change; focus stays on the chosen language');
await page.click('#panel button[lang="fr"]');
assert.match(await page.textContent('#panel output') ?? '', /^\d+\s%$/, 'French writes a no-break space before the percent sign');
await page.reload();
await ready();
assert.equal(await page.evaluate(() => document.documentElement.lang), 'fr', 'the choice of language is remembered');
await page.click('#start');
await page.click('#settingsButton');
await page.click('#panel button[lang="en"]');
assert.equal(await page.textContent('#panel h2'), 'Settings', 'and English comes back');
// start screen: the main menu button opens it over the live island; Escape continues like the Continue button
await page.click('#homeButton');
assert.deepEqual(await page.evaluate(() => [/** @type {HTMLDialogElement} */ (document.getElementById('startScreen')).open, brushGarden.controls.autoRotate, document.getElementById('start')?.textContent]),
  [true, true, 'Continue'], 'the main menu button opens the start screen and the camera circles the island');
const economyRatio = await page.evaluate(() => brushGarden.renderer.getPixelRatio());
await page.click('#startLanguages button[lang="de"]');
assert.equal(await page.textContent('#start'), 'Weiter', 'the language can be chosen on the start screen');
await page.click('#startLanguages button[lang="en"]');
await page.keyboard.press('Escape');
await page.waitForFunction(() => !brushGarden.controls.autoRotate, null, { timeout: 5000 }); // the close event comes as a separate task
assert.deepEqual(await page.evaluate(() => [/** @type {HTMLDialogElement} */ (document.getElementById('startScreen')).open, brushGarden.controls.autoRotate]),
  [false, false], 'Escape leaves the start screen for the garden and the camera stops');
assert.equal(await page.evaluate(() => brushGarden.renderer.getPixelRatio()), economyRatio, 'behind the start screen the game draws at its full resolution (half made the flowers flicker)');
// the light ball: the light stands under the pointer, stays on the edge when the pointer leaves the ball, and the hour is
// left alone; arrow up raises the light, arrow down takes it below the island; by night the readout names the moon
await page.evaluate(() => {
  Object.assign(brushGarden.environment, { time: 12, dayCycle: false, sunAzimuth: 40, lightHeight: 55 });
  /** @type {HTMLElement} */ (document.querySelector('.tool img[src*="sky"]')?.parentElement).click();
  brushGarden.frame(performance.now() + 2e6);
});
const ballBox = await page.locator('#panel .dial').boundingBox();
assert.ok(ballBox, 'the sky panel has a light ball');
const toTheRight = () => page.evaluate(() => {
  brushGarden.frame(performance.now() + 3e6 + Math.random());
  const m = brushGarden.controls.object.matrixWorld.elements, light = brushGarden.sky.lightDirection;
  return light.x * m[0] + light.y * m[1] + light.z * m[2];
});
const ballReach = (ballBox.width - 24) / 2; // how far the 24 px marker travels from the middle
await page.mouse.move(ballBox.x + ballBox.width / 2, ballBox.y + ballBox.height / 2);
await page.mouse.down();
await page.mouse.move(ballBox.x + ballBox.width / 2 + ballReach * 0.6, ballBox.y + ballBox.height / 2, { steps: 3 });
const before = await toTheRight();
await page.mouse.move(ballBox.x + ballBox.width / 2 + 400, ballBox.y + ballBox.height / 2 + 3, { steps: 3 });
await page.mouse.up();
const after = await toTheRight();
assert.ok(Math.abs(before - 0.6) < 0.03 && after > 0.99, `light ball: the light is under the pointer (${before}) and on the edge when the pointer is far outside (${after})`);
const heightAfterDrag = await page.evaluate(() => brushGarden.environment.lightHeight);
await page.keyboard.press('ArrowUp');
const raised = await page.evaluate(() => brushGarden.environment.lightHeight) - heightAfterDrag;
for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowDown');
assert.deepEqual(await page.evaluate(([before, after, raised]) => {
  const { sky, environment, frame } = brushGarden;
  const readout = () => document.querySelector('#panel .dial')?.closest('.row')?.querySelector('output')?.textContent;
  frame(performance.now() + 4e6);
  const out = [after > before, environment.time, raised > 4.9, environment.lightHeight, sky.lightDirection.y < -0.99, sky.sun.position.y < -30, readout(), document.activeElement?.getAttribute('type')];
  environment.time = 0;
  frame(performance.now() + 5e6);
  out.push(readout(), /** @type {HTMLElement} */ (document.querySelector('#panel .dial')).dataset.light);
  Object.assign(environment, { time: 12, lightHeight: 55 });
  return out;
}, [before, after, raised]), [true, 12, true, -90, true, true, 'Sun', 'range', 'Moon', 'moon'], 'light ball: a drag turns the light, the hour stays, the arrows raise it and take it below the island, the moon by night');
assert.deepEqual(errors, [], 'no console errors');
console.log('smoke test passed');
await browser.close();

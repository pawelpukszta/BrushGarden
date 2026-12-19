// The floating island: outline maths, painted ground masks (dirt + water), terrain height, cliff and water surface.
import * as THREE from 'three';
import { ISLAND_R, ISLAND_K, MASK_HALF, MASK_RES } from './config.js';
import { U } from './materials.js';
import { Pool } from './garden.js';

/** Island edge radius for a polar angle: a wobbly, hand-drawn looking outline. */
export const edgeR = (a) => ISLAND_R * (0.88 + 0.09 * Math.sin(2 * a + 1.3) + 0.05 * Math.sin(3 * a + 0.5) + 0.03 * Math.sin(5 * a + 2));
export const inside = (x, z, margin = 0) => Math.hypot(x, z) < edgeR(Math.atan2(z, x)) - margin;

// ---- paint masks -------------------------------------------------------------
// A mask is a small canvas the brushes draw soft dots into; shaders threshold it,
// which gives smooth blobby outlines for free and makes undo a plain pixel copy.
export class Mask {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = MASK_RES;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.clear();
  }
  px(v) { return (v + MASK_HALF) / (2 * MASK_HALF) * MASK_RES; }
  clear() {
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, MASK_RES, MASK_RES);
    this.texture.needsUpdate = true;
  }
  /** Soft dot; on = paint, off = erase. */
  stamp(x, z, radius, on = true) {
    const cx = this.px(x), cy = this.px(z), r = radius / (2 * MASK_HALF) * MASK_RES;
    const v = on ? 255 : 0, g = this.ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r);
    g.addColorStop(0, `rgba(${v},${v},${v},1)`);
    g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    this.ctx.fillStyle = g;
    this.ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    this.texture.needsUpdate = true;
  }
  fillPolygon(points) {
    const c = this.ctx;
    c.save();
    c.fillStyle = c.shadowColor = '#fff';
    c.shadowBlur = 10;
    c.beginPath();
    points.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](this.px(p.x), this.px(p.z)));
    c.fill();
    c.restore();
    this.texture.needsUpdate = true;
  }
  sample(x, z) { return this.ctx.getImageData(this.px(x) | 0, this.px(z) | 0, 1, 1).data[0] / 255; }
  snapshot() { return this.ctx.getImageData(0, 0, MASK_RES, MASK_RES); }
  restore(img) { this.ctx.putImageData(img, 0, 0); this.texture.needsUpdate = true; }
  toURL() { return this.canvas.toDataURL('image/png'); }
  fromURL(url) {
    const img = new Image();
    img.onload = () => { this.ctx.drawImage(img, 0, 0); this.texture.needsUpdate = true; };
    img.src = url;
  }
}

export const NOISE = /* glsl */ `
float bgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bgNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bgHash(i), bgHash(i + vec2(1, 0)), f.x), mix(bgHash(i + vec2(0, 1)), bgHash(i + vec2(1, 1)), f.x), f.y);
}`;

function outlineFan(y) {
  const N = 128, pos = [0, y, 0], idx = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, r = edgeR(a);
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    idx.push(0, 1 + ((i + 1) % N), 1 + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Polar grid over the island top: ring 0 is the centre, the last ring is the outline; uv.y = 0..1 from centre to rim.
 *  The ground and the snow sheet (snow.js) share it, so both sample the terrain at the same points. */
export function polarGrid() {
  const SEG = 160, RINGS = 56, pos = [], uv = [], idx = [];
  for (let k = 0; k <= RINGS; k++) {
    for (let i = 0; i < SEG; i++) { // the columns wrap around, so normals are smooth across the seam
      const a = (i / SEG) * Math.PI * 2, r = edgeR(a) * (k / RINGS);
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      uv.push(i / SEG, k / RINGS);
      if (k < RINGS) { const p = k * SEG + i, q = k * SEG + (i + 1) % SEG; idx.push(p, q + SEG, p + SEG, p, q, q + SEG); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Terrain: gentle hills and hollows as one height value per cell. The rim always stays at zero (cliff, rim boulders
// and waterfalls rely on it) and water lies flat at zero, so the ground under and around water is pressed down to it.
const H_RES = 128, H_CELL = (2 * MASK_HALF) / H_RES;
export const H_UP = 1.5, H_DOWN = 1; // highest hill, deepest hollow
const H_SLOPE = 0.6;                 // steepest slope allowed (about 31 degrees): no walls, no wells around water
const hillPart = new Float32Array(H_RES * H_RES), hollowPart = new Float32Array(H_RES * H_RES);

/** Limit the slope of `a` in place. sign 1: cut down whatever stands too high above a neighbour; sign -1: lift whatever
 *  lies too far below one. Two chamfer passes (forward, backward) reach every cell. */
function relax(a, sign) {
  const d = H_SLOPE * H_CELL * sign, dd = d * Math.SQRT2, fit = sign > 0 ? Math.min : Math.max;
  for (const dir of [1, -1]) {
    for (let k = 0; k < H_RES * H_RES; k++) {
      const p = dir > 0 ? k : H_RES * H_RES - 1 - k, i = p % H_RES, q = p - dir * H_RES; // q: the row done just before
      let v = a[p];
      if (i - dir >= 0 && i - dir < H_RES) v = fit(v, a[p - dir] + d);
      if (q >= 0 && q < H_RES * H_RES) {
        v = fit(v, a[q] + d);
        if (i > 0) v = fit(v, a[q - 1] + dd);
        if (i < H_RES - 1) v = fit(v, a[q + 1] + dd);
      }
      a[p] = v;
    }
  }
}

export class Island {
  constructor(scene) {
    this.dirt = new Mask();
    this.water = new Mask();
    this.h = new Float32Array(H_RES * H_RES);
    this.hilly = false; // false while the top is still perfectly flat: lets callers skip terrain work
    this.heightMap = new THREE.DataTexture(new Uint16Array(H_RES * H_RES), H_RES, H_RES, THREE.RedFormat, THREE.HalfFloatType);
    this.heightMap.magFilter = this.heightMap.minFilter = THREE.LinearFilter;
    this.heightMap.needsUpdate = true;
    this.groundColor = new THREE.Color(0x4f8f34);
    const maskUniforms = { uDirt: { value: this.dirt.texture }, uWater: { value: this.water.texture } };

    // --- ground: grass / soil blend driven by the masks
    const ground = new THREE.MeshLambertMaterial();
    ground.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, maskUniforms, { uSnow: U.uSnow, uTrack: U.uTrack, uTrackDepth: U.uTrackDepth, uGround: { value: this.groundColor } });
      s.vertexShader = 'varying vec2 vXZ;\n' + s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvXZ = position.xz;');
      s.fragmentShader = `uniform sampler2D uDirt, uWater, uTrack; uniform float uSnow, uTrackDepth; uniform vec3 uGround; varying vec2 vXZ;${NOISE}\n`
        + s.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
        vec2 muv = vXZ / ${(2 * MASK_HALF).toFixed(1)} + 0.5;
        float n = bgNoise(vXZ * 1.6) * 0.6 + bgNoise(vXZ * 6.0) * 0.4;
        vec3 soil = vec3(0.56, 0.34, 0.19) * (0.85 + 0.3 * n);
        vec3 c = uGround * (0.85 + 0.3 * n);
        // tracks in snow: pressed snow is packed and shadowed, with a paler ridge pushed up along its edge
        float tr = texture2D(uTrack, muv).r * uTrackDepth;
        // an almost even snow cover in the same colour as the drift sheet (snow.js): stronger mottling read as
        // stains wherever erased plants uncovered the ground
        vec3 cover = mix(vec3(0.87, 0.905, 0.99), vec3(0.9, 0.93, 1.0), bgNoise(vXZ * 0.8 + 11.0));
        vec3 snow = mix(cover, vec3(0.58, 0.66, 0.86), tr) + vec3(0.07, 0.06, 0.0) * smoothstep(0.05, 0.2, tr) * smoothstep(0.5, 0.2, tr);
        c = mix(c, snow, min(uSnow * 1.3, 1.0) * (1.0 - 0.25 * tr)); // winter (0.8) covers the ground completely: no tint showing through
        c = mix(c, soil, smoothstep(0.3, 0.6, texture2D(uDirt, muv).r + (n - 0.5) * 0.25));
        float wet = texture2D(uWater, muv).r;
        c = mix(c, vec3(0.5, 0.42, 0.27), smoothstep(0.1, 0.3, wet) * 0.75); // sandy shore
        c = mix(c, vec3(0.2, 0.3, 0.28), smoothstep(0.3, 0.5, wet)); // pond bed
        diffuseColor.rgb = c;`);
    };
    this.top = new THREE.Mesh(polarGrid(), ground);
    this.top.receiveShadow = true;
    scene.add(this.top);

    // --- water surface: only drawn where the water mask is set
    this.waterMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...maskUniforms, uTime: U.uTime, uLight: { value: new THREE.Color(1, 1, 1) },
        uSky: { value: new THREE.Color(1, 1, 1) }, uRain: { value: 0 }, uIce: U.uIce },
      vertexShader: 'varying vec2 vXZ; void main() { vXZ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uWater; uniform float uTime, uRain, uIce; uniform vec3 uLight, uSky; varying vec2 vXZ;${NOISE}
        float rings(vec2 p) { // raindrop circles: one expanding ring per grid cell
          vec2 cell = floor(p), f = fract(p) - 0.5 + (vec2(bgHash(cell + 3.1), bgHash(cell + 7.7)) - 0.5) * 0.5;
          float ph = fract(uTime * 0.9 + bgHash(cell));
          return smoothstep(0.05, 0.0, abs(length(f) - ph * 0.45)) * (1.0 - ph);
        }
        void main() {
          float m = texture2D(uWater, vXZ / ${(2 * MASK_HALF).toFixed(1)} + 0.5).r;
          if (m < 0.46) discard;
          float n = bgNoise(vXZ * 2.2 + uTime * 0.15);
          // painterly ripple bands drifting across the pond
          float rip = smoothstep(0.82, 1.0, sin((vXZ.x * 0.8 + vXZ.y) * 7.0 + n * 6.0 + uTime * 1.2));
          // a few bands that follow the shoreline and lap towards it (the mask value is a distance to shore)
          rip += smoothstep(0.75, 1.0, sin(m * 38.0 + uTime * 1.4)) * smoothstep(0.95, 0.6, m) * 0.6;
          vec3 c = mix(vec3(0.16, 0.5, 0.46), vec3(0.3, 0.68, 0.6), n);
          c += rip * 0.16;
          c = mix(c, vec3(0.8, 0.95, 0.92), smoothstep(0.6, 0.5, m) * 0.55); // shore foam
          c = mix(c * uLight, uSky, 0.28); // the pond mirrors a little of the sky
          c += (rings(vXZ * 1.6) + rings(vXZ * 2.3 + 5.0)) * uRain * 0.3;
          // winter: a still sheet of ice with frosted patches, thin dark cracks and snow blown in from the shore
          float frost = bgNoise(vXZ * 1.3) * 0.6 + bgNoise(vXZ * 5.0) * 0.4;
          float crack = smoothstep(0.035, 0.0, abs(bgNoise(vXZ * 0.9 + 7.0) - 0.5)) * 0.6 + smoothstep(0.02, 0.0, abs(bgNoise(vXZ * 2.1 + 3.0) - 0.5)) * 0.35;
          vec3 ice = mix(vec3(0.6, 0.79, 0.9), vec3(0.9, 0.95, 1.0), smoothstep(0.35, 0.8, frost));
          ice = mix(ice, vec3(0.36, 0.56, 0.74), crack);
          ice = mix(ice, vec3(0.92, 0.95, 1.0), smoothstep(0.66, 0.5, m));
          c = mix(c, mix(ice * uLight, uSky, 0.3), uIce);
          gl_FragColor = vec4(c, smoothstep(0.46, 0.54, m) * mix(0.9, 0.98, uIce));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const water = new THREE.Mesh(outlineFan(0.03), this.waterMat);
    water.renderOrder = 1;
    scene.add(water);

    // --- cliff: rings shrinking downwards, soil band on top, lavender rock below
    const RINGS = 7, SEG = 56, pos = [], colr = [], idx = [];
    const soil = new THREE.Color(0x9a6a45), rock = new THREE.Color(0x8d83cf), deep = new THREE.Color(0x4b437f), c = new THREE.Color();
    for (let k = 0; k <= RINGS; k++) {
      const t = k / RINGS, shrink = 1 - Math.pow(t, 2.4) * 0.93;
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2;
        const jitter = k === 0 ? 1 : 0.9 + 0.2 * Math.abs(Math.sin(i * 12.3 + k * 4.1));
        const r = edgeR(a) * shrink * jitter;
        pos.push(Math.cos(a) * r, -t * 6.5 * ISLAND_K - (k ? 0.2 * Math.sin(i * 7.7 + k) : 0), Math.sin(a) * r);
        c.copy(k === 0 ? soil : rock).lerp(deep, Math.max(0, t - 0.25));
        colr.push(c.r, c.g, c.b);
        if (k < RINGS) {
          const p = k * SEG + i, q = k * SEG + ((i + 1) % SEG);
          idx.push(p, q, p + SEG, q, q + SEG, p + SEG);
        }
      }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cg.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    cg.setIndex(idx);
    scene.add(new THREE.Mesh(cg, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));

    // --- rim boulders (static instances of the pack's rocks)
    this.rim = []; // { it, pool, a }: rim decoration that waterfalls remove where water leaves the island
    const pools = [1, 2, 3].map((i) => new Pool(`Rock_Medium_${i}`, scene));
    const boulders = 2 * Math.round(48 * ISLAND_K); // as many as the rim is long, in two rows
    for (let i = 0; i < boulders; i++) {
      const row = i % 2, a = (i / boulders) * Math.PI * 2;
      const s = 1.5 + 1.1 * Math.abs(Math.sin(i * 5.3)), r = edgeR(a) * (row ? 0.94 : 1) - 0.12 * s;
      const it = { x: Math.cos(a) * r, z: Math.sin(a) * r, y: -0.36 * s - 0.08 - row * 0.8, r: i * 2.4, sx: s, sy: s };
      pools[i % 3].add(it, false);
      if (!row) this.rim.push({ it, pool: pools[i % 3], a });
    }

    // --- grass fringe hanging over the rim, so the island edge is never a hard line
    const fringe = ['Grass_Common_Tall', 'Grass_Common_Short'].map((n) => new Pool(n, scene));
    const tufts = Math.round(170 * ISLAND_K);
    for (let i = 0; i < tufts; i++) {
      const a = (i / tufts) * Math.PI * 2, r = edgeR(a) * (0.97 + 0.025 * Math.sin(i * 9.1));
      const it = { x: Math.cos(a) * r, z: Math.sin(a) * r, r: i * 1.7, sx: 1.5 + 0.5 * Math.sin(i * 3.7), sy: 0.6 + 0.3 * Math.abs(Math.sin(i * 2.3)) };
      fringe[i % 2].add(it, false);
      this.rim.push({ it, pool: fringe[i % 2], a });
    }
  }

  /** Ground height at (x, z): bilinear, with the same texel centres the GPU uses for heightMap. */
  height(x, z) {
    if (!this.hilly) return 0;
    const u = Math.min(Math.max((x + MASK_HALF) / H_CELL - 0.5, 0), H_RES - 1.001), v = Math.min(Math.max((z + MASK_HALF) / H_CELL - 0.5, 0), H_RES - 1.001);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, h = this.h, p = j * H_RES + i;
    return (h[p] * (1 - fu) + h[p + 1] * fu) * (1 - fv) + (h[p + H_RES] * (1 - fu) + h[p + H_RES + 1] * fu) * fv;
  }

  /** Cells within `r` of (x, z), or all of them: fn(index, cellX, cellZ). */
  cells(x, z, r, fn) {
    const all = r === undefined, lo = (c) => (all ? 0 : Math.max(0, Math.floor((c - r + MASK_HALF) / H_CELL))),
      hi = (c) => (all ? H_RES - 1 : Math.min(H_RES - 1, Math.ceil((c + r + MASK_HALF) / H_CELL)));
    for (let j = lo(z); j <= hi(z); j++) {
      for (let i = lo(x); i <= hi(x); i++) fn(j * H_RES + i, (i + 0.5) * H_CELL - MASK_HALF, (j + 0.5) * H_CELL - MASK_HALF);
    }
  }

  /** One dab of the terrain brush. mode: 0 raise, 1 lower, 2 smooth. */
  sculpt(x, z, r, amount, mode) {
    const h = this.h;
    this.hilly = true;
    this.cells(x, z, r, (p, cx, cz) => {
      const d = Math.hypot(cx - x, cz - z) / r;
      if (d >= 1) return;
      const w = (1 - d * d) * (1 - d * d); // soft dome: zero slope at the centre and at the edge
      if (mode === 2) h[p] += ((h[p - 1] + h[p + 1] + h[p - H_RES] + h[p + H_RES]) / 4 - h[p]) * Math.min(1, amount * 8 * w) || 0; // || 0: map border
      else h[p] += (mode ? -amount : amount) * w;
    });
    this.settle(mode);
  }

  /**
   * Enforce the limits on the whole terrain, then show the result. Hills and hollows are handled apart, so the pinned
   * zeros (rim, water) pull hills down and hollows up around them. mode: the brush mode that just changed the terrain,
   * if any: a raised peak lifts the ground around it and a dug hole deepens it, like piling or scooping sand,
   * instead of being cut off by the slope limit.
   */
  settle(mode) {
    if (!this.hilly) return;
    const h = this.h;
    for (let p = 0; p < h.length; p++) { hillPart[p] = Math.max(h[p], 0); hollowPart[p] = Math.min(h[p], 0); }
    if (mode === 0) relax(hillPart, -1);
    if (mode === 1) relax(hollowPart, 1);
    this.pins();
    for (let p = 0; p < h.length; p++) {
      hillPart[p] = Math.min(hillPart[p], H_UP * this.pin[p]);
      hollowPart[p] = Math.max(hollowPart[p], -H_DOWN * this.pin[p]);
    }
    relax(hillPart, 1);
    relax(hollowPart, -1);
    for (let p = 0; p < h.length; p++) h[p] = hillPart[p] + hollowPart[p];
    this.refresh();
  }

  /** this.pin: how far each cell may leave zero, 0..1. Rebuilt only when the water mask has changed. */
  pins() {
    if (this.pinned === this.water.texture.version) return;
    this.pinned = this.water.texture.version;
    this.pin ??= new Float32Array(H_RES * H_RES);
    const k = MASK_RES / H_RES, s = 1.5 * k | 0, wet = this.water.snapshot().data;
    const wetAt = (i, j) => wet[(Math.min(Math.max(j, 0), MASK_RES - 1) * MASK_RES + Math.min(Math.max(i, 0), MASK_RES - 1)) * 4] / 255;
    this.cells(0, 0, undefined, (p, cx, cz) => {
      // water is a flat sheet at zero: the ground under it and a little around it (1.5 cells, so no bank pokes through) is too
      const i = (p % H_RES + 0.5) * k | 0, j = (Math.floor(p / H_RES) + 0.5) * k | 0;
      let w = 0;
      for (let b = -s; b <= s; b += s) for (let a = -s; a <= s; a += s) w = Math.max(w, wetAt(i + a, j + b));
      // nothing rises or sinks at the rim, and the allowed height grows over the first two units inland
      this.pin[p] = THREE.MathUtils.smoothstep(edgeR(Math.atan2(cz, cx)) - Math.hypot(cx, cz), 0.3, 2.3) * (1 - THREE.MathUtils.smoothstep(w, 0.02, 0.3));
    });
  }

  /** Push the height values to the ground mesh and to the texture the snow sheet reads. */
  refresh() {
    const d = this.heightMap.image.data, pos = this.top.geometry.attributes.position;
    for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(this.h[i]);
    this.heightMap.needsUpdate = true;
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.height(pos.getX(i), pos.getZ(i)));
    pos.needsUpdate = true;
    this.top.geometry.computeVertexNormals();
    const n = this.top.geometry.attributes.normal; // ring 0 is one point repeated: give all its copies the ring-1 average
    let nx = 0, ny = 0, nz = 0, ring = 0;
    while (pos.getX(ring) === 0 && pos.getZ(ring) === 0) ring++;
    for (let i = ring; i < 2 * ring; i++) { nx += n.getX(i); ny += n.getY(i); nz += n.getZ(i); }
    const len = Math.hypot(nx, ny, nz);
    for (let i = 0; i < ring; i++) n.setXYZ(i, nx / len, ny / len, nz / len);
  }

  /** Replace the whole terrain (undo, load, new island). values: Float32Array or array of heights, or null for flat. */
  setHeights(values) {
    if (values) this.h.set(values); else this.h.fill(0);
    this.hilly = this.h.some((v) => v !== 0);
    this.refresh();
  }
}

import * as THREE from "three";

export function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 1831565813) >>> 0;
    let n = t;
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function vnoise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, y: number, oct = 4) {
  let s = 0, a = 0.5;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x, y);
    x *= 2.03;
    y *= 2.03;
    a *= 0.5;
  }
  return s;
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

function toTexture(c: HTMLCanvasElement, srgb = true, repeat?: [number, number]) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function pixels(
  size: number,
  fn: (u: number, v: number) => [number, number, number],
  srgb = true,
  repeat?: [number, number],
) {
  const [c, ctx] = canvas(size, size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [r, g, b] = fn(x / size, y / size);
      const i = (y * size + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, srgb, repeat);
}

export function woodTexture(repeat: [number, number] = [1, 1]) {
  return pixels(512, (u, v) => {
    const plank = Math.floor(u * 6);
    const off = hash(plank, 3) * 7;
    const grain = fbm(u * 60 + off, v * 4 + off, 4);
    const ring = Math.sin((u * 40 + fbm(u * 6, v * 2 + off) * 9) * 3) * 0.5 + 0.5;
    const gap = (u * 6) % 1 < 0.02 || (v + off) % 0.5 < 0.004 ? 0.35 : 1;
    const k = (0.55 + grain * 0.6 + ring * 0.12 + hash(plank, 1) * 0.2) * gap;
    return [92 * k, 58 * k, 36 * k];
  }, true, repeat);
}

export function clothTexture(rgb: [number, number, number], repeat: [number, number] = [4, 4]) {
  return pixels(256, (u, v) => {
    const weave = 0.9 + 0.1 * Math.sin(u * 256 * 1.6) * Math.sin(v * 256 * 1.6);
    const k = weave * (0.82 + fbm(u * 24, v * 24) * 0.36);
    return [rgb[0] * k, rgb[1] * k, rgb[2] * k];
  }, true, repeat);
}

export function wallpaperTexture() {
  return pixels(512, (u, v) => {
    const stripe = (u * 8) % 1 < 0.5 ? 1 : 0.9;
    const a = ((u * 8) % 1) - 0.5;
    const b = ((v * 8 + (Math.floor(u * 8) % 2) * 0.5) % 1) - 0.5;
    const r = Math.hypot(a, b);
    const ang = Math.atan2(b, a);
    const flower = r < 0.18 * Math.abs(Math.cos(ang * 2)) + 0.04 ? 1.22 : 1;
    const k = stripe * flower * (0.85 + fbm(u * 40, v * 40) * 0.3) * (0.8 + fbm(u * 3, v * 3) * 0.4);
    return [66 * k, 70 * k, 92 * k];
  }, true, [3, 1.5]);
}

export function noiseTexture(repeat: [number, number] = [1, 1], scale = 12) {
  const t = pixels(256, (u, v) => {
    const k = fbm(u * scale, v * scale, 5) * 255;
    return [k, k, k];
  }, false, repeat);
  return t;
}

export function grassTexture() {
  return pixels(512, (u, v) => {
    const a = fbm(u * 20, v * 20, 5);
    const b = fbm(u * 5 + 3, v * 5, 3);
    const k = 0.55 + a * 0.9;
    return b > 0.56 ? [92 * k, 98 * k, 46 * k] : [66 * k, 104 * k, 40 * k];
  }, true, [30, 30]);
}

export function moonTexture() {
  return pixels(512, (u, v) => {
    const maria = THREE.MathUtils.smoothstep(fbm(u * 5 + 2, v * 4, 5), 0.42, 0.6);
    const craters = fbm(u * 40, v * 24, 4);
    const k = 225 - maria * 85 + (craters - 0.5) * 70;
    return [k, k, k * 1.04];
  });
}

export function planetTexture(seed: number, a: THREE.Color, b: THREE.Color) {
  const tmp = new THREE.Color();
  return pixels(256, (u, v) => {
    const n = fbm(u * 8 + seed * 9 + fbm(u * 12, v * 12) * 2, v * 8 + seed, 5);
    tmp.copy(a).lerp(b, THREE.MathUtils.smoothstep(n, 0.35, 0.65));
    tmp.convertLinearToSRGB();
    return [tmp.r * 255, tmp.g * 255, tmp.b * 255];
  });
}

let glowCache: THREE.Texture | null = null;
export function glowTexture() {
  if (glowCache) return glowCache;
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.5)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowCache = toTexture(c);
  glowCache.userData.shared = true;
  return glowCache;
}

export function cloudTexture(seed = 1) {
  const [c, ctx] = canvas(256, 256);
  const r = rng(seed);
  for (let i = 0; i < 90; i++) {
    const x = 128 + (r() - 0.5) * 160;
    const y = 128 + (r() - 0.5) * 60;
    const s = 14 + r() * 36;
    const g = ctx.createRadialGradient(x, y - s * 0.2, 0, x, y, s);
    g.addColorStop(0, "rgba(255,255,255,0.22)");
    g.addColorStop(1, "rgba(200,210,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  return toTexture(c);
}

export function clockTexture(text: string) {
  const [c, ctx] = canvas(256, 96);
  ctx.fillStyle = "#050202";
  ctx.fillRect(0, 0, 256, 96);
  ctx.font = "bold 68px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "#ff2a10";
  ctx.shadowBlur = 14;
  ctx.fillStyle = "#ff5a3a";
  ctx.fillText(text, 128, 52);
  return toTexture(c);
}

export type WingKind = "morpho" | "monarch" | "void";

export function wingTexture(kind: WingKind) {
  const [c, ctx] = canvas(1024, 1024);
  const px = (x: number) => x * 1024;
  const py = (y: number) => (1 - (y + 1) / 2) * 1024;
  const pal = {
    morpho: ["#04123a", "#0a55d8", "#35c8ff", "#8ff0ff", "#02040c"],
    monarch: ["#3a0c00", "#d9480f", "#ff9a1f", "#ffd45c", "#100501"],
    void: ["#0b0018", "#4a1590", "#b04cff", "#ffd8ff", "#030006"],
  }[kind];
  const g = ctx.createRadialGradient(px(0), py(0), 10, px(0.35), py(0), 800);
  [0, 0.18, 0.5, 0.72, 1].forEach((s, i) => g.addColorStop(s, pal[[0, 1, 2, 1, 0][i]]));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 1024);
  // scales
  const r = rng(kind.length * 77);
  for (let i = 0; i < 26000; i++) {
    ctx.fillStyle = r() > 0.5 ? pal[3] : pal[0];
    ctx.globalAlpha = r() * 0.22;
    ctx.fillRect(r() * 1024, r() * 1024, 2 + r() * 3, 2 + r() * 5);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = pal[4];
  ctx.lineCap = "round";
  const vein = (x: number, y: number, w: number) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(px(0), py(0));
    ctx.quadraticCurveTo(px(x * 0.45), py(y * 0.75), px(x), py(y));
    ctx.stroke();
    for (let k = 0.4; k < 0.85; k += 0.22) {
      ctx.lineWidth = w * 0.45;
      ctx.beginPath();
      ctx.moveTo(px(x * k * 0.95), py(y * k * 1.08));
      ctx.lineTo(px(Math.min(1, x * k + 0.22)), py(y * k + (y > 0 ? 0.02 : -0.02) + (r() - 0.5) * 0.2));
      ctx.stroke();
    }
  };
  ([
    [0.95, 0.95], [1, 0.7], [1, 0.45], [0.95, 0.22], [0.8, 0.08],
    [0.85, -0.12], [0.85, -0.35], [0.7, -0.6], [0.45, -0.82], [0.2, -0.8],
  ] as const).forEach(([x, y]) => vein(x, y, 7));
  return toTexture(c);
}

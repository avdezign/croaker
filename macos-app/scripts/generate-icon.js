'use strict';

/**
 * Programmatically generates the 1024x1024 "Neon Arcade Emblem" Croaker icon
 * as assets/icon.png (pure Node.js analytical SDF renderer, zero npm deps)
 * and compiles a full Retina macOS assets/icon.icns using sips + iconutil.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const ASSETS_DIR = path.resolve(__dirname, '..', 'assets');
const PNG_PATH = path.join(ASSETS_DIR, 'icon.png');
const ICNS_PATH = path.join(ASSETS_DIR, 'icon.icns');
const ICONSET_DIR = path.join(ASSETS_DIR, 'Croaker.iconset');

// Minimal zero-dependency PNG encoder (RGBA 8-bit)
function encodePNG(width, height, rgba) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crcTable[n] = c >>> 0;
  }
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  // Filter byte 0 (None) before each scanline
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
function mix(a, b, t) {
  return a + (b - a) * t;
}

// Signed distance to rounded rectangle centered at (0,0) with half-sizes (bx, by) and radius r
function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// Smooth approximation to rotated ellipse SDF
function sdEllipse(px, py, cx, cy, rx, ry, rot = 0) {
  let dx = px - cx;
  let dy = py - cy;
  if (rot !== 0) {
    const c = Math.cos(-rot);
    const s = Math.sin(-rot);
    const nx = dx * c - dy * s;
    const ny = dx * s + dy * c;
    dx = nx;
    dy = ny;
  }
  const ex = dx / rx;
  const ey = dy / ry;
  const k0 = Math.hypot(ex, ey);
  if (k0 < 1e-6) return -Math.min(rx, ry);
  const k1 = Math.hypot(ex / rx, ey / ry);
  return (k0 * (k0 - 1)) / k1;
}

// Signed distance to circular arc centered at (cx, cy), radius R, from angle a0 to a1
function sdArc(px, py, cx, cy, R, a0, a1, thickness) {
  const dx = px - cx;
  const dy = py - cy;
  const dist = Math.hypot(dx, dy);
  let ang = Math.atan2(dy, dx);
  // Normalize relative to arc midpoint
  const mid = (a0 + a1) * 0.5;
  const half = (a1 - a0) * 0.5;
  let rel = ang - mid;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) <= half) {
    return Math.abs(dist - R) - thickness * 0.5;
  }
  // Distance to nearest endpoint
  const e0x = cx + Math.cos(a0) * R;
  const e0y = cy + Math.sin(a0) * R;
  const e1x = cx + Math.cos(a1) * R;
  const e1y = cy + Math.sin(a1) * R;
  return Math.min(Math.hypot(px - e0x, py - e0y), Math.hypot(px - e1x, py - e1y)) - thickness * 0.5;
}

function renderNeonArcadeIcon(size = 1024) {
  const rgba = Buffer.alloc(size * size * 4);

  // macOS HIG icon geometry: 840x840 squircle centered inside 1024x1024 with soft drop shadow
  // Work in canonical 256x256 artwork coordinates mapped inside the 840x840 squircle!
  const pad = size * 0.088; // ~90px margin on 1024px canvas
  const innerSize = size - pad * 2; // ~844px
  const halfInner = innerSize * 0.5;
  const cornerR = innerSize * 0.225;
  const center = size * 0.5;
  const pxToArt = 256 / innerSize;
  const aa = 0.7 * pxToArt; // sub-pixel analytical AA width in art coords

  function over(dst, r, g, b, a) {
    if (a <= 0.0005) return;
    const sa = clamp(a, 0, 1);
    const inv = 1 - sa;
    const outA = sa + dst[3] * inv;
    if (outA > 1e-5) {
      dst[0] = (r * sa + dst[0] * dst[3] * inv) / outA;
      dst[1] = (g * sa + dst[1] * dst[3] * inv) / outA;
      dst[2] = (b * sa + dst[2] * dst[3] * inv) / outA;
      dst[3] = outA;
    }
  }

  function addGlow(dst, r, g, b, intensity) {
    if (intensity <= 0.0005) return;
    const k = clamp(intensity, 0, 1);
    dst[0] = Math.min(255, dst[0] + r * k);
    dst[1] = Math.min(255, dst[1] + g * k);
    dst[2] = Math.min(255, dst[2] + b * k);
  }

  const col = [0, 0, 0, 0];

  for (let py = 0; py < size; py++) {
    const sy = py + 0.5 - center;
    const ay = (py + 0.5 - pad) * pxToArt;

    for (let px = 0; px < size; px++) {
      const sx = px + 0.5 - center;
      const ax = (px + 0.5 - pad) * pxToArt;

      col[0] = 0; col[1] = 0; col[2] = 0; col[3] = 0;

      // Soft macOS ambient drop shadow behind squircle (continuous everywhere under icon)
      const dShadow = sdRoundedBox(sx, sy - size * 0.014, halfInner, halfInner, cornerR);
      if (dShadow < 48) {
        const distOut = Math.max(0, dShadow);
        const sh = Math.exp(-(distOut * distOut) / (2 * 15 * 15)) * 0.36;
        over(col, 4, 2, 14, sh);
      }

      // Main macOS Squircle clip alpha
      const dBox = sdRoundedBox(sx, sy, halfInner, halfInner, cornerR);
      const boxMask = 1 - smoothstep(-0.75, 0.75, dBox);

      if (boxMask > 0.001) {
        const inner = [0, 0, 0, 1];

        // 1. Midnight synthwave diagonal gradient (#230d4b -> #080518)
        const gT = clamp((ax + ay) / 512, 0, 1);
        inner[0] = mix(35, 8, gT);
        inner[1] = mix(13, 5, gT);
        inner[2] = mix(75, 24, gT);

        // Subtle radial nebula glow behind frog
        const dCenter = Math.hypot(ax - 128, ay - 130);
        const neb = Math.exp(-(dCenter * dCenter) / (2 * 76 * 76)) * 0.22;
        addGlow(inner, 64, 180, 230, neb);

        // 2. Subtle synthwave horizon grid lines in lower third
        if (ay > 168) {
          const lineMod = Math.abs(((ay - 172) % 18 + 18) % 18);
          const dLine = Math.min(lineMod, 18 - lineMod);
          if (dLine < 2.2) {
            const lAlpha = (1 - smoothstep(0.9, 2.0, dLine)) * 0.16;
            over(inner, 34, 211, 238, lAlpha);
          }
        }

        // 3. Electric Cyan Neon Outer Ring + radiant bloom halo
        const dRing = Math.abs(Math.hypot(ax - 128, ay - 130) - 88);
        const ringBloom = Math.exp(-(dRing * dRing) / (2 * 10.5 * 10.5)) * 0.58;
        addGlow(inner, 34, 211, 238, ringBloom);
        const ringCore = 1 - smoothstep(3.8 - aa, 3.8 + aa, dRing);
        over(inner, 34, 211, 238, ringCore);
        // Bright hot white-cyan filament center
        const ringHot = 1 - smoothstep(1.2 - aa, 1.2 + aa, dRing);
        over(inner, 186, 248, 255, ringHot * 0.55);

        // 4. Magenta Inner Accent Arc
        const dMag = sdArc(ax, ay, 128, 130, 74, 0.42, Math.PI * 2 - 0.42, 4.2);
        const magBloom = Math.exp(-(Math.max(0, dMag) * Math.max(0, dMag)) / (2 * 5.5 * 5.5)) * 0.28;
        addGlow(inner, 244, 63, 94, magBloom);
        const magCore = 1 - smoothstep(-aa, aa, dMag);
        over(inner, 244, 63, 94, magCore * 0.82);

        // 5. Electric Lime Croaker Frog Mascot (centered at 128, 134, scale 0.98)
        const fx = (ax - 128) / 0.98;
        const fy = (ay - 134) / 0.98;

        // Frog ground shadow
        const dFShad = sdEllipse(fx, fy, 0, 18, 62, 46, 0);
        if (dFShad < 8) {
          const sa = (1 - smoothstep(-2, 7, dFShad)) * 0.3;
          over(inner, 0, 0, 0, sa);
        }

        // Hind legs (#3f6212)
        const dLegL = sdEllipse(fx, fy, -52, 24, 22, 30, -0.45);
        const dLegR = sdEllipse(fx, fy, 52, 24, 22, 30, 0.45);
        const dLegs = Math.min(dLegL, dLegR);
        over(inner, 63, 98, 18, 1 - smoothstep(-aa, aa, dLegs));

        // Main Body with smooth radial gradient (#ecfccb -> #a3e635 -> #3f6212)
        const dBody = sdEllipse(fx, fy, 0, 8, 56, 50, 0);
        const bodyA = 1 - smoothstep(-aa, aa, dBody);
        if (bodyA > 0.001) {
          const rDist = clamp((Math.hypot(fx + 12, fy + 16) - 8) / 62, 0, 1);
          let br, bg, bb;
          if (rDist < 0.45) {
            const u = rDist / 0.45;
            br = mix(236, 163, u);
            bg = mix(252, 230, u);
            bb = mix(203, 53, u);
          } else {
            const u = (rDist - 0.45) / 0.55;
            br = mix(163, 63, u);
            bg = mix(230, 98, u);
            bb = mix(53, 18, u);
          }
          over(inner, br, bg, bb, bodyA);
        }

        // Rosy cheek blushes
        const dBlushL = sdEllipse(fx, fy, -30, 14, 10, 6, 0);
        const dBlushR = sdEllipse(fx, fy, 30, 14, 10, 6, 0);
        over(inner, 255, 118, 152, (1 - smoothstep(-aa, aa + 1.5, Math.min(dBlushL, dBlushR))) * 0.42);

        // Friendly curved smile
        const dSmile = sdArc(fx, fy, 0, 14, 22, 0.22, Math.PI - 0.22, 5.0);
        over(inner, 63, 98, 18, 1 - smoothstep(-aa, aa, dSmile));

        // Bulging eye bumps (#a3e635 with subtle top highlight)
        const dEyeBump = Math.min(
          Math.hypot(fx + 28, fy + 32) - 26,
          Math.hypot(fx - 28, fy + 32) - 26
        );
        const ebA = 1 - smoothstep(-aa, aa, dEyeBump);
        if (ebA > 0.001) {
          const et = clamp((fy + 58) / 52, 0, 1);
          over(inner, mix(190, 145, et), mix(242, 212, et), mix(100, 42, et), ebA);
        }

        // Pure white eye sclera
        const dWhite = Math.min(
          Math.hypot(fx + 28, fy + 34) - 19.5,
          Math.hypot(fx - 28, fy + 34) - 19.5
        );
        over(inner, 255, 255, 255, 1 - smoothstep(-aa, aa, dWhite));

        // Deep slate pupils (#0f172a)
        const dPupil = Math.min(
          Math.hypot(fx + 26, fy + 35) - 10.5,
          Math.hypot(fx - 26, fy + 35) - 10.5
        );
        over(inner, 15, 23, 42, 1 - smoothstep(-aa, aa, dPupil));

        // Crisp white catchlight sparkles
        const dCatch = Math.min(
          Math.hypot(fx + 30, fy + 40) - 4.2,
          Math.hypot(fx - 22, fy + 40) - 4.2
        );
        over(inner, 255, 255, 255, 1 - smoothstep(-aa, aa, dCatch));

        // 6. Subtle macOS glass rim sheen (top specular + bottom shade + crisp inner border)
        const topSheen = (1 - smoothstep(0, 52, ay)) * 0.20;
        over(inner, 255, 255, 255, topSheen);
        const botShade = smoothstep(214, 256, ay) * 0.22;
        over(inner, 0, 0, 0, botShade);

        // Subtle cyan inner border line right inside squircle edge
        const borderAlpha = (1 - smoothstep(0, 4.5, Math.abs(dBox + 2.2))) * 0.22;
        over(inner, 120, 235, 255, borderAlpha);

        over(col, inner[0], inner[1], inner[2], boxMask);
      }

      const idx = (py * size + px) * 4;
      rgba[idx] = clamp(Math.round(col[0]), 0, 255);
      rgba[idx + 1] = clamp(Math.round(col[1]), 0, 255);
      rgba[idx + 2] = clamp(Math.round(col[2]), 0, 255);
      rgba[idx + 3] = clamp(Math.round(col[3] * 255), 0, 255);
    }
  }

  return encodePNG(size, size, rgba);
}

function packIcns(entries) {
  // Standard Apple ICNS container: 'icns' + uint32BE totalSize + [4-byte OSType + uint32BE chunkSize + PNG bytes]
  const chunks = entries.map(({ type, data }) => {
    const header = Buffer.alloc(8);
    header.write(type, 0, 4, 'ascii');
    header.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([header, data]);
  });
  const body = Buffer.concat(chunks);
  const fileHeader = Buffer.alloc(8);
  fileHeader.write('icns', 0, 4, 'ascii');
  fileHeader.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([fileHeader, body]);
}

function buildIcns() {
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  console.log('Rendering 1024x1024 Neon Arcade Emblem PNG...');
  const png1024 = renderNeonArcadeIcon(1024);
  fs.writeFileSync(PNG_PATH, png1024);
  console.log('Wrote:', PNG_PATH);

  // Build crisp multi-resolution Retina PNGs and pack into native Apple .icns
  fs.rmSync(ICONSET_DIR, { recursive: true, force: true });
  fs.mkdirSync(ICONSET_DIR, { recursive: true });

  const dimCache = new Map([[1024, png1024]]);
  function getResizedPng(dim) {
    if (dimCache.has(dim)) return dimCache.get(dim);
    let buf;
    if (process.platform === 'darwin' && fs.existsSync('/usr/bin/sips')) {
      const out = path.join(ICONSET_DIR, `tmp_${dim}.png`);
      execFileSync('/usr/bin/sips', ['-z', String(dim), String(dim), PNG_PATH, '--out', out], {
        stdio: 'pipe'
      });
      buf = fs.readFileSync(out);
    } else {
      buf = renderNeonArcadeIcon(dim);
    }
    dimCache.set(dim, buf);
    return buf;
  }

  const icnsSpecs = [
    { type: 'icp4', dim: 16 },   // 16x16
    { type: 'ic11', dim: 32 },   // 16x16@2x
    { type: 'icp5', dim: 32 },   // 32x32
    { type: 'ic12', dim: 64 },   // 32x32@2x
    { type: 'icp6', dim: 64 },   // 64x64
    { type: 'ic07', dim: 128 },  // 128x128
    { type: 'ic13', dim: 256 },  // 128x128@2x
    { type: 'ic08', dim: 256 },  // 256x256
    { type: 'ic14', dim: 512 },  // 256x256@2x
    { type: 'ic09', dim: 512 },  // 512x512
    { type: 'ic10', dim: 1024 }  // 512x512@2x (1024x1024)
  ];

  const entries = icnsSpecs.map(spec => ({ type: spec.type, data: getResizedPng(spec.dim) }));
  fs.writeFileSync(ICNS_PATH, packIcns(entries));
  fs.rmSync(ICONSET_DIR, { recursive: true, force: true });
  console.log('Wrote:', ICNS_PATH);
}

buildIcns();

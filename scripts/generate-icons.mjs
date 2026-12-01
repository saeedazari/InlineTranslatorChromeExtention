/**
 * Generates the extension icons as real PNG files (no external dependencies).
 * Run with: npm run icons
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = join(root, 'public', 'icons');
const SIZES = [16, 32, 48, 128];
const SAMPLES = 4;

const TOP_COLOR = [99, 102, 241]; // indigo-500
const BOTTOM_COLOR = [67, 56, 202]; // indigo-700
const GLYPH_COLOR = [255, 255, 255];

const CORNER_RADIUS = 28;
const STROKES = [
  // left leg
  { x1: 64, y1: 35, x2: 39, y2: 95, width: 13 },
  // right leg
  { x1: 64, y1: 35, x2: 89, y2: 95, width: 13 },
  // crossbar
  { x1: 50, y1: 73, x2: 78, y2: 73, width: 11 },
];

mkdirSync(outputDir, { recursive: true });

function renderIcon(size) {
  const scale = size / 128;
  const pixels = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let bgHits = 0;
      let glyphHits = 0;

      for (let sy = 0; sy < SAMPLES; sy += 1) {
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          const px = (x + (sx + 0.5) / SAMPLES) / scale;
          const py = (y + (sy + 0.5) / SAMPLES) / scale;

          if (insideRoundedRect(px, py)) {
            bgHits += 1;
            if (insideGlyph(px, py)) glyphHits += 1;
          }
        }
      }

      const total = SAMPLES * SAMPLES;
      const alpha = bgHits / total;
      if (alpha === 0) continue;

      const glyph = Math.min(1, glyphHits / total);
      const t = Math.min(1, Math.max(0, (y + 0.5) / size));
      const bg = [
        TOP_COLOR[0] + (BOTTOM_COLOR[0] - TOP_COLOR[0]) * t,
        TOP_COLOR[1] + (BOTTOM_COLOR[1] - TOP_COLOR[1]) * t,
        TOP_COLOR[2] + (BOTTOM_COLOR[2] - TOP_COLOR[2]) * t,
      ];

      const offset = (y * size + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[offset + channel] = Math.round(
          bg[channel] * (1 - glyph) + GLYPH_COLOR[channel] * glyph,
        );
      }
      pixels[offset + 3] = Math.round(alpha * 255);
    }
  }

  return encodePng(size, size, pixels);
}

function insideRoundedRect(x, y) {
  const half = 64;
  const cx = 64;
  const cy = 64;
  const r = CORNER_RADIUS;
  const qx = Math.abs(x - cx) - (half - r);
  const qy = Math.abs(y - cy) - (half - r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - r <= 0;
}

function insideGlyph(x, y) {
  for (const stroke of STROKES) {
    if (distanceToSegment(x, y, stroke) <= stroke.width / 2) return true;
  }
  return false;
}

function distanceToSegment(x, y, stroke) {
  const dx = stroke.x2 - stroke.x1;
  const dy = stroke.y2 - stroke.y1;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.min(1, Math.max(0, ((x - stroke.x1) * dx + (y - stroke.y1) * dy) / lengthSquared));
  const px = stroke.x1 + t * dx;
  const py = stroke.y1 + t * dy;
  return Math.hypot(x - px, y - py);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // color type: RGBA
  header[10] = 0; // compression
  header[11] = 0; // filter
  header[12] = 0; // interlace

  const rowLength = width * 4;
  const raw = Buffer.alloc((rowLength + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (rowLength + 1)] = 0;
    rgba.copy(raw, y * (rowLength + 1) + 1, y * rowLength, (y + 1) * rowLength);
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])) >>> 0, 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc = CRC_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

for (const size of SIZES) {
  const png = renderIcon(size);
  const file = join(outputDir, `icon${size}.png`);
  writeFileSync(file, png);
  console.log(`wrote ${file} (${png.length} bytes)`);
}

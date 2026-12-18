'use strict';

/* Generates build/icon.png + src/icon.png without any external image library.
   Icon = the brand mark: 2x2 blocks on signal orange — three ink squares and
   one volt square (bottom-right), the same mark as the top-left brand. */

const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const W = 512;
const H = 512;
const raw = Buffer.alloc((W * 4 + 1) * H);

const BG = [255, 77, 0];        // --orange
const INK = [18, 19, 22];       // --orange-ink
const VOLT = [217, 255, 61];    // --volt

const MARGIN = 68;
const GAP = 44;
const SQUARE = Math.round((W - MARGIN * 2 - GAP) / 2);
const cells = [
  { x: MARGIN, y: MARGIN, color: INK },
  { x: MARGIN + SQUARE + GAP, y: MARGIN, color: INK },
  { x: MARGIN, y: MARGIN + SQUARE + GAP, color: INK },
  { x: MARGIN + SQUARE + GAP, y: MARGIN + SQUARE + GAP, color: VOLT }
];

for (let y = 0; y < H; y++) {
  const rowStart = y * (W * 4 + 1);
  raw[rowStart] = 0;
  for (let x = 0; x < W; x++) {
    let color = BG;
    for (const cell of cells) {
      if (x >= cell.x && x < cell.x + SQUARE && y >= cell.y && y < cell.y + SQUARE) {
        color = cell.color;
        break;
      }
    }
    const offset = rowStart + 1 + x * 4;
    raw[offset] = color[0];
    raw[offset + 1] = color[1];
    raw[offset + 2] = color[2];
    raw[offset + 3] = 255;
  }
}

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
  }
  return (~crc) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([length, name, data, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 6;  // RGBA

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0))
]);

const targets = [
  path.join(__dirname, 'icon.png'),
  path.join(__dirname, '..', 'src', 'icon.png')
];
for (const output of targets) {
  fs.writeFileSync(output, png);
  console.log(`Wrote ${output} (${png.length} bytes)`);
}

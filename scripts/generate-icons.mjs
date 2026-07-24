import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const PURPLE = [0x6d, 0x4f, 0xc2];
const WHITE = [0xff, 0xff, 0xff];

function crcTable() {
  const table = new Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}
const CRC_TABLE = crcTable();

function crc32Buf(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32Buf(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function drawIcon(size) {
  const px = new Uint8Array(size * size * 4);
  const set = (x, y, [r, g, b], a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    px[i] = r;
    px[i + 1] = g;
    px[i + 2] = b;
    px[i + 3] = a;
  };

  const cornerRadius = size * 0.22;
  const inCorner = (x, y) => {
    const cx = Math.min(Math.max(x, cornerRadius), size - 1 - cornerRadius);
    const cy = Math.min(Math.max(y, cornerRadius), size - 1 - cornerRadius);
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy <= cornerRadius * cornerRadius || (x >= cornerRadius && x <= size - 1 - cornerRadius) || (y >= cornerRadius && y <= size - 1 - cornerRadius);
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (inCorner(x, y)) set(x, y, PURPLE);
    }
  }

  // 中央に3x3のドットグリッド(パズル/ゲームを表現)
  const gridMargin = size * 0.28;
  const gridSize = size - gridMargin * 2;
  const cellGap = gridSize * 0.14;
  const cellSize = (gridSize - cellGap * 2) / 3;
  const dotRadius = cellSize * 0.42;

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const centerX = gridMargin + cellSize / 2 + col * (cellSize + cellGap);
      const centerY = gridMargin + cellSize / 2 + row * (cellSize + cellGap);
      const highlight = row === 1 && col === 1;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dx = x - centerX;
          const dy = y - centerY;
          if (dx * dx + dy * dy <= dotRadius * dotRadius) {
            set(x, y, highlight ? PURPLE : WHITE, highlight ? 255 : 235);
          }
        }
      }
    }
  }

  return px;
}

function encodePNG(size) {
  const px = drawIcon(size);
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter type: none
    Buffer.from(px.buffer, y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const idatData = deflateSync(raw, { level: 9 });

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([signature, chunk("IHDR", ihdr), chunk("IDAT", idatData), chunk("IEND", Buffer.alloc(0))]);
  return png;
}

for (const size of [192, 512]) {
  const png = encodePNG(size);
  writeFileSync(new URL(`../public/icons/icon-${size}.png`, import.meta.url), png);
  console.log(`generated icon-${size}.png (${png.length} bytes)`);
}

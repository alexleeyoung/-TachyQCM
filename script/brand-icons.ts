// Builds the raster app icons from the cat badge (`npm run brand:icons`):
// - src/app/favicon.ico: 16, 32 and 48 px, transparent around the badge, light-mode colors
//   (old browsers; modern ones use src/app/icon.svg, which follows the light / dark browser bar)
// - src/app/apple-icon.png: 180 px badge on solid linen (iOS home screen, no transparency)
// Run it again after changing LOGO_MARK in src/components/brand/LogoMark.tsx.
import { writeFileSync } from "node:fs";
import sharp from "sharp";

import { LOGO_MARK } from "../src/components/brand/LogoMark";

const GREEN = "#1f7a5c";
const LINEN = "#f5f3ee";

function badgeSvg(size: number, { background, padding }: { background?: string; padding: number }): Buffer {
  const scale = (32 - 2 * padding) / 32;
  const bg = background ? `<rect width="32" height="32" fill="${background}"/>` : "";
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">${bg}` +
      `<g transform="translate(${padding} ${padding}) scale(${scale})">` +
      `<path d="${LOGO_MARK.head}" fill="${GREEN}"/>` +
      `<g fill="none" stroke="${LINEN}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">` +
      `<path d="${LOGO_MARK.t}"/><path d="${LOGO_MARK.q}"/><path d="${LOGO_MARK.tail}" stroke-width="1.7"/>` +
      `</g></g></svg>`,
  );
}

async function png(size: number, options: { background?: string; padding: number }): Promise<Buffer> {
  return sharp(badgeSvg(size, options), { density: 72 * (size / 32) }).resize(size, size).png().toBuffer();
}

/** ICO file holding PNG images (supported by every browser that still reads favicon.ico). */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

async function main() {
  const sizes = [16, 32, 48];
  const images = await Promise.all(sizes.map(async (size) => ({ size, data: await png(size, { padding: 0 }) })));
  writeFileSync("src/app/favicon.ico", ico(images));
  const apple = await sharp(await png(180, { background: LINEN, padding: 4 })).flatten({ background: LINEN }).removeAlpha().png().toBuffer();
  writeFileSync("src/app/apple-icon.png", apple);
  console.log("favicon.ico (16, 32, 48) and apple-icon.png (180) written");
}

void main();

#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

const ROLES = ['idle', 'comment', 'first', 'gift', 'member', 'raid'];

const HELP = `Build a OneComme (わんコメ) template that plays a .ssab's animations as stream effects.

Usage:
  node examples/onecomme/build.mjs ssab=<file.ssab> [rename=<role>:<animation>,...] [name=<template>]
                                   [author=<you>] [out=<dir>] [player=<ss-player.element.min.js>]
                                   [wasm=<ssruntime_bg.wasm>]

  ssab     an .ssab converted with its textures embedded (--embedded)
  rename   play <animation> for <role> when the pack does not use the role names
           (roles: ${ROLES.join(', ')}; gift_1 to gift_7 for a gift's tier; idle_<role>
           for the idle character acting an event out, idle_gift_7 for instance)
  name     the template's name and folder in OneComme (default: the .ssab's name)
  author   the author OneComme shows for the template
  out      where the template goes (default: examples/onecomme/out)
  player   the element bundle of @spritestudio/ssplayer-webgl
           (default: packages/ssplayer-webgl/dist/browser/ss-player.element.min.js)
  wasm     the runtime it was built against
           (default: packages/ssplayer-core/wasm/ssruntime_bg.wasm)

Writes <out>/<name>/ and <out>/<name>.zip, which OneComme takes by drag and drop.
`;

function fail(message, code = 1) {
  process.stderr.write(`build.mjs: ${message}\n`);
  process.exit(code);
}

const opts = {
  rename: '',
  name: '',
  author: '',
  out: path.join(HERE, 'out'),
  player: path.join(ROOT, 'packages/ssplayer-webgl/dist/browser/ss-player.element.min.js'),
  wasm: path.join(ROOT, 'packages/ssplayer-core/wasm/ssruntime_bg.wasm'),
};
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  process.stdout.write(HELP);
  process.exit(0);
}
for (const arg of args) {
  const eq = arg.indexOf('=');
  const key = eq > 0 ? arg.slice(0, eq) : '';
  if (!['ssab', ...Object.keys(opts)].includes(key)) fail(`unknown argument "${arg}" (see --help)`, 2);
  opts[key] = arg.slice(eq + 1);
}
if (!opts.ssab) fail('ssab=<file.ssab> is required (see --help)', 2);

const animations = {};
for (const pair of opts.rename.split(',').filter(Boolean)) {
  const [role, animation] = pair.split(':');
  if (!animation || !/^(idle|(idle_)?(comment|first|gift(_[1-7])?|member|raid))$/.test(role)) {
    fail(`rename takes <role>:<animation>, got "${pair}" (see --help)`, 2);
  }
  animations[role] = animation;
}

function read(file, hint) {
  if (!fs.existsSync(file)) fail(`${file} not found${hint ? ` — ${hint}` : ''}`);
  return fs.readFileSync(file);
}
const built = 'build the packages first: pnpm run build:wasm && pnpm run build';
const name = opts.name || path.basename(opts.ssab, path.extname(opts.ssab));
const config = `window.SS_EFFECTS = ${JSON.stringify({ ssab: './effects.ssab', animations }, null, 2)};\n`;
const manifest = { name, author: opts.author, description: 'SpriteStudio animations as stream effects' };
const files = [
  ['template.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`)],
  ['index.html', read(path.join(HERE, 'template/index.html'))],
  ['effects.js', read(path.join(HERE, 'template/effects.js'))],
  ['config.js', Buffer.from(config)],
  ['effects.ssab', read(opts.ssab)],
  ['ss-player.element.min.js', read(opts.player, built)],
  ['ssruntime_bg.wasm', read(opts.wasm, built)],
  ['LICENSE.ssplayer.md', read(path.join(ROOT, 'packages/ssplayer-webgl/LICENSE.md'))],
  ['THIRD-PARTY-LICENSES.ssruntime.md', read(path.join(ROOT, 'packages/ssplayer-core/wasm/THIRD-PARTY-LICENSES.ssruntime.md'))],
];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(entries) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [entryName, data] of entries) {
    const nameBytes = Buffer.from(entryName);
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // names are UTF-8
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0x21, 12); // 1980-01-01, so the same input gives the same ZIP
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt16LE(0x21, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, packed);
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + packed.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

const dir = path.join(opts.out, name);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
for (const [file, data] of files) fs.writeFileSync(path.join(dir, file), data);
const archive = zip(files.map(([file, data]) => [`${name}/${file}`, data]));
const zipPath = path.join(opts.out, `${name}.zip`);
fs.writeFileSync(zipPath, archive);

const kb = (n) => `${(n / 1000).toFixed(1)} KB`;
process.stdout.write(`${path.relative(process.cwd(), dir)}/  ${files.length} files\n`);
process.stdout.write(`${path.relative(process.cwd(), zipPath)}  ${kb(archive.length)}\n`);

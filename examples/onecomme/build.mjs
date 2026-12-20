#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

const ROLES = ['idle', 'comment', 'first', 'gift', 'member', 'raid'];

const HELP = `Build a OneComme (わんコメ) template that plays an animation pack as stream effects.

Usage:
  node examples/onecomme/build.mjs sspj=<project.sspj> [pack=<name>] [version=<x.y.z>] [options]
  node examples/onecomme/build.mjs ssab=<file.ssab> [version=<x.y.z>] [options]

  sspj     a SpriteStudio project; it is converted with its textures embedded
  pack     which of the project's animation packs (.ssae) to play, when it has several
  ssab     an .ssab converted with its textures embedded (--embedded), instead of sspj
  version  the template's version: in the ZIP's name, template.json and the ?debug log

Options:
  rename   play <animation> for <role> when the pack does not use the role names
           (roles: ${ROLES.join(', ')}; gift_1 to gift_7 for a gift's tier; idle_<role>
           for the idle character acting an event out, idle_gift_7 for instance)
  name     the template's name and folder in OneComme (default: the pack's name)
  author   the author OneComme shows for the template
  thumb    the picture OneComme shows for the template in its list: .png, .jpg, .jpeg or .gif
           (default: examples/onecomme/template/thumb.jpg, the SpriteStudio mark, for trying out only)
  out      where the template goes (default: examples/onecomme/out)
  player   the element bundle of @spritestudio/ssplayer-webgl
           (default: packages/ssplayer-webgl/dist/browser/ss-player.element.min.js)
  wasm     the runtime it was built against
           (default: packages/ssplayer-core/wasm/ssruntime_bg.wasm)

Writes <out>/<name>/ and <out>/<name>-<version>.zip (<name>.zip without a version), which OneComme
takes by drag and drop. The folder inside the ZIP carries no version, so the folder OBS points at
keeps its name from version to version.
`;

function fail(message, code = 1) {
  process.stderr.write(`build.mjs: ${message}\n`);
  process.exit(code);
}

const opts = {
  sspj: '',
  pack: '',
  ssab: '',
  version: '',
  thumb: '',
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
  if (!Object.keys(opts).includes(key)) fail(`unknown argument "${arg}" (see --help)`, 2);
  opts[key] = arg.slice(eq + 1);
}
if (!opts.sspj === !opts.ssab) fail('give one of sspj=<project.sspj> and ssab=<file.ssab> (see --help)', 2);
if (opts.pack && !opts.sspj) fail('pack= picks a pack of sspj=; an .ssab is one pack already', 2);
if (opts.version && !/^[0-9A-Za-z][0-9A-Za-z.+-]*$/.test(opts.version)) {
  fail(`version takes letters, digits, ".", "+" and "-", got "${opts.version}"`, 2);
}

const thumb = opts.thumb || path.join(HERE, 'template/thumb.jpg');
const thumbExt = path.extname(thumb).toLowerCase();
if (!['.png', '.jpg', '.jpeg', '.gif'].includes(thumbExt)) {
  fail(`thumb takes a .png, .jpg, .jpeg or .gif, which OneComme looks for as thumb.<ext>; got "${opts.thumb}"`, 2);
}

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
const built = 'build the packages first: pnpm run download:wasm && pnpm run build';

// The project's directory, every file in it but other projects, converted with textures embedded.
async function convert(sspj) {
  const sspjPath = path.resolve(sspj);
  read(sspjPath);
  const root = path.dirname(sspjPath);
  const files = new Map();
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (file === sspjPath || !entry.name.toLowerCase().endsWith('.sspj')) {
        files.set(path.relative(root, file).split(path.sep).join('/'), new Uint8Array(fs.readFileSync(file)));
      }
    }
  })(root);

  const core = await import('@spritestudio/ssconverter-core').catch(() => fail(`@spritestudio/ssconverter-core is not built — ${built}`));
  const wasmFile = fileURLToPath(import.meta.resolve('@spritestudio/ssconverter-core/wasm/ssconverter_bg.wasm'));
  await core.init(read(wasmFile, built));
  let result;
  try {
    result = core.convertProject(files, { embedded: true });
  } catch (e) {
    fail(`converting ${sspj}: ${e instanceof Error ? e.message : e}`);
  }
  const packs = new Map();
  for (const [file, bytes] of result.output) {
    if (file.endsWith('.ssab')) packs.set(path.basename(file, '.ssab'), Buffer.from(bytes));
  }
  result.free();

  const list = [...packs.keys()].join(', ');
  if (opts.pack && !packs.has(opts.pack)) fail(`the project has no pack "${opts.pack}"; it has ${list}`, 2);
  if (!opts.pack && packs.size > 1) fail(`the project has ${packs.size} packs; pick one with pack=<name>: ${list}`, 2);
  const pack = opts.pack || [...packs.keys()][0];
  return { pack, ssab: packs.get(pack) };
}

// The version of the player bundle, from the package.json it was published or built in.
function playerVersion(file) {
  for (let dir = path.dirname(path.resolve(file)); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const manifest = path.join(dir, 'package.json');
    if (fs.existsSync(manifest)) {
      const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
      if (pkg.name === '@spritestudio/ssplayer-webgl') return pkg.version;
    }
  }
  return undefined;
}

const { pack, ssab } = opts.sspj
  ? await convert(opts.sspj)
  : { pack: path.basename(opts.ssab, path.extname(opts.ssab)), ssab: read(opts.ssab) };
const name = opts.name || pack;
const version = opts.version || undefined;
const config = { ssab: './effects.ssab', animations, version, player: playerVersion(opts.player) };
const manifest = {
  name,
  author: opts.author,
  description: `SpriteStudio animations as stream effects${version ? ` (v${version})` : ''}`,
  version,
};
const files = [
  ['template.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`)],
  ['index.html', read(path.join(HERE, 'template/index.html'))],
  ['effects.js', read(path.join(HERE, 'template/effects.js'))],
  ['config.js', Buffer.from(`window.SS_EFFECTS = ${JSON.stringify(config, null, 2)};\n`)],
  ['effects.ssab', ssab],
  ['ss-player.element.min.js', read(opts.player, built)],
  ['ssruntime_bg.wasm', read(opts.wasm, built)],
  ['LICENSE.ssplayer.md', read(path.join(ROOT, 'packages/ssplayer-webgl/LICENSE.md'))],
  ['THIRD-PARTY-LICENSES.ssruntime.md', read(path.join(ROOT, 'packages/ssplayer-core/wasm/THIRD-PARTY-LICENSES.ssruntime.md'))],
];
files.push([`thumb${thumbExt}`, read(thumb)]);

const dir = path.join(opts.out, name);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
for (const [file, data] of files) fs.writeFileSync(path.join(dir, file), data);
const archive = zipSync({ [name]: Object.fromEntries(files) }, { level: 9, mtime: new Date(1980, 0, 1) });
const zipPath = path.join(opts.out, version ? `${name}-${version}.zip` : `${name}.zip`);
fs.writeFileSync(zipPath, archive);

const kb = (n) => `${(n / 1000).toFixed(1)} KB`;
process.stdout.write(`${path.relative(process.cwd(), dir)}/  ${files.length} files\n`);
process.stdout.write(`${path.relative(process.cwd(), zipPath)}  ${kb(archive.length)}\n`);
if (!opts.thumb) {
  process.stdout.write('thumb: the SpriteStudio mark, for trying out only; give thumb=<your picture> to what you distribute\n');
}

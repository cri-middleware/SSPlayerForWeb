---
description: Converting a .sspj into the .ssab the player plays, with the browser tool, the desktop GUI, the CLI or the library, and how textures are resolved.
---

# Preparing assets (.sspj → .ssab)

The player does not play SpriteStudio's `.sspj` directly; it plays **`.ssab`**, a
parse-free runtime binary. A converter reads the `.sspj` and the files it references — its animation packs (`.ssae`),
effects (`.ssee`), sequences (`.ssqe`) and cellmaps (`.ssce`) — and produces one `.ssab` per
animation pack plus, when needed, `.ssqb` (sequences). Who runs the converter depends on where the animation plays:

```mermaid
---
config:
  flowchart:
    wrappingWidth: 400
---
flowchart LR
    sspj[".sspj + images"]
    sspj -->|"SpriteStudio_Source/"| plugin["The plugin converts it<br/>RPG Maker MZ: on test play<br/>TyranoBuilder: when the project opens"]
    sspj --> tools["You convert it<br/>ssconverter-web · SSConverter GUI<br/>ssconverter-cli · ssconverter-core"]
    plugin --> ssab[".ssab + textures"]
    tools --> ssab
```

In RPG Maker MZ and TyranoBuilder you need nothing from this page: the plugin converts inside the
editor — see [RPG Maker MZ](./rmmz.md#_2-convert-your-animation) and
[TyranoBuilder](./tyranobuilder.md#the-auto-importer). Everywhere else you convert it yourself,
with one of three tools — pick by how you work. To convert inside your own app or service, use the
library **`@spritestudio/ssconverter-core`**.

::: tip No `.sspj` of your own yet?
The [official SpriteStudio sample data](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/)
works as-is — that page is only available in Japanese, but the downloads
themselves are language-neutral. [Ringo](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/#ringo)
is a good character sample, and
[Particle](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/#Perticle_sample) is a good one
if you want effects. The downloaded project feeds any of the tools below as-is.
:::

| Tool | Best for | Getting it |
|---|---|---|
| [`ssconverter-web`](#ssconverter-web-browser-tool) | Converting a few projects by hand | Open it in your browser at [/ssconverter/](https://cri-middleware.github.io/SSPlayerForWeb/ssconverter/) |
| [SSConverter GUI](#ssconvertergui-desktop-gui-tool) | A simple desktop GUI | Download a binary from [Releases](https://github.com/cri-middleware/SSConverterGUI/releases) |
| [`ssconverter-cli`](#ssconverter-cli-cli-ci-for-developers) | CI / batch / reproducibility | Download a binary from the [table in its README](https://github.com/cri-middleware/SpriteStudio-SDK/blob/HEAD/cli/README.md#prebuilt-binaries-recommended) |
| [`@spritestudio/ssconverter-core`](#ssconverter-core-library-embedding-in-your-own-app) | Embedding conversion in your own app/service | `npm i @spritestudio/ssconverter-core` |


## ssconverter-web (browser tool)

A tool that converts a `.sspj` project in the browser and downloads the result as a
**ZIP**. It runs the WASM build of the converter directly in the browser.

It is hosted beside these docs at
[/ssconverter/](https://cri-middleware.github.io/SSPlayerForWeb/ssconverter/), so there is
nothing to install.

::: info Dropping a folder
Dropping a folder onto the drop zone uses the **File System Access API**, so it needs a
**Chromium-based browser (Chrome / Edge, etc.)**. In other browsers, pick the folder with
`Browse...`.
:::

### Steps

1. Open [the converter](https://cri-middleware.github.io/SSPlayerForWeb/ssconverter/).
2. Drag and drop a **project folder** onto the drop zone, or pick one with `Browse...`.
   - The folder must contain **exactly one** `.sspj` (zero or multiple is an error).
   - Hidden files such as `.DS_Store` are ignored.
3. Check **Embedded Assets** if needed (embed textures and sounds into the `.ssab`; see below).
4. Press **⚡ Convert & Download** to convert and auto-download the ZIP.

WASM initialization and conversion progress show up in the status badge, with details
in the log pane (which also reports the converter version and ssab schema version).

### Output (inside the ZIP)

| Mode | ZIP name | Root folder | Contents |
|---|---|---|---|
| Normal | `<name>_<timestamp>.zip` | `<name>/` | `.ssab` (+ `.ssqb`) + referenced textures and sounds |
| Embedded | `<name>_emb_<timestamp>.zip` | `<name>_emb/` | textures and sounds embedded in the `.ssab` (no separate files) |

Extract the downloaded ZIP and place the `.ssab` (and, in Normal mode, its textures and sounds)
where you serve them ([Placement and texture resolution](#placement-and-texture-resolution)).

## SSConverter GUI (desktop GUI tool) {#ssconvertergui-desktop-gui-tool}

A desktop GUI tool for converting `.sspj` to `.ssab`. Download the binary for your OS
from **[SSConverter GUI Releases](https://github.com/cri-middleware/SSConverterGUI/releases)** and run it.

## ssconverter-cli (CLI / CI, for developers)

A **native build-time CLI** distributed by the SpriteStudio-SDK (a wrapper around
`libssconverter`, using the same conversion pipeline as the SDK's release artifacts).
It fits CI, batch conversion, and cases that need reproducibility.

### Getting it

Download the Windows / macOS / Linux build from the
**[table in the `ssconverter-cli` README](https://github.com/cri-middleware/SpriteStudio-SDK/blob/HEAD/cli/README.md#prebuilt-binaries-recommended)**.
No build environment required.

### Single mode (one project)

You can set the output directory with `-o`. The files then go straight into that directory, with no
`<name>/` folder around them.

```bash
# Convert (with an output directory)
ssconverter-cli project.sspj -o ./public/assets

# Embed referenced assets (images, etc.) into the .ssab
ssconverter-cli project.sspj --embedded
```

| Option | Description |
|---|---|
| `-o`, `--out-dir <dir>` | Output directory (Single mode only) |
| `-e`, `--embedded` | Embed referenced assets into the `.ssab` |
| `--json` | Print one JSON object with what each project wrote or why it failed, instead of the progress log |
| `-h`, `--help` | Show help |
| `-V`, `--version` | Show the version |

### Batch mode (multiple / whole directory)

Pass multiple file paths, or a directory containing `.sspj` files (recursive). A directory with
only one `.sspj` in it is converted in Single mode.
**In this mode `--out-dir` is ignored**, and each output is written next to its source
as `<name>/`.

```bash
# Multiple files
ssconverter-cli project1.sspj project2.sspj

# Convert every .sspj in a directory (recursive)
ssconverter-cli ./assets/projects ./extra_assets
```

### Output

| Mode | Output directory (without `-o`) | Contents |
|---|---|---|
| Normal | `<name>/` | `.ssab` (one per animation pack, `.ssae`) + `.ssqb` (when `.ssqe` is referenced) + copies of referenced textures |
| `--embedded` | `<name>_emb/` | Same as above, but referenced assets are embedded in each `.ssab` (no separate texture copies) |

The players here do not read `.ssqb` (sequence playback is not supported), so there is no need to
serve it.

For details, see the SDK's
[ssconverter-cli README](https://github.com/cri-middleware/SpriteStudio-SDK/blob/HEAD/cli/README.md).

## ssconverter-core (library / embedding in your own app)

If, instead of the tools above, you want to **embed conversion itself into your own
JavaScript/TypeScript app or service**, use
**[`@spritestudio/ssconverter-core`](https://github.com/cri-middleware/SSPlayerForWeb/tree/main/packages/ssconverter-core)**,
which provides the conversion engine as an npm library. It wraps the WebAssembly build
of Rust's `libssconverter` with an ergonomic TypeScript API, and this library on its
own is published on npm.

It is **bytes in, bytes out** and depends on neither the file system nor the DOM, so
the same core runs in the browser, Node, a Web Worker, or an edge runtime
(`ssconverter-web`'s browser UI and Node CLI both sit on top of this core).

📂 **[Drop a SpriteStudio project folder and play it](https://cri-middleware.github.io/SSPlayerForWeb/examples/sspj-preview/)**
is this library and a player on one page — `ssplayer-webgl`, or `ssplayer-pixi` on WebGPU or
WebGL, picked from a menu — and its source
([`examples/sspj-preview`](https://github.com/cri-middleware/SSPlayerForWeb/tree/main/examples/sspj-preview))
is a working version of everything below: a folder read in the browser, converted,
and handed straight to a player without a server or a build step.

```bash
npm i @spritestudio/ssconverter-core
```

```ts
import {
  init,
  convertProject,
  locateProject,
  version,
  ssabSchemaVersion,
} from '@spritestudio/ssconverter-core';

// Browser, with Vite: load the bundled wasm by URL (`?url` is Vite's; other bundlers have their own way)
import wasmUrl from '@spritestudio/ssconverter-core/wasm/ssconverter_bg.wasm?url';
await init(wasmUrl);

// Node: read the wasm bytes yourself and pass them in
// import { readFile } from 'node:fs/promises';
// const wasmPath = new URL(
//   import.meta.resolve('@spritestudio/ssconverter-core/wasm/ssconverter_bg.wasm'),
// );
// await init(await readFile(wasmPath));

console.log(`converter ${version()} (ssab v${ssabSchemaVersion()})`);

// Every path inside the project directory (including the .sspj) → its bytes,
// for example read from the File objects of a folder <input>
const files = new Map<string, Uint8Array>();
const { stem } = locateProject(files.keys());
const result = convertProject(files, { embedded: false });

for (const [name, bytes] of result.output) {
  /* write as `${stem}/${name}` */
}
for (const [dest, src] of result.assets) {
  /* copy referenced texture src to dest (non-embedded only) */
}
```

I/O (reading/writing files, zipping, downloading) is the caller's (host's)
responsibility. For the full API, see the
[`ssconverter-core` README](https://github.com/cri-middleware/SSPlayerForWeb/tree/main/packages/ssconverter-core#api).

## Placement and texture resolution

::: info Which file becomes which
The roles of `.sspj` / `.ssae` / `.ssce` / `.ssqe` and how they map to the output are the same for
every Player, so they are documented in the portal —
[Asset Conversion — How a project's files map to the output](https://cri-middleware.github.io/SpriteStudio-Docs/overview/conversion/#how-a-projects-files-map-to-the-output).

Two points matter. **One `.ssae` becomes one `.ssab`**, named after it, and **cell positions are baked from the
`.ssce` into the `.ssab`**. Because of the latter, whenever you add, move or resize cells, or change
the image size, **re-deploy the `.ssab` as well as the image** — serving a new image alone leaves the
old source rectangles in place and the artwork shifts.
:::

- Place the generated `.ssab` and the texture images output alongside it somewhere your web server can serve as the application's static assets.
- Texture images are loaded from the same directory as the `.ssab` (the structure ssconverter emits). Keep them next to the `.ssab`, or in a subdirectory the `.ssab` references — there is no option to point them at an unrelated directory.
- An `.ssab` converted in **Embedded** mode contains its textures and sounds inside the file, so no separate placement is needed. Having everything in a single file makes the asset convenient to manage.

### Caching and replacement

The `.ssab` and its textures are **separate HTTP requests**. A texture's URL is nothing more than
the `.ssab`'s URL directory joined with the path inside the pack — no version query, no hash. Which
of them updates, and when, is therefore **whatever your cache configuration decides**.

This is where the baked-in cell rectangles start to matter. When the atlas layout or the image size
changes, the `.ssab` and the `.png` have to become visible **together**. If one arrives first, new
artwork is drawn against old source rectangles and it shifts. The load succeeds and nothing errors,
so you only notice by looking at the screen.

::: warning Do not fingerprint only one of them
The usual ways in: content-hashing the `.png` filename but not the `.ssab`, or serving the two with
different `Cache-Control` lifetimes. Check that your bundler or CDN is not set up to fingerprint
images alone.
:::

Any of these avoids it:

| Approach | What it means |
|---|---|
| **Version the set** | Change the URL a folder at a time — `/assets/v3/<name>/`. Moving the `.ssab`'s URL moves its textures' URLs with it, so the pair cannot come apart |
| **One cache policy for the folder** | Serve everything under `<name>/` with the same `Cache-Control` |
| **Convert with embedded** | The textures live inside the `.ssab`, so there is one request and the pair cannot come apart. It suits a self-contained asset, though — see below |

::: warning Embedded is the wrong tool for differential delivery
Embedding welds the **large, rarely-changing atlas** into the same file as the **small, frequently-changing
keyframes**. Fixing one frame of an animation re-downloads the atlas with it — exactly backwards from
what a differential update is for.

Sharing stops working too. Embedded textures are deliberately kept out of the shared cache and are
decoded per `SSPlayer` ([Resources and lifecycle](../customize/resources.md)). Five characters using one
atlas cost one download and one GPU texture with separate texture files (Normal mode), and five of each
when embedded.

It is a good fit for a one-off banner, or a single character that shares its atlas with nothing. For
**a set of characters sharing an atlas that you keep updating**, keep the textures as separate files
and version the folder instead.
:::

Note that embedding does not cover other packs. The packs an Instance part plays are still fetched
separately, as `<base URL>/<pack name>.ssab`, so embedding does not reduce the request to one — ship
a parent and its referenced packs as a set. The choice is also made per *texture*, not per pack: any
texture without embedded bytes is still fetched by URL, so in a partly embedded pack everything in
this section still applies to the rest.

Versioning the set also lines up with the runtime caches: both Pixi's `Assets` cache and the WebGL
backend's texture cache are **keyed by URL**, so a changed URL cannot keep handing you the old
texture ([Resources and lifecycle](../customize/resources.md)).

For load-and-play steps, see the [Quick start](../setup/quickstart.md).

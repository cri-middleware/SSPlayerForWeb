---
description: "The ssplayer-tyranobuilder plugin for TyranoBuilder: install, the auto importer, and troubleshooting."
---

# TyranoBuilder

Place **SpriteStudio** animations from TyranoBuilder's component palette, with no scenario
code to write. Drop a SpriteStudio project into a folder in your game and the editor converts
it for you — when the project opens, and again whenever you ask.
Verified on **TyranoBuilder Ver 3.00**. You need a project made in **SpriteStudio 7.6 or later**.

Writing scenarios by hand instead? See [TyranoScript](./tyrano.md), which gives you the same
animations as `[ss_*]` tags.

▶️ **[Live demo](https://cri-middleware.github.io/SSPlayerForWeb/examples/tyranoscript/)** — the
TyranoScript sample scene. There is no separate Builder demo because it is the same runtime:
what the components place is what you see here.

## 1. Install

1. Download
   [`ssplayer.tbp` 7.0.0-beta.2](https://github.com/cri-middleware/SSPlayerForWeb/releases/download/ssplayer-tyranobuilder-v7.0.0-beta.2/ssplayer.tbp);
   other versions are on [GitHub Releases](https://github.com/cri-middleware/SSPlayerForWeb/releases?q=ssplayer-tyranobuilder&expanded=true). It is the only download you need: it already holds the
   TyranoScript plugin (`init.ks`, `main.js`, `ssruntime_bg.wasm`).
2. In TyranoBuilder, open **Project → Plugins**, press **Add New** and pick that file.

   ![TyranoBuilder's Plugins window: SpriteStudio selected in the plugin list, its Import now, Open the source folder and Open the conversion log buttons above the converter's version, and Add New below the list](../assets/tyranobuilder/plugins-window.webp)

   The screenshots on this page are of TyranoBuilder in Japanese.

**Keep the file named `ssplayer.tbp`.** TyranoBuilder finds the plugin by its file name, so
under another name, such as `ssplayer-1.2.0.tbp`, nothing installs. The Release's name tells
you the version.

Nothing else to set up — no plugin tag to write, no runtime to initialise.

## The auto importer

`.sspj` is your editable SpriteStudio project; `.ssab` is the compact runtime file the game
actually plays. This plugin converts the SpriteStudio projects you put in your game's folder
into `.ssab`, inside the editor. Each project becomes a folder holding one `.ssab` per animation
pack — the project's `.ssae` files — with their textures, and the **Animation pack** dropdown of
the components lists the `.ssab` files: Ringo gives `Ringo.ssab` and `Ringo_tyu.ssab`.

Imported packs and packs you copy in by hand land in the same place, and the component
dropdowns list both (see [Bringing in a pack you converted yourself](#bringing-in-a-pack-you-converted-yourself)).

### Basic use

1. Put your SpriteStudio project — the `.sspj` **and the rest of its folder**, since an
   animation is several files — into **`SpriteStudio_Source/`** in your project folder. The
   plugin creates that folder on first run, so it is already there waiting, and **Open the source
   folder** (**Project → Plugins** → **SpriteStudio**) opens it.
2. Open the project in TyranoBuilder. If it is already open, press **Import now**
   (**Project → Plugins** → **SpriteStudio**) instead: the plugin converts on its own only when a
   project opens.
3. A message tells you what was converted. A conversion that fails says why in a dialog.
4. Drag **SpriteStudio: show** from the palette (under **Plugins**) into a scene, choose the
   **Animation pack** and the **Animation**, and preview the scene. Any other SpriteStudio
   component goes after this one, since it finds the animation by the **Player name** *show*
   gave it.

   ![The editor with SpriteStudio: show placed in scene1.ks and selected: the palette's Plugins section lists the SpriteStudio components, and the settings on the right have the Player name ringo, the Animation pack others/ssdata/Ringo/Ringo.ssab and the Animation wait1](../assets/tyranobuilder/show-component.webp)

Each `.sspj` becomes a folder named after it, under `data/others/ssdata/`:

```
SpriteStudio_Source/Ringo/Ringo.sspj   →   data/others/ssdata/Ringo/Ringo.ssab
                                                                 (+ its textures)
```

Subfolders are searched too, so you can group sources however you like; only the file name of
the `.sspj` itself decides the output name.

::: tip No `.sspj` of your own yet?
The [official SpriteStudio sample data](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/)
works as-is — that page is only available in Japanese, but the downloads
themselves are language-neutral. [Ringo](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/#ringo)
is a good character sample, and
[Particle](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/#Perticle_sample) is a good one
if you want effects. The downloaded project goes in `SpriteStudio_Source/` exactly as above.
:::

### Picking up a change

A pass runs **when the project is opened**, and after that only when you ask for one —
nothing converts in the background while the editor is open. After saving in SpriteStudio,
there are two ways back:

| | Where | What it does |
| --- | --- | --- |
| **Reconvert now** | on the **SpriteStudio: show** component that plays the animation | Rebuilds that one pack, whatever its record says |
| **Import now** | **Project → Plugins** → **SpriteStudio** | Converts everything added or edited since the project was opened |

**Reconvert now** is the everyday one. **Import now** is for a project you put in
`SpriteStudio_Source/` *while* the project is open: no component can point at it yet, so this
is where it gets converted.

The same window has **Open the source folder** and **Open the import log**, and shows the
converter build it is running (`converter <version> (ssab v1, ssqb v1)`) — the line to quote
when you report a problem.

### What counts as a change

When the project opens, each project's folder is compared — the **newest modification time
anywhere in it** (`.sspj`, `.ssae`, `.ssce`, textures, all of it) — against what the last
**successful** conversion covered, and only newer sources are converted again. Updating the
plugin rebuilds packs whose sources have not changed, and a missing output folder
(`data/others/ssdata/Ringo/`, say) is rebuilt too.

A reconversion deletes the files the previous one wrote and this one no longer does, so an
animation you remove in SpriteStudio stops appearing in the dropdowns and in your exported
game. Anything you put in the folder yourself stays.

The record is `.ss_import_state.json` at the project root. To force everything to be rebuilt,
delete it (or the output folder) and reopen the project.

### Where the importer puts things

| Path | What it is | In an exported game? |
| --- | --- | --- |
| `SpriteStudio_Source/` | Your `.sspj` projects — the input | No |
| `data/others/ssdata/<name>/` | The converted `.ssab` + textures + sounds | **Yes** — this is what the game plays |
| `.ss_import_state.json` | What the last successful conversion covered, and which `.sspj` each folder came from | No |
| `ss_import_log.txt` | Every conversion, and why anything failed | No |
| `.ss_tools/ssconverter_bg.wasm` | The converter itself, moved out of the plugin folder | No |

An exported game carries everything under `data/`, so the author-time files sit outside it.

### When a conversion fails

A project that fails to convert, or that loses its folder to another project of the same name, is
named in a dialog with the reason. Fix it in SpriteStudio, save, and use **Reconvert now** (or
**Import now**). The projects that did convert are listed in a short notice instead.

The editor has no console, so every line the importer writes lands in **`ss_import_log.txt`**
at your project root, appended across sessions (it is started over once it passes 256 KB):

```
2026-07-29T04:15:02.118Z  --- session start ---
2026-07-29T04:15:02.140Z  sources: /Users/you/TyranoBuilder/mygame/SpriteStudio_Source
2026-07-29T04:15:02.141Z  output:   /Users/you/TyranoBuilder/mygame/data/others/ssdata
2026-07-29T04:15:02.150Z  converter: worker — converter <version> (ssab v1, ssqb v1)
2026-07-29T04:15:02.219Z  converted Ringo: 14 in -> 2 out (+1 textures) in 78ms -> …/ssdata/Ringo
2026-07-29T04:15:02.220Z  first pass: 1 converted, 0 up to date, 0 failed, 0 dropped
```

When the `converter:` line says `inline`, the editor stops responding while a conversion runs;
the reason is on the same line.

It also records the host environment it found at startup, which is the first thing to look at
if the plugin does not seem to be doing anything.

### Bringing in a pack you converted yourself

The **Animation pack** dropdown lists **every `.ssab` anywhere under `data/`**, with the
imported ones first and the rest alphabetically.

A pack you converted with [`ssconverter-web`, SSConverter GUI or `ssconverter-cli`](./assets.md)
and copied in by hand shows up like any other — put it wherever suits your project (next to a
scene's images, for instance). The **Animation** dropdown is read out of the `.ssab` itself, so
it is accurate for those packs too.

Only what lives under `SpriteStudio_Source/` is kept in sync automatically. **Reconvert now**
still works on a pack you copied *out of* `data/others/ssdata/`, and rebuilds it where it now
lies rather than back where it was generated; a pack converted somewhere else entirely has no
project here to rebuild it from, and the plugin says so.

With `ssconverter-cli`, write the pack straight into a folder under `data/`:

```bash
ssconverter-cli path/to/Ringo/Ringo.sspj -o mygame/data/others/ringo
```

The run exits with a non-zero status when the project fails to convert, and says why on stderr.
A project you convert this way does not go in `SpriteStudio_Source/` as well: the importer
converts every project there into `data/others/ssdata/<name>/`, and the dropdown would list both.

### Current limits

- **The folders are fixed.** `SpriteStudio_Source/` and `data/others/ssdata/` are not
  configurable.
- **Textures are copied, not embedded.** Each pack ships its images as sibling files next to
  the `.ssab`. Keep them together if you move a pack by hand.
- **Sounds play from the same folder as the `.ssab`.** Converting copies the project's sounds along
  with it, so nothing has to go in `data/sound/`. **mp3** is the format to prefer, as every major
  browser plays it.
- **Only `.sspj` files are picked up.** Anything else in `SpriteStudio_Source/` is ignored
  (it is still read as part of a project's folder when deciding whether that project changed).

## The components

The components — what each does and the fields it has — are on
[TyranoBuilder components](./tyranobuilder-components.md).

## Troubleshooting

A conversion that fails says why in a dialog, and `ss_import_log.txt` at your project root has
the rest — see [When a conversion fails](#when-a-conversion-fails).

While you preview, a component that cannot do its job — a name no *show* created, an animation
the pack no longer has — says why in a dialog naming the scene file and line. An exported game
never shows it: the export turns the engine's debug switch off.

- **The animation is not in the dropdown** — check the `.sspj` is inside `SpriteStudio_Source/`
  together with the rest of its folder, and look for a `FAILED` line in the log.
- **The palette has no SpriteStudio components** — the plugin did not load. Re-add the `.tbp`,
  and check you are not over the Standard edition's two-plugin limit.
- **It converted, but nothing shows in the game** — make sure *show* comes before the
  components that refer to it, and that the layer is one your game uses.
- **One of two projects is never converted** — two `.sspj` of the same file name convert into
  the same `data/others/ssdata/<name>/`, so only the first one found is converted and the
  plugin names both. Rename one of them.
- **A change in SpriteStudio was not picked up** — nothing runs on its own after the project is
  opened. Use **Reconvert now** on the component, or **Import now** in the Plugins window for a
  project that has no component yet; if neither takes, delete `.ss_import_state.json` and reopen
  the project.


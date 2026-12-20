# OneComme template (stream effects)

Builds a template for [OneComme (わんコメ)](https://onecomme.com/), the comment viewer, that plays a
`.ssab`'s animations as stream effects in OBS when comments, gifts, memberships and raids come in. A
creator sets up the effects by naming animations in SpriteStudio; the template needs no code.

## Name the animations

An event can answer with two kinds of animation, or both:

- **An effect over the stream**, named after the event (`gift`). It plays once in a layer of its own
  and goes away. Effects that arrive together play together, up to four at a time; the rest wait.
- **The idle character acting it out**, named `idle_` and the event (`idle_gift`). The `idle` loop
  crossfades into it, and back to the loop when it ends. These take turns: up to three wait, and a
  newer one pushes out the oldest.

| Event | Effect | Idle character |
|---|---|---|
| Always | — | `idle`, in a loop |
| A comment | `comment` | `idle_comment` |
| A viewer's first comment | `first`, else `comment` | `idle_first`, else `idle_comment` |
| A paid gift: a Super Chat, Bits and the like | `gift_1` … `gift_7` by OneComme's color tier (1 blue … 7 red), else `gift` | `idle_gift_1` … `idle_gift_7`, else `idle_gift` |
| A new or renewed membership, a subscription, or gifted ones | `member` | `idle_member` |
| A raid | `raid` | `idle_raid` |

An event plays nothing for the names the pack does not have, and the `idle_` ones need `idle`. Every
animation is fitted to the whole browser source, so make them the size of the stream, 1920×1080 for a
1080p stream.

## Build it

From the repository root:

```bash
pnpm install                               # fflate, which writes the ZIP
pnpm run download:wasm && pnpm run build   # the converter, and the player and runtime the template ships
node examples/onecomme/build.mjs sspj=path/to/effects.sspj version=1.0.0
```

It converts the project with its textures embedded, and writes `examples/onecomme/out/<name>/` and
`examples/onecomme/out/<name>-1.0.0.zip`, `<name>` being the pack's.

- **A project with several animation packs** (`.ssae`) converts to one `.ssab` each; `pack=<name>`
  picks the one to play, and without it the script lists them.
- **`version=`** goes into the ZIP's name, `template.json` and the `?debug` log. The folder inside the
  ZIP has none, so the folder OBS points at keeps its name from version to version.
- **`thumb=`** sets the picture OneComme shows for the template in its list: a `.png`, `.jpg`,
  `.jpeg` or `.gif`, which goes in as `thumb.<ext>`. Without it the template gets
  `template/thumb.jpg`, which carries the SpriteStudio mark. That picture is for trying a template out:
  a template you distribute takes your own, or it can pass for an official one.
- **An `.ssab` you converted yourself** goes in with `ssab=` instead of `sspj=`. It needs its textures
  embedded: the **Embedded** option of the converters in
  [Preparing assets](https://cri-middleware.github.io/SSPlayerForWeb/usage/assets), `--embedded` on
  the command line.
- **`rename=<role>:<animation>,...`** plays other animations for the roles above, for a pack named
  otherwise. The sample project Ringo, its character acting events out:

```bash
node examples/onecomme/build.mjs sspj=SpriteStudio-SDK/tests/Ringo/Ringo.sspj pack=Ringo rename=idle:wait1,idle_first:run,idle_gift:attack1,idle_member:attack1
```

`node examples/onecomme/build.mjs --help` lists the options.

## Use it

1. Drag the ZIP onto OneComme's template list.
2. Drag the template's link in OneComme into OBS. The template loads OneComme's SDK from OneComme, so
   it plays only when opened from there.
3. Send test comments with OneComme's comment tester. A new membership is the gift type
   **Subscribe**; the **Membership** checkbox sends a comment from a member, which plays `comment`.

To check a pack without OneComme, serve the output folder and open the template with `?demo`: events
fire on a timer. `?debug` logs each event and the animation it picked to the console. Opened as a
file, the browser blocks the runtime and the `.ssab` from loading.

```bash
npx serve examples/onecomme/out   # then open http://localhost:3000/<name>/?demo
```

## Distribute it

OneComme lets creators sell or give away their own templates; its
[creator guidelines](https://onecomme.com/docs/developer/guidelines) set the conditions, among them
telling the template's users how to credit OneComme. The ZIP carries the player's license,
`LICENSE.ssplayer.md`, and the runtime's third-party licenses; keep them in what you distribute.

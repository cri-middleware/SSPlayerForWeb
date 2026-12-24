---
description: "The ssplayer-tyranoscript plugin for TyranoScript: install, convert, a first scene, movement and effects, save and load, and audio."
---

# TyranoScript

Show and play **SpriteStudio** (`.ssab`) animations inside a **TyranoScript** visual novel by
writing `[ss_*]` tags in your scenario — no coding required. The animations sit on Tyrano's
layers alongside characters, backgrounds and messages, and Tyrano's own `[anim]` / `[kanim]`
move them too. Projects made in TyranoStudio use it the same way.

▶️ **[Live demo](https://cri-middleware.github.io/SSPlayerForWeb/examples/tyranoscript/)** — a
visual-novel scene driven entirely by `[ss_*]` tags.

::: tip Building in TyranoBuilder?
See [TyranoBuilder](./tyranobuilder.md) instead. It is the same runtime, reached from the
component palette rather than by writing tags, and it converts your `.sspj` for you. The tag
reference on this page still applies — the components write these tags.
:::

## Requirements

| | |
| --- | --- |
| TyranoScript | Verified on **V6**: **Ver603b**, and **Ver602c**, the build TyranoStudio 6.03 creates new projects with. Only automatic save restore needs **V515 or later** |
| Browser | **WebGL1** (WebGL2 is used when available) and **WebAssembly SIMD**: Chrome / Edge 91+, Firefox 89+, Safari 16.4+ |
| SpriteStudio | Projects made in **SpriteStudio 7.6 or later** |

On **V515 or later**, loading a save brings the players back by itself. On **V514 and earlier**,
write `[ss_restore]` into `data/scenario/make.ks` for that (see "6. Save / load & lifecycle"). No
other tag is affected.

## 1. Install

1. Download
   [`ssplayer-tyranoscript-plugin-7.0.0-beta.2.zip`](https://github.com/cri-middleware/SSPlayerForWeb/releases/download/ssplayer-tyranoscript-v7.0.0-beta.2/ssplayer-tyranoscript-plugin-7.0.0-beta.2.zip);
   other versions are on [GitHub Releases](https://github.com/cri-middleware/SSPlayerForWeb/releases?q=ssplayer-tyranoscript&expanded=true). Unzip it — it contains an `ssplayer/` folder holding
   `init.ks` (the loader), `main.js` (the plugin), `ssruntime_bg.wasm` (the runtime), and
   `readme.txt` (the version and a quick start, in Japanese).
2. Copy that `ssplayer/` folder into your Tyrano project at `data/others/plugin/`.
3. Load it from your scenario with `[plugin name="ssplayer"]`.

```
data/others/plugin/ssplayer/
├── init.ks
├── main.js
├── ssruntime_bg.wasm
└── readme.txt
```

**The location and the folder name are fixed.** `[plugin name="x"]` is TyranoScript
shorthand for `[call storage="../others/plugin/x/init.ks"]`, so the plugin has to sit at
exactly `data/others/plugin/ssplayer/`; renamed or moved, `[plugin name="ssplayer"]` finds
nothing. The paths inside `init.ks` are written against that location too.

## 2. Convert your animation (.sspj → .ssab)

`.sspj` is your editable SpriteStudio project; `.ssab` is the compact runtime file the
plugin actually plays. Convert it with one of the tools in [Preparing assets](./assets.md) —
[ssconverter-web](https://cri-middleware.github.io/SSPlayerForWeb/ssconverter/) runs in the browser
with nothing to install — and put what it gives you under `data/others/ssdata/`, one folder per
project. The ZIP from ssconverter-web already holds that folder, named after the project, so
extracting it there is all it takes.

```
data/others/ssdata/
└── Ringo/
    ├── Ringo.ssab
    └── Ringo.png
```

Each `.ssab` is named after its animation file (`.ssae`). `[ss_new]`'s `storage=` is a path from
`data/` — here, `storage="others/ssdata/Ringo/Ringo.ssab"`.

::: tip No `.sspj` of your own yet?
The [official SpriteStudio sample data](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/)
works as-is — that page is only available in Japanese, but the downloads
themselves are language-neutral. [Ringo](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/#ringo)
is a good character sample, and
[Particle](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/#Perticle_sample) is a good one
if you want effects. The downloaded project converts exactly as above.
:::

## 3. Quick start

A minimal scenario that shows one looping character. Load the plugin once, by adding this line
to your project's `data/scenario/first.ks`, which runs before anything else — above the line that
moves on to the title or the first scene:

```
[plugin name="ssplayer"]
```

Then show a character in a scenario, for example in `data/scenario/scene1.ks` of a new project:

```
[ss_new name="chr" storage="others/ssdata/Ringo/Ringo.ssab" layer="0" x="640" y="480" loop="true"]
[ss_play name="chr"]
```

- `[plugin]` loads the plugin and starts the animation runtime. It is the only setup:
  no `[ss_init]`, and nothing to add to `make.ks`.
- `x="640" y="480"` is a point on the default 1280 × 720 stage; the animation's origin, the point
  it was authored around, lands there.
- `[ss_new]` creates a named player, loads its `.ssab`, drops it on a layer, and plays.
- `[ss_play]` plays or switches an animation on an existing player.

One `.ssab` can hold several animations — Ringo's include `wait1`, `walk`, `jump` and `joy`;
`anime=` picks one by name, and an empty one picks the first:

```
; switch animation (same .ssab, no reload)
[ss_play name="chr" anime="joy"]
; play once, hold the scenario until it ends, then go back to the idle loop
[ss_play name="chr" anime="jump" loop="false"]
[ss_wait name="chr"]
[ss_play name="chr" anime="wait1" loop="true"]
```

A comment needs a line of its own: TyranoScript shows text written after a tag on the same line
as dialogue.

The same without stopping the scenario is a `next=` — see
[Chaining animations](./tyrano-tags.md#chaining-animations). A runnable minimal project lives at
`examples/tyranoscript-example`; its commented
[`first.ks`](https://github.com/cri-middleware/SSPlayerForWeb/blob/main/examples/tyranoscript-example/data/scenario/first.ks)
works through entrances, `[anim]` fades, several layers and save/load.

## 4. Tags

Every `[ss_*]` tag, with what it takes and what it does, is on [TyranoScript tags](./tyrano-tags.md):
preloading, chaining, crossfades and tracks, speed and sections, signals, talk animations and part
overrides.

## 5. Movement & effects with `[anim]` / `[kanim]`

Each player is a real element on the layer, tagged with your player name, so Tyrano's
own `[anim]` / `[kanim]` tags drive it directly — just like any character. The element is a
positioning box: the drawing happens on the layer's shared canvas, which follows the element
every frame (see [Resources & lifecycle](../customize/resources.md)):

```
[ss_new name="ringo" storage="others/ssdata/Ringo/Ringo.ssab" layer="0" x="640" y="480"]
; fade out, fade back in, then slide
[anim name="ringo" time="800" opacity="0"]
[anim name="ringo" time="800" opacity="255"]
[anim name="ringo" time="600" left="120" top="0"]
```

`[kanim]` keyframes reach it the same way.

::: warning `[anim]` opacity is 0–255
TyranoScript's `[anim]` **`opacity` is 0–255** (not 0–1): `opacity="1"` is nearly
invisible (≈ 0.4%). **Full opacity is `255`.**
:::

::: warning `scale` and `rotate` do not reach the animation
`[anim]` / `[kanim]` `scale` and `rotate` transform the character's **element**, and every
character this plugin shows on a layer is drawn on that layer's shared canvas rather than inside its own
element. A CSS transform therefore moves and resizes where the character sits without
scaling or rotating what is drawn there.

Use **`[ss_pos]`** (instant) or **`[ss_move]`** (tween), which scale the animation itself
and about its own origin.
:::

**When to use which:**

- **Fades (opacity) / slides / shakes / keyframes** → `[anim]` / `[kanim]`.
- **Position or scale that has to be exact** → `[ss_pos]` (instant) or `[ss_move]` (tween).
  With `[anim]`, `left`/`top` move *relative* to the starting position.

## 6. Save / load & lifecycle

- **Playback keeps running during ordinary text waits** (`[l]` / `[p]`) — that's the
  expected behavior. To freeze animations for a menu or save screen, use
  `[ss_pause_all]` / `[ss_resume_all]`. Off-screen / hidden-tab playback auto-pauses.
- **Save / load**: players are restored on load automatically — there is nothing
  to add to `make.ks` — and resume on the frame the save was taken on, with their
  visibility, stacking order, queued `next=` follow-up, `[ss_chara]` binding, speed,
  direction, section and tracks.
- **Scene changes**: clearing a layer (e.g. `[freeimage]`) or replacing it (`[trans layer=]`)
  releases the players on it automatically, whatever did it. `[ss_free]` / `[ss_free_all]` are for
  letting a player go without touching the layer.
- **Skip**: while the game is skipping with `skipEffectIgnore = true` in
  `data/system/Config.tjs` (the default), this plugin's effects are cut the way `[chara_show]`'s
  are. `time=` on `[ss_show]` / `[ss_hide]` / `[ss_fadein]` / `[ss_fadeout]` /
  `[ss_move]` / `[ss_track_fade]` and `transition=` on `[ss_play]` / `[ss_show]` /
  `[ss_track]` / `[ss_chara]` become the engine's skip duration, and `[ss_wait]` does not wait. The
  animations themselves keep playing. `[ss_wait_signal]` still waits, since what follows
  may branch on the signal.

## 7. Audio

SpriteStudio sound events play through TyranoScript's own sound playback, at the game's SE
volume: the config screen's slider (`[seopt]`) applies, to a sound already playing as well.

**Set `soundsource="ssab"` right after `[plugin]`, and the converted sounds play as they are** — the
files written beside the `.ssab`, or the ones an Embedded `.ssab` contains:

```
[plugin name="ssplayer"]
[ss_init soundsource="ssab"]
```

Without `soundsource=`, a sound is the file in `data/sound/` with the sound's name in SpriteStudio's
sound list: `attack` is `data/sound/attack.mp3`, for example. Use this to keep the files with the
game's other sound effects. `sounddir=` selects another folder.

**Either way, the formats are the ones TyranoScript plays: mp3, ogg, m4a and wav.** **mp3** is the one
to prefer, as every major browser plays it. In `data/sound/` the plugin looks for ogg, mp3, m4a and
wav in that order and uses the first that plays; `[ss_init soundext="mp3"]` has it look for that
format only.

`sevolume=` sets the volume, from 0 to 1, and `audio="false"` turns sound off. `[ss_init]` settings apply to
players created after it.

A sound plays as many times as its key says, and then stops: SpriteStudio audio has no endless
loop. Stopping, pausing or switching the animation leaves a sound that is already playing alone.
`[ss_stop_audio]` stops the sounds a player started, and `[ss_free]` stops them as it releases
the player; neither touches any other sound. `[stopse]` does not reach these sounds.

## Troubleshooting

- **Nothing shows, or an error appears**: make sure `[plugin name="ssplayer"]` runs before
  `[ss_new]` — it is what starts the runtime (messages like
  `call [ss_init] before creating players` mean it has not).
- **The `.ssab` won't load**: `storage=` is relative to `data/`
  (e.g. `others/ssdata/Ringo/Ringo.ssab`); keep the texture PNGs in the same folder as the
  `.ssab`.
- **WASM won't initialize**: check that `ssruntime_bg.wasm` sits next to `main.js` in
  `data/others/plugin/ssplayer/` — `init.ks` loads it from there.
- **`[anim]` leaves it barely visible**: `opacity` is **0–255**, not 0–1.
- **An animation name is rejected**: names are case-sensitive; check them against
  SpriteStudio's animation list. An empty `anime=` picks the first.
- **Characters vanish after loading a save**: on TyranoScript V514 or earlier there is no
  event system for the automatic restore — put `[ss_restore]` in `make.ks`.

## Known limitations

What this plugin does not cover is listed in
[Limitations & Scope](../limitations.md#tyranoscript-tyranobuilder): text and 9-slice parts are not
drawn, and the browser needs WebAssembly SIMD.


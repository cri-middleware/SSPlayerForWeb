---
description: "The playback-control API shared by the WebGL and PixiJS players: loading, play and pause, frame and speed, direction, flip and part lookup."
---

# Basic playback

This page collects the playback-control API shared by `SSPlayer` (both the WebGL and PixiJS v8 backends). Most of the API is common to both. For the minimal load-and-play steps, see the [Quick start](../setup/quickstart.md).

▶️ **[WebGL demo](https://cri-middleware.github.io/SSPlayerForWeb/examples/webgl/)** ·
**[PixiJS demo](https://cri-middleware.github.io/SSPlayerForWeb/examples/pixi/)** — this API on a
running player, one per backend; drop a converted folder (`Ringo/`), or an embedded `.ssab`, onto
either to play your own.

## Loading and selecting an animation

```ts
await player.load(ssabUrl); // textures, instance packs and sounds load from the .ssab's own directory
// or: await player.loadBuffer(ssabBytes, new Map()); // a .ssab already in memory (drag-and-drop, inlined); the Map holds textures by cellmap hash, empty for an embedded .ssab
```

```ts
player.setAnimation(name);  // select an animation (WebGL and PixiJS alike)
player.currentAnimation;       // current animation name
```

Playback settings are properties, not arguments — set `loopCount`, `speedScale` and the rest
(see [Playback control](#playback-control)). They are yours rather than the animation's, so they
hold across a `setAnimation`: a `loopCount` of 3 still means three cycles after a switch.

`setAnimation` is synchronous: `load()` brings in everything the `.ssab` needs — those assets belong to
the pack (the `.ssab`, one animation pack of the SpriteStudio project), not to one animation — so switching is only a runtime reset, with no loading to wait for.

Only the last `load()` counts. One overtaken by another resolves without binding anything, so a page
that switches packs quickly compares `player.internalPlayer.ssabUrl` with the URL it asked for before going on.

Selecting the animation that is already selected does nothing at all — the playhead, section and
overrides stay. To restart it, call `play()`. Only a real switch to another animation resets the
section and `isFinished`.

## Playback control

```ts
player.play();              // start playback (pass a startFrame as an argument)
player.pause();             // pause
player.resume();            // resume
player.stop();              // stop — the playhead stays where it stands (play() rewinds)
```

Independently played Instance and Effect parts move only while the animation plays. A pause, a stop
or the end of the last loop holds them where they are; `resume()` carries them on, and `play()`
starts them over. With [motion blending](../customize/motion-blending.md) that is track 0's end, even
while another track plays on.

To show an animation and start it later, call `pause()` right after `play()`: the start frame is
drawn, and its [events](../customize/events.md) and sounds wait for `resume()`.

## Frame and speed

```ts
player.frameNo;             // current frame, fractional (get / set)
player.speedScale = 1.5;    // playback speed multiplier
player.isPlaying;           // a playback session is live — true even while paused (isPlaying && !isPausing = advancing)
player.isPausing;           // whether playback is paused
player.isFinished;          // whether every configured loop has played — sticky until the next play(), a loopCount write,
                            // or another animation on track 0 (setAnimation / setTrackAnimation / crossfade),
                            // never true on an infinite loop, and NOT raised by stop(), so it tells a run that ended
                            // on its own apart from one you stopped
player.frameRate;                 // frame rate (get / set)
player.totalFrames;         // frames in the current playback range
player.startFrame;          // first frame of the range
player.endFrame;            // last frame of the range
player.loopCount;           // configured loop count (-1 = infinite; 0 asks for the same)
player.currentAnimation;       // the animation currently set up
player.subFrameEnabled;     // sub-frame interpolation (on by default; smooth in slow motion / high-refresh)
```

Turning `subFrameEnabled` off changes what is **drawn** — the renderer shows the
floored frame — and not what `frameNo` reports. The playhead keeps its fraction
either way, so a seek taken with sub-frame off is still exactly where you put it
when you turn it back on.

## Section and direction

```ts
import { WebPlaybackDirection, WebPlaybackStyle } from '@spritestudio/ssplayer-webgl'; // or -pixi

player.setAnimationSection(startFrame, endFrame);      // limit the playback range
player.setPlaybackDirection(WebPlaybackDirection.Backward, WebPlaybackStyle.PingPong);  // Forward | Backward, Normal | PingPong
player.frameSkipEnabled = false;                       // never skip a frame; falls behind the clock under load
```

`startFrame` / `endFrame` / `totalFrames` all follow the section once one is set. Setting one moves the
playhead to its start, or to its end when playing backward, and a paused, stopped or finished player
is drawn there too. It does not play.

Both ends are included, so `setAnimationSection(10, 10)` holds frame 10, and an end outside the
animation (`-1`) is its edge on that side. A section whose end is before its start, both inside the
animation, is refused: `setAnimationSection` returns `false`, says so once in the console, and leaves
the section and the playhead as they were.

The ends can be [labels](https://cri-middleware.github.io/SpriteStudio-Docs/sdk/glossary/#-authoring---spritestudio-side) of the current animation instead, each with an offset in frames:

```ts
player.setAnimation('attack1');
player.setAnimationSectionByLabel('windup', 'hit', 0, -1); // up to the frame before `hit`
```

`windup` and `hit` stand for labels of your own animation; Ringo has none.

`_start` and `_end` name the animation's first and last frame, as they do in SpriteStudio. A label the
animation does not have, or labels and offsets that land on a section `setAnimationSection` refuses,
return `false`, say so once in the console, and leave the section as it was. Like
`setAnimationSection`, it does not play, and switching to another animation wipes it.

## Flip and offset

```ts
player.flipX = true;        // mirror horizontally
player.flipY = true;        // mirror vertically
player.offsetX = 20;        // shift the drawing (animation-local pixels)
player.offsetY = -10;
```

All four change **only what this player draws** — the display object's own transform is untouched.

```ts
// Face the way we are moving.
player.flipX = velocityX < 0;
```

`player.scale.x = -1` (or `setTransform({ scaleX: -1 })` on WebGL) mirrors the artwork just as well.
What differs is **who knows the player was mirrored**.

| | `flipX` | `scale.x = -1` |
|---|---|---|
| The animation's artwork | mirrored | mirrored |
| What `getPartTransform()` returns | **includes the flip** — where the part is actually drawn | does not; the flip lives on the display object |
| The player's `scale` | stays free to mean size | means size *and* facing, so combining it with scaling needs the sign applied by hand |
| Children parented onto the player (an MZ nameplate, …) | **left alone** | mirrored too |

The value of `flipX` is that **things outside the player do not have to know about the flip**: a DOM overlay, a hitbox coordinate, an object in another container, a target from the PixiJS player's `attachToPart(..., { addAsChild: false })` — each of them lands correctly just by reading `getPartTransform()`. With `scale.x = -1` the host has to re-apply the mirror to every one of them.

Conversely, for the PixiJS player's `attachToPart()` with all three axes driven (`scale: true`) **there is no visible difference**: either way the target sits on the mirrored part and the target's own artwork is mirrored with it. Under the default `scale: false` they do differ — `scale.x = -1` still mirrors a child target through the hierarchy, while `flipX` leaves it a 180-degree difference in orientation (see [part tracking](../customize/part-following.md)).

Notes:

- **The offset is applied after the flip** (`p' = S*p + O`), so turning `flipX` on does not send the offset the other way.
- The unit is **animation-local pixels**. It rides under the display object's transform, so scaling the player scales the offset with it. This is not the same as WebGL's `setTransform({ x, y })`, which moves the player itself.
- An instance part's child animation inherits the parent's flip through the hierarchy. There is no need to set it on the child (and doing so has no effect).
- It is included in what `getPartTransform()` reports — see [part tracking](../customize/part-following.md).

TyranoScript and TyranoBuilder have no tags for these, and their plugin does not hand its player to scripts, so they cannot be set there.

## Part lookup

```ts
player.getPartNames();          // all part names, in index order (count = .length)
player.findPartIndex('body');    // name → index (-1 if unknown)
```

To override a part's colour, cell or visibility at run time, see
[Part control (visibility / cell / color)](../customize/part-overrides.md) — that API is
shared by the PixiJS and WebGL players.

---

## Web Components (`<ss-player>`)

The WebGL package also ships a Custom Element (`<ss-player>`) that you can use just by writing it in HTML.

```html
<script type="module">
  import { defineSSPlayerElement } from '@spritestudio/ssplayer-webgl/element';
  defineSSPlayerElement(); // register <ss-player>
</script>

<!-- src: path to the ssab, animation: animation name -->
<ss-player src="/Ringo/Ringo.ssab" animation="run" autoplay speed-scale="1.5" style="width: 640px; height: 480px;"></ss-player>
```

You can also grab the DOM element from JavaScript and call methods such as `play()` / `pause()`.

---
For timeline events (user data / signals / sound) and other advanced work such as costume swapping, see [Customize](../customize/events.md).

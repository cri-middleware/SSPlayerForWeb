---
description: "The SpriteStudio components the TyranoBuilder plugin adds to the palette, what each one does, and the fields it has."
---

# TyranoBuilder components

The SpriteStudio components the TyranoBuilder plugin adds to the palette. Installing the plugin and
bringing your animations in are on [TyranoBuilder](./tyranobuilder.md).

Under **Plugins** in the palette:

| | |
| --- | --- |
| **SpriteStudio: show** | Load an animation and put it on a layer |
| **SpriteStudio: fade in / fade out** | Show or hide one |
| **SpriteStudio: change animation** | Switch to another animation in the same pack |
| **SpriteStudio: pause / resume** | Freeze it where it is, and continue from there |
| **SpriteStudio: stop** | End playback where it is. "Resume" does not continue it; "change animation" plays from the start again |
| **SpriteStudio: stop sound** | Cut the sounds an animation started |
| **SpriteStudio: wait** | Hold the story until the animation finishes |
| **SpriteStudio: wait for signal** | Hold the story until the animation fires a signal, such as the moment an attack lands |
| **SpriteStudio: speed / jump to frame** | Change the playback speed, or move to a frame |
| **SpriteStudio: play a section / direction** | Loop a range of frames; play forwards, backwards or back and forth |
| **SpriteStudio: talk animation** | Play a talk animation while a character's lines are shown |
| **SpriteStudio: part colour / hide part / part image** | Change one part: tint it, hide it, or swap the cell it draws |
| **SpriteStudio: reset parts** | Undo those part changes |
| **SpriteStudio: place / move** | Place it, or slide it over time |
| **SpriteStudio: remove / remove all** | Unload one, or all of them |
| **SpriteStudio: fade out all / fade in all** | All of them at once, for a scene change |
| **SpriteStudio: pause all / resume all** | All of them at once, for a menu screen |
| **SpriteStudio: sound settings** | Only if you want something other than the defaults |

The names follow TyranoBuilder's own language, which it takes from
`<TyranoBuilder>/lang/lang.txt`, so a Japanese editor shows 「SpriteStudio 表示」and so on.

The fields of **SpriteStudio: show**:

| Field | What it sets |
| --- | --- |
| **Player name** | The name the other components find the animation by. Everywhere else it is a dropdown of the names already placed in the scene |
| **Animation pack** | Which `.ssab` to load: every `.ssab` in the project, converted or hand-copied |
| **Animation** | Which animation in it to play, read from the `.ssab` |
| **Layer** | The character layer number, or `base` for the background layer |
| **X** / **Y** | Where the animation's origin — the point it was authored around — lands, in game screen pixels. They start at the middle of the screen |
| **Scale** | `1` is the original size |
| **Loop forever** | Off plays the animation once and holds the last frame |
| **Show immediately** | Off loads it without displaying it, so a later *fade in* is instant |

A few things the other components' fields do that are worth knowing:

- **Then play** hands over to another animation when this one ends — an entrance into an idle
  loop, say. It needs *loop forever* off, because an animation that loops forever never ends.
- **Part**, **Cell map** and **Cell** list what is in that player's pack, and **Part** offers only
  the parts the change applies to: a colour takes normal parts, an image normal and mask parts.
- **Keep until** on *part colour* and *part image* is how long the change wins over the
  animation: *the animation changes* (the default), *the next keyframe* that sets the same thing,
  or *removed* — the only one that survives an animation change, until *reset parts*.

Each component writes the matching `[ss_*]` tag verbatim, so the
[tag reference](./tyrano-tags.md) describes exactly what they do. There is no component for
tracks (`[ss_track]`, `[ss_track_fade]`, `[ss_track_clear]`); those are for TyranoScript scenarios.

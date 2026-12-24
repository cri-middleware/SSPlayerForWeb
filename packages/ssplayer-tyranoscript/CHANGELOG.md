# Changelog

All notable changes to `ssplayer-tyranoscript` are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and the package adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.0.0] - 2026-12-24

### Added
- **`[ss_init soundsource="ssab"]` plays an animation's sounds as the conversion leaves them**, beside
  the `.ssab` or embedded in it. Nothing has to be copied to `data/sound/` or renamed.
- **`data/sound/` takes ogg, mp3, m4a and wav**, the formats TyranoScript plays, looked for in that
  order. Only `.ogg` was found before, unless `soundext=` named another; it still limits the search to
  one format.

### Changed
- **Independently played instances and effects stop when the animation does.** `[ss_pause]` and
  `[ss_pause_all]` hold them with the rest of the character. Before, they ran on through a pause.

### Fixed
- **A character no longer disappears while another layer changes.** Each time the characters on a
  layer were cleared and new ones shown, a WebGL context was left behind. After enough of them the
  browser dropped the oldest context, which could belong to a character still on screen.
- **A character stopped as soon as it is shown keeps its instances and effects.** They were missing
  when `[ss_stop]` came straight after `[ss_new]`.
- **`[ss_section]` on a paused or stopped character moves its instances and effects too.** They stayed
  on the frame it had left.
- **A sound volume above 1 is full volume.** It amplified the sound instead: `sevolume="100"`, written
  as a percentage, played it 100 times too loud.

## [7.0.0-beta.2] - 2026-12-02

### Fixed
- **Two or more characters on one layer no longer log a missing-backdrop warning.** The layer's
  canvas sits over the game, which is their backdrop, as it already was for a single character.

## [7.0.0-beta.1] - 2026-11-18

### Added
- **First release (beta).** Shows and plays SpriteStudio animations in a TyranoScript scenario
  through `[ss_*]` tags.
- **Per-part overrides** through the `[ss_part_*]` tags.
- **One WebGL surface per layer**: a scene's characters share a context and stay under the
  browser's limit on live WebGL contexts.

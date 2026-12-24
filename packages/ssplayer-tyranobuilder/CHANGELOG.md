# Changelog

All notable changes to `ssplayer-tyranobuilder` are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and the package adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.0.0] - 2026-12-24

### Changed
- **The sounds in a SpriteStudio project play with nothing to set up.** The game plays the files the
  importer copies beside each `.ssab`. Before, they had to be put in `data/sound/` as `<name>.ogg`;
  files put there for an animation are no longer used.
- **Independently played instances and effects stop when the animation does.** The pause and pause
  all components hold them with the rest of the character. Before, they ran on through a pause.
- **The converter refuses a project it would draw wrongly.** A pack that uses the per-part Inheritance
  Settings SpriteStudio 6 deprecated, or a text part set as a mask, now fails with an error naming the
  parts. It used to convert and then draw differently from SpriteStudio. For the first, run *Convert
  Deprecated Features To Ver.6 Compatible.* in SpriteStudio; for the second, use a shape, 9-slice or
  Mask part as the mask.

### Fixed
- **A character no longer disappears while another layer changes.** Each time the characters on a
  layer were cleared and new ones shown, a WebGL context was left behind. After enough of them the
  browser dropped the oldest context, which could belong to a character still on screen.
- **A character stopped as soon as it is shown keeps its instances and effects.** They were missing
  when the stop component came straight after the show component.
- **The play a section component moves a paused or stopped character's instances and effects too.**
  They stayed on the frame it had left.
- **A sound volume above 1 is full volume.** It amplified the sound instead: 100 in the sound settings
  component played it 100 times too loud.

## [7.0.0-beta.2] - 2026-12-02

### Fixed
- **Two or more characters on one layer no longer log a missing-backdrop warning.** The layer's
  canvas sits over the game, which is their backdrop, as it already was for a single character.

## [7.0.0-beta.1] - 2026-11-18

### Added
- **First release (beta).** SpriteStudio animations in TyranoBuilder, placed from the component
  palette with no scenario code to write.

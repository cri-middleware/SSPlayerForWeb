# Changelog

All notable changes to `ssplayer-rmmz` are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and the package adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.0.0] - 2026-12-24

### Changed
- **Independently played instances and effects stop when the animation does.** *Pause SS* holds them
  with the rest of the picture. Before, they ran on through a pause.
- **The converter refuses a project it would draw wrongly.** A pack that uses the per-part Inheritance
  Settings SpriteStudio 6 deprecated, or a text part set as a mask, now fails with an error naming the
  parts. It used to convert and then draw differently from SpriteStudio. For the first, run *Convert
  Deprecated Features To Ver.6 Compatible.* in SpriteStudio; for the second, use a shape, 9-slice or
  Mask part as the mask.

## [7.0.0-beta.1] - 2026-11-18

### Added
- **First release (beta).** Plays SpriteStudio animations (`.ssab`) in RPG Maker MZ through
  plugin commands, in Z-order with your characters and pictures.
- **Per-part overrides** as plugin commands: `setSSPartColor`, `setSSPartCell`,
  `setSSPartVisibility` and `clearSSPartOverrides`.

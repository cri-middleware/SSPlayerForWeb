# Changelog

All notable changes to `ssplayer-rmmz` are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and the package adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed
- **Independently played instances and effects stop when the animation does.** *Pause SS* holds them
  with the rest of the picture. Before, they ran on through a pause.

## [7.0.0-beta.1] - 2026-11-18

### Added
- **First release (beta).** Plays SpriteStudio animations (`.ssab`) in RPG Maker MZ through
  plugin commands, in Z-order with your characters and pictures.
- **Per-part overrides** as plugin commands: `setSSPartColor`, `setSSPartCell`,
  `setSSPartVisibility` and `clearSSPartOverrides`.

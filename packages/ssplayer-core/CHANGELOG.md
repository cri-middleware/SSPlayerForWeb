# Changelog

All notable changes to `@spritestudio/ssplayer-core` are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and the package adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.0.0] - 2026-12-24

### Changed
- **Independently played instances and effects stop when the animation does.** They hold while the
  player is paused or stopped, and once track 0 has finished, even if another track plays on.
  `resume()` carries them on, and `play()` starts them over. Before, they ran on through a pause.

### Fixed
- **Instances and effects show before playback starts.** They were missing after `setAnimation()`
  without `play()`, and after a `stop()` straight after `play()`.
- **`SSWebAudioManager` plays the loaded pack's own sounds.** After another pack was loaded, a sound
  name both packs use went on playing the first pack's file.
- **An `OverwriteOnNextKeyframe` override set right after `play()` holds until the next keyframe.** When
  a frame was drawn before the first update, the start frame's own key took the override back.

## [7.0.0-beta.2] - 2026-12-02

### Changed
- **The npm page links the documentation first.** `homepage` points to the API guide on the documentation site, and the README
  puts the docs link on its first screen.

## [7.0.0-beta.1] - 2026-11-18

### Added
- **First release.** The engine-agnostic core of the SpriteStudio player: the SpriteStudio-SDK
  runtime (`libssruntime`) compiled to WebAssembly, plus `DrawBatch` consumption, for building
  your own renderer. The renderer packages re-export it.
- **Per-part runtime overrides**: `setPartColorOverride` / `setPartColorOverrideCorners`,
  `setPartCellOverride`, `setPartVisibilityOverride`, their `clear…` counterparts, and
  `clearAllPartOverrides` — each taking a part **name or index**.
- **Flip and offset**: `flipX` / `flipY` / `offsetX` / `offsetY` mirror or shift what the player
  draws. Part transforms are reported in the mirrored pose, so followers stay pinned across a
  flip.

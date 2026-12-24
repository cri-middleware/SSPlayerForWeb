# Changelog

All notable changes to `@spritestudio/ssplayer-pixi` are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and the package adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.0.0] - 2026-12-24

### Changed
- **Independently played instances and effects stop when the animation does.** They hold while the
  player is paused or stopped, and once track 0 has finished, even if another track plays on.
  `resume()` carries them on, and `play()` starts them over. Before, they ran on through a pause, and
  the paused player redrew on every tick for them.

### Fixed
- **Instances and effects show before playback starts.** They were missing after `setAnimation()`
  without `play()`, and after a `stop()` straight after `play()`.
- **A pack plays its own sounds.** After another pack was loaded, a sound name both packs use went on
  playing the first pack's file.
- **An `OverwriteOnNextKeyframe` override set right after `play()` holds until the next keyframe.** When
  a frame was drawn before the first update, the start frame's own key took the override back.

## [7.0.0-beta.2] - 2026-12-02

### Changed
- **The npm page links the documentation first and says what SpriteStudio is.** `homepage` points to
  the documentation site, and the description and the README introduce SpriteStudio.

### Fixed
- **The API docs no longer say that turning frame skip off needs sub-frame interpolation off too.**

## [7.0.0-beta.1] - 2026-11-18

### Added
- **First release.** The PixiJS v8 renderer (`pixi.js` is a peer dependency). It re-exports
  `@spritestudio/ssplayer-core`, so it is the only package to install.
- The per-part overrides and the flip and offset of `@spritestudio/ssplayer-core`. Flip and offset
  change what the player draws without touching its display object, so its children —
  part-following targets included — stay where they are.

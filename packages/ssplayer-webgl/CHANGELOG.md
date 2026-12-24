# Changelog

All notable changes to `@spritestudio/ssplayer-webgl` are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and the package adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.0.0] - 2026-12-24

### Changed
- **Independently played instances and effects stop when the animation does.** They hold while the
  player is paused or stopped, and once track 0 has finished, even if another track plays on.
  `resume()` carries them on, and `play()` starts them over. Before, they ran on through a pause.

### Fixed
- **Adding and removing animations no longer blanks one that stays.** A `standalone` `<ss-player>`
  taken out of the page, or a destroyed `SSOverlay`, kept its WebGL context. After enough of them
  the browser dropped the oldest context, which could still be on screen. Both now release it.
- **Instances and effects show before playback starts.** They were missing from a `<ss-player>`
  without `autoplay`, after `setAnimation()` without `play()`, and after a `stop()` straight after
  `play()`.
- **A pack plays its own sounds.** After another pack was loaded, a sound name both packs use went on
  playing the first pack's file.
- **An `OverwriteOnNextKeyframe` override set right after `play()` holds until the next keyframe.** When
  a frame was drawn before the first update, the start frame's own key took the override back.

## [7.0.0-beta.2] - 2026-12-02

### Changed
- **The npm page links the documentation first and says what SpriteStudio is.** `homepage` points to
  the documentation site, and the description and the README introduce SpriteStudio. The README's
  quick start shows `<ss-player>` without a bundler.

### Fixed
- **Two `<ss-player>` elements on one page no longer warn about a missing backdrop.** The page is
  their backdrop, as it already was for a single element; an `SSSurface` of your own still warns.
- **The API docs say what turning frame skip off does**: off never skips a frame, and falls behind
  the clock instead when updates cannot keep up. They no longer say sub-frame interpolation has to
  be turned off with it.

## [7.0.0-beta.1] - 2026-11-18

### Added
- **First release.** The framework-free WebGL 1/2 renderer, including the `<ss-player>` Web
  Component. It re-exports `@spritestudio/ssplayer-core`, so it is the only package to install.
- **One WebGL context for any number of animations.** An `SSSurface` owns the context and carries
  as many `SSPlayer`s as you like, so the browser's limit of roughly 8–16 live contexts applies to
  surfaces rather than to animations. `<ss-player>` elements share a page-level overlay by default
  (`standalone` opts an element out), and textures are uploaded once per surface and shared
  between its players.
- The per-part overrides and the flip and offset of `@spritestudio/ssplayer-core`.

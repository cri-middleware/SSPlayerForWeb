# Changelog

All notable changes to `@spritestudio/ssplayer-pixi-ui` are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and the package adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.0.0] - 2026-12-24

### Changed
- **It comes with `@spritestudio/ssplayer-pixi` 7.0.0.** What changed in how a button's animation plays
  is in [that package's changelog](https://github.com/cri-middleware/SSPlayerForWeb/blob/main/packages/ssplayer-pixi/CHANGELOG.md).

## [7.0.0-beta.2] - 2026-12-02

### Changed
- **The npm page links the documentation first and says what SpriteStudio is.** `homepage` points to
  the PixiJS UI page of the documentation site, and the description and the README introduce SpriteStudio.

## [7.0.0-beta.1] - 2026-11-18

### Added
- **First release.** `SSButton`, a [`@pixi/ui`](https://github.com/pixijs/ui) `ButtonContainer`
  whose look is one SpriteStudio animation: hover, press, keyboard focus and `enabled = false` each
  play the section that starts at a label of the same name. `@pixi/ui` and `pixi.js` are peer
  dependencies; it re-exports `@spritestudio/ssplayer-pixi`, so it is the only package to install.
- A pointer can be made to count only on some of the animation's parts.

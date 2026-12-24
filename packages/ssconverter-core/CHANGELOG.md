# Changelog

All notable changes to `@spritestudio/ssconverter-core` are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and the package adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.0.0] - 2026-12-24

### Changed
- **The converter refuses a project it would draw wrongly.** A pack that uses the per-part Inheritance
  Settings SpriteStudio 6 deprecated, or a text part set as a mask, now fails with an error naming the
  parts. It used to convert and then draw differently from SpriteStudio. For the first, run *Convert
  Deprecated Features To Ver.6 Compatible.* in SpriteStudio; for the second, use a shape, 9-slice or
  Mask part as the mask.

## [7.0.0-beta.2] - 2026-12-02

### Changed
- **The npm page links the documentation first.** `homepage` points to the converter's section of the documentation site, and the README
  puts the docs link on its first screen.

## [7.0.0-beta.1] - 2026-11-18

### Added
- **First release.** `libssconverter` compiled to WebAssembly: converts SpriteStudio projects
  (`.sspj`) to `.ssab` / `.ssqb`, for embedding conversion in your own app or service.

---
description: Choosing a renderer package, installing it, and the prerequisites.
---

# Installation

## Choosing a package

Pick the one package that matches your environment.

| Environment | Package |
|---|---|
| Frameworkless / drop-in (includes the `<ss-player>` Web Component) | [`@spritestudio/ssplayer-webgl`](../usage/webgl.md) |
| Apps already built on **PixiJS v8** | [`@spritestudio/ssplayer-pixi`](../usage/pixi.md) |
| Buttons drawn by animations in a **PixiJS v8** app (`@pixi/ui`) | [`@spritestudio/ssplayer-pixi-ui`](../usage/pixi-ui.md) |
| Building your own renderer on a custom engine | `@spritestudio/ssplayer-core` |
| A game made in **RPG Maker MZ** | [`ssplayer-rmmz`](../usage/rmmz.md) (a plugin) |
| A **TyranoScript** visual novel | [`ssplayer-tyranoscript`](../usage/tyrano.md) (a plugin) |
| A game made in **TyranoBuilder** | [`ssplayer-tyranobuilder`](../usage/tyranobuilder.md) (a `.tbp` plugin) |

Each renderer package re-exports `@spritestudio/ssplayer-core`, so you don't need to
install the core separately; `@spritestudio/ssplayer-pixi-ui` re-exports `@spritestudio/ssplayer-pixi`
in the same way.

RPG Maker MZ, TyranoScript and TyranoBuilder take a plugin rather than an npm package, and
need no code: each one's page has its whole setup, and what each does not cover is in
[Limitations & Scope](../limitations.md). The rest of this page installs the other packages.

## Install

::: code-group

```bash [pnpm]
# Standalone renderer with no dependencies
pnpm add @spritestudio/ssplayer-webgl

# For apps built on PixiJS v8 (pixi.js is a peer dependency)
pnpm add @spritestudio/ssplayer-pixi pixi.js

# Buttons drawn by animations, on top of ssplayer-pixi (@pixi/ui is a peer dependency too)
pnpm add @spritestudio/ssplayer-pixi-ui @pixi/ui pixi.js
```

```bash [npm]
# Standalone renderer with no dependencies
npm install @spritestudio/ssplayer-webgl

# For apps built on PixiJS v8 (pixi.js is a peer dependency)
npm install @spritestudio/ssplayer-pixi pixi.js

# Buttons drawn by animations, on top of ssplayer-pixi (@pixi/ui is a peer dependency too)
npm install @spritestudio/ssplayer-pixi-ui @pixi/ui pixi.js
```

:::

`ssplayer-webgl` requires no extra dependencies. When using `ssplayer-pixi`,
`pixi.js@^8.19` is a **peer dependency**, so add it to your app.

No bundler? Both load straight from a CDN — see
[WebGL](../usage/webgl.md#without-a-bundler-cdn) or [PixiJS](../usage/pixi.md#without-a-bundler-cdn).

## Prerequisites

- The browser must support **WebGL** (version 1 or 2 for `ssplayer-webgl`,
  version 2 for `ssplayer-pixi`). `ssplayer-pixi` also runs on **WebGPU**: PixiJS v8
  uses WebGL unless you pass `preference: 'webgpu'` to `app.init()`, and then falls
  back to WebGL where the browser has no WebGPU.
- The browser must support **WebAssembly SIMD**: Chrome / Edge 91+, Firefox 89+, Safari 16.4+ (see
  [Limitations & Scope](../limitations.md#browser-requirements)).
- The packages declare **Node.js 24 or later** for the tools that install and bundle them; on an older
  Node, npm warns and Yarn 1 refuses the install.
- Projects must be authored in **SpriteStudio 7.6 or later**.
- Playback needs a **`.ssab` (runtime binary)**. See [Preparing assets](../usage/assets.md)
  for how to convert a SpriteStudio `.sspj`.

Next, head to the [Quick start](./quickstart.md).

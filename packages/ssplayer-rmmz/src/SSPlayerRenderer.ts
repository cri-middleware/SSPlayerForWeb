// SSPlayerRenderer — a PixiJS v5 ObjectRenderer plugin (registered as
// 'ssplayer') that draws an SSPlayer by driving ssplayer-webgl's SSWebGLRenderer
// against MZ's shared WebGL context.
//
// One instance exists per PixiJS Renderer, so it also owns the single shared
// SSWebGLRenderer (mirroring how MZ keeps one context for its animation effects). Around the
// raw GL draw it applies the EXACT WebGL-state protection MZ's own animation-effect
// sprite uses (Sprite_Animation.onBeforeRender / onAfterRender in rmmz_sprites.js), so
// MZ's batched sprites, filters and tilemap keep rendering correctly afterwards.

import { SSWebGLRenderer } from '@spritestudio/ssplayer-webgl';
import type { ObjectRenderer as PixiObjectRenderer, Renderer } from 'pixi.js';
import { getMZRenderer, getPIXI, type GL } from './rmmzGlobals.js';
import type { SSPlayer } from './SSPlayer.js';

export const SSPLAYER_PLUGIN_NAME = 'ssplayer';

const PIXI = getPIXI();
const ObjectRendererBase: typeof PixiObjectRenderer = PIXI
  ? PIXI.ObjectRenderer
  : (class {
      renderer: any;
      constructor(renderer: any) {
        this.renderer = renderer;
      }
    } as any);

export class SSPlayerRenderer extends (ObjectRendererBase as { new (renderer: Renderer): PixiObjectRenderer }) {
  private ssRenderer: SSWebGLRenderer | null = null;
  private _gl: GL | null = null;
  // Reused transform scratch: [m00, m01, m10, m11, tx, ty] (see SSWebGLRenderer).
  private _t = new Float32Array(6);
  // Reused world-tint scratch, premultiplied as (rgb * a, a) — see below.
  private _tint = new Float32Array([1, 1, 1, 1]);

  /** Drop the GL renderer when the context is (re)created; rebuilt on next draw. */
  public contextChange(): void {
    this.ssRenderer = null;
    this._gl = null;
  }

  public render(player: SSPlayer): void {
    const ip = player.internalPlayer;
    if (!ip.currentAnimation) return;

    const renderer = this.renderer as unknown as Renderer & {
      gl: GL;
      resolution: number;
      batch: { flush(): void };
      geometry: { reset(): void };
      texture: { reset(): void };
      state: { reset(): void };
      shader: { reset(): void };
      framebuffer: { reset(): void; current: unknown; forceStencil(): void };
    };
    const gl = renderer.gl;

    if (!this.ssRenderer || this._gl !== gl) {
      this.ssRenderer = new SSWebGLRenderer(gl);
      this._gl = gl;
    }

    // --- as Sprite_Animation does: flush the pending batch before raw GL ---
    renderer.batch.flush();
    renderer.geometry.reset();

    // Compose the draw transform. SSWebGLRenderer uses an internal full-screen
    // projection in DRAWING-BUFFER pixels, so map anime-local -> drawing buffer:
    // worldTransform (anime-local -> logical screen px) scaled by the renderer
    // resolution. Layout expected by SSWebGLRenderer: [m00,m01,m10,m11,tx,ty]
    // where x' = m00*x + m01*y + tx  (Pixi Matrix: x' = a*x + c*y + tx).
    const wt = player.worldTransform as unknown as {
      a: number; b: number; c: number; d: number; tx: number; ty: number;
    };
    const r = renderer.resolution || 1;
    const t = this._t;
    t[0] = wt.a * r;
    t[1] = wt.c * r;
    t[2] = wt.b * r;
    t[3] = wt.d * r;
    t[4] = wt.tx * r;
    t[5] = wt.ty * r;

    // Inherit MZ's opacity. Pixi computes worldAlpha down the display tree, and
    // an SS player is mounted as a child of its Sprite_Picture — but Pixi only
    // applies worldAlpha inside its own batch shader, which this raw GL draw
    // bypasses entirely. Without feeding it in by hand, [Change Picture Opacity]
    // (and a fading scene) left SS animations fully opaque while everything
    // around them faded.
    //
    // Premultiplied as (rgb * a, a): uColor multiplies an already-premultiplied
    // fragment, so scaling only the alpha channel would leave RGB unattenuated.
    const alpha = (player as unknown as { worldAlpha?: number }).worldAlpha ?? 1;
    const tint = this._tint;
    tint[0] = alpha; tint[1] = alpha; tint[2] = alpha; tint[3] = alpha;

    // flipY: SSWebGLRenderer builds its own projection, so it has to be told which
    // way up the destination runs. Pixi draws the scene straight to the default
    // framebuffer most of the time, but into an FBO whenever a filter or mask is
    // in play — and it flips its projection for the FBO case so the result samples
    // upright. Read which one we are in rather than assuming.
    const intoFramebuffer = !!renderer.framebuffer.current;

    // A filter's framebuffer has no stencil, and MZ draws its whole screen
    // through one (Spriteset_Base's ColorFilter). Every stencil test passes
    // there, so masks and clipping would cut nothing. Pixi adds one only where
    // it masks with it; this is its own call for that, a no-op once it is there.
    if (intoFramebuffer) renderer.framebuffer.forceStencil();

    // A play() since the last update has reset the children; see settleChildren.
    ip.settleChildren();
    this.ssRenderer.render(ip, player.resourceManager, t, intoFramebuffer, tint);

    // --- as Sprite_Animation does: restore Pixi's cached GL state ---
    renderer.texture.reset();
    renderer.geometry.reset();
    renderer.state.reset();
    renderer.shader.reset();
    renderer.framebuffer.reset();
  }

  public destroy(): void {
    this.ssRenderer?.destroy();
    this.ssRenderer = null;
    super.destroy();
  }
}

let _registered = false;

/**
 * Register SSPlayerRenderer as the 'ssplayer' ObjectRenderer plugin. Idempotent.
 * Call this at plugin load (before MZ creates its Renderer) so the plugin is
 * instantiated with the renderer; if the renderer already exists, attach to it
 * directly so late construction still works.
 */
export function registerSSPlayerRenderer(): void {
  const PIXInow = getPIXI();
  if (!PIXInow) return;
  if (!_registered) {
    PIXInow.Renderer.registerPlugin(SSPLAYER_PLUGIN_NAME, SSPlayerRenderer as any);
    _registered = true;
  }
  // Attach to an already-created renderer (SSPlayer constructed after boot).
  const r = getMZRenderer();
  if (r && !r.plugins[SSPLAYER_PLUGIN_NAME]) {
    r.plugins[SSPLAYER_PLUGIN_NAME] = new SSPlayerRenderer(r as unknown as Renderer);
  }
}

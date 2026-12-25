import { DirectInternalPlayer, hashString, IAudioManager, ListenerSet, resolvePlacement, ssFormat, SSBlendOp, SSOverridePriority, SSTrackBlend, SSTrackSync, WebPlaybackDirection, WebPlaybackStyle, type SSPassedEvent, type SSAlign, type SSFit, type SSPartQuad, type SSPlacementBox } from '@spritestudio/ssplayer-core';
import { SSWebGLResourceManager } from './SSWebGLResourceManager.js';
import type { SSTextureEntry } from './SSWebGLTextureCache.js';
import type { SSSurface } from './SSSurface.js';

// --- Animation event payloads ---
// Event extraction lives here in the renderer package (not core): it reads the
// SSAB events table for the current animation via the runtime manager's
// introspection accessors, parses the FlatBuffer payloads, and dispatches typed
// callbacks. Driven once per frame from update() (see pollEvents). Mirrors
// ssplayer-pixi/src/SSPlayer.ts.

/**
 * A user-data event fired by a part on the frame it was authored. Optional
 * fields mirror the SSAB payload: each is present only if that value type was
 * authored (an authored integer of `0` is still present, distinct from absent).
 */
export interface SSUserDataEvent {
  partIndex: number;
  partName: string | null;
  /**
   * The frame the key is authored on — not necessarily the frame it was
   * noticed on, since one tick can step across several.
   */
  frameNo: number;
  /**
   * The source that fired it: a handle like those getTrackMainSource and
   * addTrackSource return. Tells track 0's main animation from an overlay
   * or from the outgoing side of a crossfade.
   */
  source: number;
  integer?: number;
  str?: string;
  /** User-data rectangle as authored (left/top/right/bottom). */
  rect?: { left: number; top: number; right: number; bottom: number };
  /** User-data point as authored. */
  point?: { x: number; y: number };
}

/**
 * A signal event fired by a part. `params` maps each command parameter id to
 * its authored value (bool / int / float / string). Only **active** signals are
 * dispatched.
 */
export interface SSSignalEvent {
  partIndex: number;
  partName: string | null;
  /**
   * The frame the key is authored on — not necessarily the frame it was
   * noticed on, since one tick can step across several.
   */
  frameNo: number;
  /**
   * The source that fired it: a handle like those getTrackMainSource and
   * addTrackSource return. Tells track 0's main animation from an overlay
   * or from the outgoing side of a crossfade.
   */
  source: number;
  active: boolean;
  commandId: string | null;
  params: Record<string, boolean | number | string>;
}

/**
 * An audio event fired by a part: the SSAB sound reference (hashes + alias
 * name) plus loop count. The runtime plays no audio — the host resolves the
 * sound and plays it on its own audio engine.
 * Attach an {@link IAudioManager} (e.g. `SSWebAudioManager`) to actually play it.
 */
export interface SSAudioEvent {
  partIndex: number;
  partName: string | null;
  /**
   * The frame the key is authored on — not necessarily the frame it was
   * noticed on, since one tick can step across several.
   */
  frameNo: number;
  /**
   * The source that fired it: a handle like those getTrackMainSource and
   * addTrackSource return. Tells track 0's main animation from an overlay
   * or from the outgoing side of a crossfade.
   */
  source: number;
  soundListNameHash: number;
  soundNameHash: number;
  soundName: string | null;
  loopNum: number;
}

/** Unsubscribe handle returned by the `onX` event-registration methods. */
export type Unsubscribe = () => void;

/** A player's destination rectangle, in the surface's drawing-buffer pixels. */
export interface SSPlayerBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How an animation is fitted into its player's box. See {@link SSPlayer.setPlacement}. */
export interface SSPlayerPlacement {
  /** Default `contain`. */
  fit?: SSFit;
  /** Default `center`. */
  align?: SSAlign;
  /**
   * The box to fit, in animation-local units. Omitted, the authored canvas of the
   * animation that is playing — so each animation is fitted by its own canvas.
   * Pass {@link SSPlayer.canvasRect} once, after the first `setAnimation`, to keep
   * one scale across a pack.
   */
  frame?: SSPlacementBox;
}

export interface SSPlayerOptions {
  /**
   * Automatically play the animation's sounds (default `true`).
   *
   * When the loaded SSAB references sounds and no `audioManager` has been set, the
   * player creates a default `SSWebAudioManager` while loading and wires it up —
   * so sound "just works" with zero consumer code, like ssplayer-pixi. The audio
   * adapter is loaded via a **dynamic import**, so it is a separate chunk fetched
   * only for a sound-bearing pack: packs without sound (and the `./lite` build)
   * never pull in any audio code, keeping the default bundle within the size
   * budget.
   *
   * Set to `false` for full manual control (attach your own `IAudioManager`, or
   * none) — nothing audio-related is then loaded automatically. Attaching your own
   * manager *after* `load()` also works, but with `autoAudio` left on the default
   * one has been created by then.
   */
  autoAudio?: boolean;
  /**
   * Supply the player's texture manager instead of letting it build a plain
   * {@link SSWebGLResourceManager} on the surface's context.
   *
   * This is the hook for hosts that resolve textures through their own engine:
   * `ssplayer-rmmz` subclasses it to load through RPG Maker MZ's `ImageManager`
   * so SS atlases go through the same cache (and the same encryption) as every
   * other game asset. Must belong to the same GL context as the surface.
   */
  resourceManager?: SSWebGLResourceManager;
}

/**
 * One SpriteStudio animation drawn onto an {@link SSSurface}.
 *
 * A Player owns everything that belongs to *an animation*: the runtime handle, the
 * timeline, its transform, its events. It owns nothing GL-scoped — the context, the
 * renderer, the ticker and the per-frame clear all belong to the Surface, which is
 * why one Surface can carry any number of Players on a single WebGL context.
 *
 * ```ts
 * const surface = new SSSurface(canvas, { autoStart: true });
 * const player = surface.createPlayer();
 * await player.load('chara.ssab');
 * player.setAnimation('idle');
 * player.play();
 * ```
 */
export class SSPlayer {
  public readonly internalPlayer: DirectInternalPlayer;
  /**
   * This player's textures. One manager per player (per player *tree* — instance
   * children inherit it, see InternalPlayerBase.createChildPlayer), keyed by the
   * cell-map hash, which is only unique within one `.ssab`.
   *
   * URL-loaded atlases are delegated to the surface's shared cache, so several
   * players showing the same character upload it once. Embedded and
   * caller-supplied textures stay private to this player.
   */
  public readonly resourceManager: SSWebGLResourceManager;

  /** The surface this player draws onto. */
  public readonly surface: SSSurface;

  /** @internal Called by {@link destroy}, for the {@link SSOverlay} that tracks this player. */
  public onDestroy: (() => void) | null = null;

  // --- Box ---
  // Null means "track the whole surface", so a player follows surface resizes
  // without the host re-setting anything. An explicit box pins it — that is what
  // overlay mode writes every frame from getBoundingClientRect().
  private _box: SSPlayerBox | null = null;

  // --- Transform, composed lazily ---
  // Stored as authored parameters rather than a baked matrix because the box may
  // move or resize (surface resize, overlay scroll) after setTransform() ran; the
  // final matrix is built at draw time in renderTransform().
  private _x = 0;
  private _y = 0;
  private _scaleX = 1;
  private _scaleY = 1;
  private _rotation = 0;
  private readonly _matrix = new Float32Array(6); // [m00, m01, m10, m11, tx, ty]

  // --- Placement ---
  // What was asked for, and the solution for the inputs it was last solved for.
  // The solution depends on the box's size and the flips, not on where the box
  // is, so an overlay that rewrites the box position every frame re-solves
  // nothing.
  private _placement: (SSPlayerPlacement & { frame?: SSPlacementBox }) | null = null;
  private _fitScale = 1;
  private _fitX = 0;
  private _fitY = 0;
  private _fitKey: { w: number; h: number; frame: SSPlacementBox | null; flipX: boolean; flipY: boolean } | null = null;

  // --- Colour ---
  private _alpha = 1;
  private _tintRgb = 0xffffff;
  // Premultiplied (rgb * a, a) — the form uColor must receive; see SSWebGLRenderer._tint.
  private readonly _tintVec = new Float32Array([1, 1, 1, 1]);
  private readonly _opaqueTintVec = new Float32Array([1, 1, 1, 1]);

  /** Clip drawing to {@link box} with a scissor rect. Off by default: it breaks the batch. */
  public clip = false;

  /**
   * Clear {@link box} to this opaque `0xRRGGBB` before drawing, so framebuffer-reading
   * blend modes (Add / Screen / Mul) have a real backdrop. Null = draw straight onto
   * whatever the surface already holds. Costs a batch break when set, which is why
   * it is opt-in.
   */
  public backdrop: number | null = null;

  /** Draw order within the surface; lower draws first. Ties keep insertion order. */
  public order = 0;

  /**
   * Skip this player entirely when false — no draw, and the host should skip
   * {@link update} too. Distinct from `alpha = 0`, which is an author-facing
   * fade: this is for a host that knows the player cannot be seen, such as an
   * overlay whose element has scrolled out of the viewport.
   */
  public visible = true;

  private readonly _userDataListeners = new ListenerSet<SSUserDataEvent>();
  private readonly _signalListeners = new ListenerSet<SSSignalEvent>();
  private readonly _audioListeners = new ListenerSet<SSAudioEvent>();
  private readonly _animStartedListeners = new ListenerSet();
  private readonly _animFinishedListeners = new ListenerSet();
  private readonly _animLoopedListeners = new ListenerSet();
  private readonly _frameListeners = new ListenerSet<number>();
  // Guards the one-time default-audio auto-wire (see ensureAutoAudio).
  private _audioAutoWired = false;
  /** The audio manager made for this player, which it closes. */
  private _ownAudio: { close(): void } | null = null;

  /**
   * Prefer {@link SSSurface.createPlayer}. Constructing directly is equivalent —
   * the player registers itself with `surface` either way, so there is only one
   * lifecycle to reason about.
   */
  constructor(surface: SSSurface, public options: SSPlayerOptions = {}) {
    this.surface = surface;
    this.resourceManager = options.resourceManager
      ?? new SSWebGLResourceManager(surface.gl, surface.textureCache);
    this.internalPlayer = new DirectInternalPlayer(this.resourceManager);
    this.configureContext();
    surface.add(this);
  }

  // --- Box ------------------------------------------------------------------

  /**
   * Destination rectangle in the surface's drawing-buffer pixels. Defaults to the
   * whole surface and follows its resizes until set explicitly.
   *
   * {@link setTransform} is relative to this box's **centre**, matching SS's own
   * centre origin — so a player is centred in its box with no host maths.
   */
  public get box(): SSPlayerBox {
    // A copy: `_box` is written in place by setBox (every frame, under SSOverlay),
    // so a host holding the live object would see it mutate — and `player.box =
    // saved` would become a self-assignment that restores nothing.
    return { x: this.boxX, y: this.boxY, w: this.boxW, h: this.boxH };
  }

  public set box(v: SSPlayerBox) {
    this.setBox(v.x, v.y, v.w, v.h);
  }

  /** Set destination rectangle in place without allocating a box object. */
  public setBox(x: number, y: number, w: number, h: number): void {
    if (this._box) {
      this._box.x = x;
      this._box.y = y;
      this._box.w = w;
      this._box.h = h;
    } else {
      this._box = { x, y, w, h };
    }
  }

  // Allocation-free reads of the resolved box for the per-frame callers
  // (renderTransform, the Surface's scissor), which the `box` getter is not.
  // `surface.canvas`, not `surface.drawingBufferSize` — that allocates too.
  /** @internal */ public get boxX(): number { return this._box ? this._box.x : 0; }
  /** @internal */ public get boxY(): number { return this._box ? this._box.y : 0; }
  /** @internal */ public get boxW(): number { return this._box ? this._box.w : this.surface.canvas.width; }
  /** @internal */ public get boxH(): number { return this._box ? this._box.h : this.surface.canvas.height; }

  /** Revert to tracking the whole surface. */
  public resetBox(): void {
    this._box = null;
  }

  // --- Colour ---------------------------------------------------------------

  /** 0..1 opacity for the whole player. Multiplies the animation's own part alphas. */
  public get alpha(): number { return this._alpha; }
  public set alpha(v: number) {
    this._alpha = v < 0 ? 0 : v > 1 ? 1 : v;
    this.syncTint();
  }

  /** `0xRRGGBB` multiplied into every part. White (default) leaves colours untouched. */
  public get tint(): number { return this._tintRgb; }
  public set tint(v: number) {
    this._tintRgb = v & 0xffffff;
    this.syncTint();
  }

  private syncTint(): void {
    const a = this._alpha;
    const c = this._tintRgb;
    // Premultiplied: uColor multiplies component-wise against an already
    // premultiplied fragment, so RGB must be scaled by alpha too.
    this._tintVec[0] = (((c >> 16) & 0xff) / 255) * a;
    this._tintVec[1] = (((c >> 8) & 0xff) / 255) * a;
    this._tintVec[2] = ((c & 0xff) / 255) * a;
    this._tintVec[3] = a;
  }

  /** @internal The premultiplied `uColor` value for this player. */
  public get tintVector(): Float32Array { return this._tintVec; }

  /**
   * @internal The same tint at full opacity.
   *
   * Used for the offscreen half of a group-alpha fade: the player is drawn opaque
   * so overlapping parts resolve at full coverage, and the alpha is applied once
   * when that image is composited (see SSGroupAlpha).
   */
  public get opaqueTintVector(): Float32Array {
    const c = this._tintRgb;
    const v = this._opaqueTintVec;
    v[0] = ((c >> 16) & 0xff) / 255;
    v[1] = ((c >> 8) & 0xff) / 255;
    v[2] = (c & 0xff) / 255;
    v[3] = 1;
    return v;
  }

  /** Whether this player contributes anything to the frame. */
  public get isVisible(): boolean {
    return this.visible && this._alpha > 0 && !!this.internalPlayer.currentAnimation;
  }

  // --- Loading --------------------------------------------------------------

  public async loadBuffer(
    ssab: ArrayBuffer | Uint8Array,
    textures: Map<number, TexImageSource | ArrayBuffer | string>,
  ): Promise<void> {
    this.internalPlayer.bindResource(new Uint8Array(ssab));
    const generation = this.internalPlayer.bindGeneration;
    for (const [hash, src] of textures.entries()) {
      if (typeof src === 'string') {
        await this.resourceManager.loadTexture(src, hash);
      } else if (src instanceof ArrayBuffer || src instanceof Uint8Array) {
        await this.resourceManager.loadTextureFromBytes(src instanceof ArrayBuffer ? new Uint8Array(src) : src, hash);
      } else {
        this.resourceManager.bindTextureSource(src as TexImageSource, hash, (src as any).width as number, (src as any).height as number);
      }
      // Another pack was bound meanwhile, and the rest belong to this one.
      if (generation !== this.internalPlayer.bindGeneration) return;
    }
    // Finish the pack's asset load here, like `load()` does, so `setAnimation`
    // stays a pure runtime switch. Textures the caller just supplied are already
    // in the manager under their hash and are not fetched again; this resolves
    // what the caller could not — embedded textures and instance packs.
    await this.internalPlayer.prepareResources();
    await this.ensureAutoAudio();
  }

  public async load(ssabUrl: string): Promise<void> {
    await this.internalPlayer.load(ssabUrl);
    if (this.internalPlayer.destroyed) return;
    await this.ensureAutoAudio();
  }

  /**
   * Animation names in the loaded pack, in table order; empty until `load` /
   * `loadBuffer` resolves. Use it to pick a default (`[0]`) or to validate a
   * name before {@link setAnimation}, which otherwise fails only at play time.
   * The list is read out of the pack when it is bound, so this costs nothing and
   * needs no second read of the `.ssab`.
   */
  public getAnimationNames(): readonly string[] {
    return this.internalPlayer.animationNames;
  }

  /**
   * Select an animation. Synchronous: `load()` / `loadBuffer()` have already
   * brought in everything the pack needs, so a switch is a runtime reset.
   */
  public setAnimation(name: string): void {
    // Safety net for a player driven through the core directly (bytes bound
    // without going through load/loadBuffer): wiring is a no-op once done, and
    // attaching a manager starts its own preload.
    void this.ensureAutoAudio();
    this.internalPlayer.setAnimation(name);
  }

  /**
   * Direct render mode + Y-down coordinate system, matching the WebGL projection.
   * Set at construction: a bind keeps both, and instance children copy them when
   * they are created, which a `setAnimation()` during `load()` does early.
   */
  private configureContext(): void {
    const ctx = this.internalPlayer.runtimeManager.context;
    ctx.set_render_mode(0); // Direct
    ctx.set_coordinate_system(1); // YDown
  }

  /**
   * Lazily create + wire a default `SSWebAudioManager` so sound plays with zero
   * consumer code (mirrors ssplayer-pixi's auto-behaviour). No-op when:
   * `options.autoAudio === false`, an `audioManager` is already set (consumer
   * supplied one), already attempted, or the current SSAB has no sounds.
   *
   * The adapter is pulled in via a **dynamic import**, so it lands in a separate
   * chunk fetched only here, only when sounds exist — the base player and the
   * `./lite` build stay audio-free (size budget). Failures (e.g. an environment
   * without dynamic import) are swallowed so the animation still plays silently;
   * opt out with `autoAudio: false` + your own `IAudioManager`.
   */
  private async ensureAutoAudio(): Promise<void> {
    if (this.options.autoAudio === false) return;
    if (this._audioAutoWired || this.internalPlayer.audioManager) return;
    if (this.internalPlayer.runtimeManager.getSounds().length === 0) return;
    this._audioAutoWired = true;
    try {
      const { SSWebAudioManager } = await import('@spritestudio/ssplayer-core/audio');
      if (this.internalPlayer.destroyed) return;
      const audio = new SSWebAudioManager();
      this._ownAudio = audio;
      // bindToPlayer sets `this.audioManager` and subscribes onAudio → play.
      audio.bindToPlayer(this);
      // Attaching starts the pack's sound preload; finish it here so callers of
      // load() get the sounds in memory, not merely on their way.
      await this.internalPlayer.preloadSounds();
    } catch (e) {
      console.warn('[SSPlayer] Failed to auto-load the audio adapter; sound disabled. Attach an IAudioManager manually if needed.', e);
    }
  }

  // --- Playback -------------------------------------------------------------

  // --- Transport ---
  //
  // Four distinct verbs, passed straight through to the core (and so to the
  // runtime, which owns the state machine). Nothing is mirrored on this object:
  // a copy of "am I playing" is exactly what drifts from the runtime the first
  // time a call is a no-op there, such as `resume()` on a stopped animation.

  /** Head-out: rewinds to the section start (or `startFrame`) and re-arms the loop count. */
  public play(startFrame?: number): void {
    this.internalPlayer.play(startFrame);
    this._animStartedListeners.emit();
  }

  /** Holds playback in place. Idempotent, and ignored while nothing is playing. */
  public pause(): void {
    this.internalPlayer.pause();
  }

  /**
   * Lifts a {@link pause}, carrying on from the same frame. Idempotent, and a
   * no-op on a stopped animation — starting one is {@link play}'s job, and it
   * rewinds.
   */
  public resume(): void {
    this.internalPlayer.resume();
  }

  /**
   * Ends playback. The playhead **stays where it stands** — nothing rewinds, so
   * the canvas keeps drawing the frame it stopped on. `play()` is what returns
   * to the head; `setFrameNo()` seeks anywhere else.
   */
  public stop(): void {
    this.internalPlayer.stop();
  }

  public get frameNo(): number { return this.internalPlayer.getFrameNo(); }
  public set frameNo(v: number) { this.internalPlayer.setFrameNo(v); }

  /** Frames in the current playback range, inclusive of both ends. */
  public get totalFrames(): number { return this.internalPlayer.getTotalFrames(); }

  /**
   * First / last frame of the current playback range. These follow
   * {@link setAnimationSection}: without one they are the animation's own bounds,
   * with one they are the section's.
   */
  public get startFrame(): number { return this.internalPlayer.getAnimationSectionStart(); }
  public get endFrame(): number { return this.internalPlayer.getAnimationSectionEnd(); }

  /** Playback rate in frames per second. Defaults to the animation's authored fps. */
  public get frameRate(): number { return this.internalPlayer.getFrameRate(); }
  public set frameRate(v: number) { this.internalPlayer.setFrameRate(v); }

  /** The animation currently set up, or `''` before the first `setAnimation`. */
  public get currentAnimation(): string { return this.internalPlayer.currentAnimation; }

  /**
   * Whether a playback session is live — **true while paused as well**, since a
   * pause is a hold rather than a stop. `isPlaying && !isPausing` is "currently
   * advancing"; {@link isPausing} is what tells the two apart.
   *
   * False before the first {@link play} and after {@link stop}, and false again
   * once a finite loop count runs out (the runtime parks the playhead on the
   * final frame and ends the session — {@link onAnimationFinished} is what reports
   * that, since `!isPlaying` cannot tell a completion from a `stop()`).
   */
  public get isPlaying(): boolean { return this.internalPlayer.isPlaying; }

  /** Whether playback is paused (as opposed to stopped or never started). */
  /**
   * Whether the last {@link update} crossed a loop boundary. A **pulse**, true
   * only inside the tick that crossed — take {@link onAnimationLooped} instead if
   * you would rather have it delivered than polled.
   */
  public get justLooped(): boolean {
    return this.internalPlayer.justLooped;
  }

  public get isPausing(): boolean { return this.internalPlayer.isPausing; }

  /**
   * Whether every configured loop has played.
   *
   * A **state**, not a pulse: it latches on completion and stays true until
   * the next {@link play} or switch of track 0's animation ({@link setAnimation},
   * or a {@link crossfade} on track 0). It is track 0's, so an overlay track
   * finishing does not raise it. Never true under an
   * infinite loop count, and **not raised by {@link stop}** — so unlike
   * `!isPlaying` it tells a run that ended on its own apart from one that was
   * stopped. Take {@link onAnimationFinished} for the one-shot edge.
   */
  public get isFinished(): boolean { return this.internalPlayer.isFinished; }

  /**
   * Whether the playhead is walking forwards right now — the instantaneous
   * heading, so a ping-pong on its return leg reads false while
   * {@link getPlaybackDirection} still reads Forward.
   *
   * Gate an audio backend on this: SpriteStudio has no reverse audio, so
   * {@link onAudio} still reports every key it crosses and it is the *playing*
   * that has to be suppressed.
   */
  public get isPlayingForward(): boolean { return this.internalPlayer.isPlayingForward; }

  /** @internal Whether `frameNo` is the frame a seek landed on, which the update that just ran reported though the playhead crossed none of its keys; the audio managers leave such keys unsounded. */
  public isSeekLanding(frameNo: number): boolean { return this.internalPlayer.isSeekLanding(frameNo); }

  public get speedScale(): number { return this.internalPlayer.getSpeedScale(); }
  public set speedScale(v: number) { this.internalPlayer.setSpeedScale(v); }

  /**
   * How many times the animation plays: `-1` for forever, `n > 0` for n times.
   * The runtime normalises anything `<= 0` to `-1`, so reading back a `0` you
   * wrote gives `-1`.
   *
   * **Assigning restarts the loop budget**, even with the value it already has:
   * the runtime resets its remaining-loop counter on every write. So drive it
   * from the value you last *requested*, never from a read-back comparison —
   * `if (player.loopCount !== wanted) player.loopCount = wanted` re-writes on
   * every frame when `wanted` is `0` (it reads back as `-1`), and an animation
   * whose budget is reset every frame never finishes.
   */
  public get loopCount(): number { return this.internalPlayer.getLoopCount(); }
  public set loopCount(v: number) { this.internalPlayer.setLoopCount(v); }

  /** URL the loaded pack came from; empty for packs bound as bytes without one. */
  public get ssabUrl(): string { return this.internalPlayer.ssabUrl; }

  public get subFrameEnabled(): boolean { return this.internalPlayer.subFrameEnabled; }
  public set subFrameEnabled(v: boolean) { this.internalPlayer.subFrameEnabled = v; }

  /**
   * Whether the runtime may skip frames to keep up with wall-clock time (on by
   * default). Off never skips a frame, and falls behind the clock instead when
   * updates cannot keep up.
   */
  public get frameSkipEnabled(): boolean { return this.internalPlayer.isFrameSkipEnabled(); }
  public set frameSkipEnabled(v: boolean) { this.internalPlayer.setFrameSkipEnabled(v); }

  /**
   * Limit playback to `[startFrame, endFrame]`, both ends included; an end
   * outside the animation (`-1`) is its edge on that side. This narrows the
   * range every other frame API reports and loops within —
   * {@link SSPlayer.startFrame | startFrame}, {@link SSPlayer.endFrame | endFrame}
   * and {@link totalFrames} all follow it. Returns false, and says so once in
   * the console, when both ends are inside the animation and the end is before
   * the start; the section is then left as it was.
   */
  public setAnimationSection(startFrame: number, endFrame: number): boolean {
    return this.internalPlayer.setAnimationSection(startFrame, endFrame);
  }

  /**
   * {@link setAnimationSection} with the ends named by labels of the current
   * animation, each with an offset in frames. `_start` / `_end` name the
   * animation's first / last frame. Returns false, and says so once in the
   * console, when the animation has no such label or the frames it lands on
   * are a section {@link setAnimationSection} refuses; the section is then
   * left as it was.
   */
  public setAnimationSectionByLabel(startLabel: string, endLabel: string, startOffset: number = 0, endOffset: number = 0): boolean {
    return this.internalPlayer.setAnimationSectionByLabel(startLabel, endLabel, startOffset, endOffset);
  }

  /** Play forwards or backwards, once through or ping-ponging. */
  public setPlaybackDirection(direction: WebPlaybackDirection, style: WebPlaybackStyle): void {
    this.internalPlayer.setPlaybackDirection(direction, style);
  }

  public getPlaybackDirection(): WebPlaybackDirection { return this.internalPlayer.getPlaybackDirection(); }
  public getPlaybackStyle(): WebPlaybackStyle { return this.internalPlayer.getPlaybackStyle(); }

  // --- Motion blending: tracks and sources ----------------------------------
  //
  // Pass-throughs to the core player, which owns the contract (see
  // InternalPlayerBase): track 0 is what setAnimation establishes, the tracks
  // above it layer onto it, a track's alpha is its strength and a source's
  // weight only a ratio within its track. A read of a track or source that is
  // not there answers `undefined`; a command on one throws. setAnimation folds
  // the stack back to track 0, so lay the tracks again after it. Nothing needs
  // repainting: the Surface draws every frame.

  /** Number of tracks, empty ones included; always at least 1. */
  public get trackCount(): number { return this.internalPlayer.trackCount; }

  /** Put an animation on `track` with no fade. On track 0 it becomes {@link currentAnimation} at once. */
  public setTrackAnimation(track: number, animationName: string): void { this.internalPlayer.setTrackAnimation(track, animationName); }

  /** Silence a track. Track 0 cannot be emptied: {@link fadeTrack} it to 0 instead. */
  public clearTrack(track: number): void { this.internalPlayer.clearTrack(track); }

  /** How much of `track` survives onto the pose below — the strength of a layer. Not clamped. */
  public setTrackAlpha(track: number, alpha: number): void { this.internalPlayer.setTrackAlpha(track, alpha); }
  public getTrackAlpha(track: number): number | undefined { return this.internalPlayer.getTrackAlpha(track); }

  /** Mix onto what is below, or add the offset from the setup pose. */
  public setTrackBlend(track: number, blend: SSTrackBlend): void { this.internalPlayer.setTrackBlend(track, blend); }
  public getTrackBlend(track: number): SSTrackBlend | undefined { return this.internalPlayer.getTrackBlend(track); }

  /** Where animations laid on `track` from now on start: their head, or track 0's phase. Set it before laying. */
  public setTrackSync(track: number, sync: SSTrackSync): void { this.internalPlayer.setTrackSync(track, sync); }
  public getTrackSync(track: number): SSTrackSync | undefined { return this.internalPlayer.getTrackSync(track); }

  /** Seek `track`'s animation — how a continuous-control axis is driven, with its speed at 0. */
  public setTrackFrame(track: number, frame: number): void { this.internalPlayer.setTrackFrame(track, frame); }
  public getTrackFrame(track: number): number | undefined { return this.internalPlayer.getTrackFrame(track); }

  /** `track`'s playback speed; 0 parks it. On track 0 this is {@link speedScale}. */
  public setTrackSpeed(track: number, speed: number): void { this.internalPlayer.setTrackSpeed(track, speed); }
  public getTrackSpeed(track: number): number | undefined { return this.internalPlayer.getTrackSpeed(track); }

  /** {@link frameRate} for one track. */
  public setTrackFrameRate(track: number, fps: number): void { this.internalPlayer.setTrackFrameRate(track, fps); }
  public getTrackFrameRate(track: number): number | undefined { return this.internalPlayer.getTrackFrameRate(track); }

  /** {@link frameSkipEnabled} for one track. */
  public setTrackFrameSkipEnabled(track: number, skip: boolean): void { this.internalPlayer.setTrackFrameSkipEnabled(track, skip); }
  public getTrackFrameSkipEnabled(track: number): boolean | undefined { return this.internalPlayer.getTrackFrameSkipEnabled(track); }

  /** {@link setPlaybackDirection} for one track. */
  public setTrackPlaybackDirection(track: number, direction: WebPlaybackDirection, style: WebPlaybackStyle): void {
    this.internalPlayer.setTrackPlaybackDirection(track, direction, style);
  }
  public getTrackPlaybackDirection(track: number): WebPlaybackDirection | undefined { return this.internalPlayer.getTrackPlaybackDirection(track); }
  public getTrackPlaybackStyle(track: number): WebPlaybackStyle | undefined { return this.internalPlayer.getTrackPlaybackStyle(track); }

  /**
   * How many times `track`'s animation plays before it holds its last frame;
   * `-1` loops forever. Set it after laying: an animation is laid looping
   * forever. On track 0 this is {@link loopCount}, kept across every switch.
   */
  public setTrackLoopCount(track: number, count: number): void { this.internalPlayer.setTrackLoopCount(track, count); }
  public getTrackLoopCount(track: number): number | undefined { return this.internalPlayer.getTrackLoopCount(track); }

  /** Whether `track`'s animation has played its loop count out and holds its last frame. A state. */
  public isTrackFinished(track: number): boolean { return this.internalPlayer.isTrackFinished(track); }

  /** Whether the last update wrapped `track`'s animation back to its start. A pulse, as {@link justLooped} is. */
  public trackJustLooped(track: number): boolean { return this.internalPlayer.trackJustLooped(track); }

  /**
   * How far into a crossfade on `track` the outgoing animation keeps firing
   * events: while its share, `1 - progress`, is at least `threshold`. The
   * default, `Infinity`, silences it the moment the fade begins.
   */
  public setTrackOutgoingEventThreshold(track: number, threshold: number): void {
    this.internalPlayer.setTrackOutgoingEventThreshold(track, threshold);
  }
  public getTrackOutgoingEventThreshold(track: number): number | undefined { return this.internalPlayer.getTrackOutgoingEventThreshold(track); }

  /**
   * Fade `track` to another animation over `durationMs`. On track 0 the
   * incoming animation takes over **from the call on**: it is
   * {@link currentAnimation}, its state is what {@link isFinished} reports, its
   * events fire, and it plays with the speed, direction and loop count set on
   * this player.
   */
  public crossfade(track: number, animationName: string, durationMs: number): void {
    this.internalPlayer.crossfade(track, animationName, durationMs);
  }

  /** Drive `track`'s alpha to `targetAlpha` over `durationMs`. Fading track 0 to 0 settles onto the setup pose. */
  public fadeTrack(track: number, targetAlpha: number, durationMs: number): void {
    this.internalPlayer.fadeTrack(track, targetAlpha, durationMs);
  }

  /** How far the fade on `track` has got, 0 to 1; `undefined` when it is not fading. */
  public getTrackFadeProgress(track: number): number | undefined { return this.internalPlayer.getTrackFadeProgress(track); }

  /** Stop the fade on `track`, leaving alpha and weights where they stand. */
  public cancelTrackFade(track: number): void { this.internalPlayer.cancelTrackFade(track); }

  /** The source carrying `track`'s animation (mid-crossfade, the incoming one); `undefined` when none. */
  public getTrackMainSource(track: number): number | undefined { return this.internalPlayer.getTrackMainSource(track); }

  /** Lay another animation on `track` at `weight` and return its handle, valid until the source is released. */
  public addTrackSource(track: number, animationName: string, weight: number): number {
    return this.internalPlayer.addTrackSource(track, animationName, weight);
  }

  /** A source's share within its track; weights are ratios. */
  public setSourceWeight(source: number, weight: number): void { this.internalPlayer.setSourceWeight(source, weight); }
  public getSourceWeight(source: number): number | undefined { return this.internalPlayer.getSourceWeight(source); }

  /** Seek one source. */
  public setSourceFrame(source: number, frame: number): void { this.internalPlayer.setSourceFrame(source, frame); }
  public getSourceFrame(source: number): number | undefined { return this.internalPlayer.getSourceFrame(source); }

  /** The weight at or above which `source` fires its events; only track 0's main source fires by default. */
  public setSourceEventThreshold(source: number, threshold: number): void { this.internalPlayer.setSourceEventThreshold(source, threshold); }
  public getSourceEventThreshold(source: number): number | undefined { return this.internalPlayer.getSourceEventThreshold(source); }

  // --- Transform ------------------------------------------------------------

  /**
   * Position / scale / rotate this player **relative to its {@link box} centre**.
   * `{}` centres it in the box.
   */
  public setTransform(t: {
    x?: number; y?: number; scaleX?: number; scaleY?: number; rotation?: number;
  }): void {
    this._x = t.x ?? 0;
    this._y = t.y ?? 0;
    this._scaleX = t.scaleX ?? 1;
    this._scaleY = t.scaleY ?? 1;
    this._rotation = t.rotation ?? 0;
  }

  /**
   * What {@link setTransform} last received, with its defaults filled in — the
   * same shape, so `setTransform(getTransform())` is a no-op.
   *
   * Note this is the *authored* placement, not where the player is on screen:
   * the box it is relative to may have moved since (a surface resize, an overlay
   * scroll), which is why the matrix is only composed at draw time.
   */
  public getTransform(): { x: number; y: number; scaleX: number; scaleY: number; rotation: number } {
    return { x: this._x, y: this._y, scaleX: this._scaleX, scaleY: this._scaleY, rotation: this._rotation };
  }

  /**
   * Fit the animation into this player's {@link box}: scaled by `fit`
   * (`contain`, `cover` or `none`) and placed by `align`, both from the
   * animation's authored canvas unless a `frame` is given. `setPlacement({})` is
   * `contain` and `center`.
   *
   * The fit follows the box, so a surface resize or an element's layout keeps the
   * animation in it. {@link setTransform}'s `x` and `y` are then added after the
   * fit, and its scale multiplies the fit's; {@link flipX} and {@link flipY} are
   * honoured, so an edge alignment stays against that edge when mirrored.
   *
   * Without a placement — the default, and what `null` puts back — the animation
   * is drawn at its authored scale with its origin at the box's centre.
   */
  public setPlacement(placement: SSPlayerPlacement | null): void {
    this._placement = placement ? { ...placement, frame: placement.frame ? { ...placement.frame } : undefined } : null;
    this._fitKey = null;
  }

  /** What {@link setPlacement} last received, or `null` when there is none. */
  public getPlacement(): SSPlayerPlacement | null {
    const p = this._placement;
    return p ? { fit: p.fit, align: p.align, frame: p.frame ? { ...p.frame } : undefined } : null;
  }

  /**
   * The authored canvas of the animation that is set up, as a box in
   * animation-local units (Y down) — what a fit measures when it is given no
   * `frame`. `null` until an animation is set up. It is the playing animation's
   * own canvas, and one pack's animations may differ.
   */
  public get canvasRect(): SSPlacementBox | null {
    const r = this.internalPlayer.getCanvasRect();
    return r ? { ...r } : null;
  }

  /**
   * Mirror the drawn animation horizontally.
   *
   * Distinct from `setTransform({ scaleX: -1 })` in two ways worth knowing.
   * `setTransform` REPLACES the whole placement (anything you omit goes back to
   * its default), so a later `setTransform` call would drop a flip expressed
   * that way; this survives. And it applies underneath the placement, in the
   * animation's own space, so it composes with — rather than fights — whatever
   * scale and rotation are set.
   */
  public get flipX(): boolean { return this.internalPlayer.flipX; }
  public set flipX(v: boolean) { this.internalPlayer.flipX = v; }

  /** Mirror the drawn animation vertically. See {@link flipX}. */
  public get flipY(): boolean { return this.internalPlayer.flipY; }
  public set flipY(v: boolean) { this.internalPlayer.flipY = v; }

  /**
   * Shift the drawn animation horizontally, in **animation-local pixels**, which
   * is not the same unit as {@link setTransform}'s `x`: this rides under the
   * placement, so it is scaled and rotated by it, and it nudges the artwork off
   * its authored origin rather than moving the player. Applied after
   * {@link flipX}, so flipping does not mirror the offset itself.
   */
  public get offsetX(): number { return this.internalPlayer.offsetX; }
  public set offsetX(v: number) { this.internalPlayer.offsetX = v; }

  /** Shift the drawn animation vertically (Y-down). See {@link offsetX}. */
  public get offsetY(): number { return this.internalPlayer.offsetY; }
  public set offsetY(v: number) { this.internalPlayer.offsetY = v; }

  /**
   * @internal The affine the renderer wants, in drawing-buffer pixels:
   * `[m00, m01, m10, m11, tx, ty]` = translate(boxCentre + xy) × rotate × scale,
   * matching GeometryBuilder.composeAffine. Rebuilt per frame because the box can
   * move underneath a transform that was set once.
   */
  public renderTransform(): Float32Array {
    const cos = Math.cos(this._rotation);
    const sin = Math.sin(this._rotation);
    const m = this._matrix;
    let originX = this.boxW / 2;
    let originY = this.boxH / 2;
    let fitScale = 1;
    if (this._placement) {
      this.solvePlacement();
      originX = this._fitX;
      originY = this._fitY;
      fitScale = this._fitScale;
    }
    m[0] = cos * this._scaleX * fitScale;   // m00
    m[1] = -sin * this._scaleY * fitScale;  // m01
    m[2] = sin * this._scaleX * fitScale;   // m10
    m[3] = cos * this._scaleY * fitScale;   // m11
    m[4] = this.boxX + originX + this._x; // tx
    m[5] = this.boxY + originY + this._y; // ty
    return m;
  }

  /** Solve the placement for the box's current size, only when an input has changed. */
  private solvePlacement(): void {
    const placement = this._placement!;
    const w = this.boxW;
    const h = this.boxH;
    const frame = placement.frame ?? this.internalPlayer.getCanvasRect();
    const flipX = this.internalPlayer.flipX;
    const flipY = this.internalPlayer.flipY;
    const key = this._fitKey;
    if (key && key.w === w && key.h === h && key.frame === frame && key.flipX === flipX && key.flipY === flipY) return;
    const solved = resolvePlacement(frame, w, h, { fit: placement.fit, align: placement.align, flipX, flipY });
    this._fitX = solved.x;
    this._fitY = solved.y;
    this._fitScale = solved.scale;
    this._fitKey = { w, h, frame, flipX, flipY };
  }

  // --- Per-frame ------------------------------------------------------------

  /** @internal Advance the timeline and drain its events. Driven by the Surface. */
  public update(deltaMs: number): void {
    // A held player still updates: nothing in it advances, but the children a
    // play() has just started over are put on their first frame by the update. So
    // this gates on `isTicking` (true across a pause) and not on "advancing". It is
    // also true after track 0 runs out while another track or a fade still has
    // to run. A stopped one advances nothing at all, so it can be skipped outright.
    if (!this.internalPlayer.isTicking) return;
    // internalPlayer.update() moves the timeline only while playing and not held;
    // otherwise it passes no events and reaches no frame — so skip polling and the
    // per-frame listeners then. Read the condition before the update, since the
    // update can change it.
    const advancing = !this.internalPlayer.isHeld;
    this.internalPlayer.update(deltaMs);
    if (!advancing) return;

    // Drain the events accumulated by this update (user-data / signal / audio +
    // animation end/loop) right away, while the runtime's passed-event buffer is
    // still valid. Must run on the same tick that advanced — including the tick a
    // non-looping animation finishes on.
    this.pollEvents();
    if (this.internalPlayer.destroyed) return;
    // A listener may have played again, and this tick is about to be drawn.
    this.internalPlayer.settleChildren();

    // Notify per-frame listeners, the point getPartTransform is valid for the new
    // frame. The update above only moved the playhead, and the Surface draws —
    // which is what evaluates a frame — after this, so evaluate it here first or
    // the listeners read the previous frame's world matrices.
    if (this._frameListeners.size > 0) {
      this.internalPlayer.evaluateDrawFrame();
      const f = this.internalPlayer.getFrameNo();
      this._frameListeners.emit(f);
    }
  }

  // --- Part overrides ---
  //
  // Thin pass-throughs to the core player, which owns the contract (see
  // InternalPlayerBase): part is a name or an index, false means the part is
  // unknown or the runtime rejected the call, and the runtime keeps the override
  // itself — nothing is re-applied per frame here.
  //
  // An override changes the output without changing the frame number. That is
  // invisible here because the Surface draws unconditionally: its ticker paints
  // every frame even while stopped, and a host driving frames by hand already
  // calls draw() itself. Nothing needs invalidating.

  /** Resolve a part name to its index, or -1 if the part is not in the current animation. */
  public findPartIndex(partName: string): number {
    return this.internalPlayer.findPartIndex(partName);
  }

  /** Number of parts in the current animation; indices run `0 .. count - 1`. */
  /**
   * Part names in part-index order, empty before an animation is set up.
   *
   * A part authored without a name reads as the empty string, so the list stays
   * aligned with the `partIndex` every event carries. `length` is the part
   * count — there is no separate accessor for it.
   */
  public getPartNames(): string[] {
    return this.internalPlayer.getPartNames();
  }

  /** Force-hide a part (or revert it to the animation), optionally cascading to its descendants. */
  public setPartVisibilityOverride(part: number | string, hide: boolean, cascade: boolean = false): boolean {
    return this.internalPlayer.setPartVisibilityOverride(part, hide, cascade);
  }

  /** Clear a part's visibility override (revert it to the animation). */
  public clearPartVisibilityOverride(part: number | string): boolean {
    return this.internalPlayer.clearPartVisibilityOverride(part);
  }

  /** Override a Normal part's colour with a single `0xRRGGBBAA` value (all four corners). */
  public setPartColorOverride(
    part: number | string,
    rgba: number,
    blendOp: SSBlendOp = SSBlendOp.Mix,
    priority: SSOverridePriority = SSOverridePriority.HoldUntilNextAnimation,
  ): boolean {
    return this.internalPlayer.setPartColorOverride(part, rgba, blendOp, priority);
  }

  /** Override a Normal part's colour with four `0xRRGGBBAA` corners (left-top, right-top, left-bottom, right-bottom). */
  public setPartColorOverrideCorners(
    part: number | string,
    corners: readonly [number, number, number, number],
    blendOp: SSBlendOp = SSBlendOp.Mix,
    priority: SSOverridePriority = SSOverridePriority.HoldUntilNextAnimation,
  ): boolean {
    return this.internalPlayer.setPartColorOverrideCorners(part, corners, blendOp, priority);
  }

  /** Clear a part's colour override (revert it to the animation). */
  public clearPartColorOverride(part: number | string): boolean {
    return this.internalPlayer.clearPartColorOverride(part);
  }

  /** Make a Normal / mask part draw a different cell, named by its cell map (without .ssce) and cell name. */
  public setPartCellOverride(
    part: number | string,
    cellmapName: string,
    cellName: string,
    priority: SSOverridePriority = SSOverridePriority.HoldUntilNextAnimation,
  ): boolean {
    return this.internalPlayer.setPartCellOverride(part, cellmapName, cellName, priority);
  }

  /** Clear a part's cell override (revert it to the animation). */
  public clearPartCellOverride(part: number | string): boolean {
    return this.internalPlayer.clearPartCellOverride(part);
  }

  /** Clear every per-part override on this player. */
  public clearAllPartOverrides(): boolean {
    return this.internalPlayer.clearAllPartOverrides();
  }

  /** Cell-map names in the loaded .ssab (for discovering cell-override targets). */
  public getCellmapNames(): string[] {
    return this.internalPlayer.getCellmapNames();
  }

  /** Cell names in the named cell map (for discovering cell-override targets). */
  public getCellNames(cellmapName: string): string[] {
    return this.internalPlayer.getCellNames(cellmapName);
  }

  /**
   * Runtime texture replacement: bind a new texture for a cell-map / external-
   * texture name (costume changes, dynamic expressions), or pass `null` to
   * restore the original. `cellmapName` is a {@link getReplaceableTextureNames}
   * entry — a cell-map name (`common`) or a TextureChange target file name
   * (`common.png`).
   *
   * `texture` is either a raw image source (an `ImageBitmap`, `HTMLImageElement`,
   * `HTMLCanvasElement`, `HTMLVideoElement`, …) — uploaded into a GL texture this
   * player owns and frees — or a ready {@link SSTextureEntry} you built and keep
   * ownership of. Either way it must be a same-size, same-layout atlas as the
   * original (UVs are normalized by the bound texture's size). When passing a
   * source whose dimensions cannot be inferred, give `width`/`height` explicitly.
   *
   * Instance children share this player's textures, so a name used by a child's
   * sub-animation is replaced there too.
   */
  public setCellmapTexture(
    cellmapName: string,
    texture: TexImageSource | SSTextureEntry | null,
    width?: number,
    height?: number,
  ): void {
    if (texture === null) {
      this.internalPlayer.setCellmapTexture(cellmapName, null);
      return;
    }
    // A ready entry is caller-owned — route through the core so it is stored,
    // not rebuilt. A raw source is uploaded (and owned) by the manager.
    if (isTextureEntry(texture)) {
      this.internalPlayer.setCellmapTexture(cellmapName, texture);
      return;
    }
    const [w, h] = sourceDimensions(texture, width, height);
    this.resourceManager.setOverrideTextureFromSource(hashString(cellmapName), texture, w, h);
  }

  /** The current runtime texture override for `cellmapName` (never the original), or undefined. */
  public getCellmapTexture(cellmapName: string): SSTextureEntry | undefined {
    return this.internalPlayer.getCellmapTexture(cellmapName) as SSTextureEntry | undefined;
  }

  /** Names {@link setCellmapTexture} can replace (cell-map names + TextureChange targets). */
  public getReplaceableTextureNames(): string[] {
    return this.internalPlayer.getReplaceableTextureNames();
  }

  // --- Part following: transform read-out ---

  /**
   * The part's current-frame transform as a 2D affine `[m00, m01, m10, m11, tx,
   * ty]` in animation-local (Y-down) space, or null if the part is unknown. Read
   * after a frame advanced (e.g. from onFrame). Pass `out` to avoid allocation.
   * Compose it with {@link renderTransform} to reach drawing-buffer pixels.
   */
  public getPartTransform(part: number | string, out?: Float32Array): Float32Array | null {
    return this.internalPlayer.getPartTransform(part, out);
  }

  /** Whether the part is hidden on the frame last drawn (its `hide`, a visibility override included), or null if unknown. */
  public isPartHidden(part: number | string): boolean | null {
    return this.internalPlayer.isPartHidden(part);
  }

  /**
   * Whether the part is a skinned (bone-bound) mesh, or null if unknown. Such a
   * part is a poor part-following target: its node transform — what
   * {@link getPartTransform} reports — sits near the character root, not on the
   * drawn mesh. Follow a NULL / bone / joint part placed there instead.
   */
  public isPartSkinnedMesh(part: number | string): boolean | null {
    return this.internalPlayer.isPartSkinnedMesh(part);
  }

  /**
   * The outline the part is drawn with on the frame last drawn, as four corners
   * `[ltx, lty, rtx, rty, lbx, lby, rbx, rby]` in the space
   * {@link getPartTransform} reports — or null when the part is unknown or
   * hidden, or draws nothing of its own (a Null, bone, Instance or Effect part).
   * Skew and vertex deform are included; a Mesh part reads the box around its
   * vertices. Pass `out` (a `Float32Array(8)`) to avoid allocation.
   */
  public getPartQuad(part: number | string, out?: Float32Array): SSPartQuad | null {
    return this.internalPlayer.getPartQuad(part, out);
  }

  /**
   * The index of the front-most part whose {@link getPartQuad} outline holds
   * `(x, y)` — a point in the space {@link getPartTransform} reports — among
   * `parts` (names or indices; every part when omitted), or -1 when none does.
   */
  public hitTestPart(x: number, y: number, parts?: ReadonlyArray<number | string>): number {
    return this.internalPlayer.hitTestPart(x, y, parts);
  }

  // --- Animation events ---
  //
  // Listeners are drained each frame by update() via pollEvents(). Each
  // registration returns an unsubscribe function. The runtime plays no audio —
  // onAudio hands the sound reference to the host (attach an IAudioManager such
  // as SSWebAudioManager to actually play it).

  /** Registers a user-data event listener. Returns an unsubscribe function. */
  public onUserData(listener: (e: SSUserDataEvent) => void): Unsubscribe {
    return this._userDataListeners.add(listener);
  }

  /** Registers a signal event listener (active signals only). Returns an unsubscribe function. */
  public onSignal(listener: (e: SSSignalEvent) => void): Unsubscribe {
    return this._signalListeners.add(listener);
  }

  /** Registers an audio event listener. Returns an unsubscribe function. */
  public onAudio(listener: (e: SSAudioEvent) => void): Unsubscribe {
    return this._audioListeners.add(listener);
  }

  /**
   * Fires when playback heads out — a `play()`, including one an autoplay or a
   * host script issued rather than the caller. Not a resume: lifting a pause
   * carries on, it does not start.
   */
  public onAnimationStarted(listener: () => void): Unsubscribe {
    return this._animStartedListeners.add(listener);
  }

  /** Fires once every configured loop has played. Never under an infinite loop count, nor on stop(). */
  public onAnimationFinished(listener: () => void): Unsubscribe {
    return this._animFinishedListeners.add(listener);
  }

  /** Fires on each loop boundary crossing. */
  public onAnimationLooped(listener: () => void): Unsubscribe {
    return this._animLoopedListeners.add(listener);
  }

  /**
   * Fires once per advanced frame from update(), after the timeline advanced and
   * its world matrices are final — the point at which {@link getPartTransform} is
   * valid for the new frame. Returns an unsubscribe function.
   */
  public onFrame(listener: (frame: number) => void): Unsubscribe {
    return this._frameListeners.add(listener);
  }

  /**
   * Drain and dispatch the events accumulated by the last runtime update:
   * user-data / signal / audio, plus animation end (edge) and loop (pulse).
   * Called from update() right after `internalPlayer.update()`, while the
   * runtime's passed-event buffer is still valid. Safe with no listeners / no
   * animation.
   */
  private pollEvents(): void {
    const mgr = this.internalPlayer.runtimeManager;

    const { looped, finished } = this.internalPlayer.pollPlaybackEvents();
    // Before any listener runs: one that sets up an animation clears them.
    const passed = mgr.capturePassedEvents();
    if (looped && this._animLoopedListeners.size > 0) {
      this._animLoopedListeners.emit();
    }
    if (finished && this._animFinishedListeners.size > 0 && !this.internalPlayer.destroyed) {
      this._animFinishedListeners.emit();
    }

    if (passed.length === 0) return;
    if (this._userDataListeners.size === 0 && this._signalListeners.size === 0 && this._audioListeners.size === 0) return;

    for (const event of passed) {
      // Read from the table of the animation whose source fired it, which is
      // not the set-up one after a crossfade on track 0 or for an overlay.
      if (this._userDataListeners.size > 0) this.dispatchUserData(event);
      if (this._signalListeners.size > 0) this.dispatchSignals(event);
      // Audio keys are reported whichever way the playhead is walking — the
      // observation channel is not the playback. SpriteStudio has no reverse
      // audio, so it is the backend that gates on {@link isPlayingForward}
      // (SSWebAudioManager.bindToPlayer does).
      if (this._audioListeners.size > 0) this.dispatchAudios(event);
    }
  }

  private dispatchUserData(event: SSPassedEvent): void {
    const mgr = this.internalPlayer.runtimeManager;
    const { source } = event;
    const n = mgr.getEventsOf(event)?.usersLength() ?? 0;
    for (let j = 0; j < n; j++) {
      // Asked for afresh each time: a listener may have grown WASM memory, which
      // detaches the view, bound another pack, or destroyed the player.
      const events = mgr.getEventsOf(event);
      if (!events) return;
      const user = events.users(j);
      const val = user?.value();
      if (!user || !val) continue;
      const partIndex = user.partIndex();
      const ev: SSUserDataEvent = { partIndex, partName: mgr.getPartName(partIndex), frameNo: events.frameIndex(), source };
      const intEntry = val.integer();
      if (intEntry) ev.integer = intEntry.value();
      const str = val.str();
      if (str !== null) ev.str = str;
      const rect = val.rect();
      if (rect) ev.rect = { left: rect.left(), top: rect.top(), right: rect.right(), bottom: rect.bottom() };
      const point = val.point();
      if (point) ev.point = { x: point.v1(), y: point.v2() };
      this._userDataListeners.emit(ev);
    }
  }

  private dispatchSignals(event: SSPassedEvent): void {
    const mgr = this.internalPlayer.runtimeManager;
    const { source } = event;
    const n = mgr.getEventsOf(event)?.signalsLength() ?? 0;
    for (let i = 0; i < n; i++) {
      const events = mgr.getEventsOf(event);
      if (!events) return;
      const sig = events.signals(i);
      const val = sig?.value();
      if (!sig || !val) continue;
      if (!val.active()) continue;

      const params: Record<string, boolean | number | string> = {};
      const paramCount = val.paramsLength();
      for (let p = 0; p < paramCount; p++) {
        const param = val.params(p);
        if (!param) continue;
        const paramId = param.paramId();
        if (paramId === null) continue;
        let boxed: boolean | number | string | undefined;
        switch (param.valueType()) {
          case ssFormat.SignalCommandParamValue.Bool:
            boxed = (param.value(new ssFormat.BoolValueEntry()) as ssFormat.BoolValueEntry | null)?.value(); break;
          case ssFormat.SignalCommandParamValue.Index:
          case ssFormat.SignalCommandParamValue.Integer:
            boxed = (param.value(new ssFormat.IntValueEntry()) as ssFormat.IntValueEntry | null)?.value(); break;
          case ssFormat.SignalCommandParamValue.Floating:
            boxed = (param.value(new ssFormat.FloatValueEntry()) as ssFormat.FloatValueEntry | null)?.value(); break;
          case ssFormat.SignalCommandParamValue.Text: {
            const s = (param.value(new ssFormat.StringValueEntry()) as ssFormat.StringValueEntry | null)?.value();
            boxed = s ?? undefined; break;
          }
          default: continue;
        }
        if (boxed !== undefined) params[paramId] = boxed;
      }

      const partIndex = sig.partIndex();
      const ev: SSSignalEvent = {
        partIndex,
        partName: mgr.getPartName(partIndex),
        frameNo: events.frameIndex(),
        active: true,
        commandId: val.commandId(),
        params,
        source,
      };
      this._signalListeners.emit(ev);
    }
  }

  private dispatchAudios(event: SSPassedEvent): void {
    const mgr = this.internalPlayer.runtimeManager;
    const { source } = event;
    const n = mgr.getEventsOf(event)?.audiosLength() ?? 0;
    for (let j = 0; j < n; j++) {
      const events = mgr.getEventsOf(event);
      if (!events) return;
      const audio = events.audios(j);
      const val = audio?.value();
      if (!audio || !val) continue;
      const partIndex = audio.partIndex();
      const ev: SSAudioEvent = {
        partIndex,
        partName: mgr.getPartName(partIndex),
        frameNo: events.frameIndex(),
        soundListNameHash: val.soundListNameHash(),
        soundNameHash: val.soundNameHash(),
        soundName: val.soundName(),
        loopNum: val.loopNum(),
        source,
      };
      this._audioListeners.emit(ev);
    }
  }

  public get audioManager(): IAudioManager | null {
    return this.internalPlayer.audioManager;
  }
  public set audioManager(v: IAudioManager | null) {
    this.internalPlayer.audioManager = v;
  }

  /**
   * Remove this player from its surface and free **its own** resources: the core
   * player's WASM allocation (SSAB resource, runtime context, instance/effect slot
   * handles) and its textures.
   *
   * It does not touch anything the Surface owns — the renderer's GL objects and the
   * context outlive it, so tearing one player down never blanks its siblings.
   */
  public destroy(): void {
    this.surface.remove(this);
    this.onDestroy?.();
    this.internalPlayer?.destroy();
    this._ownAudio?.close();
    this.resourceManager.destroy();
  }
}

/** True for a ready {@link SSTextureEntry} (carries a WebGLTexture), false for a raw image source. */
function isTextureEntry(v: TexImageSource | SSTextureEntry): v is SSTextureEntry {
  return typeof (v as SSTextureEntry).tex !== 'undefined';
}

/**
 * Pixel dimensions of a texture source, preferring explicit `w`/`h` when given
 * and otherwise reading the source's own (intrinsic for images/videos). Falls
 * back to 0, which the caller can treat as "unknown" — a mis-sized override
 * samples a shifted region rather than crashing.
 */
function sourceDimensions(source: TexImageSource, w?: number, h?: number): [number, number] {
  if (w !== undefined && h !== undefined) return [w, h];
  const anySrc = source as unknown as {
    naturalWidth?: number; naturalHeight?: number;
    videoWidth?: number; videoHeight?: number;
    width?: number; height?: number;
  };
  const width = w ?? anySrc.naturalWidth ?? anySrc.videoWidth ?? anySrc.width ?? 0;
  const height = h ?? anySrc.naturalHeight ?? anySrc.videoHeight ?? anySrc.height ?? 0;
  return [width, height];
}

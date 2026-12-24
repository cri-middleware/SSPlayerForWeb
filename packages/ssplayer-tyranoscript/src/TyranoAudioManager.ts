import type { IAudioManager, SoundAsset, SSPlayer, Unsubscribe } from '@spritestudio/ssplayer-webgl';
import { resolveDataPath } from './storagePath.js';

// SS audio routed through TyranoScript's bundled **howler.js** (`window.Howl`).
// The SS runtime plays no sound itself: it emits `onAudio` events (sound
// name + loop count) and the host plays them. We use howler directly rather
// than `[playse]` because a KAG tag would try to advance the scenario
// (`nextOrder`) — playing straight through howler can never disturb scenario
// flow, and howler is always present in a TyranoScript project.
//
// Sound files live in the Tyrano project (default `data/sound/`); an SS sound
// name maps to `<dir>/<name>` under `data/`, in any format TyranoScript plays,
// resolved the way every other path in this adapter is, unless a custom `resolve` is given. With `source: 'ssab'`
// the pack's own files play instead: beside the `.ssab`, or embedded in it.
//
// One manager per player. The player's own teardown calls `stopAll()` on its
// manager, which is right for its sounds and wrong for anyone else's — with a
// shared manager, `[ss_free]` on one character would silence every other one.

/** The engine's SE volume (0..1), read the way `[playse]` reads it. */
function engineSeVolume(): number {
  const g = globalThis as {
    TYRANO?: { kag?: { config?: Record<string, unknown> } };
    $?: { parseVolume?: (volume: unknown) => number };
  };
  const setting = g.TYRANO?.kag?.config?.defaultSeVolume;
  if (setting === undefined || setting === '') return 1;
  const volume = typeof g.$?.parseVolume === 'function' ? g.$.parseVolume(setting) : Number(setting) / 100;
  return Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;
}

/** Minimal shape of the howler `Howl` we use (avoids a howler dependency). */
interface HowlLike {
  /** Start a new sound, or with an id, play that one again. Returns the id. */
  play(id?: number): number;
  stop(): HowlLike;
  volume(v: number): HowlLike;
  on(event: 'end', listener: () => void, id?: number): HowlLike;
  /** Without a listener, drops every `end` listener. */
  off(event: 'end', listener?: () => void, id?: number): HowlLike;
  unload(): void;
}
interface HowlCtor {
  new (opts: {
    src: string[];
    format?: string[];
    volume?: number;
    onload?: () => void;
    onloaderror?: () => void;
  }): HowlLike;
}

/** The formats TyranoScript plays, in the order a sound without an extension is looked for. */
const TYRANO_FORMATS = ['ogg', 'mp3', 'm4a', 'wav'];

/** Which file a sound turned out to be, so only the first player has to look. */
const foundFiles = new Map<string, string>();

/** Where the sound files come from: a folder under `data/`, or the converted `.ssab`. */
export type TyranoSoundSource = 'folder' | 'ssab';

export interface TyranoAudioOptions {
  /**
   * `'folder'` (default) looks a sound up by name in `dir`. `'ssab'` plays the
   * files the conversion produced: the ones beside the `.ssab`, or embedded in it.
   */
  source?: TyranoSoundSource;
  /** Folder under `data/` holding the sound files. Default `'sound'`. */
  dir?: string;
  /** The one extension to look for. Default: any format TyranoScript plays. */
  ext?: string;
  /** Master volume (0..1) applied to SS-triggered sounds. Default `1`. */
  volume?: number;
  /**
   * The game's SE volume (0..1), multiplied in when a sound starts and on
   * {@link TyranoAudioManager.refreshVolume}. Default: the engine's own
   * `config.defaultSeVolume` — what the config screen's slider sets through
   * `[seopt]`, and what `[playse]` plays at.
   */
  seVolume?: () => number;
  /** Map an SS sound name to a URL. Overrides `dir`/`ext` when provided. */
  resolve?: (name: string) => string;
}

export class TyranoAudioManager implements IAudioManager {
  private readonly howls = new Map<string, HowlLike>();
  /** What the pack said about each sound, by name. Filled only for `source: 'ssab'`. */
  private readonly packSounds = new Map<string, { url: string; format?: string[]; embedded: boolean }>();

  /** Play counts asked for while a sound's file is still being looked for, by the key in `howls`. */
  private readonly waiting = new Map<string, number[]>();

  constructor(private readonly opts: TyranoAudioOptions = {}) {}

  /** The URLs a sound may be at, in the order to try them. The first is its key in `howls`. */
  private urlsFor(name: string): string[] {
    const fromPack = this.packSounds.get(name);
    if (fromPack) return [fromPack.url];
    if (this.opts.resolve) return [this.opts.resolve(name)];
    const extensions = this.opts.ext ? [this.opts.ext] : TYRANO_FORMATS;
    const files = /\.[a-z0-9]+$/i.test(name) ? [name] : extensions.map((ext) => `${name}.${ext}`);
    return files.map((file) => resolveDataPath(`${this.opts.dir ?? 'sound'}/${file}`));
  }

  /** What a sound plays at right now: this manager's volume × the game's SE volume. */
  private currentVolume(): number {
    // howler takes a volume above 1 at construction as it is, and amplifies.
    const own = Math.max(0, Math.min(1, this.opts.volume ?? 1));
    return own * (this.opts.seVolume ?? engineSeVolume)();
  }

  private howlFor(name: string): HowlLike | null {
    const urls = this.urlsFor(name);
    const existing = this.howls.get(urls[0]);
    if (existing) return existing;
    const Howl = (globalThis as { Howl?: HowlCtor }).Howl;
    if (!Howl) {
      console.warn('[TyranoAudioManager] window.Howl (howler.js) not found — is this running inside TyranoScript?');
      return null;
    }
    this.waiting.set(urls[0], []);
    const found = foundFiles.get(urls[0]);
    return this.open(Howl, urls[0], found ? [found] : urls, this.packSounds.get(name)?.format);
  }

  /** Load the first URL; when it is missing or the browser cannot play it, go on to the next. */
  private open(Howl: HowlCtor, key: string, [url, ...rest]: string[], format?: string[]): HowlLike {
    const h: HowlLike = new Howl({
      src: [url],
      format,
      volume: this.currentVolume(),
      onload: () => {
        if (this.howls.get(key) !== h) return;
        this.waiting.delete(key);
        if (url !== key) foundFiles.set(key, url);
      },
      onloaderror: () => {
        if (this.howls.get(key) !== h) return;
        const plays = this.waiting.get(key) ?? [];
        if (rest.length === 0) {
          this.waiting.delete(key);
          console.warn(`[TyranoAudioManager] could not load the sound "${key}"${key === url ? '' : ' in any format'}.`);
          return;
        }
        h.unload();
        const next = this.open(Howl, key, rest, format);
        for (const loopNum of plays) this.start(next, loopNum);
      },
    });
    this.howls.set(key, h);
    return h;
  }

  /**
   * Preload the animation's sounds (called by the core on `setAnimation` while an
   * audio manager is attached). howler lazily loads on construction, so we just
   * build a `Howl` per sound; playback later reuses it without a fetch stall.
   */
  async preload(sounds: SoundAsset[]): Promise<void> {
    for (const s of sounds) {
      if (this.opts.source === 'ssab') this.addPackSound(s);
      this.howlFor(s.name);
    }
  }

  private addPackSound({ name, path, bytes }: SoundAsset): void {
    if (this.packSounds.has(name)) return;
    if (!bytes) {
      this.packSounds.set(name, { url: path, embedded: false });
      return;
    }
    // howler reads the codec off the URL's extension, which a blob URL has not got.
    const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase();
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>]));
    this.packSounds.set(name, { url, format: ext ? [ext] : undefined, embedded: true });
  }

  private forgetPackSound(name: string): void {
    const sound = this.packSounds.get(name);
    if (sound?.embedded) URL.revokeObjectURL(sound.url);
    this.packSounds.delete(name);
  }

  /**
   * Play one SS sound `loopNum` times. Despite its name, `loopNum` is a play
   * count, 1 or more: SpriteStudio audio has no infinite loop, so every sound
   * ends on its own. Each further play starts when the previous one ends.
   */
  play(name: string, loopNum = 1): void {
    const h = this.howlFor(name);
    if (!h) return;
    this.waiting.get(this.urlsFor(name)[0])?.push(loopNum);
    this.start(h, loopNum);
  }

  private start(h: HowlLike, loopNum: number): void {
    h.volume(this.currentVolume());
    let more = Math.max(1, loopNum) - 1;
    const id = h.play();
    if (more === 0) return;
    const again = (): void => {
      if (more-- > 0) h.play(id);
      else h.off('end', again, id);
    };
    h.on('end', again, id);
  }

  /**
   * Re-apply the volume to every sound this manager holds — a looping one keeps
   * playing at whatever volume it started with otherwise. Call after the game's
   * SE volume changes.
   */
  refreshVolume(): void {
    const volume = this.currentVolume();
    for (const h of this.howls.values()) h.volume(volume);
  }

  release(names: string[]): void {
    for (const name of names) {
      const [key] = this.urlsFor(name);
      this.howls.get(key)?.unload();
      this.howls.delete(key);
      this.waiting.delete(key);
      this.forgetPackSound(name);
    }
  }

  releaseAll(): void {
    for (const h of this.howls.values()) h.unload();
    this.howls.clear();
    this.waiting.clear();
    for (const name of [...this.packSounds.keys()]) this.forgetPackSound(name);
  }

  /** Stop every sound this manager is playing, and the plays still due after them. */
  stopAll(): void {
    for (const h of this.howls.values()) h.off('end').stop();
    for (const plays of this.waiting.values()) plays.length = 0;
  }

  /**
   * Attach to a player: set it as the player's audio manager (so `setAnimation`
   * preloads through us) and play each `onAudio` event. Returns the `onAudio`
   * unsubscribe. Call BEFORE `setAnimation`.
   *
   * Sounds only while the playhead walks **forwards**: SpriteStudio has no
   * reverse audio. The player reports
   * every key it crosses either way — the gate belongs here, on the playing.
   * Nor does a key on the frame a seek landed on: the playhead did not cross it.
   */
  bindToPlayer(player: SSPlayer): Unsubscribe {
    player.audioManager = this;
    return player.onAudio((e) => {
      if (e.soundName && player.isPlayingForward && !player.isSeekLanding(e.frameNo)) this.play(e.soundName, e.loopNum);
    });
  }
}

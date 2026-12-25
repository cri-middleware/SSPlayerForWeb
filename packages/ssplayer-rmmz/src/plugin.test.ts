import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initializeWasm } from '@spritestudio/ssplayer-webgl';
import { CONVERTER_WASM, RUNTIME_WASM, convert, sdkProject } from '../../ssplayer-core/test/real-runtime.js';

// The plugin commands against the real runtime, picture bridge and player, on
// the SDK's Ringo. Only the MZ host, the GL textures, the renderer and the boot
// are faked. Skipped without the converter WASM, the runtime WASM or the SDK
// submodule.

vi.mock('./SSPlayerRenderer.js', () => ({ registerSSPlayerRenderer: () => {}, SSPlayerRenderer: class {} }));
vi.mock('./rmmz/boot.js', () => ({ isWasmOk: () => true, installWasmBootGate: () => {} }));
vi.mock('./rmmz/autoImport.js', () => ({ installAutoImport: () => {} }));
vi.mock('./rmmzGlobals.js', () => ({
  getMZGl: () => ({}), getSelfScriptDir: () => '', getPIXI: () => null, getMZRenderer: () => null,
  getImageManager: () => null, hasEncryptedImages: () => false, isMZ: () => true,
}));
vi.mock('./rmmz/RMMZResourceManager.js', () => ({
  RMMZResourceManager: class {
    async loadTexture() {}
    getTexture() { return undefined; }
    reset() {}
    destroy() {}
  },
}));

const RINGO = sdkProject('Ringo');
const commands: Record<string, (args: Record<string, string>) => void> = {};
const pictures = new Map<number, any>();

class Game_Picture {}
class Sprite {
  children: unknown[] = [];
  addChild(c: unknown) { this.children.push(c); return c; }
  removeChild(c: unknown) { this.children.splice(this.children.indexOf(c), 1); }
  destroy() {}
}
class Sprite_Picture extends Sprite {
  visible = true;
  constructor(public _pictureId: number) { super(); }
  picture() { return pictures.get(this._pictureId) ?? null; }
  updateBitmap() {}
}
class Window_Message {
  startMessage() {}
  updateMessage() { return true; }
  terminateMessage() {}
}

describe.skipIf(!existsSync(RUNTIME_WASM) || !existsSync(CONVERTER_WASM) || !existsSync(RINGO))('plugin commands', () => {
  beforeAll(async () => {
    Object.assign(globalThis, {
      PIXI: {}, Sprite, Game_Picture, Sprite_Picture, Window_Message,
      SceneManager: { onSceneTerminate() {} },
      PluginManager: { registerCommand: (_: string, name: string, run: (typeof commands)[string]) => { commands[name] = run; } },
      $gameScreen: { picture: (id: number) => pictures.get(id) ?? null },
    });
    await initializeWasm(readFileSync(RUNTIME_WASM));
    const ssab = (await convert(RINGO)).get('Ringo.ssab')!;
    vi.stubGlobal('fetch', async () => new Response(ssab.slice() as BodyInit));
    await import('./plugin.js');
  }, 120_000);

  /** A picture looping `idle`, loaded and on screen. */
  async function showPicture(id: number) {
    pictures.set(id, new Game_Picture());
    const run = (name: string, args: Record<string, string>) => commands[name]({ pictureId: String(id), ...args });
    const shown = { ssab: 'x/Ringo.ssab', animation: 'wait1', loop: '-1' };
    run('setSSAsPicture', shown);
    const sprite = new Sprite_Picture(id) as any;
    sprite.updateBitmap();
    const player = sprite._ssChild.player;
    await vi.waitFor(() => expect(player.isPlaying).toBe(true));
    const step = (frames: number) => {
      for (let i = 0; i < frames; i++) { sprite.updateBitmap(); sprite._ssChild.update(); }
    };
    step(1);
    return { run, player, step, shown, data: () => pictures.get(id).ssData() };
  }

  // The follow-up that returns to the picture's own animation is cancelled by
  // the command, and the picture's data does not change, so nothing else would.
  const interrupted: [string, Record<string, string>][] = [
    ['playSSOnce', { animation: 'walk' }],
    ['playSSSequence', { animations: 'walk,dance' }],
  ];
  describe.each(interrupted)('back to the picture\'s own animation during %s', (oneShot, args) => {
    it.each([
      ['a cut', 11, { transition: '0' }],
      ['a crossfade', 12, { transition: '100' }],
    ] as const)('by changeSSAnimation, with %s', async (_, id, how) => {
      const { run, player, step, data } = await showPicture(id);
      run(oneShot, args);
      step(5);
      expect(player.currentAnimation).toBe('walk');

      run('changeSSAnimation', { animation: 'wait1', ...how });
      step(1000);
      expect(player.currentAnimation).toBe('wait1');
      expect(player.loopCount).toBe(-1);
      expect(player.isPlaying).toBe(true);
      expect(data().animation).toBe('wait1');
    });

    it('by setSSAsPicture', async () => {
      const { run, player, step, shown } = await showPicture(13);
      run(oneShot, args);
      step(5);
      run('setSSAsPicture', shown);
      step(1000);
      expect(player.currentAnimation).toBe('wait1');
      expect(player.isPlaying).toBe(true);
    });
  });

  it('takes the new loop count when changeSSAnimation gives one', async () => {
    const { run, player, step } = await showPicture(14);
    run('playSSOnce', { animation: 'walk' });
    step(5);
    run('changeSSAnimation', { animation: 'wait1', loop: '1' });
    step(1000);
    expect(player.currentAnimation).toBe('wait1');
    expect(player.isPlaying).toBe(false);
  });

  // stopSS and playSS drop the way back, and leave the player where it is.
  it.each(['stopSS', 'playSS'])('goes back to the picture\'s animation though %s ended the one-shot', async (command) => {
    const { player, run, step } = await showPicture(command === 'stopSS' ? 61 : 62);
    const other = player.getAnimationNames().find((name: string) => name !== 'wait1')!;
    run('playSSOnce', { animation: other });
    step(2);
    run(command, {});
    step(2);
    expect(player.currentAnimation).toBe(other);
    run('changeSSAnimation', { animation: 'wait1' });
    step(2);
    expect(player.currentAnimation).toBe('wait1');
    expect(player.isPlaying).toBe(true);

    const setAnimation = vi.spyOn(player, 'setAnimation');
    run('changeSSAnimation', { animation: 'wait1' });
    step(2);
    expect(setAnimation).not.toHaveBeenCalled();
  });

  it('does not restart an animation nothing interrupted', async () => {
    const { run, player, step } = await showPicture(15);
    step(10);
    const play = vi.spyOn(player, 'play');
    run('changeSSAnimation', { animation: 'wait1' });
    step(1);
    expect(play).not.toHaveBeenCalled();
  });
});

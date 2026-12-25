import { describe, expect, it, vi } from 'vitest';

// The MZ host calls update() from its sprite's update(), and MZ renders us — which
// is what evaluates a frame — only after that. Followers and onFrame listeners
// driven from update() therefore read the world matrices of the frame rendered
// last time unless update() evaluates the new one first.
//
// No PIXI global here, so SSPlayer extends a plain class and skips the renderer
// plugin; the core is faked down to what update() touches.

const fake = vi.hoisted(() => ({ order: [] as string[], followers: 0 }));

vi.mock('@spritestudio/ssplayer-webgl', async () => ({
  // The real one, from source: listener dispatch is what onFrame rides on.
  ListenerSet: (await import('../../ssplayer-core/src/ListenerSet.js')).ListenerSet,
  SSWebGLResourceManager: class {
    constructor(_gl: unknown) {}
  },
  DirectInternalPlayer: class {
    isPlaying = true;
    isTicking = true;
    isHeld = false;
    runtimeManager = { capturePassedEvents: () => [] };
    update = vi.fn(() => fake.order.push('update'));
    settleChildren = vi.fn();
    evaluateDrawFrame = vi.fn(() => fake.order.push('evaluate'));
    pollPlaybackEvents = vi.fn(() => ({ looped: false, finished: false }));
    getFrameNo = vi.fn(() => 0);
    constructor(_rm: unknown) {}
  },
  SSPartFollower: class {
    get size() {
      return fake.followers;
    }
    update = vi.fn(() => fake.order.push('follow'));
    constructor(_source: unknown, _adapter: unknown) {}
  },
  initializeWasm: vi.fn(),
  hashString: vi.fn(() => 0),
  SSBlendOp: {},
  ssFormat: {},
  SSOverridePriority: { HoldUntilNextAnimation: 1 },
}));

const { SSPlayer } = await import('./SSPlayer.js');

function makePlayer(followers: number) {
  fake.order.length = 0;
  fake.followers = followers;
  return new SSPlayer({} as WebGLRenderingContext);
}

describe('event listeners', () => {
  it('hear what the update reported though the first of them sets up an animation', () => {
    const player = makePlayer(0);
    const order: string[] = [];
    const ip = player.internalPlayer as unknown as {
      pollPlaybackEvents: () => { looped: boolean; finished: boolean };
      runtimeManager: { capturePassedEvents: () => unknown[]; getEventsOf: () => unknown; getPartName: () => string };
    };
    ip.pollPlaybackEvents = () => ({ looped: true, finished: true });
    ip.runtimeManager.capturePassedEvents = () => {
      order.push('read');
      return [{ source: 3 }];
    };
    ip.runtimeManager.getPartName = () => 'part';
    ip.runtimeManager.getEventsOf = () => ({
      frameIndex: () => 5,
      usersLength: () => 1,
      users: () => ({
        partIndex: () => 0,
        value: () => ({ integer: () => null, str: () => 'key', rect: () => null, point: () => null }),
      }),
      signalsLength: () => 0,
      audiosLength: () => 0,
    });
    player.onAnimationFinished(() => order.push('finished'));
    player.onAnimationLooped(() => order.push('looped'));
    player.onUserData((event) => order.push(`user data ${event.str} from ${event.source}`));

    (player as unknown as { pollEvents(): void }).pollEvents();

    expect(order).toEqual(['read', 'looped', 'finished', 'user data key from 3']);
  });
});

describe('SSPlayer.update', () => {
  it('evaluates the frame before it drives followers and onFrame', () => {
    const player = makePlayer(1);
    player.onFrame(() => fake.order.push('listener'));

    player.update(16);

    expect(fake.order).toEqual(['update', 'evaluate', 'follow', 'listener']);
  });

  it('evaluates for an onFrame listener alone', () => {
    const player = makePlayer(0);
    player.onFrame(() => fake.order.push('listener'));

    player.update(16);

    expect(fake.order).toEqual(['update', 'evaluate', 'listener']);
  });

  it('evaluates nothing ahead of the render when nothing reads', () => {
    const player = makePlayer(0);

    player.update(16);

    expect(fake.order).toEqual(['update']);
  });
});

describe('setCellmapTexture', () => {
  const bitmap = (name: string) => {
    const listeners: ((b: unknown) => void)[] = [];
    const self = {
      canvas: name, width: 1, height: 1, isReady: () => false, isError: () => false,
      addLoadListener: (listener: (b: unknown) => void) => { listeners.push(listener); },
    };
    return { self: self as never, finish: () => listeners.forEach((listener) => listener(self)) };
  };
  const wire = () => {
    const player = makePlayer(0);
    const upload = vi.fn();
    Object.assign(player.internalPlayer, { destroyed: false, setCellmapTexture: vi.fn() });
    Object.assign(player.resourceManager, { setOverrideTextureFromSource: upload });
    return { player, upload };
  };

  it('uploads a bitmap once it has loaded, and only the last one asked for', () => {
    const { player, upload } = wire();
    const [a, b] = [bitmap('a'), bitmap('b')];
    player.setCellmapTexture('c', a.self);
    player.setCellmapTexture('c', b.self);
    b.finish();
    a.finish();
    expect(upload).toHaveBeenCalledExactlyOnceWith(0, 'b', 1, 1);
  });

  it('keeps the original restored while the bitmap was loading', () => {
    const { player, upload } = wire();
    const a = bitmap('a');
    player.setCellmapTexture('c', a.self);
    player.setCellmapTexture('c', null);
    a.finish();
    expect(upload).not.toHaveBeenCalled();
  });

  it('drops a bitmap that loads after the player was destroyed', () => {
    const { player, upload } = wire();
    const a = bitmap('a');
    player.setCellmapTexture('c', a.self);
    Object.assign(player.internalPlayer, { destroyed: true });
    a.finish();
    expect(upload).not.toHaveBeenCalled();
  });
});

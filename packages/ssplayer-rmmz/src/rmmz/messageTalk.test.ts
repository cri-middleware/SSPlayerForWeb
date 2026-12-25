import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { player, playAnimation } = vi.hoisted(() => {
  const player = { currentAnimation: 'idle', getAnimationNames: () => ['idle', 'talk', 'wave'] };
  // As the real one: a name the pack does not have plays the first animation.
  const playAnimation = vi.fn((p: typeof player, name: string) => {
    p.currentAnimation = p.getAnimationNames().includes(name) ? name : 'idle';
    return true;
  });
  return { player, playAnimation };
});
vi.mock('@spritestudio/ssplayer-webgl', () => ({ applyPartOverrides: () => {}, applySavedTracks: () => {} }));
vi.mock('./liveRegistry.js', () => ({ getLivePlayer: () => player }));
vi.mock('./playAnimation.js', () => ({ playAnimation }));

const { clearSSTalk, installMessageTalk, setSSTalk } = await import('./messageTalk.js');

class Window_Message {
  startMessage() {}
  updateMessage() { return true; }
  terminateMessage() {}
}

describe('the talk swap', () => {
  let speaker = '';
  beforeEach(() => {
    playAnimation.mockClear();
    Object.assign(globalThis, { Window_Message, $gameMessage: { speakerName: () => speaker }, $gameScreen: null });
    installMessageTalk();
  });
  afterEach(() => clearSSTalk(1));

  // Restarted on every frame, the picture stood still on frame 0.
  it.each(['', 'typo'])('plays the first animation once for the idle name "%s"', (idle) => {
    player.currentAnimation = 'wave';
    setSSTalk(1, 'Alice', 'talk', idle);
    const message = new Window_Message();

    speaker = 'Bob';
    for (let frame = 0; frame < 3; frame++) message.updateMessage();
    expect(playAnimation).toHaveBeenCalledOnce();
    expect(player.currentAnimation).toBe('idle');

    speaker = 'Alice';
    for (let frame = 0; frame < 3; frame++) message.updateMessage();
    expect(playAnimation).toHaveBeenCalledTimes(2);
    expect(player.currentAnimation).toBe('talk');
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';

const lost = vi.hoisted(() => vi.fn());

vi.mock('./SSSurface.js', () => ({
  SSSurface: class {
    gl = { isContextLost: () => false, getExtension: () => ({ loseContext: lost }) };
    resize = vi.fn();
    draw = vi.fn();
    destroy = vi.fn();
  },
}));

import { SSOverlay } from './SSOverlay.js';
import { SSPlayer } from './SSPlayer.js';

describe('SSOverlay', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not play the time a hidden tab was away', () => {
    let frame: FrameRequestCallback = () => {};
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frame = cb; return 1; });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);

    const overlay = SSOverlay.getOrCreate('hidden-tab');
    const player = { visible: true, update: vi.fn(), setBox: vi.fn() };
    (overlay as unknown as { entries: Map<unknown, HTMLElement> }).entries.set(player, document.createElement('div'));

    now = 1016;
    frame(1016);
    expect(player.update).toHaveBeenLastCalledWith(16);

    // A minute in the background: no animation frames, then the tab comes back.
    now = 61016;
    document.dispatchEvent(new Event('visibilitychange'));
    now = 61032;
    frame(61032);
    expect(player.update).toHaveBeenLastCalledWith(16);

    overlay.destroy();
  });

  it('marks its surface as the shared overlay, so several elements draw there without a warning', () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const overlay = SSOverlay.getOrCreate('shared-overlay');
    expect(overlay.surface.sharedOverlay).toBe(true);
    overlay.destroy();
  });

  it('gives its context back when destroyed', () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const overlay = SSOverlay.getOrCreate('context');
    lost.mockClear();
    overlay.destroy();
    expect(lost).toHaveBeenCalledTimes(1);
    expect(overlay.canvas.isConnected).toBe(false);
  });

  // Left tracked, a destroyed player threw on every tick, before the next frame
  // was asked for, and the whole overlay stopped.
  it.each(['between frames', 'from a listener during the update'])('goes on drawing the others when a player is destroyed %s', (when) => {
    let frame: FrameRequestCallback | null = null;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frame = cb; return 1; });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const unobserve = vi.fn();
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve = unobserve; disconnect() {} });
    const next = () => { const cb = frame!; frame = null; cb(performance.now()); };
    const makePlayer = () => {
      const player = Object.assign(Object.create(SSPlayer.prototype) as SSPlayer, {
        surface: { remove: () => {} },
        internalPlayer: { destroy: vi.fn() },
        resourceManager: { destroy: () => {} },
        visible: true,
        setBox: vi.fn(),
        update: vi.fn(() => {
          if (vi.mocked(player.internalPlayer.destroy).mock.calls.length > 0) throw new Error('null pointer passed to rust');
        }),
      });
      return player;
    };

    const overlay = SSOverlay.getOrCreate('destroyed-player');
    const [first, gone, last] = [makePlayer(), makePlayer(), makePlayer()];
    const el = document.createElement('div');
    for (const player of [first, gone, last]) {
      overlay.attach(player === gone ? el : document.createElement('div'), player);
      player.visible = true;
    }
    if (when === 'between frames') gone.destroy();
    else vi.mocked(first.update).mockImplementationOnce(() => gone.destroy());

    next();
    next();
    expect(last.update).toHaveBeenCalledTimes(2);
    expect(frame).not.toBeNull();
    expect(overlay.size).toBe(2);
    expect(unobserve).toHaveBeenCalledExactlyOnceWith(el);

    overlay.destroy();
  });

  // An observer reports an element once when it starts on it, and then on changes.
  it('shows a player added to an element that is already on screen', () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    let report: (records: { target: Element; isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb: typeof report) { report = cb; }
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    const overlay = SSOverlay.getOrCreate('shared-element');
    const makePlayer = () => Object.assign(Object.create(SSPlayer.prototype) as SSPlayer, { visible: true });
    const [first, second, other] = [makePlayer(), makePlayer(), makePlayer()];
    const el = document.createElement('div');
    overlay.attach(el, first);
    expect(first.visible).toBe(false);
    report([{ target: el, isIntersecting: true }]);

    overlay.attach(el, second);
    overlay.attach(document.createElement('div'), other);
    expect([first.visible, second.visible, other.visible]).toEqual([true, true, false]);
    for (const player of [first, second, other]) overlay.detach(player);
    overlay.destroy();
  });
});

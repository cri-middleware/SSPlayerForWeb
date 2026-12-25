import { GpuBlendModesToPixi, type Renderer } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { SS_BLEND_MODE_NAMES } from './SSBlendModes.js';
import { SSPlayer } from './SSPlayer.js';

vi.mock('@spritestudio/ssplayer-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@spritestudio/ssplayer-core')>();
  return {
    ...actual,
    DirectInternalPlayer: class {
      runtimeManager = {
        getFrameData: () => ({}),
        context: { set_render_mode: vi.fn(), set_coordinate_system: vi.fn() },
      };
      getRootAffine = () => null;
      destroy = vi.fn();
    },
  };
});

it('puts its blend modes back into the table Pixi builds for a restored WebGL context', () => {
  const own = Object.keys(GpuBlendModesToPixi).filter((name) => !name.includes('ss'));
  const pixiTable = () => Object.fromEntries(own.map((name) => [name, []]));
  type Listener = { contextChange(): void };
  const listeners = new Set<Listener>();
  const renderer = {
    gl: {},
    state: { blendModesMap: pixiTable() as Record<string, unknown> },
    runners: { contextChange: { add: (l: Listener) => listeners.add(l), remove: (l: Listener) => listeners.delete(l) } },
  };
  const player = new SSPlayer();
  player.attachRenderer(renderer as unknown as Renderer);

  renderer.state.blendModesMap = pixiTable();
  for (const listener of listeners) listener.contextChange();

  for (const name of SS_BLEND_MODE_NAMES) expect(renderer.state.blendModesMap[name], name).toBeDefined();
  player.destroy();
  expect(listeners.size).toBe(0);
});

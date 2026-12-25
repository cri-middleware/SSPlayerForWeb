import { SSBlendMode, SS_BLEND_STATES } from '@spritestudio/ssplayer-core';
import { describe, expect, it, vi } from 'vitest';

// As Pixi has them before the player's module is there.
const own = await vi.hoisted(async () => {
  const { GpuBlendModesToPixi } = await import('pixi.js');
  return JSON.parse(JSON.stringify(GpuBlendModesToPixi)) as Record<string, unknown>;
});
const { GpuBlendModesToPixi, State } = await import('pixi.js');
const { SS_BLEND_MODE_NAMES, SSBlendState, registerSSBlendModesGL } = await import('./SSBlendModes.js');

const gl = new Proxy({}, { get: (_, key) => key }) as WebGLRenderingContext;

describe('SpriteStudio blend modes in PixiJS', () => {
  it('leave every state Pixi draws the app with as it was', () => {
    const gpu = GpuBlendModesToPixi as unknown as Record<string, unknown>;
    for (const name of Object.keys(own)) expect(gpu[name], name).toEqual(own[name]);

    const map: Record<string, unknown> = Object.fromEntries(Object.keys(own).map((name) => [name, 'Pixi']));
    registerSSBlendModesGL({ gl, state: { blendModesMap: map } });
    for (const name of Object.keys(own)) expect(map[name], name).toBe('Pixi');
  });

  it('are all there to draw with', () => {
    const map: Record<string, unknown> = Object.fromEntries(Object.keys(own).map((name) => [name, 'Pixi']));
    registerSSBlendModesGL({ gl, state: { blendModesMap: map } });
    expect(SS_BLEND_MODE_NAMES).toHaveLength(SS_BLEND_STATES.length);
    for (const name of SS_BLEND_MODE_NAMES) {
      expect(map[name], name).toBeDefined();
      expect((GpuBlendModesToPixi as unknown as Record<string, unknown>)[name], name).toBeDefined();
    }
    expect(map[SS_BLEND_MODE_NAMES[SSBlendMode.Sub]])
      .toEqual(['ONE', 'ONE', 'ONE', 'ONE_MINUS_SRC_ALPHA', 'FUNC_REVERSE_SUBTRACT', 'FUNC_ADD']);
  });

  // WebGPU keys its pipelines by the number: two modes that share one draw alike.
  it('have a number each, which no mode of Pixi has', () => {
    const id = (state: InstanceType<typeof State>, mode: string) => {
      state.blendMode = mode as never;
      return (state as unknown as { _blendModeId: number })._blendModeId;
    };
    const pixi = new Set(Object.keys(own).map((name) => id(new State(), name)));
    const ours = SS_BLEND_MODE_NAMES.filter((name) => !(name in own)).map((name) => id(new SSBlendState(), name));
    expect(new Set(ours).size).toBe(ours.length);
    for (const n of ours) {
      expect(pixi.has(n)).toBe(false);
      expect(n).toBeLessThan(32);
    }
    const state = new SSBlendState();
    id(state, SS_BLEND_MODE_NAMES[SSBlendMode.Sub]);
    expect(id(state, 'multiply')).toBe(id(new State(), 'multiply'));
    // The rest of the state is the one Pixi gives a 2D mesh.
    const pixi2d = State.for2d();
    pixi2d.blendMode = 'multiply';
    expect(state.data).toBe(pixi2d.data);
  });
});

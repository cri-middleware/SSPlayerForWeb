import { describe, expect, it } from 'vitest';
import { SSWebGLRenderer } from './SSWebGLRenderer.js';

/** A WebGL1 context whose extensions are switched off by a loss, as the specification says. */
function fakeGl() {
  const on = new Set<string>();
  const drawn: string[] = [];
  const gl = new Proxy({} as Record<string, unknown>, {
    get(_, key: string) {
      if (/^[A-Z0-9_]+$/.test(key)) return key;
      if (key === 'getExtension') {
        return (name: string) => {
          on.add(name);
          return { createVertexArrayOES: () => { drawn.push(on.has(name) ? 'vao' : 'dead vao'); return {}; }, bindVertexArrayOES: () => {} };
        };
      }
      return () => ({});
    },
  });
  return { gl: gl as unknown as WebGLRenderingContext, on, drawn };
}

describe('SSWebGLRenderer', () => {
  it('asks for the WebGL1 extensions again after a context loss', () => {
    const { gl, on, drawn } = fakeGl();
    const renderer = new SSWebGLRenderer(gl);
    const before = [...on].sort();
    expect(before).toEqual(['OES_element_index_uint', 'OES_vertex_array_object']);

    on.clear();
    renderer.restoreContext();
    expect([...on].sort()).toEqual(before);
    expect(drawn).toEqual(['vao', 'vao']);
  });
});

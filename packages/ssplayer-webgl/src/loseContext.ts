/**
 * Give back a destroyed surface's context, which otherwise counts against the
 * browser's cap until the canvas is collected. The canvas cannot be drawn on
 * again, so this is only for one its owner is throwing away.
 */
export function loseContext(gl: WebGLRenderingContext | WebGL2RenderingContext): void {
  if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
}

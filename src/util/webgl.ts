/**
 * Whether the browser can create a WebGL2 context (three.js needs WebGL2). The production head
 * script runs the same check before it preloads the 3D chunk and records the answer on
 * `html[data-webgl]`; without it (dev builds) the check runs here. The probe context is
 * released at once, so it does not count against the browser's context limit.
 */
export function webglAvailable(): boolean {
  const recorded = document.documentElement.dataset.webgl;
  if (recorded) return recorded === '1';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Shared GLSL snippets. */
export const GLSL_CONSTANTS = /* glsl */ `
#define PI 3.14159265359
`;

/** Vertex shader for full-screen passes: the geometry is already in clip space. */
export const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

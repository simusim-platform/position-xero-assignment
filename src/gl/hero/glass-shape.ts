/**
 * What the glass X and the screen in its cut share: the mark's size and the vertex shader that
 * tilts both with the vision and service lerps (spec m5 §6, m10 §6.3).
 */

/** Mark size in its own units (the outer object scales it ×4, the inner ×3). */
export const W = 0.4333;
export const H = 0.3764;
export const D = 0.106;
export const BEVEL = 0.019 * W;

/** Tilts the vertices with the vision and service dive (uniforms shared by every user). */
export const GLASS_VERTEX = /* glsl */ `
uniform float uVisionRotate;
uniform float uServiceRotate;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;

vec2 turn(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return v * mat2(c, s, -s, c);
}

void main() {
  vec3 pos = position;
  pos.xz = turn(pos.xz, (uVisionRotate * 0.12 + uServiceRotate * 0.1) * 1.5707963);
  pos.yz = turn(pos.yz, -0.08 * uVisionRotate - 0.05 * uServiceRotate);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  vUv = uv;
  vNormal = normalMatrix * normal;
  vViewPos = -mv.xyz;
}
`;

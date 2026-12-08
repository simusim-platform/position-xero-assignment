/**
 * Post-processing shaders. Formulas and constants follow the original's look
 * (docs/spec/m4-webgl.md); the code is our own.
 */
import { GLSL_CONSTANTS } from './common';

/**
 * Mix: combines the dark main scene, the light mission scene (revealed by a diagonal wipe
 * from bottom-left) and the service scene (cross-fade), with a vignette and a cursor wake.
 */
export const MIX_FRAGMENT = /* glsl */ `
${GLSL_CONSTANTS}
uniform sampler2D uMainTex;
uniform sampler2D uMissionTex;
uniform sampler2D uServiceTex;
uniform sampler2D uPointerTex;
uniform vec2 uResolution;
uniform float uVisibleMission;
uniform float uMissionBlur;
uniform float uVisibleService;
varying vec2 vUv;

void main() {
  float fromCentre = length(vUv - 0.5);
  vec2 wake = texture2D(uPointerTex, vUv).xy;
  float wakeStrength = length(wake);

  vec3 colour = texture2D(uMainTex, vUv + wake * 0.01).rgb;
  colour *= smoothstep(1.2, 0.0, fromCentre) * (1.0 + wakeStrength * 0.8);

  // Diagonal wipe into the light scene; the edge softens with the wipe's speed.
  vec3 light = texture2D(uMissionTex, vUv - wake * 0.01).rgb;
  light *= smoothstep(1.5, 0.3, fromCentre) * (1.0 + wakeStrength * 0.15);
  float edge = 1.0 / uResolution.y + abs(uMissionBlur) * 0.2;
  float diagonal = vUv.y * 0.78 + vUv.x * 0.22;
  float inLight = smoothstep(0.0, edge, uVisibleMission * (1.0 + edge) - diagonal);
  colour = mix(colour, light, inLight);

  vec3 service = texture2D(uServiceTex, vUv + wake * 0.01).rgb;
  service *= smoothstep(1.5, 0.3, fromCentre) * (1.0 + wakeStrength * 0.8);
  colour = mix(colour, service, uVisibleService);

  gl_FragColor = vec4(colour, 1.0);
}
`;

/** Keeps only the brightest parts of the frame (for bloom). */
export const THRESHOLD_FRAGMENT = /* glsl */ `
uniform sampler2D uTex;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb;
  float peak = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(0.95, 1.2, peak), 1.0);
}
`;

/** One direction of a 9-tap Gaussian blur. */
export const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D uTex;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  const float W0 = 0.227;
  const float W1 = 0.194;
  const float W2 = 0.121;
  const float W3 = 0.054;
  const float W4 = 0.016;
  vec3 sum = texture2D(uTex, vUv).rgb * W0;
  sum += (texture2D(uTex, vUv + uDir).rgb + texture2D(uTex, vUv - uDir).rgb) * W1;
  sum += (texture2D(uTex, vUv + uDir * 2.0).rgb + texture2D(uTex, vUv - uDir * 2.0).rgb) * W2;
  sum += (texture2D(uTex, vUv + uDir * 3.0).rgb + texture2D(uTex, vUv - uDir * 3.0).rgb) * W3;
  sum += (texture2D(uTex, vUv + uDir * 4.0).rgb + texture2D(uTex, vUv - uDir * 4.0).rgb) * W4;
  gl_FragColor = vec4(sum, 1.0);
}
`;

/**
 * Final: scene + quarter-strength bloom + the works thumbnails layer, brightened 1.3×.
 * While loading completes (uLoaded < 1) the loader's last frame gives way to the scene
 * through an expanding ring with a slight ripple, and the scene zooms out from 2×.
 */
export const FINAL_FRAGMENT = /* glsl */ `
${GLSL_CONSTANTS}
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform sampler2D uThumbsTex;
uniform sampler2D uLoaderTex;
uniform float uLoaded;
uniform float uScreenAspectRatio;
varying vec2 vUv;

vec3 sceneAt(vec2 uv) {
  vec3 c = texture2D(uSceneTex, uv).rgb + texture2D(uBloomTex, uv).rgb * 0.25;
  vec4 thumbs = texture2D(uThumbsTex, uv);
  return mix(c, thumbs.rgb, thumbs.a);
}

void main() {
  if (uLoaded >= 0.999) {
    gl_FragColor = vec4(sceneAt(vUv) * 1.3, 1.0);
    return;
  }

  // Square-corrected distance from the centre.
  vec2 p = vUv - 0.5;
  if (uScreenAspectRatio > 1.0) p.y /= uScreenAspectRatio;
  else p.x *= uScreenAspectRatio;

  float ring = smoothstep(0.0, 0.2 + uLoaded * 0.7, uLoaded * 1.4 - length(p));
  vec2 ripple = sin(ring * PI) * normalize(p + 1e-6) * 0.1;

  vec2 sceneUv = (vUv - 0.5) * (0.5 + uLoaded * 0.5) + 0.5 - ripple;
  vec3 scene = sceneAt(sceneUv);

  // The loader frame is square; fit it like the loader's 80 %-wide stage.
  vec2 l = vUv - ripple - 0.5;
  float mask = 1.0;
  if (uScreenAspectRatio > 1.0) {
    l.y /= uScreenAspectRatio;
    l /= 0.8;
    mask = smoothstep(0.5, 0.4, abs(l.x));
  } else {
    l.x *= uScreenAspectRatio;
  }
  vec3 loader = texture2D(uLoaderTex, l + 0.5).rgb * mask;

  gl_FragColor = vec4(mix(loader, scene * 1.3, smoothstep(0.0, 0.5, ring)), 1.0);
}
`;

/** Plain texture copy. */
export const COPY_FRAGMENT = /* glsl */ `
uniform sampler2D uTex;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(uTex, vUv);
}
`;

/**
 * Cursor wake: a velocity field that the pointer pushes into and that slowly fades.
 * Rendered ping-pong at 128 × 128.
 */
export const WAKE_FRAGMENT = /* glsl */ `
uniform sampler2D uPrev;
uniform vec2 uPointer;
uniform vec2 uVelocity;
uniform float uAspect;
varying vec2 vUv;
void main() {
  vec2 field = texture2D(uPrev, vUv).xy * 0.965;
  vec2 d = vUv - uPointer;
  d.x *= uAspect;
  float splat = exp(-dot(d, d) * 70.0);
  gl_FragColor = vec4(field + uVelocity * splat * 6.0, 0.0, 1.0);
}
`;

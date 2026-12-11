/**
 * The post-processing chain's render targets and full-screen passes (spec m4):
 *   main / mission / service scenes → mix → bloom (threshold + 2 blurs at ¼ size) → final.
 * The stage owns them and runs the passes in that order each frame.
 */
import { Texture, Vector2, type WebGLRenderTarget } from 'three';
import { FullscreenPass } from './pass';
import {
  BLUR_FRAGMENT,
  COPY_FRAGMENT,
  FINAL_FRAGMENT,
  MIX_FRAGMENT,
  THRESHOLD_FRAGMENT,
} from './shaders/composite';

export type Targets = Record<
  'main' | 'mission' | 'service' | 'thumbs' | 'mixed' | 'bloomA' | 'bloomB' | 'back',
  WebGLRenderTarget
>;

export function createPasses(t: Targets, wakeTexture: Texture) {
  return {
    mix: new FullscreenPass(MIX_FRAGMENT, {
      uMainTex: { value: t.main.texture },
      uMissionTex: { value: t.mission.texture },
      uServiceTex: { value: t.service.texture },
      uPointerTex: { value: wakeTexture },
      uResolution: { value: new Vector2(1, 1) },
      uVisibleMission: { value: 0 },
      uMissionBlur: { value: 0 },
      uVisibleService: { value: 0 },
    }),
    copy: new FullscreenPass(COPY_FRAGMENT, { uTex: { value: t.main.texture } }),
    threshold: new FullscreenPass(THRESHOLD_FRAGMENT, { uTex: { value: t.mixed.texture } }),
    blurH: new FullscreenPass(BLUR_FRAGMENT, {
      uTex: { value: t.bloomA.texture },
      uDir: { value: new Vector2(1 / 256, 0) },
    }),
    blurV: new FullscreenPass(BLUR_FRAGMENT, {
      uTex: { value: t.bloomB.texture },
      uDir: { value: new Vector2(0, 1 / 256) },
    }),
    final: new FullscreenPass(FINAL_FRAGMENT, {
      uSceneTex: { value: t.mixed.texture },
      uBloomTex: { value: t.bloomA.texture },
      uThumbsTex: { value: t.thumbs.texture },
      uLoaderTex: { value: new Texture() },
      uLoaded: { value: 0 },
      uScreenAspectRatio: { value: 16 / 9 },
    }),
  };
}

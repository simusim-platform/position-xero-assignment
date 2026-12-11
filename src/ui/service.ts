/**
 * Service copy: the fixed `.service-layer` over the service scene. The layer's opacity follows
 * the raw `serviceIn`; one `.service-item` at a time cross-fades in once the dive's light has
 * covered the screen, chosen by the service runway's progress. Spec m10 §5.
 */
import { gsap } from 'gsap';
import type { ScrollEngine } from '../scroll/engine';
import type { Teardown } from '../util/teardown';
import type { RunwayRegistry } from '../scroll/registry';
import type { Stage } from '../gl/stage';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Service in: from 1.5 viewports before the service-in runway's top reaches the viewport
 * bottom (the same position as vision-out's top at the bottom) to its top at the centre,
 * so over two viewport heights.
 */
export function serviceInProgress(runways: RunwayRegistry, y: number, vh: number): number {
  return clamp01((y - (runways.span('service-in').start - 2.5 * vh)) / (2 * vh));
}

/** Service: runway top at the viewport bottom → runway bottom at the viewport top. */
export function serviceProgress(runways: RunwayRegistry, y: number, vh: number): number {
  const { start, end } = runways.span('service');
  const length = end - start + vh;
  if (length <= 0) return 0;
  return clamp01((y - (start - vh)) / length);
}

/** Text index from raw service progress: 0, then 1 from 2/7, then 2 (Cognexa) from 4/7. */
export function serviceIndex(progress: number): number {
  const a = (progress * 7 + 1) / 2;
  return Math.min(2, Math.max(0, Math.round(a) - 1));
}

/**
 * Sections in which the layer is shown. The original names the dive's first stretch
 * `service_in`; ours calls it `vision_out` on the way down too (spec m10 §2.3).
 */
const SERVICE_SECTIONS = new Set(['vision_out', 'service_in', 'service', 'cognexa']);

export function serviceSection(section: string): boolean {
  return SERVICE_SECTIONS.has(section);
}

/** The text may change only once the light has covered the screen and the list is nearly in. */
export function serviceCopyReady(serviceIn: number, cover: number): boolean {
  return serviceIn > 0.9 && cover > 0.97;
}

export class ServiceCopy {
  private items: HTMLElement[];
  private current = -1;
  private visible = false;

  constructor(private root: HTMLElement) {
    this.items = Array.from(root.querySelectorAll<HTMLElement>('.service-item'));
    for (const item of this.items) item.style.opacity = '0';
  }

  /** Index of the item on show (−1 for none). */
  get shown(): number {
    return this.current;
  }

  /** Raw scroll values and the stage's cover; called every animation frame. */
  update(section: string, serviceIn: number, progress: number, cover: number): void {
    const visible = serviceSection(section);
    if (visible !== this.visible) {
      this.visible = visible;
      this.root.dataset.visible = String(visible);
    }
    // Leaving upward hides the layer at once but keeps the item, so coming back shows it.
    this.root.style.opacity = visible ? String(Math.min(1, serviceIn)) : '0';
    if (!visible || !serviceCopyReady(serviceIn, cover)) return;
    const index = serviceIndex(progress);
    if (index === 2) this.hideAll();
    else this.show(index);
  }

  private show(index: number): void {
    if (index === this.current) return;
    this.current = index;
    this.items.forEach((item, n) => {
      if (n === index) {
        gsap.to(item, {
          opacity: 1,
          duration: 0.5,
          delay: 0.15,
          ease: 'power2.out',
          overwrite: 'auto',
        });
      } else {
        gsap.to(item, { opacity: 0, duration: 0.5, ease: 'power2.inOut', overwrite: 'auto' });
      }
    });
  }

  private hideAll(): void {
    if (this.current < 0) return;
    this.current = -1;
    for (const item of this.items) {
      gsap.to(item, { opacity: 0, duration: 0.4, ease: 'power2.inOut', overwrite: 'auto' });
    }
  }
}

/**
 * Run the service copy every animation frame, after the vision copy. Only called when the 3D
 * stage is up: the section and the cover come from the stage.
 */
export function initService(
  engine: ScrollEngine,
  stage: Stage,
  scope: Teardown,
): ServiceCopy | null {
  const root = document.querySelector<HTMLElement>('.service-layer');
  if (!root) return null;
  const copy = new ServiceCopy(root);
  let y = window.scrollY;
  scope.subscribe(engine, (frame) => {
    y = frame.y;
  });
  scope.tick(() => {
    const vh = window.innerHeight;
    const runways = engine.runways;
    copy.update(
      stage.currentSection,
      serviceInProgress(runways, y, vh),
      serviceProgress(runways, y, vh),
      stage.serviceVisible,
    );
  });
  return copy;
}

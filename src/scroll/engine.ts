/**
 * Scroll engine: Lenis smooth scrolling driven from GSAP's ticker, with ScrollTrigger kept in
 * step. Everything that reacts to scroll subscribes here, so there is one source of truth for
 * the scroll position and one animation loop.
 */
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { RunwayRegistry } from './registry';
import { initSnap } from './snap';

gsap.registerPlugin(ScrollTrigger);

export interface ScrollFrame {
  /** Current (smoothed) scroll position. */
  y: number;
  /** 1 scrolling down, -1 scrolling up, 0 at rest. */
  direction: number;
  velocity: number;
}

type Listener = (frame: ScrollFrame, runways: RunwayRegistry) => void;

export interface ScrollEngine {
  lenis: Lenis | null;
  runways: RunwayRegistry;
  subscribe(listener: Listener): () => void;
  /** Re-measure runways and notify listeners (after resize or content changes). */
  refresh(): void;
  destroy(): void;
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createScrollEngine(): ScrollEngine {
  const runways = new RunwayRegistry();
  const listeners = new Set<Listener>();
  const frame: ScrollFrame = { y: window.scrollY, direction: 0, velocity: 0 };

  const emit = () => {
    for (const listener of listeners) listener(frame, runways);
  };

  // Reduced motion keeps native scrolling; listeners still run on scroll events.
  const lenis = prefersReducedMotion()
    ? null
    : new Lenis({ autoRaf: false, lerp: 0.1, wheelMultiplier: 1, syncTouch: false });

  const onNativeScroll = () => {
    const y = window.scrollY;
    frame.direction = y > frame.y ? 1 : y < frame.y ? -1 : 0;
    frame.velocity = y - frame.y;
    frame.y = y;
    ScrollTrigger.update();
    emit();
  };

  let tick: ((time: number) => void) | null = null;
  let stopSnap: (() => void) | null = null;
  const onMenu = (e: Event) => {
    const open = (e as CustomEvent<{ open: boolean }>).detail.open;
    if (open) lenis?.stop();
    else lenis?.start();
  };
  if (lenis) {
    lenis.on('scroll', (l: Lenis) => {
      // Direction from the position change, so jumps (anchor links, immediate scrolls) count too.
      const y = l.scroll;
      frame.direction = y > frame.y ? 1 : y < frame.y ? -1 : 0;
      frame.velocity = l.velocity;
      frame.y = y;
      ScrollTrigger.update();
      emit();
    });
    tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    stopSnap = initSnap(lenis, runways);
    // The phone menu locks page scroll; Lenis must stop too or it keeps moving the page.
    document.addEventListener('px:menu', onMenu);
  } else {
    window.addEventListener('scroll', onNativeScroll, { passive: true });
  }

  let destroyed = false;
  const refresh = () => {
    if (destroyed) return;
    runways.measure();
    ScrollTrigger.refresh();
    frame.y = window.scrollY;
    emit();
  };

  // Re-measure on resize (debounced) and once web fonts have settled.
  let resizeTimer = 0;
  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(refresh, 150);
  };
  window.addEventListener('resize', onResize);
  void document.fonts.ready.then(refresh);

  return {
    lenis,
    runways,
    subscribe(listener) {
      listeners.add(listener);
      listener(frame, runways);
      return () => listeners.delete(listener);
    },
    refresh,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onNativeScroll);
      if (tick) gsap.ticker.remove(tick);
      stopSnap?.();
      document.removeEventListener('px:menu', onMenu);
      gsap.ticker.lagSmoothing(500, 33);
      lenis?.destroy();
      listeners.clear();
    },
  };
}

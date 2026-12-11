/**
 * One place to undo what a controller hooks up: DOM listeners, scroll-engine subscriptions,
 * GSAP ticker callbacks, media-query listeners and pending timers. Controllers register each
 * hook through a `Teardown` instead of calling the APIs directly, and `dispose()` removes them
 * all, newest first. The page uses one scope for its lifetime (`window.__px.teardown` in debug
 * builds); a controller that can go away on its own takes a child scope.
 */
import { gsap } from 'gsap';

export type Cleanup = () => void;

type TickerCallback = (time: number, deltaTime: number, frame: number) => void;

interface Subscribable<L> {
  subscribe(listener: L): () => unknown;
}

export class Teardown {
  private cleanups: Cleanup[] = [];
  private disposed = false;

  /** Run `cleanup` on dispose (at once if this scope is already disposed). */
  add(cleanup: Cleanup): void {
    if (this.disposed) cleanup();
    else this.cleanups.push(cleanup);
  }

  /** `addEventListener` that is removed on dispose. */
  listen<E extends Event = Event>(
    target: EventTarget,
    type: string,
    handler: (event: E) => void,
    options?: AddEventListenerOptions,
  ): void {
    const listener = handler as EventListener;
    target.addEventListener(type, listener, options);
    this.add(() => target.removeEventListener(type, listener, options));
  }

  /** Subscribe to a scroll engine (or anything returning an unsubscribe function). */
  subscribe<L>(source: Subscribable<L>, listener: L): void {
    const off = source.subscribe(listener);
    this.add(() => void off());
  }

  /** Add a GSAP ticker callback, removed on dispose. */
  tick(callback: TickerCallback): void {
    gsap.ticker.add(callback);
    this.add(() => gsap.ticker.remove(callback));
  }

  /** Listen for changes of a media query; returns the query list so callers can read it. */
  media(query: string, onChange: (matches: boolean) => void): MediaQueryList {
    const list = window.matchMedia(query);
    this.listen<MediaQueryListEvent>(list, 'change', (e) => onChange(e.matches));
    return list;
  }

  /**
   * A trailing debounce: the returned function (re)starts a `ms` timer that calls `fn`. A
   * pending call is cancelled on dispose.
   */
  debounce(fn: () => void, ms: number): () => void {
    let timer = 0;
    this.add(() => window.clearTimeout(timer));
    return () => {
      window.clearTimeout(timer);
      if (!this.disposed) timer = window.setTimeout(fn, ms);
    };
  }

  /** A scope disposed together with this one (and on its own if need be). */
  child(): Teardown {
    const scope = new Teardown();
    this.add(() => scope.dispose());
    return scope;
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const cleanups = this.cleanups;
    this.cleanups = [];
    for (let i = cleanups.length - 1; i >= 0; i--) cleanups[i]?.();
  }
}

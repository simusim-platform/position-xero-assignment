import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/header.css';
import './styles/side-menu.css';
import './styles/rail.css';
import './styles/runways.css';
import './styles/loader.css';
import './styles/ledger.css';
import './styles/outro.css';
import './styles/footer.css';
import { initSideMenu } from './ui/side-menu';
import { createScrollEngine } from './scroll/engine';
import { initScrollChrome } from './scroll/chrome';
import { bootLoader } from './loader/boot';

/**
 * Entry point. Boot order (filled in by later milestones):
 * loader → scroll engine → WebGL stage → section layers.
 */
function boot(): void {
  // Until the WebGL stage exists (M4), the page is ready once its fonts are.
  const boot = bootLoader(document.fonts.ready);
  initSideMenu();
  const engine = createScrollEngine();
  initScrollChrome(engine);
  // Exposed for tests and fidelity probes.
  window.__px = { engine, loader: boot };
  document.documentElement.dataset.booted = 'true';
}

boot();

declare global {
  interface Window {
    __px?: { engine: ReturnType<typeof createScrollEngine>; loader: ReturnType<typeof bootLoader> };
  }
}

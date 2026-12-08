import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/header.css';
import './styles/side-menu.css';
import './styles/rail.css';
import './styles/ledger.css';
import './styles/outro.css';
import './styles/footer.css';
import { initSideMenu } from './ui/side-menu';

/**
 * Entry point. Boot order (filled in by later milestones):
 * loader → scroll engine → WebGL stage → section layers.
 */
function boot(): void {
  initSideMenu();
  document.documentElement.dataset.booted = 'true';
}

boot();

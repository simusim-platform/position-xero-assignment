import './styles/base.css';

/**
 * Entry point. Boot order (filled in by later milestones):
 * loader → scroll engine → WebGL stage → section layers.
 */
function boot(): void {
  document.documentElement.dataset.booted = 'true';
}

boot();

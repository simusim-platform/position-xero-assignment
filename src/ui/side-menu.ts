const PHONE = '(max-width: 768px)';

/**
 * Phone side menu. The hamburger toggles it. Escape, the backdrop or a link closes it, and so
 * does growing past the phone breakpoint. While it is open the page behind is inert and can't
 * scroll, so Tab stays within the menu and the header's toggle (the only close button).
 */
export function initSideMenu(root: Document = document): () => void {
  const menu = root.querySelector<HTMLElement>('.side-menu');
  const toggle = root.querySelector<HTMLButtonElement>('.hamburger');
  if (!menu || !toggle) return () => undefined;

  const backdrop = menu.querySelector<HTMLElement>('.side-menu__backdrop');
  const firstLink = menu.querySelector<HTMLAnchorElement>('a');
  const background = () =>
    [...root.querySelectorAll<HTMLElement>('body > *, .content-wrap > *')].filter(
      (el) => !el.contains(menu) && !el.contains(toggle) && el !== menu,
    );
  const phone = window.matchMedia(PHONE);
  /**
   * What opening the menu made inert. Closing releases only these, so a layer that a scroll
   * controller had already made inert (hidden copy) stays inert afterwards.
   */
  let madeInert: HTMLElement[] = [];

  const isOpen = () => menu.classList.contains('is-open');
  const setOpen = (open: boolean, returnFocus = false) => {
    menu.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    root.documentElement.classList.toggle('menu-open', open);
    // Lets the scroll engine pause smooth scrolling while the menu is open.
    root.dispatchEvent(new CustomEvent('px:menu', { detail: { open } }));
    if (open) {
      madeInert = background().filter((el) => !el.inert);
      for (const el of madeInert) el.inert = true;
    } else {
      for (const el of madeInert) el.inert = false;
      madeInert = [];
    }
    if (open) firstLink?.focus({ preventScroll: true });
    else if (returnFocus) toggle.focus({ preventScroll: true });
  };

  const onToggle = () => setOpen(!isOpen(), true);
  const onClose = () => {
    if (isOpen()) setOpen(false, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  };
  const onLink = (e: Event) => {
    if ((e.target as Element).closest('a')) onClose();
  };
  const onBreakpoint = () => {
    if (!phone.matches && isOpen()) setOpen(false);
  };

  toggle.addEventListener('click', onToggle);
  backdrop?.addEventListener('click', onClose);
  menu.addEventListener('click', onLink);
  root.addEventListener('keydown', onKey);
  phone.addEventListener('change', onBreakpoint);

  return () => {
    setOpen(false);
    toggle.removeEventListener('click', onToggle);
    backdrop?.removeEventListener('click', onClose);
    menu.removeEventListener('click', onLink);
    root.removeEventListener('keydown', onKey);
    phone.removeEventListener('change', onBreakpoint);
  };
}

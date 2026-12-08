/**
 * Mobile side menu: the hamburger toggles it, and the backdrop, Escape or a link closes it.
 * Focus moves into the panel when it opens and back to the hamburger when it closes.
 */
export function initSideMenu(root: ParentNode = document): () => void {
  const menu = root.querySelector<HTMLElement>('.side-menu');
  const toggle = root.querySelector<HTMLButtonElement>('.hamburger');
  if (!menu || !toggle) return () => undefined;

  const backdrop = menu.querySelector<HTMLElement>('.side-menu__backdrop');
  const firstLink = menu.querySelector<HTMLAnchorElement>('a');

  const setOpen = (open: boolean) => {
    menu.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.documentElement.classList.toggle('menu-open', open);
    if (open) firstLink?.focus({ preventScroll: true });
  };
  const isOpen = () => menu.classList.contains('is-open');

  const onToggle = () => setOpen(!isOpen());
  const onClose = () => {
    if (!isOpen()) return;
    setOpen(false);
    toggle.focus({ preventScroll: true });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  };
  const onLink = (e: Event) => {
    if ((e.target as Element).closest('a')) setOpen(false);
  };

  toggle.addEventListener('click', onToggle);
  backdrop?.addEventListener('click', onClose);
  menu.addEventListener('click', onLink);
  document.addEventListener('keydown', onKey);

  return () => {
    toggle.removeEventListener('click', onToggle);
    backdrop?.removeEventListener('click', onClose);
    menu.removeEventListener('click', onLink);
    document.removeEventListener('keydown', onKey);
  };
}

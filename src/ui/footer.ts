/** Footer behaviour shared by every layout (spec m12 §7.4). */

/** Write the current year into every `[data-year]`. */
export function applyYear(root: ParentNode = document): void {
  const year = String(new Date().getFullYear());
  root.querySelectorAll<HTMLElement>('[data-year]').forEach((el) => {
    el.textContent = year;
  });
}

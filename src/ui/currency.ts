/**
 * Page currency for the package prices (`.price[data-usd]`), never the calculator.
 * The inline script in index.html's <head> picks rand or dollars before first paint and adds
 * `px-cur px-zar|px-usd` to <html>; this module writes the price texts to match. The served
 * text is dollars; rand is ten times the dollar figure ($49.90 → R499). Spec m9 §6.
 */

export type Currency = 'usd' | 'zar';

export interface CurrencyEnv {
  stored: string | null;
  userAgent: string;
  timeZone: string;
  language: string;
}

/**
 * The detection rules of the inline <head> script, as a pure function for tests. A saved
 * choice wins; crawlers get rand; otherwise the time zone decides (southern African zones →
 * rand), falling back to the language region when the zone is missing or neutral.
 */
export function detectCurrency(env: CurrencyEnv): Currency {
  if (env.stored === 'usd' || env.stored === 'zar') return env.stored;
  if (
    /bot|crawl|spider|slurp|mediapartners|inspectiontool|googleother|bingpreview/i.test(
      env.userAgent,
    )
  ) {
    return 'zar';
  }
  let zone = env.timeZone;
  if (/^(Etc\/|UTC$|GMT$|UCT$|Universal$|Zulu$)/.test(zone)) zone = '';
  if (zone) return /^Africa\/(Johannesburg|Maseru|Mbabane|Windhoek)$/.test(zone) ? 'zar' : 'usd';
  return /-ZA$/i.test(env.language) ? 'zar' : 'usd';
}

/** Price text for a dollar amount: "$49.90", or "R499" (en-US grouping) for rand. */
export function priceText(usd: number, currency: Currency): string {
  if (currency === 'usd') return '$' + usd.toFixed(2);
  return 'R' + Math.round(usd * 10).toLocaleString('en-US');
}

/** The currency the head script chose; dollars if it did not run. */
export function pageCurrency(root: HTMLElement = document.documentElement): Currency {
  return root.classList.contains('px-zar') ? 'zar' : 'usd';
}

/** Rewrite every `.price[data-usd]` span for the page currency. */
export function applyCurrency(doc: Document = document): void {
  const currency = pageCurrency(doc.documentElement);
  for (const el of doc.querySelectorAll<HTMLElement>('.price[data-usd]')) {
    const usd = Number(el.dataset.usd);
    if (Number.isFinite(usd)) el.textContent = priceText(usd, currency);
  }
  doc.documentElement.classList.add('px-cur-on');
}

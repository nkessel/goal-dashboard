/**
 * Shared `Intl` formatters. `Date.prototype.toLocaleDateString(locale, options)` builds a new formatter on every
 * call, which is slow when every quest card does it on every draw (faster-and-lighter part D: about 230 ms of a
 * slowed phone's first seconds on Today). `dateFmt(locale, options).format(d)` gives the same text.
 */
const dates = new Map<string, Intl.DateTimeFormat>();
export function dateFmt(locale: string | undefined, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const k = `${locale ?? ""}|${JSON.stringify(options)}`;
  let f = dates.get(k);
  if (!f) dates.set(k, (f = new Intl.DateTimeFormat(locale, options)));
  return f;
}

const numbers = new Map<string, Intl.NumberFormat>();
export function numberFmt(locale: string | undefined, options?: Intl.NumberFormatOptions): Intl.NumberFormat {
  const k = `${locale ?? ""}|${JSON.stringify(options ?? {})}`;
  let f = numbers.get(k);
  if (!f) numbers.set(k, (f = new Intl.NumberFormat(locale, options)));
  return f;
}

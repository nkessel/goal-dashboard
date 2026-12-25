/**
 * Where a section will be while it loads: a quiet parchment panel of exactly the height it had last time on
 * this device (`SectionHeight`), with the stand-ins' slow gold shine. A section that was empty last time
 * stands in as nothing. Used inside `<Suspense fallback>` (Arch 2A).
 */
export function SectionStandIn({ h, adv, className = "" }: { h: number | undefined; adv: boolean; className?: string }) {
  if (!h) return null;
  const look: React.CSSProperties = adv ? {} : { background: "var(--t-card)", border: "1px solid var(--t-card-border)" };
  return <div aria-hidden data-standin="" className={`si-shine relative overflow-hidden rounded-2xl opacity-80 ${adv ? "parchment parchment-framed" : ""} ${className}`} style={{ height: h, ...look }} />;
}

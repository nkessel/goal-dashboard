"use client";

import { GearIcon, CloseIcon, FullScreenIcon } from "@/components/ui/Icons";

/** The bar that stays put at the top while the editor scrolls: the quest's own title, the templates and drafts buttons (when they are not in the + sheet), the gear that arranges the editor in place, and close. */
export function EditorHeader({ isAdventure, heading, toolbar, arranging, setArranging, full, setFull, requestClose }: {
  isAdventure: boolean;
  heading: React.ReactNode;
  toolbar: React.ReactNode;
  arranging: boolean;
  /** Left out (a Google event's editor): no gear, there is nothing to arrange. */
  setArranging?: (b: boolean) => void;
  /** Full screen: the editor fills the whole screen and hides everything behind it. Left out: no button. */
  full?: boolean;
  setFull?: (b: boolean) => void;
  requestClose: () => void;
}) {
  return (
    <>
      {/* Stays put while scrolling, small and out of the way. */}
      <div
        data-embed-hide
        className="sticky -top-4 z-20 -mx-4 -mb-1.5 -mt-4 flex items-center justify-between px-4 pb-1 pt-1.5"
        style={{
          background: `linear-gradient(180deg, ${isAdventure ? "var(--t-panel)" : "var(--t-card)"} 70%, transparent)`,
          // Full screen: the bar still runs edge to edge while the editor sits in its centred column.
          ...(full ? { marginInline: "calc(-1 * var(--qe-pad))", paddingInline: "var(--qe-pad)" } : null),
          // Full screen on parchment: the bar wears the page's own texture, pinned to the screen, so it shows no band of flat colour.
          ...(full && isAdventure
            ? {
                background: "#ecdab4 url(/design/tex-parchment-2.jpg) 0 0 / 384px 384px repeat fixed",
                maskImage: "linear-gradient(180deg, #000 72%, transparent)",
                WebkitMaskImage: "linear-gradient(180deg, #000 72%, transparent)",
              }
            : null),
        }}
      >
        {/* The quest's own title stays at the top while you scroll. */}
        <h3 className={`m-0 min-w-0 flex-1 truncate pr-2 text-[15px] ${isAdventure ? "font-display" : "font-bold"}`} style={{ color: "var(--t-ink-soft)" }}>
          {heading}
        </h3>
        {toolbar}
        {/* Full screen, just left of the gear: the editor fills the screen; tap again to shrink back to the popup. */}
        {setFull && (
        <button
          type="button"
          onClick={() => setFull(!full)}
          aria-pressed={full}
          aria-label={full ? "Leave full screen" : "Full screen"}
          title={full ? "Leave full screen" : "Full screen"}
          data-qe-full
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
          style={{ color: "var(--t-ink-soft)" }}
        >
          <FullScreenIcon on={!!full} />
        </button>
        )}
        {/* The gear arranges the editor right here: which parts show, and in what order. */}
        {setArranging && (
        <button
          type="button"
          onClick={() => setArranging(!arranging)}
          aria-pressed={arranging}
          aria-label={arranging ? "Done arranging" : "Arrange the editor"}
          title={arranging ? "Done arranging" : "Arrange the editor"}
          className="settings-gear ml-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
          style={{ color: "var(--t-ink-soft)", background: arranging ? "rgba(217,180,95,.3)" : undefined }}
        >
          <GearIcon size={18} />
        </button>
        )}
        <button type="button" onClick={requestClose} aria-label="Close" className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-full text-[22px] leading-none hover:bg-black/5" style={{ color: "var(--t-ink-soft)" }}>
          <CloseIcon size={13} />
        </button>
      </div>
    </>
  );
}

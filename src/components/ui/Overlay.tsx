"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./Icons";

/**
 * Accessible modal surface: traps Escape, locks scroll, restores focus.
 * Drawn straight into <body>, so a sticky column it was opened from can't hold it under the top bar.
 * `variant` controls placement (centered dialog, right drawer, left drawer, top sheet, bottom sheet).
 */
export function Overlay({
  open,
  onClose,
  label,
  variant = "center",
  children,
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  variant?: "center" | "right" | "left" | "top" | "bottom";
  children: React.ReactNode;
  className?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    const focusable = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    (panelRef.current?.querySelector<HTMLElement>("[data-autofocus]") ?? focusable()[0])?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const els = focusable();
        if (!els.length) return;
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const placement = {
    center: "items-end sm:items-center justify-center sm:p-6",
    right: "justify-end",
    left: "justify-start",
    top: "items-start justify-center",
    bottom: "items-end justify-center",
  }[variant];

  const panel = {
    center: "w-full max-w-5xl max-h-[92dvh] rounded-t-2xl sm:rounded-2xl animate-fade-up",
    right: "h-full w-full max-w-md animate-slide-in-right",
    left: "h-full w-[86%] max-w-sm animate-slide-in-left",
    top: "w-full max-h-[94dvh] animate-[sj-drop_.35s_var(--ease)]",
    bottom: "w-full max-w-2xl max-h-[88dvh] rounded-t-2xl animate-[sj-rise_.38s_var(--ease)]",
  }[variant];

  return createPortal(
    <div className={`fixed inset-0 z-[60] flex ${placement}`}>
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        className="absolute inset-0 animate-fade-in bg-navy-950/60"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`relative overflow-y-auto bg-white ${panel} ${className}`}
      >
        {/* No height of its own, so the close button stays in view while the rest scrolls. */}
        <div className="sticky top-0 z-10 h-0">
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${label.toLowerCase()}`}
            className="absolute top-3 right-3 grid size-12 place-items-center rounded-full bg-ivory-100 text-navy-800 transition-colors hover:bg-navy-800 hover:text-white"
          >
            <CloseIcon size={22} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

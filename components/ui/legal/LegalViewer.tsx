"use client";

/**
 * A legal document full screen over the page it was opened from - the acceptance page or the sign-up
 * popup (the T&C rework, slice 3, 2026-12-03). Never a new tab (documents open full screen in one
 * viewer per app), and the page underneath is left exactly as it was: the ticks, the name and the
 * email survive closing.
 *
 * Laid out like the Legal centre on www.dailyminty.com (`/legal/<doc>`): the version line, Contents
 * (folded on a phone, beside the text from `lg`), the text, Back to top and the fingerprint - in this
 * app's colours (one palette). ✕ Back to accepting, Escape and the browser's or phone's back close
 * it (the viewer adds one history entry, so back closes the viewer, never the page underneath).
 *
 * The html is `@minty/shared/legal`'s `renderMarkdown`: it escapes the Markdown before applying its four constructs,
 * which is why it may be injected. Only an `id` per section heading is added here, from that
 * already-escaped text, for the Contents.
 */

import { useCallback, useEffect, useId, useMemo, useRef } from "react";

import type { LegalDocumentBody } from "@minty/shared/legal";

import { DOCUMENT_NAMES } from "./consent";

export const VIEWER_COPY = {
  close: "Back to accepting",
  contents: "Contents",
  backToTop: "Back to top",
  fingerprint: "Document fingerprint (SHA-256):",
} as const;

const HISTORY_MARK = "mintyLegalViewer";

/** "7. Fees, Payment and Taxes" -> "7-fees-payment-and-taxes" (as the Legal centre spells it). */
function slugify(text: string): string {
  return (
    text
      .replace(/<[^>]*>/g, "")
      .replace(/&[a-z#0-9]+;/gi, " ")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

function withAnchors(
  html: string,
  prefix: string,
): { html: string; sections: { id: string; title: string }[] } {
  const sections: { id: string; title: string }[] = [];
  const out = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_m, inner: string) => {
    const id = `${prefix}-${slugify(inner)}-${sections.length}`;
    sections.push({
      id,
      title: inner
        .replace(/<[^>]*>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&#x27;/g, "'")
        .replace(/&quot;/g, '"'),
    });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html: out, sections };
}

export function LegalViewer({
  document: doc,
  onClose,
}: {
  document: LegalDocumentBody;
  onClose: () => void;
}) {
  const prefix = useId().replace(/:/g, "");
  const titleId = `${prefix}-title`;
  const scroller = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const { html, sections } = useMemo(() => withAnchors(doc.html, prefix), [doc.html, prefix]);

  // One history entry while open: back closes the viewer and nothing else.
  // Always the latest onClose, so the effects below run once (a fresh arrow each render must not
  // push another history entry or re-register the listener).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  // The browser's or phone's back closes the viewer: one history entry while it is open (pushed
  // once - React's development double effect included), and its popstate closes it.
  const closedByBack = useRef(false);
  useEffect(() => {
    const state = window.history.state as Record<string, unknown> | null;
    if (!state?.[HISTORY_MARK]) window.history.pushState({ ...state, [HISTORY_MARK]: true }, "");
    const onPop = () => {
      closedByBack.current = true;
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPop);
    closeButton.current?.focus();
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // ✕ / Escape close it at once - never waiting for a popstate the router may handle first - then
  // drop the viewer's own history entry so back still leaves the page as before.
  const close = useCallback(() => {
    onCloseRef.current();
    const state = window.history.state as Record<string, unknown> | null;
    // The viewer unmounts first (its listener goes), so this back only drops its entry.
    if (!closedByBack.current && state?.[HISTORY_MARK]) window.history.back();
  }, []);

  useEffect(() => {
    // Caught first (capture) and stopped: Escape closes the viewer only, never the popup or page
    // underneath, whose own Escape listener would otherwise close it too.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close]);

  const goTo = (id: string) =>
    window.document.getElementById(id)?.scrollIntoView({ block: "start" });
  const contents = (
    <ol className="flex flex-col gap-0.5">
      {sections.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            onClick={() => goTo(s.id)}
            className="flex min-h-11 w-full items-center rounded-md px-2 py-1.5 text-left text-[14px] leading-snug text-text-secondary hover:bg-surface-sunk hover:text-text-link focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
          >
            {s.title}
          </button>
        </li>
      ))}
    </ol>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[200] flex flex-col bg-surface-page"
    >
      <div className="flex shrink-0 border-b border-border-subtle">
        <div className="flex w-full items-center gap-3 px-5 py-2 sm:px-8">
          <button
            ref={closeButton}
            type="button"
            onClick={close}
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-[14px] font-semibold text-text-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
          >
            <span aria-hidden="true" className="material-symbols-outlined">
              close
            </span>
            {VIEWER_COPY.close}
          </button>
          <span
            id={titleId}
            className="ml-auto min-w-0 truncate text-[14px] font-medium text-text-secondary"
          >
            {DOCUMENT_NAMES[doc.kind]}
          </span>
        </div>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
        <div
          id={`${prefix}-top`}
          className="mx-auto w-full max-w-[1100px] px-5 pt-6 pb-10 sm:px-8 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12 lg:px-10 lg:pt-12"
        >
          <aside className="mb-5 lg:mb-0">
            <details className="rounded-xl border border-border-subtle bg-surface-sunk/40 px-3 lg:hidden">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-text-primary">
                {VIEWER_COPY.contents}
              </summary>
              <div className="pb-2">{contents}</div>
            </details>
            <nav aria-label={VIEWER_COPY.contents} className="hidden lg:sticky lg:top-8 lg:block">
              <p className="mb-2 px-2 text-xs font-semibold tracking-wide text-text-muted uppercase">
                {VIEWER_COPY.contents}
              </p>
              {contents}
            </nav>
          </aside>
          <div className="min-w-0 max-w-[760px]">
            <p className="mb-6 border-b border-border-subtle pb-3 text-[14px] text-text-muted">
              {doc.effective_date ? `Last updated ${doc.effective_date} · ` : ""}
              Version <strong className="font-semibold">{doc.version}</strong>
            </p>
            <article
              className="break-words text-[15px] text-text-secondary [&_h1]:mb-5 [&_h1]:text-[26px] [&_h1]:font-bold [&_h1]:leading-tight [&_h1]:text-text-primary lg:[&_h1]:text-[30px] [&_h2]:mt-9 [&_h2]:mb-3 [&_h2]:scroll-mt-4 [&_h2]:text-[18px] [&_h2]:font-semibold [&_h2]:text-text-primary [&_li]:mb-1.5 [&_li]:leading-relaxed [&_p]:mb-3 [&_p]:leading-[1.7] [&_strong]:font-semibold [&_ul]:mb-4 [&_ul]:ml-5 [&_ul]:list-disc"
              // @minty/shared/legal's renderMarkdown escapes the source before applying any markup; only heading ids
              // are added above, from that escaped text.
              dangerouslySetInnerHTML={{ __html: html }}
            />
            <p className="mt-10">
              <button
                type="button"
                onClick={() => scroller.current?.scrollTo({ top: 0 })}
                className="inline-flex min-h-11 items-center text-[14px] font-semibold text-text-link underline underline-offset-2"
              >
                {VIEWER_COPY.backToTop}
              </button>
            </p>
            <p className="mt-6 border-t border-border-subtle pt-4 text-xs break-all text-text-muted">
              {VIEWER_COPY.fingerprint} {doc.sha256}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

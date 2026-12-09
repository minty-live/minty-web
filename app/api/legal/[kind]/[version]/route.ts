/**
 * One legal document as JSON (`/api/legal/terms/current` for the live wording,
 * `/api/legal/terms/beta-1` for a named version). The text is `@minty/shared/legal`'s since v0.57
 * (the user, 2026-12-09); this app has no legal page of its own - its tick boxes link to the Legal
 * centre on www.dailyminty.com - but it still reads the documents here: the Terms gate checks each
 * owed version's fingerprint against accounts-api's and sends it back on accept, sign-up does the
 * same, and the Beta Transition Terms (not on www yet) open in this app's viewer.
 *
 * STATIC. `generateStaticParams` enumerates every kind x version plus the literal `current`, and
 * `dynamicParams = false` 404s anything else, so the JSON is rendered at BUILD time and the registry
 * (`@minty/shared/legal/server`) is never on a request's path.
 *
 * Who reads it: `components/ui/TermsGate.tsx` and `features/auth/api/signIn.ts`, both through
 * `lib/legal/client.ts`.
 */

import { DOCUMENT_KINDS, isDocumentKind } from "@minty/shared/legal";
import { allVersions, currentVersion, getDocument } from "@minty/shared/legal/server";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return DOCUMENT_KINDS.flatMap((kind) =>
    [...allVersions(kind), "current"].map((version) => ({ kind, version })),
  );
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ kind: string; version: string }> },
) {
  const { kind, version } = await params;
  if (!isDocumentKind(kind)) {
    return Response.json({ error: "No such document." }, { status: 404 });
  }

  const asked = version === "current" ? currentVersion(kind) : version;
  const document = getDocument(kind, asked);
  if (!document) {
    return Response.json({ error: "No such document." }, { status: 404 });
  }

  return Response.json(document, {
    headers: {
      // A named version is immutable - a change is a new file, never an edit. `current` moves
      // when CURRENT_TERMS_VERSION does, which is a deploy, so it is only ever revalidated.
      "Cache-Control":
        version === "current"
          ? "public, max-age=0, must-revalidate"
          : "public, max-age=31536000, immutable",
    },
  });
}

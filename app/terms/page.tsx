/**
 * The live document is shown on the marketing site since 2026-12-01 (www.dailyminty.com/terms),
 * which reads this app's text. This address stays as a permanent redirect so every old link still
 * lands on it. Archived versions stay here: `/terms/<version>`.
 */
import { permanentRedirect } from "next/navigation";

import { LEGAL_PATHS } from "@/lib/legal/paths";

export default function Terms() {
  permanentRedirect(LEGAL_PATHS.terms);
}

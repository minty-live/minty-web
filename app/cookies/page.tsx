/**
 * The live document is shown on the marketing site since 2026-12-01 (www.dailyminty.com/cookies),
 * which reads this app's text. This address stays as a permanent redirect so every old link still
 * lands on it. Archived versions stay here: `/cookies/<version>`.
 */
import { permanentRedirect } from "next/navigation";

import { LEGAL_PATHS } from "@/lib/legal/paths";

export default function Cookies() {
  permanentRedirect(LEGAL_PATHS.cookies);
}

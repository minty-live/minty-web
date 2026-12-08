/**
 * The cat holding the Terms, centred above the heading of the acceptance page and the sign-up terms
 * popup (the user, 2026-12-08). Decorative: the heading says what the screen is, so `alt=""`.
 * `public/legal/minty-terms.png` is the cat cut to its own outline (470 x 512, transparent), so the
 * height given here is the cat's height.
 */

import Image from "next/image";

export function TermsPicture({ height }: { height: number }) {
  return (
    <div className="flex justify-center">
      <Image
        src="/legal/minty-terms.png"
        alt=""
        width={470}
        height={512}
        priority
        style={{ height, width: "auto" }}
      />
    </div>
  );
}

import type { Matcher } from "@testing-library/react";

/**
 * Matches the one element whose whole text is `text`, even when a link splits it (the default
 * matcher reads only an element's own text nodes) - the innermost such element, not its parents.
 */
export function whole(text: string): Matcher {
  return (_content, element) =>
    element?.textContent === text &&
    Array.from(element.children).every((child) => child.textContent !== text);
}

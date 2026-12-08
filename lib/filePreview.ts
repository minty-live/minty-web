/**
 * The file preview, through `@minty/shared/filePreview`: registered here so the "Talk to Minty"
 * chat can show an attached PDF (user, 2026-12-08; its photos need nothing). Imported by
 * components/ui/ContactLauncher.tsx before the chat can draw.
 *
 * The icon font is the Outlined one app/globals.css loads. This app shows no SAVED file through
 * the preview - the chat's files are still in the browser - so nothing ever asks it to fetch one;
 * if something does, it fails loudly rather than drawing an empty preview.
 */
import { registerFilePreviewHost } from "@minty/shared/filePreview";

registerFilePreviewHost({
  iconClass: "material-symbols-outlined",
  fetchBlob: (apiPath) =>
    Promise.reject(new Error(`minty-web previews no saved file (asked for ${apiPath})`)),
});

export * from "@minty/shared/filePreview";

"use client";

/**
 * The Minty cat at the bottom right of every page, and its "Talk to Minty" chat - drawn by
 * `@minty/shared/contact` (v0.14, owner 2026-11-05), in the sidebar's look. This app hands it its
 * accounts-api call (`POST /api/me/contact` - a form since v0.49, carrying any attached files - which
 * mails the team with the person as Reply-To) and its toast. A page can add its own line to the cat's pop-up with `useContactActions` (none does since
 * 2026-11-11, when the entity list's "Create company" went back to its own button - a floating "+"
 * until 2026-12-08, now a button above the search, the cat sitting where the "+" was).
 */

import {
  ContactLauncher as SharedContactLauncher,
  contactFormData,
  type ContactMessage,
  type ContactReceipt,
} from "@minty/shared/contact";

import "@/components/ui/sidebarHost";
// the chat previews an attached PDF through the shared viewer (user, 2026-12-08)
import "@/lib/filePreview";
import { useToast } from "@/components/ui/Toast";
import { mintyFetch } from "@/lib/apiClient";

const send = (message: ContactMessage) =>
  mintyFetch<ContactReceipt>("/api/me/contact", { method: "POST", form: contactFormData(message) });

export function ContactLauncher() {
  const { showToast } = useToast();
  return <SharedContactLauncher send={send} notify={showToast} />;
}

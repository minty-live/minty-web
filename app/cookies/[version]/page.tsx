/**
 * One version of the Cookie Policy - `/cookies/2026-11-28`. Old versions are never deleted, so
 * the policy that was live on a given day stays readable.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LegalDocumentPage } from "@/components/ui/LegalDocumentPage";
import { COOKIES } from "@/lib/legal/document";
import { allVersions, getDocument } from "@/lib/legal/registry.server";

export const dynamicParams = false;

export function generateStaticParams() {
  return allVersions(COOKIES).map((version) => ({ version }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ version: string }>;
}): Promise<Metadata> {
  const { version } = await params;
  return { title: `Cookie Policy (${version}) - Minty` };
}

export default async function CookiesVersion({ params }: { params: Promise<{ version: string }> }) {
  const { version } = await params;
  const document = getDocument(COOKIES, version);
  if (!document) notFound();
  return <LegalDocumentPage document={document} />;
}

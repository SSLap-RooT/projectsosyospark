import type { Metadata } from 'next';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { OperatorShell } from '../../../../features/operator/operator-shell';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Institution panel',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section } = await params;
  return (
    <>
      <HtmlLang locale="en" />
      <OperatorShell locale="en" kind="institution" segments={section} />
    </>
  );
}

import type { Metadata } from 'next';
import { HtmlLang } from '../../../features/locale/html-lang';
import { OperatorShell } from '../../../features/operator/operator-shell';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Kurum Paneli',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section } = await params;
  return (
    <>
      <HtmlLang locale="tr" />
      <OperatorShell locale="tr" kind="institution" segments={section} />
    </>
  );
}

import type { ReactNode } from 'react';
import { HtmlLang } from '../../../../features/locale/html-lang';

export default function EnLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="en">
      <HtmlLang locale="en" />
      {children}
    </div>
  );
}

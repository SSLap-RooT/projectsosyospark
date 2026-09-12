import type { ReactNode } from 'react';
import { HtmlLang } from '../../../../features/locale/html-lang';

export default function DeLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="de">
      <HtmlLang locale="de" />
      {children}
    </div>
  );
}

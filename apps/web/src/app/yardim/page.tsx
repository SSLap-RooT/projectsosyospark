import { LegalPage } from '../../features/legal/legal-page';
import { HelpContent } from '../../features/support/help-page';
import { supportCopy } from '../../features/support/support-copy';

export default function Page() {
  const t = supportCopy.tr;
  return (
    <LegalPage title={t.help} lead={t.lead}>
      <HelpContent locale="tr" />
    </LegalPage>
  );
}

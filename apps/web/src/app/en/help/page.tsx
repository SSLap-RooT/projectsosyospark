import { LegalPage } from '../../../features/legal/legal-page';
import { HelpContent } from '../../../features/support/help-page';
import { supportCopy } from '../../../features/support/support-copy';

export default function Page() {
  const t = supportCopy.en;
  return (
    <LegalPage title={t.help} lead={t.lead}>
      <HelpContent locale="en" />
    </LegalPage>
  );
}

import type { Metadata } from 'next';
import { BusinessDetails, LegalDraftNotice } from '../../features/legal/business-details';
import {
  CancellationTerms,
  DigitalDeliveryTerms,
} from '../../features/legal/digital-service-terms';
import { LegalPage } from '../../features/legal/legal-page';

export const metadata: Metadata = {
  title: 'Teslimat ve İade Şartları',
  alternates: { canonical: '/teslimat-ve-iade' },
  description:
    'SosyoSpark dijital hizmet, üyelik ve bakiye işlemlerinde ifa, iptal ve iade bilgileri.',
};

export default function Page() {
  return (
    <LegalPage
      title="Teslimat ve İade Şartları"
      lead="Dijital hizmetlerin sunulması ve başvuru esasları."
    >
      <LegalDraftNotice />
      <h2>Dijital hizmetlerin sunulması</h2>
      <DigitalDeliveryTerms />
      <h2>İptal, cayma ve iade</h2>
      <CancellationTerms />
      <h2>Başvuru ve işletmeci bilgileri</h2>
      <BusinessDetails />
    </LegalPage>
  );
}

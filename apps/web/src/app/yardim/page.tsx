import type { Metadata } from 'next';
import { HelpRoute } from '../../features/support/help-route';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Yardım',
  alternates: { canonical: '/yardim' },
  description: 'SosyoSpark kullanımı, hesap, güvenlik ve ödeme konularında yardım ve iletişim.',
};

export default function Page() {
  return <HelpRoute locale="tr" />;
}

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { redirect } from 'next/navigation';
import { middleware } from '../../middleware';
import { fetchSession } from '../auth/session';
import ChildSafetyPage, { metadata as safetyMetadata } from '../../app/cocuk-guvenligi/page';
import DeletionPage, { metadata as deletionMetadata } from '../../app/hesap-silme/page';
import { GET as robots } from '../../app/robots.txt/route';
import AboutPage from '../../app/hakkimizda/page';
import DeliveryPage from '../../app/teslimat-ve-iade/page';
import PrivacyPage from '../../app/gizlilik/page';
import AgreementPage from '../../app/mesafeli-satis-sozlesmesi/page';
import CookiePolicyPage from '../../app/cerez-politikasi/page';
import { PurchaseSummary } from './purchase-summary';
import { CheckoutLegal } from './checkout-legal';
import { metadata as aboutMetadata } from '../../app/hakkimizda/page';
import { metadata as deliveryMetadata } from '../../app/teslimat-ve-iade/page';
import { metadata as privacyMetadata } from '../../app/gizlilik/page';
import { metadata as agreementMetadata } from '../../app/mesafeli-satis-sozlesmesi/page';
import { metadata as cookieMetadata } from '../../app/cerez-politikasi/page';
import { metadata as helpMetadata } from '../../app/yardim/page';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'example.test' }) }));
vi.mock('../theme/theme-toggle', () => ({ ThemeToggle: () => null }));
vi.mock('../auth/session', () => ({
  fetchSession: vi.fn(() => {
    throw new Error('Legal documents must not depend on session lookup');
  }),
}));
vi.mock('next/navigation', () => ({
  redirect: vi.fn(() => {
    throw new Error('Legal documents must not redirect');
  }),
}));

function expectBusinessDetails(container: HTMLElement) {
  const details = within(container);
  for (const value of ['Samet Lap', 'Şeyhcui Mahallesi Kanuni Caddesi No: 11, Amasya']) {
    expect(details.getByText(value)).toBeInTheDocument();
  }
  expect(details.queryByText('6080227067')).not.toBeInTheDocument();
  expect(details.queryByText('Amasya Vergi Dairesi')).not.toBeInTheDocument();
  expect(details.getByText('+90 540 267 35 27').closest('a')).toHaveAttribute(
    'href',
    'tel:+905402673527',
  );
  expect(details.getByRole('link', { name: 'destek@sosyospark.com' })).toHaveAttribute(
    'href',
    'mailto:destek@sosyospark.com',
  );
  // Kullanıcıya ham "TODO" işaretçisi gösterilmemeli.
  expect(details.queryAllByText(/TODO/)).toHaveLength(0);
  expect(details.getByText('Başvuru kanalları').nextElementSibling).toHaveTextContent(
    'destek@sosyospark.com',
  );
  expect(container.querySelectorAll('a[href^="mailto:"]')).toHaveLength(1);
}

describe('Public legal pages', () => {
  it('exposes child safety rules and reporting channels without a session', async () => {
    const response = middleware(new NextRequest('https://example.test/cocuk-guvenligi'));
    expect(response.status).toBe(200);
    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(response.headers.has('location')).toBe(false);
    expect((await (await robots()).text()).split('\n')).toContain('Allow: /cocuk-guvenligi');
    render(<ChildSafetyPage />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'SosyoSpark Çocuk Güvenliği Standartları' }),
    ).toBeInTheDocument();
    const main = screen.getByRole('main');
    for (const rule of [
      '(CSAE) kesinlikle yasaklar',
      '(CSAM)',
      'Şikâyet et',
      'Mesajı bildir',
      'Şikâyeti gönder',
      'kaldırırız',
      'yetkili makamlara bildiririz',
    ]) {
      expect(main).toHaveTextContent(rule);
    }
    expect(within(main).getByRole('link', { name: 'contact@corelap.com' })).toHaveAttribute(
      'href',
      'mailto:contact@corelap.com',
    );
    expect(fetchSession).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it('shows public instructions but routes deletion only through authenticated settings', async () => {
    const response = middleware(new NextRequest('https://example.test/hesap-silme'));
    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(await (await robots()).text()).toContain('Allow: /hesap-silme');
    render(<DeletionPage />);
    expect(
      screen.getByRole('heading', { name: 'SosyoSpark hesap silme', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Hesap ayarlarını açın' })).toHaveAttribute(
      'href',
      '/profil/duzenle#hesap-kapatma',
    );
    const main = screen.getByRole('main');
    expect(main).toHaveTextContent('giriş yapmanız gerekir');
    expect(main.querySelector('form, button, input, a[href^="mailto:"]')).toBeNull();
    expect(
      within(main)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/profil/duzenle#hesap-kapatma', '/sifremi-unuttum', '/gizlilik']);
    expect(screen.getByRole('main')).toHaveTextContent('en geç 30 gün');
    expect(screen.getByRole('main')).toHaveTextContent('en az üç yıl');
    expect(fetchSession).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });
  it.each([
    ['Hakkımızda', AboutPage, '/hakkimizda'],
    ['Teslimat ve İade Şartları', DeliveryPage, '/teslimat-ve-iade'],
    ['Gizlilik', PrivacyPage, '/gizlilik'],
    ['Çerez Politikası', CookiePolicyPage, '/cerez-politikasi'],
    ['Mesafeli Satış Sözleşmesi', AgreementPage, '/mesafeli-satis-sozlesmesi'],
  ] as const)(
    'renders %s independently of session state without redirecting and includes operator contact details',
    (title, Page, path) => {
      // A synthetic cookie checks middleware pass-through, not real authentication.
      // Rendering must not consult session state at all, so logged-in users use the same document.
      for (const cookie of ['', 'legal-test-session=synthetic']) {
        const response = middleware(
          new NextRequest(new URL(path, 'https://example.test'), {
            headers: cookie ? { cookie } : {},
          }),
        );
        expect(response.status).toBe(200);
        expect(response.headers.get('x-middleware-next')).toBe('1');
        expect(response.headers.has('location')).toBe(false);
        expect(response.headers.has('x-middleware-rewrite')).toBe(false);
        expect(response.headers.has('set-cookie')).toBe(false);
      }
      render(<Page />);

      expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
      expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
      expect(screen.getByRole('link', { name: 'İçeriğe geç' })).toHaveAttribute(
        'href',
        '#main-content',
      );
      expectBusinessDetails(screen.getByRole('main'));
      expect(fetchSession).not.toHaveBeenCalled();
      expect(redirect).not.toHaveBeenCalled();
    },
  );

  it('keeps delivery and cancellation wording shared between the two legal documents', () => {
    const { unmount } = render(<DeliveryPage />);
    const delivery = screen.getByText(
      /SosyoSpark üzerindeki Katılım Hakkı, reklam ve dijital üyelik/,
    ).textContent;
    const cancellation = screen.getByText(/İptal, cayma ve iade talepleri;/).textContent;
    expect(screen.getByText('Bu metin mevcut platform işleyişini açıklar.')).toBeInTheDocument();
    unmount();

    render(<AgreementPage />);
    expect(
      screen.getByText(/SosyoSpark üzerindeki Katılım Hakkı, reklam ve dijital üyelik/).textContent,
    ).toBe(delivery);
    expect(screen.getByText(/İptal, cayma ve iade talepleri;/).textContent).toBe(cancellation);
    expect(
      screen.getByText(/Geçerli işlem tutarı ödeme sırasında belirlenecek/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Alıcının doğrulanmış adı soyadı ödeme sırasında doğrulanarak doldurulacak/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\d+,\d{2} ₺/)).not.toBeInTheDocument();
  });

  it('covers payment provider, private-cache exclusions, data retention and application rights', () => {
    render(<PrivacyPage />);
    expect(
      screen.getByRole('link', { name: 'SosyoSpark Çocuk Güvenliği Standartları' }),
    ).toHaveAttribute('href', '/cocuk-guvenligi');
    expect(screen.getByText(/ödeme sağlayıcısı Shopier kullanılır/)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Çerezler ve tarayıcı depolaması' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Hukuki sebepler, saklama ve güvenlik' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/authenticated API yanıtları, finansal işlemler ve özel ödeme verileri/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/saklanması yasal olarak gerekli finansal veya güvenlik kayıtlarının/),
    ).toBeInTheDocument();
    expect(screen.getByText(/KVKK kapsamında kişisel verilerinizin/)).toBeInTheDocument();
    expect(screen.getByText('Bu metin mevcut platform işleyişini açıklar.')).toBeInTheDocument();
  });

  // These pages are listed in sitemap.xml, so a crawler reaching them has to
  // find a self-referencing canonical. Without one the sitemap entry and the page
  // disagree about which URL is authoritative.
  it.each([
    ['/hakkimizda', aboutMetadata],
    ['/yardim', helpMetadata],
    ['/gizlilik', privacyMetadata],
    ['/hesap-silme', deletionMetadata],
    ['/cocuk-guvenligi', safetyMetadata],
    ['/cerez-politikasi', cookieMetadata],
    ['/mesafeli-satis-sozlesmesi', agreementMetadata],
    ['/teslimat-ve-iade', deliveryMetadata],
  ] as const)('gives %s a self-referencing canonical', (path, pageMetadata) => {
    expect(pageMetadata.alternates?.canonical).toBe(path);
  });
});

describe('PurchaseSummary', () => {
  it('renders supplied digital service and buyer data without floating point money conversion', () => {
    render(
      <PurchaseSummary
        purchase={{
          kind: 'digital_service',
          serviceName: 'Test hizmeti',
          amountKurus: '900719925474099301',
          servicePeriod: 'Test kapsamı',
          taxInformation: 'Test vergi dökümü',
          reference: 'test-reference',
          buyer: {
            fullName: 'Test Alıcı',
            email: 'buyer@example.test',
            phone: 'test-phone',
            address: 'Test adresi',
          },
        }}
      />,
    );

    expect(screen.getByText('Test hizmeti')).toBeInTheDocument();
    expect(screen.getByText('9.007.199.254.740.993,01 ₺')).toBeInTheDocument();
    expect(screen.getByText('Test Alıcı')).toBeInTheDocument();
    expect(screen.getByText('buyer@example.test')).toBeInTheDocument();
    // Kullanıcıya ham bir "TODO" işaretçisi gösterilmemeli.
    expect(screen.queryByText(/TODO/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Önizleme, ödeme doğrulaması veya sözleşme kabul kaydı değildir/),
    ).toBeInTheDocument();
  });

  it.each([null, '', '0', '-1', '1.25', 'invalid'])(
    'does not invent a price for %s',
    (amountKurus) => {
      render(
        <PurchaseSummary
          purchase={{ kind: 'wallet_topup', serviceName: 'Cüzdan bakiyesi yükleme', amountKurus }}
        />,
      );
      expect(
        screen.getByText(/Geçerli işlem tutarı ödeme sırasında belirlenecek/),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/tek başına bir dijital hizmet satın alımı değildir/),
      ).toBeInTheDocument();
    },
  );

  it('shares operator details and uses clean legal links without putting buyer data in URLs', () => {
    const { container } = render(
      <CheckoutLegal
        purchase={{
          kind: 'wallet_topup',
          serviceName: 'Cüzdan bakiyesi yükleme',
          amountKurus: '12345',
          buyer: { address: 'Test adresi' },
        }}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Ödeme öncesi yasal bilgiler' });
    expectBusinessDetails(container);
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/teslimat-ve-iade', '/gizlilik', '/mesafeli-satis-sozlesmesi']);
    for (const link of within(nav).getAllByRole('link')) {
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link).toHaveAccessibleName(/yeni sekme/);
    }
  });
});

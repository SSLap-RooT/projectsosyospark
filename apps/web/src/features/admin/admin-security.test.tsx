import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { AdminEmailGate } from './admin-email-gate';
import { AdminSecurity } from './admin-security';
import { AdminRoleProvider } from './admin-role';
import { auditActionTitle, AuditSnapshot, readableValue } from './admin-audit-presentation';
afterEach(() => vi.unstubAllGlobals());
describe('Türkçe güvenlik ekranı', () => {
  it('kod kontrolü bitmeden yönetim içeriğini açmaz', async () => {
    const user = userEvent.setup();
    let verified = false;
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith('/confirm')) verified = true;
      return { ok: true, status: 200, json: async () => ({ verified }) };
    });
    vi.stubGlobal('fetch', fetcher);
    render(<AdminEmailGate>Yönetim içeriği</AdminEmailGate>);
    expect(screen.queryByText('Yönetim içeriği')).toBeNull();
    await user.click(await screen.findByText('E-posta ile kod gönder'));
    await user.type(screen.getByLabelText('Doğrulama kodu'), '123456');
    await user.click(screen.getByText('Doğrula ve devam et'));
    expect(await screen.findByText('Yönetim içeriği')).toBeInTheDocument();
  });
  it('yabancı teknik ifadeleri ve bilinmeyen alanları yazmaz', () => {
    expect(auditActionTitle('PATCH /api/v1/admin/groups/:publicId', 'groups', 'tr')).toBe(
      'Gruplar · Düzenleme isteği',
    );
    expect(auditActionTitle('internal.new_code', 'raw_scope', 'tr')).not.toMatch(
      /raw_scope|new_code/,
    );
    expect(readableValue('extension_mime_mismatch')).toMatch(/uyuşmuyor/);
    render(
      <AuditSnapshot
        locale="tr"
        value={{ status: 'pending_review', privateField: 'hidden-internal', role: 'super_admin' }}
      />,
    );
    expect(screen.getByText('İnceleme bekliyor')).toBeInTheDocument();
    expect(screen.getByText('Süper yönetici')).toBeInTheDocument();
    expect(screen.queryByText('hidden-internal')).toBeNull();
  });
  it('genel güvenlik özetini bölge yöneticisine açmaz', () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    render(
      <AdminRoleProvider role="district_admin">
        <AdminSecurity />
      </AdminRoleProvider>,
    );
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('tarih, olay grubu ve üye filtresini sunucuya iletir, filtre değişince ilk sayfaya döner', async () => {
    const calls: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
      expect(url).toBe('/api/v1/admin/security-events/search');
      calls.push(JSON.parse(String(options.body)));
      return {
        ok: true,
        json: async () => ({
          events: [],
          next: '99',
          host: null,
          summary: { total: 51, high: 7, failed: 3, bots: 1 },
        }),
      };
    });
    render(
      <AdminRoleProvider role="super_admin">
        <AdminSecurity />
      </AdminRoleProvider>,
    );
    const person = userEvent.setup();
    await person.click(await screen.findByRole('button', { name: /Yüksek öncelik/ }));
    await person.selectOptions(screen.getByLabelText('Zaman aralığı'), '720');
    await person.click(screen.getByText('Daha eski'));
    expect(calls.at(-1)).toMatchObject({ group: 'high', hours: 720, before: '99' });
    await person.type(screen.getByRole('searchbox'), '@ada');
    await person.click(screen.getByRole('button', { name: 'Ara' }));
    expect(calls.at(-1)).toEqual({ group: 'high', hours: 720, q: 'ada' });
    await person.click(screen.getByText('Tüm filtreleri kaldır'));
    expect(calls.at(-1)).toEqual({ hours: 720, q: '' });
  });
  it('kaynağı ve deneme sonucunu anlaşılır biçimde gösterir', async () => {
    const report = {
      events: [
        {
          at: Date.now(),
          source: 'abcdef1234',
          id: '25',
          ip: '192.0.2.4',
          actor: { id: 'member', name: 'Ada', username: 'ada' },
          browser: 'Chrome/133',
          requests: 84,
          status: 401,
          area: 'mobile',
          kind: 'login',
          bot: true,
        },
      ],
      host: null,
    };
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => report }));
    render(
      <AdminRoleProvider role="super_admin">
        <AdminSecurity />
      </AdminRoleProvider>,
    );
    expect(await screen.findByText(/Oturum veya giriş bilgileri geçersiz/)).toBeInTheDocument();
    expect(screen.getByText(/Olası bot/)).toBeInTheDocument();
    expect(screen.queryByText('abcdef1234')).toBeNull();
    expect(screen.getByText(/Ada \(@ada\)/)).toBeInTheDocument();
    const person = userEvent.setup();
    await person.click(screen.getByText('Tarayıcı ve istek ayrıntıları'));
    expect(screen.getByText(/Chrome\/133/)).toBeInTheDocument();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await person.click(screen.getByText('Filtredeki 1 olayı temizle'));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('1 güvenlik olayı'));
    confirm.mockRestore();
  });
});

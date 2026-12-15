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
  it('kaynağı ve deneme sonucunu anlaşılır biçimde gösterir', async () => {
    const report = {
      events: [
        {
          at: Date.now(),
          source: 'abcdef1234',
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
  });
});

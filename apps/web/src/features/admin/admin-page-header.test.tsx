import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminPageHeader } from './admin-page-header';
import { QueueShell } from './admin-queue';

/*
 * Yönetim sayfasında tek bir `<h1>` olmalı. Daha önce `AdminPage` ve
 * `QueueShell` aynı etiketi başlık olarak basıyordu; ekran okuyucu ve belge
 * ana hattı için bu tekrarın geri gelmemesi testle sabitlenir.
 */

function findWebRoot(): string {
  let current = process.cwd();
  for (let depth = 0; depth < 6; depth += 1) {
    if (existsSync(join(current, 'src', 'features', 'auth', 'routes.ts'))) return current;
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error(`apps/web kökü bulunamadı (başlangıç: ${process.cwd()})`);
}

function collectSourceFiles(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collectSourceFiles(full, found);
    else if (entry.name.endsWith('.tsx') && !entry.name.includes('.test.')) found.push(full);
  }
  return found;
}

describe('AdminPageHeader', () => {
  it('sayfanın tek h1 başlığını çizer', () => {
    const { container } = render(
      <AdminPageHeader locale="tr" title="Etkinlikler" lead="Bekleyen ve yayınlanan kayıtlar" />,
    );

    const headings = container.querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent('Etkinlikler');
    expect(container.querySelector('.ss-head__lead')).toHaveTextContent(
      'Bekleyen ve yayınlanan kayıtlar',
    );
  });

  it('panel başlığı ikinci bir h1 üretmez', () => {
    const { container } = render(
      <QueueShell
        locale="tr"
        heading="Onay bekleyenler"
        forbidden={false}
        error={null}
        items={[{ id: '1' }]}
        emptyTitle="Kayıt yok"
        onRetry={() => {}}
      >
        <p>Kayıt satırı</p>
      </QueueShell>,
    );

    expect(container.querySelectorAll('h1')).toHaveLength(0);
    expect(screen.getByRole('heading', { level: 2, name: 'Onay bekleyenler' })).toBeInTheDocument();
  });

  it('yönetim modülleri kendi h1 başlığını yazmaz', () => {
    const adminDir = join(findWebRoot(), 'src', 'features', 'admin');
    const offenders = collectSourceFiles(adminDir)
      // Tek `<h1>` sahibi bu dosyadır.
      .filter((file) => !file.endsWith('admin-page-header.tsx'))
      .filter((file) =>
        // Yorumlarda `<h1>` geçmesi ihlal değildir; yalnız gerçek JSX aranır.
        /<h1[\s>]/.test(
          readFileSync(file, 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/^\s*\/\/.*$/gm, ''),
        ),
      )
      .map((file) => relative(adminDir, file));

    expect(offenders).toEqual([]);
  });
});

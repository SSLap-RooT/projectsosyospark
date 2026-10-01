'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Mobilde yönetim menüsü yatay kaydırılan tek bir şerittir. Aktif sayfa
 * görüntü alanının dışında kalırsa kullanıcı nerede olduğunu göremez; bu
 * sarmalayıcı aktif bağlantıyı görünür alana kaydırır.
 */
export function AdminNavScroll({ active, children }: { active: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  // Kabuk sayfa geçişlerinde yeniden bağlanmayabilir; aktif anahtar bağımlılık
  // olduğu için kaydırma her rota değişiminde yeniden uygulanır.
  useEffect(() => {
    const link = ref.current?.querySelector('.is-active');
    link?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [active]);

  return (
    <div className="adm-nav__scroll" ref={ref}>
      {children}
    </div>
  );
}

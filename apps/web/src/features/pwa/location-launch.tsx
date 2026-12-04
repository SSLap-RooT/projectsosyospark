'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { listDistricts, listProvinces } from '../auth/api';
import { resolveDiscoveryLocation } from '../auth/auth-discovery-api';
import {
  readDiscoveryLocation,
  rememberDiscoveryLocation,
} from '../auth/discovery-location-preference';
import { buildProvincePath } from '../locale';
import { isValidSlug } from '../../lib/district-params';

type Area = {
  provinceSlug: string;
  provinceName: string;
  districtSlug?: string;
  districtName?: string;
};

function currentArea(signal: AbortSignal): Promise<Area | null> {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), 8000);
    const finish = (area: Area | null) => {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      resolve(area);
    };
    const cancel = () => finish(null);
    signal.addEventListener('abort', cancel, { once: true });

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        if (signal.aborted) return;
        try {
          const { province, district } = await resolveDiscoveryLocation(
            coords.latitude,
            coords.longitude,
            signal,
          );
          if (signal.aborted || !province) return finish(null);
          rememberDiscoveryLocation({
            provinceId: province.id,
            ...(district ? { districtId: district.id } : {}),
          });
          finish({
            provinceSlug: province.slug,
            provinceName: province.name,
            ...(district ? { districtSlug: district.slug, districtName: district.name } : {}),
          });
        } catch {
          finish(null);
        }
      },
      cancel,
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60_000 },
    );
  });
}

async function rememberedArea(): Promise<Area | null> {
  const saved = readDiscoveryLocation();
  if (!saved) return null;
  try {
    const [{ provinces }, { districts }] = await Promise.all([
      listProvinces(),
      saved.districtId ? listDistricts(saved.provinceId) : { districts: [] },
    ]);
    const province = provinces.find((entry) => entry.id === saved.provinceId);
    if (!province) return null;
    const district = districts.find((entry) => entry.id === saved.districtId);
    return {
      provinceSlug: province.slug,
      provinceName: province.name,
      ...(district ? { districtSlug: district.slug, districtName: district.name } : {}),
    };
  } catch {
    return null;
  }
}

async function hubExists(path: string, signal: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(`/api/v1/public/${path}`, { credentials: 'omit', signal });
    return response.ok;
  } catch {
    return false;
  }
}

export function LocationLaunch({
  accountArea,
  accountPath,
}: {
  accountArea: Area | null;
  accountPath: string;
}) {
  const [unlisted, setUnlisted] = useState<Area | null>(null);
  const router = useRouter();

  useEffect(() => {
    const launch = new AbortController();
    const location = new AbortController();
    const budget = AbortSignal.timeout(14_000);
    const signal = AbortSignal.any([launch.signal, budget]);
    const go = (path: string) => {
      if (!launch.signal.aborted) router.replace(path);
    };
    const continueWithoutGps = () => go(accountPath);
    budget.addEventListener('abort', continueWithoutGps, { once: true });

    void (async () => {
      const current = await currentArea(AbortSignal.any([signal, location.signal]));
      location.abort();
      if (signal.aborted) return;
      const area = current ?? (await rememberedArea()) ?? accountArea;
      if (signal.aborted) return;
      if (!area || !isValidSlug(area.provinceSlug)) return go(accountPath);
      if (
        accountArea?.provinceSlug === area.provinceSlug &&
        accountArea.districtSlug === area.districtSlug
      ) {
        return go(accountPath);
      }

      const { provinceSlug, districtSlug } = area;
      const provincePath = buildProvincePath('tr', provinceSlug);
      if (
        districtSlug &&
        isValidSlug(districtSlug) &&
        (await hubExists(`districts/${provinceSlug}/${districtSlug}`, signal))
      ) {
        return go(`${provincePath}/${districtSlug}`);
      }
      if (await hubExists(`cities/${provinceSlug}`, signal)) return go(provincePath);
      if (!signal.aborted) setUnlisted(area);
    })()
      .catch(continueWithoutGps)
      .finally(() => budget.removeEventListener('abort', continueWithoutGps));

    return () => launch.abort();
  }, [accountArea, accountPath, router]);

  return (
    <main className="ss-page home-page">
      <header className="home-hero">
        <h1 className="home-hero__title">
          {unlisted
            ? [unlisted.provinceName, unlisted.districtName].filter(Boolean).join(' / ')
            : 'SosyoSpark açılıyor'}
        </h1>
        <p className="home-hero__lead" aria-live="polite">
          {unlisted
            ? 'Bu bölgede henüz herkese açık içerik yok.'
            : 'Konumunuz belirleniyor. İzin vermezseniz son bölgeniz kullanılır.'}
        </p>
        <Link className="ss-button ss-button--primary" href={accountPath}>
          Ana sayfaya git
        </Link>
      </header>
    </main>
  );
}

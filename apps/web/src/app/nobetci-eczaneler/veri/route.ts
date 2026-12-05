import { loadWebEnv } from '@sosyospark/config';
import { districtsResponseSchema, provincesResponseSchema } from '@sosyospark/contracts';
import { isValidSlug } from '../../../lib/district-params';
import { PHARMACY_PROVIDER, pharmacyListing } from '../../../features/pharmacies/pharmacy-data';

function reply(body: unknown, status: number) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const city = params.get('city') ?? '';
  const district = params.get('district');
  if (!isValidSlug(city) || (district !== null && !isValidSlug(district))) {
    return reply({ error: 'invalid_region' }, 400);
  }

  try {
    const signal = AbortSignal.timeout(6500);
    const base = `${loadWebEnv().API_INTERNAL_URL}/api/v1/locations`;
    const provinceResponse = await fetch(`${base}/provinces`, {
      signal,
      next: { revalidate: 3600 },
    });
    if (!provinceResponse.ok) throw new Error('Province list unavailable');
    const { provinces } = provincesResponseSchema.parse(await provinceResponse.json());
    const province = provinces.find((entry) => entry.slug === city);
    if (!province) return reply({ error: 'invalid_region' }, 404);
    if (district) {
      const districtResponse = await fetch(`${base}/provinces/${province.id}/districts`, {
        signal,
        next: { revalidate: 3600 },
      });
      if (!districtResponse.ok) throw new Error('District list unavailable');
      const { districts } = districtsResponseSchema.parse(await districtResponse.json());
      if (!districts.some((entry) => entry.slug === district)) {
        return reply({ error: 'invalid_region' }, 404);
      }
    }

    const query = new URLSearchParams({ city, limit: '200' });
    if (district) query.set('district', district);
    const response = await fetch(`${PHARMACY_PROVIDER}/api/public/v1/duty-pharmacies?${query}`, {
      redirect: 'error',
      headers: { Accept: 'application/json' },
      signal,
      next: { revalidate: 60 },
    });
    if (!response.ok) throw new Error('Provider unavailable');
    return reply(pharmacyListing(await response.json()), 200);
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}

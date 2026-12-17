import { Inject, Injectable } from '@nestjs/common';
import provinces from './data/turkey-adm1.json' with { type: 'json' };
import districts from './data/turkey-adm2.json' with { type: 'json' };
import { LocationsRepository } from './locations.repository.js';

interface Boundary {
  name: string;
  box: number[];
  polygons: number[][][][];
}

/** Suggests discovery preferences only. Never updates or authorizes account locations. */
@Injectable()
export class DiscoveryLocationService {
  constructor(@Inject(LocationsRepository) private readonly locations: LocationsRepository) {}

  center(province: string, district: string) {
    const region = (provinces as Boundary[]).find((b) => normalize(b.name) === normalize(province));
    if (!region) return null;
    const middle = ({ box: [west = 0, south = 0, east = 0, north = 0] }: Boundary) => ({
      longitude: (west + east) / 2,
      latitude: (south + north) / 2,
    });
    const match = (districts as Boundary[]).find((b) => {
      if (normalize(b.name) !== normalize(district)) return false;
      const p = middle(b);
      return contains(region, p.longitude, p.latitude);
    });
    return middle(match ?? region);
  }
  async resolve(latitude: number, longitude: number) {
    const provinceBoundary = (provinces as Boundary[]).find((boundary) =>
      contains(boundary, longitude, latitude),
    );
    if (!provinceBoundary) return { province: null, district: null };
    const province = (await this.locations.listProvinces()).find(
      (candidate) => normalize(candidate.name) === normalize(provinceBoundary.name),
    );
    if (!province) return { province: null, district: null };
    const districtBoundaries = (districts as Boundary[]).filter((boundary) =>
      contains(boundary, longitude, latitude),
    );
    const matches = (await this.locations.listDistricts(province.id)).filter((candidate) =>
      districtBoundaries.some((boundary) => normalize(boundary.name) === normalize(candidate.name)),
    );
    return { province, district: matches.length === 1 ? (matches[0] ?? null) : null };
  }
}

function normalize(value: string): string {
  return value
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .replace(/ (ili|ilcesi|province|district)$/u, '')
    .trim();
}

export function contains(boundary: Boundary, x: number, y: number): boolean {
  const [west = 0, south = 0, east = 0, north = 0] = boundary.box;
  if (x < west || x > east || y < south || y > north) return false;
  return boundary.polygons.some(([outer, ...holes]) =>
    outer ? inRing(outer, x, y) && !holes.some((ring) => inRing(ring, x, y)) : false,
  );
}

function inRing(ring: number[][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi = 0, yi = 0] = ring[i] ?? [];
    const [xj = 0, yj = 0] = ring[j] ?? [];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Check submitted public pins against the bundled boundaries without disclosing an address.
export function matchesBusinessDistrict(
  point: { latitude: number; longitude: number },
  province: string,
  district: string,
) {
  const within = (boundaries: Boundary[], name: string) =>
    boundaries.some(
      (b) => contains(b, point.longitude, point.latitude) && normalize(b.name) === normalize(name),
    );
  return within(provinces as Boundary[], province) && within(districts as Boundary[], district);
}

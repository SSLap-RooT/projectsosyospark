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
      if (districtName(b.name, province) !== normalize(district)) return false;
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
      districtBoundaries.some(
        (boundary) => districtName(boundary.name, province.name) === normalize(candidate.name),
      ),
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

// Only translate labels from the pinned ADM2 dataset. A suffix alone is not
// sufficient: "Gediz Merkez" belongs to Gediz, not to Kütahya Merkez.
const districtAliases = new Map([
  ['ardahan/ardahan', 'merkez'],
  ['giresun/giresun', 'merkez'],
  ['canakkale/imbros', 'gokceada'],
  ['istanbul/prince islands', 'adalar'],
  ['kirikkale/karakeceli', 'karakecili'],
  ['kutahya/gediz merkez', 'gediz'],
]);

function districtName(boundary: string, province: string) {
  const city = normalize(province);
  const label = normalize(boundary);
  if (
    label === city + ' merkez' ||
    label === city + ' (merkez)' ||
    label === city + ' (merkez ilce)' ||
    label === city + ' merkezi'
  )
    return 'merkez';
  return districtAliases.get(city + '/' + label) ?? label;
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
  const within = (b: Boundary) => contains(b, point.longitude, point.latitude);
  return (
    (provinces as Boundary[]).some((b) => within(b) && normalize(b.name) === normalize(province)) &&
    (districts as Boundary[]).some(
      (b) => within(b) && districtName(b.name, province) === normalize(district),
    )
  );
}

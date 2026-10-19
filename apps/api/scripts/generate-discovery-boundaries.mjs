// Reproducible, pinned data generation; never called during requests or deployment.
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const digests = [
  '94f64008c50e1953a56eb9dc1fb7367944d2290c6da5976a4f31e7eca35b3117',
  '17af9a6bff9bed53390e49cbbf66569e0d296f134cd4528e1dc3c0d204e358f3',
];
for (const level of [1, 2]) {
  const url = `https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/9469f09/releaseData/gbOpen/TUR/ADM${level}/geoBoundaries-TUR-ADM${level}_simplified.geojson`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Boundary download failed: ${response.status}`);
  const source = await response.text();
  if (createHash('sha256').update(source).digest('hex') !== digests[level - 1]) {
    throw new Error('Boundary checksum mismatch');
  }
  const data = JSON.parse(source).features.map(({ properties, geometry }) => {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    const points = polygons.flat(2);
    const box = [
      Math.min(...points.map((p) => p[0])),
      Math.min(...points.map((p) => p[1])),
      Math.max(...points.map((p) => p[0])),
      Math.max(...points.map((p) => p[1])),
    ];
    return { name: properties.shapeName, box, polygons };
  });
  await writeFile(
    new URL(`../src/locations/data/turkey-adm${level}.json`, import.meta.url),
    JSON.stringify(data) + '\n',
  );
  console.log(`ADM${level}: ${data.length} boundaries`);
}

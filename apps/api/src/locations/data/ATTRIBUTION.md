# Offline discovery location boundaries

Source: geoBoundaries gbOpen, pinned revision `9469f09`, Turkey (2021 boundaries).
These simplified boundaries are used only to suggest a discovery city/district,
not for account location verification or geographic access control.

- ADM1: OpenStreetMap / OSM Boundaries, CC BY-SA 2.0, as declared by
  https://www.geoboundaries.org/api/current/gbOpen/TUR/ADM1/
- ADM2: OpenStreetMap / OSM Boundaries, Open Database License 1.0, as declared by
  https://www.geoboundaries.org/api/current/gbOpen/TUR/ADM2/
- Copyright/attribution: https://www.openstreetmap.org/copyright
- CC BY-SA 2.0: https://creativecommons.org/licenses/by-sa/2.0/
- ODbL 1.0: https://opendatacommons.org/licenses/odbl/1-0/

`turkey-adm1.json` and `turkey-adm2.json` are derived databases: properties reduced
to names and bounding boxes, geometry unchanged. They retain their respective
source licenses (including share-alike); application code is not boundary data.
Regenerate with `node apps/api/scripts/generate-discovery-boundaries.mjs`.
The generator pins and verifies both upstream SHA-256 checksums.

No visitor coordinates are sent to geoBoundaries, OpenStreetMap or any other
external service. Exact coordinates are processed transiently by the local API.
Unmatched/outdated boundaries fall back to manual province/district selection.

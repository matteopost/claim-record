// Fetch the public geographic references used by the map modes.
//
// Sources are Rio de Janeiro's official ArcGIS services (IPP/PCRJ). The
// orthophoto is CC BY 4.0. The terrain values come from the 2019 LiDAR DTM,
// sampled at its native 5 m resolution. Run this script only when the
// reference coordinate or requested extent changes.

import fs from 'node:fs/promises';
import path from 'node:path';


const REFERENCE = {
  latitude: -22.875027,
  longitude: -43.239814,
  widthMetres: 46.068622,
  depthMetres: 47.453653,
  columns: 11,
  rows: 11
};

const ORTHOPHOTO_SERVICE =
  'https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Imagens/Mosaico_2024/ImageServer';

const TERRAIN_SERVICE =
  'https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Cartografia/'
  + 'Modelo_Digital_de_Terreno__Lidar_2019__escala_1_10_000_/MapServer';


function offsetCoordinate(eastMetres, northMetres) {
  const latitudeRadians = REFERENCE.latitude * Math.PI / 180;

  return {
    latitude: REFERENCE.latitude + northMetres / 111320,
    longitude: REFERENCE.longitude + eastMetres / (111320 * Math.cos(latitudeRadians))
  };
}


function webMercator(longitude, latitude) {
  const radius = 6378137;

  return {
    x: radius * longitude * Math.PI / 180,
    y: radius * Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360))
  };
}


async function fetchJson(url, parameters = {}) {
  const target = new URL(url);
  for (const [key, value] of Object.entries(parameters)) {
    target.searchParams.set(key, String(value));
  }

  const response = await fetch(target);
  if (!response.ok) throw new Error(`${response.status} ${target}`);
  return response.json();
}


async function fetchElevation(longitude, latitude) {
  const halfLongitude = 0.0008;
  const halfLatitude = 0.0008;

  const result = await fetchJson(`${TERRAIN_SERVICE}/identify`, {
    geometry: `${longitude},${latitude}`,
    geometryType: 'esriGeometryPoint',
    sr: 4326,
    layers: 'all',
    tolerance: 2,
    mapExtent: [
      longitude - halfLongitude,
      latitude - halfLatitude,
      longitude + halfLongitude,
      latitude + halfLatitude
    ].join(','),
    imageDisplay: '800,800,96',
    returnGeometry: false,
    f: 'json'
  });

  const rawValue = result.results?.[0]?.attributes?.['Classify.Pixel Value'];
  const elevation = Number(rawValue);

  if (!Number.isFinite(elevation)) {
    throw new Error(`No DTM elevation returned at ${latitude}, ${longitude}`);
  }

  return elevation;
}


async function main() {
  const latitudeRadians = REFERENCE.latitude * Math.PI / 180;
  const centre = webMercator(REFERENCE.longitude, REFERENCE.latitude);
  const halfWidth = REFERENCE.widthMetres / (2 * Math.cos(latitudeRadians));
  const halfDepth = REFERENCE.depthMetres / (2 * Math.cos(latitudeRadians));

  const image = await fetchJson(`${ORTHOPHOTO_SERVICE}/exportImage`, {
    bbox: [
      centre.x - halfWidth,
      centre.y - halfDepth,
      centre.x + halfWidth,
      centre.y + halfDepth
    ].join(','),
    bboxSR: 3857,
    imageSR: 3857,
    size: '1200,1236',
    format: 'png',
    interpolation: '+RSP_BilinearInterpolation',
    f: 'json'
  });

  const imageResponse = await fetch(image.href);
  if (!imageResponse.ok) throw new Error(`Could not download ${image.href}`);

  const elevations = [];

  // North first: PlaneGeometry's first row maps to the north/top edge.
  for (let row = 0; row < REFERENCE.rows; row += 1) {
    const north = REFERENCE.depthMetres / 2
      - row * REFERENCE.depthMetres / (REFERENCE.rows - 1);

    const rowValues = await Promise.all(
      Array.from({ length: REFERENCE.columns }, async (_, column) => {
        const east = -REFERENCE.widthMetres / 2
          + column * REFERENCE.widthMetres / (REFERENCE.columns - 1);
        const point = offsetCoordinate(east, north);

        return fetchElevation(point.longitude, point.latitude);
      })
    );

    elevations.push(rowValues);
  }

  const flat = elevations.flat();
  const metadata = {
    ...REFERENCE,
    assumedModelNorth: { x: 0, z: -1 },
    alignmentStatus: 'provisional',
    alignmentNote: 'The supplied pin is treated as the model centre. The Blender source does not encode a geographic origin or north axis; control points are required to validate the overlay.',
    orthophoto: {
      year: 2024,
      resolutionMetres: 0.15,
      attribution: 'Instituto Pereira Passos, Prefeitura da Cidade do Rio de Janeiro',
      licence: 'CC BY 4.0',
      service: ORTHOPHOTO_SERVICE,
      asset: '/geo/mare-orthophoto-2024.png'
    },
    terrain: {
      year: 2019,
      resolutionMetres: 5,
      attribution: 'Instituto Pereira Passos, Prefeitura da Cidade do Rio de Janeiro',
      service: TERRAIN_SERVICE,
      minimumMetres: Math.min(...flat),
      maximumMetres: Math.max(...flat),
      elevations
    }
  };

  await fs.mkdir(path.resolve('static/geo'), { recursive: true });
  await fs.writeFile(
    path.resolve('static/geo/mare-orthophoto-2024.png'),
    Buffer.from(await imageResponse.arrayBuffer())
  );

  await fs.writeFile(
    path.resolve('src/lib/geospatial-reference.js'),
    '// Generated by scripts/fetch_geospatial_reference.mjs.\n'
      + `export const MARE_GEO_REFERENCE = ${JSON.stringify(metadata, null, 2)};\n`
  );

  console.log(JSON.stringify({
    image: metadata.orthophoto.asset,
    terrainMinimum: metadata.terrain.minimumMetres,
    terrainMaximum: metadata.terrain.maximumMetres,
    samples: flat.length
  }, null, 2));
}


await main();

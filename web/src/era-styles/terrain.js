// Terrain pieces shared by the era styles: the Natural Earth II raster archive, the relief (hillshade)
// source and the layers that use them.
import { RELIEF_TILES } from '../relief.js';

/** The URL of the Natural Earth II raster archive. */
export const terrainArchive = (ctx) => `${ctx.dataBase}terrain/ne2.pmtiles`;

/** The `ne2` raster source (left out when the archive failed to load) and the `relief` DEM source. */
export function terrainSources(ctx) {
  return {
    ...(ctx.archiveFailed ? {} : {
      // 512 px tiles: a third of the requests of 256 px tiles (scripts/terrain/build.sh).
      ne2: { type: 'raster', url: `pmtiles://${terrainArchive(ctx)}`, tileSize: 512, attribution: 'Natural Earth II' },
    }),
    // Through the relief protocol of relief.js: flat tiles, not one error per tile, when AWS cannot be reached.
    relief: {
      type: 'raster-dem', tiles: [RELIEF_TILES], encoding: 'terrarium', tileSize: 256, maxzoom: 12,
      attribution: 'Terrain Tiles: AWS Open Data, Mapzen and sources',
    },
  };
}

/** The painted-world raster layer with the given paint; none when the archive failed (the land tone shows). */
export function terrainRaster(ctx, paint, maxzoom = 7) {
  if (ctx.archiveFailed) return [];
  return [{ id: 'terrain', type: 'raster', source: 'ne2', maxzoom, paint: { ...paint, 'raster-fade-duration': 0 } }];
}

/** Relief shading over the fills, so the hills show through the state colours. */
export function hillshade(paint, minzoom) {
  return { id: 'hillshade', above: 'fills', type: 'hillshade', source: 'relief', minzoom, paint };
}

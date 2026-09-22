# Geographic reference review

## Result

The supplied point is `-22.875027, -43.239814`, in Vila do João, Complexo
da Maré. It is geographically consistent with the stated neighbourhood.
It does not, by itself, prove that the Blender crop is the exact group of
buildings at that point.

The model source contains metric geometry but no CRS, latitude/longitude,
survey origin, or recorded north axis. Treating the supplied point as the
centre of the model and `-Z` as north produces a visible mismatch between
the model roofs and the 2024 orthophoto. The current placement is therefore
a diagnostic reference, not a validated georeferencing.

## Implemented reference modes

- **3D** shows the original LiDAR-derived building model on its flat datum.
- **Aerial** places the north-up 2024 IPP/PCRJ orthophoto beneath a
  translucent model.
- **Terrain** uses an 11 by 11 elevation grid sampled at the DTM's native
  5 m resolution. Heights are displayed at a true 1:1 vertical scale.
- The compass follows the camera and its button restores a north-facing
  oblique view. North is marked provisional until calibration is complete.

The full model footprint is `46.068622 m × 47.453653 m`, derived from the
scene scale of `0.3` application units per metre. Across that extent the
sampled DTM ranges from `3.490962 m` to `4.88 m` above its source datum.

## Sources

- 2024 true orthophoto, 15 cm ground resolution, Instituto Pereira Passos /
  Prefeitura da Cidade do Rio de Janeiro, CC BY 4.0:
  `https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Imagens/Mosaico_2024/ImageServer`
- 2019 LiDAR digital terrain model, 5 m resolution, SIRGAS 2000 / UTM zone
  23S, Instituto Pereira Passos / Prefeitura da Cidade do Rio de Janeiro:
  `https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Cartografia/Modelo_Digital_de_Terreno__Lidar_2019__escala_1_10_000_/MapServer`

The application ships the cropped orthophoto locally, so the live pilot does
not depend on a map server or expose participant activity to it. Run
`npm run geo:refresh` to regenerate the crop and elevation grid after changing
the reference point or model extent.

## Required calibration

A defensible final transform needs at least three unambiguous control points
visible in both the 3D model and the orthophoto, such as roof corners. Record
their model `X/Z` coordinates and geographic coordinates. Two points can solve
translation, rotation, and uniform scale; a third point measures residual
error and reveals distortion or a wrong match.

After calibration, store the solved centre, rotation, scale, residual error,
and control-point provenance with the model export. Until then, reports and UI
must not describe the overlay or compass as surveyed or exact.

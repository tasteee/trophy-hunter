# Courthouse to Comanche City Park

This is the westbound reference drive for the first playable route. Start parked at the courthouse square. Follow West Central Avenue, which carries US 67 and US 377 through this part of town, to the divided overpass and park approach.

## What the rider should see

| As you ride west | Right side | Left side |
| --- | --- | --- |
| First commercial blocks | Dairy Queen, then Subway | Dollar General, then Brookshire’s across from the Dairy Queen and Subway stretch |
| Just past Brookshire’s and Page Street | | America’s Best Value Inn |
| Toward the overpass | Stripes | The Comfort Inn, labeled Country Comfort Inn in the map export |

Joe’s Mexican Food is the next reference after the inn and before the Comfort Inn and Stripes. Confirm its exact frontage and the building across from it. Just past 10th Street, model the small strip center with the game room in the former Movie Visions space, near the start of the overpass.

The OpenStreetMap snapshot identifies Subway, Dollar General, Brookshire’s, Stripes, Country Comfort Inn, Page Street, and South 10th Street. The other storefronts come from the local route description. Use recognizable signs, rooflines, and entrances for the first art pass.

## Overpass and park access

1. Continue west on US 67 and US 377 through the split. Keep the divider between the opposing lanes and align the bridge decks and approaches with the surrounding terrain.
2. Near the far end, take the left toward Indian Creek Drive. The map has a one-way connector onto Indian Creek Drive from an adjacent highway link. The prototype uses a short connector to make this turn rideable. Confirm the westbound approach before modeling the final bridge and turn.
3. Turn left onto Comanche Trails Road, called Comanche Trail Road in city materials.
4. Turn right onto the park entrance road. OpenStreetMap maps it as an unnamed service road branching from Comanche Trails Road. Give the entrance a sign so players can recognize where to turn. [City park and campsite information](https://www.comanchetexas.gov/media/266#page=1)

## Inside City Park

- Give the soccer field and baseball/softball diamonds their own labels around the general City Park map label.
- Give the municipal pool its own model and sign. Show the loop roads, trees, and RV parking or campsites as the recreational park area beyond the pool. [Municipal pool](https://www.comanchetexas.gov/media/551#page=1) · [Park facilities](https://www.comanchechamber.org/explorecomanche)
- Keep Indian Creek visible along the park loop and preserve the view toward the houses across it. The terrain follows USGS elevations, with an estimated bed depth and width along the mapped creek line. The bridge decks use the adjoining road elevations for their grades.
- The current park endpoint at the back-road fork has been confirmed in play. Use it as the park limit and keep the road that branches away separate. The park approach and internal roads use 25% more pavement width.

The [route reference layer](courthouse-to-city-park.geojson) includes the mapped highway approach, park entrance, internal roads, and sports and pool footprints. The westbound and Indian Creek lines are separate at the turn that still needs confirmation.


## Rebuild the terrain

Run the map export, then the terrain export from the project folder. The first keeps the local roads and terrain coordinates aligned. The second reads the USGS GeoTIFF and bakes the terrain used by the game.

```powershell
py map-data/prepare_downtown.py
node map-data/prepare_terrain.mjs
```

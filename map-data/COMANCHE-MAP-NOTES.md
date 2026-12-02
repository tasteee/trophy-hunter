# Comanche map notes

Use the OpenStreetMap centerlines, footprints, and place names as the geographic base. Apply local knowledge as game-map overrides. The export has lane counts on 54 of 511 road segments and floor counts on five building features. Lane count and striping establish the street layout. The paved width is a separate modeling choice until we have a measurement.

## Roads

- **US 377 / Central Avenue**. Central Avenue is the street name on the downtown stretch that carries US 377. The mapped stretch at the square also carries US 67 and TX 36. Use four lanes through town from one end to the other. When the export represents a divided stretch as two one-way centerlines, model the four lanes across both directions.
- **TX 36**. Model the local four-lane stretch. Keep the start and end of that stretch open for confirmation, especially where TX 36 branches away from US 377.
- **Old Sidney Road / FM 1689 toward Sidney**. Two lanes.
- **North Austin Street / TX 16**. Four lanes from the high school toward the North Austin Allsup’s, then two toward downtown. Use the store as a reference when locating the exact transition. [Comanche High School](https://www.comancheisd.net/page/chs.contact) · [North Austin Allsup’s address](https://www.sec.gov/Archives/edgar/data/1673475/000164033423000328/gpox_ex101.htm)
- **Residential streets**. Narrow two-way pavement with room for one lane in each direction and no painted centerline. Start with markings on the main corridors where they are known. Give driveways, alleys, and parking access their own narrower defaults.

## Buildings

- Model the courthouse as a distinct landmark.
- Use two-story storefront blocks on all four sides of the square. Give other ordinary commercial buildings a one-story starting height and override individual buildings as needed.
- Start residential blocks with simple house models. Identify individual two-story houses when the neighborhoods are built.

## Districts and loading

Use US 377 as the main divider. Split each side roughly in half for four working districts. Sonic and Brookshire’s are reference points for the two districts on their side of the highway. Start the cross-town split near the square and adjust once we see how the streets and sightlines fit.

Use districts to organize scenery and gameplay locations. Put detailed meshes and collision in smaller cells that follow the player’s position. Load the next cells ahead of the motorcycle before the player reaches them. Along US 377, keep the full available sightline and roughly one to two blocks of frontage on each side visible. Away from the highway, show detailed scenery near the player. Keep Santa’s route and saved progress independent of what scenery is rendered.

## First playable map section

Build the courthouse square, a stretch of Central Avenue, and an adjoining unstriped neighborhood street. Include an intersection that crosses a cell boundary. Walk the sidewalks, then ride through the same intersection at speed to check road scale, turns, collision, and visible transitions before expanding across town.

See the [courthouse to City Park route](COURTHOUSE-TO-CITY-PARK.md) for the westbound reference drive and park layout.

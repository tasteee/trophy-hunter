# Reindeer Trophy Hunter roadmap

## Where the game stands

The courthouse-to-City-Park route is playable on foot and by motorcycle. It uses OpenStreetMap street lines and building footprints, USGS elevation, and shared terrain and collision. Indian Creek appears in the world and on the minimap. The bridge grades follow adjoining road elevations, with estimated creek dimensions and a provisional connector for the westbound turn onto Indian Creek Drive. The game has a compass, street labels, and one sample cassette whose unlock survives a browser reload. [Route notes](map-data/COURTHOUSE-TO-CITY-PARK.md)

The next milestone is a recognizable ride from the courthouse to the park. After that, build one complete Santa delivery encounter and one authored memory on the same stretch. Use those two passes to establish how the rest of town will look and play.

## 1. Make the courthouse-to-park ride recognizable

### Road and park work

- Check the westbound overpass split and the far-end turn onto Indian Creek Drive against a reference. Keep the terrain and separate bridge decks, refine the approach grade and turning surface, and add the divider and guardrails where they belong.
- Finish the four-lane pavement through the square and one representative intersection. Add the center and lane markings, turns, curbs, sidewalk ramps, and parking entrances that make the route readable. Give an adjoining residential block narrow unstriped pavement as the template for neighborhoods.
- Put a recognizable City Park entrance sign at the right turn off Comanche Trails Road. Shape the sports areas, municipal pool, park loop, and RV parking as separate places. Keep the view across Indian Creek open where the houses should be visible. Mark the park limit at the back-road fork.
- Test view distance from both sides of Central Avenue. Preserve the long view along the marked highway route, with detail on roughly the first one or two blocks of frontage even at a distance. Check the change in detail when turning off the highway.

### Landmark work

- Model the County Courthouse, Old Cora Courthouse, and the two-story storefronts on all four sides of the square. Start with exterior shape, roofline, windows, entrances, signs, and awnings.
- Prioritize the commercial landmarks from the reference drive. Establish Dairy Queen, Subway, Dollar General, Brookshire’s, and the park entrance first. Then fill in America’s Best Value Inn, Joe’s Mexican Food, the Comfort Inn, Stripes, and the strip center with the former Movie Visions space. Use local notes and photos for exact storefront placement and any recognizable details.
- Make a small kit of voxel shopfronts, windows, doors, poles, fences, snowbanks, and trees as part of this work. Reuse those pieces for the rest of town. Keep simple roofs and silhouettes for distant views.

**Done when** you can leave the square, recognize the storefronts in the expected order, make both park turns using local cues, and identify the pool, creek, and park exit. Verify the ride at normal and high motorcycle speed and take a second pass on foot.

## 2. Build one complete delivery and memory on that route

- Choose two test roofs and one enterable house in the playable area. Assign stable IDs and anchors for the sleigh approach, landing, delivery point, front door, and return to the street. Give the house an original interior with working collision, lighting, and a path from the door to the room where the encounter happens.
- Build placeholder animated models for Santa, the sleigh, and the reindeer. Script a flight between the two roofs, approach, touchdown, delivery, and departure. Add cues that carry across blocks, such as sleigh bells and a visible flight silhouette. Verify that a missed landing leads to another reachable stop.
- Add one gun pickup and one ammo pickup. Build the minimum inventory and hit detection needed for this encounter. During an eligible landing, taking out one reindeer should raise the shield and immediately trigger departure. The next roof should remain reachable.
- Turn one sample location into an authored memory. Put a glowing cassette where the place makes sense for the story, play the scene on interaction, save the unlock, and return the player to the same spot. Check subtitle readability and test replay from the memory log.

**Done when** one player can find the equipment, follow the sleigh, complete a landing encounter, and collect and replay a memory in the same run. The house should work from arrival through exit, with the player returning to the right door.

## 3. Expand the world to all of Comanche

- Export the rest of the city and its approaches from the prepared OpenStreetMap layers and the elevation data. Keep geometry aligned to the same coordinates and reuse stable map IDs for placed props, pickups, memories, doors, and roofs. [Map data inventory](map-data/osm-layers/manifest.json)
- Use four districts for organizing assets and placements. Use smaller cells to load scenery and collision ahead of the player. Keep distant simplified terrain and landmark silhouettes visible. Load the next cells before the motorcycle can reach them at its top game speed, and keep nearby cells active through turns and brief backtracking.
- Finish district road defaults from the local notes. Apply the four-lane and two-lane transitions, unstriped residential streets, shoulders, signs, intersections, rail crossings, and foot routes as appropriate. Keep the compass, street labels, and minimap aligned to the same map data. [Comanche map notes](map-data/COMANCHE-MAP-NOTES.md)
- Use three levels of building detail. Give important landmarks individual models, build reusable storefronts and homes for the main routes, and use simpler houses and outbuildings for backgrounds. Add greenery, yards, fences, sidewalks, snow, Christmas lighting, and street furniture along the routes players actually see. Give the houses across the park creek recognizable silhouettes.
- Add selected interiors from a small set of room layouts. Keep roof delivery anchors independent of which houses have enterable interiors.

**Done when** every district is reachable by foot and motorcycle, urban streets connect at their boundaries, and the highway view holds while distant side streets stay lightweight. Test cold loads and high-speed transitions against frame time, loading hitches, and memory usage.

## 4. Author the rest of the memories

Keep one entry per cassette. Give it an ID, title, district, landmark or placement coordinates, interaction prompt, story or recording, required models and sound, subtitles, and a status from draft through playtested. Decide where each story belongs before placing the cassette.

Use the same scene playback and replay path for text, voiced scenes, or short staged sequences as those formats are authored. Pause the active encounter during playback, then restore the player's controls and position. Keep the unlock count and replay list in sync with browser saves. Place the memories across different areas so several are discoverable naturally while following the hunt.

**Done when** each cassette can be collected once, replayed from its log entry, and restored after a reload. Keep the total open until the stories and locations are chosen.

## 5. Complete Santa’s route, all nine reindeer, and the finale

- Place delivery stops across the districts and give each approach enough lead time for the player to find it. Keep Santa’s route, sleigh state, and encounter progress independent of which world cells are visible. Verify flight and approach from a distance as well as rooftop alignment up close.
- Add inventory, gun and ammo pickups, and a reindeer tally. Allow one reindeer to be taken out per eligible landing. Once that happens, switch on the shield, depart, and move to a later landing. Apply each result once so retries and reloads preserve progress and pickup counts.
- Build the two house outcomes. Hitting Santa inside an eligible house before all nine makes him angry and sends him away. Once all nine are gone, he flies alone to the final house. Entering that house and hitting him starts the boss battle.
- Finish the final house, fight, ending, and retry checkpoint. Test both the early escape and final fight, including a missed landing, a retreat from an interior, and a retry at the boss.

**Done when** a fresh run can progress through all nine reindeer, the finale, and the ending. The early house encounter should leave a path for the hunt to continue.

## 6. Save, polish, and validate a full run

- Evolve the versioned browser save to keep memory unlocks, collected pickups, inventory, the reindeer tally, the finale, and a safe checkpoint. Preserve existing cassette unlocks. Save meaningful progress at pickups, encounter results, and checkpoints. Restore a safe player position on reload, with story state consistent across town and interiors.
- Tune motorcycle handling on grades and at crossings, the distance and timing of the delivery cues, walking and door interactions, music and sound, and lighting. Finish controls and sensitivity settings, volume, subtitles, and pause and retry flows.
- Test a full start-to-finish run on desktop. Include high-speed district transitions, a crash, a missed delivery, ammo running low, memory replay, an interrupted house visit, and reloads before and after the ninth reindeer. Add map and asset credits, verify production builds, and preserve a repeatable map export.

## Decisions to make as we go

The remaining location checks are the exact westbound connection at the overpass, the park’s back-road fork, and any storefront details missing from the route notes. The remaining story decisions are the first real cassette, which houses the player can enter, the route pacing between landings, and how the final fight and ending should feel. Those choices can be made as each first example becomes playable.

For the next build, the priority is **the overpass turn and park entrance, then the courthouse and first storefronts**. Keep the playtest focused on whether you can ride the route by recognizing Comanche itself.


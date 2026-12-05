# Reindeer Trophy Hunter roadmap

## Where the game stands

The courthouse-to-City-Park route is playable on foot and by motorcycle. It uses OpenStreetMap street lines and building footprints, USGS elevation, and shared terrain and collision. Indian Creek appears in the world and on the minimap. The bridge grades follow adjoining road elevations, with estimated creek dimensions and a provisional connector for the westbound turn onto Indian Creek Drive. The game has a compass, street labels, a custom motorcycle model, and one sample cassette whose unlock survives a browser reload. [Route notes](map-data/COURTHOUSE-TO-CITY-PARK.md)

The courthouse-to-City-Park route playtest is complete. The courthouse square, Central Avenue businesses, and City Park have custom models. Guns, ammo pickups, and Confederate enemies are in the game. Health potions restore up to 35 HP on use and restock after 60 seconds. 1205 E Central Ave has an interior to build on, with draft memories in [the scratchpad](memories/scratchpad.md).

## Next build

1. **Build the first authored memory.** Use the scratchpad to pick two scenes at 1205 E Central Ave. Take one from room placement and interaction through playback, saved unlock, and replay.
2. **Play the first delivery encounter.** Choose two test roofs and run a first Santa delivery with the existing weapons, ammunition, enemies, and health potions in play. Check whether the potions are reachable when the player needs them.

Use the first playable loop to decide what to repeat as more districts open. Track remaining frontage refinements in the map pass below.

## 1. Make the courthouse-to-park ride recognizable

### Road and park work

- Check the westbound overpass split and the far-end turn onto Indian Creek Drive against a reference. Keep the terrain and separate bridge decks, refine the approach grade and turning surface, and add the divider and guardrails where they belong.
- Finish the four-lane pavement through the square and one representative intersection. Add the center and lane markings, turns, curbs, sidewalk ramps, and parking entrances that make the route readable. Give an adjoining residential block narrow unstriped pavement as the template for neighborhoods.
- Give raised sidewalks and curbs physical height, including along the courthouse grounds and the storefront frontages. Check that ramps and driveway cuts work on foot and by motorcycle, and match the Dairy Queen frontage to the reference.
- Put a recognizable City Park entrance sign at the right turn off Comanche Trails Road. Shape the sports areas, municipal pool, park loop, and RV parking as separate places. Keep the view across Indian Creek open where the houses should be visible. Keep the park limit at the confirmed back-road fork.
- Test view distance from both sides of Central Avenue. Preserve the long view along the marked highway route, with detail on roughly the first one or two blocks of frontage even at a distance. Check the change in detail when turning off the highway.

### Landmark work

- Refine the County Courthouse, Old Cora Courthouse, and the two-story storefronts on all four sides of the square where the references show gaps. Focus on exterior shape, roofline, windows, entrances, signs, and awnings.
- Use the available business photos for the whole Central Avenue corridor. Match each photo set to a business, frontage, and footprint, flag any missing angles, and replace gray placeholders in route order. Check the existing Dairy Queen, Subway, and Brookshire’s models against the photos, then continue with Dollar General, America’s Best Value Inn, Joe’s Mexican Food, the Comfort Inn, Stripes, and the strip center with the former Movie Visions space.
- Make a small kit of voxel shopfronts, windows, doors, poles, fences, snowbanks, and trees as part of this work. Reuse those pieces for the rest of town. Keep simple roofs and silhouettes for distant views.

**Done when** you can leave the square, recognize the storefronts in the expected order, make both park turns using local cues, and identify the pool, creek, and park exit. Verify the ride at normal and high motorcycle speed and take a second pass on foot.

## 2. Build the first story interior and delivery encounter

- Start at 1205 E Central Ave. Review the existing floor plan and room connections, finish door access, collision, and lighting, and use Roomie props to furnish the rooms where the memories take place. Give the door a stable ID and return the player to the correct spot outside when they leave.
- Plan two cutscene memories inside 1205 E Central Ave. Pick a room and trigger for each, outline the action, and build one end to end to establish camera, dialogue or subtitles, unlock, and replay. Stage the second once that sequence works.
- Use mapped house roofs as possible stops. At each approach, randomly select a house within reach of the player and favor roofs Santa has yet to visit. Choose which house hosts the first playable delivery interior.
- Keep the sleigh on the roof for three minutes while Santa gets out, goes inside, and returns. Have the team cruise away, spiral upward, and land at another house one to three minutes after disappearing. Use the flight silhouette and directional bells to let players pick up the trail again.
- Use the existing guns, ammo pickups, and health potions when testing the encounter. During an eligible landing, taking out one reindeer should raise the shield and immediately trigger departure. The next roof should remain reachable.
- Turn one sample location into an authored memory. Put a glowing cassette where the place makes sense for the story, play the scene on interaction, save the unlock, and return the player to the same spot. Check subtitle readability and test replay from the memory log.

**Done when** one player can find the equipment, follow the sleigh, complete a landing encounter, and collect and replay a memory in the same run. The house should work from arrival through exit, with the player returning to the right door.

## 3. Expand the world to all of Comanche

- Export the rest of the city and its approaches from the prepared OpenStreetMap layers and the elevation data. Keep geometry aligned to the same coordinates and reuse stable map IDs for placed props, pickups, memories, doors, and roofs. [Map data inventory](map-data/osm-layers/manifest.json)
- Use street-map imagery and user references to sketch the remaining streets before detailing them. Work neighborhood by neighborhood, recording road widths, intersections, sidewalks, lots, and landmarks. Start with streets that connect to Central Avenue, then close the gaps between districts so the remaining parts of Comanche are explorable.
- Trace a custom playable boundary around town, including both ends of Central Avenue and the other roads that leave town. Use an invisible barrier to stop the player on foot and on the motorcycle. On approach, show a short character line with a cooldown, such as “Can’t leave yet. Gotta kill that rat bastard.” Test approaches at speed and from off-road routes.
- Use four districts for organizing assets and placements. Use smaller cells to load scenery and collision ahead of the player. Keep distant simplified terrain and landmark silhouettes visible. Load the next cells before the motorcycle can reach them at its top game speed, and keep nearby cells active through turns and brief backtracking.
- Finish district road defaults from the local notes. Apply the four-lane and two-lane transitions, unstriped residential streets, shoulders, signs, intersections, rail crossings, and foot routes as appropriate. Keep the compass, street labels, and minimap aligned to the same map data. [Comanche map notes](map-data/COMANCHE-MAP-NOTES.md)
- Use three levels of building detail. Give important landmarks individual models, build reusable storefronts and homes for the main routes, and use simpler houses and outbuildings for backgrounds. Add greenery, yards, fences, sidewalks, snow, Christmas lighting, and street furniture along the routes players actually see. Give the houses across the park creek recognizable silhouettes.
- Dress the streets with parked cars, greenery, and street furniture from Roomie where they fit. Add occasional moving cars, people hanging out in Dairy Queen and Subway, and a few pedestrians on the street. Start with short routes and simple idle behavior.
- Build the next selected interiors from their floor plans. Keep roof delivery anchors independent of which houses have enterable interiors.

**Done when** every district is reachable by foot and motorcycle, urban streets connect at their boundaries, and the highway view holds while distant side streets stay lightweight. Test cold loads and high-speed transitions against frame time, loading hitches, and memory usage.

## 4. Prioritize houses and author the rest of the memories

Start planning with three story interiors. The first is 1205 E Central Ave for the two memories. Shortlist one house for the early delivery encounter and one for the finale. Treat three as a starting scope and combine roles if the story fits. For each candidate, record the story purpose, available floor-plan references, rooms the player needs, entrances and exits, furniture and props, and production status. Confirm the other addresses before building them, then take each chosen interior through floor plan, blockout, collision and lighting, furnishing, and playtest.

Keep one entry per cassette. Give it an ID, title, district, landmark or placement coordinates, interaction prompt, story or recording, required models and sound, subtitles, and a status from draft through playtested. Decide where each story belongs before placing the cassette.

Use the same scene playback and replay path for text, voiced scenes, or short staged sequences as those formats are authored. Pause the active encounter during playback, then restore the player's controls and position. Keep the unlock count and replay list in sync with browser saves. Place the memories across different areas so several are discoverable naturally while following the hunt.

**Done when** each cassette can be collected once, replayed from its log entry, and restored after a reload. Keep the total open until the stories and locations are chosen.

## 5. Add weapons and recovery, then complete Santa’s route and finale

- Define the game’s guns, ammo types, katana, grenades, and health potions. Give each item a gameplay role and decide what the player can carry, how they use it, and where it is found. Place guns and matching ammo across the map and plan enough recovery options to support the full route.
- Build GTO’s as a Mexican restaurant with a working drive-thru. Approaching the window should trigger a short interaction that refills the player’s health completely. The owner tells the player to pay him later.
- Place delivery stops across the districts and give each approach enough lead time for the player to find it. Keep Santa’s route, sleigh state, and encounter progress independent of which world cells are visible. Verify flight and approach from a distance as well as rooftop alignment up close.
- Add inventory, gun and ammo pickups, and a reindeer tally. Allow one reindeer to be taken out per eligible landing. Once that happens, switch on the shield, depart, and move to a later landing. Apply each result once so retries and reloads preserve progress and pickup counts.
- Build the two house outcomes. Hitting Santa inside an eligible house before all nine makes him angry and sends him away. Once all nine are gone, he flies alone to the final house. Entering that house and hitting him starts the boss battle.
- Finish the final house, fight, ending, and retry checkpoint. Test both the early escape and final fight, including a missed landing, a retreat from an interior, and a retry at the boss.

**Done when** a fresh run can progress through all nine reindeer, the finale, and the ending. The early house encounter should leave a path for the hunt to continue.

## 6. Save, polish, and validate a full run

- Evolve the versioned browser save to keep memory unlocks, collected pickups, inventory, the reindeer tally, the finale, and a safe checkpoint. Preserve existing cassette unlocks. Save meaningful progress at pickups, encounter results, and checkpoints. Restore a safe player position on reload, with story state consistent across town and interiors.
- Tune motorcycle handling on grades and at crossings, the distance and timing of the delivery cues, walking and door interactions, music and sound, and lighting. Finish controls and sensitivity settings, volume, subtitles, and pause and retry flows.
- Tie motorcycle sounds to engine start, idle, and revs. Add distinct cues for drifting, collisions, being thrown off the bike, and picking up items. Add a first pass while testing the pickup loop and tune levels, transitions, and repeated triggers during polish.
- Test a full start-to-finish run on desktop. Include high-speed district transitions, a crash, a missed delivery, ammo running low, memory replay, an interrupted house visit, and reloads before and after the ninth reindeer. Add map and asset credits, verify production builds, and preserve a repeatable map export.

## Decisions to make as we go

Confirm the westbound connection at the overpass, any gaps in the Central Avenue frontage references, the remaining story houses and floor plans, and the town boundary at each exit. Write the two 1205 E Central Ave memory outlines, choose where the other memories belong, and decide the weapon and ammo roster, pickup locations, delivery pacing, and finale.

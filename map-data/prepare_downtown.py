"""Export Comanche and its approaches from the prepared map layers."""

import json
import math
from pathlib import Path

DATA = Path(__file__).resolve().parent
OUTPUT = DATA.parent / "src" / "downtown.json"
ORIGIN = (-98.6046, 31.8977)
SCALE = (94420, 110875)
APPROACH_MARGIN = 200
PARK_ROADS = {'763030014', '763030011', '20800602', '763030010'}
PARK_WIDER_ROADS = PARK_ROADS | {'20802675', '763030018', '763030019', '763030020'}
BUILDING_LANDMARKS = {'Comanche County Courthouse', 'Old Cora Courthouse', 'Sonic', 'Tractor Supply Company'}
EAST_CENTRAL_STOREFRONTS = {
    '734276230': 'Pate’s Rental',
    '734276227': 'Pate’s Hardware',
    '734276229': 'Miguel’s Restaurant',
    '1107203316': 'Exxon',
    '1107203317': 'Gail’s Donuts',
    '734276241': 'The China Star',
    '1107202874': 'The Liquor Store',
    '1107202749': 'Sonic Drive-In',
    '734276234': 'Grand Central Grocery',
    '734276248': 'Chicken Express',
    '734276246': 'Regency Inn',
    '734276245': 'Durham’s',
}
PARK_SURFACES = {
    '763040542': ('Soccer Field', 'field'),
    '763030025': ('Baseball Diamond', 'field'),
    '763030015': ('Municipal Pool', 'pool'),
}


def local(point):
    return ((point[0] - ORIGIN[0]) * SCALE[0], (ORIGIN[1] - point[1]) * SCALE[1])


def features(layer):
    return json.loads((DATA / "osm-layers" / f"{layer}.geojson").read_text(encoding="utf-8"))["features"]


def rounded(point):
    return [round(value, 2) for value in point]


def clip(a, b, bounds):
    start, end = 0.0, 1.0
    for offset, delta, (low, high) in zip(a, (b[0] - a[0], b[1] - a[1]), bounds):
        if delta == 0:
            if not low <= offset <= high:
                return None
            continue
        near, far = sorted(((low - offset) / delta, (high - offset) / delta))
        start, end = max(start, near), min(end, far)
    if start >= end:
        return None
    return [
        rounded((a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t))
        for t in (start, end)
    ]


def playable_segments(a, b, boundary):
    """Keep approach roads visible and split the summon network at the town line."""
    ax, az = a
    dx, dz = b[0] - ax, b[1] - az
    cuts = {0, 1}
    for (cx, cz), (ex, ez) in zip(boundary, boundary[1:]):
        edge_x, edge_z = ex - cx, ez - cz
        cross = dx * edge_z - dz * edge_x
        if not cross:
            continue
        t = ((cx - ax) * edge_z - (cz - az) * edge_x) / cross
        u = ((cx - ax) * dz - (cz - az) * dx) / cross
        if 0 < t < 1 and 0 <= u <= 1:
            cuts.add(t)
    cuts = sorted(cuts)
    for start, end in zip(cuts, cuts[1:]):
        mid = (start + end) / 2
        x, z = ax + mid * dx, az + mid * dz
        crossings = sum(
            x < cx + (ex - cx) * (z - cz) / (ez - cz)
            for (cx, cz), (ex, ez) in zip(boundary, boundary[1:])
            if (cz > z) != (ez > z)
        )
        first, last = (rounded((ax + t * dx, az + t * dz)) for t in (start, end))
        if first != last:
            yield first, last, bool(crossings % 2)


def export():
    # The exterior is the first-pass play limit. Municipal enclaves inside
    # the outline remain part of the game world.
    outline = features("city-boundary")[0]["geometry"]["coordinates"][0]
    boundary = [rounded(local(point)) for point in outline]
    bounds = [
        (math.floor((min(axis) - APPROACH_MARGIN) / 4) * 4,
         math.ceil((max(axis) + APPROACH_MARGIN) / 4) * 4)
        for axis in zip(*boundary)
    ]
    roads = []
    bridge_ways = []
    road_features = features("roads")
    for item in road_features:
        if item["geometry"]["type"] != "LineString":
            continue
        tags = item["properties"]["tags"]
        corridor = "US 377" in [ref.strip() for ref in tags.get("ref", "").split(";")]
        if corridor:
            width = 7 if tags.get("oneway") == "yes" else 14
        elif tags.get("highway") == "service":
            width = 3.2
        else:
            width = 7.1 if tags.get("ref") else 5.8
        road_id = item["properties"]["osmId"]
        if road_id in PARK_WIDER_ROADS:
            width = round(width * 1.25, 2)
        points = list(map(local, item["geometry"]["coordinates"]))
        active = [segment for a, b in zip(points, points[1:])
                  if (segment := clip(a, b, bounds)) and segment[0] != segment[1]]
        if tags.get("bridge") not in (None, "no") and active:
            bridge_ways.append({"roadId": road_id, "a": active[0][0], "b": active[-1][1]})
        for a, b in active:
            for start, end, playable in playable_segments(a, b, boundary):
                roads.append({
                    "a": start, "b": end, "width": width, "playable": playable,
                    "name": tags.get("name", ""),
                    "route": "US 377" if corridor else tags.get("ref", "").split(";")[0].strip(),
                    "corridor": corridor, "divided": corridor and tags.get("oneway") == "yes",
                    "park": road_id in PARK_ROADS, "roadId": road_id,
                })

    # The mapped overpass and park connector use separate ways. In the flat
    # prototype, a short link makes the locally described westbound turn playable.
    by_id = {item["properties"]["osmId"]: item for item in road_features}
    connector_start = local(by_id["763007155"]["geometry"]["coordinates"][0])
    westbound = list(map(local, by_id["763007150"]["geometry"]["coordinates"]))
    joins = []
    for a, b in zip(westbound, westbound[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        length_sq = dx * dx + dz * dz
        if not length_sq:
            continue
        t = ((connector_start[0] - a[0]) * dx + (connector_start[1] - a[1]) * dz) / length_sq
        t = max(0, min(1, t))
        joins.append((a[0] + t * dx, a[1] + t * dz))
    approach = min(joins, key=lambda pt: sum((a - b) ** 2 for a, b in zip(pt, connector_start)))
    roads.append({
        "a": rounded(approach), "b": rounded(connector_start), "width": 6.2,
        "name": "Indian Creek Drive", "route": "", "corridor": False, "divided": False, "park": False,
        "roadId": "park-approach", "playable": True,
    })

    buildings = []
    for item in features("buildings"):
        shape = item["geometry"]
        if shape["type"] not in ("Polygon", "MultiPolygon"):
            continue
        polygons = [shape["coordinates"]] if shape["type"] == "Polygon" else shape["coordinates"]
        tags = item["properties"]["tags"]
        for polygon in polygons:
            rings = [[rounded(local(point)) for point in ring] for ring in polygon]
            outer = rings[0]
            if not all(bounds[0][0] <= x <= bounds[0][1] and bounds[1][0] <= z <= bounds[1][1] for x, z in outer):
                continue
            x = sum(point[0] for point in outer[:-1]) / (len(outer)-1)
            z = sum(point[1] for point in outer[:-1]) / (len(outer)-1)
            courthouse = tags.get("name") == "Comanche County Courthouse"
            square_front = -66 <= x <= 92 and -106 <= z <= 59 and (x < -37 or x > 59 or z < -77 or z > 32)
            height = 11 if courthouse else 7 if square_front else 3.6
            if tags.get("building:levels", "").isdigit() and not courthouse:
                height = max(height, 3.5 * int(tags["building:levels"]))
            name = tags.get("name", "")
            landmark = "County Courthouse" if courthouse else name if name in BUILDING_LANDMARKS else ""
            building_id = item["properties"]["osmId"]
            buildings.append({
                "rings": rings, "center": rounded((x,z)), "height": height,
                "courthouse": courthouse, "landmark": EAST_CENTRAL_STOREFRONTS.get(building_id, landmark),
                "buildingId": building_id,
            })

    areas = []
    for item in features("land-cover") + features("infrastructure"):
        key = item["properties"]["osmId"]
        if key not in PARK_SURFACES:
            continue
        shape = item["geometry"]
        coordinates = shape["coordinates"]
        if shape["type"] == "LineString" and coordinates[0] == coordinates[-1]:
            coordinates = [coordinates]
        elif shape["type"] != "Polygon":
            raise ValueError(f"City Park surface {key} has no closed outline")
        name, surface = PARK_SURFACES[key]
        rings = [[rounded(local(point)) for point in ring] for ring in coordinates]
        outer = rings[0][:-1]
        center = rounded(tuple(sum(coords) / len(coords) for coords in zip(*outer)))
        areas.append({"rings": rings, "center": center, "name": name, "surface": surface})
    if len(areas) != len(PARK_SURFACES):
        raise ValueError("The City Park route is missing a mapped surface")

    creeks = []
    for item in features("water"):
        if item["geometry"]["type"] != "LineString" or item["properties"]["tags"].get("name") != "Indian Creek":
            continue
        points = list(map(local, item["geometry"]["coordinates"]))
        for a, b in zip(points, points[1:]):
            segment = clip(a, b, bounds)
            if segment and segment[0] != segment[1]:
                creeks.append({"a": segment[0], "b": segment[1]})
    if not creeks:
        raise ValueError("The City Park area is missing the Indian Creek centerline")

    result = {
        "attribution": "© OpenStreetMap contributors (ODbL 1.0)",
        "bounds": bounds, "boundary": boundary, "origin": ORIGIN, "metersPerDegree": SCALE,
        "roads": roads, "buildings": buildings, "areas": areas, "creeks": creeks, "bridgeWays": bridge_ways,
    }
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Exported {len(roads)} road segments and {len(buildings)} building polygons")


if __name__ == "__main__":
    export()

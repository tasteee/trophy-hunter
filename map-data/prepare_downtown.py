"""Export the first playable map area from the prepared Comanche layers."""

import json
from pathlib import Path

DATA = Path(__file__).resolve().parent
OUTPUT = DATA.parent / "src" / "downtown.json"
ORIGIN = (-98.6046, 31.8977)
SCALE = (94420, 110875)
BOUNDS = ((-2070, 620), (-275, 860))
PARK_ROADS = {'763030014', '763030011', '20800602', '763030010'}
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


def clip(a, b):
    start, end = 0.0, 1.0
    for offset, delta, (low, high) in zip(a, (b[0] - a[0], b[1] - a[1]), BOUNDS):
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


def export():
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
        points = list(map(local, item["geometry"]["coordinates"]))
        if tags.get("bridge") not in (None, "no") and any(clip(a, b) for a, b in zip(points, points[1:])):
            active = [clip(a, b) for a, b in zip(points, points[1:]) if clip(a, b)]
            bridge_ways.append({"roadId": road_id, "a": active[0][0], "b": active[-1][1]})
        for a, b in zip(points, points[1:]):
            segment = clip(a, b)
            if segment and segment[0] != segment[1]:
                roads.append({
                    "a": segment[0], "b": segment[1], "width": width,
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
        "roadId": "park-approach",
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
            if not all(BOUNDS[0][0] <= x <= BOUNDS[0][1] and BOUNDS[1][0] <= z <= BOUNDS[1][1] for x, z in outer):
                continue
            x = sum(point[0] for point in outer[:-1]) / (len(outer)-1)
            z = sum(point[1] for point in outer[:-1]) / (len(outer)-1)
            courthouse = tags.get("name") == "Comanche County Courthouse"
            square_front = -66 <= x <= 92 and -106 <= z <= 59 and (x < -37 or x > 59 or z < -77 or z > 32)
            height = 11 if courthouse else 7 if square_front else 3.6
            if tags.get("building:levels", "").isdigit() and not courthouse:
                height = max(height, 3.5 * int(tags["building:levels"]))
            landmark = "County Courthouse" if courthouse else tags.get("name", "") if tags.get("name") == "Old Cora Courthouse" else ""
            buildings.append({
                "rings": rings, "center": rounded((x,z)), "height": height,
                "courthouse": courthouse, "landmark": landmark,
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
            segment = clip(a, b)
            if segment and segment[0] != segment[1]:
                creeks.append({"a": segment[0], "b": segment[1]})
    if not creeks:
        raise ValueError("The City Park area is missing the Indian Creek centerline")

    result = {
        "attribution": "© OpenStreetMap contributors (ODbL 1.0)",
        "bounds": BOUNDS, "origin": ORIGIN, "metersPerDegree": SCALE,
        "roads": roads, "buildings": buildings, "areas": areas, "creeks": creeks, "bridgeWays": bridge_ways,
    }
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Exported {len(roads)} road segments and {len(buildings)} building polygons")


if __name__ == "__main__":
    export()

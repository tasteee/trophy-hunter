"""Build Comanche's GIS layers from the project's OpenStreetMap snapshot."""

import json
from pathlib import Path
import xml.etree.ElementTree as ET

DATA = Path(__file__).resolve().parent
SOURCE = DATA / "comanche.osm"
OUTPUT = DATA / "osm-layers"
CITY = "9244626"
ATTRIBUTION = "© OpenStreetMap contributors"
COPYRIGHT = "https://www.openstreetmap.org/copyright"

PATH_TYPES = {"footway", "path", "cycleway", "steps", "bridleway", "corridor", "pedestrian"}
POINT_KEYS = {
    "aeroway", "amenity", "barrier", "crossing", "emergency", "entrance", "highway",
    "historic", "leisure", "man_made", "name", "natural", "office", "place", "power",
    "public_transport", "railway", "shop", "tourism", "traffic_calming", "waterway",
}


def tags(element):
    return {tag.attrib["k"]: tag.attrib["v"] for tag in element.findall("tag")}


def way_layer(attributes):
    if attributes.get("building") not in (None, "no") or "building:part" in attributes:
        return "buildings"
    if road := attributes.get("highway"):
        return "paths" if road in PATH_TYPES else "roads"
    if "waterway" in attributes or "water" in attributes or attributes.get("natural") in {
        "water", "wetland", "spring",
    }:
        return "water"
    if {"railway", "aeroway", "barrier", "man_made", "power", "public_transport"} & attributes.keys():
        return "infrastructure"
    if {"landuse", "landcover", "natural", "leisure", "amenity", "historic", "tourism", "shop"} & attributes.keys():
        return "land-cover"
    return None


def is_area(layer, attributes, closed):
    if not closed or attributes.get("area") == "no":
        return False
    if attributes.get("area") == "yes":
        return True
    if layer == "water":
        return (
            attributes.get("waterway") in {"riverbank", "dock"}
            or attributes.get("natural") in {"water", "wetland"}
            or "water" in attributes
        )
    if layer == "infrastructure":
        return attributes.get("aeroway") in {"aerodrome", "apron", "helipad"} or attributes.get("power") in {"plant", "substation"}
    return layer in {"buildings", "land-cover"} and attributes.get("natural") not in {"tree_row", "cliff"}


def ring_area(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:]))


def orient(ring, outer):
    return ring if (ring_area(ring) > 0) == outer else ring[::-1]


def contains(ring, point):
    x, y = point
    inside = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:]):
        if (ay > y) != (by > y) and x < ax + (bx - ax) * (y - ay) / (by - ay):
            inside = not inside
    return inside


def join_rings(parts):
    remaining = [list(part) for part in parts]
    rings = []
    while remaining:
        ring = remaining.pop()
        while ring[0] != ring[-1]:
            for index, part in enumerate(remaining):
                if ring[-1] in (part[0], part[-1]):
                    if ring[-1] == part[-1]:
                        part.reverse()
                    ring.extend(part[1:])
                    remaining.pop(index)
                    break
            else:
                raise ValueError("Multipolygon contains an unclosed ring")
        if len(ring) < 4:
            raise ValueError("Multipolygon ring needs at least four positions")
        rings.append(ring)
    return rings


def polygon_geometry(members, ways, nodes):
    rings = {"outer": [], "inner": []}
    for member in members:
        if member["type"] == "way" and member["role"] in ("", "outer", "inner"):
            rings[member["role"] or "outer"].append(ways[member["ref"]])
    polygons = [[orient([nodes[node] for node in ring], True)] for ring in join_rings(rings["outer"])]
    if not polygons:
        raise ValueError("Multipolygon has no outer ring")
    for ring in join_rings(rings["inner"]):
        hole = [nodes[node] for node in ring]
        containers = [polygon for polygon in polygons if contains(polygon[0], hole[0])]
        if not containers:
            raise ValueError("Multipolygon hole is outside every outer ring")
        min(containers, key=lambda polygon: abs(ring_area(polygon[0]))).append(orient(hole, False))
    if len(polygons) == 1:
        return {"type": "Polygon", "coordinates": polygons[0]}
    return {"type": "MultiPolygon", "coordinates": polygons}


def feature(kind, osm_id, attributes, geometry, **extra):
    return {
        "type": "Feature", "id": f"{kind}/{osm_id}", "geometry": geometry,
        "properties": {"osmType": kind, "osmId": osm_id, "tags": attributes, **extra},
    }


def write_json(path, value, pretty=False):
    options = {"indent": 2} if pretty else {"separators": (",", ":")}
    path.write_text(json.dumps(value, ensure_ascii=False, **options) + "\n", encoding="utf-8")


def main():
    root = ET.parse(SOURCE).getroot()
    bounds = root.find("bounds")
    bbox = [float(bounds.attrib[key]) for key in ("minlon", "minlat", "maxlon", "maxlat")]
    west, south, east, north = bbox
    nodes = {node.attrib["id"]: (float(node.attrib["lon"]), float(node.attrib["lat"])) for node in root.findall("node")}
    ways = {
        way.attrib["id"]: [point.attrib["ref"] for point in way.findall("nd")]
        for way in root.findall("way")
    }
    layers = {name: [] for name in (
        "roads", "paths", "buildings", "water", "land-cover", "infrastructure", "points", "city-boundary",
    )}
    restrictions = []
    routes = []
    skipped = []

    for relation in root.findall("relation"):
        osm_id = relation.attrib["id"]
        attributes = tags(relation)
        members = [member.attrib for member in relation.findall("member")]
        kind = attributes.get("type")
        if kind == "restriction":
            if all(member["ref"] in {"way": ways, "node": nodes}.get(member["type"], {}) for member in members):
                restrictions.append({"osmId": osm_id, "tags": attributes, "members": members})
            continue
        if kind == "route":
            local_ways = [member["ref"] for member in members if member["type"] == "way" and member["ref"] in ways]
            if local_ways:
                routes.append({"osmId": osm_id, "tags": attributes, "localWayIds": local_ways})
            continue
        layer = "city-boundary" if osm_id == CITY else way_layer(attributes)
        if not layer or kind not in {"multipolygon", "boundary"}:
            continue
        try:
            geometry = polygon_geometry(members, ways, nodes)
        except (KeyError, ValueError) as error:
            if osm_id == CITY:
                raise
            skipped.append({"osmId": osm_id, "reason": str(error)})
            continue
        layers[layer].append(feature("relation", osm_id, attributes, geometry))

    for way in root.findall("way"):
        osm_id = way.attrib["id"]
        attributes = tags(way)
        layer = way_layer(attributes)
        if not layer:
            continue
        node_ids = ways[osm_id]
        coordinates = [nodes[node_id] for node_id in node_ids]
        area = is_area(layer, attributes, len(coordinates) >= 4 and node_ids[0] == node_ids[-1])
        shape = {"type": "Polygon", "coordinates": [orient(coordinates, True)]} if area else {
            "type": "LineString", "coordinates": coordinates,
        }
        layers[layer].append(feature("way", osm_id, attributes, shape, nodeIds=node_ids))

    for node in root.findall("node"):
        attributes = tags(node)
        if POINT_KEYS & attributes.keys():
            osm_id = node.attrib["id"]
            lon, lat = nodes[osm_id]
            if west <= lon <= east and south <= lat <= north:
                layers["points"].append(feature("node", osm_id, attributes, {"type": "Point", "coordinates": (lon, lat)}))

    city_features = layers["city-boundary"]
    if len(city_features) != 1:
        raise ValueError("The Comanche city boundary is missing from the export")
    boundary = city_features[0]["geometry"]
    polygons = [boundary["coordinates"]] if boundary["type"] == "Polygon" else boundary["coordinates"]
    all_city_points = [point for polygon in polygons for ring in polygon for point in ring]
    if not all(west < lon < east and south < lat < north for lon, lat in all_city_points):
        raise ValueError("The source bounds do not fully contain Comanche's city boundary")

    OUTPUT.mkdir(exist_ok=True)
    for name, features in layers.items():
        write_json(OUTPUT / f"{name}.geojson", {
            "type": "FeatureCollection", "name": name, "attribution": ATTRIBUTION,
            "license": COPYRIGHT, "features": features,
        })
    write_json(OUTPUT / "transport-relations.json", {
        "attribution": ATTRIBUTION, "license": COPYRIGHT, "routes": routes, "restrictions": restrictions,
    }, pretty=True)

    road_lines = [item for item in layers["roads"] if item["geometry"]["type"] == "LineString"]
    buildings = layers["buildings"]
    write_json(OUTPUT / "manifest.json", {
        "area": "Comanche, Texas, with surrounding approaches",
        "attribution": ATTRIBUTION,
        "license": "ODbL 1.0",
        "licenseUrl": COPYRIGHT,
        "source": "../comanche.osm",
        "sourceUrl": f"https://api.openstreetmap.org/api/0.6/map?bbox={','.join(map(str, bbox))}",
        "sourceBoundsWgs84": bbox,
        "cityBoundary": f"https://www.openstreetmap.org/relation/{CITY}",
        "vectorCoordinates": "WGS 84 longitude, latitude in degrees",
        "suggestedGameProjection": "EPSG:26914 (NAD83 / UTM zone 14N, meters)",
        "terrain": {
            "file": "../comanche-terrain.tif", "source": "USGS 3DEP",
            "sourceUrl": "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer",
            "crs": "EPSG:26914", "pixelMeters": 3.364352,
        },
        "layers": {f"{name}.geojson": len(items) for name, items in layers.items()},
        "localRoutes": len(routes), "completeTurnRestrictions": len(restrictions),
        "coverage": {
            "roadCenterlineSegments": len(road_lines),
            "roadSegmentsWithLaneCount": sum("lanes" in item["properties"]["tags"] for item in road_lines),
            "roadSegmentsWithWidth": sum("width" in item["properties"]["tags"] for item in road_lines),
            "buildingsWithHeight": sum("height" in item["properties"]["tags"] for item in buildings),
            "buildingsWithLevels": sum("building:levels" in item["properties"]["tags"] for item in buildings),
            "skippedPolygonRelations": skipped,
        },
        "notes": [
            "The source bounds contain the complete mapped city boundary and include roads approaching the city.",
            "Source ways stay intact across the export edge to preserve road topology. Clip them to the game extent before generating meshes.",
            "Road and path way features retain source node IDs so shared nodes can be used to identify intersections. A crossing in XY alone does not establish a connection.",
            "Roads include service roads, private-access ways and tracks where mapped. Check access, vehicle and motorcycle tags when interpreting allowed routes.",
            "Feature tags retain mapped widths, surfaces, lanes, one-way rules, bridge and tunnel markers, and building heights where available. The transport-relations file records local members of routes that may extend well beyond Comanche.",
            "Compare against TxDOT and aerial imagery for street and sidewalk gaps. Fill in missing widths, building heights, facades, interiors and street furniture during map production.",
        ],
    }, pretty=True)


if __name__ == "__main__":
    main()

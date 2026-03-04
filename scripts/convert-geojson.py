#!/usr/bin/env python3
"""
Convert GeoJSON to simplified format for world-map component
Creates both low-res (fast) and high-res (detailed) versions
"""

import json
import math
import os

def douglas_peucker(points, epsilon):
    """Simplify line using Douglas-Peucker algorithm"""
    if len(points) <= 2:
        return points

    dmax = 0
    index = 0
    end = len(points) - 1

    for i in range(1, end):
        d = perpendicular_distance(points[i], points[0], points[end])
        if d > dmax:
            index = i
            dmax = d

    if dmax > epsilon:
        rec_results1 = douglas_peucker(points[:index + 1], epsilon)
        rec_results2 = douglas_peucker(points[index:], epsilon)
        result = rec_results1[:-1] + rec_results2
    else:
        result = [points[0], points[end]]

    return result


def perpendicular_distance(point, line_start, line_end):
    """Calculate perpendicular distance from point to line"""
    if line_start == line_end:
        return math.hypot(point[0] - line_start[0], point[1] - line_start[1])

    dx = line_end[0] - line_start[0]
    dy = line_end[1] - line_start[1]
    mag = math.hypot(dx, dy)
    if mag > 0:
        dx /= mag
        dy /= mag

    pv0 = point[0] - line_start[0]
    pv1 = point[1] - line_start[1]
    dist = abs(dy * pv0 - dx * pv1)

    return dist


def simplify_ring(ring, epsilon):
    """Simplify a coordinate ring"""
    if len(ring) <= 3:
        return ring

    simplified = douglas_peucker(ring, epsilon)

    if simplified and simplified[0] != simplified[-1]:
        simplified.append(simplified[0].copy())

    return simplified


def process_polygon(coords, epsilon):
    """Process polygon coordinates with simplification"""
    result = []
    for ring in coords:
        simplified = simplify_ring(ring, epsilon)
        if len(simplified) >= 3:
            result.append(simplified)
    return result


def reduce_precision(coords, precision=3):
    """Reduce coordinate decimal precision"""
    result = []
    for coord in coords:
        simplified = [round(coord[0], precision), round(coord[1], precision)]
        if not result or result[-1] != simplified:
            result.append(simplified)
    if len(result) > 2 and result[0] == result[-1]:
        result = result[:-1]
    return result


def process_geojson(data, epsilon, precision=3):
    """Process entire GeoJSON dataset"""
    features = []
    stats = {'polygons': 0, 'multipolygons': 0, 'total_points': 0, 'skipped': 0}

    for feature in data['features']:
        props = feature['properties']
        geom = feature['geometry']

        name = props.get('name', '')
        iso_a2 = props.get('iso_a2', props.get('id', ''))

        if not name:
            stats['skipped'] += 1
            continue

        if geom['type'] == 'Polygon':
            stats['polygons'] += 1
            processed = process_polygon(geom['coordinates'], epsilon)
            processed = [reduce_precision(ring, precision) for ring in processed]
            processed = [r for r in processed if len(r) >= 3]

            if processed:
                stats['total_points'] += sum(len(ring) for ring in processed)
                features.append({
                    'type': 'Feature',
                    'properties': {'name': name, 'iso_a2': iso_a2},
                    'geometry': {'type': 'Polygon', 'coordinates': processed}
                })

        elif geom['type'] == 'MultiPolygon':
            stats['multipolygons'] += 1
            processed_polygons = []
            for polygon in geom['coordinates']:
                processed = process_polygon(polygon, epsilon)
                processed = [reduce_precision(ring, precision) for ring in processed]
                processed = [r for r in processed if len(r) >= 3]
                if processed:
                    processed_polygons.append(processed)
                    stats['total_points'] += sum(len(ring) for ring in processed)

            if processed_polygons:
                features.append({
                    'type': 'Feature',
                    'properties': {'name': name, 'iso_a2': iso_a2},
                    'geometry': {'type': 'MultiPolygon', 'coordinates': processed_polygons}
                })

    return features, stats


def main():
    # Load GeoJSON
    with open('data/countries.geo.json', 'r') as f:
        data = json.load(f)

    print("=" * 50)
    print("GeoJSON Converter for World Map Component")
    print("=" * 50)

    # Process different detail levels
    configs = [
        ('low', 0.5, 'data/world-countries-low.json', 'src/world-geojson-low.js'),
        ('medium', 0.3, 'data/world-countries-medium.json', 'src/world-geojson.js'),
        ('high', 0.15, 'data/world-countries-high.json', None),
    ]

    all_results = []

    for level_name, epsilon, geojson_path, js_path in configs:
        print(f"\n--- {level_name.upper()} detail (epsilon={epsilon}) ---")

        features, stats = process_geojson(data, epsilon)

        output = {'type': 'FeatureCollection', 'features': features}

        # Write GeoJSON
        with open(geojson_path, 'w') as f:
            json.dump(output, f, separators=(',', ':'))

        # Write JS module if path provided
        if js_path:
            js_content = f'''/**
 * World Map GeoJSON Data - {level_name.upper()} Detail
 * Source: PublicaMundi/MappingAPI
 * Simplification: Douglas-Peucker (epsilon={epsilon})
 *
 * Countries: {len(features)}
 * Total points: {stats["total_points"]:,}
 * Polygons: {stats["polygons"]} | MultiPolygons: {stats["multipolygons"]}
 */

export const worldGeoJSON = {json.dumps(output, separators=(',', ':'))};

export default worldGeoJSON;
'''
            with open(js_path, 'w') as f:
                f.write(js_content)

        geojson_size = os.path.getsize(geojson_path)
        js_size = os.path.getsize(js_path) if js_path and os.path.exists(js_path) else 0

        print(f'  Countries: {len(features)} ({stats["skipped"]} skipped)')
        print(f'  Points: {stats["total_points"]:,}')
        print(f'  GeoJSON: {geojson_size:,} bytes')
        if js_size:
            print(f'  JS Module: {js_size:,} bytes')

        all_results.append({
            'level': level_name,
            'countries': len(features),
            'points': stats['total_points'],
            'geojson_size': geojson_size,
            'js_size': js_size
        })

    # Print summary
    print("\n" + "=" * 50)
    print("SUMMARY")
    print("=" * 50)
    print(f'{"Level":<10} {"Countries":<12} {"Points":<12} {"JS Size":<12}')
    print("-" * 46)
    for r in all_results:
        js_size_str = f'{r["js_size"]:,} B' if r['js_size'] else 'N/A'
        print(f'{r["level"]:<10} {r["countries"]:<12} {r["points"]:<12} {js_size_str}')

    print("\nFiles created:")
    print("  - src/world-geojson.js (medium detail - default)")
    print("  - data/world-countries-*.json (all detail levels)")

if __name__ == '__main__':
    main()

"""
Neo4j graph seed: Creates the port/route network graph.
Nodes = Ports, Airports, Facilities
Edges = CONNECTS_TO with distance, time, cost, transport mode, risk
"""

import asyncio
from app.db.neo4j_client import Neo4jClient
from app.data.geo_data import (
    PORTS, AIRPORTS, SHIPPING_LANES, CHOKEPOINTS,
    APPLE_FACILITIES, WALMART_FACILITIES, PFIZER_FACILITIES,
)


async def seed_neo4j(force: bool = False):
    """Populate Neo4j with the supply chain network graph."""

    # Check if already seeded
    result = await Neo4jClient.execute_query("MATCH (n) RETURN count(n) as cnt")
    if result and result[0]["cnt"] > 0 and not force:
        print(f"Neo4j already has {result[0]['cnt']} nodes. Skipping. Use force=True to re-seed.")
        return

    if force:
        await Neo4jClient.execute_write("MATCH (n) DETACH DELETE n")
        print("Cleared Neo4j graph.")

    print("Seeding Neo4j graph...")

    # ──── Create constraints ────
    constraints = [
        "CREATE CONSTRAINT IF NOT EXISTS FOR (p:Port) REQUIRE p.id IS UNIQUE",
        "CREATE CONSTRAINT IF NOT EXISTS FOR (a:Airport) REQUIRE a.id IS UNIQUE",
        "CREATE CONSTRAINT IF NOT EXISTS FOR (f:Facility) REQUIRE f.id IS UNIQUE",
        "CREATE CONSTRAINT IF NOT EXISTS FOR (c:Chokepoint) REQUIRE c.id IS UNIQUE",
    ]
    for c in constraints:
        await Neo4jClient.execute_write(c)

    # ──── Create Port nodes ────
    port_count = 0
    for port_id, port in PORTS.items():
        await Neo4jClient.execute_write(
            """
            CREATE (p:Port {
                id: $id, name: $name, lat: $lat, lng: $lng,
                country: $country, region: $region,
                capacity_teu: $cap, congestion: $cong
            })
            """,
            id=port_id, name=port.name, lat=port.lat, lng=port.lng,
            country=port.country, region=port.region,
            cap=port.capacity_teu, cong=port.congestion,
        )
        port_count += 1

    # ──── Create Airport nodes ────
    airport_count = 0
    for apt_id, apt in AIRPORTS.items():
        await Neo4jClient.execute_write(
            """
            CREATE (a:Airport {
                id: $id, name: $name, lat: $lat, lng: $lng,
                country: $country, region: $region
            })
            """,
            id=apt_id, name=apt.name, lat=apt.lat, lng=apt.lng,
            country=apt.country, region=apt.region,
        )
        airport_count += 1

    # ──── Create Facility nodes ────
    facility_count = 0
    all_facilities = (
        [("org_apple", f) for f in APPLE_FACILITIES]
        + [("org_walmart", f) for f in WALMART_FACILITIES]
        + [("org_pfizer", f) for f in PFIZER_FACILITIES]
    )
    for org_id, fac in all_facilities:
        await Neo4jClient.execute_write(
            """
            CREATE (f:Facility {
                id: $id, name: $name, lat: $lat, lng: $lng,
                type: $type, org_id: $org_id
            })
            """,
            id=fac["id"], name=fac["name"], lat=fac["lat"], lng=fac["lng"],
            type=fac["type"], org_id=org_id,
        )
        facility_count += 1

    # ──── Create Chokepoint nodes ────
    for cp_id, cp in CHOKEPOINTS.items():
        await Neo4jClient.execute_write(
            """
            CREATE (c:Chokepoint {
                id: $id, name: $name, lat: $lat, lng: $lng,
                description: $desc, risk_factor: $risk
            })
            """,
            id=cp_id, name=cp["name"], lat=cp["lat"], lng=cp["lng"],
            desc=cp["description"], risk=cp["risk_factor"],
        )

    # ──── Create CONNECTS_TO relationships from shipping lanes ────
    # Each lane becomes a relationship between the nearest start/end nodes
    edge_count = 0
    for lane_id, lane in SHIPPING_LANES.items():
        start_lat, start_lng = lane.waypoints[0]
        end_lat, end_lng = lane.waypoints[-1]

        # Cost per kg varies by mode
        cost_per_kg = 0.10 if lane.transport_mode == "sea" else 2.50

        # Create edge between any two nodes closest to start/end
        await Neo4jClient.execute_write(
            """
            WITH $start_lat AS slat, $start_lng AS slng, $end_lat AS elat, $end_lng AS elng
            MATCH (a) WHERE a.lat IS NOT NULL AND a.lng IS NOT NULL
            WITH a, point.distance(
                point({latitude: a.lat, longitude: a.lng}),
                point({latitude: slat, longitude: slng})
            ) AS start_dist
            ORDER BY start_dist LIMIT 1
            WITH a AS source
            MATCH (b) WHERE b.lat IS NOT NULL AND b.lng IS NOT NULL AND b <> source
            WITH source, b, point.distance(
                point({latitude: b.lat, longitude: b.lng}),
                point({latitude: $end_lat, longitude: $end_lng})
            ) AS end_dist
            ORDER BY end_dist LIMIT 1
            CREATE (source)-[:CONNECTS_TO {
                lane_id: $lane_id,
                name: $name,
                distance_km: $distance,
                time_hours: $time,
                cost_per_kg: $cost,
                transport_mode: $mode,
                risk_score: $risk,
                chokepoint: $chokepoint,
                is_blocked: false,
                waypoints: $waypoints
            }]->(b)
            """,
            start_lat=start_lat, start_lng=start_lng,
            end_lat=end_lat, end_lng=end_lng,
            lane_id=lane_id, name=lane.name,
            distance=lane.distance_km, time=lane.avg_time_hours,
            cost=cost_per_kg, mode=lane.transport_mode,
            risk=lane.risk_baseline, chokepoint=lane.chokepoint or "",
            waypoints="|".join(f"{w[0]},{w[1]}" for w in lane.waypoints),
        )
        edge_count += 1

    # ──── Create inter-port connections (major hub connections) ────
    hub_connections = [
        # Singapore hub connects to many
        ("singapore", "shenzhen", 2500, 72, "sea", 0.10),
        ("singapore", "shanghai", 3800, 110, "sea", 0.10),
        ("singapore", "port_klang", 320, 12, "sea", 0.05),
        ("singapore", "ho_chi_minh", 1100, 48, "sea", 0.08),
        ("singapore", "colombo", 2800, 84, "sea", 0.10),
        ("singapore", "jebel_ali", 6200, 168, "sea", 0.15),
        # Rotterdam hub
        ("rotterdam", "antwerp", 100, 6, "sea", 0.02),
        ("rotterdam", "hamburg", 460, 18, "sea", 0.03),
        ("rotterdam", "felixstowe", 350, 15, "sea", 0.03),
        ("rotterdam", "le_havre", 380, 14, "sea", 0.03),
        # US West Coast
        ("los_angeles", "seattle", 1850, 60, "sea", 0.05),
        ("los_angeles", "vancouver", 2200, 72, "sea", 0.05),
        # US East Coast
        ("new_york", "savannah", 1200, 48, "sea", 0.05),
        ("new_york", "charleston", 950, 36, "sea", 0.04),
        ("savannah", "houston", 1600, 72, "sea", 0.06),
        # Suez corridor
        ("port_said", "piraeus", 1000, 30, "sea", 0.08),
        ("port_said", "algeciras", 3400, 96, "sea", 0.08),
        ("suez_south", "jeddah", 1200, 36, "sea", 0.10),
        ("suez_south", "djibouti", 2100, 60, "sea", 0.15),
        ("djibouti", "salalah", 900, 28, "sea", 0.12),
        ("salalah", "jebel_ali", 1200, 36, "sea", 0.08),
        ("salalah", "colombo", 2200, 72, "sea", 0.10),
        # Panama corridor
        ("colon", "balboa", 80, 10, "sea", 0.10),
        ("colon", "new_york", 3500, 120, "sea", 0.06),
        ("balboa", "los_angeles", 5200, 168, "sea", 0.06),
    ]

    all_nodes = {**PORTS, **AIRPORTS}
    for src, dst, dist, time, mode, risk in hub_connections:
        src_node = all_nodes.get(src)
        dst_node = all_nodes.get(dst)
        if not src_node or not dst_node:
            continue
        await Neo4jClient.execute_write(
            """
            MATCH (a {id: $src}), (b {id: $dst})
            CREATE (a)-[:CONNECTS_TO {
                lane_id: $lane_id,
                name: $name,
                distance_km: $dist,
                time_hours: $time,
                cost_per_kg: $cost,
                transport_mode: $mode,
                risk_score: $risk,
                chokepoint: '',
                is_blocked: false,
                waypoints: $waypoints
            }]->(b)
            CREATE (b)-[:CONNECTS_TO {
                lane_id: $lane_id_rev,
                name: $name_rev,
                distance_km: $dist,
                time_hours: $time,
                cost_per_kg: $cost,
                transport_mode: $mode,
                risk_score: $risk,
                chokepoint: '',
                is_blocked: false,
                waypoints: $waypoints_rev
            }]->(a)
            """,
            src=src, dst=dst, dist=dist, time=time, mode=mode, risk=risk,
            cost=0.10 if mode == "sea" else 2.50,
            lane_id=f"{src}_to_{dst}", lane_id_rev=f"{dst}_to_{src}",
            name=f"{src} → {dst}", name_rev=f"{dst} → {src}",
            waypoints=f"{src_node.lat},{src_node.lng}|{dst_node.lat},{dst_node.lng}",
            waypoints_rev=f"{dst_node.lat},{dst_node.lng}|{src_node.lat},{src_node.lng}",
        )
        edge_count += 2

    print(f"Neo4j seeded: {port_count} ports, {airport_count} airports, "
          f"{facility_count} facilities, {len(CHOKEPOINTS)} chokepoints, {edge_count} edges")


async def main():
    await seed_neo4j(force=True)
    await Neo4jClient.close()


if __name__ == "__main__":
    asyncio.run(main())

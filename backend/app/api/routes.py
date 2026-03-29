from fastapi import APIRouter
from app.db.neo4j_client import Neo4jClient

router = APIRouter()


@router.get("/")
async def list_routes():
    """Get all shipping routes from Neo4j graph."""
    query = """
    MATCH (a)-[r:CONNECTS_TO]->(b)
    RETURN a.id AS from_id, a.name AS from_name, a.lat AS from_lat, a.lng AS from_lng,
           b.id AS to_id, b.name AS to_name, b.lat AS to_lat, b.lng AS to_lng,
           r.distance_km AS distance_km, r.time_hours AS time_hours,
           r.transport_mode AS transport_mode, r.risk_score AS risk_score,
           r.is_blocked AS is_blocked
    """
    records = await Neo4jClient.execute_query(query)
    return records


@router.get("/shortest/{from_id}/{to_id}")
async def shortest_route(from_id: str, to_id: str):
    """Find shortest path between two nodes."""
    query = """
    MATCH (start {id: $from_id}), (end {id: $to_id})
    CALL gds.shortestPath.dijkstra.stream('routes', {
        sourceNode: start,
        targetNode: end,
        relationshipWeightProperty: 'time_hours'
    })
    YIELD nodeIds, costs, totalCost
    RETURN [nodeId IN nodeIds | gds.util.asNode(nodeId).id] AS path,
           costs,
           totalCost AS total_hours
    """
    try:
        records = await Neo4jClient.execute_query(query, {"from_id": from_id, "to_id": to_id})
        return records
    except Exception as e:
        # Fallback: simple Cypher shortest path without GDS
        fallback_query = """
        MATCH path = shortestPath((start {id: $from_id})-[:CONNECTS_TO*..15]->(end {id: $to_id}))
        WITH path, [r IN relationships(path) | r.time_hours] AS times
        RETURN [n IN nodes(path) | {id: n.id, name: n.name, lat: n.lat, lng: n.lng}] AS path,
               times AS costs,
               reduce(total = 0, t IN times | total + t) AS total_hours
        """
        records = await Neo4jClient.execute_query(fallback_query, {"from_id": from_id, "to_id": to_id})
        return records


@router.get("/alternatives/{from_id}/{to_id}")
async def alternative_routes(from_id: str, to_id: str, k: int = 3):
    """Find k-shortest alternative paths."""
    query = """
    MATCH (start {id: $from_id}), (end {id: $to_id})
    MATCH path = (start)-[:CONNECTS_TO*..15]->(end)
    WHERE ALL(r IN relationships(path) WHERE r.is_blocked = false)
    WITH path, 
         [n IN nodes(path) | {id: n.id, name: n.name, lat: n.lat, lng: n.lng}] AS route_nodes,
         reduce(d = 0, r IN relationships(path) | d + r.distance_km) AS total_distance,
         reduce(t = 0, r IN relationships(path) | t + r.time_hours) AS total_hours,
         reduce(c = 0.0, r IN relationships(path) | c + r.cost_per_kg) AS cost_per_kg,
         reduce(risk = 0.0, r IN relationships(path) | risk + r.risk_score) / size(relationships(path)) AS avg_risk
    RETURN route_nodes, total_distance, total_hours, cost_per_kg, avg_risk
    ORDER BY total_hours ASC
    LIMIT $k
    """
    records = await Neo4jClient.execute_query(query, {"from_id": from_id, "to_id": to_id, "k": k})
    return records

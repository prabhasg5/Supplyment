import uuid
from datetime import datetime
from sqlalchemy import Column, String, Float, Integer, Boolean, DateTime, Text, JSON
from sqlalchemy.dialects.postgresql import UUID
from app.db.postgres import Base


def gen_uuid():
    return str(uuid.uuid4())


class Organization(Base):
    __tablename__ = "organizations"

    id = Column(String, primary_key=True, default=gen_uuid)
    name = Column(String, nullable=False)
    industry = Column(String, nullable=False)
    color = Column(String, default="#3b82f6")  # For visualization
    hq_lat = Column(Float, nullable=False)
    hq_lng = Column(Float, nullable=False)
    description = Column(Text, default="")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "industry": self.industry,
            "color": self.color,
            "hq_lat": self.hq_lat,
            "hq_lng": self.hq_lng,
            "description": self.description,
        }


class Facility(Base):
    __tablename__ = "facilities"

    id = Column(String, primary_key=True, default=gen_uuid)
    org_id = Column(String, nullable=False)
    name = Column(String, nullable=False)
    facility_type = Column(String, nullable=False)  # factory, warehouse, port, distribution_center, cold_storage
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    city = Column(String, default="")
    country = Column(String, default="")
    capacity = Column(Integer, default=10000)
    current_utilization = Column(Float, default=0.6)  # 0-1

    def to_dict(self):
        return {
            "id": self.id,
            "org_id": self.org_id,
            "name": self.name,
            "facility_type": self.facility_type,
            "lat": self.lat,
            "lng": self.lng,
            "city": self.city,
            "country": self.country,
            "capacity": self.capacity,
            "current_utilization": self.current_utilization,
        }


class Shipment(Base):
    __tablename__ = "shipments"

    id = Column(String, primary_key=True, default=gen_uuid)
    org_id = Column(String, nullable=False)
    origin_facility_id = Column(String, nullable=False)
    destination_facility_id = Column(String, nullable=False)
    cargo_type = Column(String, nullable=False)
    cargo_description = Column(String, default="")
    weight_kg = Column(Float, default=0)
    value_usd = Column(Float, default=0)
    status = Column(String, default="in_transit")  # in_transit, delayed, delivered, rerouted, pending
    transport_mode = Column(String, default="sea")  # sea, air, rail, truck
    current_lat = Column(Float, nullable=True)
    current_lng = Column(Float, nullable=True)
    progress = Column(Float, default=0.0)  # 0-1, how far along the route
    route_waypoints = Column(JSON, default=list)  # [[lat, lng], ...]
    departure_time = Column(DateTime, default=datetime.utcnow)
    eta = Column(DateTime, nullable=True)
    delay_hours = Column(Float, default=0)
    risk_score = Column(Float, default=0)  # 0-100

    # Origin/destination details for globe arcs (denormalized for performance)
    origin_lat = Column(Float, nullable=True)
    origin_lng = Column(Float, nullable=True)
    origin_name = Column(String, default="")
    dest_lat = Column(Float, nullable=True)
    dest_lng = Column(Float, nullable=True)
    dest_name = Column(String, default="")

    def to_dict(self):
        return {
            "id": self.id,
            "org_id": self.org_id,
            "origin_facility_id": self.origin_facility_id,
            "destination_facility_id": self.destination_facility_id,
            "cargo_type": self.cargo_type,
            "cargo_description": self.cargo_description,
            "weight_kg": self.weight_kg,
            "value_usd": self.value_usd,
            "status": self.status,
            "transport_mode": self.transport_mode,
            "current_lat": self.current_lat,
            "current_lng": self.current_lng,
            "progress": self.progress,
            "route_waypoints": self.route_waypoints,
            "departure_time": self.departure_time.isoformat() if self.departure_time else None,
            "eta": self.eta.isoformat() if self.eta else None,
            "delay_hours": self.delay_hours,
            "risk_score": self.risk_score,
            "origin_lat": self.origin_lat,
            "origin_lng": self.origin_lng,
            "origin_name": self.origin_name,
            "dest_lat": self.dest_lat,
            "dest_lng": self.dest_lng,
            "dest_name": self.dest_name,
        }


class Inventory(Base):
    __tablename__ = "inventory"

    id = Column(String, primary_key=True, default=gen_uuid)
    facility_id = Column(String, nullable=False)
    product_name = Column(String, nullable=False)
    product_category = Column(String, default="")
    quantity = Column(Integer, default=0)
    max_capacity = Column(Integer, default=10000)
    reorder_point = Column(Integer, default=1000)
    unit_value_usd = Column(Float, default=0)
    last_updated = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "facility_id": self.facility_id,
            "product_name": self.product_name,
            "product_category": self.product_category,
            "quantity": self.quantity,
            "max_capacity": self.max_capacity,
            "reorder_point": self.reorder_point,
            "unit_value_usd": self.unit_value_usd,
            "last_updated": self.last_updated.isoformat() if self.last_updated else None,
        }


class Contract(Base):
    __tablename__ = "contracts"

    id = Column(String, primary_key=True, default=gen_uuid)
    org_id = Column(String, nullable=False)
    supplier_name = Column(String, nullable=False)
    route_description = Column(String, default="")
    penalty_per_day_usd = Column(Float, default=0)
    max_transit_hours = Column(Float, default=0)
    requires_cold_chain = Column(Boolean, default=False)
    priority = Column(String, default="normal")  # low, normal, high, critical

    def to_dict(self):
        return {
            "id": self.id,
            "org_id": self.org_id,
            "supplier_name": self.supplier_name,
            "route_description": self.route_description,
            "penalty_per_day_usd": self.penalty_per_day_usd,
            "max_transit_hours": self.max_transit_hours,
            "requires_cold_chain": self.requires_cold_chain,
            "priority": self.priority,
        }


class Disruption(Base):
    __tablename__ = "disruptions"

    id = Column(String, primary_key=True, default=gen_uuid)
    disruption_type = Column(String, nullable=False)  # weather, conflict, port_congestion, infrastructure, pandemic
    title = Column(String, nullable=False)
    description = Column(Text, default="")
    severity = Column(Integer, default=5)  # 1-10
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    radius_km = Column(Float, default=100)
    is_active = Column(Boolean, default=True)
    start_time = Column(DateTime, default=datetime.utcnow)
    estimated_duration_hours = Column(Float, default=24)
    affected_routes = Column(JSON, default=list)
    source = Column(String, default="simulation")  # simulation, api, manual

    def to_dict(self):
        return {
            "id": self.id,
            "disruption_type": self.disruption_type,
            "title": self.title,
            "description": self.description,
            "severity": self.severity,
            "lat": self.lat,
            "lng": self.lng,
            "radius_km": self.radius_km,
            "is_active": self.is_active,
            "start_time": self.start_time.isoformat() if self.start_time else None,
            "estimated_duration_hours": self.estimated_duration_hours,
            "affected_routes": self.affected_routes,
            "source": self.source,
        }


class SimulationState(Base):
    __tablename__ = "simulation_state"

    id = Column(String, primary_key=True, default="main")
    current_tick = Column(Integer, default=0)
    simulation_time = Column(DateTime, default=datetime.utcnow)
    is_running = Column(Boolean, default=False)
    speed_multiplier = Column(Float, default=1.0)

    def to_dict(self):
        return {
            "id": self.id,
            "current_tick": self.current_tick,
            "simulation_time": self.simulation_time.isoformat() if self.simulation_time else None,
            "is_running": self.is_running,
            "speed_multiplier": self.speed_multiplier,
        }

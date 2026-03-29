"""
Synthetic data generator for the Supplyment supply chain platform.
Creates content-aware, realistic data for Apple, Walmart, and Pfizer supply chains.
"""

import uuid
import random
from datetime import datetime, timedelta
from app.data.geo_data import (
    APPLE_FACILITIES,
    WALMART_FACILITIES,
    PFIZER_FACILITIES,
    SHIPPING_LANES,
    CHOKEPOINTS,
    PORTS,
    AIRPORTS,
)


def _uid() -> str:
    return str(uuid.uuid4())


_now = datetime.utcnow()


# ──────────────────────────────────────────────
# ORGANIZATIONS
# ──────────────────────────────────────────────

ORGANIZATIONS = [
    {
        "id": "org_apple",
        "name": "Apple Inc.",
        "industry": "Electronics",
        "color": "#3b82f6",  # blue
        "hq_lat": 37.3349,
        "hq_lng": -122.0090,
        "description": "Consumer electronics — iPhones, MacBooks, chips from Taiwan, assembled in China, distributed globally",
    },
    {
        "id": "org_walmart",
        "name": "Walmart",
        "industry": "Retail",
        "color": "#22c55e",  # green
        "hq_lat": 36.3729,
        "hq_lng": -94.2088,
        "description": "Mass retail — textiles from Bangladesh, goods from Vietnam, electronics from China, massive US distribution network",
    },
    {
        "id": "org_pfizer",
        "name": "Pfizer",
        "industry": "Pharmaceuticals",
        "color": "#a855f7",  # purple
        "hq_lat": 40.7488,
        "hq_lng": -73.9754,
        "description": "Pharmaceutical manufacturing — cold-chain vaccines and medicines from Belgium and Michigan, global air freight distribution",
    },
]


# ──────────────────────────────────────────────
# SHIPMENT DEFINITIONS (content-aware per org)
# ──────────────────────────────────────────────

APPLE_SHIPMENTS = [
    # Chips from Taiwan to Shenzhen (short sea)
    {
        "cargo_type": "semiconductors",
        "cargo_description": "A18 Pro Chips (TSMC Fab → Foxconn)",
        "origin": "apple_tsmc_taiwan",
        "destination": "apple_foxconn_shenzhen",
        "transport_mode": "sea",
        "lane": "kaohsiung_to_shenzhen",
        "weight_kg": 2500,
        "value_usd": 85_000_000,
        "priority": "critical",
    },
    {
        "cargo_type": "semiconductors",
        "cargo_description": "M4 Chips (TSMC Fab → Shanghai Warehouse)",
        "origin": "apple_tsmc_taiwan",
        "destination": "apple_wh_shanghai",
        "transport_mode": "sea",
        "lane": "kaohsiung_to_shenzhen",
        "weight_kg": 1800,
        "value_usd": 65_000_000,
        "priority": "critical",
    },
    # Finished iPhones from Shenzhen to LA (trans-pacific sea)
    {
        "cargo_type": "electronics",
        "cargo_description": "iPhone 16 Pro (120K units)",
        "origin": "apple_foxconn_shenzhen",
        "destination": "apple_dc_la",
        "transport_mode": "sea",
        "lane": "shenzhen_to_la",
        "weight_kg": 24000,
        "value_usd": 120_000_000,
        "priority": "high",
    },
    # iPhones Shenzhen to Newark (east coast)
    {
        "cargo_type": "electronics",
        "cargo_description": "iPhone 16 (80K units, East Coast)",
        "origin": "apple_foxconn_shenzhen",
        "destination": "apple_dc_newark",
        "transport_mode": "sea",
        "lane": "shenzhen_to_rotterdam_suez",  # will remap waypoints for US east
        "weight_kg": 16000,
        "value_usd": 80_000_000,
        "priority": "high",
    },
    # iPad from Zhengzhou factory to Shanghai (coastal feeder)
    {
        "cargo_type": "electronics",
        "cargo_description": "iPad Pro Assembly Parts (Feeder)",
        "origin": "apple_foxconn_zhengzhou",
        "destination": "apple_wh_shanghai",
        "transport_mode": "sea",
        "lane": "kaohsiung_to_shenzhen",
        "weight_kg": 8000,
        "value_usd": 25_000_000,
        "priority": "normal",
    },
    # MacBook Pro from Shanghai to EU (via Suez)
    {
        "cargo_type": "electronics",
        "cargo_description": "MacBook Pro M4 (15K units → EU)",
        "origin": "apple_wh_shanghai",
        "destination": "apple_wh_cork",
        "transport_mode": "sea",
        "lane": "shenzhen_to_rotterdam_suez",
        "weight_kg": 30000,
        "value_usd": 45_000_000,
        "priority": "normal",
    },
    # AirPods express sea freight
    {
        "cargo_type": "electronics",
        "cargo_description": "AirPods Pro 2 (50K units, Express Sea)",
        "origin": "apple_foxconn_shenzhen",
        "destination": "apple_dc_la",
        "transport_mode": "sea",
        "lane": "shenzhen_to_la",
        "weight_kg": 3000,
        "value_usd": 12_500_000,
        "priority": "high",
    },
    # Emergency chip sea shipment (Taiwan Strait)
    {
        "cargo_type": "semiconductors",
        "cargo_description": "A18 Chip Emergency Shipment (Taiwan Strait)",
        "origin": "apple_tsmc_taiwan",
        "destination": "apple_foxconn_shenzhen",
        "transport_mode": "sea",
        "lane": "kaohsiung_to_shenzhen",
        "weight_kg": 500,
        "value_usd": 42_000_000,
        "priority": "critical",
    },
    # MacBook from LA to Savannah via Panama Canal
    {
        "cargo_type": "electronics",
        "cargo_description": "MacBook Air M4 (10K units, Panama Route)",
        "origin": "apple_dc_la",
        "destination": "apple_dc_newark",
        "transport_mode": "sea",
        "lane": "la_to_savannah_panama",
        "weight_kg": 18000,
        "value_usd": 15_000_000,
        "priority": "normal",
    },
    # iPhones from Shenzhen to Singapore (South China Sea)
    {
        "cargo_type": "electronics",
        "cargo_description": "iPhone 16 (60K units → APAC Hub)",
        "origin": "apple_foxconn_shenzhen",
        "destination": "apple_dc_la",
        "transport_mode": "sea",
        "lane": "shenzhen_to_singapore",
        "weight_kg": 12000,
        "value_usd": 60_000_000,
        "priority": "high",
    },
]

WALMART_SHIPMENTS = [
    # Textiles from Bangladesh to Savannah (Suez route)
    {
        "cargo_type": "textiles",
        "cargo_description": "Seasonal Clothing Collection (4 containers)",
        "origin": "walmart_factory_bangladesh",
        "destination": "walmart_dc_savannah",
        "transport_mode": "sea",
        "lane": "chittagong_to_savannah_suez",
        "weight_kg": 96000,
        "value_usd": 8_500_000,
        "priority": "normal",
    },
    {
        "cargo_type": "textiles",
        "cargo_description": "Winter Apparel Bulk (6 containers)",
        "origin": "walmart_factory_bangladesh",
        "destination": "walmart_dc_savannah",
        "transport_mode": "sea",
        "lane": "chittagong_to_savannah_suez",
        "weight_kg": 144000,
        "value_usd": 12_000_000,
        "priority": "normal",
    },
    # Home goods from Vietnam to LA
    {
        "cargo_type": "home_goods",
        "cargo_description": "Home & Garden Collection (8 containers)",
        "origin": "walmart_factory_vietnam",
        "destination": "walmart_wh_la",
        "transport_mode": "sea",
        "lane": "ho_chi_minh_to_la",
        "weight_kg": 192000,
        "value_usd": 6_200_000,
        "priority": "normal",
    },
    {
        "cargo_type": "furniture",
        "cargo_description": "Furniture Flat-Pack (5 containers)",
        "origin": "walmart_factory_vietnam",
        "destination": "walmart_wh_la",
        "transport_mode": "sea",
        "lane": "ho_chi_minh_to_la",
        "weight_kg": 120000,
        "value_usd": 4_800_000,
        "priority": "low",
    },
    # Electronics from Shenzhen to LA
    {
        "cargo_type": "electronics",
        "cargo_description": "Consumer Electronics Mix (TVs, Tablets)",
        "origin": "walmart_factory_shenzhen",
        "destination": "walmart_wh_la",
        "transport_mode": "sea",
        "lane": "shenzhen_to_la",
        "weight_kg": 72000,
        "value_usd": 18_000_000,
        "priority": "high",
    },
    # Bangladesh textiles via Cape (alternative route)
    {
        "cargo_type": "textiles",
        "cargo_description": "Basics Collection (Cape Route, 3 containers)",
        "origin": "walmart_factory_bangladesh",
        "destination": "walmart_dc_savannah",
        "transport_mode": "sea",
        "lane": "chittagong_to_savannah_cape",
        "weight_kg": 72000,
        "value_usd": 5_000_000,
        "priority": "low",
    },
    # Electronics from Shenzhen to Houston (via Pacific + Panama)
    {
        "cargo_type": "electronics",
        "cargo_description": "Appliances (Shenzhen → Houston)",
        "origin": "walmart_factory_shenzhen",
        "destination": "walmart_dc_houston",
        "transport_mode": "sea",
        "lane": "shenzhen_to_la",
        "weight_kg": 48000,
        "value_usd": 9_500_000,
        "priority": "normal",
    },
    # Vietnam furniture to Savannah
    {
        "cargo_type": "furniture",
        "cargo_description": "Outdoor Furniture (Vietnam → Savannah)",
        "origin": "walmart_factory_vietnam",
        "destination": "walmart_dc_savannah",
        "transport_mode": "sea",
        "lane": "ho_chi_minh_to_la",
        "weight_kg": 96000,
        "value_usd": 3_800_000,
        "priority": "low",
    },
    # Electronics from Shenzhen to Singapore (South China Sea)
    {
        "cargo_type": "electronics",
        "cargo_description": "Smart Home Devices (Shenzhen → Singapore Hub)",
        "origin": "walmart_factory_shenzhen",
        "destination": "walmart_wh_la",
        "transport_mode": "sea",
        "lane": "shenzhen_to_singapore",
        "weight_kg": 36000,
        "value_usd": 5_000_000,
        "priority": "normal",
    },
    # Home goods via Indian Ocean to Durban
    {
        "cargo_type": "home_goods",
        "cargo_description": "Household Goods (Vietnam → South Africa)",
        "origin": "walmart_factory_vietnam",
        "destination": "walmart_dc_savannah",
        "transport_mode": "sea",
        "lane": "singapore_to_durban",
        "weight_kg": 80000,
        "value_usd": 3_200_000,
        "priority": "low",
    },
    # Textiles via Malacca Strait to India
    {
        "cargo_type": "textiles",
        "cargo_description": "Fabric Rolls (HCMC → Mumbai via Malacca)",
        "origin": "walmart_factory_vietnam",
        "destination": "walmart_dc_savannah",
        "transport_mode": "sea",
        "lane": "hcmc_to_nhava_sheva",
        "weight_kg": 60000,
        "value_usd": 4_100_000,
        "priority": "normal",
    },
    # Electronics from Korea to Seattle (North Pacific)
    {
        "cargo_type": "electronics",
        "cargo_description": "Samsung Displays (Busan → Seattle, Pacific)",
        "origin": "walmart_factory_shenzhen",
        "destination": "walmart_wh_la",
        "transport_mode": "sea",
        "lane": "busan_to_seattle",
        "weight_kg": 45000,
        "value_usd": 14_000_000,
        "priority": "high",
    },
]

PFIZER_SHIPMENTS = [
    # COVID Vaccines from Puurs (Antwerp port) to JFK (via Suez → Atlantic)
    {
        "cargo_type": "vaccines",
        "cargo_description": "COVID-19 mRNA Vaccine (500K doses, Reefer Container -70°C)",
        "origin": "pfizer_factory_puurs",
        "destination": "pfizer_cold_jfk",
        "transport_mode": "sea",
        "lane": "shenzhen_to_rotterdam_suez",
        "weight_kg": 1500,
        "value_usd": 35_000_000,
        "priority": "critical",
        "cold_chain": True,
    },
    # Vaccines to Singapore hub (via Indian Ocean)
    {
        "cargo_type": "vaccines",
        "cargo_description": "COVID-19 Vaccine (200K doses → APAC, Reefer)",
        "origin": "pfizer_factory_puurs",
        "destination": "pfizer_cold_singapore",
        "transport_mode": "sea",
        "lane": "shenzhen_to_rotterdam_suez",
        "weight_kg": 800,
        "value_usd": 14_000_000,
        "priority": "critical",
        "cold_chain": True,
    },
    # Paxlovid from Puurs to Frankfurt (North Sea short sea)
    {
        "cargo_type": "antivirals",
        "cargo_description": "Paxlovid (100K courses → EU Distribution)",
        "origin": "pfizer_factory_puurs",
        "destination": "pfizer_cold_frankfurt",
        "transport_mode": "sea",
        "lane": "shenzhen_to_rotterdam_suez",
        "weight_kg": 2000,
        "value_usd": 53_000_000,
        "priority": "high",
        "cold_chain": True,
    },
    # Eliquis from Kalamazoo to Memphis (Gulf coast sea)
    {
        "cargo_type": "pharmaceuticals",
        "cargo_description": "Eliquis (Blood Thinner, 1M tablets)",
        "origin": "pfizer_factory_kalamazoo",
        "destination": "pfizer_dc_memphis",
        "transport_mode": "sea",
        "lane": "shenzhen_to_la",
        "weight_kg": 500,
        "value_usd": 22_000_000,
        "priority": "high",
        "cold_chain": False,
    },
    # Eliquis from McPherson to JFK (Gulf → Atlantic)
    {
        "cargo_type": "pharmaceuticals",
        "cargo_description": "Eliquis (East Coast Distribution)",
        "origin": "pfizer_factory_mcpherson",
        "destination": "pfizer_cold_jfk",
        "transport_mode": "sea",
        "lane": "chittagong_to_savannah_suez",
        "weight_kg": 600,
        "value_usd": 26_000_000,
        "priority": "high",
        "cold_chain": False,
    },
    # Vaccine emergency reefer Puurs to JFK (Atlantic direct)
    {
        "cargo_type": "vaccines",
        "cargo_description": "Emergency Vaccine Resupply (150K doses, Reefer)",
        "origin": "pfizer_factory_puurs",
        "destination": "pfizer_cold_jfk",
        "transport_mode": "sea",
        "lane": "shenzhen_to_rotterdam_suez",
        "weight_kg": 450,
        "value_usd": 10_500_000,
        "priority": "critical",
        "cold_chain": True,
    },
    # Vaccines via North Atlantic: Puurs to JFK (sea)
    {
        "cargo_type": "vaccines",
        "cargo_description": "COVID Vaccine Bulk (300K doses, North Atlantic Sea)",
        "origin": "pfizer_factory_puurs",
        "destination": "pfizer_cold_jfk",
        "transport_mode": "sea",
        "lane": "rotterdam_to_new_york",
        "weight_kg": 1200,
        "value_usd": 21_000_000,
        "priority": "critical",
        "cold_chain": True,
    },
    # Paxlovid via Mediterranean: Puurs → Piraeus → Algeciras
    {
        "cargo_type": "antivirals",
        "cargo_description": "Paxlovid (50K courses, Mediterranean Route)",
        "origin": "pfizer_factory_puurs",
        "destination": "pfizer_cold_frankfurt",
        "transport_mode": "sea",
        "lane": "piraeus_to_algeciras",
        "weight_kg": 1000,
        "value_usd": 26_500_000,
        "priority": "high",
        "cold_chain": True,
    },
    # Vaccines Puurs → Singapore via Strait of Hormuz & Arabian Sea
    {
        "cargo_type": "vaccines",
        "cargo_description": "Vaccine Distribution (APAC via Hormuz)",
        "origin": "pfizer_factory_puurs",
        "destination": "pfizer_cold_singapore",
        "transport_mode": "sea",
        "lane": "jebel_ali_to_rotterdam",
        "weight_kg": 600,
        "value_usd": 8_000_000,
        "priority": "critical",
        "cold_chain": True,
    },
    # Eliquis via Bay of Bengal: Chittagong → Colombo
    {
        "cargo_type": "pharmaceuticals",
        "cargo_description": "Eliquis (South Asia Distribution, Bay of Bengal)",
        "origin": "pfizer_factory_kalamazoo",
        "destination": "pfizer_dc_memphis",
        "transport_mode": "sea",
        "lane": "chittagong_to_colombo",
        "weight_kg": 400,
        "value_usd": 18_000_000,
        "priority": "high",
        "cold_chain": False,
    },
]


# ──────────────────────────────────────────────
# CONTRACTS
# ──────────────────────────────────────────────

CONTRACTS = [
    {"org_id": "org_apple", "supplier_name": "TSMC", "route_description": "Hsinchu → Shenzhen (chip supply)", "penalty_per_day_usd": 500_000, "max_transit_hours": 48, "requires_cold_chain": False, "priority": "critical"},
    {"org_id": "org_apple", "supplier_name": "Foxconn", "route_description": "Shenzhen → Los Angeles (finished goods)", "penalty_per_day_usd": 250_000, "max_transit_hours": 384, "requires_cold_chain": False, "priority": "high"},
    {"org_id": "org_apple", "supplier_name": "Apple EU Logistics", "route_description": "Shanghai → Cork (EU distribution)", "penalty_per_day_usd": 150_000, "max_transit_hours": 624, "requires_cold_chain": False, "priority": "normal"},
    {"org_id": "org_walmart", "supplier_name": "Dhaka Textiles Co.", "route_description": "Chittagong → Savannah (textiles)", "penalty_per_day_usd": 50_000, "max_transit_hours": 576, "requires_cold_chain": False, "priority": "normal"},
    {"org_id": "org_walmart", "supplier_name": "Vietnam Home Goods", "route_description": "HCMC → LA (home goods)", "penalty_per_day_usd": 30_000, "max_transit_hours": 432, "requires_cold_chain": False, "priority": "normal"},
    {"org_id": "org_walmart", "supplier_name": "Shenzhen Electronics", "route_description": "Shenzhen → LA (electronics)", "penalty_per_day_usd": 75_000, "max_transit_hours": 384, "requires_cold_chain": False, "priority": "high"},
    {"org_id": "org_pfizer", "supplier_name": "Pfizer Puurs Logistics", "route_description": "Puurs → JFK (reefer container vaccines)", "penalty_per_day_usd": 1_000_000, "max_transit_hours": 336, "requires_cold_chain": True, "priority": "critical"},
    {"org_id": "org_pfizer", "supplier_name": "Maersk Pharma Express", "route_description": "Kalamazoo → Memphis (Gulf coast sea)", "penalty_per_day_usd": 200_000, "max_transit_hours": 312, "requires_cold_chain": False, "priority": "high"},
    {"org_id": "org_pfizer", "supplier_name": "Hapag-Lloyd Cold Chain", "route_description": "Puurs → Singapore (APAC reefer)", "penalty_per_day_usd": 800_000, "max_transit_hours": 576, "requires_cold_chain": True, "priority": "critical"},
]


# ──────────────────────────────────────────────
# INVENTORY (per facility, product-aware)
# ──────────────────────────────────────────────

def _generate_inventory():
    """Generate realistic inventory per facility."""
    inventory = []

    # Apple inventory
    apple_products = [
        ("iPhone 16 Pro", "electronics", 999),
        ("iPhone 16", "electronics", 799),
        ("MacBook Pro M4", "electronics", 2499),
        ("iPad Pro", "electronics", 1099),
        ("AirPods Pro 2", "electronics", 249),
        ("A18 Pro Chip", "semiconductors", 120),
        ("M4 Chip", "semiconductors", 85),
    ]
    for fac in APPLE_FACILITIES:
        if fac["type"] in ("warehouse", "distribution_center"):
            for name, cat, unit_val in apple_products[:5]:  # finished goods
                inventory.append({
                    "facility_id": fac["id"],
                    "product_name": name,
                    "product_category": cat,
                    "quantity": random.randint(500, 25000),
                    "max_capacity": 50000,
                    "reorder_point": random.randint(1000, 5000),
                    "unit_value_usd": unit_val,
                })
        elif fac["type"] == "factory":
            # Factories hold raw materials / components
            for name, cat, unit_val in apple_products[5:]:  # chips
                inventory.append({
                    "facility_id": fac["id"],
                    "product_name": name,
                    "product_category": cat,
                    "quantity": random.randint(10000, 100000),
                    "max_capacity": 200000,
                    "reorder_point": random.randint(5000, 20000),
                    "unit_value_usd": unit_val,
                })

    # Walmart inventory
    walmart_products = [
        ("Seasonal Clothing", "textiles", 25),
        ("Home & Garden Collection", "home_goods", 45),
        ("Flat-Pack Furniture", "furniture", 120),
        ("Consumer TVs", "electronics", 350),
        ("Small Appliances", "electronics", 80),
        ("Outdoor Furniture", "furniture", 200),
    ]
    for fac in WALMART_FACILITIES:
        if fac["type"] in ("warehouse", "distribution_center"):
            for name, cat, unit_val in walmart_products:
                inventory.append({
                    "facility_id": fac["id"],
                    "product_name": name,
                    "product_category": cat,
                    "quantity": random.randint(2000, 80000),
                    "max_capacity": 200000,
                    "reorder_point": random.randint(5000, 20000),
                    "unit_value_usd": unit_val,
                })

    # Pfizer inventory
    pfizer_products = [
        ("COVID-19 mRNA Vaccine", "vaccines", 70),
        ("Paxlovid", "antivirals", 530),
        ("Eliquis", "pharmaceuticals", 15),
        ("Lipitor Generic", "pharmaceuticals", 8),
    ]
    for fac in PFIZER_FACILITIES:
        if fac["type"] in ("cold_storage", "distribution_center", "warehouse"):
            for name, cat, unit_val in pfizer_products:
                is_vaccine = cat == "vaccines"
                inventory.append({
                    "facility_id": fac["id"],
                    "product_name": name,
                    "product_category": cat,
                    "quantity": random.randint(5000, 200000) if not is_vaccine else random.randint(50000, 500000),
                    "max_capacity": 1000000 if is_vaccine else 500000,
                    "reorder_point": random.randint(10000, 50000),
                    "unit_value_usd": unit_val,
                })

    return inventory


# ──────────────────────────────────────────────
# INITIAL DISRUPTIONS
# All disruptions come from real-time APIs (weather, GDELT news).
# No fake/hardcoded disruptions are seeded.
# ──────────────────────────────────────────────

INITIAL_DISRUPTIONS: list = []


# ──────────────────────────────────────────────
# GENERATOR: builds all seed data
# ──────────────────────────────────────────────

def _interpolate_position(waypoints: list, progress: float) -> tuple[float, float]:
    """Get interpolated lat/lng position along waypoints at given progress (0-1)."""
    if not waypoints or progress <= 0:
        return waypoints[0] if waypoints else (0, 0)
    if progress >= 1:
        return waypoints[-1]
    total_segments = len(waypoints) - 1
    segment_progress = progress * total_segments
    segment_idx = int(segment_progress)
    local_progress = segment_progress - segment_idx
    if segment_idx >= total_segments:
        return waypoints[-1]
    lat1, lng1 = waypoints[segment_idx]
    lat2, lng2 = waypoints[segment_idx + 1]
    return (
        lat1 + (lat2 - lat1) * local_progress,
        lng1 + (lng2 - lng1) * local_progress,
    )


def _build_facility_lookup() -> dict:
    """Build a lookup dict from facility id to facility dict."""
    lookup = {}
    for fac in APPLE_FACILITIES + WALMART_FACILITIES + PFIZER_FACILITIES:
        lookup[fac["id"]] = fac
    return lookup


def generate_all_data() -> dict:
    """
    Generate the complete seed dataset.
    Returns a dict with keys: organizations, facilities, shipments, inventory, contracts, disruptions
    """
    random.seed(42)  # reproducible
    fac_lookup = _build_facility_lookup()

    # Facilities
    facilities = []
    org_facility_map = {
        "org_apple": APPLE_FACILITIES,
        "org_walmart": WALMART_FACILITIES,
        "org_pfizer": PFIZER_FACILITIES,
    }
    for org_id, fac_list in org_facility_map.items():
        for fac in fac_list:
            facilities.append({
                "id": fac["id"],
                "org_id": org_id,
                "name": fac["name"],
                "facility_type": fac["type"],
                "lat": fac["lat"],
                "lng": fac["lng"],
                "city": fac["name"].split("(")[0].strip() if "(" in fac["name"] else fac["name"],
                "country": "",
                "capacity": random.randint(5000, 50000),
                "current_utilization": round(random.uniform(0.4, 0.85), 2),
            })

    # Shipments
    shipments = []
    shipment_defs = [
        ("org_apple", APPLE_SHIPMENTS),
        ("org_walmart", WALMART_SHIPMENTS),
        ("org_pfizer", PFIZER_SHIPMENTS),
    ]
    for org_id, defs in shipment_defs:
        for s_def in defs:
            origin_fac = fac_lookup.get(s_def["origin"], {})
            dest_fac = fac_lookup.get(s_def["destination"], {})
            lane = SHIPPING_LANES.get(s_def.get("lane", ""), None)
            waypoints = [(origin_fac.get("lat", 0), origin_fac.get("lng", 0))]
            if lane:
                waypoints = list(lane.waypoints)
            # Override first/last to match actual facility coords
            waypoints[0] = (origin_fac.get("lat", 0), origin_fac.get("lng", 0))
            waypoints[-1] = (dest_fac.get("lat", 0), dest_fac.get("lng", 0))

            progress = round(random.uniform(0.05, 0.85), 3)
            cur_lat, cur_lng = _interpolate_position(waypoints, progress)

            # Departure time: somewhere in last few days
            hours_total = lane.avg_time_hours if lane else random.randint(6, 48)
            hours_elapsed = progress * hours_total
            departure = _now - timedelta(hours=hours_elapsed)
            eta = departure + timedelta(hours=hours_total)

            # Some shipments are delayed
            delay_hours = 0.0
            status = "in_transit"
            risk_score = random.uniform(5, 30)
            if random.random() < 0.2:
                delay_hours = random.uniform(4, 48)
                status = "delayed"
                risk_score = random.uniform(40, 75)
                eta += timedelta(hours=delay_hours)

            shipments.append({
                "id": _uid(),
                "org_id": org_id,
                "origin_facility_id": s_def["origin"],
                "destination_facility_id": s_def["destination"],
                "cargo_type": s_def["cargo_type"],
                "cargo_description": s_def["cargo_description"],
                "weight_kg": s_def["weight_kg"],
                "value_usd": s_def["value_usd"],
                "status": status,
                "transport_mode": s_def["transport_mode"],
                "current_lat": round(cur_lat, 4),
                "current_lng": round(cur_lng, 4),
                "progress": progress,
                "route_waypoints": [[lat, lng] for lat, lng in waypoints],
                "departure_time": departure,
                "eta": eta,
                "delay_hours": round(delay_hours, 1),
                "risk_score": round(risk_score, 1),
                "origin_lat": origin_fac.get("lat"),
                "origin_lng": origin_fac.get("lng"),
                "origin_name": origin_fac.get("name", ""),
                "dest_lat": dest_fac.get("lat"),
                "dest_lng": dest_fac.get("lng"),
                "dest_name": dest_fac.get("name", ""),
            })

    # Inventory
    inventory = _generate_inventory()

    # Contracts
    contracts = []
    for c in CONTRACTS:
        contracts.append({"id": _uid(), **c})

    # Disruptions
    disruptions = []
    for d in INITIAL_DISRUPTIONS:
        disruptions.append({
            "id": _uid(),
            "start_time": _now - timedelta(hours=random.randint(2, 24)),
            **d,
        })

    return {
        "organizations": ORGANIZATIONS,
        "facilities": facilities,
        "shipments": shipments,
        "inventory": inventory,
        "contracts": contracts,
        "disruptions": disruptions,
    }

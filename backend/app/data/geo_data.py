"""
Canonical geographic data for the supply chain network.
Major global ports, airports, and key shipping lane waypoints with real coordinates.
"""

from dataclasses import dataclass, field


@dataclass
class Port:
    id: str
    name: str
    lat: float
    lng: float
    country: str
    region: str
    port_type: str  # "seaport" | "airport" | "inland"
    capacity_teu: int = 0  # annual TEU capacity (seaports)
    congestion: float = 0.3  # 0.0 - 1.0 baseline


@dataclass
class ShippingLane:
    id: str
    name: str
    waypoints: list  # list of (lat, lng) tuples
    distance_km: float
    avg_time_hours: float
    transport_mode: str  # "sea" | "air"
    risk_baseline: float = 0.1  # 0.0 - 1.0
    chokepoint: str | None = None  # if route passes through a chokepoint


# ──────────────────────────────────────────────
# MAJOR GLOBAL SEAPORTS
# ──────────────────────────────────────────────

PORTS: dict[str, Port] = {
    # ─── East Asia ───
    "shenzhen": Port("shenzhen", "Shenzhen (Yantian)", 22.5431, 114.0579, "China", "east_asia", "seaport", 30_000_000, 0.45),
    "shanghai": Port("shanghai", "Shanghai (Yangshan)", 30.6302, 122.0850, "China", "east_asia", "seaport", 47_000_000, 0.50),
    "ningbo": Port("ningbo", "Ningbo-Zhoushan", 29.8683, 121.5440, "China", "east_asia", "seaport", 33_000_000, 0.40),
    "guangzhou": Port("guangzhou", "Guangzhou (Nansha)", 22.6273, 113.5921, "China", "east_asia", "seaport", 24_000_000, 0.35),
    "qingdao": Port("qingdao", "Qingdao", 36.0671, 120.3826, "China", "east_asia", "seaport", 23_000_000, 0.30),
    "busan": Port("busan", "Busan", 35.0796, 129.0756, "South Korea", "east_asia", "seaport", 22_000_000, 0.30),
    "kaohsiung": Port("kaohsiung", "Kaohsiung", 22.6155, 120.2864, "Taiwan", "east_asia", "seaport", 10_000_000, 0.25),
    "tokyo": Port("tokyo", "Tokyo Bay", 35.6432, 139.7804, "Japan", "east_asia", "seaport", 5_000_000, 0.25),
    "kobe": Port("kobe", "Kobe", 34.6841, 135.1956, "Japan", "east_asia", "seaport", 3_000_000, 0.20),

    # ─── Southeast Asia ───
    "singapore": Port("singapore", "Port of Singapore", 1.2655, 103.8224, "Singapore", "southeast_asia", "seaport", 37_000_000, 0.40),
    "port_klang": Port("port_klang", "Port Klang", 3.0006, 101.3933, "Malaysia", "southeast_asia", "seaport", 14_000_000, 0.30),
    "laem_chabang": Port("laem_chabang", "Laem Chabang", 13.0843, 100.8828, "Thailand", "southeast_asia", "seaport", 8_000_000, 0.25),
    "ho_chi_minh": Port("ho_chi_minh", "Ho Chi Minh (Cai Mep)", 10.5057, 107.0136, "Vietnam", "southeast_asia", "seaport", 8_000_000, 0.30),
    "tanjung_pelepas": Port("tanjung_pelepas", "Tanjung Pelepas", 1.3631, 103.5506, "Malaysia", "southeast_asia", "seaport", 11_000_000, 0.25),
    "manila": Port("manila", "Manila (MICT)", 14.5905, 120.9527, "Philippines", "southeast_asia", "seaport", 5_000_000, 0.35),
    "chittagong": Port("chittagong", "Chittagong", 22.3475, 91.8123, "Bangladesh", "southeast_asia", "seaport", 3_500_000, 0.50),

    # ─── South Asia & Middle East ───
    "colombo": Port("colombo", "Colombo", 6.9497, 79.8428, "Sri Lanka", "south_asia", "seaport", 7_000_000, 0.30),
    "nhava_sheva": Port("nhava_sheva", "Nhava Sheva (JNPT)", 18.9506, 72.9328, "India", "south_asia", "seaport", 6_000_000, 0.35),
    "jeddah": Port("jeddah", "Jeddah Islamic Port", 21.4858, 39.1925, "Saudi Arabia", "middle_east", "seaport", 5_000_000, 0.25),
    "jebel_ali": Port("jebel_ali", "Jebel Ali (Dubai)", 25.0064, 55.0642, "UAE", "middle_east", "seaport", 15_000_000, 0.30),
    "salalah": Port("salalah", "Salalah", 16.9476, 54.0046, "Oman", "middle_east", "seaport", 4_000_000, 0.20),

    # ─── Africa ───
    "port_said": Port("port_said", "Port Said (Suez N)", 31.2653, 32.3019, "Egypt", "africa", "seaport", 4_000_000, 0.40),
    "suez_south": Port("suez_south", "Suez (Suez S)", 29.9668, 32.5498, "Egypt", "africa", "seaport", 3_000_000, 0.40),
    "durban": Port("durban", "Durban", -29.8587, 31.0218, "South Africa", "africa", "seaport", 3_000_000, 0.30),
    "cape_town": Port("cape_town", "Cape Town", -33.9249, 18.4241, "South Africa", "africa", "seaport", 1_000_000, 0.20),
    "djibouti": Port("djibouti", "Djibouti", 11.5886, 43.1456, "Djibouti", "africa", "seaport", 1_500_000, 0.25),
    "mombasa": Port("mombasa", "Mombasa", -4.0435, 39.6682, "Kenya", "africa", "seaport", 1_500_000, 0.30),

    # ─── Europe ───
    "rotterdam": Port("rotterdam", "Rotterdam (Europoort)", 51.9066, 4.4883, "Netherlands", "europe", "seaport", 15_000_000, 0.35),
    "antwerp": Port("antwerp", "Antwerp", 51.2320, 4.3929, "Belgium", "europe", "seaport", 14_000_000, 0.35),
    "hamburg": Port("hamburg", "Hamburg", 53.5338, 9.9654, "Germany", "europe", "seaport", 9_000_000, 0.30),
    "piraeus": Port("piraeus", "Piraeus", 37.9475, 23.6376, "Greece", "europe", "seaport", 6_000_000, 0.30),
    "felixstowe": Port("felixstowe", "Felixstowe", 51.9536, 1.3510, "UK", "europe", "seaport", 4_000_000, 0.25),
    "algeciras": Port("algeciras", "Algeciras", 36.1272, -5.4436, "Spain", "europe", "seaport", 5_000_000, 0.25),
    "gioia_tauro": Port("gioia_tauro", "Gioia Tauro", 38.4305, 15.9010, "Italy", "europe", "seaport", 3_500_000, 0.20),
    "le_havre": Port("le_havre", "Le Havre", 49.4938, 0.1077, "France", "europe", "seaport", 3_000_000, 0.25),

    # ─── Americas ───
    "los_angeles": Port("los_angeles", "Los Angeles / Long Beach", 33.7395, -118.2610, "USA", "north_america", "seaport", 20_000_000, 0.40),
    "savannah": Port("savannah", "Savannah (GPA)", 32.0809, -81.0912, "USA", "north_america", "seaport", 6_000_000, 0.30),
    "new_york": Port("new_york", "New York / Newark", 40.6699, -74.1443, "USA", "north_america", "seaport", 9_000_000, 0.35),
    "houston": Port("houston", "Houston", 29.7263, -95.2692, "USA", "north_america", "seaport", 4_000_000, 0.25),
    "charleston": Port("charleston", "Charleston", 32.7833, -79.9246, "USA", "north_america", "seaport", 3_000_000, 0.25),
    "seattle": Port("seattle", "Seattle / Tacoma", 47.5803, -122.3467, "USA", "north_america", "seaport", 4_000_000, 0.25),
    "vancouver": Port("vancouver", "Vancouver", 49.2906, -123.1200, "Canada", "north_america", "seaport", 3_500_000, 0.20),
    "colon": Port("colon", "Colón (Panama)", 9.3547, -79.9018, "Panama", "central_america", "seaport", 5_000_000, 0.30),
    "balboa": Port("balboa", "Balboa (Panama)", 8.9510, -79.5649, "Panama", "central_america", "seaport", 4_000_000, 0.30),
    "santos": Port("santos", "Santos", -23.9537, -46.3346, "Brazil", "south_america", "seaport", 4_500_000, 0.30),
}

# ──────────────────────────────────────────────
# MAJOR AIRPORTS (for air cargo)
# ──────────────────────────────────────────────

AIRPORTS: dict[str, Port] = {
    "pvg": Port("pvg", "Shanghai Pudong (PVG)", 31.1443, 121.8083, "China", "east_asia", "airport"),
    "hkg": Port("hkg", "Hong Kong (HKG)", 22.3080, 113.9185, "China", "east_asia", "airport"),
    "tpe": Port("tpe", "Taipei Taoyuan (TPE)", 25.0797, 121.2342, "Taiwan", "east_asia", "airport"),
    "icn": Port("icn", "Incheon (ICN)", 37.4602, 126.4407, "South Korea", "east_asia", "airport"),
    "nrt": Port("nrt", "Narita (NRT)", 35.7647, 140.3864, "Japan", "east_asia", "airport"),
    "sin": Port("sin", "Changi (SIN)", 1.3644, 103.9915, "Singapore", "southeast_asia", "airport"),
    "fra": Port("fra", "Frankfurt (FRA)", 50.0379, 8.5622, "Germany", "europe", "airport"),
    "ams": Port("ams", "Schiphol (AMS)", 52.3105, 4.7683, "Netherlands", "europe", "airport"),
    "lhr": Port("lhr", "Heathrow (LHR)", 51.4700, -0.4543, "UK", "europe", "airport"),
    "cdg": Port("cdg", "Charles de Gaulle (CDG)", 49.0097, 2.5479, "France", "europe", "airport"),
    "bru": Port("bru", "Brussels (BRU)", 50.9014, 4.4844, "Belgium", "europe", "airport"),
    "jfk": Port("jfk", "JFK (New York)", 40.6413, -73.7781, "USA", "north_america", "airport"),
    "ord": Port("ord", "O'Hare (ORD)", 41.9742, -87.9073, "USA", "north_america", "airport"),
    "lax": Port("lax", "LAX (Los Angeles)", 33.9425, -118.4081, "USA", "north_america", "airport"),
    "mem": Port("mem", "Memphis (MEM)", 35.0424, -89.9767, "USA", "north_america", "airport"),
    "dxb": Port("dxb", "Dubai (DXB)", 25.2532, 55.3657, "UAE", "middle_east", "airport"),
    "doh": Port("doh", "Doha (DOH)", 25.2611, 51.5653, "Qatar", "middle_east", "airport"),
    "anc": Port("anc", "Anchorage (ANC)", 61.1743, -149.9963, "USA", "north_america", "airport"),
    "sfo": Port("sfo", "SFO (San Francisco)", 37.6213, -122.3790, "USA", "north_america", "airport"),
    "aus": Port("aus", "Austin (AUS)", 30.1975, -97.6664, "USA", "north_america", "airport"),
}


# ──────────────────────────────────────────────
# KEY CHOKEPOINTS (used for disruption scenarios)
# ──────────────────────────────────────────────

CHOKEPOINTS = {
    "suez_canal": {
        "name": "Suez Canal",
        "lat": 30.4300,
        "lng": 32.3440,
        "description": "Connects Mediterranean to Red Sea; ~12% of global trade",
        "risk_factor": 0.35,
    },
    "panama_canal": {
        "name": "Panama Canal",
        "lat": 9.1000,
        "lng": -79.7000,
        "description": "Connects Atlantic and Pacific; ~6% of global trade",
        "risk_factor": 0.25,
    },
    "strait_of_malacca": {
        "name": "Strait of Malacca",
        "lat": 2.5000,
        "lng": 101.2000,
        "description": "Between Malay Peninsula and Sumatra; ~25% of global trade",
        "risk_factor": 0.20,
    },
    "strait_of_hormuz": {
        "name": "Strait of Hormuz",
        "lat": 26.5667,
        "lng": 56.2500,
        "description": "Entrance to Persian Gulf; ~20% of global oil",
        "risk_factor": 0.30,
    },
    "bab_el_mandeb": {
        "name": "Bab el-Mandeb",
        "lat": 12.5833,
        "lng": 43.3333,
        "description": "Between Yemen and Djibouti; gateway to Suez Canal",
        "risk_factor": 0.40,
    },
    "cape_of_good_hope": {
        "name": "Cape of Good Hope",
        "lat": -34.3568,
        "lng": 18.4740,
        "description": "Southern tip of Africa; alternative to Suez Canal (+7-10 days)",
        "risk_factor": 0.15,
    },
    "taiwan_strait": {
        "name": "Taiwan Strait",
        "lat": 24.0000,
        "lng": 119.5000,
        "description": "Between Taiwan and mainland China; critical chip supply route",
        "risk_factor": 0.30,
    },
    "south_china_sea": {
        "name": "South China Sea",
        "lat": 14.0000,
        "lng": 114.0000,
        "description": "Major shipping area; territorial disputes; ~$3.4T in trade",
        "risk_factor": 0.25,
    },
}


# ──────────────────────────────────────────────
# MAJOR SHIPPING LANES (with waypoints)
# ──────────────────────────────────────────────

SHIPPING_LANES: dict[str, ShippingLane] = {
    # ─── Trans-Pacific ───
    "shenzhen_to_la": ShippingLane(
        "shenzhen_to_la", "Shenzhen → Los Angeles (Trans-Pacific)",
        [(22.54, 114.06), (21.00, 118.00), (20.00, 130.00), (22.00, 145.00),
         (28.00, 160.00), (32.00, 175.00), (33.00, -170.00), (33.50, -155.00),
         (33.50, -140.00), (33.60, -125.00), (33.74, -118.26)],
        11500, 336, "sea", 0.15, "south_china_sea"
    ),
    "shanghai_to_la": ShippingLane(
        "shanghai_to_la", "Shanghai → Los Angeles (Trans-Pacific)",
        [(30.63, 122.09), (30.00, 130.00), (32.00, 145.00),
         (35.00, 160.00), (35.00, 175.00), (35.00, -170.00),
         (34.50, -155.00), (34.00, -140.00), (33.80, -125.00), (33.74, -118.26)],
        10700, 312, "sea", 0.15
    ),
    "kaohsiung_to_shenzhen": ShippingLane(
        "kaohsiung_to_shenzhen", "Kaohsiung → Shenzhen (Short Sea)",
        [(22.62, 120.29), (22.00, 118.00), (22.54, 114.06)],
        680, 28, "sea", 0.20, "taiwan_strait"
    ),
    "ho_chi_minh_to_la": ShippingLane(
        "ho_chi_minh_to_la", "Ho Chi Minh → Los Angeles (Pacific)",
        [(10.51, 107.01), (8.00, 112.00), (5.00, 118.00), (10.00, 130.00),
         (18.00, 145.00), (25.00, 160.00), (30.00, 175.00), (32.00, -170.00),
         (33.00, -155.00), (33.50, -140.00), (33.60, -125.00), (33.74, -118.26)],
        12500, 384, "sea", 0.15, "south_china_sea"
    ),

    # ─── Asia → Europe via Suez ───
    "shenzhen_to_rotterdam_suez": ShippingLane(
        "shenzhen_to_rotterdam_suez", "Shenzhen → Rotterdam (via Suez)",
        [(22.54, 114.06), (18.00, 110.00), (8.00, 105.00), (2.50, 101.20),
         (1.27, 103.82), (-2.00, 97.00), (-5.00, 80.00), (5.00, 65.00),
         (12.58, 43.33), (15.00, 42.00), (29.97, 32.55), (31.27, 32.30),
         (35.00, 24.00), (36.13, -5.44), (43.00, -9.00), (48.00, -5.00),
         (51.91, 4.49)],
        19000, 576, "sea", 0.25, "suez_canal"
    ),
    "chittagong_to_savannah_suez": ShippingLane(
        "chittagong_to_savannah_suez", "Chittagong → Savannah (via Suez)",
        [(22.35, 91.81), (15.00, 80.00), (8.00, 70.00), (12.58, 43.33),
         (15.00, 42.00), (29.97, 32.55), (31.27, 32.30), (35.50, 24.00),
         (36.13, -5.44), (36.00, -10.00), (35.00, -30.00), (33.00, -50.00),
         (32.08, -81.09)],
        18200, 528, "sea", 0.30, "suez_canal"
    ),

    # ─── Alternative Cape of Good Hope routes ───
    "shenzhen_to_rotterdam_cape": ShippingLane(
        "shenzhen_to_rotterdam_cape", "Shenzhen → Rotterdam (via Cape)",
        [(22.54, 114.06), (10.00, 105.00), (1.27, 103.82), (-5.00, 80.00),
         (-15.00, 60.00), (-25.00, 45.00), (-33.92, 18.42), (-30.00, 5.00),
         (-10.00, -5.00), (10.00, -15.00), (36.13, -5.44), (43.00, -9.00),
         (48.00, -5.00), (51.91, 4.49)],
        25000, 768, "sea", 0.15, "cape_of_good_hope"
    ),
    "chittagong_to_savannah_cape": ShippingLane(
        "chittagong_to_savannah_cape", "Chittagong → Savannah (via Cape)",
        [(22.35, 91.81), (12.00, 80.00), (-5.00, 60.00), (-20.00, 45.00),
         (-33.92, 18.42), (-30.00, 0.00), (-15.00, -20.00), (0.00, -35.00),
         (15.00, -55.00), (25.00, -70.00), (30.00, -78.00), (32.08, -81.09)],
        24000, 720, "sea", 0.12, "cape_of_good_hope"
    ),

    # ─── Panama Canal route: LA → Savannah via Panama ───
    "la_to_savannah_panama": ShippingLane(
        "la_to_savannah_panama", "Los Angeles → Savannah (via Panama Canal)",
        [(33.74, -118.26), (28.00, -115.00), (20.00, -108.00), (15.00, -98.00),
         (9.10, -79.70), (9.35, -79.90), (8.95, -79.56),  # Panama Canal
         (12.00, -78.00), (18.00, -75.00), (25.00, -78.00), (30.00, -80.00),
         (32.08, -81.09)],
        8500, 288, "sea", 0.20, "panama_canal"
    ),

    # ─── Strait of Hormuz: Jebel Ali → Rotterdam via Suez ───
    "jebel_ali_to_rotterdam": ShippingLane(
        "jebel_ali_to_rotterdam", "Jebel Ali → Rotterdam (via Hormuz & Suez)",
        [(25.01, 55.06), (26.57, 56.25),  # Strait of Hormuz
         (23.00, 52.00), (18.00, 48.00), (12.58, 43.33),  # Bab el-Mandeb
         (15.00, 42.00), (29.97, 32.55), (31.27, 32.30),  # Suez Canal
         (35.50, 24.00), (36.13, -5.44), (43.00, -9.00), (48.00, -5.00),
         (51.91, 4.49)],
        12000, 408, "sea", 0.30, "strait_of_hormuz"
    ),

    # ─── Arabian Sea: Nhava Sheva → Jebel Ali ───
    "nhava_sheva_to_jebel_ali": ShippingLane(
        "nhava_sheva_to_jebel_ali", "Nhava Sheva → Jebel Ali (Arabian Sea)",
        [(18.95, 72.93), (18.00, 68.00), (20.00, 62.00),
         (23.00, 58.00), (25.01, 55.06)],
        1800, 72, "sea", 0.15
    ),

    # ─── Bay of Bengal: Chittagong → Colombo ───
    "chittagong_to_colombo": ShippingLane(
        "chittagong_to_colombo", "Chittagong → Colombo (Bay of Bengal)",
        [(22.35, 91.81), (18.00, 88.00), (14.00, 84.00),
         (10.00, 82.00), (6.95, 79.84)],
        2200, 96, "sea", 0.15
    ),

    # ─── Mediterranean: Piraeus → Algeciras ───
    "piraeus_to_algeciras": ShippingLane(
        "piraeus_to_algeciras", "Piraeus → Algeciras (Mediterranean Sea)",
        [(37.95, 23.64), (36.50, 18.00), (36.00, 12.00),
         (37.00, 5.00), (36.00, 0.00), (36.13, -5.44)],
        3200, 120, "sea", 0.12
    ),

    # ─── North Atlantic: Rotterdam → New York ───
    "rotterdam_to_new_york": ShippingLane(
        "rotterdam_to_new_york", "Rotterdam → New York (North Atlantic)",
        [(51.91, 4.49), (52.00, -2.00), (53.00, -10.00),
         (52.00, -20.00), (50.00, -35.00), (45.00, -50.00),
         (42.00, -65.00), (40.67, -74.14)],
        6200, 192, "sea", 0.15
    ),

    # ─── North Pacific: Busan → Seattle ───
    "busan_to_seattle": ShippingLane(
        "busan_to_seattle", "Busan → Seattle (North Pacific)",
        [(35.08, 129.08), (37.00, 140.00), (40.00, 155.00),
         (45.00, 170.00), (48.00, -175.00), (50.00, -160.00),
         (50.00, -145.00), (49.00, -130.00), (47.58, -122.35)],
        8500, 264, "sea", 0.12
    ),

    # ─── Indian Ocean: Singapore → Durban ───
    "singapore_to_durban": ShippingLane(
        "singapore_to_durban", "Singapore → Durban (Indian Ocean)",
        [(1.27, 103.82), (-3.00, 95.00), (-8.00, 80.00),
         (-15.00, 65.00), (-22.00, 50.00), (-28.00, 38.00),
         (-29.86, 31.02)],
        8800, 312, "sea", 0.15
    ),

    # ─── Strait of Malacca: Ho Chi Minh → Nhava Sheva (via Malacca & Indian Ocean) ───
    "hcmc_to_nhava_sheva": ShippingLane(
        "hcmc_to_nhava_sheva", "Ho Chi Minh → Nhava Sheva (via Malacca)",
        [(10.51, 107.01), (5.00, 104.00), (2.50, 101.20),  # Strait of Malacca
         (1.27, 103.82), (-2.00, 95.00), (2.00, 80.00),
         (10.00, 75.00), (18.95, 72.93)],
        5200, 192, "sea", 0.18, "strait_of_malacca"
    ),

    # ─── South China Sea: Shenzhen → Singapore ───
    "shenzhen_to_singapore": ShippingLane(
        "shenzhen_to_singapore", "Shenzhen → Singapore (South China Sea)",
        [(22.54, 114.06), (18.00, 112.00), (14.00, 112.00),
         (10.00, 110.00), (5.00, 106.00), (2.50, 104.00),
         (1.27, 103.82)],
        2600, 96, "sea", 0.20, "south_china_sea"
    ),

    # ─── Cape of Good Hope: Jebel Ali → Savannah (avoiding Suez) ───
    "jebel_ali_to_savannah_cape": ShippingLane(
        "jebel_ali_to_savannah_cape", "Jebel Ali → Savannah (via Cape of Good Hope)",
        [(25.01, 55.06), (20.00, 50.00), (10.00, 45.00),
         (-5.00, 40.00), (-20.00, 35.00), (-33.92, 18.42),  # Cape
         (-30.00, 0.00), (-15.00, -20.00), (0.00, -35.00),
         (15.00, -55.00), (25.00, -70.00), (32.08, -81.09)],
        21000, 648, "sea", 0.12, "cape_of_good_hope"
    ),
    "shenzhen_to_lax_air": ShippingLane(
        "shenzhen_to_lax_air", "Shenzhen → LAX (Air Freight)",
        [(22.54, 114.06), (35.00, 140.00), (50.00, 170.00),
         (55.00, -170.00), (50.00, -150.00), (40.00, -130.00), (33.94, -118.41)],
        12000, 14, "air", 0.08
    ),
    "pvg_to_lax_air": ShippingLane(
        "pvg_to_lax_air", "Shanghai PVG → LAX (Air via Anchorage)",
        [(31.14, 121.81), (40.00, 135.00), (50.00, 155.00),
         (61.17, -149.99), (50.00, -135.00), (40.00, -125.00), (33.94, -118.41)],
        11000, 13, "air", 0.08
    ),
    "puurs_to_jfk_air": ShippingLane(
        "puurs_to_jfk_air", "Brussels → JFK (Air, Cold Chain)",
        [(50.90, 4.48), (52.00, -10.00), (52.00, -30.00),
         (48.00, -50.00), (42.00, -65.00), (40.64, -73.78)],
        6000, 8, "air", 0.05
    ),
    "puurs_to_sin_air": ShippingLane(
        "puurs_to_sin_air", "Brussels → Singapore (Air, Cold Chain)",
        [(50.90, 4.48), (45.00, 25.00), (35.00, 55.00),
         (25.00, 75.00), (10.00, 95.00), (1.36, 103.99)],
        10500, 12, "air", 0.06
    ),
    "cork_to_jfk_air": ShippingLane(
        "cork_to_jfk_air", "Cork → JFK (Air Freight)",
        [(51.84, -8.49), (53.00, -20.00), (52.00, -40.00),
         (46.00, -60.00), (40.64, -73.78)],
        5100, 7, "air", 0.05
    ),
    "puurs_to_fra_air": ShippingLane(
        "puurs_to_fra_air", "Brussels → Frankfurt (Short Air)",
        [(50.90, 4.48), (50.50, 6.50), (50.04, 8.56)],
        310, 1, "air", 0.02
    ),
    "kalamazoo_to_mem_air": ShippingLane(
        "kalamazoo_to_mem_air", "Kalamazoo → Memphis (Air, Cold Chain)",
        [(42.29, -85.59), (39.00, -86.50), (37.00, -88.00), (35.04, -89.98)],
        800, 2, "air", 0.03
    ),
}


# ──────────────────────────────────────────────
# ORG-SPECIFIC FACILITY DEFINITIONS
# ──────────────────────────────────────────────

APPLE_FACILITIES = [
    {"id": "apple_foxconn_shenzhen", "name": "Foxconn Shenzhen", "type": "factory", "lat": 22.6431, "lng": 114.0230, "products": ["iPhone 16", "iPad Pro"]},
    {"id": "apple_foxconn_zhengzhou", "name": "Foxconn Zhengzhou", "type": "factory", "lat": 34.7466, "lng": 113.6254, "products": ["iPhone 16", "AirPods"]},
    {"id": "apple_tsmc_taiwan", "name": "TSMC Fab (Hsinchu)", "type": "factory", "lat": 24.7740, "lng": 121.0148, "products": ["A18 Pro Chip", "M4 Chip"]},
    {"id": "apple_wh_shanghai", "name": "Apple Warehouse Shanghai", "type": "warehouse", "lat": 31.2304, "lng": 121.4737},
    {"id": "apple_wh_cork", "name": "Apple Cork (EU Hub)", "type": "warehouse", "lat": 51.8969, "lng": -8.4863},
    {"id": "apple_wh_austin", "name": "Apple Austin (US Hub)", "type": "warehouse", "lat": 30.2672, "lng": -97.7431},
    {"id": "apple_dc_la", "name": "Apple DC Los Angeles", "type": "distribution_center", "lat": 33.9850, "lng": -118.4695},
    {"id": "apple_dc_newark", "name": "Apple DC Newark", "type": "distribution_center", "lat": 40.7357, "lng": -74.1724},
]

WALMART_FACILITIES = [
    {"id": "walmart_factory_bangladesh", "name": "Textile Factory Chittagong", "type": "factory", "lat": 22.3569, "lng": 91.7832, "products": ["Clothing", "Textiles"]},
    {"id": "walmart_factory_vietnam", "name": "Goods Factory HCMC", "type": "factory", "lat": 10.8231, "lng": 106.6297, "products": ["Home Goods", "Furniture"]},
    {"id": "walmart_factory_shenzhen", "name": "Electronics Factory Shenzhen", "type": "factory", "lat": 22.5200, "lng": 114.0600, "products": ["Electronics", "Appliances"]},
    {"id": "walmart_dc_bentonville", "name": "Walmart HQ DC Bentonville", "type": "distribution_center", "lat": 36.3729, "lng": -94.2088},
    {"id": "walmart_dc_houston", "name": "Walmart DC Houston", "type": "distribution_center", "lat": 29.7604, "lng": -95.3698},
    {"id": "walmart_dc_savannah", "name": "Walmart DC Savannah", "type": "distribution_center", "lat": 32.0809, "lng": -81.0912},
    {"id": "walmart_wh_la", "name": "Walmart Warehouse LA", "type": "warehouse", "lat": 33.9416, "lng": -118.4085},
    {"id": "walmart_port_savannah", "name": "Walmart Port Agent Savannah", "type": "warehouse", "lat": 32.1274, "lng": -81.1523},
]

PFIZER_FACILITIES = [
    {"id": "pfizer_factory_puurs", "name": "Pfizer Puurs (Belgium)", "type": "factory", "lat": 51.0860, "lng": 4.2910, "products": ["COVID Vaccine", "Paxlovid"]},
    {"id": "pfizer_factory_kalamazoo", "name": "Pfizer Kalamazoo (MI)", "type": "factory", "lat": 42.2917, "lng": -85.5872, "products": ["Eliquis", "Paxlovid"]},
    {"id": "pfizer_factory_mcpherson", "name": "Pfizer McPherson (KS)", "type": "factory", "lat": 38.3709, "lng": -97.6642, "products": ["Eliquis", "Lipitor Generic"]},
    {"id": "pfizer_cold_jfk", "name": "Pfizer Cold Hub JFK", "type": "cold_storage", "lat": 40.6413, "lng": -73.7781},
    {"id": "pfizer_cold_frankfurt", "name": "Pfizer Cold Hub Frankfurt", "type": "cold_storage", "lat": 50.1109, "lng": 8.6821},
    {"id": "pfizer_cold_singapore", "name": "Pfizer Cold Hub Singapore", "type": "cold_storage", "lat": 1.3521, "lng": 103.8198},
    {"id": "pfizer_wh_kalamazoo", "name": "Pfizer Warehouse Kalamazoo", "type": "warehouse", "lat": 42.2917, "lng": -85.5850},
    {"id": "pfizer_dc_memphis", "name": "Pfizer DC Memphis (FedEx)", "type": "distribution_center", "lat": 35.0424, "lng": -89.9767},
]

ALL_ORG_FACILITIES = {
    "apple": APPLE_FACILITIES,
    "walmart": WALMART_FACILITIES,
    "pfizer": PFIZER_FACILITIES,
}


# ──────────────────────────────────────────────
# HELPER: combine all ports + airports
# ──────────────────────────────────────────────

def get_all_nodes() -> dict[str, Port]:
    """Return all ports and airports as a single dict."""
    return {**PORTS, **AIRPORTS}


def get_port_by_nearest(lat: float, lng: float) -> Port | None:
    """Find the nearest port/airport to a given lat/lng."""
    best = None
    best_dist = float("inf")
    for p in get_all_nodes().values():
        d = (p.lat - lat) ** 2 + (p.lng - lng) ** 2
        if d < best_dist:
            best_dist = d
            best = p
    return best

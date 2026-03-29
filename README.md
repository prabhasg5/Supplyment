# 🌍 Supplyment — Predictive Supply Chain Routing with AI Agents

A real-time, AI-powered supply chain intelligence platform featuring a stunning 3D globe visualization, multi-agent AI debate system, and Digital Twin what-if simulation.

![Globe View](https://img.shields.io/badge/Globe.gl-3D%20Visualization-00f0ff?style=flat-square) ![AI Agents](https://img.shields.io/badge/Groq%20Llama-AI%20Agents-a855f7?style=flat-square) ![Neo4j](https://img.shields.io/badge/Neo4j-Graph%20Routes-22c55e?style=flat-square) ![Real-time](https://img.shields.io/badge/WebSocket-Real--time-3b82f6?style=flat-square)

## ✨ Key Features

### 🌐 Globe.gl Hero View
- Photorealistic 3D night-Earth globe with animated shipping arcs
- Color-coded by organization (Apple 🔵, Walmart 🟢, Pfizer 🟣)
- Pulsing red disruption rings at incident locations
- Click-to-zoom → transitions to Mapbox detail view

### 🤖 AI Agent Debate System (Groq + Llama 3.3 70B)
- **4 Specialized Agents** analyze disruptions in parallel:
  - 📰 News Analyst — trade policy, sanctions, economic events
  - 🌊 Weather Analyst — storms, sea conditions, meteorology
  - 🌐 Geopolitical Analyst — conflict zones, territorial disputes
  - 🚢 Port & Traffic Analyst — congestion, canal delays, capacity
- **⚖️ Moderator Agent** synthesizes all analyses into a final verdict with explainable reasoning
- Agents cite evidence, provide confidence scores, and make specific recommendations

### 🔮 Digital Twin What-If Mode
- Toggle to simulation mode with visual distinction
- 5 preset scenarios: Suez Canal Blocked, Taiwan Crisis, Pandemic, Trade War, Red Sea Escalation
- AI agents debate each scenario's cascading impact in real-time

### 📊 Real-Time Simulation Engine
- Shipments move along actual shipping lanes every 5 seconds
- Scripted disruption events trigger at simulation milestones
- Auto-triggers AI agent analysis when new disruptions appear
- WebSocket broadcasts all updates to connected clients

### 📦 Content-Aware Supply Chains
| Organization | Industry | Key Routes | Products |
|---|---|---|---|
| **Apple** | Electronics | TSMC Taiwan → Foxconn Shenzhen → LA/Cork | iPhone 16, MacBook Pro, A18/M4 Chips |
| **Walmart** | Retail | Bangladesh → Savannah, Vietnam → LA | Clothing, Furniture, Electronics |
| **Pfizer** | Pharma | Puurs Belgium → JFK/Singapore (cold chain) | COVID Vaccine, Paxlovid, Eliquis |

## 🏗️ Architecture

```
Frontend (Next.js 14 + TypeScript)              Backend (Python FastAPI)
├── Globe.gl 3D Visualization                   ├── REST + WebSocket APIs
├── Mapbox GL Detail View                       ├── AI Agent Orchestrator (Groq)
├── Agent Debate Sidebar                        │   ├── News/Weather/Geo/Traffic Agents
├── Digital Twin What-If Panel                  │   └── Moderator Agent (Synthesizer)
├── Zustand State + WebSocket Client            ├── Simulation Engine (Event Ticker)
│                                               ├── Synthetic Data Generator
Data Layer                                      │
├── PostgreSQL 16 — shipments, inventory, orgs  │
├── Neo4j 5 — port/route graph (Dijkstra)      │
└── Redis 7 — cache                             │
```

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 18+
- Groq API key (free at [console.groq.com](https://console.groq.com))

### Setup

```bash
# 1. Clone and setup
cd Supplyment
cp .env.example .env
# Edit .env and add your GROQ_API_KEY

# 2. Start all services (PostgreSQL, Neo4j, Redis, Backend)
docker compose up -d

# 3. Start frontend
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — the globe loads with all 3 org supply chains.

The backend auto-seeds PostgreSQL and Neo4j on first startup.

### API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/health` | GET | Health check |
| `/api/data/globe` | GET | All data for globe visualization |
| `/api/data/overview` | GET | Summary statistics |
| `/api/shipments` | GET | All shipments (filter by org_id) |
| `/api/routes/shortest/{from}/{to}` | GET | Dijkstra shortest path (Neo4j) |
| `/api/routes/alternatives/{from}/{to}` | GET | K-shortest alternative routes |
| `/api/disruptions` | GET | Active disruptions |
| `/api/agents/analyze/{disruption_id}` | POST | Run AI agent debate on disruption |
| `/api/whatif/presets` | GET | Available what-if scenarios |
| `/api/whatif/simulate/{scenario_id}` | POST | Run what-if scenario |
| `/simulation/start` | POST | Start simulation engine |
| `/simulation/stop` | POST | Stop simulation engine |
| `ws://localhost:8000/ws/updates` | WS | Real-time updates stream |

## 🗺️ Global Network Data

- **50+ major seaports** with real coordinates and TEU capacity
- **20 international airports** for air cargo
- **8 critical chokepoints** (Suez, Panama, Malacca, Hormuz, Bab el-Mandeb, Cape of Good Hope, Taiwan Strait, South China Sea)
- **17 shipping lanes** with multi-waypoint routing (trans-Pacific, Suez corridor, Cape route, air routes)
- **24 organization-specific facilities** with realistic products and operations

## 🧠 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14, TypeScript, Tailwind CSS, Framer Motion |
| 3D Globe | Globe.gl (vanilla JS, dynamic import) |
| Detail Map | Mapbox GL JS v3.5 |
| State | Zustand |
| Backend | Python 3.11, FastAPI, async/await |
| AI | Groq API + Llama 3.3 70B Versatile (280 tps) |
| Relational DB | PostgreSQL 16 (SQLAlchemy async) |
| Graph DB | Neo4j 5 Community (GDS plugin) |
| Cache | Redis 7 |
| Infra | Docker Compose |

## 📁 Project Structure

```
Supplyment/
├── backend/
│   └── app/
│       ├── agents/          # AI agent framework
│       │   ├── base.py      # BaseAgent + ModeratorAgent
│       │   ├── orchestrator.py
│       │   ├── news_agent.py
│       │   ├── weather_agent.py
│       │   ├── geopolitical_agent.py
│       │   └── traffic_agent.py
│       ├── api/             # REST endpoints
│       ├── data/            # Geo data + generators + seed scripts
│       ├── db/              # PostgreSQL + Neo4j clients
│       ├── models/          # SQLAlchemy + Pydantic models
│       ├── services/        # Simulation engine
│       └── main.py          # FastAPI app + WebSocket
├── frontend/
│   └── src/
│       ├── app/             # Next.js pages
│       ├── components/      # UI components
│       │   ├── globe/       # Globe.gl 3D view
│       │   ├── map/         # Mapbox detail view
│       │   ├── sidebar/     # Agent debate panel
│       │   ├── whatif/      # Digital Twin scenarios
│       │   └── ui/          # TopBar, Dashboard, ModeToggle
│       ├── lib/             # API client, types
│       └── store/           # Zustand state
├── docker-compose.yml
└── .env
```

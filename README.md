# ShelterMind AI

An independent humanitarian shelter **concept planning** workspace designed to help relief teams organize a brief, visualize functional zones, evaluate an explicit cost scenario, and identify what needs human review.

> **Prototype:** Not a structural engineering tool, construction drawing, safety certification, or housing-allocation system. A qualified professional must assess the site and applicable requirements before construction.

## What works today — Phase 1

- Validated planning briefs: location, household size, available area, climate, material inventory, planning preferences and budget.
- A deterministic five-stage workflow returning structured JSON with an explainable trace.
- Conceptual zoning diagram rendered in a responsive browser dashboard.
- Cost calculation based solely on the user's own area and local unit-rate assumptions, with an explicitly illustrative 10% reserve. Rates are never represented as current market prices.
- SQLite persistence, saved plan history and genuine JSON export.
- REST API, input checking, security headers and automated unit/API tests.
- Example mode works offline without a paid API key. The example values are fictional.

**The current version is rule-based, not a live LLM agent.** The future agent will use these tested deterministic tools, rather than asking a language model to invent costs or claim structural safety.

## Quick start

Requires **Node.js 22.13+** (Node 22 LTS recommended). SQLite uses Node's built-in `node:sqlite` API, which may emit an experimental feature warning in Node 22. No external dependencies or API keys are required for this prototype.

```bash
git clone https://github.com/shanusinha26/ShelterMind-AI.git
cd ShelterMind-AI
npm start
```

Open `http://127.0.0.1:5000`. Select **Use example** and generate a concept, or enter your own non-personal planning brief.

```bash
npm test
npm run dev
```

The server binds to localhost intentionally. Plans are stored in `data/plans.sqlite`, which is excluded from Git. `PORT` and `DB_FILE` may be set as environment variables. Do not enter refugee names, identity data or personal household details. This is a single-user local prototype; public deployment is not appropriate until authentication, authorization, monitoring and a privacy review are implemented.

## Architecture

```mermaid
flowchart LR
    Browser[Planning workspace] --> API[Node HTTP REST API]
    API --> Validate[Input validation]
    Validate --> Planner[Rules-based planner]
    Planner --> Cost[Cost tool]
    Planner --> Zoning[Concept zoning tool]
    Planner --> Review[Human review checklist]
    Planner --> DB[(SQLite plan store)]
    DB --> API
    API --> Browser
```

| Layer | Implementation |
| --- | --- |
| Interface | HTML, responsive CSS, JavaScript, Canvas |
| Backend | Modular Node.js HTTP API |
| Planning | Testable pure functions, structured schema, trace |
| Persistence | SQLite with parameterized statements |
| Testing | Node test runner, integration tests, GitHub Actions |

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Service status and active planning mode |
| POST | `/api/plans` | Validate, generate and store a new concept |
| GET | `/api/plans` | Latest 100 saved concept summaries |
| GET | `/api/plans/:id` | Retrieve the full structured plan |

Example request body (fictional data):

```json
{
  "location": "Example field site",
  "household": 5,
  "area": 36,
  "climate": "tropical",
  "materials": ["timber", "bamboo"],
  "preferences": "Separate private and shared spaces",
  "budget": 200000,
  "currency": "INR",
  "unitRate": 4200
}
```

`unitRate` is optional: without it the system makes no monetary estimate. For real field work, all local rates, climate conditions, area assumptions and material suitability require verification. The zoning rectangles are illustrative functional allocations, not scale drawings or room dimensions.

## Placement-focused roadmap

| Stage | Deliverable | Status |
| --- | --- | --- |
| 1 | Tested local full-stack prototype, structured plan objects, SQLite, 2D concept preview | Implemented |
| 2 | Gemini agent orchestration with constrained tool calls, typed schemas, retry limits and audit trace | Planned |
| 3 | Location/weather context with source and freshness, cost catalog with user overrides, evidence-based review flags | Planned |
| 4 | Interactive concept editor and exploratory 3D visualization | Planned |
| 5 | Authentication, scoped user workspaces, dashboard and privacy controls | Planned |
| 6 | End-to-end tests, deployment, monitoring and interview/demo documentation | Planned |

## Interview talking points

- Why deterministic arithmetic and validation are separated from AI-generated narratives.
- How parameterized database queries and strict input schemas reduce risk.
- How the tool trace makes planning assumptions visible instead of pretending an output is verified.
- Why the initial system binds to localhost and avoids collecting personal information.
- How future LLM tools can integrate behind the validated REST boundary.

## Project structure

```text
src/         API, input validation, planner, persistence
public/      Responsive workspace and conceptual zoning diagram
tests/       Unit and HTTP integration tests
.github/     CI workflow
```

The project is an independent implementation inspired by the humanitarian housing-planning use case; no source files or assets were copied from another repository.

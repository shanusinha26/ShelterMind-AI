# ShelterMind AI

An independent humanitarian shelter **concept planning** workspace designed to help relief teams organize a brief, visualize functional zones, evaluate an explicit cost scenario, and identify what needs human review.

> **Prototype:** Not a structural engineering tool, construction drawing, safety certification, or housing-allocation system. A qualified professional must assess the site and applicable requirements before construction.

## What works today — Phase 1 + Phase 2

- Validated planning briefs: location, household size, available area, climate, material inventory, planning preferences and budget.
- A deterministic five-stage workflow returning structured JSON with an explainable trace.
- Conceptual zoning diagram rendered in a responsive browser dashboard.
- Cost calculation based solely on the user's own area and local unit-rate assumptions, with an explicitly illustrative 10% reserve. Rates are never represented as current market prices.
- SQLite persistence, saved plan history and genuine JSON export.
- REST API, input checking, security headers and automated unit/API tests.
- Example mode works offline without a paid API key. The example values are fictional.
- Optional Gemini agent: the model chooses among a strict set of read-only planning tools; the application executes them and supplies their results. The model cannot replace validated cost, zoning or audit data.
- Optional current modeled weather from Open-Meteo, including geocoding, source, model timestamp and retrieval time. Ambiguous locations produce an explicit uncertainty instead of an assumed city.
- Data consistency audit (zone coverage/overlap/area, cost arithmetic, and pending human review), independently of AI output.
- Tool execution timeline with real call, retry, cached-result, rejection and fallback statuses. Model thoughts are not saved or displayed.

**The rules preview remains the default.** With a configured Gemini key, opt into the agent at generation time. The independent tool loop uses typed, no-argument schemas, five model turns, at most ten tool calls, one retry per transient provider request, timeouts and a validated narrative schema; any incomplete or malformed response falls back to the deterministic concept.

## Quick start

Requires **Node.js 22.13+** (Node 22 LTS recommended). SQLite uses Node's built-in `node:sqlite` API, which may emit an experimental feature warning in Node 22. No external dependencies or API keys are required for this prototype.

```bash
git clone https://github.com/shanusinha26/ShelterMind-AI.git
cd ShelterMind-AI
npm start
```

Open `http://127.0.0.1:5000`. Select **Use example** and generate a concept, or enter your own non-personal planning brief.

### Enable the Gemini agent (optional)

1. Get a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).
2. Copy `.env.example` to `.env` in the project root.
3. Set `GEMINI_API_KEY` only in your local `.env`. Never commit it, share it in chat, or enter it in a frontend field.
4. Run `npm start` and select **Gemini agent (tool calling)** in the planning mode selector.

The default model is `gemini-3.5-flash-lite`; `GEMINI_MODEL` can be changed to an accessible Gemini model which supports the Interactions API with function calling. [Gemini model documentation](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite), [Interactions API reference](https://aistudio.google.com/api-reference/interactions-api/create-interaction?api-version=v1), [function calling guide](https://aistudio.google.com/docs/function-calling).

AI mode sends the non-personal validated brief and subsequent tool results to Google. `store: false` is requested with each interaction; that setting is not a guarantee of zero provider processing or all forms of retention. Review [Gemini API terms](https://ai.google.dev/gemini-api/terms) before enabling it. Normal API usage limits and potential charges apply. The provider integration is exercised by mocked HTTP tests; a live call requires a valid key and network connectivity.

### Include current weather (optional)

Check **Include current modeled weather**, then enter a public city or region and optional two-letter country code. Only when selected, the server queries [Open-Meteo geocoding](https://open-meteo.com/en/docs/geocoding-api) and the [forecast API](https://open-meteo.com/en/docs). The preview reports the resolved place, model timestamp (UTC), retrieval time, temperature, humidity, precipitation and wind. Multiple matches or provider failures show an explicit status and never create fictional data. This is a non-commercial prototype; review provider terms and licensing before any production deployment. Current conditions are not a long-term climate or hazard assessment.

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
    Validate --> Planner[Deterministic planner]
    Planner --> Agent[Optional bounded Gemini tool loop]
    Agent --> Cost[Cost tool]
    Agent --> Zoning[Concept zoning tool]
    Agent --> Review[Data integrity audit]
    Agent --> Weather[Opt-in weather tool]
    Weather --> OpenMeteo[Open-Meteo API]
    Agent --> Gemini[Gemini Interactions API]
    Agent --> DB[(SQLite plan store)]
    DB --> API
    API --> Browser
```

| Layer | Implementation |
| --- | --- |
| Interface | HTML, responsive CSS, JavaScript, Canvas |
| Backend | Modular Node.js HTTP API |
| Planning | Testable pure functions, structured schema, bounded tool trace, optional Gemini |
| Context | Optional Open-Meteo API with explicit provenance |
| Persistence | SQLite with parameterized statements |
| Testing | Node test runner, integration tests, GitHub Actions |

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Service status, default mode and whether Gemini is configured |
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
  "unitRate": 4200,
  "mode": "rules",
  "weather": { "enabled": false }
}
```

`unitRate` is optional: without it the system makes no monetary estimate. For real field work, all local rates, climate conditions, area assumptions and material suitability require verification. The zoning rectangles are illustrative functional allocations, not scale drawings or room dimensions.

Set `mode` to `agent` to request the configured model. For optional weather set `weather` to `{"enabled":true,"query":"Ahmedabad, Gujarat","countryCode":"IN"}`. API responses retain the Phase 1 plan fields and add `schemaVersion: 2`, `weather`, `audit`, and `agent` (status, model, narrative, and tool trace). Older saved plans remain viewable. The API reports a fallback if AI is unavailable and continues to require qualified human review. A plan's automated audit is data/math consistency only, not engineering validation.

## Placement-focused roadmap

| Stage | Deliverable | Status |
| --- | --- | --- |
| 1 | Tested local full-stack prototype, structured plan objects, SQLite, 2D concept preview | Implemented |
| 2 | Gemini connector with constrained tool calls, typed schemas, retry limits, weather adapter and audit trace | Implemented; live provider keys/network needed for full live integration verification |
| 3 | Expanded climate/hazard context, editable local cost catalog, multi-scenario comparison and evidence-based review flags | Planned |
| 4 | Interactive concept editor and exploratory 3D visualization | Planned |
| 5 | Authentication, scoped user workspaces, dashboard and privacy controls | Planned |
| 6 | End-to-end tests, deployment, monitoring and interview/demo documentation | Planned |

## Interview talking points

- Why deterministic arithmetic and validation are separated from AI-generated narratives.
- How parameterized database queries and strict input schemas reduce risk.
- How the tool trace makes planning assumptions visible instead of pretending an output is verified.
- Why the initial system binds to localhost and avoids collecting personal information.
- Why the agent uses allowlisted functions and validates the returned narrative, how retry budgets/fallbacks constrain uncertain model output, and why the trace records tool events rather than private reasoning.

## Project structure

```text
src/         API, validation, planner, persistence, Gemini/weather adapters and agent orchestration
public/      Responsive workspace and conceptual zoning diagram
tests/       Unit and HTTP integration tests
.github/     CI workflow
```

The project is an independent implementation inspired by the humanitarian housing-planning use case; no source files or assets were copied from another repository.

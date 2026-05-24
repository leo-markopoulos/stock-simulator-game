# Apex Terminal — AI Trading & Life Simulator

A prototype of an AI-driven trading + life simulator inspired by ThinkOrSwim, Bloomberg, and life-sim RPGs.

> This is a **playable foundation**, not the full game. It establishes the architecture, core simulation loop, terminal UI, and AI life-judge stub. Extend modules under `backend/app/` and `frontend/src/` to grow the vision.

**Play it now:** https://leo-markopoulos.github.io/stock-simulator-game/

The GitHub Pages deployment runs the entire simulation **in the browser** via a
TypeScript port of the backend in [frontend/src/mock/](frontend/src/mock/). For
the full Python backend, run it locally as described below.

## Architecture

```
backend/                FastAPI + asyncio market engine
  app/
    main.py             API + WebSocket entrypoint
    engine/
      market.py         Tick-driven price simulation (GBM + regime + news shocks)
      news.py           AI-style headline generator
      npc.py            NPC memory + reaction stubs
      life.py           Life stats, decisions, aging
      judge.py          Life Evaluation AI (philosophical scoring)
      portfolio.py      Orders, positions, PnL, margin
    models.py           Pydantic schemas
frontend/               React + TypeScript (Vite) dark terminal UI
  src/
    components/         Watchlist, Chart, OrderTicket, Portfolio, LifePanel, News, Judge
    api.ts              REST + WebSocket client
    types.ts
```

## Run

### Backend
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Extend

- Swap `judge.py` `generate_report()` to call a real LLM (OpenAI/Anthropic/local) with the player's full event log.
- Add options/futures pricing in `engine/portfolio.py` (Black–Scholes already stubbed).
- Plug NPC memory into a vector DB (Chroma, Qdrant) in `engine/npc.py`.
- Add Level II, options chains, heatmaps as new components — backend exposes `/api/marketdata/*`.

"""FastAPI entrypoint — REST + WebSockets wiring all engines together."""
from __future__ import annotations
import asyncio
import json
import random
import time
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .engine.market import MarketEngine
from .engine import news as news_engine
from .engine.portfolio import Portfolio
from .engine.life import LifeEngine
from .engine.npc import NPCRegistry
from .engine.chat import ChatEngine
from .engine.judge import generate_report
from .engine import llm
from .models import (
    Candle, JudgeReport, LifeDecision, LifeStats, NewsItem,
    OrderRequest, PortfolioSnapshot, Quote,
)
from pydantic import BaseModel


class ChatMessage(BaseModel):
    npc: str
    text: str


class IncomingResponse(BaseModel):
    id: str
    choice_index: Optional[int] = None
    free_text: Optional[str] = None


class GameState:
    def __init__(self):
        self.market = MarketEngine(tick_seconds=1.0)
        self.portfolio = Portfolio(starting_cash=25_000.0)
        self.life = LifeEngine()
        self.npcs = NPCRegistry()
        self.chat = ChatEngine(self.npcs)
        self.news: list[NewsItem] = []
        self.npc_chatter: list[dict] = []
        self.connections: set[WebSocket] = set()
        self._tasks: list[asyncio.Task] = []

    def quote_map(self) -> dict[str, Quote]:
        return {q.symbol: q for q in self.market.all_quotes()}

    async def broadcast(self, message: dict) -> None:
        dead = []
        payload = json.dumps(message, default=str)
        for ws in list(self.connections):
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.connections.discard(ws)


state = GameState()


# ----------------------------------------------------------------------
# background loops
async def market_loop():
    """Forward market ticks via WS + mark portfolio."""
    queue: asyncio.Queue = asyncio.Queue()

    def listener(msg):
        try:
            queue.put_nowait(msg)
        except asyncio.QueueFull:
            pass

    state.market.subscribe(listener)
    market_task = asyncio.create_task(state.market.run())

    try:
        while True:
            msg = await queue.get()
            qmap = state.quote_map()
            state.portfolio.mark(qmap)
            msg["portfolio"] = state.portfolio.snapshot(qmap).model_dump()
            await state.broadcast(msg)
    finally:
        state.market.stop()
        market_task.cancel()


async def news_loop():
    universe = list(state.market.symbols.keys())
    while True:
        await asyncio.sleep(random.uniform(3, 7))
        item = news_engine.generate(universe, state.market.regime)
        state.market.apply_news_shock(item.tickers, item.severity, item.sentiment)
        state.news.append(item)
        state.news = state.news[-100:]
        await state.broadcast({"type": "news", "data": item.model_dump()})


async def incoming_loop():
    """NPCs text the player unprompted, weighted by personality + life state."""
    # warmup so the user sees the UI before pings start
    await asyncio.sleep(15)
    while True:
        await asyncio.sleep(random.uniform(25, 55))
        try:
            msg = state.chat.spawn_incoming(state.life.state)
        except Exception as e:
            print("incoming_loop error:", e)
            continue
        if msg is None:
            continue
        await state.broadcast({"type": "incoming", "data": msg.to_dict()})


async def life_loop():
    """One in-game day per N real seconds."""
    DAY_SECONDS = 10  # snappier cadence
    while True:
        await asyncio.sleep(DAY_SECONDS)
        state.life.advance_day()
        qmap = state.quote_map()
        interest = state.portfolio.roll_day(qmap)
        reactions = state.npcs.react_to_life(state.life.state)
        state.npc_chatter.extend(reactions)
        state.npc_chatter = state.npc_chatter[-100:]
        await state.broadcast({
            "type": "life_tick",
            "stats": state.life.stats().model_dump(),
            "day": state.life.state.days_elapsed,
            "pending_event": (state.life.pending_event().model_dump()
                              if state.life.pending_event() else None),
            "npc_reactions": reactions,
            "interest_charged": round(interest, 2),
            "portfolio": state.portfolio.snapshot(qmap).model_dump(),
        })


@asynccontextmanager
async def lifespan(app: FastAPI):
    state._tasks = [
        asyncio.create_task(market_loop()),
        asyncio.create_task(news_loop()),
        asyncio.create_task(life_loop()),
        asyncio.create_task(incoming_loop()),
    ]
    try:
        yield
    finally:
        for t in state._tasks:
            t.cancel()


# ----------------------------------------------------------------------
app = FastAPI(title="Apex Terminal API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {"ok": True, "regime": state.market.regime, "t": int(time.time()),
            "llm": llm.status()}


@app.post("/api/llm/reload")
def llm_reload():
    llm._detect()
    return {"ok": True, "llm": llm.status()}


@app.get("/api/quotes", response_model=list[Quote])
def quotes():
    return state.market.all_quotes()


@app.get("/api/candles/{symbol}", response_model=list[Candle])
def candles(symbol: str, limit: int = 240):
    symbol = symbol.upper()
    c = state.market.candles(symbol, limit)
    if not c:
        raise HTTPException(404, "unknown symbol")
    return c


@app.get("/api/portfolio", response_model=PortfolioSnapshot)
def portfolio():
    return state.portfolio.snapshot(state.quote_map())


@app.post("/api/order")
def place_order(req: OrderRequest):
    try:
        fill = state.portfolio.place(req, state.quote_map())
    except ValueError as e:
        raise HTTPException(400, str(e))
    return fill


@app.get("/api/news", response_model=list[NewsItem])
def list_news():
    return list(reversed(state.news[-50:]))


@app.get("/api/life", response_model=LifeStats)
def life_stats():
    return state.life.stats()


@app.get("/api/life/event")
def life_event():
    evt = state.life.pending_event()
    return {"event": evt.model_dump() if evt else None,
            "day": state.life.state.days_elapsed,
            "log": state.life.log()}


@app.post("/api/life/decide")
def life_decide(decision: LifeDecision):
    try:
        line = state.life.decide(decision)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return {"ok": True, "log_line": line, "stats": state.life.stats().model_dump()}


@app.get("/api/npcs")
def npcs():
    return {"npcs": state.npcs.serialize(), "chatter": state.npc_chatter[-20:]}


@app.get("/api/judge", response_model=JudgeReport)
def judge():
    return generate_report(
        state.life.stats(),
        state.portfolio.snapshot(state.quote_map()),
        chat=state.chat.transcript_summary(),
        incoming=state.chat.incoming_summary(),
    )


@app.get("/api/chat/{npc_name}")
def chat_thread(npc_name: str):
    return {"thread": state.chat.thread(npc_name),
            "npc": next((n for n in state.npcs.serialize() if n["name"] == npc_name), None)}


@app.post("/api/chat")
def chat_send(msg: ChatMessage):
    try:
        return state.chat.send(msg.npc, msg.text)
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.get("/api/chat-summary")
def chat_summary():
    return state.chat.transcript_summary()


@app.get("/api/incoming")
def incoming_list(only_pending: bool = False):
    return {"incoming": state.chat.list_incoming(include_answered=not only_pending),
            "summary": state.chat.incoming_summary()}


@app.post("/api/incoming/respond")
async def incoming_respond(req: IncomingResponse):
    try:
        result = state.chat.respond_incoming(
            req.id, req.choice_index, req.free_text,
            life_engine=state.life, portfolio=state.portfolio,
        )
    except ValueError as e:
        raise HTTPException(400, str(e))
    qmap = state.quote_map()
    payload = {
        "type": "incoming_answered",
        "data": result,
        "life": state.life.stats().model_dump(),
        "portfolio": state.portfolio.snapshot(qmap).model_dump(),
        "npcs": state.npcs.serialize(),
    }
    await state.broadcast(payload)
    return payload


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    state.connections.add(ws)
    # send initial snapshot
    qmap = state.quote_map()
    await ws.send_text(json.dumps({
        "type": "init",
        "quotes": [q.model_dump() for q in state.market.all_quotes()],
        "portfolio": state.portfolio.snapshot(qmap).model_dump(),
        "life": state.life.stats().model_dump(),
        "day": state.life.state.days_elapsed,
        "regime": state.market.regime,
        "news": [n.model_dump() for n in state.news[-20:]],
    }, default=str))
    try:
        while True:
            await ws.receive_text()  # keepalive / future client commands
    except WebSocketDisconnect:
        pass
    finally:
        state.connections.discard(ws)

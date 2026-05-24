"""Pydantic schemas shared across API + engine."""
from __future__ import annotations
from typing import Literal, Optional
from pydantic import BaseModel, Field


Side = Literal["BUY", "SELL"]
OrderType = Literal["MARKET", "LIMIT", "STOP"]
AssetClass = Literal["EQUITY", "ETF", "CRYPTO", "FUTURE", "OPTION", "FX"]


class Quote(BaseModel):
    symbol: str
    last: float
    bid: float
    ask: float
    change: float
    change_pct: float
    volume: int
    asset_class: AssetClass = "EQUITY"


class Candle(BaseModel):
    t: int  # epoch seconds
    o: float
    h: float
    l: float
    c: float
    v: int


class OrderRequest(BaseModel):
    symbol: str
    side: Side
    qty: float = Field(gt=0)
    type: OrderType = "MARKET"
    limit_price: Optional[float] = None
    stop_price: Optional[float] = None


class Fill(BaseModel):
    order_id: str
    symbol: str
    side: Side
    qty: float
    price: float
    timestamp: int
    commission: float = 0.0


class Position(BaseModel):
    symbol: str
    qty: float
    avg_price: float
    last: float
    unrealized_pnl: float
    realized_pnl: float


class PortfolioSnapshot(BaseModel):
    cash: float
    equity: float
    buying_power: float
    margin_used: float
    day_pnl: float
    total_pnl: float
    positions: list[Position]


class NewsItem(BaseModel):
    id: str
    timestamp: int
    headline: str
    body: str
    tickers: list[str]
    sentiment: float  # -1..1
    severity: float   # 0..1


class LifeStats(BaseModel):
    age: float
    health: float
    energy: float
    stress: float
    happiness: float
    discipline: float
    relationships: float
    reputation: float
    cognition: float
    addiction: float
    burnout: float
    loneliness: float


class LifeEvent(BaseModel):
    id: str
    day: int
    title: str
    description: str
    choices: list[str]


class LifeDecision(BaseModel):
    event_id: str
    choice_index: int


class JudgeReport(BaseModel):
    archetype: str
    score: float
    financial: str
    psychological: str
    relationships: str
    ethics: str
    meaning: str
    summary: str

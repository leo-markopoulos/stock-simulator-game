"""Market simulation engine.

Tick-driven stochastic price simulator with:
- Geometric Brownian motion baseline
- Macro regime (bull/bear/crisis) with slow transitions
- News-driven shocks
- Bid/ask spread + synthetic volume
- Per-symbol volatility profiles
"""
from __future__ import annotations
import asyncio
import math
import random
import time
from dataclasses import dataclass, field
from typing import Callable

import numpy as np

from ..models import Quote, Candle


# Drifts deliberately tiny — alpha is hard. Vol is real.
REGIMES = {
    "bull":   {"drift":  0.00004, "vol_mult": 1.0},
    "calm":   {"drift":  0.00000, "vol_mult": 0.8},
    "bear":   {"drift": -0.00008, "vol_mult": 1.5},
    "crisis": {"drift": -0.00040, "vol_mult": 3.0},
}


@dataclass
class SymbolState:
    symbol: str
    asset_class: str
    price: float
    open_price: float
    sigma: float  # per-tick vol
    spread_bps: float
    volume: int = 0
    candle_open: float = 0.0
    candle_high: float = 0.0
    candle_low: float = 0.0
    candle_start: int = 0
    history: list[Candle] = field(default_factory=list)


SEED_UNIVERSE: list[tuple[str, str, float, float, float]] = [
    # symbol,    class,    start,   sigma,    spread_bps
    # --- Mega-cap tech ---
    ("AAPL",    "EQUITY",  225.40,  0.0018,   6),
    ("MSFT",    "EQUITY",  430.10,  0.0016,   6),
    ("NVDA",    "EQUITY",  138.25,  0.0040,  10),
    ("TSLA",    "EQUITY",  248.90,  0.0050,  12),
    ("AMZN",    "EQUITY",  195.60,  0.0022,   7),
    ("META",    "EQUITY",  560.20,  0.0026,   8),
    ("GOOGL",   "EQUITY",  175.30,  0.0020,   6),
    ("AVGO",    "EQUITY",  168.40,  0.0028,   8),
    ("AMD",     "EQUITY",  148.90,  0.0042,  11),
    ("ORCL",    "EQUITY",  168.20,  0.0024,   7),
    ("CRM",     "EQUITY",  290.10,  0.0028,   8),
    ("ADBE",    "EQUITY",  515.40,  0.0026,   8),
    ("NFLX",    "EQUITY",  745.80,  0.0030,   9),
    # --- Financials ---
    ("JPM",     "EQUITY",  225.10,  0.0018,   6),
    ("GS",      "EQUITY",  524.50,  0.0022,   7),
    ("BAC",     "EQUITY",   44.20,  0.0020,   6),
    ("BRK.B",   "EQUITY",  470.60,  0.0014,   5),
    # --- Industrial / energy / consumer ---
    ("XOM",     "EQUITY",  118.40,  0.0020,   6),
    ("CVX",     "EQUITY",  152.30,  0.0020,   6),
    ("WMT",     "EQUITY",   82.60,  0.0014,   5),
    ("KO",      "EQUITY",   70.20,  0.0012,   5),
    ("DIS",     "EQUITY",   95.30,  0.0024,   7),
    ("BA",      "EQUITY",  152.40,  0.0035,  10),
    # --- Healthcare / pharma ---
    ("UNH",     "EQUITY",  580.20,  0.0022,   7),
    ("LLY",     "EQUITY",  920.40,  0.0028,   9),
    ("PFE",     "EQUITY",   28.90,  0.0022,   6),
    # --- Meme / volatile names ---
    ("GME",     "EQUITY",   22.50,  0.0080,  18),
    ("AMC",     "EQUITY",    4.80,  0.0090,  22),
    ("PLTR",    "EQUITY",   48.20,  0.0055,  14),
    ("COIN",    "EQUITY",  235.40,  0.0070,  16),
    ("HOOD",    "EQUITY",   38.90,  0.0060,  14),
    ("RIVN",    "EQUITY",   12.40,  0.0075,  18),
    # --- ETFs ---
    ("SPY",     "ETF",     580.45,  0.0011,   3),
    ("QQQ",     "ETF",     495.10,  0.0014,   4),
    ("IWM",     "ETF",     224.30,  0.0020,   5),
    ("VTI",     "ETF",     288.10,  0.0012,   3),
    ("TLT",     "ETF",      94.20,  0.0018,   5),
    ("GLD",     "ETF",     265.40,  0.0014,   4),
    ("ARKK",    "ETF",      52.80,  0.0040,  10),
    # --- Crypto ---
    ("BTC-USD", "CRYPTO", 67250.00,  0.0065,  20),
    ("ETH-USD", "CRYPTO",  3450.00,  0.0070,  22),
    ("SOL-USD", "CRYPTO",   168.30,  0.0090,  30),
    ("DOGE-USD","CRYPTO",     0.142, 0.0120,  40),
    # --- Futures / commodities ---
    ("ES=F",    "FUTURE", 5810.25,   0.0012,   3),
    ("NQ=F",    "FUTURE", 20480.50,  0.0014,   4),
    ("CL=F",    "FUTURE",   72.40,   0.0028,   8),
    ("GC=F",    "FUTURE", 2640.20,   0.0014,   5),
    ("NG=F",    "FUTURE",    2.80,   0.0060,  15),
    # --- FX ---
    ("EURUSD",  "FX",        1.0840, 0.0006,   2),
    ("USDJPY",  "FX",      151.20,   0.0008,   2),
    ("GBPUSD",  "FX",        1.2640, 0.0007,   2),
]


class MarketEngine:
    def __init__(self, tick_seconds: float = 1.0, candle_seconds: int = 60):
        self.tick_seconds = tick_seconds
        self.candle_seconds = candle_seconds
        self.regime: str = "calm"
        self._regime_timer: int = 0
        self.symbols: dict[str, SymbolState] = {}
        self._listeners: list[Callable[[dict], None]] = []
        self._running = False
        self._rng = np.random.default_rng()
        self._pending_shocks: dict[str, float] = {}  # symbol -> drift impulse
        for sym, cls, px, sig, sp in SEED_UNIVERSE:
            now = int(time.time())
            self.symbols[sym] = SymbolState(
                symbol=sym, asset_class=cls, price=px, open_price=px,
                sigma=sig, spread_bps=sp,
                candle_open=px, candle_high=px, candle_low=px,
                candle_start=now - (now % candle_seconds),
            )
            # seed history with synthetic candles
            self._seed_history(self.symbols[sym], 240)

    # ------------------------------------------------------------------
    def _seed_history(self, s: SymbolState, n: int) -> None:
        px = s.price
        candles: list[Candle] = []
        t0 = int(time.time()) - n * self.candle_seconds
        for i in range(n):
            o = px
            drift = self._rng.normal(0, s.sigma * 8)
            px = max(0.01, px * (1 + drift))
            h = max(o, px) * (1 + abs(self._rng.normal(0, s.sigma)))
            l = min(o, px) * (1 - abs(self._rng.normal(0, s.sigma)))
            candles.append(Candle(
                t=t0 + i * self.candle_seconds,
                o=round(o, 4), h=round(h, 4),
                l=round(l, 4), c=round(px, 4),
                v=int(self._rng.integers(50_000, 500_000)),
            ))
        s.history = candles
        s.price = px
        s.open_price = candles[-1].o
        s.candle_open = px
        s.candle_high = px
        s.candle_low = px

    # ------------------------------------------------------------------
    def subscribe(self, cb: Callable[[dict], None]) -> Callable[[], None]:
        self._listeners.append(cb)
        return lambda: self._listeners.remove(cb)

    def _emit(self, msg: dict) -> None:
        for cb in list(self._listeners):
            try:
                cb(msg)
            except Exception:
                pass

    # ------------------------------------------------------------------
    def apply_news_shock(self, tickers: list[str], severity: float, sentiment: float) -> None:
        """Push a transient drift impulse into specific tickers."""
        impulse = severity * sentiment * 0.01  # up to ±1% sustained
        for t in tickers:
            self._pending_shocks[t] = self._pending_shocks.get(t, 0.0) + impulse

    def _maybe_rotate_regime(self) -> None:
        self._regime_timer += 1
        if self._regime_timer < 600:  # roughly every 10 min @1s ticks
            return
        self._regime_timer = 0
        keys = list(REGIMES.keys())
        weights = {"bull": 0.35, "calm": 0.4, "bear": 0.2, "crisis": 0.05}
        self.regime = random.choices(keys, weights=[weights[k] for k in keys])[0]

    # ------------------------------------------------------------------
    def quote(self, symbol: str) -> Quote | None:
        s = self.symbols.get(symbol)
        if not s:
            return None
        half_spread = s.price * (s.spread_bps / 10_000) / 2
        change = s.price - s.open_price
        return Quote(
            symbol=s.symbol,
            last=round(s.price, 4),
            bid=round(s.price - half_spread, 4),
            ask=round(s.price + half_spread, 4),
            change=round(change, 4),
            change_pct=round((change / s.open_price) * 100, 3) if s.open_price else 0,
            volume=s.volume,
            asset_class=s.asset_class,  # type: ignore
        )

    def all_quotes(self) -> list[Quote]:
        return [q for q in (self.quote(s) for s in self.symbols) if q]

    def candles(self, symbol: str, limit: int = 240) -> list[Candle]:
        s = self.symbols.get(symbol)
        if not s:
            return []
        return s.history[-limit:]

    # ------------------------------------------------------------------
    async def run(self) -> None:
        self._running = True
        while self._running:
            self._tick()
            await asyncio.sleep(self.tick_seconds)

    def stop(self) -> None:
        self._running = False

    def _tick(self) -> None:
        self._maybe_rotate_regime()
        regime = REGIMES[self.regime]
        now = int(time.time())
        updates: list[dict] = []
        for s in self.symbols.values():
            shock = self._pending_shocks.pop(s.symbol, 0.0)
            mu = regime["drift"] + shock
            sigma = s.sigma * regime["vol_mult"]
            ret = self._rng.normal(mu, sigma)
            s.price = max(0.01, s.price * (1 + ret))
            s.volume += int(abs(ret) * 1_000_000 + self._rng.integers(100, 2000))

            # update current candle
            s.candle_high = max(s.candle_high, s.price)
            s.candle_low = min(s.candle_low, s.price)
            bucket = now - (now % self.candle_seconds)
            if bucket > s.candle_start:
                # finalize previous candle
                s.history.append(Candle(
                    t=s.candle_start,
                    o=round(s.candle_open, 4),
                    h=round(s.candle_high, 4),
                    l=round(s.candle_low, 4),
                    c=round(s.price, 4),
                    v=s.volume,
                ))
                if len(s.history) > 1000:
                    s.history = s.history[-1000:]
                s.candle_start = bucket
                s.candle_open = s.price
                s.candle_high = s.price
                s.candle_low = s.price
                s.volume = 0

            q = self.quote(s.symbol)
            if q:
                updates.append(q.model_dump())
        self._emit({"type": "quotes", "regime": self.regime, "data": updates, "t": now})

    # ------------------------------------------------------------------
    # Helpers
    def black_scholes_call(self, S: float, K: float, T: float, r: float, sigma: float) -> float:
        if T <= 0:
            return max(0.0, S - K)
        d1 = (math.log(S / K) + (r + 0.5 * sigma ** 2) * T) / (sigma * math.sqrt(T))
        d2 = d1 - sigma * math.sqrt(T)
        from math import erf
        N = lambda x: 0.5 * (1 + erf(x / math.sqrt(2)))
        return S * N(d1) - K * math.exp(-r * T) * N(d2)

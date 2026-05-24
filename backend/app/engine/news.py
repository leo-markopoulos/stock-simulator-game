"""Procedural financial news generator.

Templated headlines parameterized by symbol, sentiment, and macro regime.
Replace `generate()` with an LLM call for richer content.
"""
from __future__ import annotations
import random
import time
import uuid
from ..models import NewsItem


POSITIVE_TEMPLATES = [
    "{sym} surges as analysts upgrade outlook on stronger guidance",
    "{sym} rallies after blowout earnings beat estimates",
    "Hedge funds rotate into {sym} amid sector tailwinds",
    "{sym} unveils breakthrough product line, shares jump",
    "Insider buying detected at {sym}, sparking momentum",
]
NEGATIVE_TEMPLATES = [
    "{sym} plunges on disappointing forward guidance",
    "Regulators probe {sym} over disclosure concerns",
    "{sym} misses on revenue; short interest spikes",
    "Major fund slashes {sym} position in latest 13F",
    "{sym} hit by supply chain disruption fears",
]
MACRO_TEMPLATES = [
    "Fed signals hawkish pivot; risk assets retreat",
    "CPI prints hotter than expected, futures slide",
    "Treasury yields surge past key resistance",
    "Geopolitical tensions escalate; oil spikes",
    "VIX breaks 25 as institutional flows turn defensive",
    "Liquidity drains from credit markets; spreads widen",
]
BODY_FRAGMENTS = [
    "Traders cited shifting positioning and elevated gamma exposure.",
    "Options skew remains unusually steep, hinting at hedging demand.",
    "Quant flows appear to be reinforcing the move.",
    "Desk chatter points to forced unwinds at several funds.",
    "Retail sentiment on social platforms is overwhelmingly engaged.",
]


def _pick_tickers(universe: list[str]) -> list[str]:
    return random.sample(universe, k=random.randint(1, min(2, len(universe))))


def generate(universe: list[str], regime: str) -> NewsItem:
    """Generate one news item. Caller decides cadence."""
    macro_bias = {"bull": 0.6, "calm": 0.0, "bear": -0.4, "crisis": -0.8}.get(regime, 0)
    sentiment = max(-1.0, min(1.0, random.gauss(macro_bias, 0.5)))
    is_macro = random.random() < 0.25
    if is_macro:
        head = random.choice(MACRO_TEMPLATES)
        tickers = ["SPY", "QQQ"]
        severity = random.uniform(0.5, 1.0)
    else:
        tickers = _pick_tickers(universe)
        tmpl = random.choice(POSITIVE_TEMPLATES if sentiment >= 0 else NEGATIVE_TEMPLATES)
        head = tmpl.format(sym=tickers[0])
        severity = random.uniform(0.2, 0.9)
    body = " ".join(random.sample(BODY_FRAGMENTS, k=2))
    return NewsItem(
        id=str(uuid.uuid4())[:8],
        timestamp=int(time.time()),
        headline=head,
        body=body,
        tickers=tickers,
        sentiment=round(sentiment, 2),
        severity=round(severity, 2),
    )

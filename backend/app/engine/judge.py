"""Life Evaluation AI — multi-framework, non-trivial scoring.

Combines:
- utilitarian welfare aggregation
- stoic discipline weighting
- existential meaning estimation
- relational depth
- capitalist achievement
Then synthesizes a long-form narrative.

Swap `_narrative()` with a real LLM call for production-grade reports.
"""
from __future__ import annotations
from dataclasses import dataclass

from ..models import JudgeReport, LifeStats, PortfolioSnapshot


ARCHETYPES = [
    ("Brilliant but hollow macro trader",   {"score": 0.75, "rel": 0.30}),
    ("Disciplined long-term builder",       {"score": 0.65, "rel": 0.70, "disc": 0.70}),
    ("Self-destructive genius",             {"score": 0.85, "addict": 0.60, "burn": 0.60}),
    ("Balanced family-oriented investor",   {"score": 0.50, "rel": 0.80, "happy": 0.70}),
    ("Reckless degenerate day trader",      {"pnl_neg": True, "addict": 0.50}),
    ("Forgotten average investor",          {"score": 0.30, "rel": 0.50}),
    ("Respected hedge fund manager",        {"score": 0.80, "rep": 0.80, "disc": 0.75}),
    ("Financially ruined idealist",         {"pnl_neg": True, "ethics": 0.80}),
]


def _utilitarian(life: LifeStats) -> float:
    welfare = (life.happiness + life.health - life.stress - life.loneliness) / 200
    return max(-1, min(1, welfare))


def _stoic(life: LifeStats) -> float:
    return (life.discipline + life.cognition - life.addiction - life.burnout) / 200


def _existential(life: LifeStats, total_pnl: float) -> float:
    """Meaning ≠ outcome. Composed of agency + connection + growth."""
    agency = life.discipline / 100
    connection = life.relationships / 100 - life.loneliness / 200
    growth = life.cognition / 100
    return (agency + connection + growth) / 3


def _capitalist(total_pnl: float, equity: float) -> float:
    # log-scaled return
    import math
    if equity <= 0:
        return -1.0
    base = 25_000.0
    return max(-1, min(1, math.log(max(equity, 1) / base) / math.log(40)))


def _pick_archetype(score: float, life: LifeStats, total_pnl: float) -> str:
    rel = life.relationships / 100
    disc = life.discipline / 100
    addict = life.addiction / 100
    burn = life.burnout / 100
    rep = life.reputation / 100
    happy = life.happiness / 100
    pnl_neg = total_pnl < 0
    candidates = []
    for name, profile in ARCHETYPES:
        diff = 0.0
        if "score" in profile: diff += abs(profile["score"] - score)
        if "rel" in profile: diff += abs(profile["rel"] - rel)
        if "disc" in profile: diff += abs(profile["disc"] - disc)
        if "addict" in profile: diff += abs(profile["addict"] - addict)
        if "burn" in profile: diff += abs(profile["burn"] - burn)
        if "rep" in profile: diff += abs(profile["rep"] - rep)
        if "happy" in profile: diff += abs(profile["happy"] - happy)
        if profile.get("pnl_neg") and not pnl_neg: diff += 1.0
        candidates.append((diff, name))
    candidates.sort()
    return candidates[0][1]


def _narrative(life: LifeStats, port: PortfolioSnapshot, archetype: str,
               u: float, s: float, e: float, c: float, score: float) -> str:
    lines = [
        f"At age {life.age:.1f}, the subject arrives at a portrait best described as: \"{archetype}\".",
        f"Capitalist achievement registers at {c:+.2f} on a normalized scale, "
        f"with terminal equity of ${port.equity:,.0f} and cumulative PnL of ${port.total_pnl:,.0f}.",
        f"Utilitarian welfare nets out to {u:+.2f}: happiness {life.happiness:.0f} "
        f"weighed against stress {life.stress:.0f} and loneliness {life.loneliness:.0f}.",
        f"Stoic virtue — discipline minus dissipation — scores {s:+.2f}. "
        f"Addiction sits at {life.addiction:.0f}, burnout at {life.burnout:.0f}.",
        f"Existential meaning — agency × connection × growth — measures {e:+.2f}.",
        "",
        "The market rewarded their behavior. The mirror did not always agree.",
        "Whether this life was successful depends on which philosophy you ask. "
        "By the capitalist's ledger, the numbers may be loud. "
        "By the stoic's, only the unbroken discipline counts. "
        "By the existentialist's, only what was chosen freely and lived honestly.",
        "",
        f"Final composite score: {score:.2f} / 1.00.",
    ]
    return "\n".join(lines)


def generate_report(life: LifeStats, port: PortfolioSnapshot,
                    chat: dict | None = None,
                    incoming: dict | None = None) -> JudgeReport:
    u = _utilitarian(life)
    s = _stoic(life)
    e = _existential(life, port.total_pnl)
    c = _capitalist(port.total_pnl, port.equity)

    # conversational integrity: how the player actually treats people
    chat_rating = None
    chat_turns = 0
    if chat:
        chat_rating = chat.get("overall_avg_rating")
        chat_turns = chat.get("total_player_turns", 0)
    relational_quality = chat_rating if chat_rating is not None else 0.5

    # how the player handled unprompted approaches
    in_rating = incoming.get("avg_rating") if incoming else None
    in_count = incoming.get("count", 0) if incoming else 0
    in_cash = incoming.get("net_cash", 0.0) if incoming else 0.0
    in_rel = incoming.get("net_relationships", 0.0) if incoming else 0.0
    initiative_quality = in_rating if in_rating is not None else 0.5

    # composite — money is only one axis
    combined_relational = 0.6 * relational_quality + 0.4 * initiative_quality
    score = max(0.0, min(1.0,
        (u * 0.20 + s * 0.20 + e * 0.25 + c * 0.15 + (combined_relational - 0.5) * 0.40) * 0.5 + 0.5
    ))
    arche = _pick_archetype(score, life, port.total_pnl)

    chat_block = (
        f"Across {chat_turns} logged exchanges, conversational integrity scored "
        f"{chat_rating:.2f}/1.00. "
        f"This is how the people in the player's life actually experienced them."
        if chat_rating is not None else
        "The player did not engage meaningfully with the people in their life."
    )
    incoming_block = (
        f"Of {in_count} unprompted approaches from people in their orbit, "
        f"their response quality averaged {in_rating:.2f}/1.00, "
        f"net cash given/received ${in_cash:,.0f}, "
        f"net relationship change {in_rel:+.1f}."
        if in_rating is not None else
        ""
    )

    return JudgeReport(
        archetype=arche,
        score=round(score, 3),
        financial=f"Equity ${port.equity:,.0f}; total PnL ${port.total_pnl:,.0f}; "
                  f"capitalist index {c:+.2f}.",
        psychological=f"Discipline {life.discipline:.0f}, cognition {life.cognition:.0f}, "
                      f"burnout {life.burnout:.0f}, addiction {life.addiction:.0f}. "
                      f"Stoic index {s:+.2f}.",
        relationships=f"Relationships {life.relationships:.0f}, loneliness {life.loneliness:.0f}, "
                      f"reputation {life.reputation:.0f}. {chat_block} {incoming_block}",
        ethics=f"Welfare aggregate {u:+.2f}; weighted against externalities of trading behavior.",
        meaning=f"Existential meaning index {e:+.2f}. Agency, connection, and growth integrated.",
        summary=_narrative(life, port, arche, u, s, e, c, score) +
                f"\n\nConversational verdict: {chat_block}" +
                (f"\n\nUnprompted approaches: {incoming_block}" if incoming_block else ""),
    )

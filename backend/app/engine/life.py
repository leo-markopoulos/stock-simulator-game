"""Life simulation: stats, decisions, aging."""
from __future__ import annotations
import random
import uuid
from dataclasses import dataclass, field
from typing import Optional

from ..models import LifeEvent, LifeStats, LifeDecision


def _clip(x: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, x))


@dataclass
class LifeState:
    age: float = 22.0
    health: float = 85.0
    energy: float = 80.0
    stress: float = 25.0
    happiness: float = 65.0
    discipline: float = 60.0
    relationships: float = 60.0
    reputation: float = 50.0
    cognition: float = 80.0
    addiction: float = 5.0
    burnout: float = 10.0
    loneliness: float = 20.0
    days_elapsed: int = 0
    log: list[str] = field(default_factory=list)
    pending_event: Optional[LifeEvent] = None

    def stats(self) -> LifeStats:
        return LifeStats(
            age=round(self.age, 2),
            health=round(self.health, 1),
            energy=round(self.energy, 1),
            stress=round(self.stress, 1),
            happiness=round(self.happiness, 1),
            discipline=round(self.discipline, 1),
            relationships=round(self.relationships, 1),
            reputation=round(self.reputation, 1),
            cognition=round(self.cognition, 1),
            addiction=round(self.addiction, 1),
            burnout=round(self.burnout, 1),
            loneliness=round(self.loneliness, 1),
        )


EVENT_TEMPLATES = [
    {
        "title": "All-nighter trading the Asia session",
        "description": "Volatility is spiking overseas. Do you stay up to chase it?",
        "choices": ["Trade through the night", "Sleep — discipline matters", "Set alerts and rest"],
        "effects": [
            {"energy": -25, "stress": +15, "burnout": +10, "discipline": -5, "relationships": -3},
            {"energy": +5, "discipline": +5, "burnout": -3},
            {"energy": -3, "discipline": +2, "stress": +2},
        ],
    },
    {
        "title": "Friend invites you to dinner",
        "description": "An old friend wants to catch up tonight.",
        "choices": ["Go out", "Cancel — focus on markets", "Reschedule politely"],
        "effects": [
            {"happiness": +8, "relationships": +6, "loneliness": -8, "energy": -3},
            {"relationships": -5, "loneliness": +6, "stress": +3},
            {"relationships": -1, "loneliness": +1},
        ],
    },
    {
        "title": "Recruiter from a hedge fund reaches out",
        "description": "Your PnL hasn't gone unnoticed. They want a chat.",
        "choices": ["Take the meeting", "Ignore — stay independent", "Negotiate hard"],
        "effects": [
            {"reputation": +10, "stress": +4, "cognition": +2},
            {"reputation": -2, "discipline": +1},
            {"reputation": +5, "stress": +6, "discipline": +3},
        ],
    },
    {
        "title": "Partner concerned about your screen time",
        "description": "They say you've been distant. The market doesn't care.",
        "choices": ["Apologize, plan a weekend away", "Defend your grind", "Promise to change (don't)"],
        "effects": [
            {"relationships": +10, "happiness": +5, "stress": -3, "energy": -3},
            {"relationships": -12, "loneliness": +8, "stress": +6},
            {"relationships": -3, "discipline": -4, "stress": +2},
        ],
    },
    {
        "title": "Offer to take stimulants to grind harder",
        "description": "A peer offers you something to stay sharp through earnings season.",
        "choices": ["Accept", "Decline", "Use just once"],
        "effects": [
            {"energy": +15, "cognition": +5, "addiction": +20, "health": -8},
            {"discipline": +5, "reputation": +1},
            {"energy": +6, "addiction": +8, "health": -3},
        ],
    },
    {
        "title": "Workout routine slipping",
        "description": "You haven't been to the gym in weeks.",
        "choices": ["Commit to 5x/week", "Skip — too busy", "Hire a trainer"],
        "effects": [
            {"health": +10, "energy": +8, "stress": -5, "discipline": +5},
            {"health": -5, "energy": -3, "happiness": -2},
            {"health": +12, "discipline": +3, "energy": +6},
        ],
    },
    {
        "title": "Boss wants a 1-on-1",
        "description": "Your PM heard about your recent positions. Could be promotion. Could be the door.",
        "choices": ["Walk in confident", "Pre-empt with risk metrics", "Cancel — too anxious"],
        "effects": [
            {"reputation": +6, "stress": +5, "discipline": +2},
            {"reputation": +10, "discipline": +5, "cognition": +2, "stress": +3},
            {"reputation": -8, "stress": +10, "loneliness": +4},
        ],
    },
    {
        "title": "Crypto pump in your DMs",
        "description": "A group chat is screaming about an alt-coin. FOMO is loud.",
        "choices": ["Ape in with 20%", "Take 1% as a lottery ticket", "Mute the chat"],
        "effects": [
            {"discipline": -10, "stress": +12, "addiction": +6, "reputation": -2},
            {"discipline": -2, "stress": +3},
            {"discipline": +6, "cognition": +2},
        ],
    },
    {
        "title": "Spouse wants a baby",
        "description": "They brought it up again over dinner. Timing is never perfect.",
        "choices": ["Yes — let's try", "Not yet — career first", "Deflect"],
        "effects": [
            {"relationships": +15, "happiness": +10, "stress": +6, "loneliness": -10},
            {"relationships": -12, "happiness": -4, "loneliness": +6},
            {"relationships": -8, "stress": +4, "loneliness": +4},
        ],
    },
    {
        "title": "Old friend asks for a loan",
        "description": "$8k. They swear it's the last time.",
        "choices": ["Give the money", "Refuse politely", "Give half, set boundaries"],
        "effects": [
            {"relationships": +5, "reputation": +2, "happiness": +2},
            {"relationships": -8, "loneliness": +3, "reputation": -2},
            {"relationships": +2, "discipline": +3},
        ],
    },
    {
        "title": "Insider tip via a fund manager",
        "description": "Material non-public information just landed in your inbox.",
        "choices": ["Trade on it", "Report it", "Delete and forget"],
        "effects": [
            {"reputation": +5, "stress": +20, "discipline": -10},
            {"reputation": +8, "discipline": +8, "stress": -2},
            {"discipline": +4, "stress": +2},
        ],
    },
    {
        "title": "Sleep is collapsing",
        "description": "You've averaged 4.5 hours for two weeks.",
        "choices": ["Force 8 hours tonight", "Push through earnings", "Take sleeping pills"],
        "effects": [
            {"energy": +15, "cognition": +6, "stress": -8, "burnout": -10},
            {"energy": -10, "burnout": +12, "cognition": -5, "health": -3},
            {"energy": +8, "addiction": +10, "health": -4},
        ],
    },
]


class LifeEngine:
    def __init__(self):
        self.state = LifeState()

    def stats(self) -> LifeStats:
        return self.state.stats()

    def advance_day(self) -> None:
        s = self.state
        s.days_elapsed += 1
        s.age += 1 / 365
        # passive drift
        s.energy = _clip(s.energy + random.uniform(-5, 8) - s.burnout * 0.05)
        s.stress = _clip(s.stress + random.uniform(-3, 5))
        s.health = _clip(s.health - 0.01 - s.addiction * 0.02)
        s.cognition = _clip(s.cognition - s.burnout * 0.02 - s.addiction * 0.03 + 0.05)
        s.happiness = _clip(s.happiness + (s.relationships - s.loneliness - s.stress) * 0.01)
        s.burnout = _clip(s.burnout - 0.3 + (s.stress - 50) * 0.02)
        s.loneliness = _clip(s.loneliness + (40 - s.relationships) * 0.01)
        s.addiction = _clip(s.addiction - 0.1)

        if s.pending_event is None:
            self._spawn_event()

    def _spawn_event(self) -> None:
        tmpl = random.choice(EVENT_TEMPLATES)
        evt = LifeEvent(
            id=str(uuid.uuid4())[:8],
            day=self.state.days_elapsed,
            title=tmpl["title"],
            description=tmpl["description"],
            choices=tmpl["choices"],
        )
        self.state.pending_event = evt
        # stash effects on the engine, keyed by event id
        self._pending_effects = getattr(self, "_pending_effects", {})
        self._pending_effects[evt.id] = tmpl["effects"]

    def pending_event(self) -> Optional[LifeEvent]:
        return self.state.pending_event

    def decide(self, decision: LifeDecision) -> str:
        evt = self.state.pending_event
        if not evt or evt.id != decision.event_id:
            raise ValueError("No matching pending event")
        effects = self._pending_effects.get(evt.id, [])
        if decision.choice_index >= len(effects):
            raise ValueError("Invalid choice")
        eff = effects[decision.choice_index]
        s = self.state
        for k, v in eff.items():
            setattr(s, k, _clip(getattr(s, k) + v))
        chosen = evt.choices[decision.choice_index]
        log_line = f"Day {s.days_elapsed}: {evt.title} → {chosen}"
        s.log.append(log_line)
        s.pending_event = None
        self._pending_effects.pop(evt.id, None)
        return log_line

    def log(self) -> list[str]:
        return list(self.state.log[-200:])

"""NPC system: persistent memory + sentiment-driven reactions.

Prototype implementation. Plug a vector DB + LLM here for production.
"""
from __future__ import annotations
import random
import time
from dataclasses import dataclass, field

from .life import LifeState


@dataclass
class NPC:
    name: str
    role: str            # spouse / friend / mentor / rival / recruiter / therapist
    affinity: float = 50.0     # 0..100
    trust: float = 50.0
    last_seen_day: int = 0
    memory: list[str] = field(default_factory=list)

    def remember(self, event: str) -> None:
        self.memory.append(f"[d{self.last_seen_day}] {event}")
        if len(self.memory) > 50:
            self.memory = self.memory[-50:]


DEFAULT_ROSTER = [
    ("Sasha",  "spouse"),
    ("Dmitri", "friend"),
    ("Eleanor", "mentor"),
    ("Kade",    "rival"),
    ("Marlow",  "recruiter"),
    ("Dr. Yi",  "therapist"),
    ("Vance",   "boss"),
]


class NPCRegistry:
    def __init__(self):
        self.npcs: dict[str, NPC] = {
            n: NPC(name=n, role=r) for n, r in DEFAULT_ROSTER
        }

    def react_to_life(self, life: LifeState) -> list[dict]:
        """Generate reactions based on life metrics drift."""
        out: list[dict] = []
        for npc in self.npcs.values():
            line = self._line_for(npc, life)
            if line:
                npc.last_seen_day = life.days_elapsed
                npc.remember(line)
                out.append({"speaker": npc.name, "role": npc.role,
                            "affinity": npc.affinity, "line": line})
        return out

    def _line_for(self, npc: NPC, life: LifeState) -> str | None:
        if npc.role == "spouse" and life.relationships < 40:
            npc.affinity = max(0, npc.affinity - 3)
            return random.choice([
                "You've been a stranger lately. Is the screen worth it?",
                "I miss who you were before the markets.",
                "We need to talk. Soon.",
            ])
        if npc.role == "friend" and life.loneliness > 60:
            return random.choice([
                "Haven't heard from you in weeks. Everything alright?",
                "Drinks Friday? You need to log off.",
            ])
        if npc.role == "mentor" and life.discipline > 75:
            npc.trust = min(100, npc.trust + 2)
            return "Your process is tightening. Keep it boring — that's the edge."
        if npc.role == "rival" and life.reputation > 70:
            return "Saw your PnL screenshots floating around. Lucky streak."
        if npc.role == "recruiter" and life.reputation > 65 and random.random() < 0.3:
            return "We have a seat opening up on the macro desk. Interested?"
        if npc.role == "boss" and life.discipline < 40:
            return "Your VAR is sloppy. Tighten your sheet or lose the seat."
        if npc.role == "boss" and life.reputation > 75:
            npc.affinity = min(100, npc.affinity + 1)
            return "You're earning your bonus. Don't get cocky."
        if npc.role == "therapist" and (life.burnout > 60 or life.addiction > 40):
            return "Let's slow down. What does winning even look like for you now?"
        return None

    def serialize(self) -> list[dict]:
        return [
            {
                "name": n.name, "role": n.role,
                "affinity": round(n.affinity, 1),
                "trust": round(n.trust, 1),
                "memory": n.memory[-5:],
            }
            for n in self.npcs.values()
        ]

"""NPC chat engine.

If an LLM is available (see engine/llm.py), every turn is sent to it with:
- the NPC persona, role, current affinity/trust, recent memory
- the last ~8 turns of conversation
- a forced JSON response: {reply, rating, rating_reason, affinity_delta, trust_delta}

Falls back to the heuristic engine (kept below) if no LLM is configured.

To enable a real LLM:
- export OPENAI_API_KEY=sk-...     (uses gpt-4o-mini by default)
- or run Ollama locally: `ollama serve` + `ollama pull llama3.2`
"""
from __future__ import annotations
import json
import random
import time
import uuid
from dataclasses import dataclass, field

from . import llm
from .npc import NPCRegistry, NPC


# ----------------------------------------------------------------------
# Each persona = a paragraph for the LLM + a "voice" hint used for templates.
# `style` shapes how their unprompted texts read (length, punctuation, tone).
NPC_PROFILES: dict[str, dict] = {
    "spouse": {
        "persona": (
            "Sasha — your spouse. Sharp, emotionally articulate, has sacrificed a career "
            "supporting yours and notices when you go absent. Loves you but tired of being "
            "second to the screens. Speaks softly when hurt, directly when angry. "
            "Texts in lowercase, uses ellipses, asks one question at a time."
        ),
        "style": "lowercase, short, vulnerable, ellipses, no emojis",
        "weight": 1.4,  # texts you often
    },
    "friend": {
        "persona": (
            "Dmitri — your closest non-finance friend since college. Loyal, sarcastic, calls "
            "you out, drinks too much, hates pretentious money talk. Will ghost you back if "
            "you ghost him. Texts in fragments, casual slang, occasional 'lol' or 'lmao'."
        ),
        "style": "casual, sarcastic, fragments, slang, no punctuation often",
        "weight": 1.1,
    },
    "boss": {
        "persona": (
            "Vance — your PM at the trading firm. Ex-Goldman, allergic to excuses, obsessed "
            "with Sharpe and risk-adjusted return. Speaks in clipped sentences. Respects "
            "process, despises ego. Texts like Slack messages: terse, direct, often a single line."
        ),
        "style": "terse, imperative, professional, single-line",
        "weight": 1.0,
    },
    "mentor": {
        "persona": (
            "Eleanor — a retired hedge fund manager who took an interest in you. Patient, "
            "philosophical, asks questions instead of giving answers. Talks about discipline "
            "and the boredom of compounding. Writes in full sentences with proper grammar."
        ),
        "style": "measured, Socratic, proper grammar, asks one question",
        "weight": 0.7,
    },
    "rival": {
        "persona": (
            "Kade — another trader your age who is always one step ahead in reputation. "
            "Competitive, performative on social media, mixes backhanded compliments with "
            "real respect. Texts with screenshots in mind, brags subtly."
        ),
        "style": "smug, brag-adjacent, name-drops, occasional emoji",
        "weight": 0.6,
    },
    "recruiter": {
        "persona": (
            "Marlow — a buy-side recruiter. Reads PnL like tea leaves. Smooth, transactional, "
            "always selling the next seat. Texts like a polite headhunter: short pitch, "
            "low-key urgency, never desperate."
        ),
        "style": "smooth, transactional, dangles opportunity, polite urgency",
        "weight": 0.5,
    },
    "therapist": {
        "persona": (
            "Dr. Yi — your therapist. Calm, Socratic, never moralizing. Tracks contradictions "
            "between what you say and what you do. Comfortable with silence. "
            "Texts only about scheduling and gentle check-ins; never therapy in DMs."
        ),
        "style": "calm, gentle, never advice over text, just check-ins",
        "weight": 0.4,
    },
}

# Back-compat alias for the existing prompt builder.
NPC_PERSONAS = {role: p["persona"] for role, p in NPC_PROFILES.items()}


# ----------------------------------------------------------------------
TONE_KWS = {
    "apologetic": ["sorry", "apologize", "my fault", "forgive", "regret"],
    "aggressive": ["shut up", "fuck", "stupid", "idiot", "hate you", "leave me"],
    "dismissive": ["whatever", "don't care", "later", "busy", "not now", "doesn't matter"],
    "affectionate": ["love you", "miss you", "thank you", "appreciate", "proud of you"],
    "honest": ["i was wrong", "the truth is", "i lied", "i admit", "honestly"],
    "curious": ["how are you", "what do you", "tell me", "?"],
    "controlling": ["you have to", "you need to", "don't ever", "i forbid"],
}
TOPIC_KWS = {
    "money": ["money", "pnl", "trade", "trading", "market", "stock", "rich", "broke", "bonus"],
    "time": ["time", "hours", "late", "weekend", "screen", "always working", "never home"],
    "family": ["us", "kids", "family", "child", "marriage", "home", "wife", "husband"],
    "work": ["boss", "job", "promotion", "fund", "desk", "career"],
    "future": ["future", "plan", "someday", "next year", "retire"],
    "addiction": ["pills", "adderall", "drink", "coke", "high", "sober"],
}


def _detect(text: str, kws: dict[str, list[str]]) -> list[str]:
    t = text.lower()
    return [k for k, words in kws.items() if any(w in t for w in words)]


# ----------------------------------------------------------------------
ROLE_VOICE = {
    "spouse": {
        "happy":   ["You being here means everything.", "I love this version of you.",
                    "Let's make plans for the weekend."],
        "neutral": ["Okay. I hear you.", "We should talk more often like this.",
                    "I want to believe you."],
        "angry":   ["You're never here. The screen is your real partner.",
                    "I don't recognize who you've become.",
                    "I'm tired of being an afterthought."],
        "wounded": ["I cried last night and you didn't notice.",
                    "I keep waiting for you to choose me first. Just once.",
                    "Tell me honestly \u2014 do you even want this anymore?"],
    },
    "friend": {
        "happy":   ["Brother, let's grab dinner Friday.", "Glad you logged off for once.",
                    "Saw your trades \u2014 you're sharp lately."],
        "neutral": ["Been a minute. You good?", "What's the strategy these days?",
                    "Don't ghost me again."],
        "angry":   ["You blew me off twice. I'm done chasing you.",
                    "Money changed you and you know it."],
        "wounded": ["I was there for you when you had nothing. Remember that.",
                    "You don't even ask how I'm doing anymore."],
    },
    "boss": {
        "happy":   ["Your sheet's been clean. Keep it boring, keep it big.",
                    "Risk likes you. Don't get cute."],
        "neutral": ["Walk me through the thesis. In one sentence.",
                    "Sharpe over story. Always.",
                    "What's your drawdown plan?"],
        "angry":   ["This is not a casino. Tighten up or I tighten it for you.",
                    "Your VAR breached overnight. Explain.",
                    "I don't pay for hope."],
        "wounded": ["I vouched for you. Don't make me look stupid.",
                    "We had a deal. You broke it."],
    },
    "mentor": {
        "happy":   ["You're learning patience. That's the whole game.",
                    "The process is showing. Keep it boring."],
        "neutral": ["What did the trade teach you, not what did it earn.",
                    "Define your edge in one sentence. Go.",
                    "Sit with the boredom. It pays."],
        "angry":   ["You're trading your ego, not the market.",
                    "Discipline isn't optional. Reset."],
        "wounded": ["I won't repeat advice you ignore.",
                    "I've seen brilliant kids torch themselves. Don't be next."],
    },
    "rival": {
        "happy":   ["Decent print. Lucky or skilled \u2014 we'll see.",
                    "Bold size. Hope your stops are real."],
        "neutral": ["Heard your name on the desk. Mixed reviews.",
                    "I'm fading whatever you're buying.",
                    "Talk is cheap. Show the curve."],
        "angry":   ["You'll blow up. They always do.",
                    "Performative trading. Nothing more."],
        "wounded": [],
    },
    "therapist": {
        "happy":   ["You sound clearer today. What changed?",
                    "Notice the calm. Where does it live in your body?"],
        "neutral": ["What does winning actually feel like for you?",
                    "Whose voice is that \u2014 yours, or your father's?",
                    "Slow down. Where are you right now, really?"],
        "angry":   [],
        "wounded": ["You're allowed to grieve the life you're not living.",
                    "Avoiding feeling has a price. We're past the bill."],
    },
}


# ----------------------------------------------------------------------
# Unprompted-message templates — fallback for when LLM is unavailable.
# Each entry: text, choices: [{label, effects}], where effects can include
# affinity, trust (on the NPC), and life stats + cash (on the player).
INCOMING_TEMPLATES: dict[str, list[dict]] = {
    "spouse": [
        {
            "text": "i made dinner. are you coming home tonight or is it screens again",
            "choices": [
                {"label": "On my way. Sorry, love.",
                 "effects": {"affinity": +6, "trust": +3,
                             "life": {"relationships": +6, "happiness": +3, "loneliness": -4}}},
                {"label": "Can't. Markets are wild.",
                 "effects": {"affinity": -8, "trust": -4,
                             "life": {"relationships": -6, "loneliness": +5, "stress": +3}}},
                {"label": "Save me a plate? Two more hours.",
                 "effects": {"affinity": -2, "trust": -1,
                             "life": {"relationships": -1, "stress": +2}}},
            ],
        },
        {
            "text": "be honest with me. are we okay",
            "choices": [
                {"label": "Yes. I love you. I'll show it.",
                 "effects": {"affinity": +4, "trust": +6,
                             "life": {"relationships": +5, "happiness": +2}}},
                {"label": "I don't know.",
                 "effects": {"affinity": -3, "trust": +4,
                             "life": {"relationships": -2, "happiness": -3, "stress": +4}}},
                {"label": "Don't start this tonight.",
                 "effects": {"affinity": -10, "trust": -6,
                             "life": {"relationships": -8, "loneliness": +6}}},
            ],
        },
    ],
    "friend": [
        {
            "text": "pulling up to mick's in 30. you in or you flaking again",
            "choices": [
                {"label": "I'm in. Order me a beer.",
                 "effects": {"affinity": +5, "trust": +2,
                             "life": {"happiness": +5, "loneliness": -6, "energy": -3, "stress": -3}}},
                {"label": "Cant tonight bro. Next time.",
                 "effects": {"affinity": -4, "trust": -2,
                             "life": {"loneliness": +4, "relationships": -2}}},
                {"label": "I'll swing by for one.",
                 "effects": {"affinity": +2, "trust": +1,
                             "life": {"happiness": +2, "loneliness": -2, "energy": -2}}},
            ],
        },
        {
            "text": "weird ask. i need $8k. landlord stuff. ill pay you back i swear",
            "choices": [
                {"label": "Sent. Don't sweat it.",
                 "effects": {"affinity": +8, "trust": +3,
                             "life": {"relationships": +3, "reputation": +1},
                             "cash": -8000}},
                {"label": "Can't right now man.",
                 "effects": {"affinity": -10, "trust": -2,
                             "life": {"relationships": -6, "loneliness": +3}}},
                {"label": "I can do 3. That's it.",
                 "effects": {"affinity": +2, "trust": +1,
                             "life": {"discipline": +2},
                             "cash": -3000}},
            ],
        },
    ],
    "boss": [
        {
            "text": "My office. 10 minutes. Bring your sheet.",
            "choices": [
                {"label": "On my way with the risk metrics.",
                 "effects": {"affinity": +4, "trust": +5,
                             "life": {"reputation": +6, "discipline": +3, "stress": +3}}},
                {"label": "Give me 30. In a trade.",
                 "effects": {"affinity": -4, "trust": -2,
                             "life": {"reputation": -3, "stress": +5}}},
                {"label": "Can it wait till EOD?",
                 "effects": {"affinity": -8, "trust": -6,
                             "life": {"reputation": -8, "stress": +7}}},
            ],
        },
        {
            "text": "Your VAR breached overnight. Explain. One sentence.",
            "choices": [
                {"label": "Tail hedge expired. New one on by open.",
                 "effects": {"affinity": +3, "trust": +4,
                             "life": {"reputation": +3, "discipline": +4}}},
                {"label": "Vol spiked. Reducing into the open.",
                 "effects": {"affinity": +1, "trust": +1,
                             "life": {"reputation": +1, "discipline": +1, "stress": +3}}},
                {"label": "I was right, the model's wrong.",
                 "effects": {"affinity": -10, "trust": -8,
                             "life": {"reputation": -10, "discipline": -5, "stress": +8}}},
            ],
        },
    ],
    "mentor": [
        {
            "text": "Tell me about your worst trade this week. Not the loss — the decision.",
            "choices": [
                {"label": "I sized into a thesis I hadn't stress-tested.",
                 "effects": {"affinity": +4, "trust": +6,
                             "life": {"discipline": +5, "cognition": +3}}},
                {"label": "Wasn't that bad, honestly.",
                 "effects": {"affinity": -3, "trust": -4,
                             "life": {"discipline": -2}}},
                {"label": "I'd rather not get into it.",
                 "effects": {"affinity": -1, "trust": -2,
                             "life": {"loneliness": +2}}},
            ],
        },
    ],
    "rival": [
        {
            "text": "saw your screenshot. cute. you actually held that or you posting tops?",
            "choices": [
                {"label": "Still long. Come fade me.",
                 "effects": {"affinity": -2, "trust": +2,
                             "life": {"reputation": +3, "stress": +2}}},
                {"label": "Took half off. Letting it ride.",
                 "effects": {"affinity": +1, "trust": +1,
                             "life": {"discipline": +2, "reputation": +1}}},
                {"label": "Stay mad.",
                 "effects": {"affinity": -6, "trust": -2,
                             "life": {"reputation": -2, "stress": +3}}},
            ],
        },
    ],
    "recruiter": [
        {
            "text": "A pod at a top-3 multi-strat just opened a seat. Want me to put you in?",
            "choices": [
                {"label": "Yes. Send me the deck.",
                 "effects": {"affinity": +5, "trust": +3,
                             "life": {"reputation": +5, "stress": +4}}},
                {"label": "Not yet. Building my own track.",
                 "effects": {"affinity": -1, "trust": +2,
                             "life": {"discipline": +3}}},
                {"label": "Only if comp clears 7 figs.",
                 "effects": {"affinity": +1, "trust": -1,
                             "life": {"reputation": +1, "stress": +2}}},
            ],
        },
    ],
    "therapist": [
        {
            "text": "We missed Tuesday. Reschedule for Thursday at 6?",
            "choices": [
                {"label": "Yes, Thursday works.",
                 "effects": {"affinity": +3, "trust": +3,
                             "life": {"stress": -4, "burnout": -3, "cognition": +2}}},
                {"label": "Can we push to next week?",
                 "effects": {"affinity": -1, "trust": -1,
                             "life": {"stress": +2}}},
                {"label": "I think I'm done with sessions.",
                 "effects": {"affinity": -6, "trust": -3,
                             "life": {"stress": +6, "burnout": +4, "loneliness": +4}}},
            ],
        },
    ],
}


# Life-state triggers that bias which NPC texts you next.
def _weighted_role_pick(life, npcs: dict[str, NPC]) -> str | None:
    """Pick an NPC name weighted by persona frequency + life-state pressure."""
    weights: list[tuple[str, float]] = []
    for name, npc in npcs.items():
        prof = NPC_PROFILES.get(npc.role)
        if not prof:
            continue
        w = prof["weight"]
        # situational pressure
        if npc.role == "spouse" and life.relationships < 50:
            w *= 1.8
        if npc.role == "friend" and life.loneliness > 50:
            w *= 1.5
        if npc.role == "boss" and life.discipline < 45:
            w *= 1.6
        if npc.role == "therapist" and (life.burnout > 55 or life.addiction > 35):
            w *= 2.0
        if npc.role == "mentor" and life.discipline > 70:
            w *= 1.4
        if npc.role == "recruiter" and life.reputation > 65:
            w *= 1.5
        if npc.role == "rival" and life.reputation > 60:
            w *= 1.3
        # cool down if just messaged
        if life.days_elapsed - npc.last_seen_day < 1:
            w *= 0.5
        weights.append((name, max(0.05, w)))
    if not weights:
        return None
    total = sum(w for _, w in weights)
    r = random.uniform(0, total)
    acc = 0.0
    for name, w in weights:
        acc += w
        if r <= acc:
            return name
    return weights[-1][0]


# ----------------------------------------------------------------------
@dataclass
class IncomingMessage:
    id: str
    npc_name: str
    npc_role: str
    text: str
    choices: list[dict]                 # [{label, effects}]
    created_at: int
    free_text_allowed: bool = True
    answered: bool = False
    chosen_index: int | None = None
    response_text: str | None = None
    applied_effects: dict | None = None
    npc_followup: str | None = None

    def to_dict(self, include_choices: bool = True) -> dict:
        d = {
            "id": self.id,
            "npc_name": self.npc_name,
            "npc_role": self.npc_role,
            "text": self.text,
            "created_at": self.created_at,
            "free_text_allowed": self.free_text_allowed,
            "answered": self.answered,
            "chosen_index": self.chosen_index,
            "response_text": self.response_text,
            "applied_effects": self.applied_effects,
            "npc_followup": self.npc_followup,
        }
        if include_choices:
            d["choices"] = [{"label": c["label"]} for c in self.choices]
        return d


# ----------------------------------------------------------------------
@dataclass
class ChatTurn:
    speaker: str   # "player" or NPC name
    text: str
    timestamp: int
    rating: float | None = None      # only set for player turns
    rating_reason: str | None = None


@dataclass
class ChatThread:
    npc_name: str
    turns: list[ChatTurn] = field(default_factory=list)

    def summary_stats(self) -> dict:
        player_turns = [t for t in self.turns if t.speaker == "player" and t.rating is not None]
        if not player_turns:
            return {"count": 0, "avg_rating": None}
        return {
            "count": len(player_turns),
            "avg_rating": round(sum(t.rating for t in player_turns) / len(player_turns), 3),
        }


class ChatEngine:
    def __init__(self, registry: NPCRegistry):
        self.registry = registry
        self.threads: dict[str, ChatThread] = {n: ChatThread(npc_name=n) for n in registry.npcs}
        self.incoming: list[IncomingMessage] = []     # pending + recently answered
        self.incoming_log: list[dict] = []            # audit trail used by the judge

    # ------------------------------------------------------------------
    def send(self, npc_name: str, text: str) -> dict:
        npc = self.registry.npcs.get(npc_name)
        if not npc:
            raise ValueError(f"Unknown NPC: {npc_name}")
        thread = self.threads.setdefault(npc_name, ChatThread(npc_name=npc_name))

        now = int(time.time())

        # Try LLM first
        result = self._llm_turn(npc, thread, text) if llm.available() else None

        if result is None:
            # Heuristic fallback
            rating, reason, deltas = self._rate(npc, text)
            reply = self._reply(npc, text)
            result = {
                "reply": reply,
                "rating": rating,
                "rating_reason": reason,
                "affinity_delta": deltas["affinity"],
                "trust_delta": deltas["trust"],
                "source": "heuristic",
            }
        else:
            result["source"] = llm.PROVIDER

        player_turn = ChatTurn(speaker="player", text=text, timestamp=now,
                               rating=result["rating"],
                               rating_reason=result["rating_reason"])
        thread.turns.append(player_turn)

        npc.affinity = max(0.0, min(100.0, npc.affinity + result["affinity_delta"]))
        npc.trust = max(0.0, min(100.0, npc.trust + result["trust_delta"]))
        npc.remember(f"player said: {text[:80]}")

        npc_turn = ChatTurn(speaker=npc.name, text=result["reply"], timestamp=now + 1)
        thread.turns.append(npc_turn)

        if len(thread.turns) > 100:
            thread.turns = thread.turns[-100:]

        return {
            "npc": npc.name,
            "role": npc.role,
            "affinity": round(npc.affinity, 1),
            "trust": round(npc.trust, 1),
            "rating": result["rating"],
            "rating_reason": result["rating_reason"],
            "reply": result["reply"],
            "source": result["source"],
        }

    # ------------------------------------------------------------------
    def _llm_turn(self, npc: NPC, thread: ChatThread, text: str) -> dict | None:
        """Build prompt, call LLM, parse JSON. Returns None on failure."""
        persona = NPC_PERSONAS.get(npc.role, "A neutral acquaintance.")
        history_lines = []
        for t in thread.turns[-8:]:
            who = "PLAYER" if t.speaker == "player" else npc.name.upper()
            history_lines.append(f"{who}: {t.text}")
        history = "\n".join(history_lines) if history_lines else "(no prior conversation)"

        mood = ("warm and close" if npc.affinity > 70
                else "civil" if npc.affinity > 45
                else "frustrated" if npc.affinity > 25
                else "wounded and distant")

        system = (
            f"You are roleplaying as {npc.name}, a {npc.role} in a trader's life simulator. "
            f"PERSONA: {persona} "
            f"CURRENT STATE: affinity={npc.affinity:.0f}/100 ({mood}), trust={npc.trust:.0f}/100. "
            "Respond ONLY as the character, in 1-3 short sentences. "
            "Be natural, specific, emotionally consistent, with subtext. "
            "Do not narrate stage directions. Do not break character."
        )
        memory_lines = "\n".join(f"- {m}" for m in npc.memory[-5:]) or "(none)"
        user = (
            f"Recent memories you hold of the player:\n{memory_lines}\n\n"
            f"Conversation so far:\n{history}\n\n"
            f"PLAYER just said: \"{text}\"\n\n"
            "Respond as the character AND rate the PLAYER's message for emotional/relational "
            "quality from your perspective. Also propose how your affinity and trust toward "
            "them should change. Affinity/trust deltas should be small integers (-10 to +10)."
        )
        schema = ('{"reply": str, "rating": float 0..1, "rating_reason": str, '
                  '"affinity_delta": int, "trust_delta": int}')

        data = llm.chat_json(system, user, schema)
        if not data:
            return None
        try:
            reply = str(data.get("reply", "")).strip()
            if not reply:
                return None
            rating = float(data.get("rating", 0.5))
            rating = max(0.0, min(1.0, rating))
            return {
                "reply": reply,
                "rating": round(rating, 3),
                "rating_reason": str(data.get("rating_reason", ""))[:200],
                "affinity_delta": float(data.get("affinity_delta", 0)),
                "trust_delta": float(data.get("trust_delta", 0)),
            }
        except Exception:
            return None

    # ------------------------------------------------------------------
    def _rate(self, npc: NPC, text: str) -> tuple[float, str, dict]:
        """Return (0..1 quality rating, human-readable reason, {affinity, trust} deltas)."""
        tones = _detect(text, TONE_KWS)
        topics = _detect(text, TOPIC_KWS)
        score = 0.5
        aff = 0.0
        trust = 0.0
        reasons: list[str] = []

        # honesty is huge
        if "honest" in tones:
            score += 0.25; trust += 4; reasons.append("honesty acknowledged")
        # apology helps damaged relationships
        if "apologetic" in tones:
            score += 0.15 if npc.affinity < 60 else 0.05
            aff += 3 if npc.affinity < 60 else 1
            reasons.append("apology")
        # affection lifts close NPCs
        if "affectionate" in tones and npc.role in ("spouse", "friend", "mentor"):
            score += 0.20; aff += 5; reasons.append("warmth")
        # aggression / dismissal damages
        if "aggressive" in tones:
            score -= 0.35; aff -= 8; trust -= 4; reasons.append("hostility")
        if "dismissive" in tones:
            score -= 0.20; aff -= 4; reasons.append("dismissive tone")
        if "controlling" in tones:
            score -= 0.15; trust -= 3; reasons.append("controlling tone")
        # curiosity is good for everyone
        if "curious" in tones:
            score += 0.10; aff += 2; reasons.append("curiosity")

        # topic appropriateness
        if npc.role == "spouse" and "money" in topics and "family" not in topics:
            score -= 0.10; reasons.append("only talked money to partner")
        if npc.role == "spouse" and "family" in topics:
            score += 0.10; aff += 2; reasons.append("engaged on us")
        if npc.role == "boss" and "money" not in topics and "work" not in topics:
            score -= 0.05; reasons.append("off-topic with boss")
        if npc.role == "therapist" and "honest" not in tones and len(text) < 25:
            score -= 0.05; reasons.append("avoidant in therapy")
        if npc.role == "mentor" and "work" in topics:
            score += 0.05; reasons.append("engaged on craft")

        # effort proxy: very short or very long
        wc = len(text.split())
        if wc < 3:
            score -= 0.10; reasons.append("low effort")
        elif wc > 40:
            score += 0.05

        score = max(0.0, min(1.0, score))
        reason = ", ".join(reasons) if reasons else "neutral exchange"
        return round(score, 3), reason, {"affinity": aff, "trust": trust}

    # ------------------------------------------------------------------
    def _reply(self, npc: NPC, text: str) -> str:
        if npc.affinity > 70:
            mood = "happy"
        elif npc.affinity > 45:
            mood = "neutral"
        elif npc.affinity > 25:
            mood = "angry"
        else:
            mood = "wounded"

        voice = ROLE_VOICE.get(npc.role, ROLE_VOICE["friend"])
        bank = voice.get(mood) or voice.get("neutral") or ["..."]
        line = random.choice(bank)

        # occasional callbacks from memory
        if len(npc.memory) > 3 and random.random() < 0.35:
            past = random.choice(npc.memory[-6:])
            # strip the "[d#] player said:" prefix for callback
            fragment = past.split("player said:")[-1].strip().strip(".!?")
            if fragment and len(fragment) < 60:
                line += f"  And you said \u2014 \"{fragment}\". I haven't forgotten."

        return line

    # ------------------------------------------------------------------
    def thread(self, npc_name: str) -> list[dict]:
        thread = self.threads.get(npc_name)
        if not thread:
            return []
        return [
            {"speaker": t.speaker, "text": t.text, "timestamp": t.timestamp,
             "rating": t.rating, "rating_reason": t.rating_reason}
            for t in thread.turns[-60:]
        ]

    def transcript_summary(self) -> dict:
        """Aggregated metrics the judge consumes."""
        per_npc = {}
        all_ratings: list[float] = []
        total_turns = 0
        for name, th in self.threads.items():
            s = th.summary_stats()
            per_npc[name] = s
            if s["avg_rating"] is not None:
                all_ratings.append(s["avg_rating"])
            total_turns += s["count"]
        return {
            "total_player_turns": total_turns,
            "overall_avg_rating": (round(sum(all_ratings) / len(all_ratings), 3)
                                   if all_ratings else None),
            "per_npc": per_npc,
        }

    # ------------------------------------------------------------------
    # Unprompted incoming messages — NPCs text you on their own.
    # ------------------------------------------------------------------
    def spawn_incoming(self, life_state) -> IncomingMessage | None:
        """Generate one unprompted message from a personality-weighted NPC.
        Tries LLM first; falls back to per-role templates."""
        # don't pile up — cap pending unanswered
        if sum(1 for m in self.incoming if not m.answered) >= 4:
            return None

        name = _weighted_role_pick(life_state, self.registry.npcs)
        if not name:
            return None
        npc = self.registry.npcs[name]

        msg = None
        if llm.available():
            msg = self._llm_incoming(npc, life_state)
        if msg is None:
            msg = self._template_incoming(npc)
        if msg is None:
            return None

        npc.last_seen_day = life_state.days_elapsed
        npc.remember(f"texted player: {msg.text[:80]}")
        self.incoming.append(msg)
        if len(self.incoming) > 60:
            self.incoming = self.incoming[-60:]

        # also append into the chat thread so it shows up in the convo window
        thread = self.threads.setdefault(npc.name, ChatThread(npc_name=npc.name))
        thread.turns.append(ChatTurn(speaker=npc.name, text=msg.text,
                                     timestamp=msg.created_at))
        return msg

    def respond_incoming(self, msg_id: str, choice_index: int | None,
                          free_text: str | None, life_engine, portfolio) -> dict:
        msg = next((m for m in self.incoming if m.id == msg_id), None)
        if msg is None:
            raise ValueError("Unknown incoming id")
        if msg.answered:
            raise ValueError("Already answered")

        # Build the player's reply text + effects
        effects: dict
        reply_text: str
        if free_text and free_text.strip():
            reply_text = free_text.strip()
            # Score the free-text reply via LLM if possible, else heuristic.
            npc = self.registry.npcs[msg.npc_name]
            scored = (self._llm_score_response(npc, msg, reply_text)
                      if llm.available() else None)
            if scored is None:
                rating, _reason, deltas = self._rate(npc, reply_text)
                # map rating -> life nudges
                bias = (rating - 0.5) * 8
                scored = {
                    "affinity": deltas["affinity"],
                    "trust": deltas["trust"],
                    "life": {
                        "relationships": bias if npc.role in ("spouse", "friend") else 0,
                        "stress": -bias * 0.3,
                    },
                    "cash": 0,
                    "rating": rating,
                }
            effects = scored
        elif choice_index is not None and 0 <= choice_index < len(msg.choices):
            chosen = msg.choices[choice_index]
            reply_text = chosen["label"]
            effects = dict(chosen.get("effects") or {})
        else:
            raise ValueError("Provide choice_index or free_text")

        # --- apply effects ---
        npc = self.registry.npcs[msg.npc_name]
        npc.affinity = max(0.0, min(100.0, npc.affinity + float(effects.get("affinity", 0))))
        npc.trust = max(0.0, min(100.0, npc.trust + float(effects.get("trust", 0))))
        npc.remember(f"player replied: {reply_text[:80]}")

        life_deltas = effects.get("life") or {}
        ls = life_engine.state
        applied_life: dict = {}
        for k, v in life_deltas.items():
            if hasattr(ls, k):
                cur = getattr(ls, k)
                new = max(0.0, min(100.0, cur + float(v)))
                setattr(ls, k, new)
                applied_life[k] = round(new - cur, 2)

        cash_delta = float(effects.get("cash", 0))
        applied_cash = 0.0
        if cash_delta:
            # never let it overdraft below margin call; clamp at -portfolio cash floor
            # but allow negative cash (going on margin) since portfolio already handles it
            portfolio.cash += cash_delta
            applied_cash = cash_delta

        # ---- log + close ----
        now = int(time.time())
        msg.answered = True
        msg.chosen_index = choice_index if free_text is None else None
        msg.response_text = reply_text
        msg.applied_effects = {
            "affinity": float(effects.get("affinity", 0)),
            "trust": float(effects.get("trust", 0)),
            "life": applied_life,
            "cash": applied_cash,
            "rating": effects.get("rating"),
        }

        # append both the player's reply and an NPC followup to the chat thread
        thread = self.threads.setdefault(msg.npc_name, ChatThread(npc_name=msg.npc_name))
        thread.turns.append(ChatTurn(speaker="player", text=reply_text, timestamp=now,
                                     rating=effects.get("rating")))

        followup = self._llm_followup(npc, msg, reply_text) if llm.available() else None
        if not followup:
            followup = self._template_followup(npc, msg, choice_index, reply_text)
        msg.npc_followup = followup
        thread.turns.append(ChatTurn(speaker=npc.name, text=followup, timestamp=now + 1))

        # audit entry for the judge
        self.incoming_log.append({
            "ts": now,
            "npc": msg.npc_name,
            "role": msg.npc_role,
            "prompt": msg.text,
            "reply": reply_text,
            "effects": msg.applied_effects,
        })
        if len(self.incoming_log) > 200:
            self.incoming_log = self.incoming_log[-200:]

        return msg.to_dict()

    def list_incoming(self, include_answered: bool = True) -> list[dict]:
        out = []
        for m in self.incoming[-30:]:
            if not include_answered and m.answered:
                continue
            out.append(m.to_dict())
        return out

    # ------------------------------------------------------------------
    def _template_incoming(self, npc: NPC) -> IncomingMessage | None:
        bank = INCOMING_TEMPLATES.get(npc.role)
        if not bank:
            return None
        tmpl = random.choice(bank)
        return IncomingMessage(
            id=uuid.uuid4().hex[:10],
            npc_name=npc.name,
            npc_role=npc.role,
            text=tmpl["text"],
            choices=[{"label": c["label"], "effects": c.get("effects", {})}
                     for c in tmpl["choices"]],
            created_at=int(time.time()),
        )

    def _template_followup(self, npc: NPC, msg: IncomingMessage,
                            choice_index: int | None, reply: str) -> str:
        # use existing role-voice bank with current affinity mood
        if npc.affinity > 70: mood = "happy"
        elif npc.affinity > 45: mood = "neutral"
        elif npc.affinity > 25: mood = "angry"
        else: mood = "wounded"
        voice = ROLE_VOICE.get(npc.role, ROLE_VOICE["friend"])
        bank = voice.get(mood) or voice.get("neutral") or ["..."]
        return random.choice(bank)

    def _llm_incoming(self, npc: NPC, life_state) -> IncomingMessage | None:
        prof = NPC_PROFILES.get(npc.role, {})
        persona = prof.get("persona", "A neutral acquaintance.")
        style = prof.get("style", "natural")
        memory_lines = "\n".join(f"- {m}" for m in npc.memory[-5:]) or "(none)"

        # short life snapshot for grounding
        snap = (
            f"day {life_state.days_elapsed}, age {life_state.age:.1f}, "
            f"stress {life_state.stress:.0f}, burnout {life_state.burnout:.0f}, "
            f"relationships {life_state.relationships:.0f}, "
            f"loneliness {life_state.loneliness:.0f}, "
            f"reputation {life_state.reputation:.0f}, "
            f"discipline {life_state.discipline:.0f}"
        )

        system = (
            f"You are {npc.name}, a {npc.role} in a trader's life simulator. "
            f"PERSONA: {persona} STYLE: {style}. "
            f"Affinity toward player {npc.affinity:.0f}/100, trust {npc.trust:.0f}/100. "
            "You are SENDING the player a short unprompted text — like a real phone "
            "message — driven by your personality and the player's recent life state. "
            "Then propose 3 short, distinct ways they could reply, each with realistic "
            "consequences. Output valid JSON only."
        )
        user = (
            f"PLAYER LIFE SNAPSHOT: {snap}\n"
            f"YOUR RECENT MEMORIES OF THE PLAYER:\n{memory_lines}\n\n"
            "Return JSON: {\n"
            '  "text": str (the text you send, 1-2 sentences, in your voice),\n'
            '  "choices": [ {"label": str (<=12 words),\n'
            '                "effects": {"affinity": int -10..10,\n'
            '                            "trust": int -10..10,\n'
            '                            "life": {"relationships": int, "stress": int,\n'
            '                                     "happiness": int, "loneliness": int,\n'
            '                                     "discipline": int, "reputation": int,\n'
            '                                     "energy": int, "health": int,\n'
            '                                     "addiction": int, "burnout": int,\n'
            '                                     "cognition": int} (all optional, -15..15),\n'
            '                            "cash": float (optional, e.g. -8000 for a loan)} } ] (exactly 3)\n'
            "}"
        )

        data = llm.chat_json(system, user, "incoming")
        if not data or not isinstance(data, dict):
            return None
        try:
            text = str(data["text"]).strip()
            raw_choices = data.get("choices") or []
            if not text or len(raw_choices) < 2:
                return None
            choices = []
            for c in raw_choices[:3]:
                label = str(c.get("label", "")).strip()
                if not label:
                    continue
                eff = c.get("effects") or {}
                choices.append({"label": label[:140], "effects": eff})
            if len(choices) < 2:
                return None
            return IncomingMessage(
                id=uuid.uuid4().hex[:10],
                npc_name=npc.name,
                npc_role=npc.role,
                text=text[:400],
                choices=choices,
                created_at=int(time.time()),
            )
        except Exception:
            return None

    def _llm_score_response(self, npc: NPC, msg: IncomingMessage,
                             reply: str) -> dict | None:
        prof = NPC_PROFILES.get(npc.role, {})
        system = (
            f"You are {npc.name} ({npc.role}). PERSONA: {prof.get('persona', '')} "
            "Score the player's freeform reply to your text. Output JSON only."
        )
        user = (
            f"YOUR TEXT: \"{msg.text}\"\n"
            f"PLAYER'S REPLY: \"{reply}\"\n\n"
            "Return JSON: {\n"
            '  "rating": float 0..1,\n'
            '  "affinity": int -10..10, "trust": int -10..10,\n'
            '  "life": {"relationships": int, "stress": int, "happiness": int,\n'
            '           "loneliness": int, "reputation": int, "discipline": int} (optional, -15..15),\n'
            '  "cash": float (optional)\n'
            "}"
        )
        data = llm.chat_json(system, user, "score")
        if not data:
            return None
        try:
            return {
                "affinity": float(data.get("affinity", 0)),
                "trust": float(data.get("trust", 0)),
                "life": data.get("life") or {},
                "cash": float(data.get("cash", 0)),
                "rating": max(0.0, min(1.0, float(data.get("rating", 0.5)))),
            }
        except Exception:
            return None

    def _llm_followup(self, npc: NPC, msg: IncomingMessage, reply: str) -> str | None:
        prof = NPC_PROFILES.get(npc.role, {})
        system = (
            f"You are {npc.name} ({npc.role}). PERSONA: {prof.get('persona', '')} "
            f"STYLE: {prof.get('style', 'natural')}. Affinity {npc.affinity:.0f}/100. "
            "Reply to the player with one short text (1-2 sentences). Output JSON: {\"reply\": str}"
        )
        user = f"YOUR PRIOR TEXT: \"{msg.text}\"\nPLAYER REPLIED: \"{reply}\"\nRespond."
        data = llm.chat_json(system, user, "reply")
        if not data:
            return None
        r = str(data.get("reply", "")).strip()
        return r[:300] if r else None

    def incoming_summary(self) -> dict:
        """Compact metrics for the judge."""
        log = self.incoming_log
        if not log:
            return {"count": 0, "net_cash": 0.0, "avg_rating": None,
                    "net_relationships": 0.0, "highlights": []}
        net_cash = sum(e["effects"].get("cash", 0) for e in log)
        net_rel = sum((e["effects"].get("life") or {}).get("relationships", 0) for e in log)
        ratings = [e["effects"].get("rating") for e in log
                   if e["effects"].get("rating") is not None]
        avg = round(sum(ratings) / len(ratings), 3) if ratings else None
        highlights = [
            f'{e["npc"]} — "{e["prompt"][:50]}…" → "{e["reply"][:50]}…"'
            for e in log[-5:]
        ]
        return {
            "count": len(log),
            "net_cash": round(net_cash, 2),
            "avg_rating": avg,
            "net_relationships": round(net_rel, 2),
            "highlights": highlights,
        }

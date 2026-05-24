import {
  SEED_UNIVERSE, EVENT_TEMPLATES, NPC_ROSTER,
  POSITIVE_HEADLINES, NEGATIVE_HEADLINES, MACRO_HEADLINES, BODY_FRAGMENTS,
  type AssetClass,
} from './seed';

const REGIMES: Record<string, { drift: number; volMult: number }> = {
  bull:   { drift: 0.00004,  volMult: 1.0 },
  calm:   { drift: 0.00000,  volMult: 0.8 },
  bear:   { drift: -0.00008, volMult: 1.5 },
  crisis: { drift: -0.0004,  volMult: 3.0 },
};

const MARGIN_REQUIREMENT = 0.50;
const LEVERAGE = 1 / MARGIN_REQUIREMENT;
const DAILY_MARGIN_RATE = 0.12 / 365;
const COMMISSION_PER_TRADE = 1.0;
const COMMISSION_BPS = 0.0005;
const SLIPPAGE_BPS = 0.0008;

function randn(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function clip(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, v));
}

function pickOne<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

interface Candle { t: number; o: number; h: number; l: number; c: number; v: number; }

interface SymbolState {
  symbol: string;
  asset_class: AssetClass;
  price: number;
  open_price: number;
  sigma: number;
  spread_bps: number;
  volume: number;
  candle_open: number;
  candle_high: number;
  candle_low: number;
  candle_start: number;
  history: Candle[];
}

interface Quote {
  symbol: string;
  last: number;
  bid: number;
  ask: number;
  change: number;
  change_pct: number;
  volume: number;
  asset_class: AssetClass;
}

interface PositionRec { qty: number; avg: number; realized: number; }

interface Position {
  symbol: string; qty: number; avg_price: number; last: number;
  unrealized_pnl: number; realized_pnl: number;
}

interface PortfolioSnapshot {
  cash: number; equity: number; buying_power: number; margin_used: number;
  day_pnl: number; total_pnl: number; positions: Position[];
}

interface NewsItem {
  id: string; timestamp: number; headline: string; body: string;
  tickers: string[]; sentiment: number; severity: number;
}

interface LifeStats {
  age: number; health: number; energy: number; stress: number; happiness: number;
  discipline: number; relationships: number; reputation: number; cognition: number;
  addiction: number; burnout: number; loneliness: number;
}

interface LifeEvent {
  id: string; day: number; title: string; description: string; choices: string[];
}

interface ChatTurn {
  speaker: string; text: string; timestamp: number;
  rating: number | null; rating_reason: string | null;
}

interface NpcRec {
  name: string; role: string; affinity: number; trust: number; memory: string[];
  thread: ChatTurn[];
}

interface IncomingChoice { label: string; }
interface IncomingApplied {
  affinity: number; trust: number;
  life: Record<string, number>; cash: number; rating?: number | null;
}
interface IncomingMessage {
  id: string;
  npc_name: string;
  npc_role: string;
  text: string;
  created_at: number;
  free_text_allowed: boolean;
  answered: boolean;
  chosen_index: number | null;
  response_text: string | null;
  applied_effects: IncomingApplied | null;
  npc_followup: string | null;
  choices: IncomingChoice[];
  effect_options: IncomingApplied[];
}

type Listener = (msg: any) => void;

const CANDLE_SECONDS = 60;
const TICK_MS = 1000;
const NEWS_INTERVAL_MS = 5000;
const LIFE_DAY_MS = 10_000;
const INCOMING_DELAY_MS = 15_000;
const INCOMING_INTERVAL_MS = 40_000;

const INCOMING_TEMPLATES: Array<{
  role: string;
  text: string;
  choices: Array<{ label: string; effects: IncomingApplied }>;
  free_text_allowed?: boolean;
  followup?: string;
}> = [
  {
    role: 'spouse',
    text: 'Are you coming home for dinner or is it another late night?',
    choices: [
      { label: "I'll be home", effects: { affinity: 6, trust: 4, life: { relationships: 5, happiness: 3, loneliness: -4 }, cash: 0 } },
      { label: 'Markets are moving', effects: { affinity: -6, trust: -3, life: { relationships: -5, loneliness: 4, stress: 3 }, cash: 0 } },
      { label: "I'll order food in for us", effects: { affinity: 3, trust: 2, life: { relationships: 2 }, cash: -45 } },
    ],
    free_text_allowed: true,
    followup: 'Thanks for letting me know.',
  },
  {
    role: 'friend',
    text: 'Bar tonight? Half the desk is going.',
    choices: [
      { label: 'See you there', effects: { affinity: 5, trust: 2, life: { relationships: 4, happiness: 4, loneliness: -5, energy: -2 }, cash: -60 } },
      { label: 'Next time', effects: { affinity: -2, trust: 0, life: { relationships: -1, loneliness: 2 }, cash: 0 } },
      { label: 'Working late, sorry', effects: { affinity: -3, trust: 0, life: { relationships: -2, loneliness: 3 }, cash: 0 } },
    ],
    free_text_allowed: true,
  },
  {
    role: 'boss',
    text: 'Risk metrics on my desk by 8am. No surprises.',
    choices: [
      { label: 'Already done', effects: { affinity: 4, trust: 6, life: { reputation: 4, discipline: 3, stress: 2 }, cash: 0 } },
      { label: 'Tight, but yes', effects: { affinity: 1, trust: 2, life: { reputation: 1, stress: 4 }, cash: 0 } },
      { label: 'Can it wait?', effects: { affinity: -6, trust: -4, life: { reputation: -5, discipline: -2 }, cash: 0 } },
    ],
  },
  {
    role: 'mentor',
    text: 'How is your conviction on the long book?',
    choices: [
      { label: 'High — thesis intact', effects: { affinity: 2, trust: 3, life: { cognition: 2, discipline: 2 }, cash: 0 } },
      { label: 'Trimming into strength', effects: { affinity: 3, trust: 4, life: { cognition: 3, discipline: 3 }, cash: 0 } },
      { label: 'Honestly, shaky', effects: { affinity: 2, trust: 2, life: { cognition: 1, stress: 3 }, cash: 0 } },
    ],
    free_text_allowed: true,
  },
  {
    role: 'rival',
    text: 'My book is up 14% this quarter. You?',
    choices: [
      { label: 'Numbers speak for themselves', effects: { affinity: -2, trust: -1, life: { reputation: 1, stress: 2 }, cash: 0 } },
      { label: 'Good for you', effects: { affinity: 1, trust: 1, life: { discipline: 1 }, cash: 0 } },
      { label: 'Send me the trades', effects: { affinity: -4, trust: -3, life: { reputation: -2, discipline: -1 }, cash: 0 } },
    ],
  },
  {
    role: 'recruiter',
    text: 'I have a seat at a $4B multi-strat. Interested?',
    choices: [
      { label: 'Set a call', effects: { affinity: 3, trust: 2, life: { reputation: 5, stress: 3 }, cash: 0 } },
      { label: 'Not right now', effects: { affinity: -1, trust: 0, life: {} as Record<string, number>, cash: 0 } },
      { label: 'What is the comp?', effects: { affinity: 2, trust: 1, life: { reputation: 2 }, cash: 0 } },
    ],
  },
  {
    role: 'therapist',
    text: 'How is the sleep?',
    choices: [
      { label: 'Holding steady', effects: { affinity: 2, trust: 3, life: { stress: -2, burnout: -2 }, cash: 0 } },
      { label: 'Worse — racing thoughts', effects: { affinity: 3, trust: 4, life: { stress: -3, burnout: -3, cognition: 1 }, cash: 0 } },
      { label: "I'm fine", effects: { affinity: 0, trust: -1, life: { stress: 2 }, cash: 0 } },
    ],
    free_text_allowed: true,
  },
];

export class MockEngine {
  symbols: Record<string, SymbolState> = {};
  regime: string = 'calm';
  regimeTimer = 0;
  positions: Record<string, PositionRec> = {};
  cash: number = 25_000;
  dayStartEquity: number = 25_000;
  startingEquity: number = 25_000;
  news: NewsItem[] = [];
  npcs: NpcRec[] = NPC_ROSTER.map(r => ({
    name: r.name, role: r.role, affinity: 50, trust: 40, memory: [], thread: [],
  }));
  incoming: IncomingMessage[] = [];
  life: {
    age: number; health: number; energy: number; stress: number; happiness: number;
    discipline: number; relationships: number; reputation: number; cognition: number;
    addiction: number; burnout: number; loneliness: number;
    days_elapsed: number; log: string[];
    pending_event: LifeEvent | null;
    pending_effects: Array<Record<string, number>> | null;
  } = {
    age: 22, health: 85, energy: 80, stress: 25, happiness: 65, discipline: 60,
    relationships: 60, reputation: 50, cognition: 80, addiction: 5, burnout: 10,
    loneliness: 20, days_elapsed: 0, log: [], pending_event: null, pending_effects: null,
  };
  pendingShocks: Record<string, number> = {};
  listeners: Set<Listener> = new Set();
  started = false;

  constructor() {
    const now = Math.floor(Date.now() / 1000);
    for (const row of SEED_UNIVERSE) {
      const s: SymbolState = {
        symbol: row.symbol,
        asset_class: row.asset_class,
        price: row.start,
        open_price: row.start,
        sigma: row.sigma,
        spread_bps: row.spread_bps,
        volume: 0,
        candle_open: row.start,
        candle_high: row.start,
        candle_low: row.start,
        candle_start: now - (now % CANDLE_SECONDS),
        history: [],
      };
      this.seedHistory(s, 240);
      this.symbols[row.symbol] = s;
    }
  }

  private seedHistory(s: SymbolState, n: number) {
    let px = s.price;
    const out: Candle[] = [];
    const t0 = Math.floor(Date.now() / 1000) - n * CANDLE_SECONDS;
    for (let i = 0; i < n; i++) {
      const o = px;
      const drift = randn() * s.sigma * 8;
      px = Math.max(0.01, px * (1 + drift));
      const h = Math.max(o, px) * (1 + Math.abs(randn() * s.sigma));
      const l = Math.min(o, px) * (1 - Math.abs(randn() * s.sigma));
      out.push({
        t: t0 + i * CANDLE_SECONDS,
        o: +o.toFixed(4),
        h: +h.toFixed(4),
        l: +l.toFixed(4),
        c: +px.toFixed(4),
        v: Math.floor(50_000 + Math.random() * 450_000),
      });
    }
    s.history = out;
    s.price = px;
    s.open_price = out[out.length - 1].o;
    s.candle_open = px;
    s.candle_high = px;
    s.candle_low = px;
  }

  subscribe(cb: Listener) { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  private emit(msg: any) { for (const cb of this.listeners) try { cb(msg); } catch { /* */ } }

  start() {
    if (this.started) return;
    this.started = true;
    setInterval(() => this.tick(), TICK_MS);
    setInterval(() => this.spawnNews(), NEWS_INTERVAL_MS);
    setInterval(() => this.advanceLifeDay(), LIFE_DAY_MS);
    setTimeout(() => {
      setInterval(() => this.spawnIncoming(), INCOMING_INTERVAL_MS);
    }, INCOMING_DELAY_MS);
  }

  private maybeRotateRegime() {
    this.regimeTimer++;
    if (this.regimeTimer < 600) return;
    this.regimeTimer = 0;
    const keys = ['bull', 'calm', 'bear', 'crisis'];
    const w = [0.35, 0.4, 0.2, 0.05];
    let r = Math.random();
    for (let i = 0; i < keys.length; i++) {
      r -= w[i];
      if (r <= 0) { this.regime = keys[i]; return; }
    }
    this.regime = 'calm';
  }

  private tick() {
    this.maybeRotateRegime();
    const reg = REGIMES[this.regime];
    const now = Math.floor(Date.now() / 1000);
    const updates: Quote[] = [];
    for (const s of Object.values(this.symbols)) {
      const shock = this.pendingShocks[s.symbol] || 0;
      delete this.pendingShocks[s.symbol];
      const mu = reg.drift + shock;
      const sigma = s.sigma * reg.volMult;
      const ret = mu + sigma * randn();
      s.price = Math.max(0.01, s.price * (1 + ret));
      s.volume += Math.floor(Math.abs(ret) * 1_000_000 + 100 + Math.random() * 1900);
      s.candle_high = Math.max(s.candle_high, s.price);
      s.candle_low = Math.min(s.candle_low, s.price);
      const bucket = now - (now % CANDLE_SECONDS);
      if (bucket > s.candle_start) {
        s.history.push({
          t: s.candle_start,
          o: +s.candle_open.toFixed(4),
          h: +s.candle_high.toFixed(4),
          l: +s.candle_low.toFixed(4),
          c: +s.price.toFixed(4),
          v: s.volume,
        });
        if (s.history.length > 1000) s.history = s.history.slice(-1000);
        s.candle_start = bucket;
        s.candle_open = s.price;
        s.candle_high = s.price;
        s.candle_low = s.price;
        s.volume = 0;
      }
      updates.push(this.quote(s));
    }
    this.emit({ type: 'quotes', regime: this.regime, data: updates, t: now, portfolio: this.snapshot() });
  }

  private quote(s: SymbolState): Quote {
    const half = (s.price * (s.spread_bps / 10_000)) / 2;
    const change = s.price - s.open_price;
    return {
      symbol: s.symbol,
      last: +s.price.toFixed(4),
      bid: +(s.price - half).toFixed(4),
      ask: +(s.price + half).toFixed(4),
      change: +change.toFixed(4),
      change_pct: s.open_price ? +((change / s.open_price) * 100).toFixed(3) : 0,
      volume: s.volume,
      asset_class: s.asset_class,
    };
  }

  quotes(): Quote[] { return Object.values(this.symbols).map(s => this.quote(s)); }
  candles(symbol: string, limit = 240): Candle[] {
    const s = this.symbols[symbol.toUpperCase()];
    if (!s) return [];
    return s.history.slice(-limit);
  }

  // -------- portfolio --------
  private quoteMap(): Record<string, Quote> {
    const map: Record<string, Quote> = {};
    for (const q of this.quotes()) map[q.symbol] = q;
    return map;
  }

  private positionsValue(qmap: Record<string, Quote>) {
    let v = 0;
    for (const [sym, p] of Object.entries(this.positions)) {
      const last = qmap[sym]?.last ?? p.avg;
      v += p.qty * last;
    }
    return v;
  }

  private grossExposure(qmap: Record<string, Quote>) {
    let g = 0;
    for (const [sym, p] of Object.entries(this.positions)) {
      const last = qmap[sym]?.last ?? p.avg;
      g += Math.abs(p.qty) * last;
    }
    return g;
  }

  private equity(qmap: Record<string, Quote>) { return this.cash + this.positionsValue(qmap); }

  snapshot(): PortfolioSnapshot {
    const qmap = this.quoteMap();
    const eq = this.equity(qmap);
    const gross = this.grossExposure(qmap);
    const marginUsed = Math.max(0, gross - Math.max(0, this.cash));
    const bp = Math.max(0, eq * LEVERAGE - gross);
    const positions: Position[] = Object.entries(this.positions).map(([sym, p]) => {
      const last = qmap[sym]?.last ?? p.avg;
      return {
        symbol: sym,
        qty: +p.qty.toFixed(6),
        avg_price: +p.avg.toFixed(4),
        last: +last.toFixed(4),
        unrealized_pnl: +((last - p.avg) * p.qty).toFixed(2),
        realized_pnl: +p.realized.toFixed(2),
      };
    });
    return {
      cash: +this.cash.toFixed(2),
      equity: +eq.toFixed(2),
      buying_power: +bp.toFixed(2),
      margin_used: +marginUsed.toFixed(2),
      day_pnl: +(eq - this.dayStartEquity).toFixed(2),
      total_pnl: +(eq - this.startingEquity).toFixed(2),
      positions,
    };
  }

  placeOrder(symbol: string, side: 'BUY' | 'SELL', qty: number, type: 'MARKET' | 'LIMIT' | 'STOP', limit?: number) {
    const qmap = this.quoteMap();
    const q = qmap[symbol];
    if (!q) throw new Error(`Unknown symbol ${symbol}`);
    let price: number;
    if (type === 'MARKET' || type === 'STOP') {
      const base = side === 'BUY' ? q.ask : q.bid;
      price = base * (1 + SLIPPAGE_BPS * (side === 'BUY' ? 1 : -1));
    } else {
      if (limit == null) throw new Error('Limit price required');
      const ref = side === 'BUY' ? q.ask : q.bid;
      if ((side === 'BUY' && limit < ref) || (side === 'SELL' && limit > ref)) {
        throw new Error('Limit price not marketable in this prototype');
      }
      price = limit;
    }
    const signed = side === 'BUY' ? qty : -qty;
    const notional = Math.abs(signed) * price;
    const commission = Math.max(COMMISSION_PER_TRADE, notional * COMMISSION_BPS);

    // buying power check
    const projectedGross = (() => {
      let g = 0; let touched = false;
      for (const [sym, p] of Object.entries(this.positions)) {
        const last = qmap[sym]?.last ?? p.avg;
        let pq = p.qty;
        if (sym === symbol) { pq += signed; touched = true; }
        g += Math.abs(pq) * last;
      }
      if (!touched) g += Math.abs(signed) * price;
      return g;
    })();
    const equityAfter = this.equity(qmap) - commission;
    const maxGross = equityAfter * LEVERAGE;
    if (projectedGross > maxGross + 1e-6) {
      throw new Error(`Insufficient buying power. Need $${projectedGross.toFixed(0)}, max $${maxGross.toFixed(0)} at ${LEVERAGE.toFixed(0)}x leverage.`);
    }

    let pos = this.positions[symbol] || { qty: 0, avg: 0, realized: 0 };
    const newQty = pos.qty + signed;
    if (pos.qty === 0 || (pos.qty > 0) === (signed > 0)) {
      const totalCost = pos.avg * pos.qty + price * signed;
      pos.avg = newQty !== 0 ? totalCost / newQty : 0;
    } else {
      const closing = Math.min(Math.abs(signed), Math.abs(pos.qty));
      const dir = pos.qty > 0 ? 1 : -1;
      pos.realized += (price - pos.avg) * closing * dir;
      if (Math.abs(signed) > Math.abs(pos.qty)) pos.avg = price;
    }
    pos.qty = newQty;
    if (Math.abs(pos.qty) < 1e-9) { pos.qty = 0; pos.avg = 0; }
    this.positions[symbol] = pos;
    this.cash -= signed * price + commission;
    return {
      order_id: uid(),
      symbol, side, qty,
      price: +price.toFixed(4),
      timestamp: Math.floor(Date.now() / 1000),
      commission: +commission.toFixed(2),
    };
  }

  // -------- news --------
  private spawnNews() {
    const universe = Object.keys(this.symbols);
    const macroBias: Record<string, number> = { bull: 0.6, calm: 0, bear: -0.4, crisis: -0.8 };
    const bias = macroBias[this.regime] ?? 0;
    const sentiment = Math.max(-1, Math.min(1, bias + randn() * 0.5));
    const isMacro = Math.random() < 0.25;
    let head: string; let tickers: string[]; let severity: number;
    if (isMacro) {
      head = pickOne(MACRO_HEADLINES);
      tickers = ['SPY', 'QQQ'];
      severity = 0.5 + Math.random() * 0.5;
    } else {
      const k = Math.random() < 0.5 ? 1 : 2;
      tickers = [];
      const pool = [...universe];
      for (let i = 0; i < k && pool.length; i++) {
        tickers.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      }
      const tmpl = pickOne(sentiment >= 0 ? POSITIVE_HEADLINES : NEGATIVE_HEADLINES);
      head = tmpl.replace('{sym}', tickers[0]);
      severity = 0.2 + Math.random() * 0.7;
    }
    const body = [pickOne(BODY_FRAGMENTS), pickOne(BODY_FRAGMENTS)].join(' ');
    const item: NewsItem = {
      id: uid(), timestamp: Math.floor(Date.now() / 1000),
      headline: head, body, tickers,
      sentiment: +sentiment.toFixed(2), severity: +severity.toFixed(2),
    };
    // apply shock
    const impulse = severity * sentiment * 0.01;
    for (const t of tickers) this.pendingShocks[t] = (this.pendingShocks[t] || 0) + impulse;
    this.news.push(item);
    if (this.news.length > 100) this.news = this.news.slice(-100);
    this.emit({ type: 'news', data: item });
  }

  newsList(): NewsItem[] { return this.news.slice(-50).reverse(); }

  // -------- life --------
  lifeStats(): LifeStats {
    const s = this.life;
    return {
      age: +s.age.toFixed(2),
      health: +s.health.toFixed(1),
      energy: +s.energy.toFixed(1),
      stress: +s.stress.toFixed(1),
      happiness: +s.happiness.toFixed(1),
      discipline: +s.discipline.toFixed(1),
      relationships: +s.relationships.toFixed(1),
      reputation: +s.reputation.toFixed(1),
      cognition: +s.cognition.toFixed(1),
      addiction: +s.addiction.toFixed(1),
      burnout: +s.burnout.toFixed(1),
      loneliness: +s.loneliness.toFixed(1),
    };
  }

  private advanceLifeDay() {
    const s = this.life;
    s.days_elapsed += 1;
    s.age += 1 / 365;
    s.energy = clip(s.energy + (Math.random() * 13 - 5) - s.burnout * 0.05);
    s.stress = clip(s.stress + (Math.random() * 8 - 3));
    s.health = clip(s.health - 0.01 - s.addiction * 0.02);
    s.cognition = clip(s.cognition - s.burnout * 0.02 - s.addiction * 0.03 + 0.05);
    s.happiness = clip(s.happiness + (s.relationships - s.loneliness - s.stress) * 0.01);
    s.burnout = clip(s.burnout - 0.3 + (s.stress - 50) * 0.02);
    s.loneliness = clip(s.loneliness + (40 - s.relationships) * 0.01);
    s.addiction = clip(s.addiction - 0.1);

    // accrue margin interest
    const qmap = this.quoteMap();
    const gross = this.grossExposure(qmap);
    const marginUsed = Math.max(0, gross - Math.max(0, this.cash));
    let interest = 0;
    if (marginUsed > 0) {
      interest = marginUsed * DAILY_MARGIN_RATE;
      this.cash -= interest;
    }
    this.dayStartEquity = this.equity(qmap);

    if (!s.pending_event) this.spawnLifeEvent();
    this.emit({
      type: 'life_tick',
      stats: this.lifeStats(),
      day: s.days_elapsed,
      pending_event: s.pending_event,
      npc_reactions: [],
      interest_charged: +interest.toFixed(2),
      portfolio: this.snapshot(),
    });
  }

  private spawnLifeEvent() {
    const tmpl = pickOne(EVENT_TEMPLATES);
    const evt: LifeEvent = {
      id: uid(),
      day: this.life.days_elapsed,
      title: tmpl.title,
      description: tmpl.description,
      choices: tmpl.choices,
    };
    this.life.pending_event = evt;
    this.life.pending_effects = tmpl.effects;
  }

  pendingEvent(): LifeEvent | null { return this.life.pending_event; }
  lifeLog(): string[] { return this.life.log.slice(-200); }

  decide(eventId: string, choiceIndex: number): { line: string; stats: LifeStats } {
    const evt = this.life.pending_event;
    if (!evt || evt.id !== eventId) throw new Error('No matching pending event');
    const effects = this.life.pending_effects || [];
    if (choiceIndex < 0 || choiceIndex >= effects.length) throw new Error('Invalid choice');
    const eff = effects[choiceIndex];
    const s = this.life as any;
    for (const [k, v] of Object.entries(eff)) {
      s[k] = clip((s[k] || 0) + (v as number));
    }
    const chosen = evt.choices[choiceIndex];
    const line = `Day ${s.days_elapsed}: ${evt.title} → ${chosen}`;
    this.life.log.push(line);
    this.life.pending_event = null;
    this.life.pending_effects = null;
    return { line, stats: this.lifeStats() };
  }

  // -------- chat / NPCs --------
  npcsSerialized() {
    return this.npcs.map(n => ({
      name: n.name, role: n.role, affinity: +n.affinity.toFixed(1),
      trust: +n.trust.toFixed(1), memory: n.memory.slice(-20),
    }));
  }

  chatThread(npcName: string) {
    const npc = this.npcs.find(n => n.name === npcName);
    if (!npc) return { thread: [], npc: null };
    return { thread: [...npc.thread], npc: this.npcsSerialized().find(n => n.name === npcName) || null };
  }

  chatSend(npcName: string, text: string) {
    const npc = this.npcs.find(n => n.name === npcName);
    if (!npc) throw new Error('Unknown NPC');
    const now = Date.now() / 1000;
    // simple heuristic rating: longer & positive words score higher
    const lower = text.toLowerCase();
    const pos = ['thanks', 'love', 'yes', 'agree', 'good', 'great', 'sorry', 'please'];
    const neg = ['no', 'busy', 'whatever', 'shut', 'hate', 'idiot', 'stupid'];
    let r = 0.5;
    for (const w of pos) if (lower.includes(w)) r += 0.08;
    for (const w of neg) if (lower.includes(w)) r -= 0.12;
    r = Math.max(0, Math.min(1, r + (Math.random() * 0.1 - 0.05)));
    const reason = r > 0.6 ? 'warm and present' : r < 0.4 ? 'curt or dismissive' : 'neutral';
    npc.affinity = clip(npc.affinity + (r - 0.5) * 12);
    npc.trust = clip(npc.trust + (r - 0.5) * 8);
    const reply = this.npcReply(npc, text, r);
    npc.thread.push({ speaker: 'player', text, timestamp: now, rating: +r.toFixed(2), rating_reason: reason });
    npc.thread.push({ speaker: npc.name, text: reply, timestamp: now + 0.01, rating: null, rating_reason: null });
    if (npc.thread.length > 100) npc.thread = npc.thread.slice(-100);
    return { ok: true, affinity: +npc.affinity.toFixed(1), trust: +npc.trust.toFixed(1), reply };
  }

  private npcReply(npc: NpcRec, _text: string, r: number) {
    const warm = [
      `That means a lot.`,
      `I appreciate you saying that.`,
      `Okay — let's stay in touch on this.`,
    ];
    const cold = [
      `Sure.`,
      `Got it.`,
      `Whatever you say.`,
    ];
    const neutral = [
      `Noted.`,
      `Right.`,
      `I hear you.`,
    ];
    if (r > 0.6) return pickOne(warm);
    if (r < 0.4) return pickOne(cold);
    return pickOne(neutral);
  }

  // -------- incoming --------
  private spawnIncoming() {
    const tmpl = pickOne(INCOMING_TEMPLATES);
    const npc = this.npcs.find(n => n.role === tmpl.role);
    if (!npc) return;
    const msg: IncomingMessage = {
      id: uid(),
      npc_name: npc.name,
      npc_role: npc.role,
      text: tmpl.text,
      created_at: Math.floor(Date.now() / 1000),
      free_text_allowed: !!tmpl.free_text_allowed,
      answered: false,
      chosen_index: null,
      response_text: null,
      applied_effects: null,
      npc_followup: tmpl.followup || null,
      choices: tmpl.choices.map(c => ({ label: c.label })),
      effect_options: tmpl.choices.map(c => c.effects),
    };
    this.incoming.unshift(msg);
    this.incoming = this.incoming.slice(0, 40);
    this.emit({ type: 'incoming', data: this.toClientIncoming(msg) });
  }

  private toClientIncoming(m: IncomingMessage) {
    const { effect_options: _eo, ...rest } = m;
    return rest;
  }

  listIncoming(includeAnswered: boolean) {
    const filtered = includeAnswered ? this.incoming : this.incoming.filter(m => !m.answered);
    return {
      incoming: filtered.map(m => this.toClientIncoming(m)),
      summary: { pending: this.incoming.filter(m => !m.answered).length },
    };
  }

  respondIncoming(id: string, choiceIndex: number | null, freeText: string | null) {
    const msg = this.incoming.find(m => m.id === id);
    if (!msg) throw new Error('Unknown incoming id');
    if (msg.answered) throw new Error('Already answered');
    let effects: IncomingApplied;
    if (choiceIndex == null) {
      // free-text response — neutral heuristic
      effects = { affinity: 1, trust: 1, life: {}, cash: 0, rating: 0.55 };
      msg.response_text = freeText;
    } else {
      if (choiceIndex < 0 || choiceIndex >= msg.effect_options.length) throw new Error('Invalid choice');
      effects = msg.effect_options[choiceIndex];
      msg.chosen_index = choiceIndex;
      msg.response_text = msg.choices[choiceIndex].label;
    }
    msg.answered = true;
    msg.applied_effects = effects;
    // apply effects
    const npc = this.npcs.find(n => n.name === msg.npc_name);
    if (npc) {
      npc.affinity = clip(npc.affinity + (effects.affinity || 0));
      npc.trust = clip(npc.trust + (effects.trust || 0));
    }
    if (effects.cash) this.cash += effects.cash;
    if (effects.life) {
      const s = this.life as any;
      for (const [k, v] of Object.entries(effects.life)) {
        if (typeof v === 'number') s[k] = clip((s[k] || 0) + v);
      }
    }
    const payload = {
      type: 'incoming_answered',
      data: { ...this.toClientIncoming(msg) },
      life: this.lifeStats(),
      portfolio: this.snapshot(),
      npcs: this.npcsSerialized(),
    };
    this.emit(payload);
    return payload;
  }

  // -------- judge --------
  judgeReport() {
    const snap = this.snapshot();
    const life = this.lifeStats();
    const finScore = Math.max(0, Math.min(1, (snap.total_pnl + 5000) / 20_000));
    const psyScore = (life.happiness - life.stress * 0.5 - life.burnout * 0.4) / 100;
    const relScore = (life.relationships - life.loneliness * 0.6) / 100;
    const ethics = 1 - life.addiction / 200;
    const meaning = (life.cognition + life.discipline) / 200;
    const score = Math.max(0, Math.min(1,
      0.25 * finScore + 0.25 * psyScore + 0.2 * relScore + 0.15 * ethics + 0.15 * meaning));

    const archetype =
      score > 0.75 ? 'The Disciplined Builder'
      : score > 0.55 ? 'The Striver'
      : score > 0.35 ? 'The Drifter'
      : 'The Burnout';

    return {
      archetype,
      score: +score.toFixed(3),
      financial: `Equity $${snap.equity.toFixed(0)} (PnL $${snap.total_pnl.toFixed(0)}). ${
        snap.total_pnl >= 0 ? 'You added value.' : 'You destroyed value.'} Risk used: $${snap.margin_used.toFixed(0)} margin.`,
      psychological: `Happiness ${life.happiness.toFixed(0)} | Stress ${life.stress.toFixed(0)} | Burnout ${life.burnout.toFixed(0)}. ${
        psyScore > 0.5 ? 'Your mind is intact.' : 'You are paying a psychic tax for the screens.'}`,
      relationships: `Relationships ${life.relationships.toFixed(0)} | Loneliness ${life.loneliness.toFixed(0)}. ${
        relScore > 0.4 ? 'The people in your life are still close.' : 'The screens have replaced the people.'}`,
      ethics: `Addiction load ${life.addiction.toFixed(0)}. Discipline ${life.discipline.toFixed(0)}. ${
        ethics > 0.85 ? 'You held the line.' : 'You compromised more than you wanted to.'}`,
      meaning: `Cognition ${life.cognition.toFixed(0)} | Discipline ${life.discipline.toFixed(0)}. ${
        meaning > 0.7 ? 'You sharpened the blade every day.' : 'You traded edge for noise.'}`,
      summary: archetype === 'The Disciplined Builder'
        ? 'A coherent life. Edge in markets, edge in self.'
        : archetype === 'The Striver'
        ? 'A working hypothesis. The trade is on.'
        : archetype === 'The Drifter'
        ? 'You are present without being decisive. The market is reading you.'
        : 'You won battles but lost the war for your own attention.',
    };
  }
}

export const engine = new MockEngine();

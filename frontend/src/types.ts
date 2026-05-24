export type AssetClass = 'EQUITY' | 'ETF' | 'CRYPTO' | 'FUTURE' | 'OPTION' | 'FX';

export interface Quote {
  symbol: string;
  last: number;
  bid: number;
  ask: number;
  change: number;
  change_pct: number;
  volume: number;
  asset_class: AssetClass;
}

export interface Candle { t: number; o: number; h: number; l: number; c: number; v: number; }

export interface Position {
  symbol: string; qty: number; avg_price: number; last: number;
  unrealized_pnl: number; realized_pnl: number;
}

export interface PortfolioSnapshot {
  cash: number; equity: number; buying_power: number; margin_used: number;
  day_pnl: number; total_pnl: number; positions: Position[];
}

export interface NewsItem {
  id: string; timestamp: number; headline: string; body: string;
  tickers: string[]; sentiment: number; severity: number;
}

export interface LifeStats {
  age: number; health: number; energy: number; stress: number; happiness: number;
  discipline: number; relationships: number; reputation: number; cognition: number;
  addiction: number; burnout: number; loneliness: number;
}

export interface LifeEvent {
  id: string; day: number; title: string; description: string; choices: string[];
}

export interface JudgeReport {
  archetype: string; score: number; financial: string; psychological: string;
  relationships: string; ethics: string; meaning: string; summary: string;
}

export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'MARKET' | 'LIMIT' | 'STOP';

export interface ChatTurn {
  speaker: string;
  text: string;
  timestamp: number;
  rating: number | null;
  rating_reason: string | null;
}

export interface NpcInfo {
  name: string;
  role: string;
  affinity: number;
  trust: number;
  memory: string[];
}

export interface IncomingChoice { label: string; }

export interface IncomingMessage {
  id: string;
  npc_name: string;
  npc_role: string;
  text: string;
  created_at: number;
  free_text_allowed: boolean;
  answered: boolean;
  chosen_index: number | null;
  response_text: string | null;
  applied_effects: {
    affinity: number;
    trust: number;
    life: Record<string, number>;
    cash: number;
    rating?: number | null;
  } | null;
  npc_followup: string | null;
  choices: IncomingChoice[];
}

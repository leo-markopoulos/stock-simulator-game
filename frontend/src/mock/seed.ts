export type AssetClass = 'EQUITY' | 'ETF' | 'CRYPTO' | 'FUTURE' | 'FX';

export interface SeedRow {
  symbol: string;
  asset_class: AssetClass;
  start: number;
  sigma: number;
  spread_bps: number;
}

export const SEED_UNIVERSE: SeedRow[] = [
  { symbol: 'AAPL',     asset_class: 'EQUITY', start: 225.40,    sigma: 0.0018, spread_bps: 6 },
  { symbol: 'MSFT',     asset_class: 'EQUITY', start: 430.10,    sigma: 0.0016, spread_bps: 6 },
  { symbol: 'NVDA',     asset_class: 'EQUITY', start: 138.25,    sigma: 0.0040, spread_bps: 10 },
  { symbol: 'TSLA',     asset_class: 'EQUITY', start: 248.90,    sigma: 0.0050, spread_bps: 12 },
  { symbol: 'AMZN',     asset_class: 'EQUITY', start: 195.60,    sigma: 0.0022, spread_bps: 7 },
  { symbol: 'META',     asset_class: 'EQUITY', start: 560.20,    sigma: 0.0026, spread_bps: 8 },
  { symbol: 'GOOGL',    asset_class: 'EQUITY', start: 175.30,    sigma: 0.0020, spread_bps: 6 },
  { symbol: 'AVGO',     asset_class: 'EQUITY', start: 168.40,    sigma: 0.0028, spread_bps: 8 },
  { symbol: 'AMD',      asset_class: 'EQUITY', start: 148.90,    sigma: 0.0042, spread_bps: 11 },
  { symbol: 'ORCL',     asset_class: 'EQUITY', start: 168.20,    sigma: 0.0024, spread_bps: 7 },
  { symbol: 'CRM',      asset_class: 'EQUITY', start: 290.10,    sigma: 0.0028, spread_bps: 8 },
  { symbol: 'ADBE',     asset_class: 'EQUITY', start: 515.40,    sigma: 0.0026, spread_bps: 8 },
  { symbol: 'NFLX',     asset_class: 'EQUITY', start: 745.80,    sigma: 0.0030, spread_bps: 9 },
  { symbol: 'JPM',      asset_class: 'EQUITY', start: 225.10,    sigma: 0.0018, spread_bps: 6 },
  { symbol: 'GS',       asset_class: 'EQUITY', start: 524.50,    sigma: 0.0022, spread_bps: 7 },
  { symbol: 'BAC',      asset_class: 'EQUITY', start: 44.20,     sigma: 0.0020, spread_bps: 6 },
  { symbol: 'BRK.B',    asset_class: 'EQUITY', start: 470.60,    sigma: 0.0014, spread_bps: 5 },
  { symbol: 'XOM',      asset_class: 'EQUITY', start: 118.40,    sigma: 0.0020, spread_bps: 6 },
  { symbol: 'CVX',      asset_class: 'EQUITY', start: 152.30,    sigma: 0.0020, spread_bps: 6 },
  { symbol: 'WMT',      asset_class: 'EQUITY', start: 82.60,     sigma: 0.0014, spread_bps: 5 },
  { symbol: 'KO',       asset_class: 'EQUITY', start: 70.20,     sigma: 0.0012, spread_bps: 5 },
  { symbol: 'DIS',      asset_class: 'EQUITY', start: 95.30,     sigma: 0.0024, spread_bps: 7 },
  { symbol: 'BA',       asset_class: 'EQUITY', start: 152.40,    sigma: 0.0035, spread_bps: 10 },
  { symbol: 'UNH',      asset_class: 'EQUITY', start: 580.20,    sigma: 0.0022, spread_bps: 7 },
  { symbol: 'LLY',      asset_class: 'EQUITY', start: 920.40,    sigma: 0.0028, spread_bps: 9 },
  { symbol: 'PFE',      asset_class: 'EQUITY', start: 28.90,     sigma: 0.0022, spread_bps: 6 },
  { symbol: 'GME',      asset_class: 'EQUITY', start: 22.50,     sigma: 0.0080, spread_bps: 18 },
  { symbol: 'AMC',      asset_class: 'EQUITY', start: 4.80,      sigma: 0.0090, spread_bps: 22 },
  { symbol: 'PLTR',     asset_class: 'EQUITY', start: 48.20,     sigma: 0.0055, spread_bps: 14 },
  { symbol: 'COIN',     asset_class: 'EQUITY', start: 235.40,    sigma: 0.0070, spread_bps: 16 },
  { symbol: 'HOOD',     asset_class: 'EQUITY', start: 38.90,     sigma: 0.0060, spread_bps: 14 },
  { symbol: 'RIVN',     asset_class: 'EQUITY', start: 12.40,     sigma: 0.0075, spread_bps: 18 },
  { symbol: 'SPY',      asset_class: 'ETF',    start: 580.45,    sigma: 0.0011, spread_bps: 3 },
  { symbol: 'QQQ',      asset_class: 'ETF',    start: 495.10,    sigma: 0.0014, spread_bps: 4 },
  { symbol: 'IWM',      asset_class: 'ETF',    start: 224.30,    sigma: 0.0020, spread_bps: 5 },
  { symbol: 'VTI',      asset_class: 'ETF',    start: 288.10,    sigma: 0.0012, spread_bps: 3 },
  { symbol: 'TLT',      asset_class: 'ETF',    start: 94.20,     sigma: 0.0018, spread_bps: 5 },
  { symbol: 'GLD',      asset_class: 'ETF',    start: 265.40,    sigma: 0.0014, spread_bps: 4 },
  { symbol: 'ARKK',     asset_class: 'ETF',    start: 52.80,     sigma: 0.0040, spread_bps: 10 },
  { symbol: 'BTC-USD',  asset_class: 'CRYPTO', start: 67250.00,  sigma: 0.0065, spread_bps: 20 },
  { symbol: 'ETH-USD',  asset_class: 'CRYPTO', start: 3450.00,   sigma: 0.0070, spread_bps: 22 },
  { symbol: 'SOL-USD',  asset_class: 'CRYPTO', start: 168.30,    sigma: 0.0090, spread_bps: 30 },
  { symbol: 'DOGE-USD', asset_class: 'CRYPTO', start: 0.142,     sigma: 0.0120, spread_bps: 40 },
  { symbol: 'ES=F',     asset_class: 'FUTURE', start: 5810.25,   sigma: 0.0012, spread_bps: 3 },
  { symbol: 'NQ=F',     asset_class: 'FUTURE', start: 20480.50,  sigma: 0.0014, spread_bps: 4 },
  { symbol: 'CL=F',     asset_class: 'FUTURE', start: 72.40,     sigma: 0.0028, spread_bps: 8 },
  { symbol: 'GC=F',     asset_class: 'FUTURE', start: 2640.20,   sigma: 0.0014, spread_bps: 5 },
  { symbol: 'NG=F',     asset_class: 'FUTURE', start: 2.80,      sigma: 0.0060, spread_bps: 15 },
  { symbol: 'EURUSD',   asset_class: 'FX',     start: 1.0840,    sigma: 0.0006, spread_bps: 2 },
  { symbol: 'USDJPY',   asset_class: 'FX',     start: 151.20,    sigma: 0.0008, spread_bps: 2 },
  { symbol: 'GBPUSD',   asset_class: 'FX',     start: 1.2640,    sigma: 0.0007, spread_bps: 2 },
];

export const EVENT_TEMPLATES: Array<{
  title: string;
  description: string;
  choices: string[];
  effects: Array<Record<string, number>>;
}> = [
  {
    title: 'All-nighter trading the Asia session',
    description: 'Volatility is spiking overseas. Do you stay up to chase it?',
    choices: ['Trade through the night', 'Sleep — discipline matters', 'Set alerts and rest'],
    effects: [
      { energy: -25, stress: 15, burnout: 10, discipline: -5, relationships: -3 },
      { energy: 5, discipline: 5, burnout: -3 },
      { energy: -3, discipline: 2, stress: 2 },
    ],
  },
  {
    title: 'Friend invites you to dinner',
    description: 'An old friend wants to catch up tonight.',
    choices: ['Go out', 'Cancel — focus on markets', 'Reschedule politely'],
    effects: [
      { happiness: 8, relationships: 6, loneliness: -8, energy: -3 },
      { relationships: -5, loneliness: 6, stress: 3 },
      { relationships: -1, loneliness: 1 },
    ],
  },
  {
    title: 'Recruiter from a hedge fund reaches out',
    description: "Your PnL hasn't gone unnoticed. They want a chat.",
    choices: ['Take the meeting', 'Ignore — stay independent', 'Negotiate hard'],
    effects: [
      { reputation: 10, stress: 4, cognition: 2 },
      { reputation: -2, discipline: 1 },
      { reputation: 5, stress: 6, discipline: 3 },
    ],
  },
  {
    title: 'Partner concerned about your screen time',
    description: "They say you've been distant. The market doesn't care.",
    choices: ['Apologize, plan a weekend away', 'Defend your grind', "Promise to change (don't)"],
    effects: [
      { relationships: 10, happiness: 5, stress: -3, energy: -3 },
      { relationships: -12, loneliness: 8, stress: 6 },
      { relationships: -3, discipline: -4, stress: 2 },
    ],
  },
  {
    title: 'Offer to take stimulants to grind harder',
    description: 'A peer offers you something to stay sharp through earnings season.',
    choices: ['Accept', 'Decline', 'Use just once'],
    effects: [
      { energy: 15, cognition: 5, addiction: 20, health: -8 },
      { discipline: 5, reputation: 1 },
      { energy: 6, addiction: 8, health: -3 },
    ],
  },
  {
    title: 'Workout routine slipping',
    description: "You haven't been to the gym in weeks.",
    choices: ['Commit to 5x/week', 'Skip — too busy', 'Hire a trainer'],
    effects: [
      { health: 10, energy: 8, stress: -5, discipline: 5 },
      { health: -5, energy: -3, happiness: -2 },
      { health: 12, discipline: 3, energy: 6 },
    ],
  },
  {
    title: 'Boss wants a 1-on-1',
    description: 'Your PM heard about your recent positions. Could be promotion. Could be the door.',
    choices: ['Walk in confident', 'Pre-empt with risk metrics', 'Cancel — too anxious'],
    effects: [
      { reputation: 6, stress: 5, discipline: 2 },
      { reputation: 10, discipline: 5, cognition: 2, stress: 3 },
      { reputation: -8, stress: 10, loneliness: 4 },
    ],
  },
  {
    title: 'Crypto pump in your DMs',
    description: 'A group chat is screaming about an alt-coin. FOMO is loud.',
    choices: ['Ape in with 20%', 'Take 1% as a lottery ticket', 'Mute the chat'],
    effects: [
      { discipline: -10, stress: 12, addiction: 6, reputation: -2 },
      { discipline: -2, stress: 3 },
      { discipline: 6, cognition: 2 },
    ],
  },
  {
    title: 'Spouse wants a baby',
    description: 'They brought it up again over dinner. Timing is never perfect.',
    choices: ["Yes — let's try", 'Not yet — career first', 'Deflect'],
    effects: [
      { relationships: 15, happiness: 10, stress: 6, loneliness: -10 },
      { relationships: -12, happiness: -4, loneliness: 6 },
      { relationships: -8, stress: 4, loneliness: 4 },
    ],
  },
  {
    title: 'Old friend asks for a loan',
    description: "$8k. They swear it's the last time.",
    choices: ['Give the money', 'Refuse politely', 'Give half, set boundaries'],
    effects: [
      { relationships: 5, reputation: 2, happiness: 2 },
      { relationships: -8, loneliness: 3, reputation: -2 },
      { relationships: 2, discipline: 3 },
    ],
  },
  {
    title: 'Insider tip via a fund manager',
    description: 'Material non-public information just landed in your inbox.',
    choices: ['Trade on it', 'Report it', 'Delete and forget'],
    effects: [
      { reputation: 5, stress: 20, discipline: -10 },
      { reputation: 8, discipline: 8, stress: -2 },
      { discipline: 4, stress: 2 },
    ],
  },
  {
    title: 'Sleep is collapsing',
    description: "You've averaged 4.5 hours for two weeks.",
    choices: ['Force 8 hours tonight', 'Push through earnings', 'Take sleeping pills'],
    effects: [
      { energy: 15, cognition: 6, stress: -8, burnout: -10 },
      { energy: -10, burnout: 12, cognition: -5, health: -3 },
      { energy: 8, addiction: 10, health: -4 },
    ],
  },
];

export const NPC_ROSTER: Array<{ name: string; role: string }> = [
  { name: 'Sasha',   role: 'spouse' },
  { name: 'Dmitri',  role: 'friend' },
  { name: 'Vance',   role: 'boss' },
  { name: 'Eleanor', role: 'mentor' },
  { name: 'Kade',    role: 'rival' },
  { name: 'Marlow',  role: 'recruiter' },
  { name: 'Dr. Yi',  role: 'therapist' },
];

export const POSITIVE_HEADLINES = [
  '{sym} surges as analysts upgrade outlook on stronger guidance',
  '{sym} rallies after blowout earnings beat estimates',
  'Hedge funds rotate into {sym} amid sector tailwinds',
  '{sym} unveils breakthrough product line, shares jump',
  'Insider buying detected at {sym}, sparking momentum',
];

export const NEGATIVE_HEADLINES = [
  '{sym} plunges on disappointing forward guidance',
  'Regulators probe {sym} over disclosure concerns',
  '{sym} misses on revenue; short interest spikes',
  'Major fund slashes {sym} position in latest 13F',
  '{sym} hit by supply chain disruption fears',
];

export const MACRO_HEADLINES = [
  'Fed signals hawkish pivot; risk assets retreat',
  'CPI prints hotter than expected, futures slide',
  'Treasury yields surge past key resistance',
  'Geopolitical tensions escalate; oil spikes',
  'VIX breaks 25 as institutional flows turn defensive',
  'Liquidity drains from credit markets; spreads widen',
];

export const BODY_FRAGMENTS = [
  'Traders cited shifting positioning and elevated gamma exposure.',
  'Options skew remains unusually steep, hinting at hedging demand.',
  'Quant flows appear to be reinforcing the move.',
  'Desk chatter points to forced unwinds at several funds.',
  'Retail sentiment on social platforms is overwhelmingly engaged.',
];

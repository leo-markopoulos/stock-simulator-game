import type {
  Candle, IncomingMessage, JudgeReport, LifeEvent, LifeStats, NewsItem,
  OrderSide, OrderType, PortfolioSnapshot, Quote,
} from './types';

const API = '';

async function j<T>(r: Response): Promise<T> {
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export const api = {
  quotes: () => fetch(`${API}/api/quotes`).then(j<Quote[]>),
  candles: (s: string, limit = 240) =>
    fetch(`${API}/api/candles/${s}?limit=${limit}`).then(j<Candle[]>),
  portfolio: () => fetch(`${API}/api/portfolio`).then(j<PortfolioSnapshot>),
  news: () => fetch(`${API}/api/news`).then(j<NewsItem[]>),
  life: () => fetch(`${API}/api/life`).then(j<LifeStats>),
  lifeEvent: () => fetch(`${API}/api/life/event`).then(
    j<{ event: LifeEvent | null; day: number; log: string[] }>),
  decide: (event_id: string, choice_index: number) =>
    fetch(`${API}/api/life/decide`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event_id, choice_index }),
    }).then(j<{ ok: boolean; log_line: string; stats: LifeStats }>),
  npcs: () => fetch(`${API}/api/npcs`).then(j<{ npcs: any[]; chatter: any[] }>),
  chatThread: (name: string) =>
    fetch(`${API}/api/chat/${encodeURIComponent(name)}`).then(j<any>),
  chatSend: (npc: string, text: string) =>
    fetch(`${API}/api/chat`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ npc, text }),
    }).then(j<any>),
  judge: () => fetch(`${API}/api/judge`).then(j<JudgeReport>),
  order: (symbol: string, side: OrderSide, qty: number, type: OrderType = 'MARKET',
          limit_price?: number) =>
    fetch(`${API}/api/order`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ symbol, side, qty, type, limit_price }),
    }).then(j<any>),
  incoming: (onlyPending = false) =>
    fetch(`${API}/api/incoming?only_pending=${onlyPending}`)
      .then(j<{ incoming: IncomingMessage[]; summary: any }>),
  incomingRespond: (id: string, choice_index: number | null, free_text?: string | null) =>
    fetch(`${API}/api/incoming/respond`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, choice_index, free_text }),
    }).then(j<any>),
};

export function connectWS(onMsg: (m: any) => void): WebSocket {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws`);
  ws.onmessage = (e) => {
    try { onMsg(JSON.parse(e.data)); } catch {}
  };
  return ws;
}

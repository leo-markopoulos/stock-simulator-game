import { engine } from './engine';

interface BodyInit { type: string; symbol?: string; side?: 'BUY' | 'SELL'; qty?: number; limit_price?: number;
  event_id?: string; choice_index?: number; npc?: string; text?: string; id?: string;
  free_text?: string | null; }

function jsonResponse(body: any, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function notFound(): Response { return new Response('not found', { status: 404 }); }

async function parseBody(init?: RequestInit): Promise<any> {
  if (!init?.body) return {};
  if (typeof init.body === 'string') {
    try { return JSON.parse(init.body); } catch { return {}; }
  }
  return {};
}

async function handleRequest(url: URL, init?: RequestInit): Promise<Response | null> {
  const path = url.pathname;
  const method = (init?.method || 'GET').toUpperCase();

  if (path === '/api/health') {
    return jsonResponse({
      ok: true, regime: engine.regime, t: Math.floor(Date.now() / 1000),
      llm: { provider: null, model: null },
    });
  }
  if (path === '/api/quotes' && method === 'GET') return jsonResponse(engine.quotes());
  if (path.startsWith('/api/candles/') && method === 'GET') {
    const symbol = decodeURIComponent(path.slice('/api/candles/'.length));
    const limit = +(url.searchParams.get('limit') || '240');
    const c = engine.candles(symbol, limit);
    if (!c.length) return jsonResponse({ detail: 'unknown symbol' }, 404);
    return jsonResponse(c);
  }
  if (path === '/api/portfolio' && method === 'GET') return jsonResponse(engine.snapshot());
  if (path === '/api/news' && method === 'GET') return jsonResponse(engine.newsList());
  if (path === '/api/life' && method === 'GET') return jsonResponse(engine.lifeStats());
  if (path === '/api/life/event' && method === 'GET') {
    return jsonResponse({
      event: engine.pendingEvent(),
      day: (engine as any).life.days_elapsed,
      log: engine.lifeLog(),
    });
  }
  if (path === '/api/life/decide' && method === 'POST') {
    const body = await parseBody(init);
    try {
      const r = engine.decide(body.event_id, body.choice_index);
      return jsonResponse({ ok: true, log_line: r.line, stats: r.stats });
    } catch (e: any) {
      return jsonResponse({ detail: e.message || String(e) }, 400);
    }
  }
  if (path === '/api/npcs' && method === 'GET') {
    return jsonResponse({ npcs: engine.npcsSerialized(), chatter: [] });
  }
  if (path.startsWith('/api/chat/') && method === 'GET') {
    const name = decodeURIComponent(path.slice('/api/chat/'.length));
    return jsonResponse(engine.chatThread(name));
  }
  if (path === '/api/chat' && method === 'POST') {
    const body = await parseBody(init);
    try {
      return jsonResponse(engine.chatSend(body.npc, body.text));
    } catch (e: any) {
      return jsonResponse({ detail: e.message || String(e) }, 400);
    }
  }
  if (path === '/api/incoming' && method === 'GET') {
    const includeAnswered = url.searchParams.get('only_pending') !== 'true';
    return jsonResponse(engine.listIncoming(includeAnswered));
  }
  if (path === '/api/incoming/respond' && method === 'POST') {
    const body = await parseBody(init);
    try {
      return jsonResponse(engine.respondIncoming(body.id, body.choice_index ?? null, body.free_text ?? null));
    } catch (e: any) {
      return jsonResponse({ detail: e.message || String(e) }, 400);
    }
  }
  if (path === '/api/judge' && method === 'GET') return jsonResponse(engine.judgeReport());
  if (path === '/api/order' && method === 'POST') {
    const body: BodyInit = await parseBody(init);
    try {
      const fill = engine.placeOrder(
        body.symbol!, body.side!, body.qty!, (body as any).type || 'MARKET', body.limit_price,
      );
      return jsonResponse(fill);
    } catch (e: any) {
      return jsonResponse({ detail: e.message || String(e) }, 400);
    }
  }
  if (path === '/api/llm/reload' && method === 'POST') {
    return jsonResponse({ ok: true, llm: { provider: null, model: null } });
  }
  return null;
}

class MockSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;
  readyState = 0;
  url: string;
  onopen: ((ev: any) => any) | null = null;
  onmessage: ((ev: any) => any) | null = null;
  onclose: ((ev: any) => any) | null = null;
  onerror: ((ev: any) => any) | null = null;
  binaryType: BinaryType = 'arraybuffer';
  protocol = '';
  extensions = '';
  bufferedAmount = 0;
  private unsub?: () => void;

  constructor(url: string) {
    this.url = url;
    setTimeout(() => {
      this.readyState = this.OPEN;
      this.onopen?.({ type: 'open', target: this });
      // initial snapshot
      const init = {
        type: 'init',
        quotes: engine.quotes(),
        portfolio: engine.snapshot(),
        life: engine.lifeStats(),
        day: (engine as any).life.days_elapsed,
        regime: engine.regime,
        news: engine.newsList(),
      };
      this.dispatchMessage(init);
      this.unsub = engine.subscribe((m) => this.dispatchMessage(m));
    }, 0);
  }

  private dispatchMessage(m: any) {
    if (this.readyState !== this.OPEN || !this.onmessage) return;
    this.onmessage({ data: JSON.stringify(m), type: 'message', target: this });
  }

  send(_data: any) { /* no-op: mock backend ignores client messages */ }
  close() {
    if (this.readyState === this.CLOSED) return;
    this.readyState = this.CLOSED;
    this.unsub?.();
    this.onclose?.({ type: 'close', code: 1000, reason: '', wasClean: true, target: this });
  }
  addEventListener(type: string, listener: any) {
    if (type === 'open') this.onopen = listener;
    else if (type === 'message') this.onmessage = listener;
    else if (type === 'close') this.onclose = listener;
    else if (type === 'error') this.onerror = listener;
  }
  removeEventListener() { /* simplified */ }
  dispatchEvent() { return true; }
}

let installed = false;

export function installMockBackend() {
  if (installed) return;
  installed = true;
  engine.start();

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      let url: URL;
      if (typeof input === 'string') {
        url = new URL(input, window.location.origin);
      } else if (input instanceof URL) {
        url = input;
      } else {
        url = new URL((input as Request).url, window.location.origin);
        init = init || { method: (input as Request).method };
      }
      if (url.pathname.startsWith('/api/')) {
        const res = await handleRequest(url, init);
        if (res) return res;
      }
    } catch { /* fall through */ }
    return originalFetch(input as any, init);
  };

  const OriginalWS = window.WebSocket;
  const Patched: any = function (url: string | URL, _protocols?: string | string[]) {
    const u = typeof url === 'string' ? url : url.toString();
    if (u.endsWith('/ws') || u.includes('/ws?') || u.match(/\/ws$/)) {
      return new MockSocket(u);
    }
    return new (OriginalWS as any)(url, _protocols);
  };
  Patched.CONNECTING = 0; Patched.OPEN = 1; Patched.CLOSING = 2; Patched.CLOSED = 3;
  Patched.prototype = MockSocket.prototype;
  window.WebSocket = Patched;
}

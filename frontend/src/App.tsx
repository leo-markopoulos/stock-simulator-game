import { useEffect, useRef, useState } from 'react';
import { api, connectWS } from './api';
import Watchlist from './components/Watchlist';
import Chart from './components/Chart';
import OrderTicket from './components/OrderTicket';
import Portfolio from './components/Portfolio';
import LifePanel from './components/LifePanel';
import News from './components/News';
import Chat from './components/Chat';
import Judge from './components/Judge';
import Incoming from './components/Incoming';
import Window, { WinState } from './components/Window';
import type {
  Candle, IncomingMessage, LifeEvent, LifeStats, NewsItem, PortfolioSnapshot, Quote,
} from './types';

const LAYOUT_KEY = 'apex.layout.v2';

const DEFAULT_WINDOWS: WinState[] = [
  { id: 'watchlist', title: 'Watchlist',     x:  10, y:  50, w: 240, h: 520, z: 1, visible: true, maximized: false },
  { id: 'chart',     title: 'Chart',         x: 260, y:  50, w: 680, h: 420, z: 2, visible: true, maximized: false },
  { id: 'ticket',    title: 'Order Ticket',  x: 950, y:  50, w: 300, h: 280, z: 3, visible: true, maximized: false },
  { id: 'portfolio', title: 'Portfolio',     x: 950, y: 340, w: 300, h: 380, z: 4, visible: true, maximized: false },
  { id: 'life',      title: 'Life',          x:1260, y:  50, w: 320, h: 580, z: 5, visible: true, maximized: false },
  { id: 'news',      title: 'News Terminal', x: 260, y: 480, w: 460, h: 240, z: 6, visible: true, maximized: false },
  { id: 'chat',      title: 'Conversations', x: 730, y: 480, w: 460, h: 240, z: 7, visible: true, maximized: false },
];

function loadLayout(): WinState[] {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return DEFAULT_WINDOWS;
    const saved = JSON.parse(raw) as WinState[];
    return DEFAULT_WINDOWS.map(d => saved.find(s => s.id === d.id) || d);
  } catch { return DEFAULT_WINDOWS; }
}

export default function App() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [selected, setSelected] = useState<string>('AAPL');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioSnapshot | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [life, setLife] = useState<LifeStats | null>(null);
  const [day, setDay] = useState(0);
  const [event, setEvent] = useState<LifeEvent | null>(null);
  const [regime, setRegime] = useState<string>('calm');
  const [connected, setConnected] = useState(false);
  const [llmStatus, setLlmStatus] = useState<{provider: string|null; model: string|null}>({provider: null, model: null});
  const [incoming, setIncoming] = useState<IncomingMessage[]>([]);
  const [wins, setWins] = useState<WinState[]>(loadLayout);
  const [zTop, setZTop] = useState<number>(() => Math.max(...loadLayout().map(w => w.z)) + 1);
  const wsContainer = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState({ w: 1600, h: 800 });

  useEffect(() => {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(wins));
  }, [wins]);

  useEffect(() => {
    function measure() {
      const el = wsContainer.current;
      if (el) setBounds({ w: el.clientWidth, h: el.clientHeight });
    }
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    (async () => {
      const [n, le, c, h] = await Promise.all([
        api.news(), api.lifeEvent(), api.candles(selected).catch(() => []),
        fetch('/api/health').then(r => r.json()).catch(() => null),
      ]);
      setNews(n); setEvent(le.event); setDay(le.day); setCandles(c);
      if (h?.llm) setLlmStatus(h.llm);
    })();
  }, []);

  useEffect(() => {
    api.candles(selected).then(setCandles).catch(() => setCandles([]));
  }, [selected]);

  useEffect(() => {
    const ws = connectWS((m) => {
      if (m.type === 'init') {
        setQuotes(m.quotes); setPortfolio(m.portfolio);
        setLife(m.life); setDay(m.day); setRegime(m.regime);
        setNews(m.news.slice().reverse());
      } else if (m.type === 'quotes') {
        setQuotes(m.data); setRegime(m.regime);
        if (m.portfolio) setPortfolio(m.portfolio);
      } else if (m.type === 'news') {
        setNews(prev => [m.data, ...prev].slice(0, 60));
      } else if (m.type === 'life_tick') {
        setLife(m.stats); setDay(m.day); setEvent(m.pending_event);
        if (m.portfolio) setPortfolio(m.portfolio);
      } else if (m.type === 'incoming') {
        setIncoming(prev => [m.data, ...prev].slice(0, 20));
      } else if (m.type === 'incoming_answered') {
        if (m.life) setLife(m.life);
        if (m.portfolio) setPortfolio(m.portfolio);
      }
    });
    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    return () => ws.close();
  }, []);

  function updateWin(id: string, patch: Partial<WinState>) {
    setWins(ws => ws.map(w => w.id === id ? { ...w, ...patch } : w));
  }
  function focusWin(id: string) {
    setWins(ws => {
      const top = Math.max(...ws.map(w => w.z));
      if (ws.find(w => w.id === id)?.z === top) return ws;
      const next = zTop + 1;
      setZTop(next);
      return ws.map(w => w.id === id ? { ...w, z: next } : w);
    });
  }
  function closeWin(id: string) { updateWin(id, { visible: false }); }
  function showWin(id: string) { updateWin(id, { visible: true }); focusWin(id); }
  function toggleMax(id: string) {
    setWins(ws => ws.map(w => {
      if (w.id !== id) return w;
      if (w.maximized && w.savedRect) {
        return { ...w, maximized: false, ...w.savedRect, savedRect: undefined };
      }
      return { ...w, maximized: true, savedRect: { x: w.x, y: w.y, w: w.w, h: w.h } };
    }));
    focusWin(id);
  }
  function resetLayout() {
    localStorage.removeItem(LAYOUT_KEY);
    setWins(DEFAULT_WINDOWS);
  }

  const quote = quotes.find(q => q.symbol === selected);
  const time = new Date().toLocaleTimeString();
  const regimeCls = `regime regime-${regime}`;

  function renderContent(id: string) {
    switch (id) {
      case 'watchlist': return <Watchlist quotes={quotes} selected={selected} onSelect={setSelected} />;
      case 'chart':     return <Chart symbol={selected} quote={quote} candles={candles} />;
      case 'ticket':    return <OrderTicket symbol={selected} quote={quote} />;
      case 'portfolio': return <Portfolio p={portfolio} />;
      case 'life':      return <LifePanel stats={life} day={day} pendingEvent={event}
                                          onDecided={(s) => { setLife(s); setEvent(null); }} />;
      case 'news':      return <News items={news} />;
      case 'chat':      return <Chat />;
      default:          return null;
    }
  }

  return (
    <div className="app">
      <div className="titlebar">
        <span className="brand">APEX TERMINAL</span>
        <span className="sep">│</span>
        <span className={regimeCls}>REGIME · {regime.toUpperCase()}</span>
        <span className="sep">│</span>
        <span className="dim">Day {day}</span>
        {life && <><span className="sep">│</span><span className="dim">Age {life.age.toFixed(2)}</span></>}
        <div style={{ flex: 1 }} />
        <button onClick={resetLayout}>Reset Layout</button>
        <Judge />
      </div>

      <div className="workspace-wm" ref={wsContainer}>
        {wins.map(w => (
          <Window
            key={w.id}
            state={w}
            bounds={bounds}
            onChange={(patch) => updateWin(w.id, patch)}
            onFocus={() => focusWin(w.id)}
            onClose={() => closeWin(w.id)}
            onToggleMax={() => toggleMax(w.id)}>
            {renderContent(w.id)}
          </Window>
        ))}
        <Incoming
          incoming={incoming}
          onApplied={(r) => {
            if (r?.life) setLife(r.life);
            if (r?.portfolio) setPortfolio(r.portfolio);
          }}
        />
      </div>

      <div className="taskbar">
        {wins.map(w => (
          <button key={w.id} className={w.visible ? 'open' : ''}
                  onClick={() => w.visible ? focusWin(w.id) : showWin(w.id)}>
            {w.visible ? '●' : '○'} {w.title}
          </button>
        ))}
        <span className="llm-tag">
          AI Chat:&nbsp;
          {llmStatus.provider
            ? <span className="llm-on">{llmStatus.provider} · {llmStatus.model}</span>
            : <span className="llm-off">heuristic — set OPENAI_API_KEY or run Ollama for real AI</span>}
        </span>
      </div>

      <div className="statusbar">
        <span>● LIVE</span>
        <span>SYM {selected}</span>
        {quote && <span>BID {quote.bid.toFixed(2)} / ASK {quote.ask.toFixed(2)}</span>}
        <div style={{ flex: 1 }} />
        <span className={connected ? 'pos' : 'neg'}>
          {connected ? 'WS CONNECTED' : 'WS OFFLINE'}</span>
        <span>{time}</span>
      </div>
    </div>
  );
}

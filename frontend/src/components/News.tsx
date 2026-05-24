import type { NewsItem } from '../types';

export default function News({ items }: { items: NewsItem[] }) {
  return (
    <div className="panel">
      <div className="panel-h"><span>News Terminal</span><span className="dim">{items.length}</span></div>
      <div className="panel-b">
        {items.length === 0 && <div className="dim" style={{ padding: 12 }}>Awaiting headlines…</div>}
        {items.map(n => {
          const cls = n.sentiment > 0.15 ? 'pos' : n.sentiment < -0.15 ? 'neg' : '';
          const ts = new Date(n.timestamp * 1000).toLocaleTimeString();
          return (
            <div key={n.id} className={`news-item ${cls}`}>
              <div className="head">
                <span>{n.headline}</span>
                <span className="ts">{ts}</span>
              </div>
              <div className="body">
                {n.tickers.join(' · ')} · sent {n.sentiment.toFixed(2)} · sev {n.severity.toFixed(2)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

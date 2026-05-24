import { useState } from 'react';
import { api } from '../api';
import type { OrderType, Quote } from '../types';

interface Props { symbol: string; quote: Quote | undefined; }

export default function OrderTicket({ symbol, quote }: Props) {
  const [qty, setQty] = useState(10);
  const [type, setType] = useState<OrderType>('MARKET');
  const [limit, setLimit] = useState<number | undefined>(undefined);
  const [msg, setMsg] = useState<string>('');

  async function send(side: 'BUY' | 'SELL') {
    setMsg('Routing…');
    try {
      const res = await api.order(symbol, side, qty, type, limit);
      setMsg(`FILLED ${side} ${res.qty} ${res.symbol} @ ${res.price}`);
    } catch (e: any) {
      setMsg(`REJECTED: ${e.message || e}`);
    }
  }

  return (
    <div className="panel">
      <div className="panel-h"><span>Order Ticket</span><span className="dim">{symbol}</span></div>
      <div className="ticket">
        <div className="row"><label>Quantity</label>
          <input type="number" value={qty} min={1} onChange={e => setQty(+e.target.value)} /></div>
        <div className="row"><label>Type</label>
          <select value={type} onChange={e => setType(e.target.value as OrderType)}>
            <option>MARKET</option><option>LIMIT</option><option>STOP</option>
          </select></div>
        {type === 'LIMIT' && (
          <div className="row"><label>Limit</label>
            <input type="number" step="0.01" value={limit ?? ''}
                   onChange={e => setLimit(e.target.value ? +e.target.value : undefined)} /></div>
        )}
        <div className="row"><label>Est. Cost</label>
          <span className="num">${quote ? (quote.ask * qty).toFixed(2) : '—'}</span></div>
        <div className="actions">
          <button className="buy" onClick={() => send('BUY')}>BUY · {quote?.ask.toFixed(2) ?? '—'}</button>
          <button className="sell" onClick={() => send('SELL')}>SELL · {quote?.bid.toFixed(2) ?? '—'}</button>
        </div>
        {msg && <div className="dim" style={{ fontSize: 10, marginTop: 4 }}>{msg}</div>}
      </div>
    </div>
  );
}

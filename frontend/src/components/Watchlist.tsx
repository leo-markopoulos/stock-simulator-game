import { useEffect, useRef } from 'react';
import type { Quote } from '../types';

interface Props {
  quotes: Quote[];
  selected: string;
  onSelect: (s: string) => void;
}

export default function Watchlist({ quotes, selected, onSelect }: Props) {
  const prev = useRef<Record<string, number>>({});
  useEffect(() => {
    const next: Record<string, number> = {};
    quotes.forEach(q => { next[q.symbol] = q.last; });
    prev.current = next;
  }, [quotes]);

  return (
    <div className="panel">
      <div className="panel-h">
        <span>Watchlist</span>
        <span className="dim">{quotes.length}</span>
      </div>
      <div className="panel-b">
        <table className="tbl">
          <thead>
            <tr>
              <th>Symbol</th>
              <th className="num">Last</th>
              <th className="num">Chg%</th>
            </tr>
          </thead>
          <tbody>
            {quotes.map(q => {
              const p = prev.current[q.symbol];
              const dir = p === undefined ? '' : q.last > p ? 'flash-up' : q.last < p ? 'flash-down' : '';
              return (
                <tr key={q.symbol}
                    className={`${selected === q.symbol ? 'active' : ''} ${dir}`}
                    onClick={() => onSelect(q.symbol)}>
                  <td>{q.symbol}</td>
                  <td className="num">{q.last.toFixed(2)}</td>
                  <td className={`num ${q.change_pct >= 0 ? 'pos' : 'neg'}`}>
                    {q.change_pct >= 0 ? '+' : ''}{q.change_pct.toFixed(2)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

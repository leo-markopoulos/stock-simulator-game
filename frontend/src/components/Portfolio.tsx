import type { PortfolioSnapshot } from '../types';

export default function Portfolio({ p }: { p: PortfolioSnapshot | null }) {
  if (!p) return <div className="panel"><div className="panel-h">Portfolio</div></div>;
  const stat = (label: string, value: string, cls = '') => (
    <div className="life-stat">
      <div className="label">{label}</div>
      <div className={`val ${cls}`}>{value}</div>
    </div>
  );
  return (
    <div className="panel">
      <div className="panel-h"><span>Portfolio</span><span className="dim">USD</span></div>
      <div className="life-stats">
        {stat('Equity', `$${p.equity.toLocaleString()}`)}
        {stat('Cash', `$${p.cash.toLocaleString()}`)}
        {stat('Day PnL', `${p.day_pnl >= 0 ? '+' : ''}$${p.day_pnl.toFixed(2)}`,
              p.day_pnl >= 0 ? 'pos' : 'neg')}
        {stat('Total PnL', `${p.total_pnl >= 0 ? '+' : ''}$${p.total_pnl.toFixed(2)}`,
              p.total_pnl >= 0 ? 'pos' : 'neg')}
        {stat('Buying Power', `$${p.buying_power.toLocaleString()}`)}
        {stat('Margin Used', `$${p.margin_used.toLocaleString()}`)}
      </div>
      <div className="panel-h" style={{ marginTop: 1 }}>Positions</div>
      <div className="panel-b">
        <table className="tbl">
          <thead><tr>
            <th>Sym</th><th className="num">Qty</th><th className="num">Avg</th>
            <th className="num">Last</th><th className="num">uPnL</th>
          </tr></thead>
          <tbody>
            {p.positions.length === 0 && (
              <tr><td colSpan={5} className="dim" style={{ padding: 12, textAlign: 'center' }}>
                No open positions
              </td></tr>
            )}
            {p.positions.map(pos => (
              <tr key={pos.symbol}>
                <td>{pos.symbol}</td>
                <td className="num">{pos.qty}</td>
                <td className="num">{pos.avg_price.toFixed(2)}</td>
                <td className="num">{pos.last.toFixed(2)}</td>
                <td className={`num ${pos.unrealized_pnl >= 0 ? 'pos' : 'neg'}`}>
                  {pos.unrealized_pnl.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

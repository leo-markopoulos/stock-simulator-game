import { useEffect, useRef } from 'react';
import type { Candle, Quote } from '../types';

interface Props {
  symbol: string;
  quote: Quote | undefined;
  candles: Candle[];
}

export default function Chart({ symbol, quote, candles }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || candles.length === 0) return;
    const ctx = cv.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    const rect = cv.getBoundingClientRect();
    cv.width = rect.width * dpr;
    cv.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    const W = rect.width, H = rect.height;
    ctx.clearRect(0, 0, W, H);

    const data = candles.slice(-180);
    const highs = data.map(c => c.h);
    const lows = data.map(c => c.l);
    const max = Math.max(...highs);
    const min = Math.min(...lows);
    const pad = (max - min) * 0.05 || 1;
    const yMax = max + pad, yMin = min - pad;
    const y = (v: number) => H - 30 - ((v - yMin) / (yMax - yMin)) * (H - 50);
    const cw = (W - 60) / data.length;

    // grid
    ctx.strokeStyle = '#1a2230';
    ctx.fillStyle = '#4a5667';
    ctx.font = '10px ui-monospace, monospace';
    for (let i = 0; i <= 5; i++) {
      const yp = 20 + ((H - 50) * i) / 5;
      ctx.beginPath();
      ctx.moveTo(0, yp); ctx.lineTo(W - 60, yp);
      ctx.stroke();
      const val = yMax - ((yMax - yMin) * i) / 5;
      ctx.fillText(val.toFixed(2), W - 55, yp + 3);
    }

    // candles
    data.forEach((c, i) => {
      const x = 4 + i * cw;
      const up = c.c >= c.o;
      ctx.strokeStyle = up ? '#1fd17a' : '#ff4f5e';
      ctx.fillStyle = up ? '#1fd17a' : '#ff4f5e';
      ctx.beginPath();
      ctx.moveTo(x + cw / 2, y(c.h));
      ctx.lineTo(x + cw / 2, y(c.l));
      ctx.stroke();
      const bw = Math.max(1, cw * 0.7);
      const yo = y(c.o), yc = y(c.c);
      ctx.fillRect(x + (cw - bw) / 2, Math.min(yo, yc), bw, Math.max(1, Math.abs(yc - yo)));
    });

    // last price line
    if (quote) {
      const yp = y(quote.last);
      ctx.strokeStyle = '#4ea1ff';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, yp); ctx.lineTo(W - 60, yp); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#4ea1ff';
      ctx.fillRect(W - 60, yp - 8, 56, 16);
      ctx.fillStyle = '#07090c';
      ctx.fillText(quote.last.toFixed(2), W - 56, yp + 3);
    }
  }, [candles, quote, symbol]);

  return (
    <div className="panel">
      <div className="panel-h">
        <span>Chart · {symbol}</span>
        <span className="dim">1m · candles</span>
      </div>
      <div className="chart-wrap">
        <div className="chart-meta">
          <span className="sym">{symbol}</span>
          {quote && (
            <>
              <span className="price">{quote.last.toFixed(2)}</span>
              <span className={quote.change >= 0 ? 'pos' : 'neg'}>
                {quote.change >= 0 ? '+' : ''}{quote.change.toFixed(2)} ({quote.change_pct.toFixed(2)}%)
              </span>
              <span className="dim">Bid {quote.bid.toFixed(2)} · Ask {quote.ask.toFixed(2)}</span>
              <span className="dim">Vol {quote.volume.toLocaleString()}</span>
            </>
          )}
        </div>
        <div className="chart-canvas">
          <canvas ref={canvasRef} style={{ width: '100%', height: '100%' }} />
        </div>
      </div>
    </div>
  );
}

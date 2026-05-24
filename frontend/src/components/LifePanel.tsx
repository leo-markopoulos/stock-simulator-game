import { useEffect, useState } from 'react';
import { api } from '../api';
import type { LifeEvent, LifeStats } from '../types';

interface Props {
  stats: LifeStats | null;
  day: number;
  pendingEvent: LifeEvent | null;
  onDecided: (stats: LifeStats) => void;
}

function bar(v: number, kind: 'good' | 'bad' | 'warn' | 'plain' = 'plain') {
  const cls = kind === 'plain' ? '' : kind;
  return (
    <div className={`bar ${cls}`}>
      <div style={{ width: `${Math.max(0, Math.min(100, v))}%` }} />
    </div>
  );
}

export default function LifePanel({ stats, day, pendingEvent, onDecided }: Props) {
  const [busy, setBusy] = useState(false);
  if (!stats) return <div className="panel"><div className="panel-h">Life</div></div>;

  async function choose(idx: number) {
    if (!pendingEvent) return;
    setBusy(true);
    try {
      const r = await api.decide(pendingEvent.id, idx);
      onDecided(r.stats);
    } finally { setBusy(false); }
  }

  const cell = (label: string, v: number, k: 'good' | 'bad' | 'warn' | 'plain' = 'plain') => (
    <div className="life-stat">
      <div className="label">{label}</div>
      <div className="val">{v.toFixed(0)}</div>
      {bar(v, k)}
    </div>
  );

  return (
    <div className="panel">
      <div className="panel-h">
        <span>Life · Day {day}</span>
        <span className="dim">Age {stats.age.toFixed(2)}</span>
      </div>
      <div className="life-stats">
        {cell('Health', stats.health, 'good')}
        {cell('Energy', stats.energy, 'good')}
        {cell('Happiness', stats.happiness, 'good')}
        {cell('Discipline', stats.discipline, 'good')}
        {cell('Relationships', stats.relationships, 'good')}
        {cell('Reputation', stats.reputation, 'good')}
        {cell('Cognition', stats.cognition, 'good')}
        {cell('Stress', stats.stress, 'warn')}
        {cell('Burnout', stats.burnout, 'bad')}
        {cell('Addiction', stats.addiction, 'bad')}
        {cell('Loneliness', stats.loneliness, 'bad')}
      </div>

      {pendingEvent && (
        <div className="event">
          <h4>{pendingEvent.title}</h4>
          <p>{pendingEvent.description}</p>
          <div className="choices">
            {pendingEvent.choices.map((c, i) => (
              <button key={i} disabled={busy} onClick={() => choose(i)}>{c}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

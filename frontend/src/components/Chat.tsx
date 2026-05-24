import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { ChatTurn, NpcInfo } from '../types';

const ROLES: { name: string; role: string; emoji: string }[] = [
  { name: 'Sasha',   role: 'spouse',    emoji: '◐' },
  { name: 'Dmitri',  role: 'friend',    emoji: '◇' },
  { name: 'Vance',   role: 'boss',      emoji: '■' },
  { name: 'Eleanor', role: 'mentor',    emoji: '✧' },
  { name: 'Kade',    role: 'rival',     emoji: '◆' },
  { name: 'Marlow',  role: 'recruiter', emoji: '▲' },
  { name: 'Dr. Yi',  role: 'therapist', emoji: '○' },
];

function moodColor(affinity: number): string {
  if (affinity > 70) return 'var(--green)';
  if (affinity > 45) return 'var(--accent)';
  if (affinity > 25) return 'var(--amber)';
  return 'var(--red)';
}

export default function Chat() {
  const [active, setActive] = useState<string>('Sasha');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [npc, setNpc] = useState<NpcInfo | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  async function load(name: string) {
    const r = await api.chatThread(name);
    setTurns(r.thread || []);
    setNpc(r.npc || null);
  }

  useEffect(() => { load(active); }, [active]);
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [turns]);

  async function send() {
    if (!input.trim() || busy) return;
    setBusy(true);
    const text = input;
    setInput('');
    // optimistic
    setTurns(t => [...t, {
      speaker: 'player', text, timestamp: Date.now() / 1000,
      rating: null, rating_reason: null,
    }]);
    try {
      const r = await api.chatSend(active, text);
      // refetch to get rating + reply in order
      await load(active);
      setNpc(n => n ? { ...n, affinity: r.affinity, trust: r.trust } : n);
    } finally { setBusy(false); }
  }

  return (
    <div className="panel">
      <div className="panel-h">
        <span>Conversations</span>
        <span className="dim">AI-rated · feeds Judge</span>
      </div>
      <div className="chat-roster">
        {ROLES.map(r => (
          <button key={r.name}
            className={`chat-pill ${active === r.name ? 'active' : ''}`}
            onClick={() => setActive(r.name)}>
            <span style={{ color: 'var(--accent)' }}>{r.emoji}</span> {r.name}
            <span className="dim"> · {r.role}</span>
          </button>
        ))}
      </div>
      {npc && (
        <div className="chat-meta">
          <div className="chat-avatar" style={{ background: moodColor(npc.affinity) }}>
            {npc.name[0]}
          </div>
          <div style={{ flex: 1 }}>
            <div><b>{npc.name}</b> <span className="dim">· {npc.role}</span></div>
            <div className="dim" style={{ fontSize: 10 }}>
              affinity {npc.affinity.toFixed(0)} · trust {npc.trust.toFixed(0)}
            </div>
            <div className="bar good"><div style={{ width: `${npc.affinity}%` }} /></div>
          </div>
        </div>
      )}
      <div className="chat-body" ref={bodyRef}>
        {turns.length === 0 && (
          <div className="dim" style={{ padding: 12, fontSize: 11 }}>
            No exchanges yet. What you say here is rated and remembered.
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={`chat-msg ${t.speaker === 'player' ? 'me' : 'them'}`}>
            <div className="chat-bubble">{t.text}</div>
            {t.rating !== null && (
              <div className="chat-rating">
                rated {(t.rating * 100).toFixed(0)} · <span className="dim">{t.rating_reason}</span>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="chat-input">
        <input
          placeholder={`Say something to ${active}…`}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') send(); }}
        />
        <button className="primary" disabled={busy} onClick={send}>Send</button>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { api } from '../api';
import type { IncomingMessage } from '../types';

interface Props {
  /** New messages pushed via WS — append-only. */
  incoming: IncomingMessage[];
  /** Notify parent when an effect is applied so it can refresh life/portfolio. */
  onApplied: (payload: any) => void;
}

export default function Incoming({ incoming, onApplied }: Props) {
  // hydrate pending from server on first mount
  const [items, setItems] = useState<IncomingMessage[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ id: string; text: string } | null>(null);

  useEffect(() => {
    api.incoming(true).then(r => setItems(r.incoming.filter(m => !m.answered)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!incoming.length) return;
    setItems(prev => {
      const seen = new Set(prev.map(m => m.id));
      const fresh = incoming.filter(m => !seen.has(m.id) && !m.answered);
      if (!fresh.length) return prev;
      return [...fresh, ...prev].slice(0, 8);
    });
  }, [incoming]);

  async function respond(msg: IncomingMessage, idx: number | null, free?: string) {
    if (busy) return;
    setBusy(msg.id);
    try {
      const result = await api.incomingRespond(msg.id, idx, free ?? null);
      const eff = result.data?.applied_effects || {};
      const bits: string[] = [];
      if (eff.affinity) bits.push(`${eff.affinity > 0 ? '+' : ''}${eff.affinity} affinity`);
      if (eff.trust) bits.push(`${eff.trust > 0 ? '+' : ''}${eff.trust} trust`);
      if (eff.cash) bits.push(`${eff.cash > 0 ? '+' : ''}$${Math.round(eff.cash).toLocaleString()}`);
      const life = eff.life || {};
      for (const [k, v] of Object.entries(life as Record<string, number>)) {
        if (Math.abs(v) >= 0.5) bits.push(`${v > 0 ? '+' : ''}${Math.round(v)} ${k}`);
      }
      setFlash({ id: msg.id, text: bits.length ? bits.join(' · ') : 'noted' });
      setTimeout(() => setFlash(f => (f?.id === msg.id ? null : f)), 3500);
      setItems(prev => prev.filter(m => m.id !== msg.id));
      onApplied(result);
    } catch (e) {
      console.error(e);
    } finally {
      setBusy(null);
    }
  }

  if (!items.length && !flash) return null;

  return (
    <div className="incoming-stack">
      {flash && (
        <div className="incoming-flash">{flash.text}</div>
      )}
      {items.map(msg => (
        <div key={msg.id} className={`incoming-card role-${msg.npc_role}`}>
          <div className="incoming-head">
            <span className="incoming-name">{msg.npc_name}</span>
            <span className="incoming-role">{msg.npc_role}</span>
            <span className="incoming-time">
              {new Date(msg.created_at * 1000).toLocaleTimeString().slice(0, 5)}
            </span>
            <button className="incoming-x" title="dismiss"
              onClick={() => setItems(prev => prev.filter(m => m.id !== msg.id))}>×</button>
          </div>
          <div className="incoming-text">{msg.text}</div>
          <div className="incoming-choices">
            {msg.choices.map((c, i) => (
              <button key={i} disabled={busy === msg.id}
                onClick={() => respond(msg, i)}>
                {c.label}
              </button>
            ))}
          </div>
          {msg.free_text_allowed && (
            <div className="incoming-reply">
              <input
                placeholder="Type your own reply…"
                value={replyDrafts[msg.id] || ''}
                onChange={e => setReplyDrafts(d => ({ ...d, [msg.id]: e.target.value }))}
                onKeyDown={e => {
                  if (e.key === 'Enter' && (replyDrafts[msg.id] || '').trim()) {
                    respond(msg, null, replyDrafts[msg.id]);
                  }
                }}
              />
              <button disabled={busy === msg.id || !(replyDrafts[msg.id] || '').trim()}
                onClick={() => respond(msg, null, replyDrafts[msg.id])}>
                Send
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

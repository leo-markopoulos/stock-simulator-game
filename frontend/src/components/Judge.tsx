import { useState } from 'react';
import { api } from '../api';
import type { JudgeReport } from '../types';

export default function Judge() {
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState<JudgeReport | null>(null);
  const [loading, setLoading] = useState(false);

  async function run() {
    setLoading(true);
    setOpen(true);
    try { setReport(await api.judge()); }
    finally { setLoading(false); }
  }

  return (
    <>
      <button onClick={run}>Run Life Judge</button>
      {open && (
        <div className="judge-modal" onClick={() => setOpen(false)}>
          <div className="judge-card" onClick={e => e.stopPropagation()}>
            <h2>LIFE EVALUATION</h2>
            {loading && <p>Synthesizing…</p>}
            {report && (
              <>
                <h3>Archetype</h3>
                <p style={{ fontSize: 16, color: 'var(--accent)' }}>{report.archetype}</p>
                <h3>Composite Score</h3>
                <p>{report.score.toFixed(3)} / 1.000</p>
                <h3>Financial</h3><pre>{report.financial}</pre>
                <h3>Psychological</h3><pre>{report.psychological}</pre>
                <h3>Relationships</h3><pre>{report.relationships}</pre>
                <h3>Ethics</h3><pre>{report.ethics}</pre>
                <h3>Meaning</h3><pre>{report.meaning}</pre>
                <h3>Verdict</h3><pre>{report.summary}</pre>
                <div style={{ marginTop: 16, textAlign: 'right' }}>
                  <button onClick={() => setOpen(false)}>Close</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

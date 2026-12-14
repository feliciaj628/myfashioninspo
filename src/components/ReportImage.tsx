import { useState } from 'react';
import { NOTE_MAX, PROBLEM_KINDS, type ImageReport, type ProblemKind } from '../client/imageReport.js';

type State = { step: 'closed' | 'open' | 'sending' } | { step: 'sent'; issue: number } | { step: 'failed'; message: string };

/** "Report a problem" link under an outfit image; opens a short form that files the report
 * (outfit pieces and the image request included) via /api/report-image. */
export function ReportImage({ report }: { report: Omit<ImageReport, 'problems' | 'note'> }) {
  const [state, setState] = useState<State>({ step: 'closed' });
  const [problems, setProblems] = useState<ProblemKind[]>([]);
  const [note, setNote] = useState('');

  const close = () => {
    setState({ step: 'closed' });
    setProblems([]);
    setNote('');
  };

  const send = async () => {
    setState({ step: 'sending' });
    try {
      const res = await fetch('/api/report-image', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...report, problems, note }),
      });
      const data = (await res.json().catch(() => ({}))) as { issue?: number; error?: string };
      if (res.ok && data.issue) setState({ step: 'sent', issue: data.issue });
      else setState({ step: 'failed', message: data.error ?? "Couldn't send the report. Please try again." });
    } catch {
      setState({ step: 'failed', message: "Couldn't reach the site. Check your connection and try again." });
    }
  };

  if (state.step === 'closed') {
    return (
      <button type="button" className="link-button" onClick={() => setState({ step: 'open' })}>
        Report a problem
      </button>
    );
  }

  if (state.step === 'sent') {
    return (
      <p className="report-done" role="status">
        Thanks, the report was saved. <button type="button" className="link-button" onClick={close}>Close</button>
      </p>
    );
  }

  const sending = state.step === 'sending';
  return (
    <form
      className="report-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (problems.length && !sending) void send();
      }}
    >
      <fieldset disabled={sending}>
        <legend>What looks wrong with this image?</legend>
        {(Object.entries(PROBLEM_KINDS) as [ProblemKind, string][]).map(([id, label]) => (
          <label key={id} className="report-option">
            <input
              type="checkbox"
              checked={problems.includes(id)}
              onChange={(e) => setProblems((p) => (e.target.checked ? [...p, id] : p.filter((x) => x !== id)))}
            />
            {label}
          </label>
        ))}
        <label className="report-note">
          <span>
            Details <span className="muted">(optional)</span>
          </span>
          <textarea
            rows={2}
            maxLength={NOTE_MAX}
            placeholder="e.g. the belt bag came out as a belt"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </fieldset>
      {state.step === 'failed' && (
        <p className="report-error" role="alert">
          {state.message}
        </p>
      )}
      <div className="report-actions">
        <button type="submit" className="primary" disabled={!problems.length || sending}>
          {sending ? 'Sending…' : 'Send report'}
        </button>
        <button type="button" className="link-button" onClick={close} disabled={sending}>
          Cancel
        </button>
      </div>
    </form>
  );
}

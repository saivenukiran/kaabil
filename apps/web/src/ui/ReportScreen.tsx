import { weekReport, type SlotState } from '@kaabil/core';
import * as cloud from '../cloud';
import { useAppState } from '../store';

const MARK: Record<SlotState, { symbol: string; label: string }> = {
  taken: { symbol: '✓', label: 'Taken' },
  missed: { symbol: '✕', label: 'Missed (no answer after the reminders)' },
  upcoming: { symbol: '·', label: 'Not due yet' },
  none: { symbol: '–', label: 'Nothing recorded' },
};
const WEEKDAY = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });
const DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * The weekly report: how the last seven days went, medicine by medicine, in words and numbers the family can read and print for a
 * doctor's visit. It only reports what Kaabil recorded. "Nothing recorded" is not proof that a dose was missed, and the page says so.
 */
export function ReportScreen({ openFamily }: { openFamily: () => void }) {
  const local = useAppState();
  const link = cloud.useCloud();
  const state = cloud.familyView(link) ?? local;
  const r = weekReport(state);
  const name = state.person.name || 'The person';
  const first = r.days[0] ?? state.clockMs;
  const last = r.days[6] ?? state.clockMs;

  return (
    <section className="family report" aria-label="Weekly report">
      <div className="dash-head">
        <div style={{ flex: 1 }}>
          <p className="eyebrow">Weekly report · {DATE.format(first)} to {DATE.format(last)}</p>
          <h2 className="title">{name}'s week</h2>
        </div>
        <button type="button" className="mini no-print" onClick={() => window.print()}>Print or save as PDF</button>
      </div>

      {state.medicines.length === 0 ? (
        <div className="card muted">No medicines yet, so there is nothing to report. Add a medicine on the family dashboard.</div>
      ) : !r.hasHistory ? (
        <div className="card soft">
          <p className="lbl">Not enough yet</p>
          <p>Kaabil has not recorded a dose or a missed reminder in the last seven days. Once {name} answers a reminder, the week fills in here.</p>
        </div>
      ) : (
        <>
          <div className="stats report-stats">
            <div className="stat"><span>Doses taken</span><b>{r.percent === null ? '—' : `${r.percent}%`}</b><span>{r.taken} of {r.due} due</span></div>
            <div className="stat"><span>Days in a row</span><b>{r.streak}</b><span>all doses taken</span></div>
            <div className={`stat ${r.missed ? 'alert' : ''}`}><span>Missed</span><b>{r.missed}</b><span>no answer</span></div>
          </div>
          <p className="small muted" style={{ margin: '4px 0 12px' }}>
            Counted from the first day Kaabil recorded anything. {r.none > 0 ? `${r.none} dose${r.none === 1 ? '' : 's'} had nothing recorded: Kaabil did not hear back, which is not proof that the dose was missed. ` : ''}
            This report is not medical advice.
          </p>
        </>
      )}

      {state.medicines.map((m) => {
        const w = r.medicines.find((x) => x.medicineId === m.id);
        if (!w) return null;
        return (
          <div key={m.id} className="card report-med">
            <p className="lbl">{m.name} {m.strength} · {m.times.join(', ')}</p>
            <div className="week" role="table" aria-label={`${m.name}, the last seven days`}>
              <span />
              {r.days.map((d, i) => <span key={d} className="h">{i === 6 ? 'Today' : WEEKDAY.format(d)}</span>)}
              {w.times.map((t, ti) => [
                <span key={`${t}l`}>{t}</span>,
                ...r.days.map((d, di) => {
                  const c = w.cells[ti]?.[di] ?? 'none';
                  return <span key={`${t}${d}`} className={`d ${c === 'taken' ? 't' : c === 'missed' ? 'm' : 'n'}`} aria-label={MARK[c].label}>{MARK[c].symbol}</span>;
                }),
              ])}
            </div>
            <p className="small muted">Taken {w.taken} · Missed {w.missed} · Nothing recorded {w.none}</p>
          </div>
        );
      })}

      <div className="card">
        <p className="lbl">Alerts in the last seven days</p>
        <ul className="plain">
          <li>Emergency: <b>{r.alerts.emergency}</b></li>
          <li>Missed dose: <b>{r.alerts.missed_dose}</b></li>
          <li>Double dose flagged: <b>{r.alerts.double_dose}</b></li>
          <li>Medicine added or changed by {name}: <b>{r.alerts.medicine_added}</b></li>
        </ul>
      </div>

      <div className="row no-print" style={{ marginTop: 8 }}>
        <button type="button" className="pill-btn" onClick={openFamily}>Back to the dashboard</button>
      </div>
    </section>
  );
}

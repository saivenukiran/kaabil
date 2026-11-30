import { todayPlan, weekReport, type AppState, type SlotState } from '@kaabil/core';

const WORD: Record<SlotState, string> = { taken: '✓ Taken', missed: '– Not taken', upcoming: '○ Later', none: '○ Due' };

function greeting(ms: number): string {
  const h = new Date(ms).getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/**
 * The top of the person's home: a greeting, what is next, today's doses and how the week is going. It is the person's own view of
 * what the family sees, so nothing here is a surprise. Reads only; the buttons that act are on the screen below it.
 */
export function PersonHome({ state }: { state: AppState }) {
  const plan = todayPlan(state);
  const week = weekReport(state);
  const next = plan.find((p) => p.status === 'none' || p.status === 'upcoming');
  const allDone = plan.length > 0 && plan.every((p) => p.status === 'taken');
  const name = state.person.name;

  return (
    <section className="person-home card" aria-label="Today">
      <p className="eyebrow">{greeting(state.clockMs)}{name ? `, ${name}` : ''}</p>
      {plan.length === 0 ? (
        <h2 className="title" style={{ fontSize: 22 }}>No medicine yet</h2>
      ) : allDone ? (
        <h2 className="title" style={{ fontSize: 22 }}>All of today's doses are done ✓</h2>
      ) : (
        <h2 className="title" style={{ fontSize: 22 }}>{next ? `Next: ${next.name} ${next.strength} at ${next.time}` : 'Nothing more today'}</h2>
      )}
      {plan.length > 0 && (
        <ul className="plan-list" aria-label="Today's doses">
          {plan.map((p) => (
            <li key={`${p.medicineId}${p.time}`} className={`plan-item ${p.status}`}>
              <b>{p.time}</b>
              <span>{p.name} {p.strength}</span>
              <span className="plan-state">{WORD[p.status]}</span>
            </li>
          ))}
        </ul>
      )}
      {week.hasHistory && (
        <p className="small muted" style={{ marginTop: 8 }}>
          This week: <b>{week.taken}</b> {week.taken === 1 ? 'dose' : 'doses'} taken{week.streak > 1 ? ` · ${week.streak} days in a row` : ''}.
        </p>
      )}
    </section>
  );
}

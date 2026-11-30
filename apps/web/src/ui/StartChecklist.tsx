import type { AppState } from '@kaabil/core';
import * as cloud from '../cloud';
import { useThread } from '../messages';

interface Step { text: string; done: boolean; href: string; action: string }

/**
 * The first-time guide on the family's dashboard: what to do, in order, and what is already done. It goes away by itself once
 * everything is done, so a family that uses Kaabil every day never sees it again.
 */
export function StartChecklist({ state, link }: { state: AppState; link: ReturnType<typeof cloud.useCloud> }) {
  const thread = useThread('family');
  const steps: Step[] = [
    { text: "Add the person's name", done: state.person.name.trim() !== '', href: '/family/medicines', action: 'Add' },
    { text: 'Add a medicine', done: state.medicines.length > 0, href: '/family/medicines', action: 'Add' },
    { text: 'Create an account, so the family can share this', done: !!link.me, href: '/account', action: 'Create' },
    { text: "Pair the person's phone", done: (link.group?.devices.length ?? 0) > 0, href: '/account', action: 'Pair' },
    { text: 'Send a first message', done: thread.messages.length > 0, href: '/family/messages', action: 'Write' },
    { text: 'See a reminder work', done: state.doses.length > 0, href: '/person', action: 'Try it' },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;

  return (
    <div className="card soft checklist" role="group" aria-label="Getting started">
      <p className="lbl">Getting started · {done} of {steps.length} done</p>
      <ul className="plain">
        {steps.map((s) => (
          <li key={s.text} className={s.done ? 'is-done' : ''}>
            <span className="check-mark" aria-hidden="true">{s.done ? '✓' : '○'}</span>
            <span className="check-text">{s.text}</span>
            {s.done ? <span className="small ok">Done</span> : <a className="mini" href={s.href}>{s.action}</a>}
          </li>
        ))}
      </ul>
    </div>
  );
}

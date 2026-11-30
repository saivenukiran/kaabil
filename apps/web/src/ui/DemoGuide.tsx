import { useAppState } from '../store';
import { useExtras } from '../extras';
import { useCloud } from '../cloud';

/**
 * A short guide for someone trying the demo, so the first minute leads somewhere: first what to press, then, once Kaabil has
 * recorded a dose, where the family sees it and how to make it real. It shows only in demo mode on a browser that is not a paired phone.
 */
export function DemoGuide() {
  const state = useAppState();
  const extras = useExtras();
  const paired = useCloud().paired !== null;
  if (!extras.demo || paired) return null;

  if (state.doses.length > 0) {
    return (
      <div className="card soft demo-guide" role="status">
        <p className="lbl">That is what Kaabil does</p>
        <p className="small">The person answered, and the dose is saved. The family sees it on their own screen, and is alerted if the person needs help.</p>
        <div className="demo-guide-actions">
          <a className="btn ink" href="/family"><b>See the family's view</b><span>Taken, missed and alerts</span></a>
          <a className="btn outline" href="/setup"><b>Set up for my family</b><span>Their name and medicines</span></a>
        </div>
        <a className="landing-link" href="/family/everyday">Add an everyday reminder, like a walk</a>
        <a className="landing-link" href="/account">Create an account or sign in</a>
      </div>
    );
  }

  return (
    <div className="card soft demo-guide" role="status">
      <p className="lbl">A demo, with a sample medicine</p>
      <p className="small">Press <b>Start</b>. Kaabil will ask about the 08:00 Metformin. Answer Yes, by the big button, by typing, or with the microphone.</p>
      <a className="landing-link" href="/setup">Skip the demo and set up for my family</a>
    </div>
  );
}

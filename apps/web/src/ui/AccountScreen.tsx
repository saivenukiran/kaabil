import { useEffect, useState } from 'react';
import { fmtTime } from '@kaabil/core';
import type { PairingCode } from '@kaabil/contract';
import * as cloud from '../cloud';
import { useAppState } from '../store';
import { Btn } from './parts';
import { DictateInput } from './Dictate';
import { inviteIdFromLocation, PATHS } from '../routes';
import { InviteCard, People, YourAccount } from './AccountParts';

/** Sign in as family, pick the care group, make a pairing code, or make this browser her phone. */
export function AccountScreen({ openFamily, openPerson }: { openFamily: () => void; openPerson: () => void }) {
  const link = cloud.useCloud();
  const local = useAppState();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState<PairingCode | null>(null);
  const [phoneCode, setPhoneCode] = useState('');
  const [busy, setBusy] = useState(false);
  // An invitation link (/invite/<id>) opens this screen with the invitation on top.
  const [inviteId, setInviteId] = useState(inviteIdFromLocation);
  useEffect(() => {
    const on = () => { const id = inviteIdFromLocation(); if (id) setInviteId(id); };
    window.addEventListener('popstate', on);
    window.addEventListener('hashchange', on);
    return () => { window.removeEventListener('popstate', on); window.removeEventListener('hashchange', on); };
  }, []);
  const phoneDigits = phoneCode.replace(/\D/g, '');
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } finally { setBusy(false); } };

  return (
    <section className="family" aria-label="Account and sync">
      <h2 className="title" style={{ marginBottom: 12 }}>Account and sync</h2>
      {link.error && <p className="notice" role="alert">{link.error}</p>}
      {inviteId && <InviteCard id={inviteId} signedIn={!!link.me} onDone={() => { setInviteId(''); window.history.replaceState(null, '', PATHS.account); }} />}
      <div className="family-grid">
        <div>
          <div className="card">
            <h3>Family member</h3>
            {!link.me ? (
              <form onSubmit={(e) => { e.preventDefault(); void run(() => (mode === 'in' ? cloud.signIn(email, password) : cloud.signUp(name, email, password))); }}>
                <div className="row" role="radiogroup" aria-label="Sign in or create an account" style={{ marginBottom: 8 }}>
                  <button type="button" role="radio" aria-checked={mode === 'in'} className={`pill-btn ${mode === 'in' ? 'active' : ''}`} onClick={() => setMode('in')}>Sign in</button>
                  <button type="button" role="radio" aria-checked={mode === 'up'} className={`pill-btn ${mode === 'up' ? 'active' : ''}`} onClick={() => setMode('up')}>Create account</button>
                </div>
                {mode === 'up' && <label>Your name <DictateInput value={name} onChange={(e) => setName(e.target.value)} onText={(v) => setName(v)} autoComplete="name" required /></label>}
                <label>Email <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
                <label>Password {mode === 'up' && <span className="small muted">(at least 10 characters)</span>}
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={mode === 'up' ? 10 : undefined} required />
                </label>
                <button type="submit" className="btn ink" disabled={busy}><b>{mode === 'in' ? 'Sign in' : 'Create account'}</b></button>
              </form>
            ) : (
              <>
                <p>Signed in as <b>{link.me.user.name}</b> <span className="small muted">{link.me.user.email}</span></p>
                {link.me.groups.length > 1 && (
                  <label>Care group
                    <select value={link.group?.id ?? ''} onChange={(e) => void cloud.openGroup(e.target.value)}>
                      {link.me.groups.map((g) => <option key={g.id} value={g.id}>{g.personName} ({g.role})</option>)}
                    </select>
                  </label>
                )}
                {link.me.groups.length === 0 && (
                  <>
                    <p className="small muted">No care group yet. Make one from this browser's setup: {local.person.name || 'Person'}, {local.medicines.length} medicine(s).</p>
                    <Btn tone="ink" label="Create the care group" disabled={busy} onClick={() => void run(cloud.createGroupFromLocal)} />
                  </>
                )}
                {link.group && <Btn tone="outline" label="Open today's doses" sub={cloud.liveWords(link.live)} onClick={openFamily} />}
                <button type="button" className="link-button" onClick={() => { setMode('in'); setPassword(''); setCode(null); void cloud.signOut(); }}>Sign out</button>
              </>
            )}
          </div>

          {link.group && (
            <div className="card">
              <h3>{link.group.personName}'s phone</h3>
              <p className="small muted">Make a one-time code, then type it on the person’s phone (in the Kaabil app, or in this web app under Account and sync).</p>
              {/* Not tied to `busy`: the group appears while its creation is still finishing, and the press must work then too. */}
              <Btn label="Make a pairing code" disabled={link.group.role === 'viewer'} sub={link.group.role === 'viewer' ? 'Viewers cannot' : undefined} onClick={() => void run(async () => setCode((await cloud.pairingCode()) ?? null))} />
              {code && (
                <div aria-live="polite">
                  <p className="title" style={{ letterSpacing: 4 }}>{code.code.replace(/(\d{4})(\d{4})/, '$1 $2')}</p>
                  <p className="small muted">Works once, until {fmtTime(code.expiresAt)}.</p>
                </div>
              )}
              <ul className="plain">
                {link.group.devices.map((d) => (
                  <li key={d.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span><b>{d.name}</b><br /><span className="small muted">{d.lastSeenAt ? `Last seen ${fmtTime(d.lastSeenAt)}` : 'Not seen yet'}</span></span>
                    {link.group!.role !== 'viewer' && <button type="button" className="mini danger" onClick={() => void cloud.revokeDevice(d.id)}>Remove</button>}
                  </li>
                ))}
                {link.group.devices.length === 0 && <li className="muted small">No phone paired yet.</li>}
              </ul>
            </div>
          )}
          {link.group && link.me && <People key={link.group.id} group={link.group} myEmail={link.me.user.email} />}
        </div>

        <div>
          <div className="card">
            <h3>Use this browser as the person’s phone</h3>
            {link.paired ? (
              <>
                <p className="ok">Paired. Reminders follow the plan on the server, on the real clock.</p>
                <p className="small muted" role="status">{cloud.liveWords(link.phoneLive)}{link.waiting ? ` · ${link.waiting} waiting to send` : ' · everything sent'}</p>
                <Btn tone="outline" label="Open the person’s screen" onClick={openPerson} />
                <button type="button" className="link-button" onClick={cloud.unpairPhone}>Unpair this browser</button>
              </>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); if (phoneDigits.length === 8) void run(async () => { await cloud.pairPhone(phoneDigits); if (cloud.getCloud().paired) openPerson(); }); }}>
                <p className="small muted">The family makes the code. This browser then gets the person’s medicines from the server and tells the family every dose and alert.</p>
                <label>Pairing code <input value={phoneCode} onChange={(e) => setPhoneCode(e.target.value.replace(/[^\d ]/g, '').slice(0, 9))} inputMode="numeric" autoComplete="one-time-code" placeholder="1234 5678" aria-describedby="pair-hint" required /></label>
                <p id="pair-hint" className="small muted">{phoneDigits.length === 8 ? 'Ready to pair.' : `The code has 8 digits (${phoneDigits.length} typed).`}</p>
                <button type="submit" className="btn ink" disabled={busy || phoneDigits.length !== 8}><b>Pair</b></button>
              </form>
            )}
          </div>
          {link.me && <YourAccount />}
        </div>
      </div>
    </section>
  );
}

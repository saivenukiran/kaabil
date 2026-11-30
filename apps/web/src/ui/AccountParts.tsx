/**
 * The family member's account and the people in a care group, on Better Auth (docs/fsd/09):
 * sessions, password, deleting the account; invitations by link, roles, removing, leaving, deleting the group.
 * The server decides what each role may do; these screens only hide what would be refused.
 */
import { useCallback, useEffect, useState } from 'react';
import { fmtTime } from '@kaabil/core';
import type { GroupDto, Invitation, Member, SessionInfo } from '@kaabil/contract';
import * as cloud from '../cloud';
import { Btn } from './parts';

const ROLE_TEXT = { owner: 'Owner', member: 'Family member', viewer: 'Viewer (sees, cannot change)' } as const;
type Role = keyof typeof ROLE_TEXT;
const roleOf = (r: string | null): Role => (r?.split(',').includes('owner') ? 'owner' : r?.split(',').includes('member') ? 'member' : 'viewer');
const when = (ms: number) => `${new Date(ms).toLocaleDateString()} ${fmtTime(ms)}`;

/** A browser's user agent in two words. Unknown agents stay unnamed rather than guessed. */
export function deviceName(ua: string): string {
  if (/^Dart\//.test(ua)) return 'Kaabil app';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return [browser, os].filter(Boolean).join(' on ') || 'Unknown browser';
}

export const inviteLink = (id: string) => `${window.location.origin}/#invite/${id}`;

// ---------------------------------------------------------------- your account

export function YourAccount() {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [done, setDone] = useState('');
  const [delPw, setDelPw] = useState('');
  const [sure, setSure] = useState(false);
  const load = useCallback(() => void cloud.attempt(async () => setSessions((await cloud.client.sessions.list()).sessions)), []);
  useEffect(load, [load]);

  return (
    <div className="card">
      <h3>Your sign-ins</h3>
      <ul className="plain">
        {sessions.map((s) => (
          <li key={s.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <span><b>{deviceName(s.device)}</b>{s.current && <span className="tag accent" style={{ marginLeft: 6 }}>This browser</span>}<br /><span className="small muted">Signed in {when(s.createdAt)} · last used {when(s.lastUsedAt)}</span></span>
            {!s.current && <button type="button" className="mini danger" onClick={() => void cloud.attempt(async () => { await cloud.client.sessions.end(s.id); load(); })}>Sign out</button>}
          </li>
        ))}
      </ul>
      {sessions.length > 1 && <button type="button" className="link-button" onClick={() => void cloud.attempt(async () => { await cloud.client.sessions.endOthers(); load(); })}>Sign out everywhere else</button>}

      <h3 style={{ marginTop: 16 }}>Change password</h3>
      <form onSubmit={(e) => { e.preventDefault(); void cloud.attempt(async () => { await cloud.client.auth.changePassword({ currentPassword: current, newPassword: next }); setCurrent(''); setNext(''); setDone('Password changed. Every other sign-in was signed out.'); load(); }); }}>
        <label>Current password <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required /></label>
        <label>New password <span className="small muted">(at least 10 characters)</span><input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={10} maxLength={128} required /></label>
        <button type="submit" className="btn outline"><b>Change password</b></button>
        {done && <p className="ok small" role="status">{done}</p>}
      </form>

      <h3 style={{ marginTop: 16 }}>Delete your account</h3>
      <p className="small muted">A care group only you belong to is deleted with it, with all its medicines, doses and alerts. If others belong to a group you own, make one of them an owner first.</p>
      <form onSubmit={(e) => { e.preventDefault(); if (sure) void cloud.attempt(async () => { await cloud.client.auth.deleteAccount(delPw); await cloud.refreshMe(); }); }}>
        <label>Password <input type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} autoComplete="current-password" required /></label>
        <label><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I understand this cannot be undone</label>
        <button type="submit" className="btn outline-danger" disabled={!sure}><b>Delete my account</b></button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------- people in the group

export function People({ group, myEmail }: { group: GroupDto; myEmail: string }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'member' | 'viewer'>('member');
  const [copied, setCopied] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const owner = group.role === 'owner';
  const load = useCallback(() => void cloud.attempt(async () => {
    setMembers((await cloud.client.people.members(group.id)).members);
    if (owner) setInvites((await cloud.client.people.invitations(group.id)).filter((i) => i.status === 'pending' && i.expiresAt > Date.now()));
  }), [group.id, owner]);
  useEffect(load, [load]);
  const copy = (id: string) => void navigator.clipboard?.writeText(inviteLink(id)).then(() => setCopied(id), () => setCopied(''));

  return (
    <div className="card">
      <h3>People who look after {group.personName}</h3>
      <ul className="plain">
        {members.map((m) => (
          <li key={m.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span><b>{m.user.name}</b>{m.user.email === myEmail && <span className="small muted"> (you)</span>}<br /><span className="small muted">{m.user.email}</span></span>
            {owner && m.user.email !== myEmail ? (
              <span className="row" style={{ gap: 6 }}>
                <select aria-label={`Role of ${m.user.name}`} value={roleOf(m.role)} onChange={(e) => void cloud.attempt(async () => { await cloud.client.people.setRole(group.id, m.id, e.target.value as Role); load(); })}>
                  {(Object.keys(ROLE_TEXT) as Role[]).map((r) => <option key={r} value={r}>{ROLE_TEXT[r]}</option>)}
                </select>
                <button type="button" className="mini danger" onClick={() => void cloud.attempt(async () => { await cloud.client.people.remove(group.id, m.id); load(); })}>Remove</button>
              </span>
            ) : <span className="small">{ROLE_TEXT[roleOf(m.role)]}</span>}
          </li>
        ))}
      </ul>

      {owner && (
        <>
          <h3 style={{ marginTop: 16 }}>Invite someone</h3>
          <form onSubmit={(e) => { e.preventDefault(); void cloud.attempt(async () => { const i = await cloud.client.people.invite(group.id, { email, role }); setEmail(''); load(); copy(i.id); }); }}>
            <label>Their email <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required /></label>
            <label>Role
              <select value={role} onChange={(e) => setRole(e.target.value as 'member' | 'viewer')}>
                <option value="member">{ROLE_TEXT.member}</option>
                <option value="viewer">{ROLE_TEXT.viewer}</option>
              </select>
            </label>
            <button type="submit" className="btn outline"><b>Make an invitation link</b></button>
          </form>
          {invites.length > 0 && (
            <>
              <p className="small muted" style={{ marginTop: 8 }}>Kaabil does not send email yet. Send the link yourself; it works once, for that email, for 7 days.</p>
              <ul className="plain">
                {invites.map((i) => (
                  <li key={i.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <span><b>{i.email}</b> · {ROLE_TEXT[roleOf(i.role)]}<br /><span className="small muted">Until {when(i.expiresAt)}</span><br /><code className="small" style={{ wordBreak: 'break-all' }}>{inviteLink(i.id)}</code></span>
                    <span className="row" style={{ gap: 6 }}>
                      <button type="button" className="mini" onClick={() => copy(i.id)}>{copied === i.id ? 'Copied' : 'Copy link'}</button>
                      <button type="button" className="mini danger" onClick={() => void cloud.attempt(async () => { await cloud.client.people.cancelInvite(i.id); load(); })}>Cancel</button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <h3 style={{ marginTop: 16 }}>Leave{owner ? ' or delete' : ''}</h3>
      <button type="button" className="link-button" onClick={() => void cloud.attempt(async () => { await cloud.client.people.leave(group.id); await cloud.refreshMe(); })}>Leave this care group</button>
      {owner && (
        <form onSubmit={(e) => { e.preventDefault(); if (confirmName === group.personName) void cloud.attempt(async () => { await cloud.client.people.deleteGroup(group.id); await cloud.refreshMe(); }); }}>
          <p className="small muted">Deleting removes the care group for everyone, with all its medicines, doses, alerts, phones and recordings. Type <b>{group.personName}</b> to confirm.</p>
          <label>Name <input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} autoComplete="off" /></label>
          <button type="submit" className="btn outline-danger" disabled={confirmName !== group.personName}><b>Delete this care group</b></button>
        </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- an invitation link

/** #invite/<id>: the invitee, signed in with the invited email, accepts or declines. */
export function InviteCard({ id, signedIn, onDone }: { id: string; signedIn: boolean; onDone: () => void }) {
  const [inv, setInv] = useState<Invitation | null>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (!signedIn) return;
    cloud.client.people.invitation(id).then(setInv, (e: unknown) => setProblem(cloud.errorText(e)));
  }, [id, signedIn]);
  const finish = (f: () => Promise<void>) => void cloud.attempt(async () => { await f(); await cloud.refreshMe(); if (inv) await cloud.openGroup(inv.organizationId).catch(() => undefined); onDone(); });

  return (
    <div className="card" role="region" aria-label="Invitation">
      <h3>An invitation to a care group</h3>
      {!signedIn && <p>Sign in, or create an account, with the email the invitation was made for. Then this invitation appears here.</p>}
      {problem && <p className="notice" role="alert">This invitation cannot be opened: {problem} It may have been used, cancelled or made for another email.</p>}
      {inv && (
        <>
          <p><b>{inv.inviterEmail}</b> invites you to help look after <b>{inv.organizationName?.replace(/ family$/, '') ?? 'someone'}</b>, as: {ROLE_TEXT[roleOf(inv.role)]}.</p>
          <p className="small muted">Valid until {when(inv.expiresAt)}.</p>
          <div className="btn-row">
            <Btn tone="ink" label="Accept" onClick={() => finish(() => cloud.client.people.accept(id))} />
            <Btn tone="outline" label="Decline" onClick={() => finish(() => cloud.client.people.decline(id))} />
          </div>
        </>
      )}
    </div>
  );
}

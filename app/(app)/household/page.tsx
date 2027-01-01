import Link from 'next/link';
import { requireUser } from '@/lib/session';
import { withUser } from '@/lib/db';
import { getManagedPeople, getMembers, type ManagedPerson } from '@/lib/data';
import { ConfirmButton } from '@/components/ConfirmButton';
import {
  addManagedPerson, createHousehold, joinHousehold, leaveHousehold, regenerateInviteCode, removeManagedPerson, renameHousehold,
  renameManagedPerson, setInTotal,
} from './actions';

const ERRORS: Record<string, string> = {
  not_found: 'That invite code wasn’t found. Codes work only once – ask your partner for the current one.',
  full: 'That household already has two people in it.',
  already_in_household: 'You’re already in a household. Leave it first to join another.',
  too_many_attempts: 'Too many attempts. For your security, please wait an hour and try again.',
  name_missing: 'Please enter a name.',
  too_many_people: 'You can manage up to 10 people.',
  failed: 'Something went wrong. Please try again.',
};

export default async function HouseholdPage({ searchParams }: { searchParams: Promise<{ error?: string; joined?: string; newcode?: string }> }) {
  const sp = await searchParams;
  const { userId } = await requireUser();
  const d = await withUser(userId, async (db) => {
    const h = await db.query<{ id: string; name: string; invite_code: string }>('select id, name, invite_code from households where id = my_household()');
    return { household: h.rows[0] ?? null, members: await getMembers(db), managed: await getManagedPeople(db) };
  });
  const mine = d.managed.filter((m) => m.managed_by === userId);
  const partners = d.managed.filter((m) => m.managed_by !== userId);

  const totalSwitch = (m: ManagedPerson) => (
    <form action={setInTotal} className="row" style={{ gap: 8 }}>
      <input type="hidden" name="id" value={m.user_id} />
      <input type="hidden" name="in_total" value={m.in_total ? '0' : '1'} />
      <span className={m.in_total ? 'tag peri' : 'tag'}>{m.in_total ? 'In your combined total' : 'Left out of your combined total'}</span>
      <button className="btn secondary small">{m.in_total ? 'Leave out' : 'Include'}</button>
    </form>
  );

  return (
    <div style={{ maxWidth: 760 }}>
      <h1>Household</h1>
      <p className="muted">Partners each keep their own login and accounts. In a shared household you can see each other’s total net worth and your combined total – never each other’s individual accounts. Joint accounts are stored once and split by ownership share.</p>
      {sp.error && <p className="error">{ERRORS[sp.error] ?? ERRORS.failed}</p>}
      {sp.newcode && <p className="notice">Here’s a new invite code. The old one no longer works.</p>}
      {sp.joined && <p className="notice">You’ve joined the household. Your combined view is now on the dashboard.</p>}

      {d.household ? (
        <div className="stack">
          {d.members.length < 2 && <div className="card peri">
            <div className="card-title">Invite your partner</div>
            <p style={{ marginBottom: 6 }}>Ask them to create their own Worthwise account, open <strong>Household</strong> and enter this code:</p>
            <div className="big num" style={{ letterSpacing: '0.12em', fontSize: '2rem' }}>{d.household.invite_code}</div>
            <p className="small" style={{ marginTop: 8, marginBottom: 8 }}>Only share it with your partner, in person or by private message. It works once, and a household can have two people.</p>
            <form action={regenerateInviteCode}><button className="btn secondary small" type="submit">Make a new code</button></form>
          </div>}
          <div className="card">
            <h2>{d.household.name}</h2>
            <ul className="list">
              {d.members.map((m) => (
                <li key={m.user_id}><span><strong>{m.name || m.email}</strong>{m.user_id === userId && <span className="tag" style={{ marginLeft: 8 }}>You</span>}</span><span className="small muted">{m.email}</span></li>
              ))}
            </ul>
            <form action={renameHousehold} className="row" style={{ marginTop: 12 }}>
              <input name="name" type="text" defaultValue={d.household.name} style={{ maxWidth: 280 }} aria-label="Household name" />
              <button className="btn secondary small">Rename</button>
            </form>
          </div>
          <div className="card">
            <h3>Leave household</h3>
            <p className="small muted">Your own accounts stay yours. Joint accounts keep their ownership shares, so each of you still sees your own share.</p>
            <form action={leaveHousehold}><button className="btn coral small">Leave household</button></form>
          </div>
        </div>
      ) : (
        <div className="grid grid-2">
          <form action={createHousehold} className="card">
            <h2>Start a household</h2>
            <p className="small muted">You’ll get an invite code to share with your partner.</p>
            <div className="field"><label htmlFor="name">Name</label><input id="name" name="name" type="text" placeholder="e.g. Maria & Mikko" /></div>
            <button className="btn">Create household</button>
          </form>
          <form action={joinHousehold} className="card">
            <h2>Join with a code</h2>
            <p className="small muted">Got a code from your partner? Enter it here.</p>
            <div className="field"><label htmlFor="code">Invite code</label><input id="code" name="code" type="text" required placeholder="AB12CD34" style={{ textTransform: 'uppercase' }} /></div>
            <button className="btn">Join household</button>
          </form>
        </div>
      )}

      <div className="card" style={{ marginTop: 18 }}>
        <h2>People you manage</h2>
        <p className="small muted">For someone without their own login, such as your child. You add their accounts and update them at your check-in. Their money is kept apart from yours, and you choose whether it counts in your combined total. A partner in your household sees their name and total, but not their accounts, and makes their own choice for their own combined view.</p>
        {d.managed.length > 0 && (
          <ul className="list" style={{ marginBottom: 14 }}>
            {mine.map((m) => (
              <li key={m.user_id} style={{ display: 'block' }}>
                <form action={renameManagedPerson} className="row" style={{ marginBottom: 10 }}>
                  <input type="hidden" name="id" value={m.user_id} />
                  <input name="name" type="text" required maxLength={120} defaultValue={m.name} style={{ maxWidth: 220 }} aria-label={`${m.name}: name`} />
                  <button className="btn ghost small">Rename</button>
                </form>
                <div className="row">
                  {totalSwitch(m)}
                  <Link className="btn secondary small" href={`/accounts/new?owner=${m.user_id}`}>+ Add account</Link>
                  <ConfirmButton
                    action={removeManagedPerson} fields={{ id: m.user_id }} tone="ghost"
                    label="Remove" confirmLabel="Yes, remove" question={`Remove ${m.name}?`}
                  />
                </div>
              </li>
            ))}
            {partners.map((m) => (
              <li key={m.user_id} style={{ flexWrap: 'wrap' }}>
                <span><strong>{m.name}</strong> <span className="small muted">managed by your partner</span></span>
                {totalSwitch(m)}
              </li>
            ))}
          </ul>
        )}
        <form action={addManagedPerson} className="row">
          <input name="name" type="text" required maxLength={120} placeholder="Name" style={{ maxWidth: 220 }} aria-label="Name of the person to add" />
          <button className="btn small">Add person</button>
        </form>
      </div>
    </div>
  );
}

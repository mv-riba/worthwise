import Link from 'next/link';
import { requireUser } from '@/lib/session';
import { withUser } from '@/lib/db';
import { getAccounts, getManagedPeople, getShares, type AccountRow } from '@/lib/data';
import { CATEGORY_OF, TYPE_LABELS, formatMoney, monthLabel, type Category } from '@/lib/core/constants';
import { restoreAccount } from './actions';

const ORDER: Category[] = ['Cash', 'Investments', 'Property', 'Pensions', 'Crypto', 'Other assets', 'Mortgages', 'Other debts'];

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const sp = await searchParams;
  const { userId } = await requireUser();
  const { accounts, shares, managed } = await withUser(userId, async (db) => {
    const accounts = await getAccounts(db, userId, { includeArchived: true });
    return {
      accounts,
      shares: await getShares(db, accounts.map((a) => a.id)),
      managed: (await getManagedPeople(db)).filter((m) => m.managed_by === userId),
    };
  });
  const active = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);
  const mine = active.filter((a) => !a.managed_id);

  const item = (a: AccountRow) => {
      const others = shares.filter((s) => s.account_id === a.id && s.user_id !== userId);
      return (
        <li key={a.id}>
          <div>
            <Link href={`/accounts/${a.id}`}><strong>{a.name}</strong></Link>{' '}
            {a.is_joint && <span className="tag joint">Joint</span>}{' '}
            {a.is_fixed && <span className="tag peri">Fixed</span>}
            <div className="tiny muted">
              {TYPE_LABELS[a.type]} · {a.currency}
              {!a.managed_id && a.my_share < 100 && ` · your share ${a.my_share}%`}
              {!a.managed_id && others.length > 0 && ` · with ${others.map((o) => `${o.name ?? o.external_name} ${o.share_pct}%`).join(', ')}`}
            </div>
          </div>
          <div className="right">
            <div className="num"><strong>{formatMoney(a.latest_balance, a.currency)}</strong></div>
            <div className="tiny muted">{a.latest_month ? monthLabel(a.latest_month) : 'no balance yet'}</div>
          </div>
        </li>
      );
  };

  return (
    <div>
      <div className="row between" style={{ marginBottom: 16 }}>
        <h1>Accounts</h1>
        <Link className="btn" href="/accounts/new">+ Add account</Link>
      </div>
      {sp.deleted && <p className="notice">The account was deleted.</p>}
      {active.length === 0 && (
        <div className="card">
          <h2>Let’s add your first account</h2>
          <p className="muted">Start with what you have: bank accounts, savings, pensions, property and its mortgage, credit cards, crypto. You can always add more later.</p>
          <Link className="btn" href="/accounts/new">Add an account</Link>
        </div>
      )}
      <div className="grid grid-2">
        {ORDER.map((cat) => {
          const list = mine.filter((a) => CATEGORY_OF[a.type] === cat);
          if (!list.length) return null;
          return (
            <div className="card" key={cat}>
              <h2>{cat}</h2>
              <ul className="list">
                {list.map(item)}
              </ul>
            </div>
          );
        })}
      </div>
      {managed.map((m) => {
        const list = active.filter((a) => a.managed_id === m.user_id);
        return (
          <div className="card" style={{ marginTop: 18 }} key={m.user_id}>
            <div className="row between">
              <h2>{m.name}’s accounts</h2>
              <Link className="btn secondary small" href={`/accounts/new?owner=${m.user_id}`}>+ Add for {m.name}</Link>
            </div>
            <p className="small muted">You manage these. They’re kept apart from your own net worth and {m.in_total ? 'count' : 'don’t count'} in your combined total. <Link href="/household">Change</Link></p>
            {list.length > 0 ? <ul className="list">{list.map(item)}</ul> : <p className="small muted" style={{ marginBottom: 0 }}>No accounts yet.</p>}
          </div>
        );
      })}
      {archived.length > 0 && (
        <div className="card" style={{ marginTop: 18 }}>
          <h2>Closed accounts</h2>
          <ul className="list">
            {archived.map((a) => (
              <li key={a.id}>
                <span className="muted">{a.name} · {TYPE_LABELS[a.type]}</span>
                <form action={restoreAccount}><input type="hidden" name="id" value={a.id} /><button className="linkbtn small">Reopen</button></form>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

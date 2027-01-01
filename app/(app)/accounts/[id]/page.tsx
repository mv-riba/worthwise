import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/session';
import { withUser } from '@/lib/db';
import { getAccounts, getManagedPeople, getMembers, getPropertyValues, getShares } from '@/lib/data';
import { formatMoney, monthLabel } from '@/lib/core/constants';
import { LineChart } from '@/components/Charts';
import { AccountForm } from '../AccountForm';
import { groupShares } from '../shares';
import { archiveAccount, deleteAccount } from '../actions';
import { ConfirmButton } from '@/components/ConfirmButton';

export default async function EditAccountPage({ params }: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId, profile } = await requireUser();
  const data = await withUser(userId, async (db) => {
    const accounts = await getAccounts(db, userId, { includeArchived: true });
    const account = accounts.find((a) => a.id === id);
    if (!account) return null;
    const [shares, propShares, members, managed, values, history] = await Promise.all([
      getShares(db, [id]),
      account.type === 'mortgage' ? getShares(db, accounts.filter((x) => x.type === 'property').map((x) => x.id)) : Promise.resolve([]),
      getMembers(db),
      getManagedPeople(db),
      account.type === 'property' ? getPropertyValues(db, [id]) : Promise.resolve([]),
      db.query<{ month: string; balance: number }>('select month, balance from snapshots where account_id = $1 order by month', [id]),
    ]);
    return { account, accounts, shares, propShares, members, managed, values, history: history.rows };
  });
  if (!data) notFound();
  const { account: a } = data;

  return (
    <div>
      <p className="small"><Link href="/accounts">← Accounts</Link></p>
      <h1>{a.name}</h1>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <AccountForm
          account={a}
          shares={data.shares}
          me={{ id: userId, name: profile.name || 'Me' }}
          partners={data.members.filter((m) => m.user_id !== userId).map((m) => ({ id: m.user_id, name: m.name || m.email || 'Partner' }))}
          managed={data.managed.filter((m) => m.managed_by === userId).map((m) => ({ id: m.user_id, name: m.name }))}
          properties={data.accounts.filter((x) => x.type === 'property' && x.id !== a.id).map((x) => ({ id: x.id, name: x.name }))}
          propertyShares={groupShares(data.propShares)}
          defaultCurrency={profile.display_currency}
        />
        <div className="stack">
          <div className="card">
            <h2>{a.type === 'property' ? 'Market value history' : 'Balance history'}</h2>
            <LineChart
              months={data.history.map((h) => h.month)}
              series={[{ name: a.name, color: '#7c85f0', values: data.history.map((h) => h.balance), fill: true }]}
              currency={a.currency}
              height={200}
            />
            {a.type !== 'property' && data.history.length > 0 && (
              <table className="table small" style={{ marginTop: 10 }}>
                <thead><tr><th>Month</th><th className="right">Balance</th><th></th></tr></thead>
                <tbody>
                  {[...data.history].reverse().slice(0, 12).map((h) => (
                    <tr key={h.month}>
                      <td>{monthLabel(h.month)}</td>
                      <td className="right num">{formatMoney(h.balance, a.currency)}</td>
                      <td className="right"><Link href={`/check-in?month=${h.month.slice(0, 7)}`}>Edit</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {a.type === 'property' && data.values.length > 0 && (
              <table className="table small" style={{ marginTop: 10 }}>
                <thead><tr><th>Month</th><th>Value</th><th>Source</th><th></th></tr></thead>
                <tbody>
                  {[...data.values].reverse().slice(0, 12).map((v) => (
                    <tr key={v.month}>
                      <td>{monthLabel(v.month)}</td>
                      <td className="num">{formatMoney(v.value, a.currency)}</td>
                      <td className="muted">{v.source === 'manual' ? 'Entered by you' : `Index ${v.index_period ?? ''}`}</td>
                      <td className="right"><Link href={`/check-in?month=${v.month.slice(0, 7)}`}>Edit</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="card">
            <h3>Close or delete</h3>
            <p className="small muted">Closing keeps its history in your trend and sets the balance to zero from this month. Deleting removes it and all its history.</p>
            <div className="row">
              {!a.archived && (
                <form action={archiveAccount}><input type="hidden" name="id" value={a.id} /><button className="btn secondary small">Close account</button></form>
              )}
              <ConfirmButton
                action={deleteAccount} fields={{ id: a.id }}
                label="Delete" confirmLabel="Yes, delete it" question="Delete this account and all its history?"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

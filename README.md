# Worthwise

A household net worth tracker: a monthly check-in for bank accounts, savings, pensions, property, mortgages, cards and crypto, in any currency, with a shared household view.

Built with Next.js (App Router) + Neon Postgres + Neon Auth, for hosting on Vercel.

---

## Setting it up (about 15 minutes)

You'll need [Node.js](https://nodejs.org) 20 or newer on your computer. Open a terminal **in this folder** for every command below.

> **Tip:** You can also open this folder in Claude Code and paste the set-up prompt Neon gave you. Claude Code can run all of these steps for you, including `npm run build`.

### 1. Install the app's packages

```bash
npm install
```

### 2. Connect the Neon database

These are the commands from your Neon project page:

```bash
npx neon@latest init -y --org-id org-ancient-paper-92700644 --project-id icy-leaf-07931508 --branch production --services postgres
npx neon@latest deploy
```

If a browser window opens asking you to sign in to Neon, finish signing in there. `neon deploy` creates a file called `.env.local` containing `DATABASE_URL`.

### 3. Turn on Neon Auth (email and password login)

1. Open the [Neon Console](https://console.neon.tech) → your **Worthwise** project → **Auth**, and enable it.
2. Copy the **Auth URL** it shows you.
3. Open `.env.local` in a text editor and add two lines (see `.env.example`):

   ```
   NEON_AUTH_BASE_URL=paste-the-auth-url-here
   NEON_AUTH_COOKIE_SECRET=paste-a-long-random-string-here
   ```

   To make the random string, run `openssl rand -base64 32` and copy what it prints.

4. **Turn on email verification.** In the Neon Console → **Auth** → **Settings**, switch on **Verify at Sign-up** and choose **Verification code**. New users then get a 6-digit code by email, and can't sign in until they've entered it. Password reset ("Forgot your password?") also works by emailed code. Neon sends these emails for you; there's no email service to set up.

### 4. Create the database tables

```bash
npm run db:setup
```

This runs `db/schema.sql` and then a check. It should print 9 tables, all with `rls_on: true`, followed by `Accounts visible to a stranger (should be 0): 0`.

*(Alternative: paste the whole of `db/schema.sql` into the Neon **SQL Editor** and press Run, then do the same with `db/check.sql`.)*

### 5. Try it on your computer

```bash
npm run build
npm run dev
```

Open http://localhost:3000. Create an account, add a couple of accounts, then do a check-in.

### 6. Put it online with your own domain

1. Push this folder to a new GitHub repository, the same way as your Vivig and Streaks apps.
2. In [Vercel](https://vercel.com), choose **Add New → Project** and import the repository.
3. Under **Environment Variables**, add `DATABASE_URL`, `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET`, copied from `.env.local`.
4. Deploy. Then go to **Settings → Domains** and add your domain, e.g. `worthwise.yourdomain.com`.
5. In Neon's **Auth** settings, add that domain to the list of allowed domains, if it has one, so sign-in works there.

### Security

See [SECURITY.md](SECURITY.md) for how your data is protected, and a one-time checklist of settings to switch on.

### Installing an update

1. Unzip the new version somewhere else, for example in Downloads.
2. Open the new folder, select everything inside it (Cmd+A on a Mac, Ctrl+A on Windows) and drag it into your existing project folder. Choose **Replace** when asked. Your `.env.local` (your keys) and `node_modules` aren't in the zip, so they're kept.
3. Run `npm install`, then `npm run db:setup` to apply any database changes. It's safe to run again, and your data is kept.
4. Restart `npm run dev`, or commit and push to GitHub so Vercel redeploys.

---

## How it works

### The database (plain English)

| Table | What it holds |
|---|---|
| **profiles** | One row per person: name, email, preferred display currency and which household they belong to. |
| **households** | Groups partners together, with an invite code to join. |
| **accounts** | Every account or asset. Each has a type, a currency and a joint flag. Mortgages can link to a property. Debts are stored as negative numbers. |
| **ownership_shares** | Who owns what percentage. An individual account has one row at 100%. A joint one has a row per partner (default 50/50). Properties and mortgages can also list people outside the app, e.g. "Mum 40%". |
| **snapshots** | One balance per account per month, in the account's own currency. |
| **checkins** | One row per person per month: last month's spendings as you typed them in. (An old income column is kept but no longer used.) |
| **property_values** | Each property's monthly market value, and whether it came from the price index or from you. |
| **total_exclusions** | Which managed people (e.g. a child) each person leaves out of their own combined total. |
| **exchange_rates** | How much of each currency one euro bought that month, so past totals stay accurate. |

### Privacy and security

- Manual entry only. No bank connections and no bank credentials.
- **Row-level security** is switched on for every table. Each web request runs as a restricted database role, `worthwise_app`, with the signed-in user's id attached. The database itself then decides what that person may see:
  - your own accounts;
  - joint accounts in your household;
  - accounts of people you manage (see below);
  - your partner's **total** only, and the total of anyone they manage. This comes from one function, `household_monthly_summary`, which adds things up and returns a single number per person per month. It never shows their individual accounts.
- Nobody can move themselves into a household by editing their profile. Joining only works through the invite code.

### People you manage (e.g. a child)

On the **Household** page you can add someone who has no login of their own. You add their accounts (choose them under **Who owns this?**) and update them in your own monthly check-in.

- Their money never counts in your own net worth. They get their own tab on the dashboard.
- You choose whether they count in your **Combined** total. Your partner has the same switch for their own view, so your totals differ if you choose differently.
- Only you can see and edit their accounts. Your partner sees their name and total.
- They don't use up the household's two places, and up to 10 people can be added.
- A person can only be removed once they have no accounts, so their money can't fall back to you by accident.
- In the database they are a row in `profiles` with `managed_by` set. Handing the accounts over to a login of their own isn't built yet.

### The maths

- **Your share:** each account counts at your ownership percentage. Joint items are stored once, so the combined total never counts them twice.
- **Equity:** your % of the property's value, minus your share of each mortgage linked to it. Property ownership and mortgage ownership are tracked separately. A new mortgage is yours alone (100%) unless you choose **Shared**. You then enter each holder's share; holders can be people in your household or outside the app. A **Use the same split as the property** button copies the property's percentages, but only if you click it.
- **Currencies:** each balance is converted at that month's rate. Rates come from the European Central Bank via [Frankfurter](https://frankfurter.dev) (free, no key), and are stored with each month.
- **Last month's spendings:** each person types in what they spent last month at their check-in (for example from their bank app's monthly summary), in any currency. It's shown under the month of that check-in. The combined view adds both partners' figures together.
- **Expected monthly spending:** the median (middle value) of the last 6 months with spendings entered. In the combined view only months where both partners entered theirs are used, so a half-filled month doesn't pull it down. A median ignores one-off spikes, like a holiday or a big purchase, much better than an average. It's labelled as an estimate.
- **Portfolio growth:** the change in everything else (pensions, property, crypto, fixed savings, mortgages).
- **Property estimates:** each month, the last known value is moved in line with a house price index: *new value = last value × latest index ÷ index when that value was set*. You can always type your own figure, and the history of values is kept. Which index is used depends on the **country**, **area** and **type of home** you enter for the property (`planValuation` in `lib/core/constants.ts`):
  - United Kingdom: [HM Land Registry UK House Price Index](https://landregistry.data.gov.uk/app/ukhpi) for the area you type (e.g. "London"), using the flat or terraced index where the type matches. If the area isn't recognised, the UK-wide index is used.
  - Finland: [Statistics Finland](https://pxdata.stat.fi). Flats and terraced houses use table `StatFin/ashi/15iq.px`, monthly by city (e.g. "Helsinki"). Detached houses use `StatFin/kihi/15hx.px`, quarterly by region (e.g. "Greater Helsinki"). If an area isn't recognised, the whole country is used. If Statistics Finland renames these tables, set `FI_APARTMENTS_TABLE` / `FI_HOUSES_TABLE`.
  - Other EU and EEA countries (plus Switzerland and Turkey): the [Eurostat](https://ec.europa.eu/eurostat) national house price index, quarterly, for the whole country.
  - Anywhere else: you enter the value yourself. More countries can be added in `planValuation` and `fetchPriceIndex` (`lib/external.ts`).
  - The indices are published 1–3 months behind, so estimates move in steps.
- **Crypto:** choose a coin, or type any ticker symbol, and enter the number of coins. The value updates live from the current price as you type, using [Coinbase](https://www.coinbase.com) with [CoinGecko](https://www.coingecko.com) as a backup. The number of coins and the price used are saved with that month's snapshot. You can still type your own value instead.
- **Investment accounts:** stocks and shares accounts, funds and similar, in any country. Enter the total value each month. Changes count as portfolio growth, not spending.
- **Suggestions:** simple rules in `lib/core/suggestions.ts`. They cover idle cash, a thin emergency buffer, card debt alongside savings, the crypto share of assets, growth compared with spending, and a missing pension. Each one carries a "general information, not financial advice" note.

### Monthly check-in and history

The dashboard shows a reminder banner until you've checked in for the current month. On the check-in page you can choose any past month, which is how you'll add history from your Excel sheets (each month is saved with that month's exchange rates).

**Last month's spendings** are optional, but they're what the expected monthly spending and the emergency-buffer suggestions are based on.

The **History** page lists every month you've checked in. **Edit** opens that month so you can correct figures (saving replaces the old ones). **Delete** removes that month's income and the balances you entered for it; balances your partner entered for joint accounts are kept. Each account's page also lists its past balances with an Edit link.

**Deleting an account** removes that one account and all its history. It doesn't delete your Worthwise login. **Closing** an account instead keeps its history and sets it to zero from this month.

---

## Project map

```
app/
  page.tsx                 landing page
  auth/                    sign in, sign up, email verification, forgot/reset password (Neon Auth)
  api/price/               live crypto prices for the forms
  api/auth/[...path]/      Neon Auth API route
  (app)/dashboard/         totals, trend, spending vs growth, breakdown, equity, suggestions
  (app)/history/           past check-ins: edit or delete a month
  (app)/check-in/          monthly check-in form + save
  (app)/accounts/          list, add, edit, close, delete
  (app)/household/         create / join / leave household
  (app)/settings/          name and display currency
components/                charts (plain SVG, no chart library) and navigation
lib/
  db.ts                    database connection; every query runs under row-level security
  session.ts               signed-in user + profile
  data.ts                  database queries
  external.ts              exchange rates, crypto prices, house price indices
  valuation.ts             property estimate logic
  dashboard.ts             turns data into dashboard figures
  core/                    pure maths, constants and suggestion rules (unit-tested)
db/
  schema.sql               full database setup (safe to run again)
  check.sql                confirms the setup worked
  test_rls.sql             security test scenario used during development
tests/                     unit tests: npm test
```

## Later (after the MVP)

- Bulk import of past months from the Excel sheets (single past months can already be entered on the check-in page).
- Email reminders for the monthly check-in (for example a Vercel Cron job plus an email service).

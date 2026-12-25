# Splitsies

Split trip costs with friends. Open a link, pick your name, add what you paid, and the app works out a short list of who pays whom. No accounts.

Built with Next.js, SQLite through Turso, Drizzle and Tailwind. `splitsies-plan.html` explains the design.

## Run it

You need Node 20.9 or newer and pnpm.

```sh
pnpm install
pnpm dev
```

Open http://localhost:3000. Data goes in `local.db`, which the first run creates. Delete that file to start over.

To try it on your phone, join the same Wi-Fi and open the "Network" address that `pnpm dev` prints.

## Test it

```sh
pnpm test        # money rules, and the data layer on a real SQLite file
pnpm test:e2e    # two phones in a real browser (needs Google Chrome)
pnpm typecheck
pnpm lint
```

## Put it online

1. Create a database at [turso.tech](https://turso.tech). Copy its URL and create a token.
2. Push this folder to a Git repository and import it in [Vercel](https://vercel.com).
3. In Vercel's project settings, add `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and `TRIP_CREATION_CODE`. The last one is a code you make up and share with friends who may start trips. Use a few random words, not something guessable. Tick only the Production environment, so preview builds never touch real data.
4. Set the function region close to the database region. Every page makes a few database calls.
5. Deploy. Each deploy updates the database tables before it builds.

Vercel's Hobby plan is for personal, non-commercial use.

## Back it up

Turso's free plan can restore only the past day. Put the two `TURSO_` variables in a file called `.env.turso`, which Git ignores, then run:

```sh
pnpm backup                              # saves backups/<time>.db
pnpm restore backups/<time>.db           # fills a new, empty database
```

Backups contain every trip and its link. Keep them private.

## Where things are

| Path | What it does |
| --- | --- |
| `src/lib/money.ts` | Currencies, reading typed amounts, formatting |
| `src/lib/split.ts` | Who owes what for one expense |
| `src/lib/balances.ts` | Balances and the settle-up list |
| `src/lib/store.ts` | Every database read and write, including undo |
| `src/lib/session.ts` | The cookie that remembers your trips and names |
| `src/app/actions.ts` | What the browser can ask the server to do |

To change the tables, edit `src/db/schema.ts`, run `pnpm db:generate`, and commit the new file in `drizzle/`.

## Things to know

- Anyone with a trip's link can read and edit it. If a link gets out, replace it under People.
- Starting a trip online needs the trip code. Joining one needs only its link. To change the code, edit `TRIP_CREATION_CODE` in Vercel and redeploy. Existing trips aren't affected.
- Without `TRIP_CREATION_CODE`, nobody can start a trip on Vercel. On your own computer no code is needed unless you set one.
- Names run on trust. Anyone in a trip can switch to anyone else's name.
- To add a currency, add a line to `src/lib/money.ts`. Check its number of decimals, because amounts are stored in its smallest unit.

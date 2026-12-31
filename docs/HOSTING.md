# Put CELL ZERO online (free)

One free Cloudflare Worker serves the page, duel rooms, squad rooms, accounts, friends and rankings. The database is created by itself. There is no password or key to store.

**Done on 31 December 2026.** The game runs at **[cell-zero.ronsug-1234.workers.dev](https://cell-zero.ronsug-1234.workers.dev)** on the free plan. Every upload to the `main` branch on GitHub updates it by itself within about a minute. Test results on the hosted game are in the [testing report](TESTING_REPORT.md#on-the-hosted-game).

The steps below show how it was set up, and how to host a copy.

## 1. GitHub

1. The source is at [rawanalosaimi-glitch/CELL-ZERO](https://github.com/rawanalosaimi-glitch/CELL-ZERO).

## 2. Cloudflare

1. Create a free account at [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) and confirm the email.
2. Open **Workers & Pages**, choose **Create**, then import a repository from GitHub. Give access to `CELL-ZERO` only.
3. Fill in:

| Field | Value |
|---|---|
| Project name | `cell-zero` |
| Build command | `npm run build:online` |
| Deploy command | `npx wrangler deploy` |

4. Deploy. The game appears at `https://cell-zero.<your-name>.workers.dev`. Write that address down.

Button names may differ slightly. Every later upload to GitHub updates the site by itself.

## 3. Check it

Automatic: on GitHub, open **Actions**, **Live game**, **Run workflow**, and enter the address. Real browsers then play duels and squad missions on it, and delete their accounts afterwards. It uses part of the daily free quota, and an upload during the run would break its matches.

By hand:

1. Open the address on a phone. The home screen has **Radiation Duel**, and inside it **Invite a friend**. If that button is missing, the build command is wrong.
2. Play the [two-device test](PLAYTEST.md#two-devices-radiation-duel).

## 4. Google sign-in (optional)

Without this step, players are guests with a player ID, and everything works. Google sign-in only lets a player open the same profile on a second device.

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create a project and choose **Create credentials**, **OAuth client ID**, type **Web application**. If it asks for a consent screen, choose **External** and ask for no extra scopes.
2. Under **Authorized JavaScript origins**, add your `https://cell-zero.<your-name>.workers.dev` address. No redirect address is needed.
3. Copy the **client ID** into `GOOGLE_CLIENT_ID` in `wrangler.jsonc` and upload. The client ID is public. **Never upload or send the client secret**; the game does not use it.

Checked only with a stand-in key, never with Google itself.

## Free limits

| Limit per day | Free plan | What it means here |
|---|---|---|
| Requests, including live messages | 100,000 | **About 145 duels of full length** (680 messages each). Up to about 20 times more if Cloudflare counts 20 messages as one, as it does for paid billing. Its pages do not say this holds for the free limit |
| The same limit, squad missions | 100,000 | About 110 to 140 missions, estimated from message counts |
| Active time | 13,000 GB-s | About 550 duels of 3 minutes |
| Rows written | 100,000 | About 10 for each duel |
| Page and files | No limit | The solo game keeps working when duels are full |

When a limit is reached, online play stops until 00:00 UTC (03:00 in Riyadh). A free plan does not send a bill.

Sources, read on 31 December 2026 through search extracts because the pages do not open from here: [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/).

## On your own computer

`npm run online` starts the same server at `http://localhost:8787`. Two browser windows can duel there. It is for testing: other devices cannot reach it.

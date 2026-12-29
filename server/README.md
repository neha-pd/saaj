# SAAJ backend

One Cloudflare Worker that runs the whole shop: it serves the website and dashboard (built from the folder above), keeps
sarees, stock and orders in a D1 database, stores photos in KV, and gives Gemini its tools at `/mcp`.

| File | What it does |
| --- | --- |
| `src/shop.ts` | The shop's rules: stock, orders, payments. The website, dashboard and Gemini all use these. |
| `src/api.ts` | `/api/…` for the website, `/api/admin/…` for the dashboard |
| `src/auth.ts` | Staff passcodes and sign-in |
| `src/mcp.ts` | The tools Gemini gets |
| `src/pages.ts` | Live product pages, sitemap, the "Let Gemini run the shop?" page |
| `src/photos.ts` | Photo and video storage |
| `src/site.ts` | First screen, collection pictures, exhibitions and popups (dashboard → Website) |
| `src/alerts.ts` | The email the team gets for each website order, through Resend |
| `src/instagram.ts` | Brings new Instagram reels to the site every hour, by hashtag |
| `migrations/` | The database's structure |

## Try it on your computer

Once everything below has been done, `npm run local` in the folder above starts it again.

```bash
npm install                                   # here and in the folder above
npm run db:local && npm run seed:local        # a local database with the four starter sarees
(cd .. && NEXT_PUBLIC_SITE_URL=http://localhost:8787 npm run build:live)
echo 'SETUP_CODE=local-setup-code' > .dev.vars
npm run dev                                   # http://localhost:8787 and /dashboard
npm test                                      # 23 checks, with their own throwaway database
```

## Put it live (first time)

Use SAAJ's own Cloudflare account. The named profile keeps it apart from any other Cloudflare login on the computer.

```bash
npx wrangler auth create saaj && npx wrangler auth activate saaj .
npx wrangler whoami                           # must show SAAJ's account before you go on
npx wrangler d1 create saaj --location apac   # copy its id into wrangler.jsonc
npx wrangler kv namespace create OAUTH_KV     # same
npx wrangler kv namespace create PHOTOS       # same
```

Set `PUBLIC_URL` in `wrangler.jsonc` to the shop's address, with no slash at the end. Then:

```bash
npm run db:live && npm run seed:live
(cd .. && NEXT_PUBLIC_SITE_URL=<the same address> npm run build:live)
npx wrangler secret put SETUP_CODE            # a long random code; say yes when it offers to create the Worker
npx wrangler deploy
```

Open `/dashboard`, enter the setup code and create the owner. Save the passcode it shows: it appears once.

## Later updates

```bash
npm test && (cd .. && NEXT_PUBLIC_SITE_URL=<address> npm run build:live) && npm run deploy
```

Run `npm run db:live` first if `migrations/` has a new file. Never edit a migration that is already live: add a new one.

## Order emails

The owner pastes a Resend key in Settings, and a test email proves it works. Resend's free plan allows 100 emails a day.
Without a domain of its own, it only delivers to the address the Resend account was opened with. If Resend is down, the
hourly job tries again for a day; the order is always in the dashboard.

## Instagram reels

The owner connects Instagram once, in the dashboard under Settings (the steps are written there). The account must be a
business or creator account.

- A reel shows on the site when its caption has one of the hashtags chosen in Settings, such as #review or #exhibition.
- Reels with their own sound play on the site. Instagram keeps back videos that use its songs: those show their cover and open
  on Instagram. Staff can upload such a video in Settings, and it plays without sound.
- The access key renews itself every week. If the owner changes the Instagram password, connect again.

## Good to know

- **Payment is collected outside the website.** Staff check the money has arrived, then record it. To add automatic matching
  later, call `recordPayment` in `src/shop.ts` from the new code. It refuses overpayment and double recording.
- **Stock can't go below zero.** The database refuses it, so two people can't buy the same last piece.
- **Empty stock means "not counted".** The saree can always be ordered, and staff confirm it.
- **A new address** (custom domain) means changing `PUBLIC_URL`, rebuilding, and connecting Gemini again.
- **Lost owner passcode:** another owner can make a new one in Settings. With no owner left, run
  `UPDATE staff SET active = 0 WHERE role = 'owner'` on the database, and `/dashboard` asks for the setup code again.

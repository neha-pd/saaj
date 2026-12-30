# SAAJ backend

One Cloudflare Worker that runs the whole shop: it serves the website and dashboard (built from the folder above), keeps
sarees, stock and orders in a D1 database, stores photos in KV, and gives Claude and Gemini their tools at `/mcp`.

| File | What it does |
| --- | --- |
| `src/shop.ts` | The shop's rules: stock, orders, payments. The website, dashboard and Gemini all use these. |
| `src/api.ts` | `/api/…` for the website, `/api/admin/…` for the dashboard |
| `src/auth.ts` | Staff sign-in: email and password, reset links, passcodes |
| `src/couriers.ts` | Reads a pasted tracking number, link or courier message, and makes the customer's tracking link |
| `src/customers.ts` | Customer accounts, first-time / second-time / regular groups |
| `src/offers.ts` | Offers, vouchers that work once, their limits and what each code brought in |
| `src/outreach.ts` | Offers and news by email, only to customers who said yes |
| `src/tryon.ts` | "See it on you", with Cloudflare's free AI |
| `src/mcp.ts` | The chat tools: orders, sarees, customers, vouchers, website, closing the shop |
| `src/mcp-studio.ts` | The chat tools for photos and posters |
| `src/photo-box.ts` | The box that opens inside the chat, where staff add photos |
| `src/tray.ts` | Photos sent in for chat to use, and pictures brought in from a link |
| `src/poster-maker.ts` | Draws a finished poster by opening our own `/poster/` page in Cloudflare's browser |
| `src/top.ts` | Full-width posters on top of the home page (drawn by `../src/lib/top-posters.ts`) |
| `src/closed.ts` | Closing the whole shop for a while |
| `src/pages.ts` | Live product pages, sitemap, the "Let Claude run the shop?" page |
| `src/photos.ts` | Photo and video storage |
| `src/site.ts` | The home page (big photo with price tags, sections, words), collection pictures, exhibitions and popups (dashboard → Website). What a new shop starts with is in `../src/lib/home-content.ts` |
| `src/alerts.ts` | The email the team gets for each website order, through Resend |
| `src/colour-finder.ts` | Fills in a saree's colours from its first photo, for the shop's colour filter |
| `src/visits.ts` | Counts visits and looks per day, with no cookies, for the Visitors page |
| `src/search-engines.ts` | Tells Bing and others when a saree changes (indexnow.org) |
| `src/instagram.ts` | Brings new Instagram reels to the site every hour, by hashtag, caption or staff's choice |
| `src/reel-words.ts` | Sorts a reel by the words in its caption |
| `src/inbox.ts` | Instagram messages: read live, answered from the dashboard or by chat, never stored |
| `migrations/` | The database's structure |

## Try it on your computer

Once everything below has been done, `npm run local` in the folder above starts it again.

```bash
npm install                                   # here and in the folder above
npm run db:local && npm run seed:local        # a local database with the starter sarees
(cd .. && NEXT_PUBLIC_SITE_URL=http://localhost:8787 npm run build:live)
printf 'SETUP_CODE=local-setup-code\nAPP_KEY=any-long-random-text\n' > .dev.vars
npm run dev                                   # http://localhost:8787 and /dashboard
npm test                                      # 44 checks, with their own throwaway database
```

## Live since 30 December 2026: https://shopsaaj.com

Everything is in SAAJ's own Cloudflare account, on the free plan. The `saaj` login profile is tied to this folder, so commands
here never touch another account (`npx wrangler whoami` shows which one is in use).

| Part | Where |
|---|---|
| Shop | Worker `saaj` on shopsaaj.com |
| www.shopsaaj.com | Worker `saaj-www` (`www.jsonc`), sends people to shopsaaj.com |
| Data and photos | D1 database `saaj`, KV stores `OAUTH_KV` and `PHOTOS` |
| Emails | Resend, from orders@shopsaaj.com. Answers go to the team's inbox (the first address in Settings) |
| Secrets | Set in Cloudflare. A copy is in `~/.config/saaj/live.env` on this Mac. Never change `APP_KEY`: every password and PIN depends on it |

To set it up again somewhere else: create the database and the two stores, put their ids in `wrangler.jsonc`, change `PUBLIC_URL` and
`routes`, run `npm run db:live && npm run seed:live`, build, then `npx wrangler deploy --secrets-file <file with SETUP_CODE and APP_KEY>`.

## Later updates

For about three minutes after `npx wrangler deploy`, Cloudflare's servers can answer with a mix of the old and the new version (seen on 30 Dec 2026),
so a page may miss a file and show no prices until it is opened again. Update when few people are shopping, and check the shop after five minutes, not at once.

A page that was open during an update reloads itself once if a file is missing (`src/lib/fresh-start.ts`, put first on every page by
`scripts/first-things-first.mjs` after the build).

```bash
npm test && (cd .. && NEXT_PUBLIC_SITE_URL=https://shopsaaj.com npm run build:live) && npm run deploy
```

Run `npm run db:live` first if `migrations/` has a new file. Never edit a migration that is already live: add a new one.

## Order emails

The owner pastes a Resend key in Settings, and a test email proves it works. Resend's free plan allows 100 emails a day.
Without a domain of its own, it only delivers to the address the Resend account was opened with. If Resend is down, the
hourly job tries again for a day; the order is always in the dashboard.

## Customers, offers and messages

- Everyone who orders is saved by mobile number, with or without an account. An account adds a 6-digit PIN or Google sign-in.
- Email to customers needs a domain of SAAJ's own, verified in Resend and set as the sender in Settings. It goes out at 80 a day at
  most, so order emails always fit in the free 100. Without a domain, staff write on WhatsApp one by one from the dashboard.
- "Continue with Google" needs a free client ID from Google (steps in Settings).
- "Forgot password" and "Forgot PIN" send links through Resend. Without a domain only the Resend account's own address gets them,
  so other staff use their spare passcode, and staff make customers a new PIN.

## Chat: photos, posters, vouchers

- Address for Claude (Customize, Connectors, Add custom connector) and Gemini: https://shopsaaj.com/mcp. Everyone signs in with their own staff account.
- A photo attached to a chat can be seen by Claude, but the file never reaches a connector that was added by its address (Claude's rule, December 2026).
  So `photo_box` opens a box in the chat (an "MCP App") and also gives a link. Both put photos in the tray; `uploaded_photos` lets chat look at them;
  then they go on new sarees, posters or the home page. Photos nobody used are deleted after two weeks.
- `make_poster` uses Cloudflare's Browser Run: free for 10 minutes a day, about a second each. When that is used up, chat gives a link that opens the finished poster instead.
- `picture_from_link` uses Cloudflare Images: free for 5,000 resized pictures a month, then it stops until the next month. It never charges.
- Vouchers: each code works once. A database trigger (`offer_limits`) holds the limits, so two people can't use the last one in the same second. A cancelled order
  gives its voucher back. A link such as `https://shopsaaj.com/?code=PONDA7KQ4M2` fills the code in.

## Closing the shop

Dashboard, Settings, or by chat (owner only). Visitors get `/closed/` with status 503, so Google knows it is a break. The team still sees the shop, and customers can still
open their order. Other Cloudflare servers follow within ten seconds. To only stop new orders, use "Taking orders" instead.

## Saree previews

Each preview uses about 150 of the 10,000 AI units Cloudflare gives away each day. The limits in `src/tryon.ts` (60 a day in all, 3 for
each customer, 25 for each member of staff) keep it free. Photos are never saved. When the day's previews run out, the page offers the same instructions
for the customer's own Gemini app.

## Instagram reels

The owner connects Instagram once, in the dashboard under Settings (the steps are written there). The account must be a
business or creator account.

- Where a reel shows: first what staff chose (dashboard, Instagram, Reels), then a hashtag such as #review or #exhibition, then the words in
  its caption (this can be switched off). Stalls and offers that are over come last, with their month.
- Messages: customers start the conversation, and the shop can answer for 24 hours after their last message. Later than that, use the
  Instagram app. Meta app "SAAJ Website", permissions instagram_basic and instagram_manage_messages, no App Review needed for SAAJ's own account.
- Reels with their own sound play on the site. Instagram keeps back videos that use its songs: those show their cover and open
  on Instagram. Staff can upload such a video in Settings, and it plays without sound.
- Meta gives new apps a "Unified login" key, which lasts as long as the owner chose in Meta. Older "Instagram login" keys also work and
  renew themselves every week. If the connection ends, Settings says so: connect again.

## Search and visitors

- Every colour and collection has its own page (`/sarees/pink/`, `/collections/festive-edit/`). The server keeps empty ones off Google and lists
  the others in the sitemap, with every saree's photos.
- Google Search Console is set up with SAAJ's Google account, through a TXT record on shopsaaj.com. Don't remove that record.
- "Continue with Google" uses the project `saaj-shop` in SAAJ's Google Cloud. Only the public Client ID is stored here.
- Dashboard, Visitors: visits, where they came from, sarees looked at. Devices that have opened the dashboard aren't counted.
- The old address neha-pd.github.io/saaj only sends people to shopsaaj.com (the `main` branch's Pages workflow).

## Colours

The first photo of a saree gives it its colours: the browser measures the photo, Cloudflare's free AI looks at the saree (80 a day),
and the two are combined. If the AI is slow or off, the measured colours are used. Colours chosen by staff are never changed. The
shop's filter groups shades into families (`src/lib/colours.ts` in the folder above): Rani Pink and Baby Pink are both under Pink.

## Good to know

- **Payment is collected outside the website.** Staff check the money has arrived, then record it. To add automatic matching
  later, call `recordPayment` in `src/shop.ts` from the new code. It refuses overpayment and double recording.
- **Paid, sent, delivered** are one or two taps on the orders list, each with a WhatsApp message ready and an Undo. The same steps
  work in chat by name ("Sunita paid by UPI"). A payment taken back stays in the order's history.
- **Tracking links:** Blue Dart, Xpressbees, Ekart and Shiprocket open on the parcel. India Post, DTDC, Delhivery and Professional
  only have a page that asks for the number, so the button copies it first. A pasted link is always used as it is.
- **Stock can't go below zero.** The database refuses it, so two people can't buy the same last piece.
- **Empty stock means "not counted".** The saree can always be ordered, and staff confirm it.
- **A new address** (custom domain) means changing `PUBLIC_URL`, rebuilding, and connecting Gemini again.
- **Lost owner password:** use "Forgot password", or the spare passcode. Another owner can also make a new passcode in Settings. With no owner left, run
  `UPDATE staff SET active = 0 WHERE role = 'owner'` on the database, and `/dashboard` asks for the setup code again.

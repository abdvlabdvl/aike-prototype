# Aike prototype

A clickable prototype of Aike. Aike helps online sellers in Kano metro get a
vetted rider for same-day delivery at a known price.

**This is a prototype for demos and user testing.** Riders, prices and deliveries
are samples. No real delivery will be made. Nobody has been interviewed yet and the
pilot has not started.

**Aike must not be used for real deliveries until the motorcycle rules are officially
confirmed.**

## What is in it

One app with three views, which you switch between at the top of the page:

- **Seller** (`#/`): send a delivery request, see the price before sending, follow the
  delivery, share the customer code, report a problem.
- **Operator** (`#/ops`): the queue, price confirmation, matching riders by hand,
  recording what riders say by phone or SMS, messages to send by WhatsApp.
- **Rider** (`#/rider`): what a rider with a smartphone would see. Customer details
  stay blanked out until the rider accepts.

The **Demo tools** button at the top of the page opens a panel that moves the demo clock forward, drops the
connection, makes all riders busy, switches the motorcycle policy and resets the
sample data.

## Sample data is saved per browser

Everything you enter is saved only in the browser you are using. A request made on
one phone will not appear on another phone or computer. To demo the seller, operator
and rider side by side, open the link in several tabs of the same browser: they stay
in step. **Reset sample data** in Demo tools puts everything back to the start and
sets the demo clock to 2:00 pm.

## The public link

The public link is written in one place only: `VITE_PUBLIC_URL` in `.env.production`.
It is used for the share preview and the **Copy link** button in Demo tools. If it is
empty, the app uses the address the page is open on.

Every push to `main` runs the tests, builds the site and publishes it to GitHub Pages
(see `.github/workflows/deploy.yml`).

## Move to Vercel

1. Go to vercel.com/new and import the `aike-prototype` repository.
2. Keep the detected Vite settings and deploy.
3. Copy the new `vercel.app` link.
4. Replace the value of `VITE_PUBLIC_URL` with it and push. Nothing else changes.
5. Turn off GitHub Pages if only one link should stay live.

## Pilot values

All LGAs, prices, time limits, item lists and policy switches are in
`src/config/pilot.ts`. Every value marked `PLACEHOLDER` there is a guess, not research,
and needs replacing before a pilot. The motorcycle policy switch is `MOTORCYCLE_POLICY`
in the same file (`"notice"` or `"block"`).

## For developers

Needs Node.js 22 or later.

```bash
npm ci
```

```bash
npm run dev
```

```bash
npm test
```

```bash
npm run build
```

Browser scenarios (S1 to S16 at 360 × 740, and the operator view at 1280 px) run with
Playwright against a preview build. Playwright is not a dependency of the app, so
install it first if your machine does not have it (`npm install --no-save playwright`
and `npx playwright install chromium`).

```bash
npm run build && npx vite preview --port 4173
```

```bash
node e2e/scenarios.cjs
```

How the code is laid out:

- `src/data/api.ts` is the only module that reads or writes data. It is backed by
  `localStorage` with a short delay, so a real backend can replace this one file later.
- `src/domain/` holds the rules: statuses, prices, phone check, rider eligibility,
  privacy and customer codes, each with unit tests.
- `src/i18n/en.ts` holds all interface text, so Hausa can be added later.
- `CLAUDE.md` holds the product facts and the rules every change must keep.

The font is Fira Sans (SIL Open Font License, see `src/assets/fonts/OFL.txt`), served
from this site. The app makes no third-party requests and has no analytics.

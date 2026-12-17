# Aike prototype

This file holds sections 1, 2 and 6 of the build brief, word for word. They are the
product facts and the rules every change must keep. Pilot values (LGAs, prices, time
limits, item lists, policy switches) live in `src/config/pilot.ts`; the LGA list that
rule 3 refers to is `LGAS` in that file.

Working notes for this codebase:

- All reads and writes go through `src/data/api.ts`. Views never touch `localStorage`.
- Status changes go through `transition()` in `src/domain/status.ts`.
- Privacy is enforced in `src/domain/privacy.ts` by building rider and seller views
  from explicit field lists. Never hide private fields with CSS instead.
- All interface text lives in `src/i18n/en.ts`.
- The public link lives only in `VITE_PUBLIC_URL` in `.env.production`.
- Run `npm test` and `npm run build` before pushing; `node e2e/scenarios.cjs` runs the
  browser scenarios against `npx vite preview --port 4173`.

## 1. What Aike is

Aike helps online sellers in Kano metro get a vetted rider for same-day delivery at a known price.

- **Main user:** an online seller of non-food physical goods (fashion, beauty, accessories, home goods) who takes orders on WhatsApp or Instagram and delivers at least weekly. Sample persona: Zainab, 28, who sells accessories and body products from home. She has a low-cost Android phone, limited data and little time.
- **Main job:** "When a customer orders and wants same-day delivery, I want to get a trustworthy rider fast, so I can deliver on time without worrying about my goods."
- **Why it is different:** it works even if you don't know a rider, and you know the price before you send.
- **How matching works:** a human operator matches riders by hand. This is not an automated marketplace.
- **Riders:** many have no smartphone. Riders are reached by call, SMS or WhatsApp, so the operator must be able to record every rider action on their behalf.

Nobody has been interviewed yet and the pilot has not started. The prototype is for demos and user testing, so it must never look like a live service.

## 2. Scope

| Build | Features |
|---|---|
| Must | F1 delivery request, F2 upfront price, F3 operator matching and rider acceptance, F4 rider verification and profile, F7 prohibited items, compliance notice and consent |
| Should | F5 status updates, F6 proof of delivery by customer code, F8 incident report |
| Last, only when everything above passes | F9 rating |
| Do not build | Live GPS or maps, in-app payment, recurring deliveries, food delivery, passenger trips, interstate trips, login or accounts, a real backend, an app-store app |

Do not add a "coming soon" label for anything in the last row. Do not show a platform fee or commission, because the revenue model is undecided.

## 6. Rules that must hold

1. **Privacy.** Before accepting, a rider sees only the LGA and area at each end, item type, time and fee. The customer's phone number and exact addresses go only to the rider currently assigned, plus the operator. On reassignment the first rider loses them at once. Enforce this in the data layer by returning an object without those fields. Hiding them with CSS does not count.
2. **Verification.** A rider can be matched only if all four checks are present and in date: ID, Ward Head registration, Local Government Works Department registration, Divisional Police Officer registration.
3. **Motorcycle rules.** Police enforce a ban on commercial motorcycles across the LGAs listed above (only parts of Ungogo and Dawakin Kudu). Whether delivery bikes are covered is not officially confirmed. Add a switch, `MOTORCYCLE_POLICY`, set to `"notice"` by default:
   - `"notice"`: before submitting, the seller is told that motorcycle rules apply in that area and that Aike checks rider registration. The operator must tick "I have checked this rider can work on this route" before offering the job to a motorcycle rider.
   - `"block"`: motorcycle riders are removed from matching for those LGAs, and the seller is told before submitting.

   Never state in the interface that delivery bikes are legal or illegal.
4. **No false promises.** Never show a rider or pickup time as confirmed before the rider accepts.
5. **Consent.** The request cannot be sent until the seller ticks consent to the item rules and to sharing the customer's details with the assigned rider. Store the time of consent.
6. **Lost goods.** A report of lost goods pauses new requests. The operator sees why and can resume after review. The seller sees "We're not taking new requests right now".


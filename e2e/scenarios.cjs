/**
 * Runs the brief's scenarios S1 to S16 in a real browser at 360 x 740, plus
 * the operator view at 1280 px. Screenshots go to e2e/out/.
 *
 *   npm run build && npx vite preview --port 4173 &
 *   node e2e/scenarios.cjs            # or BASE_URL=https://... node e2e/scenarios.cjs
 *
 * Needs the `playwright` package and a Chromium browser.
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASE = (process.env.BASE_URL || 'http://localhost:4173/').replace(/\/?$/, '/');
const OUT = path.join(__dirname, 'out');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const consoleErrors = [];
const failedRequests = [];
let browser;

class Fail extends Error {}
const assert = (cond, msg) => {
  if (!cond) throw new Fail(msg);
};

async function newContext(width = 360, height = 740) {
  const ctx = await browser.newContext({ viewport: { width, height }, timezoneId: 'Africa/Lagos', locale: 'en-NG' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  return ctx;
}

async function newPage(ctx, hash = '') {
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(`${page.url()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`${page.url()}: ${e}`));
  page.on('response', (r) => {
    if (r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(`${BASE}#/${hash}`);
  await page.locator('main').first().waitFor();
  return page;
}

async function go(page, hash) {
  await page.goto(`${BASE}#/${hash}`);
  await page.locator('main').first().waitFor();
}

async function see(page, text, timeout = 6000) {
  await page.getByText(text, { exact: false }).filter({ visible: true }).first().waitFor({ state: 'visible', timeout });
}

async function notSee(page, text, timeout = 5000) {
  await page.waitForTimeout(400);
  const end = Date.now() + timeout;
  let n = 1;
  while (Date.now() < end) {
    n = await page.getByText(text, { exact: false }).filter({ visible: true }).count();
    if (n === 0) return;
    await page.waitForTimeout(200);
  }
  assert(n === 0, `Expected not to see "${text}"`);
}

async function noSideScroll(page, label) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  assert(sw <= iw, `${label}: page scrolls sideways (${sw} > ${iw})`);
}

async function shot(page, name) {
  await page.waitForTimeout(350);
  await noSideScroll(page, name);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
}

async function openDemo(page) {
  const toggle = page.locator('button.demo-toggle');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}

async function closeDemo(page) {
  const toggle = page.locator('button.demo-toggle');
  if ((await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click();
}

async function demoClick(page, name) {
  await openDemo(page);
  await page.getByRole('button', { name }).click();
  await page.waitForTimeout(450);
}

async function fillRoute(page, from, to) {
  await go(page, '');
  await page.selectOption('#f-pickup-lga', from.lga);
  await page.fill('#f-pickup-area', from.area || 'Goron Dutse');
  await page.fill('#f-pickup-landmark', from.landmark || 'House 3, green gate');
  await page.selectOption('#f-dropoff-lga', to.lga);
  await page.fill('#f-dropoff-area', to.area || 'Bompai');
  await page.fill('#f-dropoff-landmark', to.landmark || 'Opposite the filling station');
}

async function fillItem(page, { item = 'accessories', phone = '0800 000 0201', slot = 'By 5:00 pm', payer = 'I pay' } = {}) {
  await page.getByRole('button', { name: /Next: item and customer/ }).click();
  await page.waitForURL(/request\/item/);
  await page.selectOption('#f-itemType', item);
  if (phone !== null) await page.fill('#f-customerPhone', phone);
  await page.locator('label.choice', { hasText: slot }).click();
  await page.locator('label.choice', { hasText: payer }).click();
}

async function toReview(page) {
  await page.getByRole('button', { name: /Next: review/ }).click();
  await page.waitForURL(/request\/review/);
}

async function consentAndSend(page, buttonName = 'Send request') {
  await page.check('#f-consent-itemRules');
  await page.check('#f-consent-shareDetails');
  await page.getByRole('button', { name: buttonName }).click();
}

/** S1 request, sent. Returns its ID. */
async function sendS1(page) {
  await fillRoute(page, { lga: 'gwale' }, { lga: 'nassarawa' });
  await fillItem(page);
  await toReview(page);
  await consentAndSend(page);
  await page.waitForURL(/order\/AK-/);
  return page.url().split('/').pop();
}

async function sellerCode(page, id) {
  await go(page, `order/${id}`);
  await page.locator('.slip-stub .code-digits').first().waitFor();
  const digits = await page.locator('.slip-stub .code-digits span').allTextContents();
  return digits.join('');
}

async function scenario(id, title, fn) {
  if (ONLY && !ONLY.includes(id)) return;
  const ctx = await newContext();
  try {
    await fn(ctx);
    results.push({ id, title, ok: true });
    console.log(`PASS ${id} ${title}`);
  } catch (e) {
    results.push({ id, title, ok: false, error: String(e && e.message ? e.message : e) });
    console.log(`FAIL ${id} ${title}\n     ${e && e.message ? e.message : e}`);
    for (const p of ctx.pages()) await p.screenshot({ path: path.join(OUT, `${id}-FAIL-${ctx.pages().indexOf(p)}.png`), fullPage: true }).catch(() => {});
  } finally {
    await ctx.close();
  }
}

(async () => {
  browser = await chromium.launch();

  await scenario('S1', 'Valid request Gwale to Nassarawa', async (ctx) => {
    const page = await newPage(ctx);
    await see(page, 'Get a checked rider');
    await openDemo(page);
    await see(page, 'Demo time: 2:00 pm');
    await closeDemo(page);
    await fillRoute(page, { lga: 'gwale' }, { lga: 'nassarawa' });
    await see(page, '₦1,500');
    await shot(page, 'S1-1-price-before-sending');
    await fillItem(page);
    await toReview(page);
    await see(page, '₦1,500');
    await consentAndSend(page);
    await page.waitForURL(/order\/AK-1042/);
    await see(page, 'Request sent');
    await see(page, 'Expected pickup');
    await see(page, 'Not confirmed yet');
    await shot(page, 'S1-2-confirmation');
    const ops = await newPage(ctx, 'ops');
    await ops.locator('#group-rider').waitFor();
    const group = ops.locator('section.queue-group', { has: ops.locator('#group-rider') });
    await group.getByText('AK-1042').waitFor();
    await shot(ops, 'S1-3-operator-queue');
  });

  await scenario('S2', 'No set price: ask, operator prices, seller accepts or declines', async (ctx) => {
    const page = await newPage(ctx);
    await fillRoute(page, { lga: 'dala' }, { lga: 'dawakin_kudu' });
    await see(page, 'An operator will confirm your price');
    await fillItem(page);
    await toReview(page);
    await page.getByRole('button', { name: 'Ask for a price' }).waitFor();
    await shot(page, 'S2-1-ask-for-price');
    await consentAndSend(page, 'Ask for a price');
    await page.waitForURL(/order\/AK-1042/);
    await see(page, "We're confirming your price");
    const ops = await newPage(ctx, 'ops/request/AK-1042');
    await ops.fill('#price-input', '2000');
    await ops.getByRole('button', { name: 'Send price to seller' }).click();
    await see(ops, 'Waiting for the seller to accept or decline');
    // The seller tab updates without a reload.
    await see(page, 'Your price is ready');
    await shot(page, 'S2-2-price-ready');
    await page.getByRole('button', { name: 'Accept ₦2,000' }).click();
    await see(page, 'Finding your rider');
    // Decline path on the sample request that needs a price.
    await go(ops, 'ops/request/AK-1039');
    await ops.fill('#price-input', '2500');
    await ops.getByRole('button', { name: 'Send price to seller' }).click();
    await see(ops, 'Waiting for the seller');
    await go(page, 'order/AK-1039');
    await page.getByRole('button', { name: 'Decline' }).click();
    await page.getByRole('button', { name: 'Decline' }).click();
    await see(page, 'Closed: you declined the price');
    await shot(page, 'S2-3-declined');
  });

  await scenario('S3', 'Customer phone empty or invalid', async (ctx) => {
    const page = await newPage(ctx);
    await fillRoute(page, { lga: 'gwale' }, { lga: 'nassarawa' });
    await fillItem(page, { phone: null });
    await page.getByRole('button', { name: /Next: review/ }).click();
    await see(page, "Enter your customer's phone number.");
    assert((await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'f-customerPhone', 'focus not on phone field (empty)');
    assert((await page.getAttribute('#f-customerPhone', 'aria-invalid')) === 'true', 'phone not marked invalid');
    assert(/request\/item/.test(page.url()), 'moved on despite empty phone');
    await shot(page, 'S3-1-empty-phone');
    await page.fill('#f-customerPhone', '0612 345 678');
    await page.locator('#f-description').focus();
    await page.getByRole('button', { name: /Next: review/ }).click();
    await see(page, 'This is not a Nigerian mobile number');
    assert((await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'f-customerPhone', 'focus not on phone field (invalid)');
    await shot(page, 'S3-2-invalid-phone');
    const ops = await newPage(ctx, 'ops');
    await notSee(ops, 'AK-1042');
  });

  await scenario('S4', 'Connection drops on send, retry without duplicate', async (ctx) => {
    const page = await newPage(ctx);
    await fillRoute(page, { lga: 'gwale' }, { lga: 'nassarawa' });
    await fillItem(page);
    await toReview(page);
    await demoClick(page, 'Drop the connection');
    await closeDemo(page);
    await see(page, 'No connection.');
    await consentAndSend(page);
    await see(page, 'The connection dropped. Your entries are kept');
    assert(/request\/review/.test(page.url()), 'left the review page');
    await shot(page, 'S4-1-not-sent');
    // Entries survive a reload.
    await page.reload();
    await page.locator('#f-seller-businessName').waitFor();
    assert((await page.inputValue('#f-seller-businessName')) === "Zainab's Corner", 'business name lost');
    await see(page, 'Goron Dutse');
    await page.check('#f-consent-itemRules');
    await page.check('#f-consent-shareDetails');
    await page.getByRole('button', { name: 'Send request' }).click();
    await see(page, 'Not sent');
    await demoClick(page, 'Restore the connection');
    await closeDemo(page);
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.waitForURL(/order\/AK-1042/);
    await see(page, 'Request sent');
    await go(page, 'deliveries');
    await see(page, 'AK-1042');
    await notSee(page, 'AK-1043');
    await shot(page, 'S4-2-one-request-only');
  });

  await scenario('S5', 'Item not accepted', async (ctx) => {
    const page = await newPage(ctx);
    await fillRoute(page, { lga: 'gwale' }, { lga: 'nassarawa' });
    await fillItem(page, { item: 'medicines' });
    await see(page, 'Aike does not carry medicines');
    await page.getByRole('button', { name: /Next: review/ }).click();
    await page.waitForTimeout(400);
    assert(/request\/item/.test(page.url()), 'moved on with a prohibited item');
    assert((await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'f-itemType', 'focus not on item type');
    await see(page, 'We do not deliver food and drinks, medicines, cash, fuel or gas, weapons or anything illegal');
    await shot(page, 'S5-item-not-accepted');
  });

  await scenario('S6', 'Motorcycle rules: seller told before sending in notice and block modes', async (ctx) => {
    const page = await newPage(ctx);
    await fillRoute(page, { lga: 'gwale' }, { lga: 'nassarawa' });
    await fillItem(page);
    await toReview(page);
    await see(page, "Motorcycle rules apply in Gwale and Nassarawa. Aike checks each rider's registration");
    await shot(page, 'S6-1-notice-mode');
    await openDemo(page);
    await page.locator('label.choice', { hasText: 'Block:' }).click();
    await page.waitForTimeout(450);
    await closeDemo(page);
    await see(page, 'only tricycle (keke) riders will be offered this delivery');
    await shot(page, 'S6-2-block-mode');
    const notices = (await page.locator('.notice', { hasText: 'Motorcycle rules' }).allInnerTexts()).join(' ');
    assert(notices.length > 0 && !/legal/i.test(notices), 'motorcycle notice states legal or illegal');
    await consentAndSend(page);
    await page.waitForURL(/order\/AK-1042/);
    const ops = await newPage(ctx, 'ops/request/AK-1042');
    await ops.getByRole('button', { name: 'Offer to Aminu' }).waitFor();
    assert((await ops.getByRole('button', { name: 'Offer to Musa' }).count()) === 0, 'motorcycle rider offered in block mode');
    await see(ops, 'Motorcycle rules: removed from matching on this route');
    await shot(ops, 'S6-3-block-matching');
    // Notice mode: operator must tick the route check for a motorcycle rider.
    await openDemo(ops);
    await ops.locator('label.choice', { hasText: 'Notice:' }).click();
    await ops.waitForTimeout(450);
    await closeDemo(ops);
    await ops.getByRole('button', { name: 'Offer to Musa' }).click();
    await see(ops, 'Tick the route check before you offer this job');
    assert((await ops.evaluate(() => document.activeElement && document.activeElement.id)) === 'route-check-r-musa', 'focus not on route check');
    await ops.check('#route-check-r-musa');
    await ops.getByRole('button', { name: 'Offer to Musa' }).click();
    await see(ops, 'Offered to Musa');
  });

  await scenario('S7', 'No rider available: next slot or customer collects', async (ctx) => {
    const page = await newPage(ctx);
    const id = await sendS1(page);
    await demoClick(page, 'Make all riders busy');
    await closeDemo(page);
    const ops = await newPage(ctx, `ops/request/${id}`);
    await see(ops, 'No rider can take this job right now');
    await ops.getByRole('button', { name: 'Mark no rider available' }).click();
    await see(ops, 'Waiting for the seller to choose');
    await see(page, 'No rider right now');
    await page.getByRole('button', { name: 'Try again for 6:00 pm' }).waitFor();
    await page.getByRole('button', { name: 'My customer will collect' }).waitFor();
    await shot(page, 'S7-1-no-rider-choices');
    await page.getByRole('button', { name: 'Try again for 6:00 pm' }).click();
    await see(page, 'Finding your rider');
    await see(page, '6:00 pm');
    await go(ops, `ops/request/${id}`);
    await ops.getByRole('button', { name: 'Mark no rider available' }).click();
    await see(page, 'No rider right now');
    await page.getByRole('button', { name: 'My customer will collect' }).click();
    await see(page, 'Closed: your customer will collect');
    await shot(page, 'S7-2-customer-collects');
  });

  await scenario('S8', 'Rider with an expired check never appears in matching', async (ctx) => {
    const ops = await newPage(ctx, 'ops/riders');
    await see(ops, 'Kabiru Lawal');
    const card = ops.locator('li.card', { hasText: 'Kabiru Lawal' });
    await card.getByText('Hidden from matching').waitFor();
    await card.getByText('Divisional Police Officer registration: Expired on').waitFor();
    await shot(ops, 'S8-1-riders-hidden');
    await go(ops, 'ops/request/AK-1041');
    await see(ops, 'Riders who can take this job');
    await ops.waitForTimeout(400);
    assert(!(await ops.locator('.detail-col').innerText()).includes('Kabiru'), 'expired rider shown in matching');
    await see(ops, '1 rider is hidden from matching');
    const rider = await newPage(ctx, 'rider/r-kabiru');
    await see(rider, 'You cannot get jobs right now');
    await shot(rider, 'S8-2-rider-hidden');
  });

  await scenario('S9', 'Rider declines or does not answer in time', async (ctx) => {
    const ops = await newPage(ctx, 'ops/request/AK-1041');
    await ops.getByRole('button', { name: 'Offer to Aminu' }).click();
    await see(ops, 'Offered to Aminu');
    const rider = await newPage(ctx, 'rider/r-aminu');
    await see(rider, 'New job offer');
    await rider.getByRole('button', { name: 'Decline' }).click();
    await see(rider, 'You declined');
    await see(ops, 'Aminu declined');
    await see(ops, 'Riders who can take this job');
    assert((await ops.getByRole('button', { name: 'Offer to Aminu' }).count()) === 0, 'declined rider offered again');
    // No answer in 10 minutes.
    await ops.check('#route-check-r-ibrahim');
    await ops.getByRole('button', { name: 'Offer to Ibrahim' }).click();
    await see(ops, 'Offered to Ibrahim');
    await demoClick(ops, 'Move time forward 15 min');
    await closeDemo(ops);
    await see(ops, 'Ibrahim did not answer in time');
    await go(ops, 'ops');
    const group = ops.locator('section.queue-group', { has: ops.locator('#group-rider') });
    await group.getByText('AK-1041').waitFor();
    await group.getByText('Offer to a rider').first().waitFor();
    await shot(ops, 'S9-back-in-queue');
  });

  await scenario('S10', 'Rider accepts: seller sees verified profile, pickup window and code', async (ctx) => {
    const seller = await newPage(ctx, 'order/AK-1041');
    await see(seller, 'Finding your rider');
    const ops = await newPage(ctx, 'ops/request/AK-1041');
    await ops.getByRole('button', { name: 'Offer to Aminu' }).click();
    await see(ops, 'Offered to Aminu');
    await seller.waitForTimeout(800);
    await notSee(seller, 'Aminu');
    const rider = await newPage(ctx, 'rider/r-aminu');
    await rider.getByRole('button', { name: 'Accept job' }).click();
    await see(rider, 'Job accepted');
    await see(seller, 'Rider on the way to pick up');
    await see(seller, 'Aminu Bello');
    await see(seller, 'Checks seen by an Aike operator');
    await see(seller, 'confirmed by the rider');
    const digits = (await seller.locator('.slip-stub .code-digits span').allTextContents()).join('');
    assert(/^\d{4}$/.test(digits), `code not shown to seller (${digits})`);
    await shot(seller, 'S10-seller-after-accept');
  });

  await scenario('S11', 'Missed pickup: reassign, first rider loses details', async (ctx) => {
    const ops = await newPage(ctx, 'ops/request/AK-1041');
    await ops.getByRole('button', { name: 'Offer to Aminu' }).click();
    await ops.getByRole('button', { name: 'Aminu accepted' }).click();
    await see(ops, 'Record pickup');
    const rider = await newPage(ctx, 'rider/r-aminu');
    await see(rider, '0800 000 0104');
    await see(rider, 'House 7, red door by the mosque');
    await demoClick(ops, 'Move time forward 30 min');
    await demoClick(ops, 'Move time forward 15 min');
    await closeDemo(ops);
    await go(ops, 'ops');
    const missed = ops.locator('section.queue-group', { has: ops.locator('#group-missed_pickup') });
    await missed.getByText('AK-1041').waitFor();
    await shot(ops, 'S11-1-missed-pickup');
    await go(ops, 'ops/request/AK-1041');
    await ops.getByRole('button', { name: 'Missed pickup: reassign' }).click();
    await see(ops, 'Riders who can take this job');
    // The first rider loses the customer's details at once.
    await see(rider, 'Given to another rider');
    await notSee(rider, '0800 000 0104');
    await notSee(rider, 'red door');
    const riderHtml = await rider.content();
    assert(!riderHtml.includes('0800 000 0104') && !riderHtml.includes('08000000104'), 'first rider still has the customer phone');
    await shot(rider, 'S11-2-first-rider-after-reassign');
    const seller = await newPage(ctx, 'order/AK-1041');
    await see(seller, 'We are finding another rider');
    await ops.check('#route-check-r-musa');
    await ops.getByRole('button', { name: 'Offer to Musa' }).click();
    await ops.getByRole('button', { name: 'Musa accepted' }).click();
    await see(seller, 'Musa Abdullahi');
    await see(seller, 'We found you another rider');
    await shot(seller, 'S11-3-seller-new-rider');
  });

  await scenario('S12', 'No update in time: flagged "Call the rider"', async (ctx) => {
    const ops = await newPage(ctx, 'ops');
    const group = ops.locator('section.queue-group', { has: ops.locator('#group-overdue') });
    await group.getByText('AK-1040').waitFor();
    await group.getByText('Call the rider').waitFor();
    await shot(ops, 'S12-1-overdue');
    await group.getByText('AK-1040').click();
    await ops.getByRole('button', { name: 'Rider called: record update' }).click();
    await go(ops, 'ops');
    const after = ops.locator('section.queue-group', { has: ops.locator('#group-overdue') });
    await after.getByText('Nothing here.').waitFor();
  });

  await scenario('S13', 'Correct code delivers; code never visible to the rider', async (ctx) => {
    const ops = await newPage(ctx, 'ops/request/AK-1041');
    await ops.getByRole('button', { name: 'Offer to Aminu' }).click();
    const rider = await newPage(ctx, 'rider/r-aminu');
    await rider.getByRole('button', { name: 'Accept job' }).click();
    await rider.getByRole('button', { name: 'Mark picked up' }).click();
    await rider.locator('#code-AK-1041').waitFor();
    const seller = await newPage(ctx);
    const code = await sellerCode(seller, 'AK-1041');
    assert(code === '3958', `unexpected sample code ${code}`);
    const riderHtml = await rider.content();
    assert(!riderHtml.includes(code), 'customer code visible in rider view');
    await shot(rider, 'S13-1-rider-code-entry');
    await rider.fill('#code-AK-1041', code);
    await rider.getByRole('button', { name: 'Confirm delivery' }).click();
    await see(rider, 'Delivered. Thank you.');
    await see(seller, 'Delivered');
    await shot(seller, 'S13-2-seller-delivered');
  });

  await scenario('S14', 'Wrong code three times locks entry and flags the operator', async (ctx) => {
    const ops = await newPage(ctx, 'ops/request/AK-1040');
    await ops.getByRole('button', { name: 'Rider called: record update' }).click();
    await ops.waitForTimeout(400);
    const rider = await newPage(ctx, 'rider/r-sani');
    await rider.locator('#code-AK-1040').waitFor();
    for (const [wrong, msg] of [['0000', '2 tries left'], ['1111', '1 try left']]) {
      await rider.fill('#code-AK-1040', wrong);
      await rider.getByRole('button', { name: 'Confirm delivery' }).click();
      await see(rider, msg);
    }
    await rider.fill('#code-AK-1040', '2222');
    await rider.getByRole('button', { name: 'Confirm delivery' }).click();
    await see(rider, 'Code entry is locked after 3 wrong tries');
    assert((await rider.locator('#code-AK-1040').count()) === 0, 'code entry still open');
    await shot(rider, 'S14-1-locked');
    await go(ops, 'ops');
    const group = ops.locator('section.queue-group', { has: ops.locator('#group-code_locked') });
    await group.getByText('AK-1040').waitFor();
    await shot(ops, 'S14-2-operator-flag');
    await group.getByText('AK-1040').click();
    await ops.getByRole('button', { name: 'Unlock code entry' }).waitFor();
  });

  await scenario('S15', 'Loss or damage report saved with the delivery ID, retry after failure', async (ctx) => {
    const seller = await newPage(ctx, 'order/AK-1038');
    await seller.getByText('Report a problem').click();
    await seller.locator('label.choice', { hasText: 'Goods damaged' }).click();
    await seller.fill('#inc-details-AK-1038', 'Lid of one jar cracked');
    await demoClick(seller, 'Drop the connection');
    await closeDemo(seller);
    await seller.getByRole('button', { name: 'Send report' }).click();
    await see(seller, 'Your report is saved on this phone');
    await shot(seller, 'S15-1-report-not-sent');
    await seller.reload();
    await seller.getByText('Report a problem').click();
    assert((await seller.inputValue('#inc-details-AK-1038')) === 'Lid of one jar cracked', 'report text lost after reload');
    await demoClick(seller, 'Restore the connection');
    await closeDemo(seller);
    await seller.getByRole('button', { name: 'Send report' }).click();
    await see(seller, 'Report saved');
    await see(seller, 'INC-001: Lid of one jar cracked');
    const ops = await newPage(ctx, 'ops');
    const group = ops.locator('section.queue-group', { has: ops.locator('#group-incident') });
    await group.getByText('AK-1038').waitFor();
    await group.getByText('Report: Goods damaged').waitFor();
    // Lost goods pause new requests.
    await go(seller, 'order/AK-1040');
    await seller.getByText('Report a problem').click();
    await seller.locator('label.choice', { hasText: 'Goods lost' }).click();
    await seller.fill('#inc-details-AK-1040', 'Customer says the package never came');
    await seller.getByRole('button', { name: 'Send report' }).click();
    await see(seller, 'Report saved');
    await go(seller, '');
    await see(seller, "We're not taking new requests right now");
    await shot(seller, 'S15-2-paused');
    await go(ops, 'ops');
    await see(ops, 'New requests are paused');
    await see(ops, 'Lost goods were reported on AK-1040');
    await ops.getByRole('button', { name: 'Resume new requests' }).click();
    await see(ops, 'Tick "I have reviewed the report" first');
    await ops.check('#resume-reviewed');
    await ops.getByRole('button', { name: 'Resume new requests' }).click();
    await notSee(ops, 'New requests are paused');
    await go(seller, '');
    await seller.locator('#f-pickup-lga').waitFor();
  });

  await scenario('S16', 'Rating after delivery only; skip records none', async (ctx) => {
    const seller = await newPage(ctx, 'order/AK-1041');
    await see(seller, 'Finding your rider');
    assert((await seller.getByText('How was this delivery?').count()) === 0, 'rating offered before delivery');
    await go(seller, 'order/AK-1038');
    await seller.locator('label.choice', { hasText: 'Good' }).filter({ hasText: '4' }).click();
    await seller.getByRole('button', { name: 'Save rating' }).click();
    await see(seller, 'You rated this delivery 4 out of 5.');
    await shot(seller, 'S16-1-rated');
    // Deliver another and skip.
    const ops = await newPage(ctx, 'ops/request/AK-1041');
    await ops.getByRole('button', { name: 'Offer to Aminu' }).click();
    await ops.getByRole('button', { name: 'Aminu accepted' }).click();
    await ops.getByRole('button', { name: 'Record pickup' }).click();
    const code = await sellerCode(seller, 'AK-1041');
    await ops.fill('#ops-code', code);
    await ops.getByRole('button', { name: 'Record delivery code' }).click();
    await see(seller, 'Delivered');
    await seller.getByRole('button', { name: 'Skip' }).click();
    await see(seller, 'You skipped the rating.');
    await see(seller, 'Rating skipped');
    await shot(seller, 'S16-2-skipped');
    // The operator sees both results; the rider view never shows a rating.
    await see(ops, 'Skipped');
    await go(ops, 'ops/request/AK-1038');
    await see(ops, '4 out of 5');
    const rider = await newPage(ctx, 'rider/r-ibrahim');
    await see(rider, 'AK-1038');
    assert(!/out of 5|rating/i.test(await rider.locator('main').innerText()), 'rider view shows a rating');
  });

  // Operator view at desktop width, and a refresh on #/ops.
  if (!ONLY || ONLY.includes('DESK')) {
    const ctx = await newContext(1280, 900);
    try {
      const ops = await newPage(ctx, 'ops');
      await see(ops, 'Operator queue');
      await shot(ops, 'D1-ops-queue-1280');
      await ops.reload();
      await see(ops, 'Operator queue');
      await go(ops, 'ops/request/AK-1041');
      await see(ops, 'Riders who can take this job');
      await shot(ops, 'D2-ops-detail-1280');
      await go(ops, 'ops/riders');
      await see(ops, 'Hidden from matching');
      await shot(ops, 'D3-ops-riders-1280');
      for (const h of ['', 'deliveries', 'order/AK-1038', 'rider', 'rider/r-musa']) {
        await go(ops, h);
        await noSideScroll(ops, `1280 ${h}`);
      }
      results.push({ id: 'DESK', title: 'Operator view at 1280 px, refresh on #/ops', ok: true });
      console.log('PASS DESK');
    } catch (e) {
      results.push({ id: 'DESK', title: 'Operator view at 1280 px', ok: false, error: String(e.message || e) });
      console.log(`FAIL DESK ${e.message || e}`);
    } finally {
      await ctx.close();
    }
  }

  // Every page at 360 px: no sideways scroll.
  if (!ONLY || ONLY.includes('W360')) {
    const ctx = await newContext(360, 740);
    try {
      const page = await newPage(ctx);
      for (const h of ['', 'deliveries', 'order/AK-1038', 'order/AK-1040', 'ops', 'ops/request/AK-1040', 'ops/request/AK-1041', 'ops/riders', 'rider', 'rider/r-sani', 'rider/r-kabiru', 'nope']) {
        await go(page, h);
        await page.waitForTimeout(400);
        await noSideScroll(page, `360 ${h}`);
      }
      await openDemo(page);
      await noSideScroll(page, '360 demo tools');
      await shot(page, 'W360-demo-tools');
      results.push({ id: 'W360', title: 'No sideways scroll at 360 px', ok: true });
      console.log('PASS W360');
    } catch (e) {
      results.push({ id: 'W360', title: 'No sideways scroll at 360 px', ok: false, error: String(e.message || e) });
      console.log(`FAIL W360 ${e.message || e}`);
    } finally {
      await ctx.close();
    }
  }

  await browser.close();
  console.log('\nConsole errors:', consoleErrors.length ? consoleErrors : 'none');
  console.log('Failed requests (4xx/5xx):', failedRequests.length ? failedRequests : 'none');
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, consoleErrors, failedRequests }, null, 2));
  const failed = results.filter((r) => !r.ok).length + (consoleErrors.length ? 1 : 0) + (failedRequests.length ? 1 : 0);
  process.exit(failed ? 1 : 0);
})();

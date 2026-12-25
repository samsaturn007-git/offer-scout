const assert = require('node:assert/strict'),
  S = require('./ui/scout');
const tests = [
  ['ChatGPT Plus\n₹1,999 ₹999 for one month', 'Plus:₹1,999 → ₹999 · 1 month'],
  ['ChatGPT Go\n$8 $4 for 1 month', ''],
  ['Business\n$30 now $25', 'Business:$30 → $25'],
  ['Get ChatGPT Plus for free for 1 month', 'Plus:Free · 1 month'],
  ['Try Business for free', 'Business:Free trial'],
  ['ChatGPT Business\nFree trial for 30 days', 'Business:Free · 30 days'],
  ['ChatGPT Plus\nFree', 'Plus:Free trial'],
  ['ChatGPT Plus\nFree plan features', ''],
  ['Try Pro at no cost for one week', 'Pro:Free · 1 week'],
  ['Get a free month of ChatGPT Plus', 'Plus:Free · 1 month'],
  ['ChatGPT Pro\nSave 35% for 2 months', 'Pro:35% off · 2 months'],
  ['ChatGPT Plus\n$20 $0 USD/month for 1 month', 'Plus:Free · 1 month'],
  ['Go\n₹0 for a year\nPlus\n₹1,999\nPro\n₹19,900', ''],
  ['Get ChatGPT Go free for 12 months', ''],
  ['Go 50% off, Plus 25% off', 'Plus:25% off'],
  ['ChatGPT Go free and ChatGPT Business 50% off', 'Business:50% off'],
  ['Go\nTry for free\nPlus\n$20\nBusiness\n$25\nTry free for 30 days', 'Business:Free · 30 days'],
  ['Go free for 12 months. Upgrade to Plus for $20.', ''],
  ['Try ChatGPT Plus free for one month\nChatGPT Go\n100% off', 'Plus:Free · 1 month'],
  ['Free\n$0\nPlus\n$20/month\nBusiness\n$25/month', ''],
  ['ChatGPT Plus\n20% off\nPro\n$200 USD', 'Plus:20% off'],
  ['No free trial for Plus', ''],
  ['You’re not eligible for this free trial of Plus', ''],
  ['Your ChatGPT Plus trial ends tomorrow', ''],
  ['Invite a friend to a free trial of Plus', ''],
  ['Your ChatGPT Plus invoice for $0', ''],
  ['Your ChatGPT Business workspace is ready', ''],
  ['ChatGPT Pro\n$0.99 per month', ''],
  ['ChatGPT Pro\n$10 off for 1 month', 'Pro:$10 off'],
  ['ChatGPT Plus\n₹0.00 for 1 month', 'Plus:Free · 1 month'],
  ['20% off ChatGPT Edu', 'Edu:20% off'],
  ['Get 3 months free', ''],
  ['Go\nFree for 12 months\nGet Go\nPlus\n$20\nEverything in Go', ''],
  ['ChatGPT Plus trial for $1', 'Plus:Trial · check price'],
];
for (const [s, expected] of tests) {
  const result = S.scan(s)
    .offers.map((o) => o.plan + ':' + o.deal)
    .join(',');
  assert.equal(result, expected, s);
}
console.log(tests.length + ' parser checks passed');

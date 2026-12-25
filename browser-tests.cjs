const { chromium } = require('playwright-core'),
  fs = require('fs'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      (process.platform === 'darwin'
        ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
        : undefined),
  });
  try {
    const p = await b.newPage({ viewport: { width: 1100, height: 718 } });
    p.on('pageerror', (e) => {
      throw e;
    });
    await p.route('https://chatgpt.com/**', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' }),
    );
    await p.goto('https://chatgpt.com/#pricing');
    const code =
      fs.readFileSync('ui/scout.js', 'utf8') + '\n' + fs.readFileSync('ui/inspect.js', 'utf8');
    const test = async (html, action = 'read') => {
      if (html) await p.setContent(html);
      return p.evaluate('(()=>{' + code + '\nreturn inspectPlans("' + action + '");})()');
    };
    let start =
      '<button data-testid="profile-button">Profile</button><div role="dialog"><h1>Upgrade your plan</h1>';
    let go = '<div><h3>Go</h3><span>₹0 for a year</span><button>Try for free</button></div>';
    let plus = '<div><h3>Plus</h3><span>₹1999</span><button>Get Plus</button></div>';
    let biz =
      '<section><h2>Business</h2><p>$25 per user</p><button>Try free for 30 days</button></section>';
    let pro =
      '<div><h3>Pro</h3><span>$200</span><p>Save 40% for 2 months</p><button>Upgrade</button></div>';
    let m = await test(start + go + plus + biz + pro + '</div>');
    console.log(m);
    assert.deepEqual(
      m.offers.map((x) => x.plan),
      ['Business', 'Pro'],
    );
    assert.deepEqual(m.plans, ['Plus', 'Business', 'Pro']);
    assert.equal((await test(start + go + plus)).offers.length, 0);
    assert.equal((await test('<button>Continue with Google</button>' + start + plus)).state, 'login');
    assert.equal((await test('<form><input type=email></form>' + start + plus)).state, 'login');
    assert.equal((await test('<div role=dialog>' + plus + '</div>')).state, 'unknown');
    assert.equal((await test(start + go)).state, 'unreadable');
    assert.equal((await test(start + '<div>Loading plans…</div>')).state, 'loading');
    assert.equal((await test(start + '<article>' + plus + '</article>')).state, 'empty');
    assert.equal(
      (await test(start + '<div style="display:none">' + biz + '</div>' + plus)).offers.length,
      0,
    );
    assert.equal(
      (
        await test(
          start + '<div role="tablist"><button>Personal</button><button>Business</button></div>' + plus,
          'business',
        )
      ).state,
      'switching',
    );
    assert.equal(
      (await test(start + '<form><button>Business</button></form>' + plus, 'business')).state,
      'ready',
    );
    const normal = await test(
      start +
        '<div>Fast mode at no extra cost through Dec 31<h3>Business</h3><button>Start now</button><div>Standard seat ₹2,250 / month Premium seat ₹11,250 / month</div></div></div>',
    );
    assert.deepEqual(normal.offers, []);
    assert.deepEqual(normal.prices.Business, ['₹2,250', '₹11,250']);
    const seats =
      '<section><h3>Business</h3><button role="radio" aria-checked="true">Annual</button><button>Start now</button><div>Standard seat ₹1,800 / month <span>₹0</span> Premium seat ₹9,000 / month</div><ul><li>Free upgrades for a week</li></ul></section>';
    const multi = await test(start + seats);
    assert.equal(multi.period, 'Annual');
    assert.deepEqual(multi.prices.Business, ['₹1,800', '₹9,000']);
    assert.deepEqual(multi.offers, []);
    const realTrial = await test(start + seats.replace('Start now', 'Try free for one month'));
    assert.equal(realTrial.offers[0].deal, 'Free · 1 month');
    const freePlus = await test(
      start +
        go +
        '<div><h3>Plus</h3><button>Claim special offer</button><p>₹1,999 ₹0 / month</p>Promo pricing applies for 1 month</div>',
    );
    assert.deepEqual(freePlus.offers, [{ plan: 'Plus', deal: 'Free · 1 month' }]);
    const trial = await test(
      start +
        '<section><h3>Business</h3><button>Try free for one month</button><p>₹0 / month</p></section>',
    );
    assert.equal(trial.offers[0].deal, 'Free · 1 month');
    const zeroPlaceholder = await test(
      start + '<div><h3>Plus</h3><button>Get Plus</button><p>₹0</p></div>',
    );
    assert.equal(zeroPlaceholder.state, 'loading');
    const limited = await test(
      start + go + '<div><h3>Plus</h3><button>Upgrade</button><p>₹0 for 30 days</p></div>',
    );
    assert.equal(limited.offers[0].deal, 'Free · 30 days');
    const current = await test(
      start + go + '<div><h3>Plus</h3><button>Get Plus</button><p>₹1,999 / month</p></div>',
    );
    assert.deepEqual(current.offers, []);
    assert.deepEqual(current.prices.Plus, ['₹1,999']);
    let compact =
      start +
      '<div role="radiogroup"><button role="radio">Personal</button><button role="radio" onclick="this.setAttribute(\'aria-checked\',\'true\')">Business</button></div>' +
      go +
      '<div hidden id="extra">' +
      plus +
      '</div><button id="more" aria-expanded="false" onclick="this.hidden=true;document.getElementById(\'extra\').hidden=false">See all plans</button></div>';
    assert.equal((await test(compact)).state, 'expanding');
    assert.deepEqual((await test(null)).plans, ['Plus']);
    assert.equal((await test(null, 'business')).state, 'switching');
    assert.equal((await test(null, 'personal')).state, 'switching');
    const connection = fs.readFileSync('ui/connection.js', 'utf8');
    const session = async (html) => {
      await p.setContent(html);
      return p.evaluate('(()=>{' + connection + '\nreturn connectionInfo();})()');
    };
    assert.equal(
      await session(
        '<form><input type="email"></form><button data-testid="profile-button">Demo</button>',
      ),
      null,
    );
    assert.equal(await session('<button data-testid="login-button">Sign in</button>'), null);
    assert.equal(
      await session('<article><button data-testid="profile-button">demo@example.org</button></article>'),
      null,
    );
    assert.deepEqual(
      await session(
        '<nav><button data-testid="profile-button">Agent<br>First@example.com</button></nav>',
      ),
      { label: 'first@example.com' },
    );
    assert.deepEqual(await session('<nav><button data-testid="profile-button">Sam</button></nav>'), {
      label: '',
    });
    await p.addInitScript(() => {
      window.webkit = {
        messageHandlers: {
          scout: {
            postMessage: async (m) => {
              if (m.action === 'save') window.dbTest = structuredClone(m.value);
              if (m.action === 'load') return JSON.parse(sessionStorage.getItem('data') || '{}');
              if (m.action === 'remove') {
                window.removed = m.id;
                return {};
              }
              if (m.action === 'browser') {
                window.seen = window.seen || [];
                window.seen.push(m.id);
                if (window.fixture) {
                  const r = window.fixture;
                  window.fixture = null;
                  return r;
                }
                return {
                  state: 'ready',
                  plans: ['Plus', 'Business', 'Go'],
                  offers: [
                    { plan: 'Go', deal: 'Free' },
                    { plan: 'Plus', deal: 'Free · 1 month' },
                  ],
                };
              }
              return {};
            },
          },
        },
      };
    });
    p.setDefaultTimeout(3500);
    await p.goto('file://' + process.cwd() + '/ui/index.html');
    const d = (a) =>
      p
        .locator('[data-do="' + a + '"]:visible')
        .first()
        .click();
    const db = () => p.evaluate(() => window.dbTest);
    const mock = async (r) => p.evaluate((value) => (window.fixture = value), r);
    const snapshot = async (name) => {
      if (process.env.REVIEW) await p.screenshot({ path: '../' + name + '.png' });
    };
    await d('add');
    await d('first');
    await snapshot('added');
    assert.equal((await db()).accounts[0].email, 'Account 1');
    assert.equal((await db()).hours, 24);
    await p.fill('#name', 'PERSONAL');
    await mock({ state: 'cancelled' });
    await d('another');
    await p.waitForFunction(() => window.removed && !window.dbTest.pending);
    assert.equal((await db()).accounts.length, 1);
    assert.equal((await db()).accounts[0].email, 'PERSONAL');
    await d('several');
    await p.fill('#batch', 'invalid');
    assert.ok(await p.locator('#start').isDisabled());
    await p.fill('#batch', 'Alex@example.com, alex@example.com\nbob@example.com\nwork@example.org');
    assert.match(await p.innerText('#batchcount'), /3 ready.*1 already listed/);
    await snapshot('group');
    await d('start');
    await snapshot('addedQueue');
    await d('done');
    assert.equal((await db()).queue.length, 2);
    assert.equal((await db()).accounts.length, 2);
    await snapshot('queue');
    await p.evaluate(() => sessionStorage.setItem('data', JSON.stringify(window.dbTest)));
    await p.reload();
    await mock({ state: 'login' });
    await d('resume');
    assert.equal((await db()).accounts.length, 2);
    const resumeID = (await db()).pending.id;
    await p.locator('dialog [data-do="resume"]').click();
    await p.waitForSelector('#name');
    assert.equal((await db()).accounts[0].id, resumeID);
    await d('next');
    await d('done');
    assert.deepEqual((await db()).queue, []);
    assert.equal((await db()).accounts.length, 4);
    await d('inspect');
    await d('rename');
    await p.fill('#name', 'personal');
    await d('done');
    assert.match(await p.innerText('#error'), /different name/);
    await p.fill('#name', 'Work');
    await d('done');
    await p.fill('#query', 'WORK@EXAMPLE');
    assert.equal(await p.locator('.entry').count(), 1);
    await p.fill('#query', 'work');
    assert.equal(await p.locator('.entry').count(), 1);
    await p.fill('#query', '');
    const record = await db();
    const ids = record.accounts.map((a) => a.id);
    assert.equal(new Set(ids).size, 4);
    await mock({ state: 'ready', suggestion: 'work@example.org', plans: ['Plus'], offers: [] });
    await d('add');
    assert.match(await p.innerText('dialog h2'), /Already/);
    await d('close');
    assert.equal((await db()).accounts.length, 4);
    await d('check');
    await p.waitForTimeout(250);
    assert.equal(await p.locator('.entry').count(), 4);
    assert.equal(await p.locator('.status').nth(0).innerText(), 'Plus · Free · 1 month');
    assert.deepEqual(await p.evaluate(() => window.seen.slice(-4)), ids);
    await d('theme');
    await p.click('[data-theme="dark"].scheme');
    assert.equal((await db()).theme, 'dark');
    assert.equal(await p.locator('html').getAttribute('data-theme'), 'dark');
    await p.keyboard.press('Meta+f');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'query');
    await p.selectOption('#plan', 'Business');
    assert.equal(await p.locator('.entry').count(), 0);
    await p.click('.empty [data-do="view"]');
    assert.equal(await p.locator('.entry').count(), 4);
    await p.setViewportSize({ width: 845, height: 540 });
    assert.ok(
      await p.evaluate(() =>
        ['header', '#tools', '.grid'].every((s) => {
          const x = document.querySelector(s);
          return x.scrollWidth <= x.clientWidth + 1;
        }),
      ),
    );
    await p.setViewportSize({ width: 1100, height: 718 });
    await d('settings');
    await p.selectOption('#hours', '12');
    await d('prefs');
    assert.equal((await db()).hours, 12);
    await d('inspect');
    await d('remove');
    await d('forget');
    assert.equal(await p.locator('.entry').count(), 3);
    await mock({ state: 'ready', plans: ['Plus'], offers: [], suggestion: 'new@example.net' });
    await d('add');
    assert.equal((await db()).accounts[0].email, 'new@example.net');
    assert.equal((await db()).hours, 12);
    await d('done');
    console.log(
      'Pass: pricing, signed-in detection, quick setup, cancellation, queue, pause, reload, retry, duplicate labels, rename, search, profile isolation, appearance, plan filtering, compact layout, schedule and removal',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

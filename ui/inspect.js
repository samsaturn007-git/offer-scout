// Runs only on the main ChatGPT plan surface in an isolated WebKit world.
// No login fields, scripts, storage, session identifiers or chat contents.
function inspectPlans(action) {
  if (location.origin !== 'https://chatgpt.com' || !/^\/(?:pricing\/?)?$/.test(location.pathname))
    return { state: 'review' };
  if (!document.body || document.readyState === 'loading') return { state: 'loading' };
  const visible = (e) =>
    !!e && !!e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const all = (base, selector) => Array.from(base.querySelectorAll(selector)).filter(visible);
  const label = (e) => (e.innerText || e.getAttribute('aria-label') || '').trim();
  const inChat = (e) =>
    e.closest(
      'article,[data-message-author-role],[data-testid^="conversation-turn"],[contenteditable=true],form,textarea',
    );
  if (
    all(document, 'form input[type=email],form input[type=password],input[autocomplete=username]').length
  )
    return { state: 'login' };
  const buttons = all(document, 'button,[role="button"],a').filter(
    (e) => !inChat(e) && !e.closest('a[href*="/c/"]'),
  );
  if (
    buttons.some(
      (b) =>
        /^(?:log in|login|sign in|sign up for free|sign up|continue with google|continue with apple|continue with phone)$/i.test(
          label(b),
        ) || /^(?:login|signup)-button$/i.test(b.dataset.testid || ''),
    )
  )
    return { state: 'login' };
  if (
    /just a moment|attention required|verification required|security check/i.test(document.title) ||
    document.querySelector('#challenge-running')
  )
    return { state: 'verify' };
  const profile = all(
    document,
    '[data-testid*="profile" i],[aria-label*="profile menu" i],[aria-label*="account menu" i],nav a[href^="/c/"],aside a[href^="/c/"],[data-testid*="user-menu"]',
  ).some((e) => !inChat(e));
  const planName =
    /^(?:ChatGPT\s+)?(Go|Plus|Business|Pro|Team|Enterprise|Edu|Free)(?:\s+(?:plan|popular|recommended))?$/i;
  const cost =
    /(?:[$€£₹¥₱₩]\s*\d|\d[\d,.]*\s*(?:USD|INR|EUR|GBP|CAD|AUD|JPY|[$€£₹¥₱₩])|per (?:user|month)|\/\s*(?:mo|month)|free trial|try (?:for )?free|current plan|\d+\s*%\s*off|upgrade to (?:Plus|Pro|Business)|get (?:Plus|Pro|Business))/i;
  const options = all(
    document,
    '[role="dialog"],[aria-modal="true"],[data-testid*="pricing" i],[data-testid*="plan-modal" i]',
  ).filter(
    (e) =>
      !inChat(e) &&
      !e.querySelector('article,[data-message-author-role],input[type=password],input[type=email]'),
  );
  if (location.hash === '#pricing' || location.pathname.startsWith('/pricing')) {
    for (const e of all(document, 'main,[role=main]'))
      if (!e.querySelector('article,[data-message-author-role],[contenteditable=true],form'))
        options.push(e);
  }
  const panel =
    options.find(
      (e) =>
        /\b(?:upgrade your plan|upgrade plan|choose (?:a |your )?plan|pricing|personal|current plan|subscription)\b/i.test(
          label(e),
        ) && cost.test(label(e)),
    ) || options.find((e) => cost.test(label(e)) && /\b(?:Plus|Business|Pro)\b/i.test(label(e)));
  if (!panel && options.some((e) => /\bloading (?:plans|pricing)\b/i.test(label(e))))
    return { state: 'loading' };
  const signed =
    profile ||
    action === 'afterSwitch' ||
    (!!panel && /\b(?:your current plan|current plan)\b/i.test(label(panel)));
  if (!signed) return { state: 'unknown' };
  if (!panel) {
    const upgrade = buttons.find(
      (e) =>
        /^(?:upgrade plan|upgrade your plan|see plans|view plans|upgrade)$/i.test(label(e)) &&
        e.tagName !== 'A' &&
        (!e.closest('main') || e.closest('header')) &&
        !e.closest('form'),
    );
    if (action === 'open' && upgrade) {
      upgrade.click();
      return { state: 'opening' };
    }
    return { state: 'empty' };
  }
  // A limited plan list can show just Free and Go. Expand without touching checkout.
  const expand = all(panel, 'button,[role=button]').find(
    (e) =>
      /^(?:see|view|show) all plans$/i.test(label(e)) &&
      !e.closest('form') &&
      e.getAttribute('aria-expanded') !== 'true',
  );
  if (expand) {
    if (!expand.hasAttribute('disabled') && !expand.dataset.scoutExpanded) {
      expand.dataset.scoutExpanded = '1';
      expand.click();
      return { state: 'expanding' };
    }
    if (!all(panel, 'h3,[role=heading]').some((h) => /^(?:plus|business)\b/i.test(label(h))))
      return { state: 'loading' };
  }
  const tabText = (e) =>
    e.tagName === 'INPUT'
      ? (e.labels?.[0]?.innerText || e.getAttribute('aria-label') || e.value).trim()
      : label(e);
  const tabs = all(panel, 'button,[role=tab],[role=radio],label,input[type=radio]').filter(
    (e) => !e.closest('form') && /^(?:personal|business)$/i.test(tabText(e)),
  );
  const isPair = (p, e) =>
    p.parentElement === e.parentElement ||
    ['[role=tablist]', '[role=radiogroup]', 'fieldset', '[aria-label="Plan type"]'].some(
      (sel) => e.closest(sel) && p.closest(sel) === e.closest(sel),
    ) ||
    (e.parentElement.parentElement === p.parentElement.parentElement &&
      e.parentElement.parentElement !== panel &&
      tabs.length <= 4);
  const business = tabs.find(
    (e) =>
      /^business$/i.test(tabText(e)) && tabs.some((p) => /^personal$/i.test(tabText(p)) && isPair(p, e)),
  );
  const personal = business && tabs.find((e) => /^personal$/i.test(tabText(e)) && isPair(e, business));
  const target = action === 'business' ? business : action === 'personal' ? personal : null;
  if (
    target &&
    !target.matches('[aria-selected=true],[aria-checked=true],[data-state=active],:checked')
  ) {
    target.click();
    return { state: 'switching' };
  }
  const period = all(panel, 'button,[role=radio],[role=tab],input[type=radio],label').find(
    (e) =>
      /^(?:Annual|Monthly)$/i.test(tabText(e)) &&
      e.matches(
        '[aria-checked=true],[aria-selected=true],[data-state=active],[data-state=checked],:checked',
      ),
  );
  const cards = [],
    seen = new Set(),
    offers = new Map(),
    prices = {};
  const nameOf = (e) =>
    label(e).match(planName)?.[1] ||
    (e.matches('h1,h2,h3,h4,h5,h6,[role=heading]')
      ? label(e).match(/^(?:ChatGPT\s+)?(Go|Plus|Business|Pro|Team|Enterprise|Edu|Free)\b/i)?.[1]
      : null);
  const heading = all(panel, 'h1,h2,h3,h4,h5,h6,span,p,strong,div,[role=heading]').filter((e) => {
    if (e.closest('button,[role=tablist],[role=tab],[role=radio],a,li,form') || e.childElementCount > 3)
      return false;
    return !!nameOf(e);
  });
  for (const h of heading) {
    const name = nameOf(h);
    if (/^(?:Go|Free)$/i.test(name)) continue;
    // Select a single card, never the parent containing multiple plans.
    let best = '';
    for (let parent = h.parentElement; parent; parent = parent.parentElement) {
      if (!panel.contains(parent) || (parent === panel && best)) break;
      if (heading.some((e) => parent.contains(e) && nameOf(e).toLowerCase() !== name.toLowerCase()))
        break;
      if (cost.test(label(parent)) && label(parent).length < 2600) {
        best = label(parent);
        seen.add(
          name.toLowerCase() === 'team'
            ? 'Business'
            : name[0].toUpperCase() + name.slice(1).toLowerCase(),
        );
        if (parent.querySelector('ul,ol,[role=list]') && parent.querySelector('button,a,[role=button]'))
          break;
      }
      if (parent === panel) break;
    }
    if (best && !/\b(?:current plan|your plan)\b/i.test(best)) cards.push({ name, text: best });
  }
  for (const { name, text: raw } of cards) {
    let text = raw.replace(/fast mode at no extra cost(?: through [A-Za-z]+ \d{1,2})?/gi, '');
    const trialWords =
      /\b(?:free trial|claim (?:a )?(?:special )?offer|try (?:it |business |plus )?(?:for )?free|(?:month|week|day)s? free|free for|trial offer|promo pricing|100\s*%\s*off|discount|first month free)\b/i;
    if (
      !trialWords.test(text) &&
      !/[$₹€£¥₱₩]\s*[1-9]/.test(text) &&
      /[$₹€£¥₱₩]\s*0(?![\d.,])/.test(text) &&
      !/for (?:the first )?\d+ (?:months?|weeks?|days?)/i.test(text)
    )
      return { state: 'loading' };
    const explicitZero =
      /[$₹€£¥₱₩]\s*0(?:\.00)?\s*(?:for |\/\s*month for |for the first )\d+\s*(?:day|week|month)/i.test(
        text,
      );
    if (!trialWords.test(text) && !explicitZero) {
      // A lone zero between two paid seat prices is not a trial.
      text = text.replace(/[$₹€£¥₱₩]\s*0(?:[.,]00?)?(?!\d|[.,]\d)/g, ' ');
    }
    if (/\b(?:chatgpt go|try go|get go|go for free|go discount)\b/i.test(text)) continue;
    const shown = [
      ...new Set(
        (text.match(/[$₹€£¥₱₩]\s*\d[\d,]*(?:\.\d+)?(?![\d,.])(?!(?:\s*off)\b)/gi) || []).map((x) =>
          x.replace(/\s+/g, ''),
        ),
      ),
    ].slice(0, 3);
    const plan = /^team$/i.test(name) ? 'Business' : name[0].toUpperCase() + name.slice(1).toLowerCase();
    if (shown.length) prices[plan] = shown;
    const concise = text
      .replace(/\bfree (?:upgrades?|credits?|features?|tools?)\b/gi, 'included')
      .split(/\n+/)
      .filter(
        (s, i) =>
          i < 7 || /free trial|try for free|promo pricing|free for|% off|discount|[$€₹£]\s*\d/i.test(s),
      )
      .join(' ');
    for (const o of Scout.scan(name + '\n' + concise).offers) {
      if (
        o.plan === 'Go' ||
        (o.plan.toLowerCase() !== name.toLowerCase() && !(o.plan === 'Business' && /^team$/i.test(name)))
      )
        continue;
      if (!offers.has(o.plan) || o.deal.includes('·') || o.deal.includes('%')) offers.set(o.plan, o);
    }
  }
  return {
    state: seen.size ? 'ready' : 'unreadable',
    plans: [...seen],
    offers: [...offers.values()],
    business: !!business,
    prices,
    period: period ? tabText(period) : '',
  };
}

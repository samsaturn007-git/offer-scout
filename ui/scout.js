'use strict';
const Scout = (() => {
  const names = {
    plus: 'Plus',
    business: 'Business',
    pro: 'Pro',
    team: 'Business',
    enterprise: 'Enterprise',
    edu: 'Edu',
    go: 'Go',
    free: 'Free',
  };
  const planRE = /\b(plus|business|pro|team|enterprise|edu|go)\b/gi;
  const duration = /\b(?:a|an|one|two|three|four|six|twelve|\d{1,3})[- ](?:day|week|month|year)s?\b/i;
  const money =
    /(?:[$€£₹¥₱₩]|(?:USD|INR|EUR|GBP|CAD|AUD|BRL|JPY|Rs\.?)\s*)\s*0(?:[.,]00?)?(?![\d.,]\d|\d)|\b0(?:[.,]00?)?\s*(?:USD|INR|EUR|GBP|CAD|AUD|BRL|JPY|[$€£₹¥₱₩])/i;
  const percent =
    /(?:\b(?:save|get|discount(?:ed)?(?: by)?)\s+(?:up to\s+)?\d+(?:[.,]\d+)?\s*%|\b\d+(?:[.,]\d+)?\s*%\s*(?:off|discount|less|savings?))/i;
  const amount = /(?:save\s+(?:[$£₹€¥₱]\s*[\d,.]+|[\d,.]+\s*(?:USD|INR|EUR))|[$£₹€¥₱]\s*[\d,.]+\s*off)/i;
  const invalid =
    /\b(?:not (?:currently )?eligible|does not qualify|don['’]t qualify|not qualified|doesn['’]t qualify|can['’]t (?:use|redeem)|no active (?:offers?|discounts?)|not eligible|ineligible|no longer (?:available|eligible|valid)|not available|unavailable|already (?:used|redeemed)|cannot be (?:used|redeemed|applied)|expired|has ended|was cancelled|was canceled|trial (?:ends|is ending|will end)|your (?:subscription|receipt|invoice)|invoice|receipt|payment failed|renewal reminder|no (?:free )?(?:trial|discount|offer)|invite (?:a |your )?friends?|give (?:a |your )?friends?|referral (?:link|code)|share (?:a |your )?(?:trial|invite))\b/i;
  function deal(raw) {
    const s = raw
      .replace(/\s+/g, ' ')
      .replace(
        /\bfree (plan|tier|version|account|users?|messages?|models?|limits?|features?|tools?|workspace|credits?)\b/gi,
        'standard $1',
      )
      .trim();
    if (!s || invalid.test(s)) return;
    const rate = s.match(percent)?.[0]?.match(/\d+(?:[.,]\d+)?\s*%/)?.[0];
    const cash = s.match(amount)?.[0];
    const span = s
      .replace(/\b(a|one|two|three|\d+) free (days?|weeks?|months?|years?)\b/i, '$1 $2')
      .match(duration)?.[0]
      ?.toLowerCase()
      .replace(/-/g, ' ')
      .replace(/^(a|an|one) /, '1 ');
    const trial =
      /\b(?:free[- ]trial|free (?:week|day|month|year)|try (?:it |now )?(?:for )?free|at no (?:extra )?cost|complimentary|on us)\b/i.test(
        s,
      ) ||
      /\b(?:for free|free for|free access to|free (?:chatgpt )?(?:plus|business|pro|team|enterprise|edu)|(?:plus|business|pro|team|enterprise|edu)(?: is)? free(?:$|[!. ,]| for))\b/i.test(
        s,
      ) ||
      (span &&
        /\bfree\b/i.test(s) &&
        !/\bfree (?:plan|tier|version|account|users?|messages?)\b/i.test(s)) ||
      money.test(s) ||
      /\b(?:plus|pro|business|team|enterprise|edu) (?:is |now )?(?:available )?(?:at )?no cost\b/i.test(
        s,
      );
    if (rate && parseFloat(rate) > 0 && parseFloat(rate) <= 100)
      return (
        (/\bup to/i.test(s) ? 'Up to ' : '') +
        rate.replace(/ /g, '') +
        ' off' +
        (span ? ' · ' + span : '')
      );
    const pair = s.match(
      /([$€£₹¥₱₩])\s*([\d,]+(?:\.\d{1,2})?)\s+(?:(?:now|to|→|instead)\s+)?\1\s*([\d,]+(?:\.\d{1,2})?)/i,
    );
    if (
      pair &&
      +pair[2].replaceAll(',', '') > +pair[3].replaceAll(',', '') &&
      +pair[3].replaceAll(',', '') > 0
    )
      return pair[1] + pair[2] + ' → ' + pair[1] + pair[3] + (span ? ' · ' + span : '');
    if (cash) return cash.replace(/^save/i, 'Save');
    if (trial) return span ? 'Free · ' + span : money.test(s) ? 'Zero price shown' : 'Free trial';
    if (/\btrial\b/i.test(s)) return 'Trial · check price';
    if (
      /\b(?:discount(?:ed)?|special (?:price|offer)|promo(?:tional)? (?:price|rate|offer)|half[- ]price|half off|introductory (?:price|rate)|limited[- ]time offer)\b/i.test(
        s,
      )
    )
      return 'Special offer';
  }
  function scan(text) {
    const lines = text
      .normalize('NFKC')
      .replace(/[‐‑‒–—]/g, '-')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\r/g, '\n')
      .split(
        /\n+|[|•;]+|(?:\s*,\s*|\s+and\s+)(?=(?:ChatGPT )?(?:Go|Plus|Pro|Business|Team|Enterprise|Edu)\b)/i,
      )
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const seen = new Set(),
      results = new Map();
    let current = '',
      buf = [],
      ignored = false,
      uncertain = false;
    function flush() {
      if (current && current !== 'Go' && current !== 'Free') {
        const d = deal(buf.join(' '));
        if (d && (!results.has(current) || d.includes('·') || d.includes('%'))) results.set(current, d);
      } else if (current === 'Go' && deal(buf.join(' '))) ignored = true;
      else if (!current && deal(buf.join(' '))) uncertain = true;
      buf = [];
      current = '';
    }
    for (let line of lines) {
      if (
        /^(?:ChatGPT )?Free(?: plan)?(?:$|\s*[$₹€£])/i.test(line) &&
        !(current && line.toLowerCase() === 'free' && lines.length === 2)
      ) {
        flush();
        current = 'Free';
        continue;
      }
      // Keep distinct plan columns and adjacent banners separate.
      const tokens = [...line.matchAll(planRE)].filter((m) => {
        if (
          /^go$/i.test(m[0]) &&
          /^go (?:to|back|further|ahead|beyond|deeper)\b/i.test(line.slice(m.index))
        )
          return false;
        if (/^team$/i.test(m[0]) && /\b(?:your|our|the|a) $/i.test(line.slice(0, m.index))) return false;
        return true;
      });
      const unique = new Set(tokens.map((m) => names[m[0].toLowerCase()]));
      if (unique.size > 1) {
        flush();
        if (deal(line)) uncertain = true;
        if (unique.has('Go')) ignored = true;
        continue;
      }
      if (unique.size) {
        let key = [...unique][0];
        if (current !== key) {
          const prefix =
            !current && buf.length <= 2 && !ignored && !seen.size && deal(buf.join(' ')) ? buf : [];
          flush();
          current = key;
          buf = prefix;
        }
        seen.add(key);
      }
      buf.push(line);
      if (buf.length >= 9 || buf.join(' ').length > 650) flush();
    }
    flush();
    return {
      seen: [...seen],
      ignored,
      uncertain,
      offers: [...results].map(([plan, deal]) => ({ plan, deal })),
    };
  }
  return { scan };
})();
if (typeof module !== 'undefined') module.exports = Scout;

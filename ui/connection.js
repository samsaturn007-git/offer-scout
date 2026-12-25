// Runs in an isolated world on the ChatGPT homepage only. No input values,
// credentials, conversations or browser storage are read.
function connectionInfo() {
  if (
    location.origin !== 'https://chatgpt.com' ||
    location.pathname !== '/' ||
    document.readyState === 'loading'
  )
    return null;
  const shown = (e) => !!e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  if (
    [
      ...document.querySelectorAll(
        'input[type=email], input[type=password], [data-testid=login-button], [data-testid=signup-button]',
      ),
    ].some(shown)
  )
    return null;
  if (
    [...document.querySelectorAll('button')].some(
      (e) =>
        shown(e) &&
        !e.closest('form,article,[data-message-author-role]') &&
        /^(?:log in|sign in|sign up for free)$/i.test(e.innerText.trim()),
    )
  )
    return null;
  const controls = [
    ...document.querySelectorAll(
      '[data-testid*="profile" i],[aria-label*="profile menu" i],[aria-label*="account menu" i],[data-testid*="user-menu" i]',
    ),
  ].filter(
    (e) => shown(e) && !e.closest('article,form,[data-message-author-role],[contenteditable=true]'),
  );
  const hasAccount =
    controls.length > 0 ||
    [...document.querySelectorAll('nav a[href^="/c/"],aside a[href^="/c/"]')].some(shown);
  if (!hasAccount) return null;
  // An email is a naming hint only when the profile control displays one.
  const addresses = new Set();
  for (const c of controls) {
    const value = (c.getAttribute('aria-label') || '') + ' ' + (c.innerText || '');
    for (const addr of value.match(/[a-z0-9.!#$%&'*+/=?^_~-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || [])
      addresses.add(addr.toLowerCase());
  }
  return { label: addresses.size === 1 ? [...addresses][0] : '' };
}

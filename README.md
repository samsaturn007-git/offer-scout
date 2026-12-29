<p align="center">
  <img src="docs/icon.png" width="96" alt="">
</p>

<h1 align="center">Offer Scout</h1>

<p align="center">
  See which of your ChatGPT accounts show a free trial or discount, right from your Mac.<br>
  <strong>macOS 14 or later · Apple silicon · Swift &amp; WebKit</strong>
</p>

<p align="center">
  <a href="https://github.com/samsaturn007-git/offer-scout/releases/latest"><strong>Download for Mac</strong></a>
  &nbsp; · &nbsp; <a href="#product-demo">Watch demo (30s)</a>
  &nbsp; · &nbsp; <a href="#connect-your-accounts">Get started</a>
  &nbsp; · &nbsp; <a href="#build-from-source">Build from source</a>
  &nbsp; · &nbsp; <a href="#privacy">Privacy</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dashboard-dark.png">
  <img src="docs/dashboard.png" alt="Offer Scout showing sample Plus and Business trials, one account with no visible offer, and one requiring sign-in.">
</picture>

<p align="center"><em>Fictional accounts and offers. View in <a href="docs/dashboard.png">light</a> or <a href="docs/dashboard-dark.png">dark</a> mode.</em></p>

## What it checks

Offer Scout reads the English pricing cards visible to each signed-in account. It looks for free trials, introductory prices and discounts on Plus, Business, Pro, Edu and Enterprise. **Go offers are excluded.** Each account has its own browser session. You can compare results without switching logins, importing screenshots or connecting a mailbox.

- **Check all** refreshes signed-in accounts one at a time. Stop at any time to keep completed checks.
- **With offers** shows saved matches. Filter by plan or search by account name or email. The Dock badge counts accounts with matches.
- **Needs attention** groups expired logins, verification requests and incomplete checks. A failed refresh leaves the previous successful result marked *Last known result*.
- **Automatic checks** can run every 6, 12 or 24 hours while the app is open and your Mac is awake. Click the clock to change the interval or turn checks off. Minimize the window to keep checking. Closing it quits the app.

## Product demo

Watch Offer Scout check three sample accounts, compare two offers and show the details of a Plus trial.

https://github.com/user-attachments/assets/a4fc3a88-f19b-4138-ac1c-96b7cd14e9bc

[Download the 30-second demo (MP4, 9.6 MB)](docs/offer-scout-demo.mp4?raw=true)

## Install

1. Open the [latest release](https://github.com/samsaturn007-git/offer-scout/releases/latest). Download the **macOS-arm64.zip** asset and **SHA256SUMS.txt** into the same folder.
2. From that folder, run `shasum -a 256 -c SHA256SUMS.txt` to check the archive.
3. Unzip it and move **Offer Scout.app** to Applications. When updating, quit the old version first.

The release is ad hoc signed and has no Apple notarization. macOS may block a downloaded copy. You can [build it locally](#build-from-source) with Apple's command line tools.

## Connect your accounts

| Action | Shortcut | What happens |
| --- | --- | --- |
| Add account | ⌘ N | Opens a separate ChatGPT sign-in window. |
| Add several | ⇧ ⌘ N | Creates a setup list from email addresses you paste. |
| Find account | ⌘ F | Searches saved names and addresses. |
| Clear search | Esc | Clears a focused search field. |

**For one account**, choose **Add account**, review the schedule and sign in directly on ChatGPT. The check starts when the profile menu appears. If needed, click **I’m signed in** once the page loads. Confirm the account, give it a local name and choose **Done** or **Add another**.

**For several accounts**, choose **Add several**, paste the addresses and click **Start setup**. Use **Copy email** to put the current address on your Mac clipboard. Complete each sign-in yourself. Choose **Sign in to next** or **Pause** after a result. Use **Continue** to pick up where you left off. Clearing the list leaves connected accounts in place.

**To inspect a result**, select an account row. The prices come from the cards shown during the check and may include multiple seat types or billing periods. Confirm eligibility, price, trial length and renewal terms directly in ChatGPT before subscribing. Offer Scout never starts a trial or makes a purchase.

> [!IMPORTANT]
> Offer Scout is an independent utility with no OpenAI affiliation. [OpenAI’s terms](https://openai.com/policies/terms-of-use/) restrict automated data extraction. Review the terms that apply to your account and use the checker only where permitted.

## If a result looks wrong

| What you see | What to do |
| --- | --- |
| Sign in again | Open the row and choose **Sign in**. Sessions can expire. Some providers may block embedded sign-in. |
| Review plans or a partial check | Choose **Open ChatGPT**, finish any verification and open **Upgrade plan**. Wait for the cards, then click **Done & check**. |
| No offer seen | Check the **Plans checked** column. Email-only offers, checkout-only deals, unfamiliar layouts and other languages can be missed. |
| Unexpected account label | Confirm the signed-in identity in ChatGPT and use **Rename**. Queued addresses and suggested labels alone cannot verify identity. |

The checker recognizes the Personal and Business tabs when they appear in a supported layout. Results are a snapshot of visible offers. See [OpenAI’s promotions FAQ](https://help.openai.com/en/articles/8381046-chatgpt-promotional-subscriptionsfree-trial-invites-faq) for eligibility details.

## Privacy

The dashboard stores labels, known email addresses, profile IDs, the pending setup list, preferences and results in `~/Library/Application Support/Offer Scout/profiles.json`. This is a local file with permissions limited to your Mac user. WebKit keeps the website data for each profile separately.

Sign-in and plan checks contact ChatGPT and its sign-in providers. Offer Scout has no backend, collects no passwords and does not export cookies. Anyone using your unlocked Mac could access saved sessions. Choose **Remove** on an account to delete its local entry and browser data. The ChatGPT account itself stays intact.

## Build from source

On an Apple silicon Mac with Xcode Command Line Tools installed, run the following from the repository root.

```sh
./build.sh
open "Offer Scout.app"
```

The build script generates the app icon, compiles Swift for macOS 14+, packages the dashboard and verifies the local signature. The app uses system frameworks. Node.js is only needed for tests.

### Tests

Use Node.js 20 or later. The browser suite uses Chrome in its standard macOS location, or you can set `CHROME_PATH` to a Chrome or Chromium executable.

```sh
npm ci
npm test
npm run test:browser
```

The suites use simulated plan pages and fictional accounts. They exercise offer detection, Go exclusions, profile separation, setup and recovery, search, schedules, themes and the compact layout without signing in to a real account.

### Source guide

| File | Responsibility |
| --- | --- |
| [main.swift](main.swift) | Mac menus, dashboard, local storage and scheduling |
| [Browser.swift](Browser.swift) | Per-account WebKit sessions and sign-in windows |
| [ui/inspect.js](ui/inspect.js) and [ui/scout.js](ui/scout.js) | Visible pricing cards and offer detection |
| [ui/app.js](ui/app.js) and [ui/style.css](ui/style.css) | Account setup, results, filters and appearance |

Interface icons come from [Lucide](https://lucide.dev/) under the [included license](ui/Lucide-LICENSE).

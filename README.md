# Fit Wrapped

Turn your Google Fit, Apple Health or Google Health activity into a shareable year in review. Create a story about your busiest days, longest streaks and favorite workouts.

- Explore weekly, monthly and yearly trends across recorded days.
- Browse workout history with one entry per activity per day. Two walks on the same day appear together, while a run stays separate.
- See earned achievements in **My Fit Wrapped**.
- Customize story cards with your own photos and export images or video in supported browsers.
- Choose from 11 interface languages.

Built with Next.js, React and TypeScript. Fit Wrapped is an independent project, not affiliated with Google, Fitbit or Apple.

## Run locally

With Node.js 22 or newer and npm installed:

```sh
git clone https://github.com/sidagarwal04/fit-wrapped.git
cd fit-wrapped
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) and choose a starting point:

- **Try demo** plays a labeled, view-only story using synthetic activity. Close it to return to the homepage, or connect Google Health or import a file to create your own wrap. The demo never populates the dashboard or offers customization or downloads.
- **Import data** reads Google Fit Takeout or Apple Health exports in your browser. No credentials or Google Health profile are required. On shared devices, uncheck **Remember totals and workouts in this browser** before choosing a file.
- **Continue with Google** requests Google Health activity from January 1 of the current year through today, using your browser’s time zone. This optional integration requires the setup below.

## Data privacy

Your browser processes activity files and photos without uploading them. Check images and videos for names, photos and stats before sharing. Google Health imports pass through the server, but the app doesn’t save the imported history there. Achievements are computed locally and aren’t stored separately.

By default, a standalone file import saves **one** snapshot of daily totals, workouts and source in `localStorage`. Without account sync, the browser checkbox in **Add days from Google Fit** also covers the combined Google Health and Takeout activity. Anyone using the same browser profile at the same origin can reopen it. Localhost and Netlify do not share browser storage or sessions. Cancelling or failing to read a file leaves the previous import intact.

**Refresh Google Health** above the Week / Month / Year selector signs in again and re-reads this year's data. Reopening the page only restores a snapshot. New Google snapshots include the time of the last successful Google read, a site-specific keyed digest of the Health profile ID and the dates added from local Takeout files. No raw profile ID or Google credentials are saved. A matching profile keeps this year's local Takeout days where Google has no record, including workouts. Google wins on overlapping dates, even for zero steps. Refresh doesn't upload local data, upgrade tab-only storage or update the timestamp on file import. Cancelling, a failed read or an empty refresh leaves the previous recap in place. A different profile, an older snapshot without reliable provenance, or out-of-range local days require explicit replacement without merging. Keep your original ZIP in case you need to add days again.

When [account sync](#optional-account-sync-on-netlify) is available, **Add days from Google Fit** instead offers a single **unchecked** upload option. Select it before choosing your original Takeout ZIP to save only newly added days and workouts, encrypted on Fit Wrapped’s Netlify backend. Otherwise the merge stays in this tab. Sign in again with the same Google account on either configured site to restore saved days automatically. Google Health is re-read each time, and always wins for an entire overlapping date, including genuine zeroes. No background sync and no writes to Google Health or Drive. Old browser snapshots lack account and per-day provenance: they are **never** uploaded. Keep the ZIP and import it once after a fresh sign-in; signing in can replace your old browser copy.

Google Health alone and unchecked imports use only `sessionStorage`, which also keeps the current dashboard view for refreshes. Browsers can copy or restore closed tabs. Older tab-only file imports stay tab-only unless you choose **Privacy → Remember totals and workouts in this browser**. Older Google snapshots don’t distinguish recovered data, so they remain tab-only. Neither store keeps raw exports, credentials, photos, wrap names or demo activity. If storage is blocked or full, the dashboard warns when activity is available only in this tab or only until refresh. Clearing site data or ending a private browsing session can remove saved activity.

Choose **Privacy → Clear imported activity** or **Exit** (an icon on small screens) to close the dashboard and forget the active import and sync access. This also closes other tabs displaying that same saved snapshot. Separate tab-only imports, original files and language preferences are unaffected. Neither action removes synced history, signs you out of Google or [revokes Google access](https://myaccount.google.com/connections). **Privacy → Account sync → Delete synced history** removes the remote copy only. After a refresh, expiry, or lost Health access, use the account-management sign-in in Privacy (Google identity only, no Health read). Revoking Google access alone does not delete synced history.

Older versions may have saved targets, activity labels and pairing details in browser storage and synced targets and labels to the server. This version doesn’t read, sync or erase those records. Contact the site operator about removal of server copies.

Never commit `.env.local`, downloaded OAuth credentials, personal exports or `.fit-data/`. Use synthetic records in tests, screenshots and bug reports.

## Enable Google Health

1. Follow [Google’s setup guide](https://developers.google.com/health/setup) to enable the **Google Health API** in a Google Cloud project. This is not the legacy Fitness API.
2. Configure the OAuth consent screen in Google Auth Platform. For testing, add your Google account under **Audience → Test users**. Under **Data Access**, add only `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`.
3. Create an OAuth **Web application** client. Add this exact authorized redirect URI: `http://localhost:3000/api/google`.
4. Copy `.env.example` to `.env.local`. Fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from the web client. Keep `APP_ORIGIN=http://localhost:3000` without a trailing slash. Restart the server and use the same origin in your browser. Never commit credentials or put the secret in a `NEXT_PUBLIC_` variable.
5. Choose **Continue with Google** and consent. The server [checks the account](https://developers.google.com/health/reference/rest/v4/users/getIdentity) before requesting activity. If the account is unlinked, choose [Connect Google Health](https://fitbit.google.com/auth/signup) to create a profile or migrate Fitbit with the same Google account. Return and choose **Try again** to reconnect.
6. For Google Fit on Android, [connect Google Health to Health Connect](https://support.google.com/googlehealth/answer/14506680) and allow historical activity before importing. Check your recorded days and totals; linking alone doesn’t guarantee access to all Google Fit history. To skip Google Health or load earlier years, use **Import data** with a Fit Takeout export.

The server uses OAuth authorization code flow with PKCE, a state check and temporary HttpOnly cookies. No refresh token is requested. [Daily rollups](https://developers.google.com/health/aggregate-data) use calendar days, reconciled sources and half-open windows of at most 90 days (14 for active minutes). Distances come from `millimetersSum`, not a step-length estimate. Missing step days are excluded from averages and break 10,000-step streaks. Optional streams may be unavailable. No background device access; reconnect or reimport to update activity.

## Optional account sync on Netlify

Sync is off by default. No external database, storage token or Drive permission is needed. Configure the **existing** site and OAuth clients only after reviewing the privacy and launch requirements below.

1. Use [separate Google Cloud projects](https://developers.google.com/identity/protocols/oauth2/policies) for production and development. In each project's Google Auth Platform add `openid` alongside the existing read-only Health scope, with **no** email/profile or offline scopes. Register `https://fit-wrapped.netlify.app/api/google` on the production web client and `http://localhost:3000/api/google` on the development web client. Use distinct clients dedicated to this app; authorize test users as needed. Previously signed-in users may be prompted for the new identity permission.
2. In Netlify's environment variable settings for **production only**, scope variables to Functions. Set `APP_ORIGIN=https://fit-wrapped.netlify.app`, production `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, plus `FIT_SYNC_KEY`, a secret, randomly generated 32-byte key encoded as **64 hex digits**. Generate and keep it in a secure secret manager. Keep the same key across deployments: changing or losing it makes previous blobs unfindable and unreadable; a rotation needs a planned migration before replacement. Never expose these values to previews, logs or client bundles.
3. To trust development sign-ins, also set production `FIT_SYNC_LOCAL_CLIENT_ID` to **only** the separate development web client's exact ID (not its secret). This allows that client to access a consenting user's real synced data, not an isolated test store. Only trust development code and devices you control. Leave unset to reject all remote development access. Deploy with Netlify's current [Next.js adapter](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/) and a Node runtime supporting the project. The site's Functions context supplies [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/) automatically. Do not use a deploy store, personal access token or Netlify Dev's sandboxed local store.
4. Only once production is ready, set `FIT_SYNC_LOCAL=true` in `.env.local` with the localhost origin and development OAuth credentials from above. Restart `npm run dev`. The local server speaks only to `https://fit-wrapped.netlify.app/api/sync`, forwarding a fresh Google ID token for verification, never the Health access token. The host verifies signature, issuer, audience, nonce and time, and uses the stable Google `sub` for both clients. No production key or cross-origin browser cookie is needed. If storage or identity verification fails, the app reports failure and keeps the local import; sign in again to retry. A timeout may mean a write completed but could not be confirmed.
5. Before release, test with authorized **synthetic** accounts: opt in on one origin, sign in on the other, check a different account stays empty, delete via Privacy, and sign in again to verify removal. Check Netlify's usage limits, region and data processing terms. Site-wide Blobs survive deploys and span deploy contexts: restrict preview access, site collaborators and build code. Blobs is not part of Netlify's HIPAA-compliant offering. Do not use this feature for regulated PHI. Review the [Google Health policy](https://developers.google.com/health/policies/health-api-developer-user-data-policy), consent and deletion disclosures, verified domain, [OAuth verification and security assessment](https://developers.google.com/health/app-verification), and applicable privacy law before public use. Exclude OAuth query strings, request and response bodies, cookies and auth headers from logs and analytics.

Each fresh login grants at most 20 minutes of write/delete access, split between an origin-only HttpOnly cookie and an encrypted ticket held in tab memory. Refreshing requires another sign-in for account operations. The cookie contains an encrypted occupied-date mask so the app can reject uploads overlapping Health without sending those dates to the remote store. The management-only flow cannot save or download activity. No Google tokens are retained. Storage is **server-side encryption, not end-to-end encryption**: the trusted backend can decrypt activity. One HMAC-indexed, AES-256-GCM encrypted blob per subject in `fit-supplements-v1` holds normalized dates, daily totals and workouts (time, activity category and metrics; unknown labels become “Other”), up to 512 KiB, 366 days and 128 workouts/day. No raw files, photos, names, email or API-fetched records. Only the current calendar year's supplements restore. Saving a later year replaces older data; otherwise history remains until deletion. Strong reads and conditional writes prevent stale sessions overwriting newer data. Deletion overwrites activity with a randomized encryption of an empty list, retaining only an opaque key and empty marker so old sessions cannot resurrect data.

## Import and sharing

- In [Google Takeout](https://takeout.google.com/), check that **Fit** is the only selected product. If other products are checked, choose **Deselect all**, then select **Fit**. Leave **all Fit data** included. Choose **Next step → Create export** (ZIP). When Google emails you, download the ZIP and return to Fit Wrapped.
- **More options → Add days from Google Fit** uses the ZIP to fill missing days this year without replacing Google Health records. For a standalone import, choose **Import data** on the homepage and select the ZIP for daily data and available JSON/TCX sessions. Alternatively use the English `Daily activity metrics.csv` summary (up to 8 MB). Expected columns: `Date` (`YYYY-MM-DD`), `Step count`, optionally `Distance (m)` and `Move Minutes count`. A daily CSV cannot reconstruct individual workouts. Google Health/Fitbit archives are different.
- **Privacy** beside **Terms** in the footer shows the current activity source. When Google sign-in is configured, standalone imports offer **More options → Connect Google Health**. Google dashboards show **Refresh Google Health**, the time since the last successful read when known, and a down arrow for **More options**.
- Apple Health: **Profile → Export All Health Data**, then **More options → Import Apple Health** on the dashboard and choose the ZIP or `export.xml`. Confirming replaces the local activity and ends any sync access in this tab without deleting synced history or signing you out of Google. Files are processed locally in chunks. Overlapping device samples are reconciled approximately; totals may differ from Health. No direct HealthKit connection.
- **My Fit Wrapped** and **Workouts** open on the latest imported year. Choose **Week** (Monday through Sunday), **Month** or **Year** to change the period. The selected period stays the same when you switch tabs. If your file spans multiple years, use the arrows or the date picker to switch years.
- Each story uses an animated illustration specific to its metric. The calendar and weekday bars use your selected activity. Reduced-motion mode starts paused with completed illustrations.
- **My Fit Wrapped → Achievements** shows the highest step and workout tiers reached in the selected period, dated to the day each threshold was crossed. A 10,000-step streak needs at least two consecutive recorded days. The Year view compares recorded step totals by calendar month, including partial months, only when at least two months have step data and one leads outright.
- Distance badges count whole equivalents of the longest standard road distance reached (5 km, 10 km, half marathon at 21.0975 km, marathon at 42.195 km; World Athletics Technical Rule 55.1). Only recorded daily distances count. They don’t imply a race finish or add workout distances on top of daily totals.
- **Customize** lets you download or share one slide as a poster, race bib or receipt. Choose **Apply to all slides** to use that layout, color and optional photo for the selected period’s cover, playback, PNGs and video. Reopen **Customize** and choose **Restore original slides** to bring back the illustrations. Designs and photos stay in memory until you refresh, exit or import again.
- Video exports require canvas capture and MediaRecorder. Keep the tab visible during export.
- The manifest declares shortcuts to **My Fit Wrapped** and **Workouts** for supporting installed browsers. They are not native iOS widgets. The interface includes 11 languages; legal notices, some error text and uncommon activity names remain in English.

## Checks and launch

- `npm test` runs deterministic recap, import, export, achievement, navigation, localization and mocked Google API tests. It does not contact Google.
- `tests/faq-hydration.cjs` checks that Chrome keeps the server-rendered FAQ on `/` and a mocked `/#connected` return. Run the command at the top of the file with the local server running. If only an existing development tab reports a mismatch after edits, hard-reload that tab to fetch matching HTML and scripts. Don't clear site data: it can contain imported activity.
- `npm run typecheck` and `npm run build` check the application. `npm start` serves a production build.
- Use a server-capable host, configure a separate production OAuth client and set `APP_ORIGIN` to the HTTPS origin. Register `<origin>/api/google` with that client. Exclude query strings and response bodies from logs, particularly on the callback route.
- Before opening Google access to the public, review the [developer checklist](https://developers.google.com/health/developer-checklist) and [verification requirements](https://developers.google.com/health/app-verification). Provide public privacy and terms URLs, confirm disclosures and complete any required reviews. The in-app disclosures are not a substitute for verification.

## Contributing

Keep changes focused, add tests for new behavior and run `npm test`, `npm run typecheck` and `npm run build` before submitting a pull request. For interface changes, check the demo on both phone and desktop layouts.

## License

[MIT](LICENSE) © 2026 Siddhant Agarwal.

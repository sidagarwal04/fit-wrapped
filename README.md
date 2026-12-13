# Fit Wrapped

Turn your Google Fit, Apple Health or Google Health activity into a shareable year in review. Create a story about your busiest days, longest streaks and favorite workouts.

- Explore weekly, monthly and yearly trends across recorded days.
- Browse workout history with one entry per activity per day. Two walks on the same day appear together, while a run stays separate.
- See earned achievements in Overview and challenge friends in private matchups.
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
- **Import data** reads Google Fit Takeout or Apple Health exports in your browser. No credentials or Google Health profile are required.
- **Continue with Google** requests Google Health activity from January 1 of the current year through today, using your browser’s time zone. This optional integration requires the setup below.

## Data privacy

Your browser processes activity files and photos without uploading them. Check images and videos for names, photos and stats before sharing. Google Health imports pass through the server, but the app doesn’t save the imported history there. Achievements are computed locally and aren’t stored separately. [Matchups](#matchups) store challenge-related records.

After a Google Health or file import, Fit Wrapped temporarily keeps daily totals, workouts, the source and the selected dashboard tab in this tab’s `sessionStorage`. A normal or hard refresh restores that snapshot without a new sign-in or file selection. It does not store credentials, raw files, photos or demo activity there. This is not a live Google session: reconnect or import again to update the data. If browser storage is blocked or full, the current view still works but may not survive a refresh.

After importing, open **Privacy** at the bottom of the page and choose **Clear activity from this tab** before leaving a shared device. The dashboard’s **Exit** button (an icon on small screens) does the same thing. Neither signs you out of Google, [revokes Google access](https://myaccount.google.com/connections), clears other tabs or removes Matchups membership. Starting another Google connection or choosing another file also clears the previous activity. Closing a tab normally ends its session, but browsers can copy or restore tabs.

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

## Import and sharing

- In [Google Takeout](https://takeout.google.com/), check that **Fit** is the only selected product. If other products are checked, choose **Deselect all**, then select **Fit**. Leave **all Fit data** included. Choose **Next step → Create export** (ZIP). When Google emails you, download the ZIP and return to Fit Wrapped.
- **Add days from Google Fit** uses the ZIP to fill missing days this year without replacing Google Health records. For a standalone import, choose **Import data** and select the ZIP for daily data and available JSON/TCX sessions. Alternatively use the English `Daily activity metrics.csv` summary (up to 8 MB). Expected columns: `Date` (`YYYY-MM-DD`), `Step count`, optionally `Distance (m)` and `Move Minutes count`. A daily CSV cannot reconstruct individual workouts. Google Health/Fitbit archives are different.
- Apple Health: **Profile → Export All Health Data**, then choose the ZIP or `export.xml`. Files are processed locally in chunks. Overlapping device samples are reconciled approximately; totals may differ from Health. No direct HealthKit connection.
- **Overview** and **Workouts** open on the latest imported year. Choose **Week** (Monday through Sunday), **Month** or **Year** to change the period. If your file spans multiple years, use the arrows or the date picker to switch years.
- Each story uses an animated illustration specific to its metric. The calendar and weekday bars use your selected activity. Reduced-motion mode starts paused with completed illustrations.
- **Overview → Achievements** shows the highest step and workout tiers reached in the selected period, dated to the day each threshold was crossed. A 10,000-step streak needs at least two consecutive recorded days. The Year view compares recorded step totals by calendar month, including partial months, only when at least two months have step data and one leads outright.
- Distance badges count whole equivalents of the longest standard road distance reached (5 km, 10 km, half marathon at 21.0975 km, marathon at 42.195 km; World Athletics Technical Rule 55.1). Only recorded daily distances count. They don’t imply a race finish or add workout distances on top of daily totals.
- **Customize** lets you download or share one slide as a poster, race bib or receipt. Choose **Apply to all slides** to use that layout, color and optional photo for the selected period’s cover, playback, PNGs and video. Reopen **Customize** and choose **Restore original slides** to bring back the illustrations. Designs and photos stay in memory until you refresh, exit or import again.
- Video exports require canvas capture and MediaRecorder. Keep the tab visible during export.
- The manifest declares shortcuts to Overview, Workouts and Matchups for supporting installed browsers. They are not native iOS widgets. The interface includes 11 languages; legal notices, some error text and uncommon activity names remain in English.

## Matchups

- [Matchups](http://localhost:3000/?view=matchups) use invitation links and a browser membership cookie, not Google identity. Participants explicitly submit an aggregate score before a round ends. Standings use UTC dates, and refresh while open. Scores are self-reported, not independently verified. Demo scores cannot be submitted. Leave or delete a matchup before clearing the membership cookie to remove your records.
- For cross-device use, everyone must reach the same HTTPS origin. The app uses a **single Node server with persistent writable `.fit-data/` storage** for challenges. Keep it private, outside any static asset directory. Replace the filesystem store with a shared transactional database before using ephemeral/serverless or multi-host deployments.

## Checks and launch

- `npm test` runs deterministic recap, import, export, achievement, matchup, localization and mocked Google API tests. It does not contact Google.
- `npm run typecheck` and `npm run build` check the application. `npm start` serves a production build.
- Use a server-capable host, configure a separate production OAuth client and set `APP_ORIGIN` to the HTTPS origin. Register `<origin>/api/google` with that client. Exclude query strings and response bodies from logs, particularly on the callback route.
- Before opening Google access to the public, review the [developer checklist](https://developers.google.com/health/developer-checklist) and [verification requirements](https://developers.google.com/health/app-verification). Provide public privacy and terms URLs, confirm disclosures and complete any required reviews. The in-app disclosures are not a substitute for verification.

## Contributing

Keep changes focused, add tests for new behavior and run `npm test`, `npm run typecheck` and `npm run build` before submitting a pull request. For interface changes, check the demo on both phone and desktop layouts.

## License

[MIT](LICENSE) © 2026 Siddhant Agarwal.

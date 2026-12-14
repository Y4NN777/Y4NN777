# Profile widgets

The profile keeps its original section order, GIFs, typing banner, contact badges and committers.top badge. Tools are grouped as plain links, as requested by the owner. Only the Stats cards are generated here.

## Customize

Edit `widgets/config.json`. Colors are six-digit hexadecimal values without `#`. Change either card title, or choose up to seven unique activity counters in the desired order: `contributions`, `commits`, `pullRequests`, `reviews`, `issues`, `stars`, `followers`. SVG text is escaped. There are no npm dependencies; Node.js 22 or newer is sufficient.

```sh
node --test tests/*.test.mjs
# Supply GH_TOKEN through your environment, never in a tracked file.
node scripts/widgets.mjs
```

`WIDGET_OUTPUT` selects the output directory (default: `widget-output`). The outputs are `streak.svg`, `activity.svg` and the supporting aggregate record `stats.json`.

## What the numbers mean

- Contributions are GitHub contribution-calendar entries, not raw commits or editing activity. A contribution can be a commit, PR, review, issue or another activity GitHub counts. Do not add the activity counters together to reconstruct contributions.
- The activity card covers January 1 through the collection date in UTC. Commits, PRs, reviews and issues are the totals returned by GitHub's `contributionsCollection` for that interval. They are not lifetime totals or a repository-wide commit count.
- The streak card covers the account creation date through today, using a complete calendar collected one year at a time. The current streak may end yesterday while today is unfinished. A missing calendar day causes the refresh to fail instead of guessing. The longest streak is measured over that full interval.
- Stars are the sum across all personally owned public repositories excluding forks. Organization repositories and private repository stars are excluded. Followers are the current public count.
- Activity visibility is determined by the API token. Publicly visible anonymous private-contribution aggregates may be included by GitHub; private repository names, code, descriptions and event details are never queried or exported. A personal token may produce different activity totals. A dedicated public-read token is used by the dynamic service. CI does not need a token for its isolated tests.
- `stats.json` contains identity, periods, aggregate counts, streak dates, visibility, collection time and the recent contribution calendar. The calendar contains only daily dates and counts for the last three calendar months, with month ends clamped correctly. The complete account history is used for streak calculation and is not exported as daily records. It never contains credentials or repository names.

## Dynamic service

Production: https://y4nn-profile-widgets.y4nn-dev.workers.dev/

`worker/worker.mjs` serves `/streak.svg`, `/activity.svg`, `/stats.json` and a direct HTML view at `/`. It imports the same model and renderer from `scripts/widgets-core.mjs`. There is no scheduled snapshot publisher. CI validates the code with `node --test tests/*.test.mjs`.

The Worker requires two bindings:

- `PROFILE_CONFIG`: the contents of `widgets/config.json` as a plain-text JSON binding.
- `GITHUB_TOKEN`: a GitHub token stored as a Cloudflare **secret**. For this public profile, use a fine-grained token restricted to public repositories with no additional account or repository permissions. Never commit a token, embed it in an image URL, or reuse a broad local OAuth credential for this deployment. The handler queries only aggregate user data and personally owned public repositories.

Deploy the ES modules `worker/worker.mjs` and `scripts/widgets-core.mjs` through the authenticated Cloudflare connector. Set the main module to `worker/worker.mjs`, compatibility date to `2026-12-14`, the configuration binding above, and enable workers.dev for the dedicated Worker `y4nn-profile-widgets`. Preserve the `GITHUB_TOKEN` secret binding on subsequent code updates. No npm dependencies, database or scheduled job is required. Configure or rotate the GitHub secret in the Worker settings, then verify `/stats.json` and both SVG routes before changing the README image URLs.

Requests collect the current GitHub data. Concurrent cards share one collection, and successful source records are cached inside Cloudflare for at most 30 seconds to reduce API rate-limit pressure. Responses to browsers and GitHub's image proxy use `Cache-Control: no-store`. The direct HTML view refreshes every 30 seconds and offers a manual refresh button. It displays the collection timestamp and retains a previous card only with an explicit failed-refresh message.

GitHub can still cache README images, and GitHub itself may delay counting new contributions. A second-by-second guarantee inside a README is not possible. Use the direct view to bypass the README image proxy. Both SVG cards show the collection timestamp. Missing authentication, rate limits and incomplete upstream results return HTTP 503 with an unavailable message, never invented zero counters or a false successful update time.

The theme can also be overridden per image using validated six-digit `background`, `text`, `muted` and `accent` query parameters. For example: `/streak.svg?accent=8EA5FF&background=151619`. The username and counters remain controlled by the server configuration. A source record contains no credentials, repository names or raw API output. The public JSON supports cross-origin read-only requests so the personal website can render its own accessible calendar without exposing a token.

The external ranking, animated banner, GIFs and contact badges remain external services. Their availability is independent of these generated cards. The committers.top ranking is a third-party measure, not a GitHub-native statistic.

Sources: [GitHub contribution rules](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference), [image caching](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-anonymized-urls).

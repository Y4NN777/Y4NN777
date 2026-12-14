# Profile widgets

The profile keeps its original section order, GIFs, typing banner, contact badges and committers.top badge. Tools are grouped as plain links, as requested by the owner. Only the Stats cards are generated here.

## Customize

Edit `widgets/config.json`. Colors are six-digit hexadecimal values without `#`. Change either card title, or choose up to seven unique activity counters in the desired order: `contributions`, `commits`, `pullRequests`, `reviews`, `issues`, `stars`, `followers`. SVG text is escaped. There are no npm dependencies; Node.js 22 or newer is sufficient.

```sh
node --test tests/widgets.test.mjs
# Supply GH_TOKEN through your environment, never in a tracked file.
node scripts/widgets.mjs
```

`WIDGET_OUTPUT` selects the output directory (default: `widget-output`). The outputs are `streak.svg`, `activity.svg` and the supporting aggregate record `stats.json`.

## What the numbers mean

- Contributions are GitHub contribution-calendar entries, not raw commits or editing activity. A contribution can be a commit, PR, review, issue or another activity GitHub counts. Do not add the activity counters together to reconstruct contributions.
- The activity card covers January 1 through the collection date in UTC. Commits, PRs, reviews and issues are the totals returned by GitHub's `contributionsCollection` for that interval. They are not lifetime totals or a repository-wide commit count.
- The streak card covers the account creation date through today, using a complete calendar collected one year at a time. The current streak may end yesterday while today is unfinished. A missing calendar day causes the refresh to fail instead of guessing. The longest streak is measured over that full interval.
- Stars are the sum across all personally owned public repositories excluding forks. Organization repositories and private repository stars are excluded. Followers are the current public count.
- Activity visibility is determined by the workflow token. Publicly visible anonymous private-contribution aggregates may be included by GitHub; private repository names, code, descriptions and event details are never queried or exported. A personal token may produce different activity totals. The built-in workflow token is used by default; no personal access token is required.
- `stats.json` contains only identity, periods, aggregate counts, streak dates, visibility and collection time. It never contains credentials or repository names.

## Freshness and availability

The refresh workflow runs on relevant pushes, manual dispatch and at minutes 7, 22, 37 and 52 of every hour. GitHub schedules are best effort and can be delayed or disabled after prolonged repository inactivity. GitHub's image proxy can also cache a card. These are periodically updated snapshots, not a guaranteed real-time feed. Both cards show their last successful collection time in UTC.

Generated assets live on the separate `profile-widgets` branch. Main holds the source and configuration. A failed API request, missing data, rate limit or rendering failure fails the workflow before publication, retaining the last successful cards and their old timestamp. Check the workflow badge and timestamp for staleness; an old card is not proof that a refresh succeeded.

The external ranking, animated banner, GIFs and static tool/contact badges remain external services. Their availability is independent of these generated cards. The committers.top ranking is a third-party measure, not a GitHub-native statistic.

Sources: [GitHub contribution rules](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference), [scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), [image caching](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-anonymized-urls).

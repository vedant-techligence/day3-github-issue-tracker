# GitHub Issue Tracker

A lightweight, client-side Kanban board for browsing and organizing GitHub issues — no backend, no login required.

## Features

- **Search any public repo** by entering `owner/repo` or a full GitHub URL
- **Three-column board** — Open, In Review, and Closed
- **Drag and drop** cards between columns to organize your workflow
- **Filter** issues by title, label, or assignee in real time
- **Load more** to paginate through issues (10 per page)
- **Issue detail panel** with description, labels, assignees, and a link to GitHub
- Skeleton loading states and clear error messages

## Usage

No build step needed. Just open `index.html` in a browser.

```
open index.html
```

Then type a repo into the search bar (e.g. `facebook/react` or `https://github.com/facebook/react`) and hit **Go**.

## Files

| File | Purpose |
|---|---|
| `index.html` | Markup and templates |
| `style.css` | All styles |
| `app.js` | All logic — fetching, state, rendering |

## Notes

- Only works with **public** repositories
- Uses the unauthenticated GitHub API, which is rate-limited to **60 requests/hour** per IP. If you hit the limit, wait a minute and try again
- Column assignments (drag-and-drop moves) are session-only and reset on page refresh
- Pull requests are automatically excluded from results
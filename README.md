# 📊 GitPulse — Local GitHub Analytics Dashboard

**GitPulse** is a local GitHub analytics dashboard built with **Angular v21** (Signals + SSR), **Express.js**, and an optional **Electron** desktop shell. It queries the GitHub REST and GraphQL APIs directly using your `GITHUB_TOKEN` to visualize repository traffic, release download velocity, and stargazer/fork reach in one interface.

---

## 🛠️ Features

* **KPI Overview**: 14-day Page Views & Unique Visitors, 14-day Code Clones & Unique Cloners, Asset Downloads (total + latest release), and GitHub Stars / Forks / Open Issues.
* **Daily Visitor Engagement Chart**: True 14-day calendar timeline with interactive series toggles (Page Views, Unique Visitors, Total Clones, Unique Cloners), Y-axis scaling, and keyboard-accessible tooltips.
* **Cumulative Star Growth Chart**: Calendar-spaced star growth anchored to the repository's true total star count.
* **Release Downloads & Daily Pace Charts**: Minor-series grouping (`0.9.x`) showing peak version downloads, period-over-period deltas, and average downloads/day across each minor release lifecycle.
* **Popular Paths & Traffic Referrers**: Clickable GitHub paths with titles, relative traffic share bars, and domain percentages.
* **Release Downloads Breakdown**: Linked release headers with per-release totals and direct asset download counts.
* **Stargazers & Forks Community Log**: Tabbed view with counts, live username filter, sorting (Newest, Oldest, Followers, Repos), and reach badges (`Titan`, `Catalyst`, `Advocate`).
* **Smart Caching & Force Sync**: 10-minute Stale-While-Revalidate (SWR) server cache to stay within GitHub rate limits, plus a **Sync Data** button (`?refresh=1`) to bypass cache on demand.
* **Electron Desktop App**: Native macOS `hiddenInset` window with draggable header, `.env` quick-open menu (`Cmd/Ctrl + ,`), and external browser link handling.

---

## ⚙️ How it Works

1. **Backend** ([src/server.ts](src/server.ts) & [src/server-api.ts](src/server-api.ts)): Express.js loads `.env`, validates requested repositories against `GITHUB_REPOS`, calls the GitHub REST Traffic endpoints and GraphQL API with `GITHUB_TOKEN`, caches responses in memory (10 min fresh / 60 min stale), and surfaces structured warnings if traffic endpoints return 401/403/429.
2. **Frontend** ([src/app/](src/app/)): Standalone Angular 21 components powered by Signals (`signal`, `computed`), SSR (`RenderMode.Server`), and URL query persistence (`?repo=owner/name`).

---

## 🚦 Prerequisites

1. **Node.js** (v20.17+ recommended)
2. A **GitHub Personal Access Token** (`GITHUB_TOKEN`).
   * *Note*: GitHub's repository traffic endpoints (`/traffic/views`, `/traffic/clones`, `/traffic/popular/*`) require push access on the target repository and a token with `repo` (classic) or `Administration: Read` (fine-grained) permissions.

---

## 🔧 Configuration (`.env`)

Copy `.env.example` to `.env` in the project root (or edit `~/Library/Application Support/github-dashboard/.env` in the Electron app):

```env
# GitHub Personal Access Token (classic or fine-grained with repo read permissions)
GITHUB_TOKEN=ghp_your_token_here

# Comma-separated list of whitelisted repositories to track (owner/repo)
GITHUB_REPOS=stormpanda/megingiard,stormpanda/github-dashboard
```

---

## 🚀 Running the Project

### Local Web Development
```bash
npm install
npm run start
```
Open `http://localhost:4200/`.

### Production Build & SSR Server
```bash
npm run build
npm run serve:ssr:github-dashboard
```

### Electron Desktop App
```bash
npm run desktop:dev     # Connects to active dev server or starts built SSR server
npm run desktop:build   # Builds Angular app and packages macOS arm64 desktop app
```

### Run Tests
```bash
npm test
```

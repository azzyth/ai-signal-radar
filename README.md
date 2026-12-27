# Equus Radar — Agentic AI Signal & Leak Observatory

An end-to-end **PC + Android (Capacitor)** intelligence radar for coding agents, MCP servers, open-weight model releases, and early AI leaks — routing live signals from **Reddit**, **Hacker News**, **arXiv**, **AI Lab RSS**, and a **pluggable X/Twitter connector** through a lightweight ML clustering and drift-monitoring pipeline.

## ML Pipeline (`lib/mlEngine.js`)

1. **Sublinear TF-IDF + Cosine Clustering**: Vectorizes unigrams and domain bigrams (`coding_agent`, `tool_use`, `open_weights`, `context_window`) with smooth IDF and L2 normalization, then deduplicates cross-platform chatter into unified Signal Clusters using cosine similarity + shared entity matching.
2. **Velocity Burst Z-Score**: Computes platform-normalized engagement acceleration (`(score + 2.2 * comments) / max(0.35, ageHours^0.85)`) against stabilized rolling variance to detect breaking surges and drive the live equine gait telemetry (`TROT` → `CANTER` → `GALLOP`).
3. **Corroboration & Rumor-vs-Confirmed Classifier**: Classifies each cluster as `Confirmed`, `Corroborated`, `Leak / Rumor`, or `Hype` from platform diversity, primary artifact links (`arxiv.org`, `github.com`, `huggingface.co`, lab domains), leak/hedging lexicons, and source credibility weights.
4. **Agentic Utility Scoring**: Classifies stories across 6 agentic tracks (`Coding Agents`, `MCP & Skills`, `Models & Weights`, `Evals & Harnesses`, `Leaks & Rumors`, `Infra & Latency`) and generates actionable takeaways.
5. **PSI Topic Drift Monitor**: Calculates Population Stability Index ($\mathrm{PSI} = \sum (A_i - E_i)\ln(A_i/E_i)$) comparing recent 24h topic share against the rolling baseline (`< 0.10` Stable, `0.10–0.25` Moderate Shift, `>= 0.25` Significant Drift).

## Architecture

- **Frontend (PC + Android)**: React 19 + TypeScript + Tailwind CSS v4 + Vite + Capacitor 7 (`com.azzyth.equusradar`)
- **Backend & ML Engine**: Node.js + Express (`server.js`), live ingestion (`lib/ingestion.js`), ML engine (`lib/mlEngine.js`)
- **Data & Auth**: Named Firestore Enterprise database (`equus-radar-db`) with strict security rules (`firestore.rules`) and optional Google Sign-In for personal watchlists and saved signals
- **X / Twitter Connector**: Supports `X_BEARER_TOKEN` (official X API v2) or custom RSSHub / Nitter bridge URLs via `X_BRIDGE_URLS` or the in-app **Watchlist & X Bridge** tab

## Local Development

```bash
npm install
npm test
npm run build
npm start
```

## Build Android APK (Capacitor)

```bash
# Point Capacitor at your deployed URL (or omit to bundle local dist/)
export CAPACITOR_SERVER_URL="https://<your-deployed-url>"
npm run build
npx cap add android   # first time only
npx cap sync android
npx cap open android
```

## CI & Verification

```bash
npm run typecheck
npm test
npm run lint:rules
npm run build
```

# My AI Trade

Demo-first AI trading research desk by Dabhi Dhruv · Trade_With_AI demonstrates a liquidity-sweep workflow focused on XAUUSD, seven cooperating research agents, risk checks, optional MT5 execution, and a local SQLite journal.

> Educational use only. Not financial advice. Trading involves risk of loss.

## Setup

Install Python 3.10+ and Node.js 20+, then run these three commands from the project root:

   ```powershell
   python -m pip install -r backend\requirements.txt; Set-Location frontend; npm install; Set-Location ..
   Copy-Item .env.example .env
   python run.py
   ```

Paper mode is enabled by default; no API key or broker is needed. Open [http://localhost:5173](http://localhost:5173). To restart, stop the existing process with `Ctrl+C` before running `python run.py` again.

## Dashboard sign-in

When authentication is enabled, sign in with `QP_AUTH_USERNAME` and `QP_AUTH_PASSWORD` from the repository-root `.env` file. The current local username is `owner`; the password is kept only in `.env` and is intentionally not written here or committed to Git. Open the dashboard through [http://localhost:5173](http://localhost:5173), which securely proxies requests to the local API.

The Vercel page needs the Windows worker to be reachable over public HTTPS before sign-in and dashboard data can work. If it displays `Could not reach the trading desk`, check the worker/network connection; dashboard credentials cannot fix an unreachable API.

## Claude API key

Add your own `ANTHROPIC_API_KEY` to the local, git-ignored `.env` file. The current analyst is intentionally rule-based. A model response cannot bypass AEGIS or the MT5 account-mode checks.

## MetaTrader 5

On Windows, Quant Pilot can connect to the configured MT5 terminal to display broker-reported balance, equity, currency, and server. Broker funds are never merged into the virtual paper ledger.

Set `MT5_LOGIN`, `MT5_PASSWORD`, `MT5_SERVER`, and `MT5_PATH` in the local, git-ignored `.env`. Install and open the MT5 desktop terminal for that account. The optional `MetaTrader5` Python dependency is installed on Windows only. The backend checks `.env` for account changes and reconnects to the newly configured login without restarting; if automated execution was enabled, it resumes on the newly connected, explicitly authorized account.

The live chart reads candles and the current quote directly from the MT5 Python library. It resolves standard symbols and a unique broker suffix match; if your broker has multiple matching symbols or a different name, set `MT5_SYMBOL_XAUUSD` or `MT5_SYMBOL_BTCUSD` to the exact Market Watch symbol in `.env`. The chart API reports MT5 symbol/history errors instead of substituting synthetic prices.

Automated MT5 execution remains enabled until disabled under **Settings**; its flag is stored in SQLite and the backend scheduler keeps running while the Windows worker is up. The kill switch is also persistent across worker restarts and must be manually resumed. By default, `MT5_MODE=demo_only` allows only a connected demo account. Set `MT5_MODE=live_opt_in` to allow a live account only, or `MT5_MODE=demo_and_live_opt_in` to allow either account type. Live orders still require enabling automation in Settings and pass the same broker, risk, account-permission, news, and duplicate-order checks. Live execution can lose real funds; verify the account and test the strategy on a demo account before opting in. The scheduler evaluates up to 720 completed M5 candles, aggregates H1 bars, and requires at least three aligned votes from the six directional strategy agents. For agents using M5 and H1 analysis, a confirmation on either timeframe is sufficient; conflicting directions from both timeframes do not count as a vote. The seventh, News Filter, can veto an entry. XAUUSD orders are blocked from 30 minutes before through 30 minutes after USD calendar events, and are also blocked when calendar data is unavailable. Since the installed MetaTrader5 Python package does not expose a calendar API, the app falls back to TradingView's economic calendar; if both sources fail, XAUUSD remains blocked. Calendar responses are cached briefly, and historical backtests use the requested date range. Gold-session eligibility follows `backend/rules.txt`: `All` allows signals at any time; without it, only the listed sessions are allowed. Paper and manual order paths use the same news and confirmation gates.

Approved automated orders use the fixed `0.2` lot size from `backend/rules.txt` only when broker-calculated loss remains within the 1% equity risk budget and the broker supports an exact half-close. At 1R, positions close half and move the stop to entry; the remaining half targets 2R. Managed exits wait until the position has been open for at least two minutes; the protective stop remains active and can close earlier. **Manual MT5 Order** submissions are user-confirmed and do not require agent consensus; XAUUSD news blackouts still apply. Both execution paths verify the configured account mode, broker permissions, `order_calc_profit` risk, broker lot steps, spread limits, a 4% daily drawdown veto, a two-position limit, and broker `order_check`. Synthetic replay data and the Run paper replay button can never submit broker orders. Requests and results appear in the MT5 execution log.

Automated-order records are now scoped to a one-way hash of the MT5 login and server so switching `.env` accounts cannot manage another account's positions. Existing placed orders created before this change have no saved account scope; verify and manage any such open positions directly in MT5 before changing accounts.

The existing `$10,000` paper ledger remains a separate simulation; it is not deposited into MT5 or used to size broker orders. If MT5 disconnects or broker candles are unavailable, execution stops rather than falling back to synthetic prices. Do not put credentials in templates or commit `.env`.

## Public Render deployment

`render.yaml` prepares an authenticated, persistent Render deployment. Create a Render Blueprint from this repository and provide a unique username and a strong, randomly generated password when prompted; Render generates the session-signing secret. The hosted instance runs in public mode, serves synthetic/replay data, and forcibly disables MT5 connections and broker order entry. Do not add MT5 credentials to the Render environment. This cloud deployment is not connected to the MT5 desktop terminal on your computer.

The Render service uses a persistent disk for the SQLite journal and paper ledger. The dashboard requires sign-in, and protected API and WebSocket routes use an HTTPS-only, HTTP-only, same-site session cookie. The static app shell is public but contains no account data. `QP_DISABLE_MT5=true` keeps this deployment paper-only. Keep the Render account and deployment environment private.

## Vercel dashboard with an MT5 worker

Vercel hosts the built dashboard and proxies its existing `/api/*` and `/ws` requests to the Windows worker using `vercel.ts`; no broker credentials belong in Vercel. MT5's Python client requires Windows and the scheduler needs a continuously running process, so neither the broker connection nor automated execution can run as Vercel functions. Run `python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000` on an always-on Windows host with the MT5 terminal installed. Keep the MT5 terminal running in the worker's Windows session.

For direct home hosting, the worker needs a publicly reachable hostname and inbound TCP ports `80` and `443` forwarded to the Windows host. A free IP-based hostname such as `<public-ip>.nip.io` can work when the ISP permits inbound connections; it changes if the public IP changes. Set `QP_WORKER_HOST` in PowerShell to that hostname, then run `caddy run --config .\Caddyfile`. Caddy obtains HTTPS automatically and proxies only `/api/*` and `/ws` to `127.0.0.1:8000`. Keep port `8000` private; never forward it from the router. If the ISP uses CGNAT or blocks inbound ports, home hosting cannot work and a Windows VPS with public HTTPS is required.

Set the worker's public HTTPS base URL in Vercel as `QP_WORKER_URL`.

Set `QP_PUBLIC_MODE=true`, a unique `QP_AUTH_USERNAME`, a strong `QP_AUTH_PASSWORD`, a random `QP_SESSION_SECRET` (at least 32 characters), and a separate random `QP_ORIGIN_SECRET` on the Windows worker. Set the worker's public HTTPS base URL as `QP_WORKER_URL` and the same `QP_ORIGIN_SECRET` as Vercel environment variables. `vercel.ts` routes API and WebSocket traffic to that worker and injects `x-origin-secret`; the worker rejects requests that bypass the Vercel proxy. Keep the worker behind TLS and a firewall/reverse proxy; never expose its MT5 credentials or origin secret to the browser. Do not set `QP_DISABLE_MT5=true` on this worker. Use `MT5_MODE=demo_only` by default; `live_opt_in` permits live accounts only, and `demo_and_live_opt_in` permits both. Automation remains enabled until manually disabled in the authenticated Settings page.

The Windows worker reads `MT5_LOGIN`, `MT5_PASSWORD`, and `MT5_SERVER` from the repository-root `.env` file and reconnects when those values change. Never put broker credentials in Vercel variables, the frontend, or a committed file. After configuring `QP_WORKER_URL` and `QP_ORIGIN_SECRET` in Vercel, redeploy; the same proxied account status is then available from desktop and mobile browsers.

## What's included

- Seven-strategy-agent event stream: trend, trendline, support/resistance, EMA, liquidity, candle confirmation, and a veto-only news filter.
- Built-in synthetic XAUUSD sweep scenario.
- AEGIS risk sizing, session/spread/drawdown checks, open-position cap, and duplicate-signal prevention.
- Position management takes half off at 1R, moves the stop to breakeven, and targets 2R on the remainder for paper/replay and MT5 trades, with a two-minute minimum for managed exits and an always-active protective stop.
- The Run paper replay control opens a persistent SQLite paper position only after Guardian approval; it cannot send broker orders.
- Account equity and P/L are calculated from the paper ledger. Win rate stays unavailable until a position is closed.
- Paper Trade History records entry/exit timestamps, SL/TP, and simulated P/L; choose an inclusive date range and export the selected records to Excel. It does not include MT5 broker executions.
- The replay ends at its setup candle, so the backtest reports setup and approval counts only; it does not invent trade outcomes or performance metrics.
- The live chart loads up to 500 candles, keeps incoming updates while you browse history, and fetches older MT5 pages as you scroll back. Use the chart's Older/Newer controls or the Live button to return to the latest candle.
- Paper-position review, chart replay, decision journal, and kill switch.
- Responsive dark trading desk with phone-friendly navigation.
- SQLite persistence for decisions and paper positions.

## How to extend

- Extend the MT5 adapter in `backend/mt5_client.py`; keep synthetic data isolated from broker execution.
- Implement agent modules against the typed models in `backend/models.py`; have the orchestrator broadcast each result.
- Extend `backend/strategy.py` and cover rule changes with deterministic unit tests.
- Keep execution behind risk approval, explicit account-mode checks, and tests that mock broker calls. Never test by sending a real broker order.
- Add UI panels in `frontend/src/App.tsx` and their styles in `frontend/src/style.css`.

## Tests

For a local run on the same computer, the API health endpoint is `http://localhost:8000/api/health` and agent events stream on `ws://localhost:8000/ws`. These `localhost` URLs are not reachable from Vercel or a phone. After configuring the public Windows worker and the `QP_WORKER_URL` and `QP_ORIGIN_SECRET` Vercel variables, use `https://<your-vercel-domain>/api/health` and `wss://<your-vercel-domain>/ws`; Vercel proxies those requests to the worker.


## Run 
& "backend\.venv313\Scripts\python.exe" run.py
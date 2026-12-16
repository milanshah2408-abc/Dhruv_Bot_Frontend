import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, ArrowUpRight, BookOpen, Check, ChevronDown, Command, Crosshair, Download, FlaskConical, History, LayoutDashboard, LogOut, Pause, Play, Radio, Rocket, Settings2, Shield, Sparkles, Target, Zap } from "lucide-react";
import { ManualTradePanel } from "./ManualTradePanel";
import agent1Logo from "./assets/agents/agent1.jpg";
import agent2Logo from "./assets/agents/agent2.jpg";
import agent3Logo from "./assets/agents/agent3.jpg";
import agent4Logo from "./assets/agents/agent4.jpg";
import agent5Logo from "./assets/agents/agent5.jpg";
import agent6Logo from "./assets/agents/agent6.jpg";
import agent7Logo from "./assets/agents/agent7.jpg";
import "./mt5.css";
import "./live-charts.css";

type Bar = { time: number; open: number; high: number; low: number; close: number; volume: number };
type Agent = { name: string; status: string; summary: string; confidence: number; latency_ms: number; data: Record<string, unknown> };
type Cycle = { signal_id: string | null; instrument: string; decision: string; reason: string; candidate?: { bias: string; confidence_score: number; strategy_name: string; strategy_details: { candle_open: number; candle_close: number; candle_direction: number; stop_price: number }; trade_plan: { entry_price: number; stop_loss: number; take_profit_1: number; take_profit_2: number; risk_reward_ratio: number }; reasoning: string; invalidation_conditions: string[] }; agents: Agent[] };
type Journal = { id: number; created_at: string; instrument: string; decision: string; reason: string; trace: string };
type MT5Status = { connected: boolean; read_only: boolean; account_mode: string; balance: number | null; equity: number | null; currency: string | null; server: string | null; company: string | null; trade_allowed: boolean; terminal_trade_allowed: boolean; message: string };
type MT5Order = { signal_id: string; created_at: string; instrument: string; side: string; volume: number; request: { price?: number; sl?: number; tp?: number } | null; ticket: number | null; fill_price: number | null; retcode: number | null; status: string; message: string };
type AccountStatus = { mode: string; initial_balance: number; equity: number; daily_pnl: number; realized_pnl: number; unrealized_pnl: number; win_rate: number | null; closed_trades: number; open_trades: number; open_risk: number; open_risk_pct: number; drawdown_pct: number; killed: boolean; mt5: MT5Status; execution_enabled: boolean; execution_active: boolean; execution_account_allowed: boolean; execution_mode: string; market_data_source: string; metrics_source: string; metrics_error: string | null; mt5_orders: MT5Order[] };
type PaperTrade = { signal_id: string; instrument: string; bias: string; quantity: number; remaining_quantity: number; entry_price: number; stop_loss: number; take_profit_1: number; take_profit_2: number; mark_price: number; realized_pnl: number; unrealized_pnl: number; status: string; close_reason: string | null };
type TradeHistoryRow = { signal_id: string; instrument: string; side: string; status: string; opened_at: string; closed_at: string | null; quantity: number; remaining_quantity: number; entry_price: number; initial_stop_loss: number; stop_loss: number; take_profit_1: number; take_profit_2: number; close_price: number | null; close_reason: string | null; realized_pnl: number; unrealized_pnl: number; total_pnl: number };
type BacktestResult = { instrument: string; source: string; candles: number; setups_found: number; guardian_approved_setups: number; closed_trades: number; win_rate: number | null; profit_factor: number | null; max_drawdown_pct: number | null; message: string };
const navItems = [{ id: "overview", label: "Overview", icon: LayoutDashboard }, { id: "constellation", label: "Agents", icon: Sparkles }, { id: "chart", label: "Chart", icon: Activity }, { id: "signals", label: "Signals", icon: Crosshair }, { id: "history", label: "History", icon: History }, { id: "backtest", label: "Backtest", icon: FlaskConical }, { id: "journal", label: "Journal", icon: BookOpen }, { id: "settings", label: "Settings", icon: Settings2 }];
const chartIntervals = [{ label: "5m", value: "5" }, { label: "15m", value: "15" }, { label: "1h", value: "60" }, { label: "4h", value: "240" }];
const agentNames = ["Scout", "Cartographer", "Hunter", "Analyst", "AEGIS", "Executioner", "Chronicler"];
const agentLogos = [agent1Logo, agent2Logo, agent3Logo, agent4Logo, agent5Logo, agent6Logo, agent7Logo];
const format = (n: number, digits = 2) => n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const chartWindowSize = 60;
const chartHistoryPageSize = 500;

function mergeChartBars(existing: Bar[], incoming: Bar[]) {
  const byTime = new Map(existing.map((bar) => [bar.time, bar]));
  incoming.forEach((bar) => byTime.set(bar.time, bar));
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

function Logo({ small = false }: { small?: boolean }) {
  return <div className={`brand ${small ? "brand-small" : ""}`}><div className="brand-mark"><span /><i /></div><div><div className="brand-word">My_Trade</div><div className="brand-by"></div></div></div>;
}

function LiveMarketChart({ instrument, label, interval }: { instrument: string; label: string; interval: string }) {
  const [bars, setBars] = useState<Bar[]>([]);
  const [price, setPrice] = useState<number | null>(null);
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [viewEndTime, setViewEndTime] = useState<number | null>(null);
  const [hasOlder, setHasOlder] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadedCount = useRef(0);
  const loadingOlderRef = useRef(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const loadChart = useCallback(async (count: number, start: number) => {
    try {
      const response = await fetch(`/api/live-chart/${instrument}?interval=${interval}&count=${count}&start=${start}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? "Live chart data is unavailable.");
      setBars((current) => mergeChartBars(current, result.bars));
      if (start === 0) {
        if (result.price !== null) setPrice(result.price);
        setSource(result.source);
        setUpdatedAt(Date.now());
      }
      if (start === 0 && count >= chartHistoryPageSize) {
        loadedCount.current = result.bars.length;
        setHasOlder(result.has_more);
      } else if (start > 0) {
        loadedCount.current = start + result.bars.length;
        setHasOlder(result.has_more);
      }
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Live chart data is unavailable.");
    }
  }, [instrument, interval]);
  useEffect(() => {
    setBars([]);
    setPrice(null);
    setSource("");
    setViewEndTime(null);
    setHasOlder(true);
    loadedCount.current = 0;
    loadingOlderRef.current = false;
    void loadChart(chartHistoryPageSize, 0);
    const timer = window.setInterval(() => {
      const count = loadedCount.current === 0 ? chartHistoryPageSize : 120;
      void loadChart(count, 0);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [loadChart]);

  const indexAfterView = viewEndTime === null
    ? -1
    : bars.findIndex((bar) => bar.time > viewEndTime);
  const viewEndIndex = viewEndTime === null || indexAfterView < 0
    ? bars.length
    : Math.max(1, indexAfterView);
  const startIndex = Math.max(0, viewEndIndex - chartWindowSize);
  const visibleBars = bars.slice(startIndex, viewEndIndex);
  const isLive = viewEndTime === null || viewEndIndex >= bars.length;
  const loadOlder = useCallback(async () => {
    if (!hasOlder || loadedCount.current === 0 || loadingOlderRef.current) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      await loadChart(chartHistoryPageSize, loadedCount.current);
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [hasOlder, loadChart]);
  const moveWindow = useCallback((direction: -1 | 1) => {
    if (!bars.length) return;
    const nextEnd = Math.max(1, Math.min(bars.length, viewEndIndex + direction * 15));
    if (direction > 0 && nextEnd >= bars.length) {
      setViewEndTime(null);
      return;
    }
    setViewEndTime(bars[nextEnd - 1].time);
    if (direction < 0 && nextEnd <= chartWindowSize + 15) void loadOlder();
  }, [bars, loadOlder, viewEndIndex]);
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const handleWheel = (event: globalThis.WheelEvent) => {
      if (Math.abs(event.deltaY) < 1 && Math.abs(event.deltaX) < 1) return;
      event.preventDefault();
      moveWindow(event.deltaY > 0 || event.deltaX > 0 ? -1 : 1);
    };
    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [moveWindow]);
  const minPrice = visibleBars.length ? Math.min(...visibleBars.map((bar) => bar.low)) : 0;
  const maxPrice = visibleBars.length ? Math.max(...visibleBars.map((bar) => bar.high)) : 1;
  const width = 640, height = 270, pad = 32;
  const scaleY = (height - 2 * pad) / (maxPrice - minPrice || 1);
  const y = (value: number) => height - pad - (value - minPrice) * scaleY;
  const step = (width - 2 * pad) / Math.max(visibleBars.length, 1);
  const previous = bars[bars.length - 2];
  const change = previous && price !== null && previous.close !== 0
    ? (price - previous.close) / previous.close * 100
    : null;
  const spansDays = visibleBars.length > 1
    && new Date(visibleBars[0].time * 1000).toISOString().slice(0, 10)
      !== new Date(visibleBars[visibleBars.length - 1].time * 1000).toISOString().slice(0, 10);
  const timeLabelOptions: Intl.DateTimeFormatOptions = {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
  };
  if (spansDays) {
    timeLabelOptions.day = "2-digit";
    timeLabelOptions.month = "short";
  }
  const timeLabel = (timestamp: number) => new Date(timestamp * 1000).toLocaleString("en-GB", timeLabelOptions);

  return <div className="live-chart-content">
    <div className="live-chart-stats">
      <b>{price === null ? "—" : format(price)}</b>
      <span className="live-chart-source">{source ? `${source.toUpperCase()} LIVE` : "CONNECTING"}</span>
      <span className={`live-chart-change ${change === null ? "" : change >= 0 ? "positive" : "negative"}`}>
        {change === null ? "—" : `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`}
      </span>
      <small>{updatedAt === null ? "Waiting for quote" : `Updated ${new Date(updatedAt).toLocaleTimeString("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", second: "2-digit" })} UTC`}</small>
    </div>
    <div className="chart-history-controls">
      <div>
        <button type="button" onClick={() => moveWindow(-1)} disabled={!bars.length || (startIndex === 0 && !hasOlder)}>Older</button>
        <button type="button" onClick={() => moveWindow(1)} disabled={!bars.length || isLive}>Newer</button>
        <button type="button" className={isLive ? "active" : ""} onClick={() => setViewEndTime(null)} disabled={!bars.length || isLive}>Live</button>
      </div>
      <small>{visibleBars.length ? `${startIndex + 1}–${viewEndIndex} of ${bars.length} candles` : "Loading candle history"}</small>
    </div>
    <div ref={viewportRef} className="live-chart-viewport" aria-label="Scroll chart to browse candle history">
    {visibleBars.length ? <svg className="live-price-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label} live candlestick chart`}>
      {[0, 1, 2, 3].map((line) => {
        const lineY = pad + line * (height - 2 * pad) / 3;
        const level = maxPrice - line * (maxPrice - minPrice) / 3;
        return <g key={line}><line x1={pad} x2={width - pad} y1={lineY} y2={lineY} className="live-chart-gridline"/><text x={width - pad + 3} y={lineY + 3} className="live-chart-axis-label">{format(level)}</text></g>;
      })}
      {visibleBars.map((bar, index) => {
        const center = pad + index * step + step / 2;
        const rising = bar.close >= bar.open;
        const color = rising ? "#43d9a2" : "#f56b88";
        const bodyTop = Math.min(y(bar.open), y(bar.close));
        const bodyHeight = Math.max(2, Math.abs(y(bar.close) - y(bar.open)));
        const candleWidth = Math.max(1, Math.min(7, step * .58));
        return <g key={bar.time}><line x1={center} x2={center} y1={y(bar.high)} y2={y(bar.low)} stroke={color}/><rect x={center - candleWidth / 2} y={bodyTop} width={candleWidth} height={bodyHeight} rx="1" fill={color}/></g>;
      })}
      {isLive && price !== null && <line x1={pad} x2={width - pad} y1={y(price)} y2={y(price)} className="live-chart-current"/>}
      {[0, Math.floor((visibleBars.length - 1) / 2), visibleBars.length - 1].filter((index, i, all) => all.indexOf(index) === i).map((index) => <text key={index} x={pad + index * step} y={height - 8} className="live-chart-axis-label">{timeLabel(visibleBars[index].time)}</text>)}
    </svg> : <div className="live-chart-state" role="status">{error || "Waiting for live MT5 candles…"}</div>}
    </div>
    <div className="chart-history-hint" role="status">
      {loadingOlder ? "Loading older candles…" : isLive ? "Scroll down over the chart to browse older candles." : "Historical view · scroll up or select Live to return to the newest candles."}
    </div>
    {error && visibleBars.length > 0 && <div className="live-chart-error" role="status">{error}</div>}
  </div>;
}

function LiveCharts({ instrument, interval }: { instrument: string; interval: string }) {
  const chart = instrument === "BTCUSD"
    ? { label: "Bitcoin / US Dollar", description: "Bitcoin / US Dollar" }
    : { label: "Gold / US Dollar", description: "Gold / US Dollar" };
  return <div className="live-chart-grid">
    <section className="live-chart-card" aria-label={`Live ${chart.label} chart`}>
      <div className="live-chart-heading"><b>{instrument}</b><span>Read-only feed · {chart.description}</span></div>
      <LiveMarketChart key={`${instrument}:${interval}`} instrument={instrument} label={chart.label} interval={interval}/>
    </section>
  </div>;
}

function Constellation({ agents, active, onSelect }: { agents: Agent[]; active: string | null; onSelect: (name: string) => void }) {
  return <div className="constellation"><div className="constellation-lines"/><div className="orbit orbit-one"/><div className="orbit orbit-two"/>
    {agentNames.map((name, i) => { const agent = agents.find((a) => a.name === name); const angle = -Math.PI / 2 + i * Math.PI * 2 / 7; const x = 50 + Math.cos(angle) * 37; const y = 50 + Math.sin(angle) * 35; const state = agent?.status ?? "running"; return <button key={name} onClick={() => onSelect(name)} className={`agent-node node-${i} ${active === name ? "selected" : ""} ${state === "veto" ? "veto" : ""}`} style={{ left: `${x}%`, top: `${y}%` }}><span className="node-orb"><img src={agentLogos[i]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%", display: "block" }}/></span><span className="node-label">{name}<small>{agent?.status === "complete" ? "ACTIVE" : state.toUpperCase()}</small></span></button>; })}
    <div className="constellation-center"><span className="center-pulse"/><Shield size={23}/><b>AEGIS</b><small>RISK CORE</small></div>
    <div className="constellation-legend"><i/> LIVE AGENT FLOW <span>·</span> 7 SYSTEMS ONLINE</div>
  </div>;
}

function CandleStrategyViz({ step, setStep, playing, setPlaying }: { step: number; setStep: (n: number) => void; playing: boolean; setPlaying: (v: boolean) => void }) {
  useEffect(() => { if (!playing) return; const timer = window.setInterval(() => setStep((step + 1) % 4), 1700); return () => window.clearInterval(timer); }, [playing, step, setStep]);
  const steps = ["M5 candle closes", "Color sets direction", "Wick sets stop", "2R target"];
  return <div className="sweep-viz"><div className="sweep-top"><div><div className="eyebrow">STRATEGY PLAYBACK</div><h3>Previous candle color <span className="live-dot"/> <span className="live-label">LIVE DEMO</span></h3></div><button className="play-btn" onClick={() => setPlaying(!playing)}>{playing ? <Pause size={14}/> : <Play size={14}/>} {playing ? "Pause" : "Play"}</button></div>
    <div className={`sweep-stage stage-${step}`}><div className="sweep-level"><span>GREEN = BUY · RED = SELL · DOJI = SKIP</span></div><div className="sweep-candles">{[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17].map((n) => <i key={n} className={`s-candle ${[3,7,10,13].includes(n) ? "up" : "down"} ${n === 13 && step === 1 ? "burst" : ""} ${n === 14 && step >= 2 ? "displace" : ""}`} style={{ height: `${18 + ((n * 17) % 41)}%` }}/>)}</div>{step >= 3 && <div className="trade-ladder"><span>TARGET <b>2R</b></span><span>ENTRY <b>CONFIRMED</b></span><span>STOP <b>PRIOR WICK</b></span></div>}</div>
    <div className="sweep-steps">{steps.map((label, i) => <button key={label} onClick={() => setStep(i)} className={step === i ? "current" : step > i ? "done" : ""}><i>{step > i ? <Check size={10}/> : i + 1}</i>{label}</button>)}</div>
  </div>;
}

function TradeHistoryPanel() {
  const [history, setHistory] = useState<TradeHistoryRow[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const query = new URLSearchParams();
  if (fromDate) query.set("from_date", fromDate);
  if (toDate) query.set("to_date", toDate);
  const queryString = query.toString();
  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/trade-history${queryString ? `?${queryString}` : ""}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? "Could not load paper trade history.");
      setHistory(result);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load paper trade history.");
    } finally {
      setLoading(false);
    }
  }, [queryString]);
  useEffect(() => { void loadHistory(); }, [loadHistory]);

  const exportHistory = async () => {
    setError("");
    try {
      const response = await fetch(`/api/trade-history.xlsx${queryString ? `?${queryString}` : ""}`);
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.detail ?? "Could not export paper trade history.");
      }
      const downloadUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = "quant-pilot-paper-trades.xlsx";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Could not export paper trade history.");
    }
  };
  const displayDate = (value: string | null) => value ? new Date(value).toLocaleString() : "—";
  const pnlClass = (value: number) => value > 0 ? "positive" : value < 0 ? "negative" : "";

  return <section className="panel lower-panel history-panel">
    <div className="panel-heading"><div><div className="eyebrow">PAPER-ONLY EXECUTION RECORD</div><h2>Trade history</h2></div><span className="tag-demo">{history.length} TRADES</span></div>
    <p className="history-disclaimer">Simulated paper trades only; this history does not represent broker orders or live-market P/L. Date filters use the entry date; open-position P/L uses synthetic replay marks.</p>
    <div className="history-toolbar">
      <label>From <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
      <label>To <input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
      <button className="button-primary" onClick={() => void exportHistory()}><Download size={14}/> Export Excel</button>
    </div>
    {error && <div className="history-error" role="alert">{error}</div>}
    {loading ? <div className="empty-state">Loading paper trade history…</div> : history.length ? <div className="history-table-wrap"><table className="history-table">
      <thead><tr>{["Opened (local)", "Closed (local)", "Instrument", "Side", "Status", "Entry", "SL", "TP1", "TP2", "Exit", "Qty", "Realized P/L", "Unrealized P/L", "Total P/L"].map((heading) => <th key={heading}>{heading}</th>)}</tr></thead>
      <tbody>{history.map((trade) => <tr key={trade.signal_id}>
        <td>{displayDate(trade.opened_at)}</td><td>{displayDate(trade.closed_at)}</td><td>{trade.instrument}</td><td>{trade.side}</td><td>{trade.status.toUpperCase()}</td>
        <td>{format(trade.entry_price)}</td><td>{format(trade.stop_loss)}</td><td>{format(trade.take_profit_1)}</td><td>{format(trade.take_profit_2)}</td>
        <td>{trade.close_price === null ? "—" : format(trade.close_price)}</td><td>{trade.quantity}</td>
        <td className={pnlClass(trade.realized_pnl)}>{format(trade.realized_pnl)}</td><td className={pnlClass(trade.unrealized_pnl)}>{format(trade.unrealized_pnl)}</td><td className={pnlClass(trade.total_pnl)}>{format(trade.total_pnl)}</td>
      </tr>)}</tbody>
    </table></div> : <div className="empty-state">No paper trades in the selected date range.</div>}
  </section>;
}

function SecondaryPagePanel({ page, account, backtest, beginner, cycle, journal, setBeginner, trades, toggleExecution, executionBusy, notificationPermission, enableDesktopNotifications, onManualOrderComplete }: {
  page: string;
  account: AccountStatus | null;
  backtest: BacktestResult | null;
  beginner: boolean;
  cycle: Cycle | null;
  journal: Journal[];
  setBeginner: (value: boolean) => void;
  trades: PaperTrade[];
  toggleExecution: () => void;
  executionBusy: boolean;
  notificationPermission: NotificationPermission | "unsupported";
  enableDesktopNotifications: () => void;
  onManualOrderComplete: () => Promise<void>;
}) {
  if (page === "history") return <TradeHistoryPanel />;
  if (page === "backtest") {
    return <section className="panel lower-panel"><div className="panel-heading"><div><div className="eyebrow">SYNTHETIC HISTORICAL REPLAY</div><h2>Backtest lab</h2></div><span className="tag-demo">{backtest?.source?.toUpperCase() ?? "PAPER ONLY"}</span></div>{backtest ? <><div className="backtest-metrics"><div><small>SETUPS FOUND</small><b>{backtest.setups_found}</b></div><div><small>AEGIS-APPROVED</small><b>{backtest.guardian_approved_setups}</b></div><div><small>CLOSED TRADES</small><b>{backtest.closed_trades}</b></div><div><small>WIN RATE</small><b>{backtest.win_rate === null ? "—" : `${format(backtest.win_rate, 1)}%`}</b></div></div><p className="tiny-note">{backtest.message}</p><p className="tiny-note">{backtest.candles} generated candles · no broker or real market history.</p></> : <div className="empty-state">Loading rule-based replay…</div>}</section>;
  }
  if (page === "journal") {
    return <section className="panel lower-panel journal-panel"><div className="panel-heading"><div><div className="eyebrow">DECISION AUDIT TRAIL</div><h2>Agent journal</h2></div><span className="tag-demo">{journal.length} ENTRIES</span></div>{journal.length ? journal.slice(0, 6).map((item) => <details className="journal-row" key={item.id}><summary><span className="decision-dot"/><b>{item.instrument}</b><span className={`decision-label ${item.decision === "PAPER_TRADE" ? "positive" : ""}`}>{item.decision.replace("_", " ")}</span><time>{new Date(item.created_at).toLocaleTimeString()}</time><ChevronDown size={13}/></summary><p>{item.reason}</p><pre>{item.trace}</pre></details>) : <div className="empty-state">No decisions recorded. Run one analysis or demo scenario to start the journal.</div>}</section>;
  }
  if (page === "settings") {
    const executionStatus = account?.execution_active
      ? `Automated AEGIS signals active · ${account.mt5.account_mode} account`
      : account?.execution_enabled && !account.execution_account_allowed
        ? "Automation remains enabled but is paused; the configured account mode is not permitted"
      : account?.mt5.connected
        ? !account.execution_account_allowed
          ? "Account mode is not permitted by the backend MT5_MODE setting"
          : !account.mt5.terminal_trade_allowed
            ? "Enable Algo Trading in the MT5 terminal to continue"
            : !account.mt5.trade_allowed
              ? "Enable trading permission for the MT5 account"
              : "Connected for account status; order entry remains disabled"
        : account?.mt5.message ?? "Checking the local MT5 terminal";
    const canEnable = Boolean(
      account?.execution_account_allowed &&
      account.mt5.trade_allowed &&
      account.mt5.terminal_trade_allowed
    );
    return <>
      <section className="panel lower-panel">
        <div className="panel-heading"><div><div className="eyebrow">ACCOUNT & GUARDRAILS</div><h2>Safety settings</h2></div><Shield size={20} className="positive"/></div>
        <div className="settings-list">
          <div><span><b>Automated MT5 strategy</b><small>{executionStatus}</small></span>
          <button
  className="small-toggle"
  onClick={toggleExecution}
  disabled={executionBusy || (!account?.execution_enabled && !canEnable)}
>
  {executionBusy
    ? "Checking…"
    : account?.execution_enabled
      ? "Disable"
      : "Enable"}
</button></div>
          <div><span><b>Desktop trade notifications</b><small>{notificationPermission === "granted" ? "Alerts are enabled for successfully placed MT5 orders" : notificationPermission === "denied" ? "Blocked by browser settings; terminal logging remains active" : notificationPermission === "unsupported" ? "This browser does not support desktop notifications" : "Permission is required; placed orders are also logged in the terminal"}</small></span>
          <button
            className="small-toggle"
            onClick={() => void enableDesktopNotifications()}
            disabled={notificationPermission !== "default"}
          >
            {notificationPermission === "granted" ? "Enabled" : notificationPermission === "denied" ? "Blocked" : notificationPermission === "unsupported" ? "Unavailable" : "Enable"}
          </button></div>
          <div><span><b>Broker account</b><small>{account?.mt5.connected ? `${account.mt5.company} · ${account.mt5.server}` : "Not connected"}</small></span><b>{account?.mt5.account_mode ?? "—"}</b></div>
          <div><span><b>Risk per MT5 trade</b><small>Calculated from broker contract value · hard maximum: 2%</small></span><b>1.0%</b></div>
          <div><span><b>Daily drawdown limit</b><small>Order entry stops at this threshold</small></span><b>4.0%</b></div>
          <div><span><b>Minimum risk/reward</b><small>AEGIS rejects signals below this ratio</small></span><b>1 : 2</b></div>
          <div><span><b>Paper ledger</b><small>Virtual equity stays separate; broker money is never added to it</small></span><b>${format(account?.initial_balance ?? 0)}</b></div>
          <div><span><b>Display mode</b><small>Choose the detail level for market insights</small></span><button className="small-toggle" onClick={() => setBeginner(!beginner)}>{beginner ? "Beginner" : "Pro"}</button></div>
        </div>
        <p className="tiny-note">Automated execution runs on the backend only after you enable it here. Live orders require MT5_MODE=live_opt_in on the worker; disabling automation leaves confirmed manual orders available when that account mode is authorized.</p>
      </section>
      <ManualTradePanel
        connected={account?.mt5.connected ?? false}
        accountMode={account?.mt5.account_mode ?? ""}
        executionAllowed={account?.execution_account_allowed ?? false}
        killed={account?.killed ?? true}
        onSubmitted={onManualOrderComplete}
      />
      <section className="panel lower-panel">
        <div className="panel-heading"><div><div className="eyebrow">BROKER ORDER AUDIT</div><h2>MT5 execution log</h2></div><span className="tag-demo">{account?.mt5_orders.length ?? 0} ORDERS</span></div>
        {account?.mt5_orders.length ? account.mt5_orders.slice(0, 8).map((order) => <div className="mt5-order-row" key={order.signal_id}>
          <div><b>{order.instrument} · {order.side}</b><span>{order.status.toUpperCase()} · {order.volume} lots{order.ticket ? ` · Ticket #${order.ticket}` : ""}</span></div>
          <small>{order.request ? `Entry ${format(order.request.price ?? 0)} · SL ${format(order.request.sl ?? 0)} · TP ${format(order.request.tp ?? 0)}` : order.message}</small>
          <small>{order.message}{order.retcode !== null ? ` · retcode ${order.retcode}` : ""}</small>
        </div>) : <div className="empty-state">No MT5 orders submitted. Automated and manual demo order attempts are recorded here.</div>}
      </section>
    </>;
  }
  if (page === "signals") {
    return <section className="panel lower-panel"><div className="panel-heading"><div><div className="eyebrow">PAPER POSITIONS & SETUPS</div><h2>Signal center</h2></div><span className="tag-demo">PAPER ONLY</span></div>{cycle?.candidate ? <div className="signal-card"><span className="signal-bias">{cycle.decision === "PAPER_TRADE" ? "PAPER POSITION OPENED" : cycle.decision.replace(/_/g, " ")}</span><h3>{cycle.instrument} · {cycle.candidate.strategy_name.replace(/_/g, " ")}</h3><p className="tiny-note">Analysis input: {cycle.agents.find((item) => item.name === "Scout")?.summary ?? "Source unavailable"}</p><div className="signal-prices">{[["ENTRY", cycle.candidate.trade_plan.entry_price], ["STOP LOSS", cycle.candidate.trade_plan.stop_loss], ...(cycle.candidate.trade_plan.take_profit_1 === cycle.candidate.trade_plan.take_profit_2 ? [["TARGET", cycle.candidate.trade_plan.take_profit_1]] : [["TAKE PROFIT 1", cycle.candidate.trade_plan.take_profit_1], ["TAKE PROFIT 2", cycle.candidate.trade_plan.take_profit_2]])].map(([label, price]) => <div key={String(label)}><small>{label}</small><b>{format(Number(price))}</b></div>)}</div><p className="tiny-note">At 1R, close half and move SL to entry (breakeven); target {format(cycle.candidate.trade_plan.risk_reward_ratio)}R on the remaining half.</p><p>{cycle.candidate.reasoning}</p></div> : <div className="empty-state">No current signal. Use Run Demo Scenario to analyze and, if approved, open one paper position.</div>}{trades.length ? trades.slice(0, 6).map((trade) => <div className="journal-row" key={trade.signal_id}><div className="trade-row"><b>{trade.instrument}</b><span>{trade.bias.replace(/_/g, " ")}</span><span>{trade.status === "open" ? "OPEN PAPER" : trade.close_reason ?? "CLOSED"}</span><span>Entry {format(trade.entry_price)}</span><span>Mark {format(trade.mark_price)}</span><span className={trade.unrealized_pnl > 0 ? "positive" : trade.unrealized_pnl < 0 ? "negative" : ""}>uPnL {trade.status === "open" ? `${trade.unrealized_pnl > 0 ? "+" : trade.unrealized_pnl < 0 ? "−" : ""}$${format(Math.abs(trade.unrealized_pnl))}` : "—"}</span></div></div>) : <p className="tiny-note">No paper positions yet. A signal in the journal alone is not an executed trade.</p>}</section>;
  }
  return null;
}

function App() {
  const [auth, setAuth] = useState<{ required: boolean; authenticated: boolean } | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const checkAuth = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/status");
      if (!response.ok) throw new Error("Authentication service unavailable.");
      setAuth(await response.json());
    } catch {
      setAuthError("Could not reach the trading desk. Try again shortly.");
    }
  }, []);
  useEffect(() => {
    void checkAuth();
    const timer = window.setInterval(() => void checkAuth(), 60_000);
    return () => window.clearInterval(timer);
  }, [checkAuth]);
  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? "Sign-in failed.");
      setPassword("");
      await checkAuth();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Sign-in failed.");
    }
  };
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuth((current) => current ? { ...current, authenticated: false } : current);
  };
  if (!auth) {
    return <main className="auth-screen"><div className="auth-card"><div className="auth-brand">QUANT <b>PILOT</b></div><p>{authError || "Connecting to your trading desk…"}</p><button className="button-primary" onClick={() => void checkAuth()}>Retry</button></div></main>;
  }
  if (!auth.authenticated) {
    return <main className="auth-screen"><form className="auth-card" onSubmit={(event) => void login(event)}><div className="auth-brand">QUANT <b>PILOT</b></div><h1>Sign in</h1><p>Authenticated access to your trading desk.</p><label>Username<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required/></label>{authError && <p className="auth-error" role="alert">{authError}</p>}<button className="button-primary" type="submit">Continue</button><small>Broker entry is protected by account-mode and risk checks.</small></form></main>;
  }
  return <TradingDesk onLogout={auth.required ? () => void logout() : undefined}/>;
}

function TradingDesk({ onLogout }: { onLogout?: () => void }) {
  const [page, setPage] = useState("overview"), [bars, setBars] = useState<Bar[]>([]), [cycle, setCycle] = useState<Cycle | null>(null), [agents, setAgents] = useState<Agent[]>([]), [journal, setJournal] = useState<Journal[]>([]), [trades, setTrades] = useState<PaperTrade[]>([]), [account, setAccount] = useState<AccountStatus | null>(null), [backtest, setBacktest] = useState<BacktestResult | null>(null), [activeAgent, setActiveAgent] = useState<string | null>(null), [toast, setToast] = useState(""), [killed, setKilled] = useState(false), [loading, setLoading] = useState(false), [executionBusy, setExecutionBusy] = useState(false), [step, setStep] = useState(0), [playing, setPlaying] = useState(true), [tour, setTour] = useState(!localStorage.getItem("qp-tour")), [beginner, setBeginner] = useState(true);
  const [symbol, setSymbol] = useState("XAUUSD");
  const [chartInterval, setChartInterval] = useState("5");
  const accountStatusLoading = useRef(false);
  const notifiedOrderIds = useRef(new Set<string>());
  const initialOrderListLoaded = useRef(false);
  const seenPaperTradeStates = useRef(new Map<string, string>());
  const initialPaperTradeListLoaded = useRef(false);
  const notifiedMt5ClosedCount = useRef<number | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );
  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(""), 3800); }, []);
  const notifyTrade = useCallback((title: string, description: string, tag: string) => {
    notify(`${title} · ${description}`);
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const tradeNotification = new Notification(title, { body: description, tag });
    tradeNotification.onclick = () => {
      window.focus();
      tradeNotification.close();
    };
  }, [notify]);
  const loadAccountStatus = useCallback(async (quiet = false) => {
    if (accountStatusLoading.current) return;
    accountStatusLoading.current = true;
    try {
      const response = await fetch("/api/status");
      if (!response.ok) throw new Error("Account metrics unavailable.");
      const result: AccountStatus = await response.json();
      setAccount(result);
      setKilled(result.killed);
      if (result.metrics_source === "MT5") {
        const previousClosedCount = notifiedMt5ClosedCount.current;
        if (previousClosedCount !== null && result.closed_trades > previousClosedCount) {
          const newlyClosed = result.closed_trades - previousClosedCount;
          notifyTrade(
            "MT5 trade closed",
            newlyClosed === 1
              ? "A managed demo position was closed."
              : `${newlyClosed} managed demo positions were closed.`,
            `mt5-closed-${result.closed_trades}-${Date.now()}`,
          );
        }
        notifiedMt5ClosedCount.current = result.closed_trades;
      }
      const orders = result.mt5_orders ?? [];
      if (!initialOrderListLoaded.current) {
        orders.filter((order) => order.status === "placed").forEach((order) => {
          notifiedOrderIds.current.add(order.signal_id);
        });
        initialOrderListLoaded.current = true;
      } else {
        orders.filter((order) => order.status === "placed").forEach((order) => {
          if (notifiedOrderIds.current.has(order.signal_id)) return;
          notifiedOrderIds.current.add(order.signal_id);
          const description = `${order.instrument} ${order.side} · ${order.volume} lots${order.ticket ? ` · Ticket #${order.ticket}` : ""}`;
          notifyTrade("MT5 trade taken", description, `mt5-open-${order.signal_id}`);
        });
      }
    } catch {
      if (!quiet) notify("Account metrics unavailable. Check the local API and MT5 connection.");
    } finally {
      accountStatusLoading.current = false;
    }
  }, [notify, notifyTrade]);
  const loadData = useCallback(async (quiet = false) => {
    try {
      const [candleResponse, journalResponse, tradesResponse] = await Promise.all([fetch(`/api/candles/${symbol}`), fetch("/api/journal"), fetch("/api/trades")]);
      if (candleResponse.ok) setBars(await candleResponse.json());
      if (journalResponse.ok) setJournal(await journalResponse.json());
      if (tradesResponse.ok) {
        const incomingTrades: PaperTrade[] = await tradesResponse.json();
        if (!initialPaperTradeListLoaded.current) {
          incomingTrades.forEach((trade) => seenPaperTradeStates.current.set(trade.signal_id, trade.status));
          initialPaperTradeListLoaded.current = true;
        } else {
          incomingTrades.forEach((trade) => {
            const previousStatus = seenPaperTradeStates.current.get(trade.signal_id);
            const description = `${trade.instrument} ${trade.bias.replace(/_/g, " ")} · quantity ${format(trade.quantity)}`;
            if (previousStatus === undefined) {
              notifyTrade("Paper trade taken", description, `paper-open-${trade.signal_id}`);
              if (trade.status === "closed") {
                notifyTrade(
                  "Paper trade closed",
                  `${trade.instrument} · ${trade.close_reason ?? "position closed"}`,
                  `paper-closed-${trade.signal_id}`,
                );
              }
            } else if (previousStatus === "open" && trade.status === "closed") {
              notifyTrade(
                "Paper trade closed",
                `${trade.instrument} · ${trade.close_reason ?? "position closed"}`,
                `paper-closed-${trade.signal_id}`,
              );
            }
            seenPaperTradeStates.current.set(trade.signal_id, trade.status);
          });
        }
        setTrades(incomingTrades);
      }
      await loadAccountStatus(true);
    } catch { if (!quiet) notify("Market data unavailable. Check that the local API is running."); }
  }, [symbol, notify, notifyTrade, loadAccountStatus]);
  const runDemo = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/demo/${symbol}`, { method: "POST" });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail ?? "The paper replay is unavailable.");
      }
      const result: Cycle = await response.json(); setCycle(result); setAgents(result.agents);
      if (result.decision === "PAPER_TRADE") {
        const signalId = result.signal_id ?? `paper-${Date.now()}`;
        if (result.signal_id) seenPaperTradeStates.current.set(result.signal_id, "open");
        notifyTrade("Paper trade taken", `${result.instrument} · ${signalId}`, `paper-open-${signalId}`);
      }
      await loadData(true);
      if (result.decision !== "PAPER_TRADE") notify(result.reason);
    } catch (error) { notify(error instanceof Error ? error.message : "Could not reach the local API."); }
    finally { setLoading(false); }
  }, [symbol, notify, notifyTrade, loadData]);
  useEffect(() => {
    void loadData();
    const dataTimer = window.setInterval(() => void loadData(true), 5000);
    const statusTimer = window.setInterval(() => void loadAccountStatus(true), 1000);
    return () => {
      window.clearInterval(dataTimer);
      window.clearInterval(statusTimer);
    };
  }, [loadData, loadAccountStatus]);
  useEffect(() => {
    let socket: WebSocket | null = null, retry: number;
    const connect = () => { socket = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws`);
      socket.onmessage = (event) => { const message = JSON.parse(event.data) as { payload: Cycle }; setAgents(message.payload.agents); if (message.payload.instrument === symbol) setCycle((current) => current ?? message.payload); };
      socket.onclose = () => { retry = window.setTimeout(connect, 3000); }; };
    connect(); return () => { window.clearTimeout(retry); socket?.close(); };
  }, [symbol]);
  useEffect(() => {
    if (page !== "backtest") return;
    let active = true;
    const loadBacktest = async () => {
      try {
        const response = await fetch(`/api/backtest/${symbol}`);
        if (!response.ok) throw new Error("Backtest data is unavailable.");
        const result: BacktestResult = await response.json();
        if (active) setBacktest(result);
      } catch {
        if (active) notify("Backtest data is unavailable.");
      }
    };
    void loadBacktest();
    return () => { active = false; };
  }, [page, symbol, notify]);
  useEffect(() => { const listener = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setPage(page === "settings" ? "overview" : "settings"); } }; window.addEventListener("keydown", listener); return () => window.removeEventListener("keydown", listener); }, [page]);
  const currentPrice = bars[bars.length - 1]?.close ?? 0;
  const activeInfo = agents.find((agent) => agent.name === activeAgent);
  const closedTrades = account?.closed_trades ?? 0;
  const brokerMetrics = account?.metrics_source === "MT5";
  const metricsUnavailable = account?.metrics_source === "MT5_UNAVAILABLE";
  const guardianApproved = cycle?.agents.find((agent) => agent.name === "AEGIS")?.data.approved === true;
  const strategyRisk = cycle?.agents.find((agent) => agent.name === "AEGIS")?.data.risk_percent;
  const qualityChecks = [
    { label: "Previous candle color confirmed", valid: Boolean(cycle?.candidate) },
    { label: "Previous wick stop set", valid: Boolean(cycle?.candidate && cycle.candidate.trade_plan.stop_loss === cycle.candidate.strategy_details.stop_price) },
    { label: "Risk limited to 1% max", valid: typeof strategyRisk === "number" && strategyRisk > 0 && strategyRisk <= 1 },
    { label: "Session context checked", valid: Boolean(cycle?.agents.find((agent) => agent.name === "AEGIS")?.data.session_allowed) },
    { label: "Risk / reward ≥ 1:2", valid: Boolean(cycle?.candidate && cycle.candidate.trade_plan.risk_reward_ratio >= 2) },
    { label: "AEGIS guardian approval", valid: guardianApproved },
  ];
  const connectedBroker = account?.mt5.connected === true;
  const mt5Title = account?.mt5.connected
    ? `MT5 ${account.mt5.account_mode} · CONNECTED`
    : account
      ? "MT5 NOT CONNECTED"
      : "CHECKING MT5 CONNECTION";
  const kpis = [
    { label: brokerMetrics || metricsUnavailable ? "TODAY'S MT5 P/L" : "TODAY'S PAPER P/L", value: metricsUnavailable ? "—" : account ? `${account.daily_pnl > 0 ? "+" : account.daily_pnl < 0 ? "−" : ""}$${format(Math.abs(account.daily_pnl))}` : "—", change: metricsUnavailable ? account?.metrics_error ?? "MT5 metrics unavailable" : account ? `${account.closed_trades} closed · ${account.open_trades} open` : "No trade results", icon: ArrowUpRight, tone: metricsUnavailable || account?.daily_pnl === undefined ? "cyan" : account.daily_pnl > 0 ? "green" : account.daily_pnl < 0 ? "rose" : "cyan" },
    { label: "WIN RATE", value: metricsUnavailable ? "—" : account ? `${account.win_rate === null ? "0.0" : format(account.win_rate, 1)}%` : "—", change: metricsUnavailable ? account?.metrics_error ?? "MT5 metrics unavailable" : `${closedTrades} closed ${brokerMetrics ? "MT5" : "paper"} trades`, icon: Target, tone: "violet" },
    { label: "OPEN RISK", value: killed ? "HALTED" : metricsUnavailable ? "—" : account ? `${format(account.open_risk_pct)}%` : "—", change: killed ? "Kill switch active" : metricsUnavailable ? account?.metrics_error ?? "MT5 metrics unavailable" : account ? `$${format(account.open_risk)} at risk · ${brokerMetrics ? `MT5 ${account.mt5.account_mode.toLowerCase()}` : "paper only"}` : "Guardian protected", icon: Shield, tone: killed ? "rose" : "amber" },
  ];
  const closeTour = () => { localStorage.setItem("qp-tour", "done"); setTour(false); };
  const enableDesktopNotifications = async () => {
    if (typeof Notification === "undefined") {
      setNotificationPermission("unsupported");
      notify("This browser does not support desktop notifications; trade attempts remain in the terminal log.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      notify(
        permission === "granted"
          ? "Desktop trade notifications enabled."
          : "Desktop notifications were not allowed; placed orders remain in the terminal log.",
      );
    } catch {
      notify("Could not request desktop notification permission.");
    }
  };
  const toggleKill = async () => { try { const response = await fetch("/api/kill", { method: "POST" }); const result = await response.json(); setKilled(result.killed); await loadData(true); notify(result.message); } catch { notify("Unable to reach the safety controller."); } };
  const toggleExecution = useCallback(async () => {
    setExecutionBusy(true);
    try {
      const response = await fetch("/api/execution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !account?.execution_enabled }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? "Unable to change MT5 execution mode.");
      await loadData(true);
      notify(result.message);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to change MT5 execution mode.");
    } finally {
      setExecutionBusy(false);
    }
  }, [account?.execution_enabled, loadData, notify]);
  const switchPage = (target: string) => setPage(target);

  return <div className="app-shell"><div className="ambient ambient-a"/><div className="ambient ambient-b"/>
    <header className="topbar"><Logo/><div className="top-center"><span className="market-pulse"><i/> {account?.market_data_source === "MT5" ? "MT5 DEMO FEED" : "SYNTHETIC FEED"}</span><span className="top-divider"/><span className="utc-clock">{new Date().toLocaleTimeString("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", timeZoneName: "short" })}</span><span className="session-tag">UTC SESSION CONTEXT</span></div><div className="top-right">{onLogout ? <button className="profile-button" aria-label="Sign out" title="Sign out" onClick={onLogout}><LogOut size={14}/></button> : <button className="profile-button" aria-label="Settings" title="Settings" onClick={() => setPage("settings")}><Settings2 size={14}/></button>}</div></header>
    <div className="demo-banner"><span><span className="banner-pulse"/> {account?.execution_active ? `MT5 ${account.mt5.account_mode} AUTO` : "PAPER MODE"}</span><p>{account?.killed ? "Kill switch active · all new broker orders blocked" : account?.execution_active ? `Backend AEGIS orders active on the MT5 ${account.mt5.account_mode} account · manual orders require separate confirmation` : account?.execution_enabled ? "Automation is enabled but paused until the configured MT5 account is available and authorized" : connectedBroker ? `MT5 ${account.mt5.account_mode} connected · auto strategy disabled; confirmed manual orders are available when authorized in Settings` : "MT5 not connected · synthetic candles · no broker orders"}</p><button onClick={() => setPage("settings")}>Configure <ArrowUpRight size={12}/></button></div>
    <div className="workspace"><aside className="sidebar"><div className="side-label">MISSION CONTROL</div><nav>{navItems.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => void switchPage(id)} className={`nav-item ${page === id ? "active" : ""}`}><Icon size={16}/><span>{label}</span>{id === "signals" && <i className="nav-count">{account?.open_trades ?? 0}</i>}</button>)}</nav><div className="side-bottom"><div className="sidebar-health"><span className="health-icon"><Radio size={14}/></span><div><b>System nominal</b><small>7 agents operational</small></div><span className="online-dot"/></div><div className="sidebar-shortcut"><Command size={12}/> <span>COMMAND</span><kbd>⌘ K</kbd></div></div></aside>
    <main className="main-content"><div className="page-heading"><div><div className="breadcrumb">MISSION CONTROL <span>/</span> {page.toUpperCase()}</div><h1>{page === "overview" ? "Trading desk" : navItems.find((item) => item.id === page)?.label}</h1><p className="heading-sub">Gold and Bitcoin market analysis · configured MT5 account.</p></div><div className="heading-actions"><div className="symbol-switch" aria-label="Select trading instrument">{["XAUUSD", "BTCUSD"].map((instrument) => <button key={instrument} className={symbol === instrument ? "selected" : ""} type="button" aria-pressed={symbol === instrument} onClick={() => { setSymbol(instrument); setCycle(null); }}>{instrument}</button>)}</div><button className="button-primary" onClick={() => void runDemo()} disabled={loading || account?.execution_enabled}><Zap size={14}/>{loading ? "Analyzing…" : account?.execution_enabled ? "MT5 auto active" : "Run paper replay"}</button></div></div>
    <section className="kpi-grid">
      <article className={`kpi-card mt5-kpi-card ${connectedBroker ? "is-connected" : ""}`} role="status" aria-live="polite">
        <div className="mt5-kpi-heading"><span className="mt5-kpi-dot"/><b>{mt5Title}</b></div>
        {account?.mt5.connected && account.mt5.balance !== null && account.mt5.equity !== null
          ? <div className="mt5-values mt5-kpi-values"><div><small>MT5 BALANCE</small><b>{account.mt5.currency} {format(account.mt5.balance)}</b></div></div>
          : <div className="mt5-safety-note">Broker balance unavailable</div>}
      </article>
      {kpis.map(({ label, value, change, icon: Icon, tone }) => <article key={label} className="kpi-card"><div className={`kpi-icon ${tone}`}><Icon size={16}/></div><div className="kpi-label">{label}</div><div className={`kpi-value ${tone === "green" ? "positive" : tone === "rose" ? "negative" : ""}`}>{value}</div><div className="kpi-foot"><span>{change}</span></div></article>)}
    </section>
    {page === "overview" || page === "chart" ? <div className="primary-grid"><section className="panel chart-panel"><div className="panel-heading"><div><div className="eyebrow">LIVE MARKET CHART · READ-ONLY FEED</div><h2>Market structure</h2></div><div className="range-pills">{chartIntervals.map(({ label, value }) => <button key={value} className={chartInterval === value ? "chosen" : ""} onClick={() => setChartInterval(value)}>{label}</button>)}</div></div><LiveCharts instrument={symbol} interval={chartInterval}/><div className="chart-footer"><span><i className="legend-dot gold"/> {symbol}</span><span className="chart-updated"><Radio size={11}/> Read-only live feed · updated every second</span></div></section>
    <section className="panel constellation-panel"><div className="panel-heading"><div><div className="eyebrow">AUTONOMOUS RESEARCH TEAM</div><h2>Agent constellation</h2></div><span className="agent-count"><i/> 7 ONLINE</span></div><Constellation agents={agents} active={activeAgent} onSelect={setActiveAgent}/>{activeInfo && <div className="agent-detail"><b>{activeInfo.name}</b><span>{activeInfo.summary}</span><button onClick={() => setActiveAgent(null)}>×</button></div>}<div className="agent-flow"><span>SCOUT</span><i/><span>CARTOGRAPHER</span><i/><span>HUNTER</span><i/><span>ANALYST</span><i/><span>AEGIS</span></div></section></div> : null}
    <div className="lower-grid"><SecondaryPagePanel page={page} account={account} backtest={backtest} beginner={beginner} cycle={cycle} journal={journal} setBeginner={setBeginner} trades={trades} toggleExecution={() => void toggleExecution()} executionBusy={executionBusy} notificationPermission={notificationPermission} enableDesktopNotifications={() => void enableDesktopNotifications()} onManualOrderComplete={() => loadData(true)}/>
    {page !== "overview" && page !== "chart" && page !== "backtest" && page !== "journal" && page !== "settings" && page !== "signals" && page !== "history" ? <section className="panel lower-panel"><div className="panel-heading"><div><div className="eyebrow">PATTERN RECOGNITION</div><h2>M5 candle strategy replay</h2></div><span className="tag-demo">RULE-BASED</span></div><CandleStrategyViz step={step} setStep={setStep} playing={playing} setPlaying={setPlaying}/></section> : page === "overview" ? <section className="panel lower-panel"><div className="panel-heading"><div><div className="eyebrow">PATTERN RECOGNITION</div><h2>M5 candle strategy replay</h2></div><span className="tag-demo">RULE-BASED</span></div><CandleStrategyViz step={step} setStep={setStep} playing={playing} setPlaying={setPlaying}/></section> : null}
    {page === "overview" ? <section className="panel why-panel"><div className="why-left"><div className="eyebrow">SIGNAL QUALITY</div><h2>{cycle?.candidate ? "Why this setup?" : "Why no trade?"}</h2><p>{cycle?.candidate?.reasoning ?? "No confirmed setup is available yet. Checks remain unapproved until the agents produce evidence."}</p>{cycle?.candidate && <p className="tiny-note">Analysis input: {cycle.agents.find((item) => item.name === "Scout")?.summary ?? "Source unavailable"}</p>}<div className="check-list">{qualityChecks.map(({ label, valid }) => <span key={label}><i className={valid ? "checked" : ""}>{valid && <Check size={10}/>}</i>{label}</span>)}</div></div><div className="why-right"><div className="confidence-ring"><div><b>{cycle?.candidate?.confidence_score ?? "—"}</b><small>{cycle?.candidate ? "/ 10" : ""}</small></div></div><span>RULE-GATE SCORE · NOT PROBABILITY</span><button className="text-button" onClick={() => void switchPage("signals")}>Inspect signal <ArrowUpRight size={13}/></button></div></section> : null}
    </div>
    <footer><Logo small/><span>Educational use only. Not financial advice. Trading involves risk of loss.</span><span>© 2026 SUMEDHHKUMAR.ai</span></footer>
    </main></div>
    <div className="kill-control"><div className={`guardian-shield ${killed ? "cracked" : ""}`}><Shield size={15}/></div><div className="kill-copy"><b>AEGIS GUARDIAN</b><small>{killed ? "ORDER ENTRY HALTED" : "ALL SYSTEMS PROTECTED"}</small></div><button className={`kill-button ${killed ? "halted" : ""}`} onClick={() => void toggleKill()}><span/>{killed ? "RESUME" : "KILL SWITCH"}</button></div>
    <div className="mobile-dock">{navItems.slice(0, 5).map(({ id, label, icon: Icon }) => <button key={id} onClick={() => void switchPage(id)} className={page === id ? "active" : ""}><Icon size={17}/><span>{label}</span></button>)}</div>
    <AnimatePresence>{toast && <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="toast"><Sparkles size={15}/>{toast}<button onClick={() => setToast("")}>×</button></motion.div>}</AnimatePresence>
    <AnimatePresence>{tour && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.div className="welcome-modal" initial={{ y: 18, scale: .98 }} animate={{ y: 0, scale: 1 }}><button className="modal-close" onClick={closeTour}>×</button><div className="modal-orbit"><Rocket size={24}/></div><div className="eyebrow">YOUR MISSION STARTS HERE</div><h2>Welcome to your<br/><span>trading desk.</span></h2><p>Seven focused agents. One transparent process. Your capital stays protected in demo mode.</p><div className="tour-points"><span><i>01</i> Read the last completed M5 candle</span><span><i>02</i> Follow its color and wick stop</span><span><i>03</i> Review every decision in the journal</span></div><button className="button-primary modal-launch" onClick={closeTour}><Rocket size={14}/> Launch desk</button><small className="modal-foot">DEMO MODE · NO BROKER REQUIRED</small></motion.div></motion.div>}</AnimatePresence>
    <span className="sr-only">Current {symbol} price {currentPrice ? format(currentPrice) : "loading"}</span>
  </div>;
}

export default App;

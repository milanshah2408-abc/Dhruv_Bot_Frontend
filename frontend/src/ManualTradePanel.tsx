import { useEffect, useState } from "react";

type ManualOrderResponse = {
  detail?: string;
  message?: string;
  ticket?: number;
  volume?: number;
  entry_price?: number;
  stop_loss?: number;
  take_profit?: number;
};

type ManualOrderLevels = {
  entry_price: number;
  stop_loss: number;
  take_profit: number;
  volume: number;
  risk_amount: number;
};

type ManualTradePanelProps = {
  connected: boolean;
  accountMode: string;
  executionAllowed: boolean;
  killed: boolean;
  onSubmitted: () => Promise<void> | void;
};

export function ManualTradePanel({
  connected,
  accountMode,
  executionAllowed,
  killed,
  onSubmitted,
}: ManualTradePanelProps) {
  const [instrument, setInstrument] = useState("XAUUSD");
  const [levels, setLevels] = useState<Partial<Record<"BUY" | "SELL", ManualOrderLevels>>>({});
  const [levelsError, setLevelsError] = useState<Partial<Record<"BUY" | "SELL", string>>>({});
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackIsError, setFeedbackIsError] = useState(false);

  useEffect(() => {
    if (!connected || !executionAllowed || killed) {
      setLevels({});
      setLevelsError({});
      return;
    }

    let active = true;
    let loading = false;
    async function refreshLevels() {
      if (loading) return;
      loading = true;
      try {
        const fetchSide = async (side: "BUY" | "SELL") => {
          const response = await fetch(
            `/api/manual-order-levels?instrument=${instrument}&side=${side}`,
          );
          const result = await response.json();
          if (!response.ok) throw new Error(result.detail ?? "Could not calculate live levels.");
          return result as ManualOrderLevels;
        };
        const results = await Promise.all(
          (["BUY", "SELL"] as const).map(async (side) => {
            try {
              return { side, levels: await fetchSide(side) };
            } catch (error) {
              return {
                side,
                error: error instanceof Error
                  ? error.message
                  : "Could not load live MT5 levels.",
              };
            }
          }),
        );
        if (active) {
          const nextLevels: Partial<Record<"BUY" | "SELL", ManualOrderLevels>> = {};
          const nextErrors: Partial<Record<"BUY" | "SELL", string>> = {};
          for (const result of results) {
            if ("levels" in result) nextLevels[result.side] = result.levels;
            else nextErrors[result.side] = result.error;
          }
          setLevels(nextLevels);
          setLevelsError(nextErrors);
        }
      } catch (error) {
        if (active) {
          setLevels({});
          const message = error instanceof Error
            ? error.message
            : "Could not load live MT5 levels.";
          setLevelsError({ BUY: message, SELL: message });
        }
      } finally {
        loading = false;
      }
    }

    void refreshLevels();
    const timer = window.setInterval(() => void refreshLevels(), 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [instrument, connected, executionAllowed, killed]);

  const canSubmit = connected && executionAllowed && !killed && !busy;

  async function submit(side: "BUY" | "SELL") {
    const preview = levels[side];
    if (!preview) {
      setFeedback("Waiting for a valid live MT5 quote and stop/target preview.");
      setFeedbackIsError(true);
      return;
    }

    const confirmed = window.confirm(
      `Send a ${side} market order for ${instrument} to the connected MT5 ${accountMode} account?\n\n` +
      `Current entry: ${preview.entry_price}\nStop loss: ${preview.stop_loss}\n` +
      `Take profit: ${preview.take_profit}\nVolume: ${preview.volume} lots\n` +
      `Stop risk: about 1% of equity · target: 2R.\n` +
      `At 1R, half exits and the stop moves to entry. Managed exits wait 2 minutes; the protective stop stays active.`
    );
    if (!confirmed) return;

    setBusy(true);
    setFeedback("");
    try {
      const response = await fetch("/api/manual-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instrument, side }),
      });
      const result: ManualOrderResponse = await response.json();
      if (!response.ok) throw new Error(result.detail ?? "MT5 rejected the manual order.");
      setFeedback(
        `${result.message ?? "Manual order placed."} ${result.volume ?? ""} lots` +
        `${result.entry_price ? ` · Entry ${result.entry_price}` : ""}` +
        `${result.stop_loss ? ` · SL ${result.stop_loss}` : ""}` +
        `${result.take_profit ? ` · TP ${result.take_profit}` : ""}.`
      );
      setFeedbackIsError(false);
      await onSubmitted();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not submit the manual order.");
      setFeedbackIsError(true);
      await onSubmitted();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel lower-panel manual-trade-panel">
      <div className="panel-heading">
        <div><div className="eyebrow">MANUAL MT5 ORDER</div><h2>Place a manual buy or sell</h2></div>
        <span className="tag-demo">
          {accountMode === "LIVE"
            ? "LIVE ACCOUNT"
            : accountMode === "DEMO"
              ? "DEMO ACCOUNT"
              : "NO ACCOUNT"}
        </span>
      </div>
      <p className="tiny-note">
        Manual orders do not require agent confirmations; you confirm each order before submission.
        XAUUSD is blocked during the 30-minute USD-news window and whenever calendar data is
        unavailable. Orders use a fixed 0.2 lot and the previous candle's direction-valid stop;
        half exits at 1R and the remainder targets 2R. Managed exits wait 2 minutes while the
        protective stop stays active. Account-mode, spread, drawdown, position, and broker checks apply.
      </p>
      <div className="manual-trade-fields">
        <label>
          Instrument
          <select value={instrument} onChange={(event) => setInstrument(event.target.value)}>
            <option value="XAUUSD">XAUUSD</option>
            <option value="BTCUSD">BTCUSD</option>
          </select>
        </label>
      </div>
      <div className="manual-level-previews">
        {(["BUY", "SELL"] as const).map((side) => {
          const preview = levels[side];
          return (
            <div className="manual-level-preview" key={side}>
              <b>{side} · {preview ? preview.volume : 0.2} LOT</b>
              {preview ? (
                <>
                  <span>Entry {preview.entry_price}</span>
                  <span>Stop loss {preview.stop_loss}</span>
                  <span>Take profit {preview.take_profit}</span>
                </>
              ) : <span>{levelsError[side] || "Loading live MT5 levels…"}</span>}
            </div>
          );
        })}
      </div>
      <div className="manual-trade-actions">
        <button type="button" className="manual-buy" disabled={!canSubmit || !levels.BUY} onClick={() => void submit("BUY")}>
          {busy ? "Submitting…" : "BUY 0.2 LOT"}
        </button>
        <button type="button" className="manual-sell" disabled={!canSubmit || !levels.SELL} onClick={() => void submit("SELL")}>
          {busy ? "Submitting…" : "SELL 0.2 LOT"}
        </button>
      </div>
      {!connected && <p className="manual-trade-message error" role="status">MT5 terminal is not connected.</p>}
      {connected && !executionAllowed && <p className="manual-trade-message error" role="status">This account is not permitted by the backend MT5_MODE setting.</p>}
      {killed && <p className="manual-trade-message error" role="status">The kill switch is active.</p>}
      {feedback && <p className={`manual-trade-message ${feedbackIsError ? "error" : "success"}`} role="status">{feedback}</p>}
    </section>
  );
}

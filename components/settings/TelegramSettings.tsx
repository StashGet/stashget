import { Send } from "lucide-react";
import { post } from "@/lib/api";
import { useEffect, useRef, useState } from "react";
import { PreferenceSwitch } from "@/components/settings/PreferenceSwitch";

type BotStatus = {
  paused?: boolean;
  temporary?: boolean;
  username?: string;
  code?: string;
  paired?: boolean;
  offline?: boolean;
};

function CopyField({ label, action, value }: {
  label: string;
  action: string;
  value: string;
}) {
  const [feedback, setFeedback] = useState("");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(""), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback("Copied.");
    } catch {
      field.current?.select();
      setFeedback("Use Copy on your device to copy the selected text.");
    }
  }

  return (
    <>
      <input
        ref={field}
        readOnly
        aria-label={label}
        value={value}
        onFocus={(event) => event.target.select()}
      />
      <button type="button" onClick={copy}>{action}</button>
      <small role="status">{feedback}</small>
    </>
  );
}

export function TelegramSettings() {
  const [status, setStatus] = useState<BotStatus>();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const connected = !!status?.username;
  useEffect(() => {
    if (busy || editing || status?.paired) return;
    const controller = new AbortController();
    let timer: number;
    async function refresh() {
      try {
        const result = await (
          await post("telegram", { action: "status" }, controller.signal)
        ).json();
        if (controller.signal.aborted) return;
        setStatus(result);
        setError("");
        if (result.code) timer = window.setTimeout(refresh, 3000);
      } catch {
        if (!controller.signal.aborted) {
          setError("Could not load Telegram settings. Retrying…");
          timer = window.setTimeout(refresh, 5000);
        }
      }
    }
    void refresh();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [busy, editing, status?.paired]);
  async function change(
    action: "connect" | "disconnect" | "storage" | "pause" | "resume",
    params?: { token?: string; temporary?: boolean },
  ) {
    setBusy(true);
    setError("");
    try {
      setStatus(await (await post("telegram", { action, ...params })).json());
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the bot.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="integrations-heading">
      <h3 id="integrations-heading">
        <Send size={17} />
        Integrations
      </h3>
      <PreferenceSwitch
        label="Telegram bot"
        description={
          connected
            ? `@${status?.username} · ${status?.paused ? "Paused" : status?.paired ? "Paired" : "Awaiting pairing"}`
            : "Download links from a private chat."
        }
        checked={(connected && !status?.paused) || editing}
        disabled={!status || busy}
        onChange={(value) => {
          if (connected) {
            void change(value ? "resume" : "pause");
            return;
          }
          setEditing(value);
          setError("");
        }}
      />
      {editing && (
        <form
          className="bot-connect"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const token = String(new FormData(form).get("token"));
            form.reset();
            void change("connect", { token });
          }}
        >
          <small>
            Create a dedicated bot with{" "}
            <a href="https://t.me/BotFather" target="_blank" rel="noreferrer">
              @BotFather
            </a>
            . Anyone with access to Stash can manage this integration.
          </small>
          <input
            type="password"
            name="token"
            autoComplete="off"
            placeholder="Bot token"
            aria-label="Bot token"
            required
            disabled={busy}
          />
          <button type="submit" className="primary" disabled={busy}>
            {busy ? "Checking…" : "Connect"}
          </button>
        </form>
      )}
      {status?.code && (
        <div className="bot-connect">
          <small>
            <a
              href={`https://t.me/${encodeURIComponent(status.username ?? "")}?start=${encodeURIComponent(status.code)}`}
              target="_blank"
              rel="noreferrer"
            >
              Open Telegram
            </a>{" "}
            and press <strong>Start</strong>, or send this command.
          </small>
          <CopyField
            key={status.code}
            label="Telegram pairing command"
            action="Copy code"
            value={`/start ${status.code}`}
          />
          <small>The code expires after 10 minutes. Keep it private.</small>
        </div>
      )}
      {status?.paired && !status.paused && (
        <PreferenceSwitch
          label="Save Telegram downloads to Library"
          description={
            status?.temporary
              ? "Files are deleted after sending, even if delivery fails."
              : "Saved in the Telegram folder. Files over 50 MB stay in the Library."
          }
          checked={!status?.temporary}
          disabled={busy}
          onChange={(save) => void change("storage", { temporary: !save })}
        />
      )}
      {status?.paused && (
        <div className="bot-connect">
          <small>Token saved. Queued downloads and replies continue.</small>
          <details className="integration-help">
            <summary>Remove bot</summary>
            <small>This deletes the saved token and pairing.</small>
            <button type="button" disabled={busy} onClick={() => void change("disconnect")}>
              Remove bot
            </button>
          </details>
        </div>
      )}
      {status?.offline && (
        <small className="bot-note">
          Telegram is unavailable. Retrying… Check that only Stash is running
          this bot.
        </small>
      )}
      {error && (
        <small className="bot-note" role="alert">
          {error}
        </small>
      )}
    </section>
  );
}

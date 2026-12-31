import { Cookie, Upload } from "lucide-react";
import { useId, useRef } from "react";
import { useStash } from "@/hooks/useStash";

export function CookieSettings({ inDialog = false }: { inDialog?: boolean }) {
  const title = useId();
  const Heading = inDialog ? "h3" : "h2";
  const { data, online, busy, updateCookies, useServerCookies } = useStash();
  const picker = useRef<HTMLInputElement>(null);
  const summary = data.cookieSummary;
  const next = summary?.next ? new Date(summary.next * 1000) : null;

  return (
    <section className={inDialog ? "cookie-settings" : "extension-panel cookie-settings"} aria-labelledby={title}>
      <Heading id={title}><Cookie size={inDialog ? 17 : 19} /> Cookies</Heading>
      <p>Import a Netscape cookies.txt file up to 4 MB for authenticated media downloads.
        Only use a server you trust. Other users of this server can use the imported session.</p>
      <div role="status">
        {!online ? "Waiting for server…" : !data.cookies ? "No cookies imported" : (
          <>
            <strong>{useServerCookies ? "Enabled" : "Saved but disabled"}</strong>
            {summary ? (
              <>
                <p>{summary.total} imported · {summary.expired} expired · {summary.session} without a fixed expiry</p>
                {summary.expired === summary.total && <p>All cookies have expired. Import a fresh file.</p>}
                {next && Number.isFinite(next.getTime()) && <p>Next expiration on {next.toLocaleString()}</p>}
              </>
            ) : <p>Expiration information unavailable</p>}
          </>
        )}
      </div>
      <input hidden ref={picker} type="file" accept=".txt,text/plain" aria-label="Cookies file"
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void updateCookies(file);
        }} />
      <div className="cookie-buttons">
        <button className="primary" disabled={busy || !online} onClick={() => picker.current?.click()}>
          <Upload size={16} /> {data.cookies ? "Replace cookies" : "Import cookies"}
        </button>
        {data.cookies && (
          <button disabled={busy || !online} onClick={() => void updateCookies()}>Clear cookies</button>
        )}
      </div>
    </section>
  );
}

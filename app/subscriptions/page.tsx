"use client";

import { useStash } from "@/hooks/useStash";
import { BatchActions } from "@/components/downloads/BatchActions";
import { Icon } from "@/components/ui/Icon";
import { SubscriptionEditor } from "@/components/subscriptions/SubscriptionEditor";
import { useBatch } from "@/hooks/useBatch";

export default function SubscriptionsPage() {
  const { data, query, search, batchProps, busy, online, act } = useStash();
  const { ask } = batchProps;
  const feedBatch = useBatch();
  const term = query.trim().toLowerCase();
  const feeds = (data.subscriptions ?? []).filter(feed => feed.Title.toLowerCase().includes(term));
  return (
    <section aria-label="Subscriptions" className="list">
      <BatchActions
        {...batchProps}
        scope="Subscriptions"
        rows={feeds}
        batch={feedBatch}
      />
      {!feeds.length && (
        <div className="card empty">
          <Icon name="subscriptions" />
          <h2>
            {term ? "No matching subscriptions" : "No subscriptions yet"}
          </h2>
          {term ? (
            <button onClick={() => search("")}>Clear search</button>
          ) : (
            <p>
              Add a playlist and choose Subscribe in Advanced options to
              queue new videos automatically.
            </p>
          )}
        </div>
      )}
      {feeds.map((f) => (
        <article key={f.ID} className="card subscription">
          {feedBatch.toggle(f.ID, f.Title)}
          <strong title={f.Title}>{f.Title}</strong>
          <span>{f.Status}</span>
          <small>
            {f.Disabled
              ? "Checks paused"
              : f.Next > 0
                ? "Next check " + new Date(f.Next * 1000).toLocaleString()
                : "Checking now…"}
          </small>
          <div className="actions">
            <button
              disabled={busy || !online || !f.Next || f.Disabled}
              onClick={() => act("checkSubscription", { ID: f.ID })}
            >
              Check now
            </button>
            <SubscriptionEditor feed={f} disabled={busy || !online} />
            <button
              disabled={busy || !online}
              onClick={async () => {
                if (
                  await ask(
                    "Unsubscribe?",
                    "Stop checking " +
                      f.Title +
                      " for new videos? Queued downloads and saved files will stay.",
                    "Unsubscribe",
                  )
                )
                  await act("unsubscribe", { ID: f.ID });
              }}
            >
              Unsubscribe
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}

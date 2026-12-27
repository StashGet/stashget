const actions = {
  add: "/api/queue?action=add",
  pause: "/api/queue?action=pause",
  resume: "/api/queue?action=resume",
  cancel: "/api/queue?action=cancel",
  retry: "/api/queue?action=retry",
  clear: "/api/queue?action=clear",
  pauseAll: "/api/queue?action=pause-all",
  resumeAll: "/api/queue?action=resume-all",
  cancelAll: "/api/queue?action=cancel-all",
  urls: "/api/queue?action=urls",
  inspect: "/api/downloads?action=inspect",
  playlist: "/api/downloads?action=playlist",
  rename: "/api/library?action=rename",
  subscribe: "/api/subscriptions?action=create",
  unsubscribe: "/api/subscriptions?action=remove",
  updateSubscription: "/api/subscriptions?action=update",
  checkSubscription: "/api/subscriptions?action=check",
  uploadCookies: "/api/settings?action=upload-cookies",
  removeCookies: "/api/settings?action=remove-cookies",
  telegram: "/api/integrations?action=telegram",
} as const;

export type Action = keyof typeof actions | "deleteFile";
export const queueEvents = "/api/queue?compact=1";

export function fileURL(id: string, save = false) {
  return "/api/library?action=file&id=" + encodeURIComponent(id) + (save ? "&save" : "");
}

export function coverURL(id: string) {
  return "/api/library?action=cover&id=" + encodeURIComponent(id);
}

export function previewURL(id: string, index: number) {
  return "/api/downloads?id=" + encodeURIComponent(id) + "&index=" + index;
}

export async function post(
  action: Action,
  body: object = {},
  signal?: AbortSignal,
) {
  let path: string;
  if (action === "deleteFile") {
    if (!("ID" in body) || typeof body.ID !== "string") throw Error("Missing file ID");
    path = fileURL(body.ID);
  } else {
    path = actions[action];
  }
  const file = body instanceof File;
  const res = await fetch(path, {
    method: "POST",
    headers: {
      "X-Stash": "1",
      "Content-Type": file ? "text/plain" : "application/json",
    },
    body: file ? body : JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw Error((await res.text()).trim() || "Request failed.");
  return res;
}

export async function postBatch(action: Action, targets: { ID: string; desktop?: boolean }[]) {
  const failed = new Set<string>();
  const remaining = targets.values();
  let reason = "";
  async function worker() {
    for (const { ID, desktop } of remaining) {
      try {
        if (desktop) {
          if (!window.stashDesktop || !(action === "pause" || action === "resume" ||
              action === "cancel" || action === "retry" || action === "clear")) {
            throw Error("Unavailable file action");
          }
          await window.stashDesktop.downloadAction(action === "clear" ? "forget" : action, ID);
        } else {
          await post(action, { ID });
        }
      } catch (error) {
        failed.add(ID);
        reason ||= (error as Error).message;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, targets.length) }, worker));
  return { failed, reason };
}

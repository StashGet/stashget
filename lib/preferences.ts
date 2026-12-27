export const views = ["Queue", "Library", "Subscriptions"] as const;
export type View = (typeof views)[number];
export const routes: Record<View, string> = {
  Queue: "/",
  Library: "/library",
  Subscriptions: "/subscriptions",
};

export const preferenceKey = "stash:preferences:/";
export function readPreferences() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(preferenceKey) ?? "null");
  } catch {
    /* Private browsing can disable storage. */
  }
  return {
    systemTheme: saved?.systemTheme === true,
    light: saved?.light === true,
    landscape: saved?.landscape !== false,
    advanced: saved?.advanced === true,
    autoStart: saved?.autoStart !== false,
  };
}

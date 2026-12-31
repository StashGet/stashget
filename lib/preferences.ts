export const views = ["Home", "Downloads", "Subscriptions", "Extensions"] as const;
export type View = (typeof views)[number];
export const routes: Record<View, string> = {
  Home: "/",
  Downloads: "/downloads",
  Extensions: "/extensions",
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
    extensionEnabled: saved?.extensionEnabled !== false,
    extensionDirect: saved?.extensionDirect === true,
    sidebarOpen: saved?.sidebarOpen !== false,
    systemTheme: saved?.systemTheme === true,
    light: saved?.light === true,
    landscape: saved?.landscape !== false,
    advanced: saved?.advanced === true,
    autoStart: saved?.autoStart !== false,
  };
}

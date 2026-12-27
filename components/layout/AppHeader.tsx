import { Moon, Settings, Sun } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { views } from "@/lib/preferences";

type View = (typeof views)[number];

type AppHeaderProps = {
  view: View;
  fileCount: number;
  activeCount: number;
  light: boolean;
  onViewChange: (view: View) => void;
  onToggleTheme: () => void;
  onSettings: () => void;
};

export function AppHeader({
  view, fileCount, activeCount, light, onViewChange, onToggleTheme, onSettings,
}: AppHeaderProps) {
  const themeLabel = light ? "Switch to dark mode" : "Switch to light mode";
  return (
    <header className={window.stashDesktop?.mac ? "mac-titlebar" : undefined}>
      <div className="wrap top">
        <h1>
          <img src="/favicon.svg" alt="" />
          Stash
        </h1>
        <nav aria-label="Downloads">
          {views.map((name) => (
            <button
              key={name}
              aria-pressed={name === view}
              onClick={() => onViewChange(name)}
            >
              <Icon
                name={
                  name === "Library"
                    ? "folder"
                    : name === "Queue"
                      ? "queue"
                      : "subscriptions"
                }
              />
              {name}
              {name !== "Subscriptions" && (
                <b>
                  {name === "Library" ? fileCount : activeCount}
                </b>
              )}
            </button>
          ))}
        </nav>
        <div className="nav-tools">
          <button
            title={themeLabel}
            aria-label={themeLabel}
            onClick={onToggleTheme}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          <button
            title="Settings"
            aria-label="Settings"
            aria-haspopup="dialog"
            onClick={onSettings}
          >
            <Settings />
          </button>
        </div>
      </div>
    </header>
  );
}

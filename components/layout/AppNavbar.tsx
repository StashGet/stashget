import { Menu, Moon, PanelLeftClose, PanelLeftOpen, Settings, Sun } from "lucide-react";

type NavbarProps = {
  children?: React.ReactNode;
  onOpenDrawer: () => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  light: boolean;
  onToggleTheme: () => void;
  onSettings: () => void;
};

export function AppNavbar({ children, onOpenDrawer, sidebarOpen, onToggleSidebar, light, onToggleTheme, onSettings }: NavbarProps) {
  const sidebarLabel = sidebarOpen ? "Hide sidebar" : "Show sidebar";
  const themeLabel = light ? "Switch to dark mode" : "Switch to light mode";
  return (
    <header className="app-navbar">
      <strong className="navbar-brand">Stashget</strong>
      <button className="drawer-toggle" aria-label="Open navigation" aria-haspopup="dialog" onClick={onOpenDrawer}>
        <Menu size={19} />
      </button>
      <button className="sidebar-toggle" title={sidebarLabel} aria-label={sidebarLabel}
        aria-controls="app-sidebar" aria-expanded={sidebarOpen} onClick={onToggleSidebar}>
        {sidebarOpen ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
      </button>
      {children}
      <div className="navbar-tools">
        <button title={themeLabel} aria-label={themeLabel} onClick={onToggleTheme}>
          {light ? <Moon size={19} /> : <Sun size={19} />}
        </button>
        <span aria-hidden="true" />
        <button title="Settings" aria-label="Settings" aria-haspopup="dialog" onClick={onSettings}>
          <Settings size={19} />
        </button>
      </div>
    </header>
  );
}

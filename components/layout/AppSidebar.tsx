import { type RefObject, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { views, type View } from "@/lib/preferences";

type SidebarProps = {
  drawer: RefObject<HTMLDialogElement | null>;
  open: boolean;
  view: View;
  activeCount: number;
  onViewChange: (view: View) => void;
};

const icons = { Home: "home", Downloads: "download", Subscriptions: "subscriptions", Extensions: "extensions" } as const;
const mobileQuery = "(max-width: 599px)";

function subscribeToViewport(change: () => void) {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

function isMobile() {
  return window.matchMedia(mobileQuery).matches;
}

export function AppSidebar({
  drawer, open, view, activeCount, onViewChange,
}: SidebarProps) {
  const mobile = useSyncExternalStore(subscribeToViewport, isMobile);

  const content = (
    <div className="sidebar-content">
      {mobile && (
        <button className="drawer-close" aria-label="Close navigation" onClick={() => drawer.current?.close()}>
          <X />
        </button>
      )}
      <nav aria-label="Main navigation">
        {views.map(name => {
          const count = name === "Downloads" && activeCount ? activeCount : null;
          return (
            <button key={name} title={name} aria-pressed={name === view}
              onClick={() => { drawer.current?.close(); onViewChange(name); }}>
              <Icon name={icons[name]} />
              <span>{name}</span>
              {count !== null && <b>{count}</b>}
            </button>
          );
        })}
      </nav>
    </div>
  );

  if (!mobile) {
    return <aside id="app-sidebar" inert={!open} className={window.stashDesktop?.mac ? "sidebar mac-sidebar" : "sidebar"}>{content}</aside>;
  }
  return (
    <dialog ref={drawer} className="sidebar drawer" aria-label="Navigation"
      onClick={event => { if (event.target === event.currentTarget) drawer.current?.close(); }}>
      {content}
    </dialog>
  );
}

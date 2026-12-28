import { useState, useEffect } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import Icon, { type IconName } from "../components/Icon";
import BrandMark from "../components/BrandMark";
import Sheet from "../components/Sheet";
import FeedbackSheet from "../components/FeedbackSheet";
import OnboardingTour from "../components/OnboardingTour";
import GuidedTour from "../components/GuidedTour";
import PullToRefresh from "./PullToRefresh";
import { Avatar, PageErrorBoundary } from "./ui";
import { useAuth } from "../lib/auth";
import { useLocalStorage } from "../lib/storage";
import { useOnline } from "../lib/online";
import { ONBOARDING_EVENT, hasOnboarded } from "../lib/onboarding";
import { GUIDED_TOUR_EVENT } from "../lib/guided-tour";

type NavItem = {
  to: string;
  label: string;
  short: string;
  icon: IconName;
  end?: boolean;
};

const primary: NavItem[] = [
  { to: "/app", label: "My Day", short: "Today", icon: "sun", end: true },
  { to: "/app/tasks", label: "Tasks", short: "Tasks", icon: "check" },
  { to: "/app/inbox", label: "AI Inbox", short: "Inbox", icon: "inbox" },
  { to: "/app/notes", label: "Notes", short: "Notes", icon: "note" },
];

const secondary: NavItem[] = [
  {
    to: "/app/calendar",
    label: "Calendar",
    short: "Calendar",
    icon: "calendar",
  },
  { to: "/app/people", label: "People", short: "People", icon: "users" },
  { to: "/app/insights", label: "Insights", short: "Insights", icon: "chart" },
  { to: "/app/billing", label: "Plan & credits", short: "Plan", icon: "spark" },
  { to: "/app/data", label: "Import & export", short: "Data", icon: "transfer" },
  {
    to: "/app/settings",
    label: "Settings",
    short: "Settings",
    icon: "settings",
  },
];

function MobileTab({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        `flex select-none flex-col items-center gap-1 pb-2 pt-1.5 text-[10px] font-medium transition-colors ${
          isActive ? "text-ember" : "text-muted"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`grid h-7 w-12 max-w-full place-items-center rounded-full transition-colors ${
              isActive ? "bg-ember-soft" : ""
            }`}
          >
            <Icon name={item.icon} className="size-4.75" />
          </span>
          {item.short}
        </>
      )}
    </NavLink>
  );
}

export default function AppLayout() {
  const [moreOpen, setMoreOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [guidedOpen, setGuidedOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useLocalStorage<boolean>(
    "buddie.sidebar.collapsed",
    false,
  );
  const { user, logout, refresh } = useAuth();
  const online = useOnline();
  const navigate = useNavigate();
  const location = useLocation();

  // First-run walkthrough: show once for new users, and let Settings (or any
  // other caller) reopen it with the `buddie:onboarding` event.
  useEffect(() => {
    if (!hasOnboarded()) setTourOpen(true);
    function onOpen() {
      setTourOpen(true);
    }
    window.addEventListener(ONBOARDING_EVENT, onOpen);
    return () => window.removeEventListener(ONBOARDING_EVENT, onOpen);
  }, []);

  // Guided tour: navigates through the sections and points at the controls.
  // Opened from Settings (or anywhere) with the `buddie:guided-tour` event.
  useEffect(() => {
    function onOpen() {
      setGuidedOpen(true);
    }
    window.addEventListener(GUIDED_TOUR_EVENT, onOpen);
    return () => window.removeEventListener(GUIDED_TOUR_EVENT, onOpen);
  }, []);

  async function handleRefresh() {
    await Promise.allSettled([
      refresh(),
      new Promise((resolve) => setTimeout(resolve, 450)),
    ]);
    // Remount the page so its hooks re-read the server and local caches.
    setRefreshKey((key) => key + 1);
  }

  const onSecondary = secondary.some((item) =>
    location.pathname.startsWith(item.to),
  );

  async function handleSignOut() {
    await logout();
    setMoreOpen(false);
    navigate("/login");
  }

  return (
    <div className="min-h-dvh bg-paper">
      {!online && (
        <div className="sticky top-0 z-60 border-b border-warn-line bg-warn-soft px-4 py-2 text-center text-[12px] font-medium text-warn">
          <span className="inline-flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-warn" />
            You're offline. Changes will sync when you're back online.
          </span>
        </div>
      )}
      {/* Mobile top bar */}
      <header
        className={`sticky ${online ? "top-0" : "top-9.25"} z-40 border-b border-line/70 bg-paper px-4 pb-2.5 pt-[max(env(safe-area-inset-top),12px)] lg:hidden`}
      >
        <div className="flex items-center justify-between">
          <Link to="/app" className="flex items-center gap-2">
            <BrandMark size={28} />
            <span className="text-[15px] font-semibold tracking-tight">
              Buddie
            </span>
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              aria-label="Help & feedback"
              title="Help & feedback"
              className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-cream hover:text-ink active:scale-95"
            >
              <Icon name="help" className="size-4.5" />
            </button>
            <Link
              to="/app/settings"
              aria-label="Your profile"
              className="active:scale-95"
            >
              <Avatar name={user?.name ?? null} src={user?.avatarUrl} size={30} />
            </Link>
          </div>
        </div>
      </header>

      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden border-r border-line bg-paper/95 py-5 backdrop-blur-sm transition-[width,padding] duration-300 lg:flex ${
          sidebarCollapsed ? "w-19 px-3" : "w-62 px-4"
        }`}
      >
        <div
          className={`flex shrink-0 items-center ${sidebarCollapsed ? "justify-center" : "justify-between px-2"}`}
        >
          <Link to="/app" className="flex items-center gap-2.5">
            <BrandMark size={32} />
            {!sidebarCollapsed && (
              <span className="text-[17px] font-semibold tracking-tight">
                Buddie
              </span>
            )}
          </Link>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-cream hover:text-ink"
            >
              <Icon name="chevron" className="size-4 rotate-180" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expand sidebar"
            className="mx-auto mt-3 grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-cream hover:text-ink"
          >
            <Icon name="chevron" className="size-4" />
          </button>
        )}

        <Link
          to="/app/inbox"
          title={sidebarCollapsed ? "Capture" : undefined}
          className={`mt-6 flex items-center justify-center gap-2 rounded-full bg-ember text-[13px] font-semibold text-paper transition-colors hover:bg-ember-deep ${
            sidebarCollapsed ? "mx-auto size-10" : "px-4 py-2.5"
          }`}
        >
          <Icon name="plus" className="size-4" />
          {!sidebarCollapsed && "Capture"}
        </Link>

        <nav
          aria-label="Main navigation"
          className="mt-6 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain pr-1"
        >
          {[...primary, ...secondary].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={sidebarCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl text-[13.5px] font-medium transition-colors ${
                  sidebarCollapsed ? "justify-center px-0 py-2.5" : "px-3 py-2"
                } ${isActive ? "bg-ink text-paper" : "text-ink/70 hover:bg-cream hover:text-ink"}`
              }
            >
              <Icon name={item.icon} className="size-4.5 shrink-0" />
              {!sidebarCollapsed && item.label}
            </NavLink>
          ))}
        </nav>

        <div className={`mt-auto shrink-0 pt-3 ${sidebarCollapsed ? "flex flex-col items-center gap-2" : "space-y-2"}`}>
          {sidebarCollapsed ? (
            <>
              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                aria-label="Help & feedback"
                title="Help & feedback"
                className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-cream hover:text-ink"
              >
                <Icon name="help" className="size-4" />
              </button>
              <Link
                to="/app/settings"
                aria-label="Your profile"
                className="active:scale-95"
              >
                <Avatar
                  name={user?.name ?? null}
                  src={user?.avatarUrl}
                  size={32}
                />
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-cream hover:text-ink"
                aria-label="Sign out"
              >
                <Icon name="logout" className="size-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-ink/70 transition-colors hover:bg-cream hover:text-ink"
              >
                <Icon name="help" className="size-4.5 shrink-0" />
                Help &amp; feedback
              </button>
              <div className="flex items-center gap-2.5 rounded-xl border border-line bg-paper p-2.5">
                <Avatar
                  name={user?.name ?? null}
                  src={user?.avatarUrl}
                  size={32}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold">
                    {user?.name ?? "You"}
                  </p>
                  <p className="truncate text-[11px] text-muted">{user?.email}</p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="grid size-7 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-cream hover:text-ink"
                  aria-label="Sign out"
                >
                  <Icon name="logout" className="size-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </aside>

      <main
        className={`transition-[padding] duration-300 ${sidebarCollapsed ? "lg:pl-19" : "lg:pl-62"}`}
      >
        <div className="mx-auto w-full max-w-4xl px-4 pb-28 pt-5 md:px-8 md:pt-8 lg:pb-16">
          <PullToRefresh onRefresh={handleRefresh}>
            <div
              key={`${location.pathname}-${refreshKey}`}
              className="animate-page"
            >
              <PageErrorBoundary>
                <Outlet />
              </PageErrorBoundary>
            </div>
          </PullToRefresh>
        </div>
      </main>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-paper/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-5">
          {primary.map((item) => (
            <MobileTab key={item.to} item={item} />
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex select-none flex-col items-center gap-1 pb-2 pt-1.5 text-[10px] font-medium transition-colors ${
              onSecondary || moreOpen ? "text-ember" : "text-muted"
            }`}
          >
            <span
              className={`grid h-7 w-12 place-items-center rounded-full ${onSecondary ? "bg-ember-soft" : ""}`}
            >
              <Icon name="more" className="size-4.75" />
            </span>
            More
          </button>
        </div>
      </nav>

      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More"
        description="Everything else, one tap away."
      >
        <div className="grid grid-cols-2 gap-2.5">
          {secondary.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMoreOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-2xl border p-3.5 text-[13.5px] font-medium transition-colors active:scale-[0.98] ${
                  isActive
                    ? "border-ember/30 bg-ember-soft text-ember-deep"
                    : "border-line bg-white text-ink"
                }`
              }
            >
              <span className="grid size-8 place-items-center rounded-xl bg-paper">
                <Icon name={item.icon} className="size-4" />
              </span>
              {item.label}
            </NavLink>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setMoreOpen(false);
            setConfirmSignOut(true);
          }}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-line bg-white px-4 py-3.5 text-[13.5px] font-medium text-muted transition-colors active:scale-[0.99] hover:text-ink"
        >
          <Icon name="logout" className="size-4" />
          Sign out
        </button>

        <button
          type="button"
          onClick={() => {
            setMoreOpen(false);
            setFeedbackOpen(true);
          }}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl border border-line bg-white px-4 py-3.5 text-[13.5px] font-medium text-muted transition-colors active:scale-[0.99] hover:text-ink"
        >
          <Icon name="help" className="size-4" />
          Help &amp; feedback
        </button>

        <p className="mt-5 text-center text-[11px] text-muted/70">
          Buddie · Your personal operating system
        </p>
      </Sheet>

      <FeedbackSheet open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      <OnboardingTour open={tourOpen} onClose={() => setTourOpen(false)} />

      <GuidedTour open={guidedOpen} onClose={() => setGuidedOpen(false)} />

      <Sheet
        open={confirmSignOut}
        onClose={() => setConfirmSignOut(false)}
        title="Sign out?"
        description="You'll need to sign in again on this device."
      >
        <div className="rounded-xl border border-line bg-white px-4 py-3">
          <p className="text-[13.5px] font-semibold">
            {user?.name ?? "Signed in account"}
          </p>
          <p className="mt-0.5 text-[12px] text-muted">
            {user?.email ?? "Your Buddie account"}
          </p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setConfirmSignOut(false)}
            className="rounded-full border border-line bg-white px-4 py-3 text-[13.5px] font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmSignOut(false);
              void handleSignOut();
            }}
            className="rounded-full bg-ink px-4 py-3 text-[13.5px] font-semibold text-paper"
          >
            Sign out
          </button>
        </div>
      </Sheet>
    </div>
  );
}

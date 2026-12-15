import Sidebar from "../../components/Sidebar";
import Topbar from "../../components/Topbar";
import GlobalStatusBar from "../../components/GlobalStatusBar";
import BottomNav from "../../components/BottomNav";
import { ErrorBoundary } from "../../components/ErrorBoundary";

/*
 * Layout 5 lớp:
 *  Topbar (breadcrumb, search, notification, user)
 *  → Sidebar + Main Workspace (PageHeader + Content)
 *  → GlobalStatusBar (system health)
 *  → BottomNav (mobile only)
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar />
        <main id="main-content" className="flex-1 p-4 sm:p-6 pb-20 md:pb-6 bg-[var(--surface-2)]" role="main">
          <ErrorBoundary>{children}</ErrorBoundary>
        </main>
        <GlobalStatusBar />
      </div>
      <BottomNav />
    </div>
  );
}

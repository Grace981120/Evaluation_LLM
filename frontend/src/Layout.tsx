import { Link, Outlet, useLocation } from "react-router-dom";
import { Beaker, BookOpen, FlaskConical, LayoutDashboard, Sparkles } from "lucide-react";

const nav: { to: string; label: string; Icon: typeof LayoutDashboard; matchPrefix?: boolean }[] = [
  { to: "/", label: "数据看板", Icon: LayoutDashboard },
  { to: "/courses", label: "课程", Icon: BookOpen, matchPrefix: true },
  { to: "/dimensions", label: "提示词", Icon: Sparkles },
  { to: "/eval", label: "评测", Icon: FlaskConical, matchPrefix: true },
];

/**
 * 应用壳：左侧圆角图标导航 + 右侧大圆角主内容区。
 */
export function Layout() {
  const loc = useLocation();
  return (
    <div className="flex min-h-screen gap-4 p-4 pb-8 md:gap-5 md:p-6">
      <aside
        className="flex w-[4.25rem] shrink-0 flex-col items-center gap-2 rounded-[2rem] border border-white/60 bg-white/55 py-6 shadow-[0_8px_40px_rgba(15,23,42,0.06)] backdrop-blur-xl"
        aria-label="主导航"
      >
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-400 to-violet-400 text-white shadow-lg shadow-indigo-300/40">
          <Beaker className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        </div>
        <nav className="flex flex-col gap-2">
          {nav.map(({ to, label, Icon, matchPrefix }) => {
            const active =
              to === "/"
                ? loc.pathname === "/"
                : matchPrefix
                  ? loc.pathname === to || loc.pathname.startsWith(`${to}/`)
                  : loc.pathname === to || loc.pathname.startsWith(`${to}/`);
            return (
              <Link
                key={to}
                to={to}
                title={label}
                className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-all ${
                  active
                    ? "bg-slate-800 text-white shadow-md shadow-slate-800/15"
                    : "text-slate-400 hover:bg-white/80 hover:text-slate-600"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                <span className="sr-only">{label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="glass-panel min-h-[calc(100vh-2rem)] flex-1 overflow-hidden md:min-h-[calc(100vh-3rem)]">
        <main className="h-full overflow-auto px-5 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

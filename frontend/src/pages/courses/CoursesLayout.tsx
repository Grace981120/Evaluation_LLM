import { NavLink, Outlet, useLocation } from "react-router-dom";
import { PageHeader } from "../../components/PageShell";

/**
 * 课程模块布局：子导航 + 子路由出口。
 */
export function CoursesLayout() {
  const loc = useLocation();
  const onLesson = /\/courses\/lessons\/\d+/.test(loc.pathname);

  const tabClass = (isActive: boolean) =>
    `rounded-full px-4 py-2 text-sm font-medium transition-colors ${
      isActive
        ? "bg-slate-800 text-white shadow-md shadow-slate-800/15"
        : "text-slate-500 hover:bg-white/80 hover:text-slate-700"
    }`;

  return (
    <div className={onLesson ? "" : "space-y-8"}>
      {!onLesson ? (
        <>
          <PageHeader
            title="课程"
            actions={
              <nav className="flex flex-wrap gap-2" aria-label="课程子导航">
                <NavLink to="/courses" end className={({ isActive }) => tabClass(isActive)}>
                  课程列表
                </NavLink>
                <NavLink to="/courses/import" className={({ isActive }) => tabClass(isActive)}>
                  数据导入
                </NavLink>
              </nav>
            }
          />
          <Outlet />
        </>
      ) : (
        <Outlet />
      )}
    </div>
  );
}

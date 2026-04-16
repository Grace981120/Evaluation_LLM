import type { ReactNode } from "react";

type PageHeaderProps = {
  /** 页面主标题 */
  title: string;
  /** 标题下方说明 */
  subtitle?: string;
  /** 右侧工具区（按钮组等） */
  actions?: ReactNode;
};

/**
 * 与数据看板一致的页头：粗标题、muted 副标题、可选右侧操作区。
 */
export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-800">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

type SectionTitleProps = {
  /** 区块标题 */
  title: string;
  /** 区块说明 */
  description?: string;
  className?: string;
};

/**
 * glass-panel 内分区标题，与看板图表区样式一致。
 */
export function SectionTitle({ title, description, className = "" }: SectionTitleProps) {
  return (
    <div className={className}>
      <h2 className="text-lg font-semibold text-slate-800">{title}</h2>
      {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
    </div>
  );
}

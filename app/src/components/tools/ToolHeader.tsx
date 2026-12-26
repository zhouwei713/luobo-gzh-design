import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, Compass, Gamepad2, MonitorPlay, ScanLine } from 'lucide-react';
import './toolHeader.css';

export type ActiveToolId = 'video' | 'poses' | 'huchuan' | 'ai-sites' | 'relax';

interface ToolHeaderProps {
  activeTool: ActiveToolId;
  actions?: ReactNode;
}

const TOOL_TABS: Array<{ id: ActiveToolId; to: string; label: string; icon: ReactNode }> = [
  { id: 'video', to: '/video-compare', label: '视频对比', icon: <MonitorPlay size={14} /> },
  { id: 'poses', to: '/poses', label: '姿势参考库', icon: <ScanLine size={14} /> },
  { id: 'huchuan', to: '/huchuan', label: '跨端互传', icon: <ArrowLeftRight size={14} /> },
];

const EXPLORE_TABS: Array<{ id: ActiveToolId; to: string; label: string; icon: ReactNode }> = [
  { id: 'ai-sites', to: '/ai-sites', label: 'AI 网站', icon: <Compass size={14} /> },
  { id: 'relax', to: '/relax', label: '轻松一刻', icon: <Gamepad2 size={14} /> },
];

export function ToolHeader({ activeTool, actions }: ToolHeaderProps) {
  const isExplore = activeTool === 'ai-sites' || activeTool === 'relax';
  const tabs = isExplore ? EXPLORE_TABS : TOOL_TABS;
  const sectionLabel = isExplore ? '探索与休闲' : '更多工具';

  return (
    <header className="tool-header">
      <div className="tool-header-inner">
        <div className="tool-header-left">
          <Link to="/" className="tool-header-back" aria-label="返回工作台">
            <ArrowLeft size={15} />
            <span>工作台</span>
          </Link>
          <span className="tool-header-divider" aria-hidden="true" />
          <span className="tool-header-section">{sectionLabel}</span>
        </div>

        <nav className="tool-header-nav" aria-label={`${sectionLabel}切换`}>
          {tabs.map((tab) => {
            const isActive = tab.id === activeTool;
            return (
              <Link
                key={tab.id}
                to={tab.to}
                className={`tool-header-tab${isActive ? ' is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="tool-header-right">{actions}</div>
      </div>
    </header>
  );
}

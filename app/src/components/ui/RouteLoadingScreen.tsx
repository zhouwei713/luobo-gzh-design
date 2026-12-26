import { PenTool } from 'lucide-react';
import './route-loading.css';

interface RouteLoadingScreenProps {
  title: string;
  subtitle?: string;
}

export function RouteLoadingScreen({
  title,
  subtitle = '正在准备页面资源，马上就好',
}: RouteLoadingScreenProps) {
  return (
    <div className="route-loading-screen" role="status" aria-live="polite" aria-busy="true">
      <div className="route-loading-topbar" aria-hidden="true">
        <div className="route-loading-topbar-left">
          <span className="route-loading-dot-brand">
            <PenTool size={14} />
          </span>
          <span className="route-loading-skel-pill" />
        </div>
        <div className="route-loading-topbar-right">
          <span className="route-loading-skel-chip" />
          <span className="route-loading-skel-chip is-short" />
        </div>
      </div>

      <div className="route-loading-stage">
        <div className="route-loading-card">
          <div className="route-loading-orb" aria-hidden="true">
            <span className="route-loading-ring" />
            <span className="route-loading-badge">
              <PenTool size={20} />
            </span>
          </div>

          <p className="route-loading-eyebrow">CREATOR WORKSPACE</p>
          <h2 className="route-loading-title">{title}</h2>
          <p className="route-loading-subtitle">{subtitle}</p>

          <div className="route-loading-progress" aria-hidden="true">
            <span className="route-loading-progress-bar" />
          </div>
        </div>
      </div>
    </div>
  );
}

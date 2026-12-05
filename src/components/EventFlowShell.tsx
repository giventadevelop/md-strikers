import type { ReactNode } from 'react';
import { PublicRibbonMedia } from '@/components/fc-united/PublicRibbonMedia';

/**
 * Wraps the ticket, checkout, registration and donation pages under /events/[id]/*
 * in the same navy ribbon as /events and the other inner pages. `.mh-flow-page`
 * re-skins the page body with the home-page design tokens (see src/styles/public-flow.css).
 */
export default function EventFlowShell({ title, kicker, children }: { title: string; kicker?: string; children: ReactNode }) {
  return (
    <div className="mh-flow-page">
      <div className="md-ev-hero md-ribbon-host" aria-label={title}>
        <PublicRibbonMedia />
        <div className="md-ev-wrap">
          <p className="md-ev-kicker"><span />{kicker ?? 'Events'}</p>
          <h1>{title}</h1>
        </div>
      </div>
      {children}
    </div>
  );
}

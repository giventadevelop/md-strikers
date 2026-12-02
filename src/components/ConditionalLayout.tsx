'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { isFcUnitedStandaloneRoute } from '@/lib/fcUnitedRoutes';
import { fcPublicShell } from '@/components/fc-united/fcUnitedFonts';

interface ConditionalLayoutProps {
  children: React.ReactNode;
  header: React.ReactNode;
  footer: React.ReactNode;
}

/**
 * Club standalone routes supply their own header/footer.
 * All other public pages get the MD Strikers shell (FcUnitedHeader/Footer).
 */
export default function ConditionalLayout({ children, header, footer }: ConditionalLayoutProps) {
  const pathname = usePathname();
  const hideGlobalChrome = pathname != null && isFcUnitedStandaloneRoute(pathname);

  const column = 'flex w-full min-h-dvh flex-1 flex-col';

  if (hideGlobalChrome) {
    return <div className={column}>{children}</div>;
  }

  return (
    <div className={cn(fcPublicShell, column)}>
      {header}
      <div className="flex min-h-0 flex-1 flex-col">
        {children}
      </div>
      {footer}
    </div>
  );
}

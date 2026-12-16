'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { mdIconBtn } from '@/components/fc-united/pitchUi';

const ICON_SVG = 'h-[1.125rem] w-[1.125rem] shrink-0';

function resolveShareUrl(url: string): string {
  if (!url) return '';
  if (typeof window === 'undefined') return url;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/')) return `${window.location.origin}${url}`;
  return url;
}

export function ShareButton({
  url,
  title,
  text,
  className = mdIconBtn.share,
  label = 'Share',
  children,
  insideLink = false,
}: {
  url: string;
  title?: string;
  text?: string;
  className?: string;
  label?: string;
  children?: React.ReactNode;
  /** Set when rendered inside another link (e.g. a card <Link>): renders a <button> to avoid nested <a>. */
  insideLink?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState<'idle' | 'copied' | 'shared'>('idle');
  const [canNativeShare, setCanNativeShare] = useState(false);
  const [href, setHref] = useState(url);
  const [mounted, setMounted] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const anchorRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    setCanNativeShare(
      typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    );
    setHref(resolveShareUrl(url));
  }, [url]);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) {
      setMenuPos(null);
      return;
    }
    const rect = anchorRef.current.getBoundingClientRect();
    const menuWidth = 200;
    const left = Math.min(
      Math.max(8, rect.right - menuWidth),
      window.innerWidth - menuWidth - 8,
    );
    setMenuPos({
      top: rect.bottom + 8,
      left,
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onReposition = () => {
      if (!anchorRef.current) return;
      const rect = anchorRef.current.getBoundingClientRect();
      const menuWidth = 200;
      const left = Math.min(
        Math.max(8, rect.right - menuWidth),
        window.innerWidth - menuWidth - 8,
      );
      setMenuPos({ top: rect.bottom + 8, left });
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open]);

  const closeSoon = (next: 'copied' | 'shared') => {
    setFeedback(next);
    setOpen(false);
    window.setTimeout(() => setFeedback('idle'), 2000);
  };

  const handleNativeShare = async () => {
    const shareUrl = resolveShareUrl(url);
    if (!shareUrl) return;
    try {
      await navigator.share({
        title: title || document.title,
        text: text || title || '',
        url: shareUrl,
      });
      closeSoon('shared');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.error('[ShareButton] Native share failed:', error);
    }
  };

  const handleCopyLink = async () => {
    const shareUrl = resolveShareUrl(url);
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      closeSoon('copied');
    } catch (error) {
      console.error('[ShareButton] Failed to copy share URL:', error);
    }
  };

  const handleOpenInNewTab = () => {
    const shareUrl = resolveShareUrl(url);
    if (!shareUrl) return;
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
    setOpen(false);
  };

  const handleLinkedIn = () => {
    const shareUrl = resolveShareUrl(url);
    if (!shareUrl) return;
    const linkedInUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
    window.open(linkedInUrl, '_blank', 'noopener,noreferrer');
    setOpen(false);
  };

  const displayLabel =
    feedback === 'copied' ? 'Copied' : feedback === 'shared' ? 'Shared' : label;

  const shareHref = href || url || '#';

  const menu =
    open && mounted && menuPos
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Share options"
            className="z-[200] min-w-[12.5rem] overflow-hidden rounded-xl border border-[rgba(16,74,145,0.18)] bg-white py-1 shadow-xl"
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
            }}
          >
            {canNativeShare && (
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-[#071b38] hover:bg-[#eaf3fc]"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void handleNativeShare();
                }}
              >
                Share…
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-[#071b38] hover:bg-[#eaf3fc]"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handleOpenInNewTab();
              }}
            >
              Open link in new tab
            </button>
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-[#071b38] hover:bg-[#eaf3fc]"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void handleCopyLink();
              }}
            >
              Copy link
            </button>
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-[#071b38] hover:bg-[#eaf3fc]"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handleLinkedIn();
              }}
            >
              Share on LinkedIn
            </button>
          </div>,
          document.body,
        )
      : null;

  const Root = insideLink ? 'button' : 'a';

  return (
    <>
      {/* Root is <a> so the browser context menu includes "Open link in new tab";
          inside another link it must be a <button> (an <a> cannot contain an <a>). */}
      <Root
        ref={anchorRef as React.Ref<HTMLAnchorElement & HTMLButtonElement>}
        {...(insideLink ? { type: 'button' as const } : { href: shareHref })}
        onClick={(event: React.MouseEvent) => {
          // Allow Ctrl/Cmd/Shift/Alt or non-primary clicks for native open-in-new-tab
          if (
            !insideLink &&
            (event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.button !== 0)
          ) {
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          'share-btn-labeled inline-flex items-center justify-center gap-1.5 whitespace-nowrap no-underline',
          className,
        )}
        title={displayLabel}
        aria-label={displayLabel}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {children ?? (
          <>
            {feedback === 'copied' || feedback === 'shared' ? (
              <svg className={ICON_SVG} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className={ICON_SVG} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
                />
              </svg>
            )}
            <span className="share-btn-label">{displayLabel}</span>
          </>
        )}
      </Root>
      {menu}
    </>
  );
}

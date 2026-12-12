import React, { useState } from 'react';
import { Share2, Check, Copy } from 'lucide-react';

interface ShareButtonProps {
  title: string;
  text?: string;
  url?: string;
  variant?: 'badge' | 'button' | 'icon';
  className?: string;
  showText?: boolean;
}

export function ShareButton({
  title,
  text,
  url,
  variant = 'icon',
  className = '',
  showText = true
}: ShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const shareUrl = url || window.location.href;

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: text || title,
          url: shareUrl
        });
        return;
      } catch (err) {
        // User cancelled or share failed, fallback to clipboard
      }
    }

    // Fallback: Copy to clipboard
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch (err) {
      console.error('Failed to copy share link:', err);
    }
  };

  if (variant === 'badge') {
    return (
      <button
        onClick={handleShare}
        type="button"
        title="Share this food truck"
        aria-label="Share this food truck"
        className={`p-2 rounded-full backdrop-blur-md transition-all duration-200 z-10 cursor-pointer shadow-md bg-slate-900/60 text-white/90 hover:bg-slate-900 hover:text-white hover:scale-110 border border-white/20 ${className}`}
      >
        {copied ? (
          <Check className="w-4 h-4 text-emerald-400 font-bold animate-in zoom-in-75" />
        ) : (
          <Share2 className="w-4 h-4" />
        )}
      </button>
    );
  }

  if (variant === 'button') {
    return (
      <button
        onClick={handleShare}
        type="button"
        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all duration-200 cursor-pointer border ${
          copied
            ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
            : 'bg-white text-slate-700 hover:text-indigo-600 hover:bg-indigo-50/50 border-slate-200 hover:border-indigo-200'
        } ${className}`}
      >
        {copied ? (
          <>
            <Check className="w-4 h-4 text-emerald-600 animate-in zoom-in-75" />
            <span>Link Copied!</span>
          </>
        ) : (
          <>
            <Share2 className="w-4 h-4 text-indigo-500" />
            {showText && <span>Share Truck</span>}
          </>
        )}
      </button>
    );
  }

  // Icon variant
  return (
    <button
      onClick={handleShare}
      type="button"
      title={copied ? "Link Copied!" : "Share link"}
      aria-label="Share link"
      className={`p-2 rounded-xl border transition-all duration-200 cursor-pointer ${
        copied
          ? 'bg-emerald-50 border-emerald-300 text-emerald-600'
          : 'bg-white border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50/50'
      } ${className}`}
    >
      {copied ? (
        <Check className="w-4 h-4 text-emerald-600 animate-in zoom-in-75" />
      ) : (
        <Share2 className="w-4 h-4" />
      )}
    </button>
  );
}

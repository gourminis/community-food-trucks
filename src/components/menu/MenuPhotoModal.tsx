import { useState, useEffect, useRef } from 'react';
import { 
  X, 
  ZoomIn, 
  ZoomOut, 
  RotateCcw, 
  ExternalLink, 
  Maximize2, 
  Minimize2, 
  Move
} from 'lucide-react';

interface MenuPhotoModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string;
  truckName: string;
  title?: string;
  subtitle?: string;
}

export function MenuPhotoModal({ 
  isOpen, 
  onClose, 
  imageUrl, 
  truckName,
  title,
  subtitle
}: MenuPhotoModalProps) {
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  // Reset zoom & pan when opening
  useEffect(() => {
    if (isOpen) {
      setScale(1);
      setPosition({ x: 0, y: 0 });
      // Prevent body scroll
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        zoomIn();
      } else if (e.key === '-' || e.key === '_') {
        zoomOut();
      } else if (e.key === '0') {
        resetZoom();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, scale]);

  if (!isOpen) return null;

  const zoomIn = () => {
    setScale(prev => Math.min(prev + 0.35, 3.5));
  };

  const zoomOut = () => {
    setScale(prev => {
      const next = Math.max(prev - 0.35, 0.7);
      if (next <= 1) {
        setPosition({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const resetZoom = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale > 1) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging && scale > 1) {
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      zoomIn();
    } else {
      zoomOut();
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-200"
      onMouseUp={handleMouseUp}
    >
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-3 bg-slate-900/80 border-b border-slate-800 text-white z-10">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-indigo-600 rounded-lg">
            <ZoomIn className="h-4 w-4 text-white" />
          </div>
          <div>
            <h3 className="font-bold text-sm sm:text-base leading-tight">
              {title || `${truckName} — Full Board Menu`}
            </h3>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              {subtitle || 'Use mouse wheel, zoom buttons, or drag to inspect image in high detail'}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* Zoom Controls Pill */}
          <div className="flex items-center bg-slate-800/90 rounded-xl p-1 border border-slate-700">
            <button
              onClick={zoomOut}
              disabled={scale <= 0.7}
              title="Zoom Out (-)"
              className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-300 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
            >
              <ZoomOut className="h-4 w-4" />
            </button>

            <button
              onClick={resetZoom}
              title="Reset Zoom (0)"
              className="px-2.5 py-1 text-xs font-mono font-semibold text-slate-200 hover:bg-slate-700 rounded-lg transition-colors"
            >
              {Math.round(scale * 100)}%
            </button>

            <button
              onClick={zoomIn}
              disabled={scale >= 3.5}
              title="Zoom In (+)"
              className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-300 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            <div className="w-px h-4 bg-slate-700 mx-1" />

            <button
              onClick={resetZoom}
              title="Fit to Screen"
              className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Open Original / New Tab */}
          <a
            href={imageUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open high-res original in new tab"
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition-colors hidden sm:inline-flex"
          >
            <ExternalLink className="h-4 w-4" />
          </a>

          {/* Close Modal Button */}
          <button
            onClick={onClose}
            title="Close viewer (Esc)"
            className="p-2 bg-rose-600/90 hover:bg-rose-600 text-white rounded-xl shadow-xs transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Interactive Stage */}
      <div 
        ref={containerRef}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        className={`flex-1 overflow-hidden relative flex items-center justify-center select-none ${
          scale > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
        }`}
      >
        <div 
          className="relative max-w-full max-h-full transition-transform duration-75 ease-out flex items-center justify-center p-4"
          style={{
            transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
            transformOrigin: 'center center',
          }}
        >
          <img
            src={imageUrl}
            alt={`${truckName} Full Menu`}
            className="max-w-[90vw] max-h-[82vh] object-contain rounded-lg shadow-2xl pointer-events-none select-none"
            referrerPolicy="no-referrer"
            style={{
              imageRendering: 'auto',
            }}
          />
        </div>

        {/* Pan Hint Badge when zoomed */}
        {scale > 1 && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-900/80 backdrop-blur-xs border border-slate-700/80 text-slate-300 text-xs px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-md pointer-events-none">
            <Move className="h-3.5 w-3.5 text-indigo-400" />
            <span>Click & drag to explore menu details</span>
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="px-4 py-2 bg-slate-900/90 border-t border-slate-800/80 text-center text-xs text-slate-400 flex items-center justify-between">
        <span className="text-[11px] text-slate-500">
          Tip: Double click or scroll mouse to zoom in and out
        </span>
        <span className="text-[11px] text-slate-400">
          Press <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-[10px] text-slate-200">Esc</kbd> to exit
        </span>
      </div>
    </div>
  );
}

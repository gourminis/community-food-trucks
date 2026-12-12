import { useState, useRef, useEffect, useCallback } from 'react';
import { 
  X, 
  ZoomIn, 
  ZoomOut, 
  RotateCw, 
  Check, 
  Crop, 
  RotateCcw,
  Sparkles,
  Move
} from 'lucide-react';

interface ImageCropperModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageSrc: string;
  onCropComplete: (croppedBase64: string) => void;
  initialAspectRatio?: number | null; // e.g., 16/9, 1, 4/3, or null for free/original
  title?: string;
  circular?: boolean;
}

export function ImageCropperModal({
  isOpen,
  onClose,
  imageSrc,
  onCropComplete,
  initialAspectRatio = 16 / 9,
  title = 'Crop & Frame Image',
  circular = false,
}: ImageCropperModalProps) {
  const [aspectRatio, setAspectRatio] = useState<number | null>(initialAspectRatio);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [viewportSize, setViewportSize] = useState({ width: 500, height: 350 });

  // Update viewport size on mount and resize
  useEffect(() => {
    if (!isOpen) return;

    function updateSize() {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setViewportSize({
          width: rect.width || 500,
          height: rect.height || 350,
        });
      }
    }

    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [isOpen]);

  // Load image to determine natural dimensions
  useEffect(() => {
    if (!isOpen || !imageSrc) return;

    setImageLoaded(false);
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
    setAspectRatio(initialAspectRatio);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = imageSrc;
    img.onload = () => {
      imageRef.current = img;
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
      setImageLoaded(true);
    };
  }, [isOpen, imageSrc, initialAspectRatio]);

  // Calculate the crop box dimensions based on container and aspect ratio
  const getCropBoxSize = useCallback(() => {
    const pad = 32;
    const maxW = Math.max(viewportSize.width - pad * 2, 100);
    const maxH = Math.max(viewportSize.height - pad * 2, 100);

    const targetRatio = aspectRatio || (naturalSize.width > 0 && naturalSize.height > 0 
      ? naturalSize.width / naturalSize.height 
      : 16 / 9);

    let w = maxW;
    let h = w / targetRatio;

    if (h > maxH) {
      h = maxH;
      w = h * targetRatio;
    }

    return { width: Math.round(w), height: Math.round(h) };
  }, [viewportSize, aspectRatio, naturalSize]);

  const cropBox = getCropBoxSize();

  // Mouse & Touch Pan Handling
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      const touch = e.touches[0];
      setDragStart({ x: touch.clientX - pan.x, y: touch.clientY - pan.y });
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || e.touches.length !== 1) return;
    const touch = e.touches[0];
    setPan({
      x: touch.clientX - dragStart.x,
      y: touch.clientY - dragStart.y,
    });
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      setZoom(prev => Math.min(prev + 0.1, 3.5));
    } else {
      setZoom(prev => Math.max(prev - 0.1, 0.7));
    }
  };

  const handleRotate = () => {
    setRotation(prev => (prev + 90) % 360);
  };

  const handleReset = () => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  };

  // Perform Final Crop
  const handleApplyCrop = () => {
    if (!imageRef.current || !imageLoaded) return;

    const img = imageRef.current;
    const outputCanvas = document.createElement('canvas');
    const ctx = outputCanvas.getContext('2d');
    if (!ctx) return;

    // Determine high resolution target size
    const targetRatio = cropBox.width / cropBox.height;
    let outW = 1600;
    if (targetRatio < 1) {
      outW = 1200;
    } else if (targetRatio === 1) {
      outW = 1200;
    }
    const outH = Math.round(outW / targetRatio);

    outputCanvas.width = outW;
    outputCanvas.height = outH;

    // Fill background (neutral transparent or black for clean output)
    ctx.fillStyle = '#000000';

    // Enable high-quality image smoothing
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // The scale of image as displayed inside the cropbox:
    // Base fit scale: image fitted to cover or fit crop box at zoom = 1
    const isRotated90or270 = rotation === 90 || rotation === 270;
    const effectiveImgW = isRotated90or270 ? naturalSize.height : naturalSize.width;
    const effectiveImgH = isRotated90or270 ? naturalSize.width : naturalSize.height;

    const baseScale = Math.max(cropBox.width / effectiveImgW, cropBox.height / effectiveImgH);
    const currentDisplayScale = baseScale * zoom;

    // Scale conversion from screen viewport pixels to output canvas pixels:
    const screenToOutput = outW / cropBox.width;

    ctx.save();
    // Move to center of output canvas
    ctx.translate(outW / 2, outH / 2);

    // Apply screen pan converted to output coordinate system
    ctx.translate(pan.x * screenToOutput, pan.y * screenToOutput);

    // Apply rotation
    ctx.rotate((rotation * Math.PI) / 180);

    // Draw the image scaled
    const drawW = naturalSize.width * currentDisplayScale * screenToOutput;
    const drawH = naturalSize.height * currentDisplayScale * screenToOutput;

    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Export high-quality JPEG
    const croppedDataUrl = outputCanvas.toDataURL('image/jpeg', 0.88);
    onCropComplete(croppedDataUrl);
    onClose();
  };

  if (!isOpen) return null;

  // Calculate base display size for CSS rendering
  const isRotated90or270 = rotation === 90 || rotation === 270;
  const effectiveW = isRotated90or270 ? naturalSize.height : naturalSize.width;
  const effectiveH = isRotated90or270 ? naturalSize.width : naturalSize.height;
  const baseScale = effectiveW > 0 && effectiveH > 0
    ? Math.max(cropBox.width / effectiveW, cropBox.height / effectiveH)
    : 1;

  const displayWidth = naturalSize.width * baseScale * zoom;
  const displayHeight = naturalSize.height * baseScale * zoom;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200"
      onMouseUp={handleMouseUp}
      onTouchEnd={handleTouchEnd}
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100">
              <Crop className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 leading-snug">{title}</h3>
              <p className="text-xs text-slate-500">
                Pan, zoom, or rotate to frame your photo perfectly
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Aspect Ratio Toolbar */}
        <div className="px-5 py-2.5 bg-slate-100/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600 mr-1">Aspect Ratio:</span>
            <button
              type="button"
              onClick={() => {
                setAspectRatio(16 / 9);
                setPan({ x: 0, y: 0 });
              }}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                aspectRatio === 16 / 9
                  ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                  : 'bg-white text-slate-700 hover:bg-slate-200/80 border border-slate-200'
              }`}
            >
              16:9 Banner
            </button>
            <button
              type="button"
              onClick={() => {
                setAspectRatio(4 / 3);
                setPan({ x: 0, y: 0 });
              }}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                aspectRatio === 4 / 3
                  ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                  : 'bg-white text-slate-700 hover:bg-slate-200/80 border border-slate-200'
              }`}
            >
              4:3 Standard
            </button>
            <button
              type="button"
              onClick={() => {
                setAspectRatio(1);
                setPan({ x: 0, y: 0 });
              }}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                aspectRatio === 1
                  ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                  : 'bg-white text-slate-700 hover:bg-slate-200/80 border border-slate-200'
              }`}
            >
              1:1 Square
            </button>
            <button
              type="button"
              onClick={() => {
                setAspectRatio(null);
                setPan({ x: 0, y: 0 });
              }}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                aspectRatio === null
                  ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                  : 'bg-white text-slate-700 hover:bg-slate-200/80 border border-slate-200'
              }`}
            >
              Original Ratio
            </button>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={handleRotate}
              title="Rotate 90° Clockwise"
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors shadow-2xs"
            >
              <RotateCw className="h-3.5 w-3.5 text-indigo-600" />
              <span>Rotate</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              title="Reset Position"
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors shadow-2xs"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Cropping Viewport Stage */}
        <div 
          ref={containerRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onWheel={handleWheel}
          className={`relative flex-1 min-h-[300px] sm:min-h-[380px] bg-slate-950 flex items-center justify-center overflow-hidden select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Transforming Image */}
          {imageLoaded && (
            <div
              className="absolute pointer-events-none transition-transform duration-75 ease-out flex items-center justify-center"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg)`,
                width: `${displayWidth}px`,
                height: `${displayHeight}px`,
              }}
            >
              <img
                src={imageSrc}
                alt="Crop preview"
                className="w-full h-full object-contain pointer-events-none select-none max-w-none"
                referrerPolicy="no-referrer"
              />
            </div>
          )}

          {/* Mask / Cutout Box */}
          <div 
            className={`pointer-events-none relative z-10 border-2 border-indigo-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.72)] ${
              circular ? 'rounded-full' : 'rounded-lg'
            }`}
            style={{
              width: `${cropBox.width}px`,
              height: `${cropBox.height}px`,
            }}
          >
            {/* Rule of Thirds Guide Grid */}
            {!circular && (
              <div className="w-full h-full grid grid-cols-3 grid-rows-3 pointer-events-none opacity-40">
                <div className="border-r border-b border-white/60" />
                <div className="border-r border-b border-white/60" />
                <div className="border-b border-white/60" />
                <div className="border-r border-b border-white/60" />
                <div className="border-r border-b border-white/60" />
                <div className="border-b border-white/60" />
                <div className="border-r border-white/60" />
                <div className="border-r border-white/60" />
                <div />
              </div>
            )}

            {/* Corner Markers */}
            <div className="absolute -top-1 -left-1 w-3 h-3 border-t-2 border-l-2 border-white" />
            <div className="absolute -top-1 -right-1 w-3 h-3 border-t-2 border-r-2 border-white" />
            <div className="absolute -bottom-1 -left-1 w-3 h-3 border-b-2 border-l-2 border-white" />
            <div className="absolute -bottom-1 -right-1 w-3 h-3 border-b-2 border-r-2 border-white" />
          </div>

          {/* Interactive Cue Badge */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 bg-slate-900/80 backdrop-blur-xs border border-white/15 text-slate-300 text-[11px] px-3 py-1 rounded-full flex items-center gap-1.5 pointer-events-none">
            <Move className="h-3 w-3 text-indigo-400" />
            <span>Drag image to position • Scroll or slider to zoom</span>
          </div>
        </div>

        {/* Zoom Controls & Action Footer */}
        <div className="p-4 sm:px-6 bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Zoom Slider */}
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setZoom(prev => Math.max(prev - 0.2, 0.7))}
              className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <input
              type="range"
              min="0.7"
              max="3.5"
              step="0.05"
              value={zoom}
              onChange={e => setZoom(parseFloat(e.target.value))}
              className="w-32 sm:w-44 accent-indigo-600 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setZoom(prev => Math.min(prev + 0.2, 3.5))}
              className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <span className="text-xs font-mono font-semibold text-slate-600 w-12 text-right">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          {/* Footer Action Buttons */}
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyCrop}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
            >
              <Check className="h-4 w-4" />
              <span>Apply & Save Crop</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

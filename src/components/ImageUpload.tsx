import { useState, useRef } from 'react';
import { UploadCloud, X, Image as ImageIcon, Crop, Sparkles } from 'lucide-react';
import { resizeImageFile } from '../utils/imageUtils';
import { ImageCropperModal } from './ImageCropperModal';

interface ImageUploadProps {
  value?: string;
  currentImage?: string;
  onChange?: (base64: string) => void;
  onImageChange?: (base64: string) => void;
  onClear?: () => void;
  label?: string;
  helperText?: string;
  circular?: boolean;
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  aspectRatio?: number | null; // e.g., 16/9 for banner/truck, 1 for square/logo, null for free
  enableCrop?: boolean;
}

export function ImageUpload({ 
  value: propValue, 
  currentImage,
  onChange, 
  onImageChange,
  onClear, 
  label = "Upload Image", 
  helperText,
  circular = false,
  maxWidth = 1600,
  maxHeight = 1200,
  quality = 0.88,
  aspectRatio = circular ? 1 : 16 / 9,
  enableCrop = true,
}: ImageUploadProps) {
  const value = propValue ?? currentImage;
  const handleChange = (base64: string) => {
    onChange?.(base64);
    onImageChange?.(base64);
  };
  const handleClear = () => {
    if (onClear) {
      onClear();
    } else {
      handleChange('');
    }
  };
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cropperOpen, setCropperOpen] = useState(false);
  const [imageToCrop, setImageToCrop] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file.');
      return;
    }
    
    // limit to 20MB input
    if (file.size > 20 * 1024 * 1024) {
      setError('Image must be under 20MB.');
      return;
    }

    setLoading(true);
    setError('');

    const reader = new FileReader();
    reader.onload = (e) => {
      setLoading(false);
      const rawDataUrl = e.target?.result as string;
      if (enableCrop) {
        setImageToCrop(rawDataUrl);
        setCropperOpen(true);
      } else {
        // Direct resize if crop is disabled
        resizeImageFile(file, maxWidth, maxHeight, quality)
          .then(handleChange)
          .catch(err => {
            console.error("Image resize error", err);
            setError('Failed to process image.');
          });
      }
    };
    reader.onerror = () => {
      setLoading(false);
      setError('Failed to read file.');
    };
    reader.readAsDataURL(file);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const openCropperForCurrentValue = () => {
    if (value) {
      setImageToCrop(value);
      setCropperOpen(true);
    }
  };

  return (
    <div className="w-full">
      {label && (
        <div className="flex items-center justify-between mb-2">
          <label className="block text-sm font-semibold text-slate-700">{label}</label>
          {enableCrop && (
            <span className="text-[11px] font-medium text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100 flex items-center gap-1">
              <Crop className="h-3 w-3" />
              <span>Crop Supported</span>
            </span>
          )}
        </div>
      )}
      
      {value ? (
        <div className="space-y-2">
          <div className="relative group inline-block max-w-full">
            <div className={`${
              circular 
                ? 'h-36 w-36 rounded-full' 
                : 'h-52 w-full max-w-md rounded-2xl'
            } border-2 border-slate-200 overflow-hidden bg-slate-900/5 shadow-xs flex items-center justify-center transition-all group-hover:border-indigo-400`}>
              <img 
                src={value} 
                alt="Preview" 
                className="h-full w-full object-cover" 
                referrerPolicy="no-referrer"
              />

              {/* Hover Actions Overlay */}
              <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 backdrop-blur-[1px]">
                {enableCrop && (
                  <button
                    type="button"
                    onClick={openCropperForCurrentValue}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-slate-800 text-xs font-semibold rounded-xl shadow-md hover:bg-slate-50 transition-colors"
                  >
                    <Crop className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Adjust Crop</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 bg-white text-slate-800 text-xs font-semibold rounded-xl shadow-md hover:bg-slate-50 transition-colors"
                >
                  Replace
                </button>
              </div>
            </div>

            {/* Remove button */}
            <button
              type="button"
              onClick={handleClear}
              title="Remove Image"
              className="absolute -top-2 -right-2 bg-white rounded-full p-1.5 shadow-md border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors z-10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Secondary Crop & Adjust action button */}
          {enableCrop && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openCropperForCurrentValue}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 px-2.5 py-1 rounded-lg transition-colors border border-indigo-100/80"
              >
                <Crop className="h-3.5 w-3.5" />
                <span>Crop / Reframe Photo</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`
            ${circular ? 'h-36 w-36 rounded-full' : 'h-52 w-full max-w-md rounded-2xl'}
            border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all
            ${isDragging 
              ? 'border-indigo-500 bg-indigo-50/80 scale-[0.99]' 
              : 'border-slate-300 bg-slate-50/80 hover:bg-slate-100 hover:border-slate-400 shadow-2xs'
            }
          `}
        >
          {loading ? (
            <div className="flex flex-col items-center gap-2">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
              <span className="text-xs text-slate-500 font-medium">Processing photo...</span>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center p-4">
              <div className="p-3 bg-white rounded-2xl border border-slate-200 text-indigo-600 shadow-2xs mb-2.5">
                <UploadCloud className="h-6 w-6" />
              </div>
              <span className="text-sm font-semibold text-slate-800">
                Click or drag photo here
              </span>
              <span className="text-xs text-slate-500 mt-1">
                PNG, JPG, WEBP up to 20MB
              </span>
              {enableCrop && (
                <span className="text-[11px] text-indigo-600 font-medium mt-2 flex items-center gap-1">
                  <Crop className="h-3 w-3" />
                  <span>Includes live crop tool</span>
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/*"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFile(e.target.files[0]);
            // Reset input so same file can be re-selected if desired
            e.target.value = '';
          }
        }}
      />

      {helperText && <p className="mt-1.5 text-[11px] text-slate-500">{helperText}</p>}
      {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}

      {/* Image Cropper Modal */}
      {cropperOpen && (
        <ImageCropperModal
          isOpen={cropperOpen}
          onClose={() => setCropperOpen(false)}
          imageSrc={imageToCrop}
          title={`Crop & Frame ${label}`}
          initialAspectRatio={aspectRatio}
          circular={circular}
          onCropComplete={(croppedBase64) => {
            handleChange(croppedBase64);
          }}
        />
      )}
    </div>
  );
}

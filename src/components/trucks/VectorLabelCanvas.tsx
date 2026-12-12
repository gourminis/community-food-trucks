import React, { useEffect, useState, useRef } from 'react';
import QRCode from 'qrcode';
import { KitchenLabel } from '../../services/kitchenLabelService';
import { CanvasElement } from '../../services/labelTemplateService';
import { AutoFitLabelText } from '../../utils/labelAutoscale';

export interface DesignerCanvasThumbnailProps {
  elements: CanvasElement[];
  canvasWidthPx?: number;
  previewDataUrl?: string;
  truckName?: string;
  truckLogo?: string;
  foodName?: string;
  prepDate?: string;
  expDate?: string;
  tempLog?: string;
  employeeInitials?: string;
  showBorder?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export const DesignerCanvasThumbnail: React.FC<DesignerCanvasThumbnailProps> = ({
  elements,
  canvasWidthPx = 525,
  previewDataUrl,
  truckName,
  truckLogo,
  foodName,
  prepDate,
  expDate,
  tempLog,
  employeeInitials,
  showBorder = true,
  className = '',
  style
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number>(0.5);

  useEffect(() => {
    if (!containerRef.current) return;
    const updateScale = () => {
      if (containerRef.current) {
        const cw = containerRef.current.clientWidth;
        const ch = containerRef.current.clientHeight;
        if (cw && ch) {
          const sX = cw / canvasWidthPx;
          const sY = ch / 200;
          setScale(Math.min(sX, sY) || 0.5);
        }
      }
    };
    updateScale();
    let rafId: number | null = null;
    const obs = new ResizeObserver(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateScale);
    });
    obs.observe(containerRef.current);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, [canvasWidthPx]);

  // If high-resolution 300 DPI screen capture image is available, render it directly for 100% WYSIWYG fidelity
  if (previewDataUrl) {
    return (
      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '100%',
          position: 'relative',
          overflow: 'hidden',
          backgroundColor: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          ...style
        }}
        className={`select-none ${showBorder ? 'border border-slate-900 rounded-[2px]' : ''} ${className}`}
      >
        <img
          src={previewDataUrl}
          alt={foodName || 'Label Preview'}
          className="w-full h-full object-contain pointer-events-none select-none bg-white"
        />
      </div>
    );
  }

  const renderText = (rawText?: string) => {
    if (!rawText) return '';
    return rawText
      .replace(/{{food_name}}/gi, foodName || 'Gourmet Special')
      .replace(/{{prep_date}}/gi, prepDate || '10/09/26')
      .replace(/{{exp_date}}/gi, expDate || '10/12/26')
      .replace(/{{temp}}/gi, tempLog || '38°F')
      .replace(/{{initials}}/gi, employeeInitials || 'JS')
      .replace(/{{truck_name}}/gi, truckName || 'FOOD TRUCK');
  };

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        ...style
      }}
      className={`select-none ${showBorder ? 'border border-slate-900 rounded-[2px]' : ''} ${className}`}
    >
      <div
        style={{
          width: `${canvasWidthPx}px`,
          height: '200px',
          position: 'relative',
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
          backgroundColor: '#ffffff',
          overflow: 'hidden',
          flexShrink: 0
        }}
      >
        {elements.map((el) => {
          if (el.hidden) return null;
          const bgVal = el.backgroundColor || el.bgColor;

          return (
            <div
              key={el.id}
              style={{
                position: 'absolute',
                left: `${el.x}px`,
                top: `${el.y}px`,
                width: `${el.width}px`,
                height: `${el.height}px`,
                zIndex: el.zIndex || 1,
                backgroundColor: bgVal && bgVal !== 'transparent' ? bgVal : undefined,
                borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
                border: el.borderWidth ? `${el.borderWidth}px ${el.borderStyle || 'solid'} ${el.borderColor || '#0f172a'}` : undefined,
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box'
              }}
            >
              {(el.type === 'text' || el.type === 'date_banner') && (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    fontFamily: el.fontFamily ? `"${el.fontFamily}", sans-serif` : 'sans-serif',
                    fontSize: `${el.fontSizePt || Math.round((el.fontSize || 14) * 0.72)}pt`,
                    fontWeight: el.fontWeight || 'bold',
                    color: el.color || '#0f172a',
                    padding: '2px 4px',
                    lineHeight: 1.2,
                    wordBreak: 'break-word',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-start'
                  }}
                >
                  {renderText(el.text)}
                </div>
              )}

              {el.type === 'badge' && (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    color: el.color || '#047857',
                    backgroundColor: bgVal || '#ecfdf5',
                    fontSize: `${el.fontSizePt || Math.round((el.fontSize || 12) * 0.72)}pt`,
                    fontWeight: el.fontWeight || 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '2px 4px',
                    borderRadius: el.borderRadius ? `${el.borderRadius}px` : '4px'
                  }}
                >
                  {renderText(el.text)}
                </div>
              )}

              {el.type === 'image' && (
                <div className="w-full h-full flex items-center justify-center p-0.5">
                  {(el.imageUrl || truckLogo) ? (
                    <img src={el.imageUrl || truckLogo} alt="Logo" className="max-w-full max-h-full object-contain" />
                  ) : (
                    <div className="w-full h-full border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400 font-bold">LOGO</div>
                  )}
                </div>
              )}

              {el.type === 'qr' && (
                <div className="w-full h-full p-0.5 flex items-center justify-center bg-white">
                  <div className="w-full h-full border border-slate-900 flex items-center justify-center font-mono text-[9px] font-bold">QR</div>
                </div>
              )}

              {el.type === 'shape' && (
                <div className="w-full h-full" style={{ backgroundColor: bgVal || '#0f172a' }} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface SingleVectorLabelProps {
  label: KitchenLabel;
  truckName?: string;
  truckLogo?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Helper to format ISO dates (YYYY-MM-DD) into standard compact US kitchen dates (MM/DD/YY)
 * Eliminates excessive character length so dates never wrap or cut off.
 */
function formatKitchenDate(dateStr?: string): string {
  if (!dateStr) return '';
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const [, year, month, day] = match;
    return `${month}/${day}/${year.slice(2)}`;
  }
  return dateStr;
}

/**
 * Standard Avery 5160 Single Label Component
 * Physical Dimensions: 2.625" wide x 1.0" high (US Letter 30-up format)
 * Calibrated with dynamic font autoscaling and generous line heights to eliminate text cut-off on all text boxes.
 */
export const SingleVectorLabel: React.FC<SingleVectorLabelProps> = ({
  label,
  truckName,
  truckLogo,
  className = '',
  style
}) => {
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);

  // If this is a Drag & Drop Designer label with canvas elements, render full fidelity canvas!
  if (label.category === 'designer' || label.isDesignerLabel || (label.elements && label.elements.length > 0)) {
    return (
      <DesignerCanvasThumbnail
        elements={label.elements || []}
        canvasWidthPx={label.canvasWidthPx || 525}
        previewDataUrl={label.previewDataUrl}
        truckName={truckName}
        truckLogo={truckLogo || label.logoUrl}
        foodName={label.foodItemName || label.name}
        prepDate={label.prepDate}
        expDate={label.expDate}
        tempLog={label.storageTemp}
        showBorder={label.showBorder}
        className={className}
        style={style}
      />
    );
  }

  // Generate QR Code data URL if category is QR
  useEffect(() => {
    if (label.category === 'qr') {
      let target = label.customQrUrl || window.location.origin;
      if (label.qrDestination === 'menu') {
        target = `${window.location.origin}/trucks/${label.truckId}`;
      } else if (label.qrDestination === 'profile') {
        target = `${window.location.origin}/trucks/${label.truckId}#profile`;
      }

      QRCode.toDataURL(target, {
        width: 180,
        margin: 0,
        color: { dark: '#000000', light: '#ffffff' }
      })
        .then((url) => setQrCodeDataUrl(url))
        .catch((err) => console.error('Error generating QR code:', err));
    }
  }, [label.category, label.qrDestination, label.customQrUrl, label.truckId]);

  // Typography font family class
  const fontClass =
    label.fontFamily === 'serif'
      ? 'font-serif'
      : label.fontFamily === 'mono'
      ? 'font-mono'
      : 'font-sans';

  // Dynamic font scaling with proper line-height to guarantee zero descender/ascender clipping
  const titleText = (label.name || label.foodItemName || 'Sliced Veggies').trim();
  const charLength = titleText.length;
  const userScale = label.fontSizeScale || 1.0;

  let baseTitlePx = 10.5;
  let baseLineHeight = 13.5;
  if (charLength <= 14) {
    baseTitlePx = 11.2;
    baseLineHeight = 14.0;
  } else if (charLength <= 24) {
    baseTitlePx = 9.6;
    baseLineHeight = 12.5;
  } else if (charLength <= 36) {
    baseTitlePx = 8.5;
    baseLineHeight = 11.5;
  } else {
    baseTitlePx = 7.5;
    baseLineHeight = 10.5;
  }

  const titleFontPx = Math.min(12, Math.max(7.0, baseTitlePx * userScale));
  const titleLineHeightPx = Math.min(14.5, Math.max(9.5, baseLineHeight * userScale));

  // Category identification
  const isPrep = label.category === 'prep';
  const isFood = label.category === 'food';
  const isQr = label.category === 'qr';

  // Brand Header font autoscaling
  const headerBrandText = truckName || label.name || 'KITCHEN OPS';
  const headerFontPx = headerBrandText.length > 24 ? 6.5 : headerBrandText.length > 16 ? 7.2 : 8.0;

  // Prep & Exp Dates
  const prepDateText = `${formatKitchenDate(label.prepDate) || '10/06/26'}${label.prepTime ? ` ${label.prepTime}` : ''}`.trim();
  const expDateText = `${formatKitchenDate(label.expDate) || '10/09/26'}${label.expTime ? ` ${label.expTime}` : ''}`.trim();
  const dateValFontPx = (prepDateText.length > 14 || expDateText.length > 14) ? 7.5 : 8.5;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        padding: '3px 6px',
        ...style
      }}
      className={`relative flex flex-col justify-between box-border select-none overflow-hidden ${
        label.showBorder ? 'border border-slate-900 rounded-[2px]' : ''
      } ${fontClass} ${className}`}
    >
      {/* 1. Header Line (Compact Brand + Category Identifier) */}
      <div className="flex items-center justify-between shrink-0 gap-1 leading-normal pb-0.5">
        <div className="flex items-center space-x-1 min-w-0 flex-1">
          {label.showLogo && (truckLogo || label.logoUrl) ? (
            <img
              src={label.logoUrl || truckLogo}
              alt="Logo"
              className="w-3 h-3 object-contain shrink-0"
            />
          ) : null}
          <AutoFitLabelText
            text={headerBrandText}
            maxFontSize={8.0}
            minFontSize={5.8}
            maxLines={1}
            className="font-bold uppercase tracking-wider text-slate-800"
          />
        </div>
        <span
          style={{ fontSize: '6.5px', lineHeight: '9px' }}
          className="font-mono font-bold uppercase tracking-wider text-slate-500 shrink-0"
        >
          {isPrep ? 'FOOD SAFETY' : isFood ? 'ITEM' : 'QR CODE'}
        </span>
      </div>

      {/* 2. Main Body: Category Specific */}

      {/* A) FOOD PREP SAFETY LABEL */}
      {isPrep && (
        <div className="flex-1 flex flex-col justify-between min-h-0 py-0.5">
          {/* Prep Item Title (Autoscaling, generous line-height, zero descender clipping) */}
          <div className="shrink-0 min-w-0">
            <AutoFitLabelText
              text={titleText}
              maxFontSize={11.5 * userScale}
              minFontSize={6.5}
              maxLines={2}
              className="font-black uppercase tracking-tight text-slate-950"
            />
          </div>

          {/* Side-by-Side Dates Grid (Dedicated columns with dynamic font autoscaling) */}
          <div className="flex items-start justify-between gap-1.5 my-0.5">
            {/* Prep Date Column */}
            <div className="flex-1 min-w-0">
              <div
                style={{ fontSize: '6px', lineHeight: '8px' }}
                className="font-mono font-bold uppercase tracking-wider text-slate-500"
              >
                PREP DATE
              </div>
              <div
                style={{ fontSize: `${dateValFontPx}px`, lineHeight: `${dateValFontPx + 2.5}px` }}
                className="font-mono font-bold text-slate-900 truncate"
              >
                {prepDateText}
              </div>
            </div>

            {/* Expiration Date Column (High Contrast Dark Red) */}
            <div className="flex-1 min-w-0">
              <div
                style={{ fontSize: '6px', lineHeight: '8px' }}
                className="font-mono font-black uppercase tracking-wider text-rose-700"
              >
                USE BY / EXP
              </div>
              <div
                style={{ fontSize: `${dateValFontPx}px`, lineHeight: `${dateValFontPx + 2.5}px` }}
                className="font-mono font-black text-rose-950 truncate"
              >
                {expDateText}
              </div>
            </div>
          </div>

          {/* Storage Temp Footer Bar */}
          {label.showTemp && (
            <div className="flex items-center justify-between font-mono shrink-0 pt-0.5 border-t border-slate-300 min-w-0">
              <span style={{ fontSize: '6.5px', lineHeight: '8.5px' }} className="font-bold uppercase text-slate-500 shrink-0 mr-1">
                TEMP:
              </span>
              <AutoFitLabelText
                text={label.storageTemp || 'Keep Below 41°F'}
                maxFontSize={7.0}
                minFontSize={5.5}
                maxLines={1}
                className="font-bold text-slate-900 uppercase flex-1 text-right"
              />
            </div>
          )}
        </div>
      )}

      {/* B) FOOD ITEM LABEL */}
      {isFood && (
        <div className="flex-1 flex flex-col justify-between min-h-0 py-0.5">
          <div className="shrink-0 min-w-0">
            <AutoFitLabelText
              text={label.foodItemName || label.name || 'Gourmet Special'}
              maxFontSize={11.5 * userScale}
              minFontSize={6.5}
              maxLines={2}
              className="font-black uppercase tracking-tight text-slate-950"
            />
          </div>

          {label.foodItemDescription ? (
            <div className="min-w-0 my-0.5">
              <AutoFitLabelText
                text={label.foodItemDescription}
                maxFontSize={8.0 * userScale}
                minFontSize={5.5}
                maxLines={2}
                className="text-slate-700 font-normal"
              />
            </div>
          ) : (
            <div className="my-0.5" />
          )}

          <div
            style={{ fontSize: '6.5px', lineHeight: '9px' }}
            className="flex items-center justify-between font-mono shrink-0 pt-0.5 border-t border-slate-200"
          >
            <span className="text-slate-500 uppercase font-medium">
              Fresh Kitchen Prep
            </span>
            <span className="text-slate-700 font-bold uppercase">
              Keep Refrigerated
            </span>
          </div>
        </div>
      )}

      {/* C) QR CODE LABEL */}
      {isQr && (
        <div className="flex-1 flex items-center space-x-2 min-h-0 py-0.5">
          {/* QR Code Container */}
          <div className="w-[0.68in] h-[0.68in] shrink-0 bg-white border border-slate-300 rounded-[1px] flex items-center justify-center p-0.5">
            {qrCodeDataUrl ? (
              <img
                src={qrCodeDataUrl}
                alt="QR Code"
                className="w-full h-full object-contain"
              />
            ) : (
              <span className="font-mono text-[7px] font-bold text-slate-400">QR</span>
            )}
          </div>

          {/* Right Text Content */}
          <div className="flex-1 min-w-0 flex flex-col justify-center space-y-0.5">
            <AutoFitLabelText
              text={label.qrHeaderText || 'SCAN FOR MENU'}
              maxFontSize={9.0}
              minFontSize={6.0}
              maxLines={2}
              className="font-black uppercase tracking-tight text-slate-950"
            />
            {label.qrSubText && (
              <AutoFitLabelText
                text={label.qrSubText}
                maxFontSize={7.5}
                minFontSize={5.5}
                maxLines={2}
                className="text-slate-600"
              />
            )}
            <div
              style={{ fontSize: '6.5px', lineHeight: '8.5px' }}
              className="font-mono text-slate-400 mt-0.5 truncate"
            >
              {truckName || 'Order Online & Skip Line'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface FullAverySheetProps {
  label: KitchenLabel;
  truckName?: string;
  truckLogo?: string;
  zoomPercent?: number; // e.g. 50, 75, 100, 125, 150
  containerId?: string;
}

/**
 * Standard Avery 5160 Full Sheet Component
 * Page Size: 8.5" x 11.0" US Letter
 * Grid: 3 columns x 10 rows = 30 labels per sheet
 * Margins: Top: 0.5", Bottom: 0.5", Left: 0.1875", Right: 0.1875"
 * Label dimensions: 2.625" wide x 1.0" high with 0.125" horizontal gap and 0" vertical pitch.
 */
export const FullAverySheet: React.FC<FullAverySheetProps> = ({
  label,
  truckName,
  truckLogo,
  zoomPercent = 100,
  containerId
}) => {
  const zoomFactor = zoomPercent / 100;

  return (
    <div
      id={containerId}
      style={{
        transform: zoomPercent !== 100 ? `scale(${zoomFactor})` : undefined,
        transformOrigin: 'top center',
        width: '8.5in',
        height: '11.0in',
        minHeight: '11.0in',
        maxHeight: '11.0in',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        paddingTop: '0.5in',
        paddingBottom: '0.5in',
        paddingLeft: '0.1875in',
        paddingRight: '0.1875in',
        display: 'grid',
        gridTemplateColumns: '2.625in 2.625in 2.625in',
        gridTemplateRows: 'repeat(10, 1.0in)',
        columnGap: '0.125in',
        rowGap: '0in'
      }}
      className="printable-kitchen-label-area bg-white text-slate-950 shadow-2xl border border-slate-300 mx-auto box-border transition-transform duration-200"
    >
      {Array.from({ length: 30 }).map((_, idx) => (
        <div
          key={idx}
          style={{
            width: '2.625in',
            height: '1.0in',
            boxSizing: 'border-box'
          }}
        >
          <SingleVectorLabel
            label={label}
            truckName={truckName}
            truckLogo={truckLogo}
            className="w-full h-full shadow-none"
          />
        </div>
      ))}
    </div>
  );
};

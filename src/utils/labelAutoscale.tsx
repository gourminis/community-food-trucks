import React, { useLayoutEffect, useEffect, useRef, useState, useCallback } from 'react';

export interface AutoFitOptions {
  /**
   * Minimum allowable font size in pixels (default: 5.5px)
   */
  minFontSize?: number;
  /**
   * Maximum allowable font size in pixels (default: 12px)
   */
  maxFontSize?: number;
  /**
   * Decrement step when scaling down (default: 0.5px)
   */
  step?: number;
  /**
   * Ratio of line-height relative to font-size (default: 1.25)
   */
  lineHeightRatio?: number;
  /**
   * Maximum number of lines allowed before aggressively scaling down (default: 2)
   */
  maxLines?: number;
  /**
   * Container width in pixels if known ahead of time
   */
  containerWidth?: number;
  /**
   * Container height in pixels if known ahead of time
   */
  containerHeight?: number;
  /**
   * Font family for offscreen measurement (default: 'sans-serif')
   */
  fontFamily?: string;
  /**
   * Font weight for offscreen measurement (default: 'bold')
   */
  fontWeight?: string | number;
}

export interface FitTextResult {
  fontSize: number;
  lineHeight: number;
  didReduce: boolean;
  exceededDimensions: boolean;
  originalFontSize: number;
}

// Cached 2D canvas context for zero-DOM-thrash font measurements
let cachedMeasureContext: CanvasRenderingContext2D | null = null;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!cachedMeasureContext) {
    const canvas = document.createElement('canvas');
    cachedMeasureContext = canvas.getContext('2d');
  }
  return cachedMeasureContext;
}

/**
 * Detects whether an element's text content exceeds its physical bounding container
 * (either horizontally scrollWidth > clientWidth or vertically scrollHeight > clientHeight)
 */
export function detectTextOverflow(element: HTMLElement | null): boolean {
  if (!element) return false;
  // 1px tolerance for subpixel rounding differences across zoom levels & DPI
  const horizontalOverflow = element.scrollWidth > element.clientWidth + 1;
  const verticalOverflow = element.scrollHeight > element.clientHeight + 1;
  return horizontalOverflow || verticalOverflow;
}

/**
 * Calculates wrapped lines and total text height using Canvas 2D measurement.
 * Safe to execute during SSR or initial React render without triggering reflows.
 */
export function measureTextFitting(
  text: string,
  targetWidth: number,
  fontSize: number,
  fontFamily: string = 'sans-serif',
  fontWeight: string | number = 'bold'
): { lines: string[]; textHeight: number; maxWidth: number } {
  const ctx = getMeasureContext();
  const lineHeight = fontSize * 1.25;
  if (!ctx || targetWidth <= 0 || !text) {
    return { lines: [text], textHeight: lineHeight, maxWidth: targetWidth };
  }

  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';
  let maxMeasuredWidth = 0;

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const metrics = ctx.measureText(testLine);

    if (metrics.width > targetWidth && currentLine) {
      lines.push(currentLine);
      const curMetrics = ctx.measureText(currentLine);
      if (curMetrics.width > maxMeasuredWidth) maxMeasuredWidth = curMetrics.width;
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
    const lastMetrics = ctx.measureText(currentLine);
    if (lastMetrics.width > maxMeasuredWidth) maxMeasuredWidth = lastMetrics.width;
  }

  return {
    lines,
    textHeight: lines.length * lineHeight,
    maxWidth: maxMeasuredWidth
  };
}

/**
 * Pure calculation function that determines the optimal font size to fit text
 * within specified bounding dimensions (width & height).
 */
export function calculateFittedFontSize(
  text: string,
  containerWidth: number,
  containerHeight: number,
  options: AutoFitOptions = {}
): FitTextResult {
  const minFontSize = options.minFontSize ?? 5.5;
  const maxFontSize = options.maxFontSize ?? 11.5;
  const step = options.step ?? 0.5;
  const lineHeightRatio = options.lineHeightRatio ?? 1.25;
  const maxLines = options.maxLines ?? 2;
  const fontFamily = options.fontFamily ?? 'sans-serif';
  const fontWeight = options.fontWeight ?? 'bold';

  if (!text || containerWidth <= 0 || containerHeight <= 0) {
    return {
      fontSize: maxFontSize,
      lineHeight: Math.round(maxFontSize * lineHeightRatio * 10) / 10,
      didReduce: false,
      exceededDimensions: false,
      originalFontSize: maxFontSize
    };
  }

  let currentFontSize = maxFontSize;
  let didReduce = false;
  let exceededDimensions = false;

  while (currentFontSize >= minFontSize) {
    const { lines, textHeight, maxWidth } = measureTextFitting(
      text,
      containerWidth,
      currentFontSize,
      fontFamily,
      fontWeight
    );

    const fitsLines = maxLines <= 0 || lines.length <= maxLines;
    const fitsHeight = textHeight <= containerHeight + 1;
    const fitsWidth = maxWidth <= containerWidth + 1;

    if (fitsLines && fitsHeight && fitsWidth) {
      break;
    }

    didReduce = true;
    currentFontSize -= step;
  }

  if (currentFontSize < minFontSize) {
    currentFontSize = minFontSize;
    exceededDimensions = true;
  }

  const roundedFontSize = Math.round(currentFontSize * 10) / 10;
  const roundedLineHeight = Math.round(roundedFontSize * lineHeightRatio * 10) / 10;

  return {
    fontSize: roundedFontSize,
    lineHeight: roundedLineHeight,
    didReduce,
    exceededDimensions,
    originalFontSize: maxFontSize
  };
}

/**
 * DOM-based utility function:
 * Directly inspects a DOM container element and its text content,
 * automatically reducing font-size iteratively until it fits completely without cutoff.
 */
export function fitTextToContainer(
  element: HTMLElement | null,
  options: AutoFitOptions = {}
): FitTextResult {
  if (!element) {
    const fallbackSize = options.maxFontSize ?? 11;
    return {
      fontSize: fallbackSize,
      lineHeight: fallbackSize * 1.25,
      didReduce: false,
      exceededDimensions: false,
      originalFontSize: fallbackSize
    };
  }

  const minFontSize = options.minFontSize ?? 5.5;
  const computed = window.getComputedStyle(element);
  const initialFontSize = options.maxFontSize ?? (parseFloat(computed.fontSize) || 11);
  const step = options.step ?? 0.5;
  const lineHeightRatio = options.lineHeightRatio ?? 1.25;

  let currentFontSize = initialFontSize;
  let didReduce = false;

  // Apply initial font size and test
  element.style.fontSize = `${currentFontSize}px`;
  element.style.lineHeight = `${currentFontSize * lineHeightRatio}px`;

  // Iteratively reduce font size until overflow is resolved or minFontSize reached
  while (detectTextOverflow(element) && currentFontSize > minFontSize) {
    currentFontSize = Math.max(minFontSize, currentFontSize - step);
    element.style.fontSize = `${currentFontSize}px`;
    element.style.lineHeight = `${currentFontSize * lineHeightRatio}px`;
    didReduce = true;
  }

  const exceededDimensions = detectTextOverflow(element);

  return {
    fontSize: Math.round(currentFontSize * 10) / 10,
    lineHeight: Math.round(currentFontSize * lineHeightRatio * 10) / 10,
    didReduce,
    exceededDimensions,
    originalFontSize: initialFontSize
  };
}

/**
 * Alias utility specifically named for LabelStudioPage requirements:
 * Detects if text exceeds container dimensions and automatically reduces font size.
 */
export function autoReduceFontSizeToFit(
  container: HTMLElement | null,
  options?: AutoFitOptions
): FitTextResult {
  return fitTextToContainer(container, options);
}

/**
 * React Hook for automatically scaling text font-size to fit its container
 */
export function useAutoFitText(
  text: string,
  options: AutoFitOptions = {}
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const minFontSize = options.minFontSize ?? 6.0;
  const maxFontSize = options.maxFontSize ?? 11.5;
  const lineHeightRatio = options.lineHeightRatio ?? 1.25;

  // Estimated initial font size based on text character length
  const getInitialEstimate = useCallback(() => {
    const len = (text || '').trim().length;
    if (len <= 14) return maxFontSize;
    if (len <= 24) return Math.max(minFontSize, maxFontSize - 1.5);
    if (len <= 38) return Math.max(minFontSize, maxFontSize - 3.0);
    return minFontSize;
  }, [text, minFontSize, maxFontSize]);

  const [fittedSize, setFittedSize] = useState<number>(getInitialEstimate);
  const [fittedLineHeight, setFittedLineHeight] = useState<number>(
    () => Math.round(getInitialEstimate() * lineHeightRatio * 10) / 10
  );
  const [isFitted, setIsFitted] = useState<boolean>(false);

  const performFit = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    const result = fitTextToContainer(el, {
      minFontSize,
      maxFontSize,
      lineHeightRatio,
      ...options
    });

    setFittedSize(result.fontSize);
    setFittedLineHeight(result.lineHeight);
    setIsFitted(true);
  }, [minFontSize, maxFontSize, lineHeightRatio, options]);

  // Use useLayoutEffect in browser to prevent any visual jumps
  const useIsomorphicEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

  useIsomorphicEffect(() => {
    performFit();
  }, [text, performFit]);

  // Attach ResizeObserver to re-calculate whenever container size changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    let rafId: number | null = null;
    const ro = new ResizeObserver(() => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      rafId = requestAnimationFrame(() => {
        performFit();
      });
    });

    ro.observe(el);
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      ro.disconnect();
    };
  }, [performFit]);

  return {
    ref: containerRef,
    fontSize: fittedSize,
    lineHeight: fittedLineHeight,
    isFitted,
    recalculate: performFit
  };
}

export interface AutoFitLabelTextProps extends React.HTMLAttributes<HTMLDivElement> {
  text: string;
  minFontSize?: number;
  maxFontSize?: number;
  lineHeightRatio?: number;
  maxLines?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Reusable React component wrapper that ensures label text auto-scales to its container
 * without any clipping, descender truncation, or overflowing text boxes.
 */
export const AutoFitLabelText: React.FC<AutoFitLabelTextProps> = ({
  text,
  minFontSize = 6.0,
  maxFontSize = 11.0,
  lineHeightRatio = 1.25,
  maxLines = 2,
  className = '',
  style = {},
  ...rest
}) => {
  const { ref, fontSize, lineHeight } = useAutoFitText(text, {
    minFontSize,
    maxFontSize,
    lineHeightRatio,
    maxLines
  });

  return (
    <div
      ref={ref}
      style={{
        fontSize: `${fontSize}px`,
        lineHeight: `${lineHeight}px`,
        wordBreak: 'break-word',
        overflow: 'hidden',
        ...style
      }}
      className={`transition-all duration-75 ${className}`}
      {...rest}
    >
      {text}
    </div>
  );
};

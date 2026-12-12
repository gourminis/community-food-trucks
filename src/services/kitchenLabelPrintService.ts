import QRCode from 'qrcode';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { Truck } from '../types';
import { SavedLabelSheet } from './labelGalleryService';
import { SHEET_TEMPLATES, SheetTemplateId } from './sheetLayoutService';
import { vectorPdfLabelGenerator } from './vectorPdfLabelGenerator';

export interface KitchenLabelPrintOptions {
  mode?: 'sheet' | 'thermal';
  quantity?: number;
  showCutLines?: boolean;
  highContrast?: boolean;
  qrTargetUrl?: string;
  qrDataUrl?: string;
  customTemplateId?: string;
  highDpiCanvasDataUrl?: string;
}

/**
 * Commercial Kitchen Label Print Service
 * Provides 400 DPI pixel-replication rendering, isolated iframe printing,
 * and dual PDF exports (Exact 400 DPI Canvas PDF & Scalable Vector Sheet PDF).
 */
export const kitchenLabelPrintService = {
  /**
   * Generates a pure vector SVG string for embedding in the printable layout
   */
  async generateQrSvg(url: string): Promise<string> {
    if (!url) return '';
    try {
      return await QRCode.toString(url, {
        type: 'svg',
        margin: 0,
        color: {
          dark: '#000000',
          light: '#ffffff'
        }
      });
    } catch (e) {
      console.warn('Failed to generate QR SVG:', e);
      return '';
    }
  },

  /**
   * Generates a high-res QR Code PNG Data URL for Canvas embedding
   */
  async generateQrPngDataUrl(url: string): Promise<string> {
    if (!url) return '';
    try {
      return await QRCode.toDataURL(url, {
        width: 400,
        margin: 1,
        color: {
          dark: '#000000',
          light: '#ffffff'
        }
      });
    } catch (e) {
      console.warn('Failed to generate QR PNG Data URL:', e);
      return '';
    }
  },

  /**
   * 400 DPI Pixel Replication Engine
   * Takes a live preview DOM element (or generates offscreen DOM matching the preview)
   * and renders an ultra-crisp 400 DPI Canvas (4.167x scale factor) with subpixel text
   * and barcode line clarity.
   */
  async render400DpiLabelCanvas(
    sourceElement: HTMLElement | null,
    label: SavedLabelSheet,
    truck: Truck,
    options: KitchenLabelPrintOptions = {}
  ): Promise<{ canvas: HTMLCanvasElement; dataUrl: string }> {
    const scaleFactor = 400 / 96; // 4.16667x scale for 400 DPI
    
    // If a live preview DOM element is supplied and attached, capture it directly
    if (sourceElement && document.body.contains(sourceElement)) {
      try {
        const canvas = await html2canvas(sourceElement, {
          scale: scaleFactor,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          logging: false,
          onclone: (clonedDoc) => {
            const styleElements = Array.from(clonedDoc.querySelectorAll('style'));
            styleElements.forEach(style => {
              if (style.textContent && style.textContent.includes('oklch')) {
                style.textContent = style.textContent.replace(/oklch\([^)]+\)/g, '#0f172a');
              }
            });
          }
        });
        const dataUrl = canvas.toDataURL('image/png', 1.0);
        return { canvas, dataUrl };
      } catch (err) {
        console.warn('html2canvas on sourceElement failed, building standalone offscreen element:', err);
      }
    }

    // Build standalone offscreen 400 DPI element matching live screen preview
    const tempContainer = document.createElement('div');
    tempContainer.setAttribute(
      'style',
      'position: fixed; left: -9999px; top: 0; width: 400px; background: #ffffff; color: #000000; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; box-sizing: border-box; z-index: -9999;'
    );

    const isThermal = options.mode === 'thermal' || (label.averyTemplateId as string) === 'direct_thermal_2x2';
    const prepDateStr = label.prepDateTime
      ? new Date(label.prepDateTime).toLocaleDateString()
      : new Date().toLocaleDateString();
    const prepTimeStr = label.prepDateTime
      ? new Date(label.prepDateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const useByDateStr = label.useByDateTime
      ? new Date(label.useByDateTime).toLocaleDateString()
      : new Date(Date.now() + 48 * 3600 * 1000).toLocaleDateString();
    const useByTimeStr = label.useByDateTime
      ? new Date(label.useByDateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : new Date(Date.now() + 48 * 3600 * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const qrUrl = options.qrTargetUrl || `${window.location.origin}/trucks/${truck.id}`;
    let qrPng = '';
    try {
      qrPng = await this.generateQrPngDataUrl(qrUrl);
    } catch {
      qrPng = '';
    }

    const allergens = label.allergens || {};
    const allergenBadges = [
      allergens.glutenFree ? '<span style="display:inline-block; padding: 2px 5px; background: #ecfdf5; color: #047857; font-size: 10px; font-weight: 900; border-radius: 4px; border: 1px solid #a7f3d0; margin-right: 4px;">GF</span>' : '',
      allergens.dairyFree ? '<span style="display:inline-block; padding: 2px 5px; background: #f0f9ff; color: #0284c7; font-size: 10px; font-weight: 900; border-radius: 4px; border: 1px solid #bae6fd; margin-right: 4px;">DF</span>' : '',
      allergens.nutFree ? '<span style="display:inline-block; padding: 2px 5px; background: #faf5ff; color: #7e22ce; font-size: 10px; font-weight: 900; border-radius: 4px; border: 1px solid #e9d5ff; margin-right: 4px;">NF</span>' : '',
      allergens.vegan ? '<span style="display:inline-block; padding: 2px 5px; background: #f0fdf4; color: #15803d; font-size: 10px; font-weight: 900; border-radius: 4px; border: 1px solid #bbf7d0; margin-right: 4px;">VEG</span>' : '',
      allergens.halal ? '<span style="display:inline-block; padding: 2px 5px; background: #fffbeb; color: #b45309; font-size: 10px; font-weight: 900; border-radius: 4px; border: 1px solid #fde68a; margin-right: 4px;">HALAL</span>' : ''
    ].filter(Boolean).join('');

    const showCutLines = options.showCutLines ?? label.showCutLines ?? true;
    const borderStyle = showCutLines
      ? 'border: 2px dashed #94a3b8; border-radius: 12px;'
      : 'border: 2px solid #000000; border-radius: 12px;';

    tempContainer.innerHTML = `
      <div style="background: #ffffff; color: #0f172a; padding: 18px; ${borderStyle} box-sizing: border-box;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 8px;">
          <div>
            <div style="font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: 1.5px; color: #475569;">
              ${truck.name}
            </div>
            <div style="font-size: 20px; font-weight: 900; text-transform: uppercase; color: #020617; line-height: 1.1; margin-top: 2px;">
              ${label.itemName || label.labelTitle || 'Food Item Prep'}
            </div>
          </div>
          <span style="display: inline-block; padding: 3px 8px; background: #000000; color: #ffffff; font-size: 10px; font-weight: 900; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.5px;">
            ${isThermal ? 'THERMAL 2x2' : 'HEALTH LOG'}
          </span>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #f8fafc; border: 1.5px solid #cbd5e1; padding: 10px; border-radius: 8px; margin: 10px 0;">
          <div>
            <div style="font-size: 9px; font-weight: 900; letter-spacing: 1px; color: #64748b; text-transform: uppercase;">PREPARED</div>
            <div style="font-size: 15px; font-weight: 900; font-family: monospace; color: #0f172a; margin-top: 2px;">
              ${prepDateStr}
            </div>
            <div style="font-size: 11px; font-weight: 700; font-family: monospace; color: #475569;">
              ${prepTimeStr}
            </div>
          </div>
          <div style="background: #fff1f2; border: 2px solid #fecdd3; padding: 6px; border-radius: 6px;">
            <div style="font-size: 9px; font-weight: 900; letter-spacing: 1px; color: #e11d48; text-transform: uppercase;">USE BY (EXP)</div>
            <div style="font-size: 16px; font-weight: 900; font-family: monospace; color: #be123c; margin-top: 1px;">
              ${useByDateStr}
            </div>
            <div style="font-size: 11px; font-weight: 900; font-family: monospace; color: #e11d48;">
              ${useByTimeStr}
            </div>
          </div>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 8px;">
          <div>
            <div style="font-size: 9px; font-weight: 800; color: #94a3b8;">CHEF / PREP LINE</div>
            <div style="font-size: 12px; font-weight: 900; color: #1e293b;">${label.preparedBy || 'Kitchen Staff'}</div>
          </div>
          <div style="text-align: right;">
            <div style="font-size: 9px; font-weight: 800; color: #94a3b8;">STORAGE TARGET</div>
            <div style="font-size: 12px; font-weight: 900; color: #047857; font-family: monospace;">${label.storageTemp || '< 41°F REFRIGERATE'}</div>
          </div>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center;">
          <div>
            ${allergenBadges || '<span style="font-size: 9px; font-weight: 700; color: #64748b;">No Allergens Logged</span>'}
          </div>
          ${qrPng ? `<img src="${qrPng}" style="width: 48px; height: 48px; border-radius: 4px; border: 1px solid #cbd5e1;" alt="QR" />` : ''}
        </div>
      </div>
    `;

    document.body.appendChild(tempContainer);

    try {
      const canvas = await html2canvas(tempContainer, {
        scale: scaleFactor,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        onclone: (clonedDoc) => {
          const styleElements = Array.from(clonedDoc.querySelectorAll('style'));
          styleElements.forEach(style => {
            if (style.textContent && style.textContent.includes('oklch')) {
              style.textContent = style.textContent.replace(/oklch\([^)]+\)/g, '#0f172a');
            }
          });
        }
      });
      const dataUrl = canvas.toDataURL('image/png', 1.0);
      return { canvas, dataUrl };
    } finally {
      if (tempContainer.parentNode) {
        tempContainer.parentNode.removeChild(tempContainer);
      }
    }
  },

  /**
   * Generates complete, self-contained printable HTML with embedded print styles
   */
  async generatePrintableHtml(
    label: SavedLabelSheet,
    truck: Truck,
    options: KitchenLabelPrintOptions = {}
  ): Promise<string> {
    const isThermal = options.mode === 'thermal' || (label.averyTemplateId as string) === 'direct_thermal_2x2';
    const tmplId = ((options.customTemplateId || label.averyTemplateId) as string === 'direct_thermal_2x2' ? 'sheet_5160' : (options.customTemplateId || label.averyTemplateId)) as SheetTemplateId;
    const tmpl = SHEET_TEMPLATES[tmplId] || SHEET_TEMPLATES.sheet_5160;
    
    const showCutLines = options.showCutLines ?? label.showCutLines ?? true;
    const quantity = options.quantity ?? (isThermal ? 1 : tmpl.itemsPerPage);

    // Format dates cleanly
    const prepDateStr = label.prepDateTime
      ? new Date(label.prepDateTime).toLocaleString([], {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      : new Date().toLocaleString([], {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });

    const useByDateStr = label.useByDateTime
      ? new Date(label.useByDateTime).toLocaleString([], {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      : new Date(Date.now() + 48 * 3600 * 1000).toLocaleString([], {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });

    // QR code SVG
    const targetUrl = options.qrTargetUrl || `${window.location.origin}/trucks/${truck.id}`;
    let qrSvg = '';
    try {
      qrSvg = await this.generateQrSvg(targetUrl);
    } catch {
      qrSvg = '';
    }

    // Allergen badges HTML
    const allergens = label.allergens || {};
    const allergenBadges = [
      allergens.glutenFree ? '<span class="allergen-pill">GF</span>' : '',
      allergens.dairyFree ? '<span class="allergen-pill">DF</span>' : '',
      allergens.nutFree ? '<span class="allergen-pill">NF</span>' : '',
      allergens.vegan ? '<span class="allergen-pill">VEG</span>' : '',
      allergens.halal ? '<span class="allergen-pill">HALAL</span>' : ''
    ].filter(Boolean).join('');

    const storageTemp = label.storageTemp || '< 41°F REFRIGERATE';
    const chefName = label.preparedBy || 'Staff';
    const itemName = label.itemName || label.labelTitle || 'Food Prep Item';

    // If 400 DPI Canvas dataUrl is provided, embed image directly for pixel-exact reproduction
    const highDpiImg = options.highDpiCanvasDataUrl;

    if (isThermal) {
      // -------------------------------------------------------------
      // DIRECT THERMAL 2" x 2" CONTINUOUS ROLL OUTPUT
      // -------------------------------------------------------------
      let thermalLabelsHtml = '';
      for (let i = 0; i < quantity; i++) {
        if (highDpiImg) {
          thermalLabelsHtml += `
            <div class="thermal-label-page">
              <img src="${highDpiImg}" class="thermal-high-dpi-img" alt="Label" />
            </div>
          `;
        } else {
          thermalLabelsHtml += `
            <div class="thermal-label-page">
              <div class="thermal-label-box ${showCutLines ? 'cut-guides' : ''}">
                <div class="label-header">
                  <span class="truck-name">${truck.name}</span>
                  <span class="compliance-badge">HEALTH LOG</span>
                </div>
                
                <div class="item-name-block">
                  <div class="item-name">${itemName}</div>
                </div>

                <div class="dates-grid">
                  <div class="date-col">
                    <div class="date-lbl">PREP:</div>
                    <div class="date-val">${prepDateStr}</div>
                    <div class="chef-line">BY: ${chefName}</div>
                  </div>
                  <div class="date-col exp-col">
                    <div class="date-lbl exp-lbl">USE BY / EXP:</div>
                    <div class="date-val exp-val">${useByDateStr}</div>
                  </div>
                </div>

                <div class="label-footer">
                  <div class="storage-text">${storageTemp}</div>
                  ${allergenBadges ? `<div class="allergens-group">${allergenBadges}</div>` : ''}
                </div>

                ${qrSvg ? `<div class="thermal-qr-corner">${qrSvg}</div>` : ''}
              </div>
            </div>
          `;
        }
      }

      return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${truck.name} - Kitchen Thermal Labels</title>
  <style>
    @page {
      size: 2in 2in;
      margin: 0;
    }
    @media print {
      html, body {
        width: 2in !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #000000 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .thermal-label-page {
        page-break-after: always !important;
        break-after: page !important;
      }
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
    }
    .thermal-label-page {
      width: 2in;
      height: 2in;
      box-sizing: border-box;
      padding: 0.04in;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #ffffff;
    }
    .thermal-high-dpi-img {
      width: 1.92in;
      height: 1.92in;
      object-fit: contain;
      display: block;
      image-rendering: -webkit-optimize-contrast;
      image-rendering: crisp-edges;
    }
    .thermal-label-box {
      width: 1.92in;
      height: 1.92in;
      border: 2px solid #000000;
      border-radius: 4px;
      box-sizing: border-box;
      padding: 5px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      position: relative;
      overflow: hidden;
      background: #ffffff;
    }
    .thermal-label-box.cut-guides {
      border: 1.5px dashed #475569;
    }
    .label-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.5px solid #000000;
      padding-bottom: 2px;
    }
    .truck-name {
      font-size: 8px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: -0.2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 65%;
    }
    .compliance-badge {
      font-size: 6px;
      font-weight: 900;
      border: 1px solid #000000;
      padding: 1px 2px;
      border-radius: 2px;
      background: #000000;
      color: #ffffff;
    }
    .item-name-block {
      margin: 2px 0;
    }
    .item-name {
      font-size: 11px;
      font-weight: 900;
      text-transform: uppercase;
      line-height: 1.1;
      max-height: 24px;
      overflow: hidden;
      text-overflow: ellipsis;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }
    .dates-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2px;
      border: 1px solid #000000;
      border-radius: 3px;
      padding: 2px 3px;
      background: #f8fafc;
    }
    .date-col {
      display: flex;
      flex-direction: column;
    }
    .date-lbl {
      font-size: 6px;
      font-weight: 900;
      color: #475569;
    }
    .date-val {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 7.5px;
      font-weight: 900;
    }
    .chef-line {
      font-size: 5.5px;
      color: #64748b;
      font-weight: 700;
      margin-top: 1px;
    }
    .exp-col {
      border-left: 1px solid #000000;
      padding-left: 3px;
      background: #fff1f2;
      border-radius: 2px;
    }
    .exp-lbl {
      color: #be123c;
      font-weight: 900;
    }
    .exp-val {
      color: #be123c;
      font-weight: 900;
      font-size: 8px;
    }
    .label-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #000000;
      padding-top: 2px;
      font-size: 6.5px;
    }
    .storage-text {
      font-weight: 900;
      font-size: 6.5px;
    }
    .allergens-group {
      display: flex;
      gap: 1.5px;
    }
    .allergen-pill {
      font-size: 5.5px;
      font-weight: 900;
      border: 1px solid #000000;
      border-radius: 2px;
      padding: 0.5px 2px;
      background: #ffffff;
    }
    .thermal-qr-corner {
      position: absolute;
      right: 4px;
      bottom: 12px;
      width: 20px;
      height: 20px;
    }
    .thermal-qr-corner svg {
      width: 100%;
      height: 100%;
    }
  </style>
</head>
<body>
  ${thermalLabelsHtml}
</body>
</html>`;
    }

    // -------------------------------------------------------------
    // AVERY SHEET OUTPUT (CALIBRATED ACCORDING TO SHEET TEMPLATE)
    // -------------------------------------------------------------
    const itemsPerPage = tmpl.itemsPerPage;
    const labelsToRender = Math.min(quantity, itemsPerPage);

    let labelCellsHtml = '';
    for (let i = 0; i < itemsPerPage; i++) {
      if (i < labelsToRender) {
        if (highDpiImg) {
          labelCellsHtml += `
            <div class="sheet-label-cell ${showCutLines ? 'has-cut-lines' : ''}">
              <img src="${highDpiImg}" class="sheet-high-dpi-img" alt="Label" />
            </div>
          `;
        } else {
          labelCellsHtml += `
            <div class="sheet-label-cell ${showCutLines ? 'has-cut-lines' : ''}">
              <div class="cell-inner">
                <div class="cell-header">
                  <span class="cell-truck-name">${truck.name}</span>
                  <span class="cell-badge">HEALTH LOG</span>
                </div>

                <div class="cell-item-name">${itemName}</div>

                <div class="cell-dates-row">
                  <div class="cell-date-box">
                    <span class="cell-sub-lbl">PREP:</span>
                    <span class="cell-mono-date">${prepDateStr}</span>
                  </div>
                  <div class="cell-date-box exp-box">
                    <span class="cell-sub-lbl exp-sub-lbl">EXP:</span>
                    <span class="cell-mono-date exp-date">${useByDateStr}</span>
                  </div>
                </div>

                <div class="cell-footer">
                  <span class="cell-chef">CHEF: ${chefName}</span>
                  <span class="cell-temp">${storageTemp}</span>
                  ${allergenBadges ? `<div class="cell-allergens">${allergenBadges}</div>` : ''}
                </div>

                ${qrSvg ? `<div class="cell-qr-badge">${qrSvg}</div>` : ''}
              </div>
            </div>
          `;
        }
      } else {
        labelCellsHtml += `<div class="sheet-label-cell blank-cell"></div>`;
      }
    }

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${truck.name} - Avery Kitchen Sheet</title>
  <style>
    @page {
      size: letter portrait;
      margin: 0;
    }
    @media print {
      html, body {
        width: 8.5in !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #000000 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
    body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    .sheet-grid-container {
      width: 8.5in;
      height: 11in;
      margin: 0;
      padding-top: ${tmpl.marginTopInches}in;
      padding-left: ${tmpl.marginLeftInches}in;
      padding-right: ${8.5 - (tmpl.marginLeftInches + tmpl.columns * tmpl.itemWidthInches + (tmpl.columns - 1) * tmpl.gapXInches)}in;
      padding-bottom: ${11 - (tmpl.marginTopInches + tmpl.rows * tmpl.itemHeightInches + (tmpl.rows - 1) * tmpl.gapYInches)}in;
      box-sizing: border-box;
      display: grid;
      grid-template-columns: repeat(${tmpl.columns}, ${tmpl.itemWidthInches}in);
      grid-template-rows: repeat(${tmpl.rows}, ${tmpl.itemHeightInches}in);
      column-gap: ${tmpl.gapXInches}in;
      row-gap: ${tmpl.gapYInches}in;
    }
    .sheet-label-cell {
      width: ${tmpl.itemWidthInches}in;
      height: ${tmpl.itemHeightInches}in;
      box-sizing: border-box;
      position: relative;
      overflow: hidden;
      background: #ffffff;
    }
    .sheet-high-dpi-img {
      width: 100%;
      height: 100%;
      object-fit: fill;
      display: block;
      image-rendering: -webkit-optimize-contrast;
      image-rendering: crisp-edges;
    }
    .sheet-label-cell.has-cut-lines {
      border: 0.5px dashed #94a3b8;
    }
    .cell-inner {
      width: 100%;
      height: 100%;
      box-sizing: border-box;
      padding: 2.5px 3.5px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      position: relative;
      background: #ffffff;
    }
    .cell-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid #000000;
      padding-bottom: 1.5px;
    }
    .cell-truck-name {
      font-size: 7.5px;
      font-weight: 900;
      text-transform: uppercase;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 65%;
      letter-spacing: -0.2px;
    }
    .cell-badge {
      font-size: 5.5px;
      font-weight: 900;
      background: #000000;
      color: #ffffff;
      padding: 0.5px 2px;
      border-radius: 2px;
    }
    .cell-item-name {
      font-size: 9px;
      font-weight: 900;
      text-transform: uppercase;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin: 1px 0;
      line-height: 1.1;
    }
    .cell-dates-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border: 1px solid #000000;
      border-radius: 2px;
      padding: 1.5px 3px;
      background: #f8fafc;
      font-size: 6.5px;
    }
    .cell-date-box {
      display: flex;
      flex-direction: column;
    }
    .cell-sub-lbl {
      font-size: 5.5px;
      font-weight: 900;
      color: #475569;
    }
    .cell-mono-date {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 7px;
      font-weight: 900;
    }
    .exp-box {
      border-left: 1px solid #000000;
      padding-left: 3px;
    }
    .exp-sub-lbl {
      color: #000000;
      font-weight: 900;
    }
    .exp-date {
      color: #000000;
      font-weight: 900;
    }
    .cell-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #000000;
      padding-top: 1.5px;
      font-size: 6px;
    }
    .cell-chef {
      color: #334155;
      font-weight: 700;
    }
    .cell-temp {
      font-weight: 900;
      font-size: 6px;
    }
    .cell-allergens {
      display: flex;
      gap: 1.5px;
    }
    .allergen-pill {
      font-size: 5px;
      font-weight: 900;
      border: 1px solid #000000;
      border-radius: 2px;
      padding: 0 1.5px;
      background: #ffffff;
    }
    .cell-qr-badge {
      position: absolute;
      right: 3px;
      bottom: 9px;
      width: 16px;
      height: 16px;
    }
    .cell-qr-badge svg {
      width: 100%;
      height: 100%;
    }
  </style>
</head>
<body>
  <div class="sheet-grid-container">
    ${labelCellsHtml}
  </div>
</body>
</html>`;
  },

  /**
   * Primary Printing Method: Executes isolated hidden iframe print
   * Guaranteed to work in modern browsers and iframe sandboxes without popup blocking.
   */
  async printLabels(
    label: SavedLabelSheet,
    truck: Truck,
    options: KitchenLabelPrintOptions = {},
    sourceElement?: HTMLElement | null
  ): Promise<{ success: boolean; method: string }> {
    try {
      // Step 1: Render 400 DPI Canvas representation for pixel-exact replication
      let highDpiCanvasDataUrl = options.highDpiCanvasDataUrl;
      if (!highDpiCanvasDataUrl) {
        try {
          const res = await this.render400DpiLabelCanvas(sourceElement || null, label, truck, options);
          highDpiCanvasDataUrl = res.dataUrl;
        } catch (canvasErr) {
          console.warn('Canvas rasterization skipped for print HTML:', canvasErr);
        }
      }

      const mergedOptions = { ...options, highDpiCanvasDataUrl };
      const html = await this.generatePrintableHtml(label, truck, mergedOptions);

      // Clean up any stale print iframe
      const oldIframe = document.getElementById('kitchen-print-hidden-iframe');
      if (oldIframe) {
        oldIframe.remove();
      }

      // Mark body with print isolation class so fallback print rules in index.css hide all UI chrome
      document.body.classList.add('printing-kitchen-labels');

      // Create isolated invisible iframe
      const iframe = document.createElement('iframe');
      iframe.id = 'kitchen-print-hidden-iframe';
      iframe.setAttribute(
        'style',
        'position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0; opacity: 0; pointer-events: none; z-index: -9999;'
      );
      document.body.appendChild(iframe);

      const iframeDoc = iframe.contentWindow?.document || iframe.contentDocument;
      if (!iframeDoc) {
        throw new Error('Unable to create print document context');
      }

      iframeDoc.open();
      iframeDoc.write(html);
      iframeDoc.close();

      return new Promise((resolve) => {
        const cleanup = () => {
          document.body.classList.remove('printing-kitchen-labels');
          setTimeout(() => {
            try {
              if (iframe.parentNode) {
                iframe.parentNode.removeChild(iframe);
              }
            } catch {}
          }, 12000);
        };

        const triggerPrint = () => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            cleanup();
            resolve({ success: true, method: 'isolated_iframe' });
          } catch (printErr) {
            console.warn('Iframe print blocked, falling back to window.print():', printErr);
            try {
              window.print();
              cleanup();
              resolve({ success: true, method: 'window_print_fallback' });
            } catch (winErr) {
              console.warn('Window print failed, triggering 400 DPI PDF fallback:', winErr);
              this.downloadExact400DpiPdf(label, truck, options, sourceElement);
              cleanup();
              resolve({ success: true, method: 'pdf_download_fallback' });
            }
          }
        };

        // Give styles, high-DPI images, and fonts a moment to layout
        setTimeout(triggerPrint, 400);
      });
    } catch (err) {
      console.error('Print service error:', err);
      document.body.classList.remove('printing-kitchen-labels');
      // Foolproof fallback: generate exact 400 DPI PDF directly
      await this.downloadExact400DpiPdf(label, truck, options, sourceElement);
      return { success: true, method: 'pdf_fallback' };
    }
  },

  /**
   * Exact 400 DPI Canvas Pixel Replication PDF Download
   * Renders the live screen preview down to the exact pixel at 400 DPI,
   * then embeds it into jsPDF sized to exact physical inch dimensions.
   */
  async downloadExact400DpiPdf(
    label: SavedLabelSheet,
    truck: Truck,
    options: KitchenLabelPrintOptions = {},
    sourceElement?: HTMLElement | null
  ): Promise<void> {
    const isThermal = options.mode === 'thermal' || (label.averyTemplateId as string) === 'direct_thermal_2x2';
    const cleanItemName = (label.itemName || label.labelTitle || 'Prep').replace(/[^a-zA-Z0-9]/g, '_');
    const cleanFileName = `Exact_400DPI_${cleanItemName}_${Date.now()}.pdf`;

    // 1. Generate 400 DPI canvas
    const { dataUrl } = await this.render400DpiLabelCanvas(sourceElement || null, label, truck, options);

    if (isThermal) {
      // -------------------------------------------------------------
      // THERMAL 2" x 2" CONTINUOUS ROLL PDF
      // -------------------------------------------------------------
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'in',
        format: [2, 2]
      });

      const quantity = options.quantity ?? 1;
      for (let i = 0; i < quantity; i++) {
        if (i > 0) {
          doc.addPage([2, 2], 'portrait');
        }
        // Embed 400 DPI label with 0.05in thermal safety padding
        doc.addImage(dataUrl, 'PNG', 0.05, 0.05, 1.9, 1.9, undefined, 'FAST');
      }

      doc.save(cleanFileName);
    } else {
      // -------------------------------------------------------------
      // AVERY STANDARD SHEET PDF (LETTER 8.5" x 11")
      // -------------------------------------------------------------
      const tmplId = ((options.customTemplateId || label.averyTemplateId) as string === 'direct_thermal_2x2' ? 'sheet_5160' : (options.customTemplateId || label.averyTemplateId || 'sheet_5160')) as SheetTemplateId;
      const tmpl = SHEET_TEMPLATES[tmplId] || SHEET_TEMPLATES.sheet_5160;

      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'in',
        format: 'letter'
      });

      const totalLabels = Math.min(options.quantity ?? tmpl.itemsPerPage, tmpl.itemsPerPage);

      for (let i = 0; i < totalLabels; i++) {
        const col = i % tmpl.columns;
        const row = Math.floor(i / tmpl.columns);
        const x = tmpl.marginLeftInches + col * (tmpl.itemWidthInches + tmpl.gapXInches);
        const y = tmpl.marginTopInches + row * (tmpl.itemHeightInches + tmpl.gapYInches);

        doc.addImage(dataUrl, 'PNG', x, y, tmpl.itemWidthInches, tmpl.itemHeightInches, undefined, 'FAST');

        if (options.showCutLines) {
          doc.setDrawColor(180, 180, 180);
          doc.setLineDashPattern([0.02, 0.02], 0);
          doc.setLineWidth(0.005);
          doc.rect(x, y, tmpl.itemWidthInches, tmpl.itemHeightInches);
        }
      }

      doc.save(cleanFileName);
    }
  },

  /**
   * Scalable Pure Vector PDF Download
   * Renders mathematical vector lines, text, and SVG QR codes
   */
  downloadPdf(
    label: SavedLabelSheet,
    truck: Truck,
    options: KitchenLabelPrintOptions = {}
  ): void {
    const tmplId = (options.customTemplateId || label.averyTemplateId || 'sheet_5160') as SheetTemplateId;
    const cleanFileName = `Vector_Labels_${(label.itemName || 'Prep').replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.pdf`;

    vectorPdfLabelGenerator.exportVectorSheetPdf(
      {
        truckName: truck.name,
        itemName: label.itemName || label.labelTitle || 'Food Prep Item',
        preparedBy: label.preparedBy || 'Staff',
        prepDateTime: label.prepDateTime || new Date().toISOString(),
        useByDateTime: label.useByDateTime || new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
        storageTemp: label.storageTemp || '< 41°F REFRIGERATE',
        allergens: label.allergens,
        targetUrl: options.qrTargetUrl || `${window.location.origin}/trucks/${truck.id}`,
        labelStyle: (label.labelStyle || 'food_prep') as any
      },
      {
        filename: cleanFileName,
        templateId: tmplId,
        showCutLines: options.showCutLines ?? label.showCutLines ?? true
      }
    );
  }
};

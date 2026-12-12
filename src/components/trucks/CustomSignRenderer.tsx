import React, { useState, useLayoutEffect, useRef, useMemo } from 'react';
import {
  CustomSignConfig,
  CustomSignCategory,
  CustomSignMenuItem,
  ResolvedSignAssets,
  SIGN_DIETARY_TAG_OPTIONS,
  SIGN_ALLERGEN_OPTIONS,
  formatSignPrice,
  getSignPhysicalDimensions,
  normalizeTemplateId,
  resolveSignPalette
} from '../../services/customSignEngine';
import { resolveBadgePreset } from '../../services/unifiedLabelEngine';

export interface CustomSignRendererProps {
  config: CustomSignConfig;
  assets: ResolvedSignAssets;
  innerRef?: React.Ref<HTMLDivElement>;
}

const FONT_OUTFIT = "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif";
const FONT_JAKARTA = "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";
const FONT_BEBAS = "'Bebas Neue', 'Oswald', 'Outfit', sans-serif";
const FONT_OSWALD = "'Oswald', 'Outfit', sans-serif";
const FONT_PLAYFAIR = "'Playfair Display', Georgia, serif";
const FONT_CORMORANT = "'Cormorant Garamond', 'Playfair Display', Georgia, serif";
const FONT_FRAUNCES = "'Fraunces', 'Playfair Display', Georgia, serif";

/**
 * Custom-drawn SVG botanical eucalyptus/olive corner ornament for Gala & Wedding signs
 */
const BotanicalCornerSvg: React.FC<{ color: string; flip?: boolean; size?: number }> = ({
  color,
  flip = false,
  size = 165
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 180 180"
    fill="none"
    style={{
      display: 'block',
      transform: flip ? 'rotate(180deg)' : undefined,
      opacity: 0.42
    }}
  >
    <path
      d="M14 166 C 22 108, 56 54, 152 20"
      stroke={color}
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M28 124 C 8 110, 12 86, 36 86 C 42 102, 40 116, 28 124 Z"
      stroke={color}
      strokeWidth="1.4"
      fill={color}
      fillOpacity="0.1"
    />
    <path
      d="M44 102 C 66 106, 78 124, 62 140 C 46 134, 38 118, 44 102 Z"
      stroke={color}
      strokeWidth="1.4"
      fill={color}
      fillOpacity="0.1"
    />
    <path
      d="M66 78 C 46 58, 54 34, 80 42 C 82 58, 76 70, 66 78 Z"
      stroke={color}
      strokeWidth="1.4"
      fill={color}
      fillOpacity="0.12"
    />
    <path
      d="M88 60 C 110 66, 120 84, 102 96 C 88 88, 82 74, 88 60 Z"
      stroke={color}
      strokeWidth="1.4"
      fill={color}
      fillOpacity="0.1"
    />
    <path
      d="M114 38 C 102 18, 122 8, 138 22 C 134 34, 126 40, 114 38 Z"
      stroke={color}
      strokeWidth="1.4"
      fill={color}
      fillOpacity="0.14"
    />
    <circle cx="96" cy="30" r="3" fill={color} fillOpacity="0.45" />
    <circle cx="50" cy="60" r="2.5" fill={color} fillOpacity="0.45" />
    <circle cx="136" cy="54" r="2.8" fill={color} fillOpacity="0.35" />
  </svg>
);

/**
 * Refined minimal editorial diamond divider
 */
const DiamondRule: React.FC<{ color: string; width?: number }> = ({ color, width = 180 }) => (
  <svg width={width} height="14" viewBox="0 0 180 14" fill="none" style={{ display: 'block' }}>
    <line x1="0" y1="7" x2="76" y2="7" stroke={color} strokeOpacity="0.45" strokeWidth="1.2" />
    <polygon points="90,1 96,7 90,13 84,7" fill={color} />
    <line x1="104" y1="7" x2="180" y2="7" stroke={color} strokeOpacity="0.45" strokeWidth="1.2" />
  </svg>
);

/**
 * Resolves dish dietary/allergen pills (including saved custom allergens from Kitchen Label Studio / Custom Sign Studio)
 */
function resolveTagChip(tagCode: string, fallbackBg: string, fallbackFg: string) {
  const signPreset = SIGN_DIETARY_TAG_OPTIONS.find((t) => t.code === tagCode);
  if (signPreset) {
    return { label: signPreset.code, bg: signPreset.bg, fg: signPreset.fg, border: 'transparent' };
  }
  const signAllergen = SIGN_ALLERGEN_OPTIONS.find(
    (a) => a.id.toLowerCase() === tagCode.toLowerCase() || a.label.toLowerCase() === tagCode.toLowerCase()
  );
  if (signAllergen) {
    return {
      label: signAllergen.label,
      bg: signAllergen.bg,
      fg: signAllergen.fg,
      border: signAllergen.border
    };
  }
  const custom = resolveBadgePreset(tagCode);
  if (custom) {
    return {
      label: custom.label,
      bg: custom.bg,
      fg: custom.fg,
      border: custom.border || 'transparent'
    };
  }
  return { label: tagCode, bg: fallbackBg, fg: fallbackFg, border: 'transparent' };
}

/**
 * Computes generous, readable menu typography sizes and scales every font, tag, allergen pill,
 * and gap smoothly by `bodyFit` (driven by real DOM overflow measurement in useLayoutEffect).
 */
function computeMenuTypography(
  config: CustomSignConfig,
  isSplitRail: boolean,
  bodyFit = 1
) {
  const paperBoost =
    config.paperSize === 'tabloid' ? 1.28 : config.paperSize === 'legal' ? 1.07 : 1.0;
  const userFactor =
    config.fontScale === 'compact'
      ? 0.85
      : config.fontScale === 'balanced'
      ? 1.0
      : config.fontScale === 'xlarge'
      ? 1.24
      : 1.12;

  const activeCategories = (config.categories || []).filter(
    (c) => c.title.trim().length > 0 || (c.items && c.items.length > 0)
  );
  const cols = config.columns === 2 ? 2 : 1;

  // Weight each dish by its actual content (description lines + tags row + allergens row)
  let weightedUnits = activeCategories.length * 0.85;
  for (const cat of activeCategories) {
    for (const it of cat.items || []) {
      let w = 1.0;
      if (config.showDescriptions && it.description?.trim()) {
        w += Math.min(1.4, (it.description.trim().length / 75) * 0.45);
      }
      if ((it.dietaryTags || []).length > 0) w += 0.35;
      if (config.showAllergens !== false && (it.allergens || []).length > 0) w += 0.42;
      weightedUnits += w;
    }
  }
  const effectivePerCol = weightedUnits / cols;

  let densityFactor = 1.0;
  if (effectivePerCol <= 5.5) densityFactor = 1.14;
  else if (effectivePerCol <= 8.5) densityFactor = 1.02;
  else if (effectivePerCol <= 12) densityFactor = 0.9;
  else if (effectivePerCol <= 16) densityFactor = 0.78;
  else if (effectivePerCol <= 22) densityFactor = 0.66;
  else densityFactor = Math.max(0.42, 13.5 / effectivePerCol);

  if (
    config.orientation === 'landscape' &&
    config.paperSize === 'letter' &&
    cols === 1 &&
    effectivePerCol > 6
  ) {
    densityFactor *= 0.84;
  }

  const px = (val: number, min: number, max: number) =>
    Number(Math.max(min, Math.min(max, val)).toFixed(2));

  const s = paperBoost * userFactor * densityFactor * bodyFit;
  return {
    paperBoost,
    scale: s,
    catTitlePx: px(26 * s, 8.5, 46),
    catSubPx: px(13.5 * s, 6.5, 22),
    itemNamePx: px(21.5 * s, 7.5, 38),
    pricePx: px(21.5 * s, 7.5, 38),
    descPx: px(14.2 * s, 6.2, 23),
    tagPx: px(10.5 * s, 5.2, 15),
    tagPadY: px(2 * s, 0.8, 4),
    tagPadX: px(7 * s, 3, 10),
    tagGap: px(4.5 * s, 2, 7),
    dishInnerGapPx: px(4 * s, 1.2, 8),
    itemGapPx: px(14.5 * s, 2.5, 26),
    catGapPx: px(22 * s, 4.5, 38),
    mealBannerPx: px(17.5 * s, 8, 26),
    mealBannerPadY: px(8 * s, 3, 13),
    mealBannerPadX: px(16 * s, 7, 24),
    bentoPadY: px(16 * s, 6, 24),
    bentoPadX: px(18 * s, 8, 26)
  };
}

/**
 * Renders a crisp, large Truck or Client Logo with transparent-PNG friendliness and dark-background safety.
 */
const LogoVisual: React.FC<{
  src: string;
  alt: string;
  heightPx: number;
  maxWidthPx: number;
  frameStyle: CustomSignConfig['logoFrameStyle'];
  onDarkBg: boolean;
  accentColor: string;
  caption?: string;
  captionColor?: string;
}> = ({
  src,
  alt,
  heightPx,
  maxWidthPx,
  frameStyle,
  onDarkBg,
  accentColor,
  caption,
  captionColor
}) => {
  const isCircle = frameStyle === 'circle';
  const isCard = frameStyle === 'rounded_card';

  const containerStyle: React.CSSProperties = isCircle
    ? {
        width: heightPx,
        height: heightPx,
        borderRadius: '9999px',
        backgroundColor: '#FFFFFF',
        border: `2.5px solid ${accentColor}`,
        padding: Math.round(heightPx * 0.08),
        boxShadow: onDarkBg
          ? '0 10px 28px rgba(0,0,0,0.38)'
          : '0 8px 22px rgba(15,23,42,0.1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0
      }
    : isCard
    ? {
        height: heightPx,
        minWidth: heightPx,
        maxWidth: maxWidthPx,
        borderRadius: Math.round(heightPx * 0.16),
        backgroundColor: '#FFFFFF',
        border: onDarkBg ? '1.5px solid rgba(255,255,255,0.28)' : `1.5px solid rgba(15,23,42,0.1)`,
        padding: `${Math.round(heightPx * 0.09)}px ${Math.round(heightPx * 0.14)}px`,
        boxShadow: onDarkBg
          ? '0 12px 30px rgba(0,0,0,0.36)'
          : '0 8px 22px rgba(15,23,42,0.08)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0
      }
    : {
        // Uncropped clean floating logo — if on dark surface, give a crisp luminous soft cushion so dark logos stay readable!
        height: heightPx,
        maxWidth: maxWidthPx,
        padding: onDarkBg ? `${Math.round(heightPx * 0.06)}px ${Math.round(heightPx * 0.12)}px` : 0,
        borderRadius: onDarkBg ? Math.round(heightPx * 0.14) : 0,
        backgroundColor: onDarkBg ? 'rgba(255,255,255,0.94)' : 'transparent',
        boxShadow: onDarkBg ? '0 10px 28px rgba(0,0,0,0.3)' : 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
        flexShrink: 0
      }}
    >
      <div style={containerStyle}>
        <img
          src={src}
          alt={alt}
          style={{
            maxWidth: '100%',
            maxHeight: '100%',
            width: isCircle ? '100%' : 'auto',
            height: isCircle ? '100%' : '100%',
            objectFit: 'contain',
            display: 'block'
          }}
        />
      </div>
      {caption ? (
        <div
          style={{
            fontFamily: FONT_OUTFIT,
            fontSize: Math.max(10, Math.round(heightPx * 0.105)),
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: captionColor || '#64748B',
            textAlign: 'center',
            lineHeight: 1.15,
            maxWidth: maxWidthPx
          }}
        >
          {caption}
        </div>
      ) : null}
    </div>
  );
};

/**
 * High-End Designer Sign Renderer (100% self-contained inline styles & vector ornaments for
 * razor-sharp live preview, html-to-image PDF/PNG capture, and native browser printing).
 */
export const CustomSignRenderer: React.FC<CustomSignRendererProps> = ({
  config,
  assets,
  innerRef
}) => {
  const dims = getSignPhysicalDimensions(config.paperSize, config.orientation);
  const templateId = normalizeTemplateId(config.themeId);
  const palette = resolveSignPalette(config);
  const isSplitRail = templateId === 'split_editorial';
  const isDarkBoard = templateId === 'craft_chalkboard';
  const isBento = templateId === 'sunlit_cards';
  const isMarquee = templateId === 'street_marquee';
  const isGala = templateId === 'gala_botanical';
  const isEditorial = templateId === 'editorial_bistro';

  // Real DOM Auto-Fit Measurement State (synchronously converges before paint so items/tags/allergens NEVER overflow!)
  const menuBodyRef = useRef<HTMLDivElement>(null);
  const railBodyRef = useRef<HTMLDivElement>(null);

  const fitResetKey = useMemo(
    () =>
      JSON.stringify({
        p: config.paperSize,
        o: config.orientation,
        t: templateId,
        f: config.fontScale,
        c: config.columns,
        sp: config.showPrices,
        sd: config.showDescriptions,
        sa: config.showAllergens,
        ap: config.allergenPrefix,
        mo: config.mealOptionsTagline,
        ab: config.announcementBody,
        hl: config.headlineText,
        sh: config.subheadlineText,
        eb: config.eyebrowText,
        ft: config.footerText,
        qr: config.showQrCode,
        qp: config.qrPlacement,
        qs: config.qrSize,
        ls: config.logoScale,
        tl: Boolean(config.showTruckLogo && assets.truckLogoDataUrl),
        cl: Boolean(config.showClientLogo && assets.clientLogoDataUrl),
        hp: Boolean(config.showHeroPhoto && assets.heroPhotoDataUrl),
        cats: config.categories
      }),
    [config, templateId, assets.truckLogoDataUrl, assets.clientLogoDataUrl, assets.heroPhotoDataUrl]
  );

  const [fitState, setFitState] = useState<{
    key: string;
    bodyFit: number;
    railFit: number;
    extraZoom: number;
    passes: number;
  }>({
    key: '',
    bodyFit: 1,
    railFit: 1,
    extraZoom: 1,
    passes: 0
  });

  // Reset fit multipliers immediately during render whenever sign content changes
  const activeBodyFit = fitState.key === fitResetKey ? fitState.bodyFit : 1;
  const activeRailFit = fitState.key === fitResetKey ? fitState.railFit : 1;
  const activeExtraZoom = fitState.key === fitResetKey ? fitState.extraZoom : 1;
  const activePasses = fitState.key === fitResetKey ? fitState.passes : 0;

  useLayoutEffect(() => {
    if (activePasses >= 16) return;

    let nextBodyFit = activeBodyFit;
    let nextRailFit = activeRailFit;
    let nextExtraZoom = activeExtraZoom;
    let changed = false;

    const menuEl = menuBodyRef.current;
    if (menuEl && menuEl.clientHeight > 20) {
      const sh = menuEl.scrollHeight;
      const ch = menuEl.clientHeight;
      if (sh > ch + 1) {
        if (nextBodyFit > 0.24) {
          const ratio = ch / sh;
          const damped = Math.min(0.94, Math.pow(ratio, 0.78));
          nextBodyFit = Math.max(0.24, Number((nextBodyFit * damped).toFixed(3)));
          changed = true;
        } else if (nextExtraZoom > 0.35) {
          nextExtraZoom = Math.max(0.35, Number(((ch / sh) * 0.98).toFixed(3)));
          changed = true;
        }
      }
    }

    const railEl = railBodyRef.current;
    if (railEl && railEl.clientHeight > 20) {
      const rsh = railEl.scrollHeight;
      const rch = railEl.clientHeight;
      if (rsh > rch + 1 && nextRailFit > 0.42) {
        const ratio = rch / rsh;
        const damped = Math.min(0.94, Math.pow(ratio, 0.78));
        nextRailFit = Math.max(0.42, Number((nextRailFit * damped).toFixed(3)));
        changed = true;
      }
    }

    if (changed) {
      setFitState({
        key: fitResetKey,
        bodyFit: nextBodyFit,
        railFit: nextRailFit,
        extraZoom: nextExtraZoom,
        passes: activePasses + 1
      });
    } else if (fitState.key !== fitResetKey) {
      setFitState({
        key: fitResetKey,
        bodyFit: 1,
        railFit: 1,
        extraZoom: 1,
        passes: 1
      });
    }
  }, [fitResetKey, activeBodyFit, activeRailFit, activeExtraZoom, activePasses, fitState.key]);

  const typo = computeMenuTypography(config, isSplitRail, activeBodyFit);
  const pb = typo.paperBoost;
  // Gently compact top header when menu is very dense so menu items get even more room
  const headerFit = activeBodyFit < 0.78 ? Math.max(0.68, 0.78 + (activeBodyFit - 0.78) * 0.45) : 1;

  const hasTruckLogo = Boolean(config.showTruckLogo && assets.truckLogoDataUrl);
  const hasClientLogo = Boolean(config.showClientLogo && assets.clientLogoDataUrl);
  const hasBothLogos = hasTruckLogo && hasClientLogo;
  const hasAnyLogo = hasTruckLogo || hasClientLogo;

  // Generous hero logo height (scales down gracefully if header/rail is packed)
  const logoScale = Math.min(1.65, Math.max(0.65, Number(config.logoScale || 1.15)));
  const baseLogoH = Math.round((hasBothLogos ? 94 : 112) * pb * logoScale * headerFit);
  const baseLogoMaxW = Math.round(baseLogoH * 2.1);

  const activeCategories = (config.categories || []).filter(
    (c) => c.title.trim().length > 0 || (c.items && c.items.length > 0)
  );

  const hasQr = Boolean(config.showQrCode && (assets.qrDataUrl || config.qrUrl?.trim()));
  const qrPlacement = config.qrPlacement || 'footer_right';
  const qrSizeMult =
    config.qrSize === 'compact' ? 0.8 : config.qrSize === 'large' ? 1.28 : 1.0;
  const qrPx = Math.round(86 * pb * qrSizeMult);

  const inkColor = isDarkBoard ? '#F8F5EE' : palette.ink;
  const mutedColor = isDarkBoard ? '#CBD5E1' : palette.muted;
  const accentColor = isDarkBoard && palette.accent === '#1C1917' ? '#E5A93C' : palette.accent;
  const headlineText = (config.headlineText || config.truckName || 'Our Menu').trim();
  const eyebrowText = (config.eyebrowText || '').trim();
  const subheadlineText = (config.subheadlineText || '').trim();
  const announcementText = (config.announcementBody || '').trim();
  const mealOptionsText = (config.mealOptionsTagline || '').trim();
  const footerText = (config.footerText || '').trim();
  const clientName = (config.clientName || '').trim();

  // Ensures html-to-image's baked getComputedStyle().cssText heights never lock text boxes to 1 line
  const flowHeightResetStyle = (
    <style>{`[data-flow="1"] { height: auto !important; min-height: 0 !important; }`}</style>
  );

  // Headline sizing scales boldly with paper size (and compacts gently on dense 20+ item menus)
  const headlineSizePx = Math.round(
    (isMarquee ? 54 : isGala ? 46 : isEditorial ? 44 : 40) *
      pb *
      headerFit *
      (headlineText.length > 26 ? 0.84 : 1.0)
  );

  // Reusable menu item renderer styled to match each architectural template
  const renderDishRow = (
    item: CustomSignMenuItem,
    centered = false
  ): React.ReactNode => {
    const priceStr = config.showPrices ? formatSignPrice(item.price) : '';
    const tags = (item.dietaryTags || []).filter(Boolean).slice(0, 6);
    const allergens =
      config.showAllergens !== false ? (item.allergens || []).filter(Boolean).slice(0, 8) : [];
    const allergenPrefix =
      config.allergenPrefix !== undefined ? config.allergenPrefix : 'Contains:';

    return (
      <div
        key={item.id}
        data-flow="1"
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          gap: typo.dishInnerGapPx,
          textAlign: centered ? 'center' : 'left'
        }}
      >
        <div
          data-flow="1"
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: centered ? 'center' : 'space-between',
            width: '100%',
            gap: 12,
            flexWrap: 'nowrap'
          }}
        >
          <div
            data-flow="1"
            style={{
              flex: centered ? '0 1 auto' : '1 1 0%',
              minWidth: 0,
              width: centered ? '100%' : undefined,
              fontFamily: isGala
                ? FONT_CORMORANT
                : isEditorial
                ? FONT_PLAYFAIR
                : isDarkBoard
                ? FONT_FRAUNCES
                : FONT_OUTFIT,
              fontSize: isGala ? Math.round(typo.itemNamePx * 1.15) : typo.itemNamePx,
              fontWeight: isGala || isEditorial ? 700 : 800,
              color: inkColor,
              lineHeight: 1.18,
              letterSpacing: isMarquee ? '0.01em' : '-0.01em'
            }}
          >
            {item.name || 'Menu Item'}
            {centered && priceStr ? (
              <span
                style={{
                  marginLeft: 10,
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(typo.pricePx * 0.9),
                  fontWeight: 700,
                  color: accentColor
                }}
              >
                · {priceStr}
              </span>
            ) : null}
          </div>

          {!centered && priceStr ? (
            isBento ? (
              <span
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(typo.pricePx * 0.86),
                  fontWeight: 800,
                  color: palette.primary,
                  backgroundColor: palette.accentSoft,
                  padding: '2px 10px',
                  borderRadius: 999,
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                {priceStr}
              </span>
            ) : (
              <span
                style={{
                  fontFamily: isMarquee ? FONT_OSWALD : FONT_OUTFIT,
                  fontSize: typo.pricePx,
                  fontWeight: 800,
                  color: accentColor,
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                {priceStr}
              </span>
            )
          ) : null}
        </div>

        {config.showDescriptions && item.description?.trim() ? (
          <div
            data-flow="1"
            style={{
              width: centered ? '88%' : '100%',
              fontFamily: isGala ? FONT_CORMORANT : FONT_JAKARTA,
              fontStyle: isGala ? 'italic' : 'normal',
              fontSize: isGala ? Math.round(typo.descPx * 1.18) : typo.descPx,
              fontWeight: 500,
              color: mutedColor,
              lineHeight: 1.38,
              maxWidth: centered ? '88%' : '100%',
              margin: centered ? '0 auto' : undefined
            }}
          >
            {item.description}
          </div>
        ) : null}

        {tags.length > 0 || allergens.length > 0 ? (
          <div
            data-flow="1"
            style={{
              display: 'flex',
              flexDirection: 'column',
              width: '100%',
              alignItems: centered ? 'center' : 'flex-start',
              gap: Math.max(2, typo.tagGap * 0.85),
              marginTop: 1
            }}
          >
            {tags.length > 0 ? (
              <div
                data-flow="1"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  width: '100%',
                  justifyContent: centered ? 'center' : 'flex-start',
                  gap: typo.tagGap
                }}
              >
                {tags.map((code) => {
                  const chip = resolveTagChip(code, palette.accentSoft, accentColor);
                  return (
                    <span
                      key={code}
                      style={{
                        display: 'inline-block',
                        whiteSpace: 'nowrap',
                        fontFamily: FONT_OUTFIT,
                        fontSize: typo.tagPx,
                        fontWeight: 800,
                        letterSpacing: '0.05em',
                        padding: `${typo.tagPadY}px ${typo.tagPadX}px`,
                        borderRadius: 999,
                        backgroundColor: chip.bg,
                        color: chip.fg,
                        lineHeight: 1.2
                      }}
                    >
                      {chip.label}
                    </span>
                  );
                })}
              </div>
            ) : null}

            {allergens.length > 0 ? (
              <div
                data-flow="1"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: centered ? 'center' : 'flex-start',
                  gap: typo.tagGap
                }}
              >
                {allergenPrefix.trim() ? (
                  <span
                    style={{
                      display: 'inline-block',
                      whiteSpace: 'nowrap',
                      fontFamily: FONT_OUTFIT,
                      fontSize: Math.max(5, Number((typo.tagPx * 0.94).toFixed(2))),
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      color: isDarkBoard ? '#FBBF24' : '#9A3412',
                      marginRight: 1
                    }}
                  >
                    {allergenPrefix.trim()}
                  </span>
                ) : null}
                {allergens.map((algCode) => {
                  const chip = resolveTagChip(algCode, '#FEF2F2', '#991B1B');
                  return (
                    <span
                      key={algCode}
                      style={{
                        display: 'inline-block',
                        whiteSpace: 'nowrap',
                        fontFamily: FONT_OUTFIT,
                        fontSize: typo.tagPx,
                        fontWeight: 800,
                        letterSpacing: '0.03em',
                        padding: `${typo.tagPadY}px ${typo.tagPadX}px`,
                        borderRadius: Math.max(3, Math.round(typo.tagPx * 0.55)),
                        backgroundColor: chip.bg,
                        color: chip.fg,
                        border: `1px solid ${chip.border || '#FCA5A5'}`,
                        lineHeight: 1.2
                      }}
                    >
                      {chip.label}
                    </span>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  };

  // Reusable Category Section renderer styled per template
  const renderCategoryBlock = (
    cat: CustomSignCategory,
    catIndex: number
  ): React.ReactNode => {
    const centered = isGala;

    if (isBento) {
      return (
        <div
          key={cat.id}
          data-flow="1"
          style={{
            width: '100%',
            backgroundColor: '#FFFFFF',
            borderRadius: Math.max(8, Math.round(16 * typo.scale)),
            padding: `${typo.bentoPadY}px ${typo.bentoPadX}px`,
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.06)',
            border: '1px solid rgba(15, 23, 42, 0.06)',
            borderTop: `${Math.max(2, Math.round(4 * typo.scale))}px solid ${accentColor}`,
            display: 'flex',
            flexDirection: 'column',
            gap: typo.itemGapPx,
            breakInside: 'avoid'
          }}
        >
          <div style={{ borderBottom: '1px solid rgba(15,23,42,0.08)', paddingBottom: 8 }}>
            <div
              style={{
                fontFamily: FONT_OUTFIT,
                fontSize: typo.catTitlePx,
                fontWeight: 900,
                letterSpacing: '0.02em',
                color: palette.primary,
                textTransform: 'uppercase',
                lineHeight: 1.1
              }}
            >
              {cat.title}
            </div>
            {cat.subtitle?.trim() ? (
              <div
                style={{
                  fontFamily: FONT_JAKARTA,
                  fontSize: typo.catSubPx,
                  fontWeight: 600,
                  color: palette.muted,
                  marginTop: 3
                }}
              >
                {cat.subtitle}
              </div>
            ) : null}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: typo.itemGapPx }}>
            {(cat.items || []).map((item) => renderDishRow(item, false))}
          </div>
        </div>
      );
    }

    return (
      <div
        key={cat.id}
        data-flow="1"
        style={{
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: typo.itemGapPx,
          breakInside: 'avoid'
        }}
      >
        {/* Category Header styled per template */}
        {isMarquee ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span
                style={{
                  display: 'inline-block',
                  backgroundColor: accentColor,
                  color: '#FFFFFF',
                  fontFamily: FONT_BEBAS,
                  fontSize: Math.round(typo.catTitlePx * 1.18),
                  letterSpacing: '0.08em',
                  padding: `${Math.round(3 * pb)}px ${Math.round(14 * pb)}px ${Math.round(1 * pb)}px`,
                  borderRadius: 4,
                  lineHeight: 1.05
                }}
              >
                {cat.title}
              </span>
              <div
                style={{
                  flex: 1,
                  height: 3,
                  backgroundColor: palette.primary,
                  opacity: 0.14,
                  borderRadius: 99
                }}
              />
            </div>
            {cat.subtitle?.trim() ? (
              <div
                style={{
                  fontFamily: FONT_JAKARTA,
                  fontSize: typo.catSubPx,
                  fontWeight: 600,
                  color: mutedColor,
                  marginTop: 2
                }}
              >
                {cat.subtitle}
              </div>
            ) : null}
          </div>
        ) : isSplitRail ? (
          <div
            style={{
              borderBottom: `2px solid ${accentColor}`,
              paddingBottom: 7,
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 10
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <span
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(typo.catTitlePx * 0.62),
                  fontWeight: 800,
                  color: accentColor,
                  letterSpacing: '0.08em'
                }}
              >
                0{catIndex + 1}
              </span>
              <span
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: typo.catTitlePx,
                  fontWeight: 900,
                  color: palette.primary,
                  textTransform: 'uppercase',
                  letterSpacing: '0.03em',
                  lineHeight: 1.08
                }}
              >
                {cat.title}
              </span>
            </div>
            {cat.subtitle?.trim() ? (
              <span
                style={{
                  fontFamily: FONT_JAKARTA,
                  fontSize: typo.catSubPx,
                  fontStyle: 'italic',
                  color: mutedColor
                }}
              >
                {cat.subtitle}
              </span>
            ) : null}
          </div>
        ) : isGala ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 5,
              marginBottom: 2
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%' }}>
              <div
                style={{
                  flex: 1,
                  height: 1,
                  backgroundColor: accentColor,
                  opacity: 0.45
                }}
              />
              <div
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(typo.catTitlePx * 0.85),
                  fontWeight: 700,
                  letterSpacing: '0.24em',
                  textTransform: 'uppercase',
                  color: accentColor,
                  textAlign: 'center'
                }}
              >
                {cat.title}
              </div>
              <div
                style={{
                  flex: 1,
                  height: 1,
                  backgroundColor: accentColor,
                  opacity: 0.45
                }}
              />
            </div>
            {cat.subtitle?.trim() ? (
              <div
                style={{
                  fontFamily: FONT_CORMORANT,
                  fontStyle: 'italic',
                  fontSize: Math.round(typo.catSubPx * 1.18),
                  color: mutedColor
                }}
              >
                {cat.subtitle}
              </div>
            ) : null}
          </div>
        ) : isDarkBoard ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              borderBottom: `1.5px solid rgba(255,255,255,0.16)`,
              paddingBottom: 8
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  transform: 'rotate(45deg)',
                  backgroundColor: accentColor,
                  display: 'inline-block',
                  flexShrink: 0
                }}
              />
              <div
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: typo.catTitlePx,
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: accentColor,
                  lineHeight: 1.08
                }}
              >
                {cat.title}
              </div>
            </div>
            {cat.subtitle?.trim() ? (
              <div
                style={{
                  fontFamily: FONT_JAKARTA,
                  fontSize: typo.catSubPx,
                  color: '#94A3B8',
                  paddingLeft: 18
                }}
              >
                {cat.subtitle}
              </div>
            ) : null}
          </div>
        ) : (
          /* Editorial Bistro */
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              borderBottom: `1.5px solid ${palette.primary}`,
              paddingBottom: 6
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
              <div
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(typo.catTitlePx * 0.92),
                  fontWeight: 800,
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  color: accentColor,
                  lineHeight: 1.1
                }}
              >
                {cat.title}
              </div>
              {cat.subtitle?.trim() ? (
                <div
                  style={{
                    fontFamily: FONT_PLAYFAIR,
                    fontStyle: 'italic',
                    fontSize: typo.catSubPx,
                    color: mutedColor
                  }}
                >
                  {cat.subtitle}
                </div>
              ) : null}
            </div>
          </div>
        )}

        {/* Dishes in category */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: typo.itemGapPx }}>
          {(cat.items || []).map((item) => renderDishRow(item, centered))}
        </div>
      </div>
    );
  };

  // Co-branded Logo Lockup helper (Side-by-Side or Split Corners)
  const renderLogoLockup = (onDarkBg: boolean, compact?: boolean) => {
    if (!hasAnyLogo) return null;
    const h = compact ? Math.round(baseLogoH * 0.86) : baseLogoH;
    const maxW = compact ? Math.round(baseLogoMaxW * 0.85) : baseLogoMaxW;
    const capCol = onDarkBg ? 'rgba(255,255,255,0.72)' : mutedColor;

    if (hasBothLogos && assets.truckLogoDataUrl && assets.clientLogoDataUrl) {
      return (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent:
              config.coBrandingLayout === 'split_corners' ? 'space-between' : 'center',
            gap: Math.round(24 * pb),
            width: '100%'
          }}
        >
          <LogoVisual
            src={assets.truckLogoDataUrl}
            alt={config.truckName}
            heightPx={h}
            maxWidthPx={maxW}
            frameStyle={config.logoFrameStyle}
            onDarkBg={onDarkBg}
            accentColor={accentColor}
            caption={config.truckName}
            captionColor={capCol}
          />

          {config.coBrandingLayout !== 'split_corners' ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 6,
                flexShrink: 0
              }}
            >
              <div
                style={{
                  width: 1.5,
                  height: Math.round(h * 0.24),
                  backgroundColor: accentColor,
                  opacity: 0.45
                }}
              />
              <div
                style={{
                  width: Math.round(28 * pb),
                  height: Math.round(28 * pb),
                  borderRadius: 999,
                  backgroundColor: onDarkBg ? 'rgba(255,255,255,0.12)' : palette.accentSoft,
                  border: `1.5px solid ${accentColor}`,
                  color: onDarkBg ? '#FFFFFF' : accentColor,
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(16 * pb),
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                ×
              </div>
              <div
                style={{
                  width: 1.5,
                  height: Math.round(h * 0.24),
                  backgroundColor: accentColor,
                  opacity: 0.45
                }}
              />
            </div>
          ) : null}

          <LogoVisual
            src={assets.clientLogoDataUrl}
            alt={clientName || 'Client Partner'}
            heightPx={h}
            maxWidthPx={maxW}
            frameStyle={config.logoFrameStyle}
            onDarkBg={onDarkBg}
            accentColor={accentColor}
            caption={clientName || undefined}
            captionColor={capCol}
          />
        </div>
      );
    }

    const singleUrl = (hasTruckLogo ? assets.truckLogoDataUrl : assets.clientLogoDataUrl) || '';
    const singleCaption = hasClientLogo && !hasTruckLogo ? clientName : undefined;
    return (
      <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
        <LogoVisual
          src={singleUrl}
          alt={hasTruckLogo ? config.truckName : clientName || 'Logo'}
          heightPx={h}
          maxWidthPx={Math.round(maxW * 1.25)}
          frameStyle={config.logoFrameStyle}
          onDarkBg={onDarkBg}
          accentColor={accentColor}
          caption={singleCaption}
          captionColor={capCol}
        />
      </div>
    );
  };

  // Optional Spotlight QR Card in body
  const renderSpotlightQr = () => {
    if (!hasQr || qrPlacement !== 'spotlight_body') return null;
    const spotPx = Math.round(148 * pb * qrSizeMult);
    return (
      <div
        style={{
          alignSelf: 'center',
          display: 'flex',
          alignItems: 'center',
          gap: Math.round(20 * pb),
          padding: `${Math.round(14 * pb)}px ${Math.round(22 * pb)}px`,
          borderRadius: Math.round(18 * pb),
          backgroundColor: isDarkBoard ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
          border: `1.5px solid ${accentColor}`,
          boxShadow: isDarkBoard ? 'none' : '0 8px 24px rgba(15,23,42,0.07)'
        }}
      >
        <div
          style={{
            backgroundColor: '#FFFFFF',
            padding: 8,
            borderRadius: 12,
            border: '1px solid rgba(15,23,42,0.1)',
            flexShrink: 0
          }}
        >
          {assets.qrDataUrl ? (
            <img
              src={assets.qrDataUrl}
              alt="QR Code"
              style={{ width: spotPx, height: spotPx, display: 'block' }}
            />
          ) : null}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxWidth: 260 }}>
          <div
            style={{
              fontFamily: FONT_OUTFIT,
              fontSize: Math.round(20 * pb),
              fontWeight: 900,
              color: accentColor,
              lineHeight: 1.15
            }}
          >
            {config.qrCaption || 'Scan for Live Menu & Ordering'}
          </div>
          <div
            style={{
              fontFamily: FONT_JAKARTA,
              fontSize: Math.round(13 * pb),
              color: mutedColor,
              lineHeight: 1.35
            }}
          >
            Point your smartphone camera at the code to view dishes, allergens &amp; schedule.
          </div>
        </div>
      </div>
    );
  };

  // Footer with optional QR (for standard full-width layouts)
  const renderFooterBar = () => {
    const showFooterQr = hasQr && qrPlacement !== 'spotlight_body';
    if (!footerText && !showFooterQr) return null;

    if (showFooterQr && qrPlacement === 'footer_center') {
      return (
        <div
          style={{
            flexShrink: 0,
            paddingTop: Math.round(12 * pb),
            borderTop: isDarkBoard
              ? '1px solid rgba(255,255,255,0.14)'
              : '1px solid rgba(15,23,42,0.12)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              padding: 6,
              borderRadius: 10,
              border: `1.5px solid ${accentColor}`
            }}
          >
            {assets.qrDataUrl ? (
              <img
                src={assets.qrDataUrl}
                alt="QR"
                style={{ width: qrPx, height: qrPx, display: 'block' }}
              />
            ) : null}
          </div>
          {config.qrCaption ? (
            <div
              style={{
                fontFamily: FONT_OUTFIT,
                fontSize: Math.round(14 * pb),
                fontWeight: 800,
                color: accentColor
              }}
            >
              {config.qrCaption}
            </div>
          ) : null}
          {footerText ? (
            <div
              style={{
                fontFamily: FONT_JAKARTA,
                fontSize: Math.round(12 * pb),
                fontWeight: 600,
                color: mutedColor,
                textAlign: 'center'
              }}
            >
              {footerText}
            </div>
          ) : null}
        </div>
      );
    }

    return (
      <div
        style={{
          flexShrink: 0,
          paddingTop: Math.round(12 * pb),
          borderTop: isDarkBoard
            ? '1px solid rgba(255,255,255,0.14)'
            : '1px solid rgba(15,23,42,0.12)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: showFooterQr ? 'space-between' : 'center',
          gap: 18
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            textAlign: showFooterQr ? 'left' : 'center'
          }}
        >
          {showFooterQr && config.qrCaption ? (
            <div
              style={{
                fontFamily: FONT_OUTFIT,
                fontSize: Math.round(15 * pb),
                fontWeight: 800,
                color: accentColor,
                letterSpacing: '0.02em'
              }}
            >
              {config.qrCaption}
            </div>
          ) : null}
          {footerText ? (
            <div
              style={{
                fontFamily: FONT_JAKARTA,
                fontSize: Math.round(12.5 * pb),
                fontWeight: 600,
                color: mutedColor,
                lineHeight: 1.35
              }}
            >
              {footerText}
            </div>
          ) : null}
        </div>

        {showFooterQr ? (
          <div
            style={{
              backgroundColor: '#FFFFFF',
              padding: 6,
              borderRadius: 10,
              border: `1.5px solid ${accentColor}`,
              boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
              flexShrink: 0
            }}
          >
            {assets.qrDataUrl ? (
              <img
                src={assets.qrDataUrl}
                alt="QR Code"
                style={{ width: qrPx, height: qrPx, display: 'block' }}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    );
  };

  // Prominent Meal Options Tagline Banner (e.g. "Choose 2 Items") rendered directly above menu categories
  const renderMealOptionsBanner = () => {
    if (!mealOptionsText) return null;

    if (isSplitRail) {
      return (
        <div
          data-flow="1"
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: Math.round(10 * pb),
            padding: `${typo.mealBannerPadY}px ${typo.mealBannerPadX}px`,
            borderRadius: Math.max(5, Math.round(9 * typo.scale)),
            backgroundColor: palette.accentSoft,
            borderLeft: `${Math.max(3, Math.round(5 * typo.scale))}px solid ${accentColor}`,
            flexShrink: 0
          }}
        >
          <span
            style={{
              fontFamily: FONT_OUTFIT,
              fontSize: typo.mealBannerPx,
              fontWeight: 900,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: palette.primary,
              lineHeight: 1.15
            }}
          >
            {mealOptionsText}
          </span>
        </div>
      );
    }

    return (
      <div
        data-flow="1"
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          flexShrink: 0
        }}
      >
        <div
          style={{
            flex: 1,
            maxWidth: Math.round(90 * pb),
            height: 1.5,
            backgroundColor: accentColor,
            opacity: 0.45
          }}
        />
        <div
          data-flow="1"
          style={{
            padding: `${Math.max(3, typo.mealBannerPadY * 0.75)}px ${typo.mealBannerPadX}px`,
            borderRadius: 999,
            backgroundColor: isDarkBoard ? 'rgba(255,255,255,0.1)' : palette.accentSoft,
            border: `1.5px solid ${accentColor}`,
            fontFamily: FONT_OUTFIT,
            fontSize: Number((typo.mealBannerPx * 0.94).toFixed(2)),
            fontWeight: 900,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: isDarkBoard ? '#FFFFFF' : palette.primary,
            textAlign: 'center',
            lineHeight: 1.15
          }}
        >
          {mealOptionsText}
        </div>
        <div
          style={{
            flex: 1,
            maxWidth: Math.round(90 * pb),
            height: 1.5,
            backgroundColor: accentColor,
            opacity: 0.45
          }}
        />
      </div>
    );
  };

  // Auto-Fitting Menu Body Zone (shared across ALL 6 templates!)
  const renderMenuGrid = () => {
    const useTwoCols = config.columns === 2;

    return (
      <div
        ref={menuBodyRef}
        style={{
          flex: '1 1 0%',
          minHeight: 0,
          width: '100%',
          overflow: 'hidden'
        }}
      >
        <div
          data-flow="1"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: Math.max(4, Math.round(14 * typo.scale)),
            width: activeExtraZoom < 1 ? `${(100 / activeExtraZoom).toFixed(2)}%` : '100%',
            transform: activeExtraZoom < 1 ? `scale(${activeExtraZoom})` : undefined,
            transformOrigin: 'top left'
          }}
        >
          {renderMealOptionsBanner()}
          {activeCategories.length > 0 ? (
            <div
              data-flow="1"
              style={{
                display: 'grid',
                gridTemplateColumns: useTwoCols ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
                columnGap: Math.round((isSplitRail ? 26 : 32) * pb),
                rowGap: typo.catGapPx,
                alignItems: 'start',
                width: '100%'
              }}
            >
              {activeCategories.map((cat, idx) => renderCategoryBlock(cat, idx))}
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  // ==========================================================================
  // TEMPLATE 1: EXECUTIVE SPLIT-RAIL (Asymmetric 34% / 66% Architectural Agency)
  // ==========================================================================
  if (isSplitRail) {
    const railWidthPct = config.orientation === 'landscape' ? '31%' : '35%';
    const rf = activeRailFit;
    const railLogoH = Math.round((hasBothLogos ? 86 : 114) * pb * logoScale * rf);

    return (
      <div
        ref={innerRef}
        style={{
          width: dims.canvasWidth,
          height: dims.canvasHeight,
          backgroundColor: palette.paper,
          display: 'flex',
          flexDirection: 'row',
          overflow: 'hidden',
          position: 'relative',
          fontFamily: FONT_JAKARTA
        }}
      >
        {flowHeightResetStyle}
        {/* LEFT ARCHITECTURAL BRAND RAIL (Auto-Fitted via railBodyRef) */}
        <div
          ref={railBodyRef}
          style={{
            width: railWidthPct,
            height: '100%',
            background: `linear-gradient(165deg, ${palette.primary} 0%, ${palette.primaryDeep} 100%)`,
            color: '#FFFFFF',
            padding: `${Math.round(32 * pb * rf)}px ${Math.round(24 * pb)}px`,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: Math.round(14 * pb * rf),
            position: 'relative',
            overflow: 'hidden',
            flexShrink: 0
          }}
        >
          {/* Subtle architectural dot-grid overlay */}
          <svg
            width="100%"
            height="100%"
            style={{ position: 'absolute', inset: 0, opacity: 0.08, pointerEvents: 'none' }}
          >
            <defs>
              <pattern id="split-dots" width="22" height="22" patternUnits="userSpaceOnUse">
                <circle cx="3" cy="3" r="1.4" fill="#FFFFFF" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#split-dots)" />
          </svg>

          {/* Optional blended food/event photo in rail background */}
          {flowHeightResetStyle}
        {config.showHeroPhoto && assets.heroPhotoDataUrl ? (
            <img
              src={assets.heroPhotoDataUrl}
              alt=""
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: 0.16,
                mixBlendMode: 'luminosity',
                pointerEvents: 'none'
              }}
            />
          ) : null}

          {/* Top & Middle Rail Content: Huge Co-Branded Logos + Event Headline */}
          <div
            data-flow="1"
            style={{
              position: 'relative',
              zIndex: 1,
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: Math.round(14 * pb * rf)
            }}
          >
            {eyebrowText ? (
              <div
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(11 * pb),
                  fontWeight: 800,
                  letterSpacing: '0.2em',
                  textTransform: 'uppercase',
                  padding: '6px 14px',
                  borderRadius: 999,
                  backgroundColor: accentColor,
                  color: '#FFFFFF'
                }}
              >
                {eyebrowText}
              </div>
            ) : null}

            {/* Stacked Hero Logos in Rail */}
            {hasAnyLogo ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: Math.round(12 * pb),
                  width: '100%',
                  marginTop: 4
                }}
              >
                {hasTruckLogo && assets.truckLogoDataUrl ? (
                  <LogoVisual
                    src={assets.truckLogoDataUrl}
                    alt={config.truckName}
                    heightPx={railLogoH}
                    maxWidthPx={Math.round(dims.canvasWidth * 0.27)}
                    frameStyle={config.logoFrameStyle}
                    onDarkBg={true}
                    accentColor={accentColor}
                    caption={hasBothLogos ? config.truckName : undefined}
                    captionColor="rgba(255,255,255,0.72)"
                  />
                ) : null}

                {hasBothLogos ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      width: '80%'
                    }}
                  >
                    <div style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.28)' }} />
                    <span
                      style={{
                        fontFamily: FONT_OUTFIT,
                        fontSize: Math.round(14 * pb),
                        fontWeight: 800,
                        color: accentColor
                      }}
                    >
                      ×
                    </span>
                    <div style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.28)' }} />
                  </div>
                ) : null}

                {hasClientLogo && assets.clientLogoDataUrl ? (
                  <LogoVisual
                    src={assets.clientLogoDataUrl}
                    alt={clientName || 'Client Partner'}
                    heightPx={railLogoH}
                    maxWidthPx={Math.round(dims.canvasWidth * 0.27)}
                    frameStyle={config.logoFrameStyle}
                    onDarkBg={true}
                    accentColor={accentColor}
                    caption={clientName || undefined}
                    captionColor="rgba(255,255,255,0.82)"
                  />
                ) : null}
              </div>
            ) : null}

            <div
              style={{
                width: 48,
                height: 3,
                backgroundColor: accentColor,
                borderRadius: 99,
                marginTop: 4
              }}
            />

            <div
              data-flow="1"
              style={{
                width: '100%',
                fontFamily: FONT_OUTFIT,
                fontSize: Number((30 * pb * rf * (headlineText.length > 22 ? 0.85 : 1)).toFixed(2)),
                fontWeight: 900,
                lineHeight: 1.12,
                letterSpacing: '-0.02em',
                color: '#FFFFFF'
              }}
            >
              {headlineText}
            </div>

            {subheadlineText ? (
              <div
                data-flow="1"
                style={{
                  width: '100%',
                  fontFamily: FONT_JAKARTA,
                  fontSize: Number((13.5 * pb * rf).toFixed(2)),
                  fontWeight: 500,
                  color: 'rgba(255,255,255,0.82)',
                  lineHeight: 1.4,
                  overflowWrap: 'anywhere'
                }}
              >
                {subheadlineText}
              </div>
            ) : null}

            {announcementText ? (
              <div
                data-flow="1"
                style={{
                  width: '100%',
                  padding: `${Math.round(11 * pb * rf)}px ${Math.round(13 * pb * rf)}px`,
                  borderRadius: 12,
                  backgroundColor: 'rgba(255,255,255,0.09)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  fontFamily: FONT_JAKARTA,
                  fontSize: Number((12.5 * pb * rf).toFixed(2)),
                  fontWeight: 600,
                  color: '#FFFFFF',
                  lineHeight: 1.38
                }}
              >
                {announcementText}
              </div>
            ) : null}
          </div>

          {/* Bottom Rail: Integrated QR Code Card */}
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
              flexShrink: 0
            }}
          >
            {hasQr && assets.qrDataUrl ? (
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  padding: Math.round(9 * rf),
                  borderRadius: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 5,
                  boxShadow: '0 10px 26px rgba(0,0,0,0.28)'
                }}
              >
                <img
                  src={assets.qrDataUrl}
                  alt="QR"
                  style={{
                    width: Math.round(90 * pb * qrSizeMult * rf),
                    height: Math.round(90 * pb * qrSizeMult * rf),
                    display: 'block'
                  }}
                />
                {config.qrCaption ? (
                  <div
                    style={{
                      fontFamily: FONT_OUTFIT,
                      fontSize: Math.round(10.5 * pb),
                      fontWeight: 800,
                      color: palette.primary,
                      textAlign: 'center',
                      maxWidth: 130,
                      lineHeight: 1.15
                    }}
                  >
                    {config.qrCaption}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {/* RIGHT EDITORIAL MENU CANVAS (Auto-Fitted via renderMenuGrid -> menuBodyRef) */}
        <div
          style={{
            flex: 1,
            height: '100%',
            padding: `${Math.round(34 * pb)}px ${Math.round(36 * pb)}px ${Math.round(26 * pb)}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: Math.round(14 * pb),
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          {/* Top thin accent bar */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: Math.round(8 * pb),
              backgroundColor: accentColor
            }}
          />

          {renderMenuGrid()}

          {footerText ? (
            <div
              style={{
                flexShrink: 0,
                paddingTop: Math.round(10 * pb),
                borderTop: '1px solid rgba(15,23,42,0.1)',
                fontFamily: FONT_JAKARTA,
                fontSize: Math.round(12 * pb),
                fontWeight: 600,
                color: mutedColor
              }}
            >
              {footerText}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // ==========================================================================
  // TEMPLATE 2: BOLD STREET MARQUEE (Angled Dark Header + Massive Window Type)
  // ==========================================================================
  if (isMarquee) {
    return (
      <div
        ref={innerRef}
        style={{
          width: dims.canvasWidth,
          height: dims.canvasHeight,
          backgroundColor: palette.paper,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
          fontFamily: FONT_JAKARTA
        }}
      >
        {/* Full-Bleed Sculpted Angled Hero Header */}
        {flowHeightResetStyle}
        <div
          style={{
            position: 'relative',
            background: `linear-gradient(135deg, ${palette.primary} 0%, ${palette.primaryDeep} 100%)`,
            color: '#FFFFFF',
            padding: `${Math.round(30 * pb)}px ${Math.round(44 * pb)}px ${Math.round(44 * pb)}px`,
            overflow: 'hidden',
            flexShrink: 0
          }}
        >
          {/* Optional blended truck/food hero photo */}
          {flowHeightResetStyle}
        {config.showHeroPhoto && assets.heroPhotoDataUrl ? (
            <img
              src={assets.heroPhotoDataUrl}
              alt=""
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: 0.22,
                pointerEvents: 'none'
              }}
            />
          ) : null}

          {/* Subtle radial glow behind header */}
          <div
            style={{
              position: 'absolute',
              top: '-30%',
              right: '-10%',
              width: '55%',
              height: '160%',
              background: `radial-gradient(circle, ${accentColor}38 0%, transparent 70%)`,
              pointerEvents: 'none'
            }}
          />

          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: Math.round(12 * pb)
            }}
          >
            {renderLogoLockup(true)}

            {eyebrowText ? (
              <div
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(12 * pb),
                  fontWeight: 800,
                  letterSpacing: '0.22em',
                  textTransform: 'uppercase',
                  color: '#FFFFFF',
                  backgroundColor: accentColor,
                  padding: '5px 16px',
                  borderRadius: 4
                }}
              >
                {eyebrowText}
              </div>
            ) : null}

            <div
              data-flow="1"
              style={{
                width: '100%',
                fontFamily: FONT_BEBAS,
                fontSize: Math.round(headlineSizePx * 1.18),
                letterSpacing: '0.06em',
                lineHeight: 1.02,
                color: '#FFFFFF'
              }}
            >
              {headlineText}
            </div>

            {subheadlineText ? (
              <div
                data-flow="1"
                style={{
                  width: '100%',
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(15 * pb),
                  fontWeight: 600,
                  color: 'rgba(255,255,255,0.82)',
                  letterSpacing: '0.04em'
                }}
              >
                {subheadlineText}
              </div>
            ) : null}
          </div>

          {/* Crisp Angled Architectural Slash into Paper */}
          <svg
            viewBox="0 0 1000 44"
            preserveAspectRatio="none"
            style={{
              position: 'absolute',
              bottom: -1,
              left: 0,
              width: '100%',
              height: Math.round(26 * pb),
              display: 'block',
              zIndex: 3
            }}
          >
            <polygon points="0,44 1000,6 1000,44" fill={palette.paper} />
            <polygon points="0,40 1000,2 1000,8 0,44" fill={accentColor} />
          </svg>
        </div>

        {/* Main Body */}
        <div
          style={{
            flex: 1,
            padding: `${Math.round(22 * pb)}px ${Math.round(44 * pb)}px ${Math.round(28 * pb)}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: Math.round(20 * pb),
            overflow: 'hidden'
          }}
        >
          {announcementText ? (
            <div
              style={{
                padding: `${Math.round(12 * pb)}px ${Math.round(18 * pb)}px`,
                borderRadius: 12,
                backgroundColor: palette.accentSoft,
                borderLeft: `5px solid ${accentColor}`,
                fontFamily: FONT_OUTFIT,
                fontSize: Math.round(15 * pb),
                fontWeight: 700,
                color: palette.primary,
                lineHeight: 1.35
              }}
            >
              {announcementText}
            </div>
          ) : null}

          {renderSpotlightQr()}
          {renderMenuGrid()}
          {renderFooterBar()}
        </div>
      </div>
    );
  }

  // ==========================================================================
  // TEMPLATE 3: MODERN BENTO CARDS (Curved Header + Elevated Floating Cards)
  // ==========================================================================
  if (isBento) {
    return (
      <div
        ref={innerRef}
        style={{
          width: dims.canvasWidth,
          height: dims.canvasHeight,
          backgroundColor: '#F3F0EA',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
          fontFamily: FONT_JAKARTA
        }}
      >
        {/* Curved Organic Studio Header */}
        {flowHeightResetStyle}
        <div
          style={{
            position: 'relative',
            background: `linear-gradient(135deg, ${palette.primary} 0%, ${palette.primaryDeep} 100%)`,
            color: '#FFFFFF',
            padding: `${Math.round(28 * pb)}px ${Math.round(40 * pb)}px ${Math.round(44 * pb)}px`,
            flexShrink: 0,
            overflow: 'hidden'
          }}
        >
          {flowHeightResetStyle}
        {config.showHeroPhoto && assets.heroPhotoDataUrl ? (
            <img
              src={assets.heroPhotoDataUrl}
              alt=""
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: 0.2,
                pointerEvents: 'none'
              }}
            />
          ) : null}

          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: Math.round(10 * pb)
            }}
          >
            {renderLogoLockup(true)}
            {eyebrowText ? (
              <span
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(11.5 * pb),
                  fontWeight: 800,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  padding: '4px 14px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(255,255,255,0.16)',
                  border: '1px solid rgba(255,255,255,0.28)',
                  color: '#FFFFFF'
                }}
              >
                {eyebrowText}
              </span>
            ) : null}
            <div
              data-flow="1"
              style={{
                width: '100%',
                fontFamily: FONT_OUTFIT,
                fontSize: headlineSizePx,
                fontWeight: 900,
                letterSpacing: '-0.02em',
                lineHeight: 1.08,
                color: '#FFFFFF'
              }}
            >
              {headlineText}
            </div>
            {subheadlineText ? (
              <div
                data-flow="1"
                style={{
                  width: '100%',
                  fontFamily: FONT_JAKARTA,
                  fontSize: Math.round(14.5 * pb),
                  fontWeight: 500,
                  color: 'rgba(255,255,255,0.85)'
                }}
              >
                {subheadlineText}
              </div>
            ) : null}
          </div>

          <svg
            viewBox="0 0 1000 36"
            preserveAspectRatio="none"
            style={{
              position: 'absolute',
              bottom: -1,
              left: 0,
              width: '100%',
              height: Math.round(24 * pb),
              display: 'block',
              zIndex: 3
            }}
          >
            <path d="M0,12 Q500,44 1000,12 L1000,36 L0,36 Z" fill="#F3F0EA" />
          </svg>
        </div>

        {/* Floating Bento Menu Cards Body */}
        <div
          style={{
            flex: 1,
            padding: `${Math.round(16 * pb)}px ${Math.round(34 * pb)}px ${Math.round(24 * pb)}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: Math.round(16 * pb),
            overflow: 'hidden'
          }}
        >
          {announcementText ? (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: 14,
                padding: `${Math.round(12 * pb)}px ${Math.round(18 * pb)}px`,
                border: `1.5px solid ${accentColor}`,
                fontFamily: FONT_OUTFIT,
                fontSize: Math.round(14.5 * pb),
                fontWeight: 700,
                color: palette.primary,
                textAlign: 'center',
                boxShadow: '0 6px 18px rgba(15,23,42,0.05)'
              }}
            >
              {announcementText}
            </div>
          ) : null}

          {renderSpotlightQr()}
          {renderMenuGrid()}
          {renderFooterBar()}
        </div>
      </div>
    );
  }

  // ==========================================================================
  // TEMPLATE 4: GRAND EVENT & GALA (Botanical Fine Line Art + Curved Arch)
  // ==========================================================================
  if (isGala) {
    return (
      <div
        ref={innerRef}
        style={{
          width: dims.canvasWidth,
          height: dims.canvasHeight,
          backgroundColor: palette.paper,
          padding: Math.round(30 * pb),
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
          fontFamily: FONT_CORMORANT
        }}
      >
        {/* Fine Botanical Corner Sprays */}
        {flowHeightResetStyle}
        <div style={{ position: 'absolute', top: 10, left: 10, pointerEvents: 'none' }}>
          <BotanicalCornerSvg color={accentColor} size={Math.round(160 * pb)} />
        </div>
        <div style={{ position: 'absolute', bottom: 10, right: 10, pointerEvents: 'none' }}>
          <BotanicalCornerSvg color={accentColor} flip size={Math.round(160 * pb)} />
        </div>

        {/* Refined Arched Inner Frame */}
        <div
          style={{
            flex: 1,
            border: config.showBorderFrame !== false ? `1.5px solid ${accentColor}` : 'none',
            borderRadius:
              config.showBorderFrame !== false
                ? `${Math.round(dims.canvasWidth * 0.22)}px ${Math.round(dims.canvasWidth * 0.22)}px 16px 16px`
                : 0,
            padding: `${Math.round(34 * pb)}px ${Math.round(44 * pb)}px ${Math.round(26 * pb)}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: Math.round(18 * pb),
            position: 'relative',
            zIndex: 1,
            overflow: 'hidden'
          }}
        >
          {/* Centered Gala Header */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: Math.round(10 * pb)
            }}
          >
            {renderLogoLockup(false)}

            {eyebrowText ? (
              <div
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(11.5 * pb),
                  fontWeight: 700,
                  letterSpacing: '0.28em',
                  textTransform: 'uppercase',
                  color: accentColor,
                  marginTop: 4
                }}
              >
                {eyebrowText}
              </div>
            ) : null}

            <div
              data-flow="1"
              style={{
                width: '100%',
                fontFamily: FONT_CORMORANT,
                fontSize: Math.round(headlineSizePx * 1.15),
                fontWeight: 700,
                color: inkColor,
                lineHeight: 1.06
              }}
            >
              {headlineText}
            </div>

            {subheadlineText ? (
              <div
                data-flow="1"
                style={{
                  width: '100%',
                  fontFamily: FONT_CORMORANT,
                  fontStyle: 'italic',
                  fontSize: Math.round(20 * pb),
                  fontWeight: 600,
                  color: mutedColor
                }}
              >
                {subheadlineText}
              </div>
            ) : null}

            <DiamondRule color={accentColor} width={Math.round(180 * pb)} />
          </div>

          {announcementText ? (
            <div
              style={{
                fontFamily: FONT_CORMORANT,
                fontStyle: 'italic',
                fontSize: Math.round(18 * pb),
                fontWeight: 600,
                color: inkColor,
                textAlign: 'center',
                padding: `${Math.round(8 * pb)}px ${Math.round(20 * pb)}px`,
                backgroundColor: palette.accentSoft,
                borderRadius: 10
              }}
            >
              {announcementText}
            </div>
          ) : null}

          {renderSpotlightQr()}
          {renderMenuGrid()}
          {renderFooterBar()}
        </div>
      </div>
    );
  }

  // ==========================================================================
  // TEMPLATE 5: ARTISAN CHARCOAL BOARD (Rich Dark Bistro / TV Display)
  // ==========================================================================
  if (isDarkBoard) {
    return (
      <div
        ref={innerRef}
        style={{
          width: dims.canvasWidth,
          height: dims.canvasHeight,
          background: 'radial-gradient(circle at 50% 0%, #23252D 0%, #141519 65%, #0F1013 100%)',
          color: '#F8F5EE',
          padding: Math.round(28 * pb),
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
          fontFamily: FONT_JAKARTA
        }}
      >
        {flowHeightResetStyle}
        {config.showHeroPhoto && assets.heroPhotoDataUrl ? (
          <img
            src={assets.heroPhotoDataUrl}
            alt=""
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '32%',
              objectFit: 'cover',
              opacity: 0.16,
              maskImage: 'linear-gradient(to bottom, black 20%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to bottom, black 20%, transparent 100%)',
              pointerEvents: 'none'
            }}
          />
        ) : null}

        <div
          style={{
            flex: 1,
            border:
              config.showBorderFrame !== false
                ? `1.5px solid rgba(255,255,255,0.16)`
                : 'none',
            borderRadius: 16,
            padding: `${Math.round(28 * pb)}px ${Math.round(36 * pb)}px ${Math.round(24 * pb)}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: Math.round(20 * pb),
            position: 'relative',
            zIndex: 1,
            overflow: 'hidden'
          }}
        >
          {/* Header */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: Math.round(10 * pb)
            }}
          >
            {renderLogoLockup(true)}
            {eyebrowText ? (
              <div
                style={{
                  fontFamily: FONT_OUTFIT,
                  fontSize: Math.round(11.5 * pb),
                  fontWeight: 800,
                  letterSpacing: '0.26em',
                  textTransform: 'uppercase',
                  color: accentColor,
                  marginTop: 4
                }}
              >
                {eyebrowText}
              </div>
            ) : null}
            <div
              data-flow="1"
              style={{
                width: '100%',
                fontFamily: FONT_FRAUNCES,
                fontSize: headlineSizePx,
                fontWeight: 800,
                color: '#FFFFFF',
                lineHeight: 1.08
              }}
            >
              {headlineText}
            </div>
            {subheadlineText ? (
              <div
                data-flow="1"
                style={{
                  width: '100%',
                  fontFamily: FONT_JAKARTA,
                  fontSize: Math.round(14.5 * pb),
                  fontWeight: 500,
                  color: '#CBD5E1'
                }}
              >
                {subheadlineText}
              </div>
            ) : null}
            <DiamondRule color={accentColor} width={Math.round(200 * pb)} />
          </div>

          {announcementText ? (
            <div
              style={{
                padding: `${Math.round(12 * pb)}px ${Math.round(18 * pb)}px`,
                borderRadius: 12,
                backgroundColor: 'rgba(255,255,255,0.06)',
                border: `1px solid ${accentColor}`,
                fontFamily: FONT_OUTFIT,
                fontSize: Math.round(14.5 * pb),
                fontWeight: 600,
                color: '#F8FAFC',
                textAlign: 'center'
              }}
            >
              {announcementText}
            </div>
          ) : null}

          {renderSpotlightQr()}
          {renderMenuGrid()}
          {renderFooterBar()}
        </div>
      </div>
    );
  }

  // ==========================================================================
  // TEMPLATE 6 (DEFAULT): ATELIER BISTRO (Magazine Editorial — Zero Box Clutter!)
  // ==========================================================================
  return (
    <div
      ref={innerRef}
      style={{
        width: dims.canvasWidth,
        height: dims.canvasHeight,
        backgroundColor: palette.paper,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        position: 'relative',
        fontFamily: FONT_JAKARTA
      }}
    >
      {/* Sleek Magazine Top Color Strip */}
      {flowHeightResetStyle}
      <div
        style={{
          height: Math.round(10 * pb),
          width: '100%',
          background: `linear-gradient(90deg, ${palette.primary} 0%, ${accentColor} 100%)`,
          flexShrink: 0
        }}
      />

      {/* Optional subtle editorial food photo banner strip at top */}
      {config.showHeroPhoto && assets.heroPhotoDataUrl ? (
        <div
          style={{
            height: Math.round(115 * pb),
            width: '100%',
            position: 'relative',
            overflow: 'hidden',
            flexShrink: 0
          }}
        >
          <img
            src={assets.heroPhotoDataUrl}
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: `linear-gradient(to bottom, transparent 40%, ${palette.paper} 100%)`
            }}
          />
        </div>
      ) : null}

      <div
        style={{
          flex: 1,
          padding: `${Math.round(30 * pb)}px ${Math.round(48 * pb)}px ${Math.round(30 * pb)}px`,
          display: 'flex',
          flexDirection: 'column',
          gap: Math.round(20 * pb),
          overflow: 'hidden'
        }}
      >
        {/* Editorial Hero Header */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: Math.round(10 * pb)
          }}
        >
          {renderLogoLockup(false)}

          {eyebrowText ? (
            <div
              style={{
                fontFamily: FONT_OUTFIT,
                fontSize: Math.round(11.5 * pb),
                fontWeight: 800,
                letterSpacing: '0.26em',
                textTransform: 'uppercase',
                color: accentColor,
                marginTop: 4
              }}
            >
              {eyebrowText}
            </div>
          ) : null}

          <div
            data-flow="1"
            style={{
              width: '100%',
              fontFamily: FONT_PLAYFAIR,
              fontSize: headlineSizePx,
              fontWeight: 800,
              color: palette.primary,
              lineHeight: 1.08,
              letterSpacing: '-0.015em'
            }}
          >
            {headlineText}
          </div>

          {subheadlineText ? (
            <div
              data-flow="1"
              style={{
                width: '100%',
                fontFamily: FONT_JAKARTA,
                fontSize: Math.round(14.5 * pb),
                fontWeight: 500,
                color: mutedColor
              }}
            >
              {subheadlineText}
            </div>
          ) : null}

          <div style={{ marginTop: 4 }}>
            <DiamondRule color={accentColor} width={Math.round(220 * pb)} />
          </div>
        </div>

        {announcementText ? (
          <div
            style={{
              padding: `${Math.round(12 * pb)}px ${Math.round(20 * pb)}px`,
              borderRadius: 12,
              backgroundColor: palette.accentSoft,
              borderLeft: `4px solid ${accentColor}`,
              fontFamily: FONT_PLAYFAIR,
              fontStyle: 'italic',
              fontSize: Math.round(16 * pb),
              fontWeight: 600,
              color: palette.primary,
              textAlign: 'center'
            }}
          >
            {announcementText}
          </div>
        ) : null}

        {renderSpotlightQr()}
        {renderMenuGrid()}
        {renderFooterBar()}
      </div>
    </div>
  );
};

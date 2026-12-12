/**
 * Comprehensive Browser & Client Telemetry Extractor
 * Safely extracts 100% of client-accessible metadata from the visitor's browser environment.
 */

export interface DeepClientMetadata {
  // 1. Session & Identity
  session: {
    sessionId: string;
    visitorToken: string;
    timestamp: number;
    isoDate: string;
    currentUrl: string;
    currentPath: string;
    referrer: string;
    referrerDomain: string;
    authUid?: string;
    authEmail?: string;
    authRole?: string;
  };

  // 2. Display, Screen & Color Architecture
  display: {
    screenWidth: number;
    screenHeight: number;
    screenResolution: string;
    availableWidth: number;
    availableHeight: number;
    availableResolution: string;
    windowInnerWidth: number;
    windowInnerHeight: number;
    windowOuterWidth: number;
    windowOuterHeight: number;
    devicePixelRatio: number;
    colorDepth: number;
    pixelDepth: number;
    colorGamut: 'p3' | 'srgb' | 'rec2020' | 'unknown';
    colorScheme: 'dark' | 'light' | 'no-preference';
    reducedMotion: boolean;
    orientationType: string;
    orientationAngle: number;
  };

  // 3. Hardware, CPU & Device Computing
  hardware: {
    cpuCores: number;
    deviceMemoryGb: number | string;
    maxTouchPoints: number;
    hasTouchScreen: boolean;
    pointerType: 'fine' | 'coarse' | 'none';
    canHover: boolean;
    deviceType: 'mobile' | 'tablet' | 'desktop' | 'bot';
  };

  // 4. GPU & WebGL Graphics Pipeline
  gpu: {
    webGlSupported: boolean;
    webGl2Supported: boolean;
    unmaskedVendor: string;
    unmaskedRenderer: string;
    maxTextureSize: number;
    maxRenderBufferSize: number;
    extensionCount: number;
  };

  // 5. Network, Connection & Bandwidth
  network: {
    isOnline: boolean;
    effectiveType?: string; // '4g', '3g', '2g', 'slow-2g'
    downlinkMbps?: number;
    rttMs?: number;
    saveData?: boolean;
    ip?: string;
    city?: string;
    region?: string;
    country?: string;
    postal?: string;
    isp?: string;
  };

  // 6. Navigation, Performance & Memory
  performance: {
    pageLoadTimeMs: number;
    domInteractiveMs: number;
    domCompleteMs: number;
    dnsLookupMs: number;
    tcpHandshakeMs: number;
    jsHeapUsedMb?: string;
    jsHeapTotalMb?: string;
  };

  // 7. Storage, Permissions & Web APIs
  storageAndApis: {
    cookiesEnabled: boolean;
    localStorageAvailable: boolean;
    sessionStorageAvailable: boolean;
    indexedDbAvailable: boolean;
    serviceWorkerAvailable: boolean;
    notificationPermission: string;
    geolocationAvailable: boolean;
    webAudioAvailable: boolean;
    speechSynthesisAvailable: boolean;
  };

  // 8. Localization & Regionalization
  locale: {
    timezone: string;
    timezoneOffsetMinutes: number;
    timezoneOffsetFormatted: string;
    primaryLanguage: string;
    acceptedLanguages: string[];
    calendarSystem: string;
    numberingSystem: string;
    timeFormatExample: string;
  };

  // 9. Security & Bot Heuristics
  security: {
    isWebdriver: boolean;
    isHeadlessChrome: boolean;
    hasPhantomLeaks: boolean;
    hasSeleniumLeaks: boolean;
    isBot: boolean;
    botScore: number;
    botFlags: string[];
  };

  // 10. User Agent & Navigator Strings
  rawStrings: {
    userAgent: string;
    platform: string;
    vendor: string;
    appVersion: string;
  };
}

export function extractFullClientMetadata(
  sessionId: string,
  visitorToken: string,
  userAuth?: { uid?: string; email?: string; role?: string },
  geoCache?: { ip?: string; city?: string; region?: string; country?: string; postal?: string; isp?: string }
): DeepClientMetadata {
  const isBrowser = typeof window !== 'undefined';
  const nav = isBrowser ? navigator : ({} as any);
  const scr = isBrowser ? window.screen : ({} as any);

  // 1. Session & Identity
  const referrer = isBrowser ? document.referrer || '' : '';
  let referrerDomain = 'direct';
  if (referrer) {
    try {
      referrerDomain = new URL(referrer).hostname;
    } catch (e) {}
  }

  // 2. Display
  let colorGamut: 'p3' | 'srgb' | 'rec2020' | 'unknown' = 'unknown';
  let colorScheme: 'dark' | 'light' | 'no-preference' = 'no-preference';
  let reducedMotion = false;
  let pointerType: 'fine' | 'coarse' | 'none' = 'none';
  let canHover = false;

  if (isBrowser && window.matchMedia) {
    if (window.matchMedia('(color-gamut: p3)').matches) colorGamut = 'p3';
    else if (window.matchMedia('(color-gamut: srgb)').matches) colorGamut = 'srgb';
    else if (window.matchMedia('(color-gamut: rec2020)').matches) colorGamut = 'rec2020';

    if (window.matchMedia('(prefers-color-scheme: dark)').matches) colorScheme = 'dark';
    else if (window.matchMedia('(prefers-color-scheme: light)').matches) colorScheme = 'light';

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) reducedMotion = true;

    if (window.matchMedia('(pointer: fine)').matches) pointerType = 'fine';
    else if (window.matchMedia('(pointer: coarse)').matches) pointerType = 'coarse';

    if (window.matchMedia('(hover: hover)').matches) canHover = true;
  }

  const orientationType = scr.orientation ? scr.orientation.type : 'unknown';
  const orientationAngle = scr.orientation ? scr.orientation.angle : 0;

  // 3. Hardware & CPU
  const cpuCores = nav.hardwareConcurrency || 4;
  const deviceMemoryGb = (nav as any).deviceMemory || 'Not exposed (privacy)';
  const maxTouchPoints = nav.maxTouchPoints || 0;
  const hasTouchScreen = ('ontouchstart' in (isBrowser ? window : {})) || maxTouchPoints > 0;

  const uaLower = (nav.userAgent || '').toLowerCase();
  let deviceType: 'mobile' | 'tablet' | 'desktop' | 'bot' = 'desktop';
  if (/googlebot|bingbot|yandex|spider|crawl|headless/i.test(uaLower)) {
    deviceType = 'bot';
  } else if (/ipad|tablet|(android(?!.*mobile))/i.test(uaLower)) {
    deviceType = 'tablet';
  } else if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(uaLower)) {
    deviceType = 'mobile';
  }

  // 4. GPU & WebGL Pipeline
  let webGlSupported = false;
  let webGl2Supported = false;
  let unmaskedVendor = 'Unknown';
  let unmaskedRenderer = 'Unknown';
  let maxTextureSize = 0;
  let maxRenderBufferSize = 0;
  let extensionCount = 0;

  if (isBrowser) {
    try {
      const canvas = document.createElement('canvas');
      const gl = (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as WebGLRenderingContext;
      if (gl) {
        webGlSupported = true;
        const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbgExt) {
          unmaskedVendor = gl.getParameter(dbgExt.UNMASKED_VENDOR_WEBGL) || 'Generic GPU';
          unmaskedRenderer = gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || 'Generic GPU';
        }
        maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
        maxRenderBufferSize = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 0;
        extensionCount = gl.getSupportedExtensions()?.length || 0;
      }

      const gl2 = canvas.getContext('webgl2');
      if (gl2) webGl2Supported = true;
    } catch (e) {}
  }

  // 5. Network & Connection
  const conn = (nav as any).connection || (nav as any).mozConnection || (nav as any).webkitConnection;
  const effectiveType = conn?.effectiveType;
  const downlinkMbps = conn?.downlink;
  const rttMs = conn?.rtt;
  const saveData = conn?.saveData;
  const isOnline = isBrowser ? nav.onLine : true;

  // 6. Navigation Performance
  let pageLoadTimeMs = 0;
  let domInteractiveMs = 0;
  let domCompleteMs = 0;
  let dnsLookupMs = 0;
  let tcpHandshakeMs = 0;
  let jsHeapUsedMb: string | undefined;
  let jsHeapTotalMb: string | undefined;

  if (isBrowser && window.performance) {
    const timing = window.performance.timing;
    if (timing && timing.navigationStart) {
      if (timing.loadEventEnd > 0) {
        pageLoadTimeMs = Math.max(0, timing.loadEventEnd - timing.navigationStart);
      }
      if (timing.domInteractive > 0) {
        domInteractiveMs = Math.max(0, timing.domInteractive - timing.navigationStart);
      }
      if (timing.domComplete > 0) {
        domCompleteMs = Math.max(0, timing.domComplete - timing.navigationStart);
      }
      if (timing.domainLookupEnd > 0 && timing.domainLookupStart > 0) {
        dnsLookupMs = Math.max(0, timing.domainLookupEnd - timing.domainLookupStart);
      }
      if (timing.connectEnd > 0 && timing.connectStart > 0) {
        tcpHandshakeMs = Math.max(0, timing.connectEnd - timing.connectStart);
      }
    }

    const mem = (window.performance as any).memory;
    if (mem) {
      jsHeapUsedMb = (mem.usedJSHeapSize / (1024 * 1024)).toFixed(1);
      jsHeapTotalMb = (mem.totalJSHeapSize / (1024 * 1024)).toFixed(1);
    }
  }

  // 7. Storage & APIs
  let localStorageAvailable = false;
  let sessionStorageAvailable = false;
  let indexedDbAvailable = false;

  if (isBrowser) {
    try {
      localStorage.setItem('__bft_probe', '1');
      localStorage.removeItem('__bft_probe');
      localStorageAvailable = true;
    } catch (e) {}

    try {
      sessionStorage.setItem('__bft_probe', '1');
      sessionStorage.removeItem('__bft_probe');
      sessionStorageAvailable = true;
    } catch (e) {}

    indexedDbAvailable = typeof window.indexedDB !== 'undefined';
  }

  const cookiesEnabled = isBrowser ? nav.cookieEnabled : false;
  const serviceWorkerAvailable = isBrowser && ('serviceWorker' in nav);
  const notificationPermission = isBrowser && ('Notification' in window) ? (Notification as any).permission : 'not_supported';
  const geolocationAvailable = isBrowser && ('geolocation' in nav);
  const webAudioAvailable = isBrowser && ('AudioContext' in window || 'webkitAudioContext' in window);
  const speechSynthesisAvailable = isBrowser && ('speechSynthesis' in window);

  // 8. Localization
  const tz = isBrowser ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' : 'UTC';
  const tzOffset = isBrowser ? new Date().getTimezoneOffset() : 0;
  const tzOffsetHours = Math.abs(Math.floor(tzOffset / 60));
  const tzOffsetMins = Math.abs(tzOffset % 60);
  const tzOffsetFormatted = `UTC${tzOffset <= 0 ? '+' : '-'}${String(tzOffsetHours).padStart(2, '0')}:${String(tzOffsetMins).padStart(2, '0')}`;
  const intlOpts = isBrowser ? Intl.DateTimeFormat().resolvedOptions() : { calendar: 'gregory', numberingSystem: 'latn' };

  // 9. Security & Bot Checks
  const isWebdriver = isBrowser ? Boolean((nav as any).webdriver) : false;
  const isHeadlessChrome = uaLower.includes('headlesschrome');
  const hasPhantomLeaks = isBrowser && Boolean((window as any).callPhantom || (window as any)._phantom);
  const hasSeleniumLeaks = isBrowser && Boolean((window as any).__nightmare || (window as any).__selenium_unwrapped);

  let botScore = 0;
  const botFlags: string[] = [];
  if (isWebdriver) { botScore += 85; botFlags.push('navigator.webdriver=true'); }
  if (isHeadlessChrome) { botScore += 90; botFlags.push('Headless Chrome Signature'); }
  if (hasPhantomLeaks) { botScore += 95; botFlags.push('PhantomJS Global Leaks'); }
  if (hasSeleniumLeaks) { botScore += 95; botFlags.push('Selenium Automation Hooks'); }
  if (scr.width === 0 || scr.height === 0) { botScore += 70; botFlags.push('Zero Screen Geometry'); }

  const isBot = botScore >= 50;

  return {
    session: {
      sessionId: sessionId || 'unknown',
      visitorToken: visitorToken || 'unknown',
      timestamp: Date.now(),
      isoDate: new Date().toISOString(),
      currentUrl: isBrowser ? window.location.href : '',
      currentPath: isBrowser ? window.location.pathname : '',
      referrer,
      referrerDomain,
      authUid: userAuth?.uid,
      authEmail: userAuth?.email,
      authRole: userAuth?.role
    },
    display: {
      screenWidth: scr.width || 0,
      screenHeight: scr.height || 0,
      screenResolution: `${scr.width || 0}x${scr.height || 0}`,
      availableWidth: scr.availWidth || 0,
      availableHeight: scr.availHeight || 0,
      availableResolution: `${scr.availWidth || 0}x${scr.availHeight || 0}`,
      windowInnerWidth: isBrowser ? window.innerWidth : 0,
      windowInnerHeight: isBrowser ? window.innerHeight : 0,
      windowOuterWidth: isBrowser ? window.outerWidth : 0,
      windowOuterHeight: isBrowser ? window.outerHeight : 0,
      devicePixelRatio: isBrowser ? window.devicePixelRatio || 1 : 1,
      colorDepth: scr.colorDepth || 24,
      pixelDepth: scr.pixelDepth || 24,
      colorGamut,
      colorScheme,
      reducedMotion,
      orientationType,
      orientationAngle
    },
    hardware: {
      cpuCores,
      deviceMemoryGb,
      maxTouchPoints,
      hasTouchScreen,
      pointerType,
      canHover,
      deviceType
    },
    gpu: {
      webGlSupported,
      webGl2Supported,
      unmaskedVendor,
      unmaskedRenderer,
      maxTextureSize,
      maxRenderBufferSize,
      extensionCount
    },
    network: {
      isOnline,
      effectiveType,
      downlinkMbps,
      rttMs,
      saveData,
      ip: geoCache?.ip || 'Pending/Cached',
      city: geoCache?.city,
      region: geoCache?.region,
      country: geoCache?.country,
      postal: geoCache?.postal,
      isp: geoCache?.isp
    },
    performance: {
      pageLoadTimeMs,
      domInteractiveMs,
      domCompleteMs,
      dnsLookupMs,
      tcpHandshakeMs,
      jsHeapUsedMb,
      jsHeapTotalMb
    },
    storageAndApis: {
      cookiesEnabled,
      localStorageAvailable,
      sessionStorageAvailable,
      indexedDbAvailable,
      serviceWorkerAvailable,
      notificationPermission,
      geolocationAvailable,
      webAudioAvailable,
      speechSynthesisAvailable
    },
    locale: {
      timezone: tz,
      timezoneOffsetMinutes: tzOffset,
      timezoneOffsetFormatted: tzOffsetFormatted,
      primaryLanguage: nav.language || 'en-US',
      acceptedLanguages: Array.from(nav.languages || [nav.language || 'en-US']),
      calendarSystem: intlOpts.calendar || 'gregory',
      numberingSystem: intlOpts.numberingSystem || 'latn',
      timeFormatExample: new Date().toLocaleTimeString()
    },
    security: {
      isWebdriver,
      isHeadlessChrome,
      hasPhantomLeaks,
      hasSeleniumLeaks,
      isBot,
      botScore: Math.min(100, botScore),
      botFlags
    },
    rawStrings: {
      userAgent: nav.userAgent || '',
      platform: nav.platform || '',
      vendor: nav.vendor || '',
      appVersion: nav.appVersion || ''
    }
  };
}

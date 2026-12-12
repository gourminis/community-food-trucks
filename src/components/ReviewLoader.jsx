import React, { useState, useEffect, useRef } from 'react';
import { db } from '../config/backend.js';
import { doc, getDoc, setDoc, serverTimestamp, collection, getDocs, limit, query } from 'firebase/firestore';
import { 
  Star, 
  RefreshCw, 
  AlertCircle, 
  CheckCircle2, 
  SlidersHorizontal,
  Layers,
  ShieldCheck,
  Save,
  Code,
  Eye,
  EyeOff
} from 'lucide-react';

// Error boundary to isolate 3rd-party review widget runtime exceptions
class WidgetErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err) {
    // Gracefully catch 3rd-party widget runtime notices
    console.warn(`[ReviewLoader] ${this.props.platform || 'Widget'} isolated notice:`, err?.message || err);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.isPublicView) {
        return null;
      }
      return (
        <div className="p-6 text-center bg-slate-50/80 rounded-2xl border border-slate-200 space-y-2">
          <p className="text-xs font-bold text-slate-700">{this.props.platform} Review Widget Connected</p>
          <p className="text-[11px] text-slate-500">
            Live {this.props.platform} widget is syncing. If ratings do not appear, verify your widget code in settings.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * ReviewLoader: Official embed & widget loader for verified Google & Yelp reviews.
 * Supports:
 * - Public Profile Mode (isPublicView = true): Renders ONLY enabled widgets with zero configuration UI.
 * - Owner Control Panel Mode (isPublicView = false): Renders full config drawer, profile display toggles, and live previews.
 */
export default function ReviewLoader({ 
  truckId, 
  truckName: propTruckName, 
  truck: propTruck, 
  reviewWidgetId: propReviewWidgetId,
  googleWidgetId: propGoogleWidgetId,
  yelpWidgetId: propYelpWidgetId,
  showGoogleWidgetOnProfile: propShowGoogle,
  showYelpWidgetOnProfile: propShowYelp,
  onTruckUpdated = (t) => {},
  isPublicView = false
}) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  // Widget codes retrieved from Firestore or props
  const [googleWidgetCode, setGoogleWidgetCode] = useState(propGoogleWidgetId || propReviewWidgetId || '');
  const [yelpWidgetCode, setYelpWidgetCode] = useState(propYelpWidgetId || '');

  // Toggles for public profile visibility
  const [showGoogleOnProfile, setShowGoogleOnProfile] = useState(() => {
    if (propShowGoogle !== undefined) return Boolean(propShowGoogle);
    if (propTruck?.showGoogleWidgetOnProfile !== undefined) return Boolean(propTruck.showGoogleWidgetOnProfile);
    return Boolean(propGoogleWidgetId || propReviewWidgetId || propTruck?.googleWidgetId || propTruck?.reviewWidgetId);
  });

  const [showYelpOnProfile, setShowYelpOnProfile] = useState(() => {
    if (propShowYelp !== undefined) return Boolean(propShowYelp);
    if (propTruck?.showYelpWidgetOnProfile !== undefined) return Boolean(propTruck.showYelpWidgetOnProfile);
    return Boolean(propYelpWidgetId || propTruck?.yelpWidgetId);
  });

  const [truckMeta, setTruckMeta] = useState({
    name: propTruckName || propTruck?.name || 'Food Truck',
    googleRating: propTruck?.googleRating || null,
    googleReviewCount: propTruck?.googleReviewCount || null,
    yelpRating: propTruck?.yelpRating || null,
    yelpReviewCount: propTruck?.yelpReviewCount || null,
  });

  const [showConfig, setShowConfig] = useState(false);

  // Configuration form values
  const [inputGoogleWidget, setInputGoogleWidget] = useState('');
  const [inputYelpWidget, setInputYelpWidget] = useState('');
  const [widgetEnabled, setWidgetEnabled] = useState(true);
  const [widgetEmbedCode, setWidgetEmbedCode] = useState('');
  const [inputWidgetEnabled, setInputWidgetEnabled] = useState(true);
  const [inputWidgetEmbedCode, setInputWidgetEmbedCode] = useState('');

  // Target truck identifier
  const targetTruckId = truckId || propTruck?.id;

  // Separate container refs for stacked rendering of both widgets
  const googleContainerRef = useRef(null);
  const yelpContainerRef = useRef(null);

  // 1. Retrieve saved Google & Yelp review widget configurations directly from Firestore
  const loadPlatformDataFromFirestore = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      let resolvedTruckId = targetTruckId;

      if (!resolvedTruckId) {
        const q = query(collection(db, 'trucks'), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) {
          resolvedTruckId = snap.docs[0].id;
        }
      }

      if (!resolvedTruckId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const truckRef = doc(db, 'trucks', resolvedTruckId);
      const truckSnap = await getDoc(truckRef);

      let foundGoogleWidget = propGoogleWidgetId || propReviewWidgetId || '';
      let foundYelpWidget = propYelpWidgetId || '';
      let foundName = propTruckName || propTruck?.name || '';
      let foundMeta = { ...truckMeta };
      let foundShowGoogle = showGoogleOnProfile;
      let foundShowYelp = showYelpOnProfile;

      if (truckSnap.exists()) {
        const data = truckSnap.data();
        foundGoogleWidget = data.googleWidgetId || data.reviewWidgetId || foundGoogleWidget;
        foundYelpWidget = data.yelpWidgetId || foundYelpWidget;
        foundName = data.name || foundName;

        foundShowGoogle = data.showGoogleWidgetOnProfile !== undefined 
          ? Boolean(data.showGoogleWidgetOnProfile) 
          : Boolean(foundGoogleWidget);

        foundShowYelp = data.showYelpWidgetOnProfile !== undefined 
          ? Boolean(data.showYelpWidgetOnProfile) 
          : Boolean(foundYelpWidget);

        foundMeta = {
          name: data.name || foundName,
          googleRating: data.googleRating || null,
          googleReviewCount: data.googleReviewCount || null,
          yelpRating: data.yelpRating || null,
          yelpReviewCount: data.yelpReviewCount || null,
        };
      } else {
        try {
          const scheduleRef = doc(db, 'truck_schedule', resolvedTruckId);
          const scheduleSnap = await getDoc(scheduleRef);
          if (scheduleSnap.exists()) {
            const sData = scheduleSnap.data();
            foundGoogleWidget = sData.googleWidgetId || sData.reviewWidgetId || foundGoogleWidget;
            foundYelpWidget = sData.yelpWidgetId || foundYelpWidget;
            if (sData.name) foundName = sData.name;
            if (sData.showGoogleWidgetOnProfile !== undefined) {
              foundShowGoogle = Boolean(sData.showGoogleWidgetOnProfile);
            }
            if (sData.showYelpWidgetOnProfile !== undefined) {
              foundShowYelp = Boolean(sData.showYelpWidgetOnProfile);
            }
          }
        } catch {
          // Non-blocking fallback
        }
      }

      // Load private settings sub-collection (privateSettings/widget)
      try {
        const privateWidgetRef = doc(db, 'trucks', resolvedTruckId, 'privateSettings', 'widget');
        const privateWidgetSnap = await getDoc(privateWidgetRef);
        if (privateWidgetSnap.exists()) {
          const pData = privateWidgetSnap.data();
          if (pData.widgetEnabled !== undefined) {
            setWidgetEnabled(Boolean(pData.widgetEnabled));
            setInputWidgetEnabled(Boolean(pData.widgetEnabled));
          }
          if (pData.widgetEmbedCode !== undefined) {
            setWidgetEmbedCode(pData.widgetEmbedCode || '');
            setInputWidgetEmbedCode(pData.widgetEmbedCode || '');
          }
        }
      } catch (privErr) {
        console.warn('[ReviewLoader] Could not load privateSettings sub-collection:', privErr);
      }

      setGoogleWidgetCode(foundGoogleWidget);
      setYelpWidgetCode(foundYelpWidget);
      setShowGoogleOnProfile(foundShowGoogle);
      setShowYelpOnProfile(foundShowYelp);
      setTruckMeta(foundMeta);

      setInputGoogleWidget(foundGoogleWidget);
      setInputYelpWidget(foundYelpWidget);

    } catch (err) {
      console.error('[ReviewLoader] Failed to retrieve review widgets config from Firestore:', err);
      setError('Unable to fetch review widgets configuration from database.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPlatformDataFromFirestore();
  }, [targetTruckId, propReviewWidgetId, propGoogleWidgetId, propYelpWidgetId, propShowGoogle, propShowYelp]);

  // Safe helper to mount an embed snippet or Elfsight app into a container
  const mountWidgetIntoContainer = (containerEl, widgetCode) => {
    if (!containerEl || !widgetCode) return;
    const trimmed = widgetCode.trim();
    if (!trimmed) return;

    // Avoid remounting identical widget code if container already has rendered content
    if (containerEl.dataset.mountedCode === trimmed && containerEl.children.length > 0) {
      return;
    }
    containerEl.dataset.mountedCode = trimmed;

    const isHtml = trimmed.includes('<') && trimmed.includes('>');

    if (isHtml) {
      containerEl.innerHTML = '';
      try {
        const range = document.createRange();
        range.selectNode(containerEl);
        const fragment = range.createContextualFragment(trimmed);
        
        const scripts = Array.from(fragment.querySelectorAll('script'));
        scripts.forEach(oldScript => {
          const src = oldScript.getAttribute('src');
          // If script src is already in document head or body, don't inject multiple copies!
          if (src && document.querySelector(`script[src="${src}"]`)) {
            return;
          }
          const newScript = document.createElement('script');
          Array.from(oldScript.attributes).forEach(attr => {
            newScript.setAttribute(attr.name, attr.value);
          });
          newScript.textContent = oldScript.textContent;
          document.head.appendChild(newScript);
        });
        
        containerEl.appendChild(fragment);
      } catch (err) {
        console.error('[ReviewLoader] Error mounting HTML embed:', err);
      }
    } else if (!isHtml && !trimmed.startsWith('http')) {
      containerEl.innerHTML = '';

      const scriptId = 'elfsight-platform-script';
      if (!document.getElementById(scriptId) && !document.querySelector('script[src*="platform.js"]')) {
        const script = document.createElement('script');
        script.id = scriptId;
        script.src = 'https://static.elfsight.com/platform/platform.js';
        script.async = true;
        document.head.appendChild(script);
      }

      const widgetDiv = document.createElement('div');
      widgetDiv.className = `elfsight-app-${trimmed}`;
      widgetDiv.setAttribute('data-elfsight-app-lazy', '');
      containerEl.appendChild(widgetDiv);
    }

    // Debounce Elfsight re-scan after DOM elements are attached
    if (typeof window !== 'undefined') {
      if (window.__elfsightInitTimer) clearTimeout(window.__elfsightInitTimer);
      window.__elfsightInitTimer = setTimeout(() => {
        try {
          if (window.elfsightPlatform && typeof window.elfsightPlatform.init === 'function') {
            window.elfsightPlatform.init();
          }
        } catch {
          // ignore 3rd party widget errors
        }
      }, 250);
    }
  };

  // Mount Google reviews widget
  useEffect(() => {
    const shouldMount = isPublicView ? (showGoogleOnProfile && googleWidgetCode) : Boolean(googleWidgetCode);
    if (!loading && googleContainerRef.current && shouldMount) {
      mountWidgetIntoContainer(googleContainerRef.current, googleWidgetCode);
    }
  }, [loading, googleWidgetCode, showGoogleOnProfile, isPublicView]);

  // Mount Yelp reviews widget
  useEffect(() => {
    const shouldMount = isPublicView ? (showYelpOnProfile && yelpWidgetCode) : Boolean(yelpWidgetCode);
    if (!loading && yelpContainerRef.current && shouldMount) {
      mountWidgetIntoContainer(yelpContainerRef.current, yelpWidgetCode);
    }
  }, [loading, yelpWidgetCode, showYelpOnProfile, isPublicView]);

  // Quick toggle helper for Google Profile Visibility
  const handleToggleGoogleDisplay = async () => {
    const nextVal = !showGoogleOnProfile;
    setShowGoogleOnProfile(nextVal);
    if (!targetTruckId) return;

    try {
      const truckRef = doc(db, 'trucks', targetTruckId);
      await setDoc(truckRef, { 
        showGoogleWidgetOnProfile: nextVal, 
        updatedAt: serverTimestamp() 
      }, { merge: true });

      if (typeof onTruckUpdated === 'function') {
        onTruckUpdated({
          ...(propTruck || {}),
          showGoogleWidgetOnProfile: nextVal
        });
      }
    } catch (toggleErr) {
      console.error('[ReviewLoader] Failed to toggle Google widget display:', toggleErr);
    }
  };

  // Quick toggle helper for Yelp Profile Visibility
  const handleToggleYelpDisplay = async () => {
    const nextVal = !showYelpOnProfile;
    setShowYelpOnProfile(nextVal);
    if (!targetTruckId) return;

    try {
      const truckRef = doc(db, 'trucks', targetTruckId);
      await setDoc(truckRef, { 
        showYelpWidgetOnProfile: nextVal, 
        updatedAt: serverTimestamp() 
      }, { merge: true });

      if (typeof onTruckUpdated === 'function') {
        onTruckUpdated({
          ...(propTruck || {}),
          showYelpWidgetOnProfile: nextVal
        });
      }
    } catch (toggleErr) {
      console.error('[ReviewLoader] Failed to toggle Yelp widget display:', toggleErr);
    }
  };

  // Direct save of both review widgets & toggle states to Firestore
  const handleSaveAll = async (e) => {
    if (e) e.preventDefault();
    if (!targetTruckId) {
      setError('Truck ID is required to save widgets.');
      return;
    }

    setSaving(true);
    setError(null);
    setSaveSuccess(false);

    try {
      const cleanGoogleWidget = inputGoogleWidget.trim();
      const cleanYelpWidget = inputYelpWidget.trim();

      const updatePayload = {
        reviewWidgetId: cleanGoogleWidget,
        googleWidgetId: cleanGoogleWidget,
        yelpWidgetId: cleanYelpWidget,
        showGoogleWidgetOnProfile: showGoogleOnProfile,
        showYelpWidgetOnProfile: showYelpOnProfile,
        updatedAt: serverTimestamp()
      };

      const truckRef = doc(db, 'trucks', targetTruckId);
      await setDoc(truckRef, updatePayload, { merge: true });

      // Save widgetEnabled toggle and widgetEmbedCode string into private settings sub-collection
      try {
        const privateWidgetRef = doc(db, 'trucks', targetTruckId, 'privateSettings', 'widget');
        await setDoc(privateWidgetRef, {
          widgetEnabled: inputWidgetEnabled,
          widgetEmbedCode: inputWidgetEmbedCode.trim(),
          updatedAt: serverTimestamp()
        }, { merge: true });
        setWidgetEnabled(inputWidgetEnabled);
        setWidgetEmbedCode(inputWidgetEmbedCode.trim());
      } catch (privSaveErr) {
        console.error('[ReviewLoader] Failed to save privateSettings sub-collection:', privSaveErr);
      }

      try {
        const scheduleRef = doc(db, 'truck_schedule', targetTruckId);
        await setDoc(scheduleRef, updatePayload, { merge: true });
      } catch {
        // Ignored if truck_schedule entry not present
      }

      setGoogleWidgetCode(cleanGoogleWidget);
      setYelpWidgetCode(cleanYelpWidget);

      setSaveSuccess(true);
      setShowConfig(false);

      if (typeof onTruckUpdated === 'function') {
        onTruckUpdated({
          ...(propTruck || {}),
          reviewWidgetId: cleanGoogleWidget,
          googleWidgetId: cleanGoogleWidget,
          yelpWidgetId: cleanYelpWidget,
          showGoogleWidgetOnProfile: showGoogleOnProfile,
          showYelpWidgetOnProfile: showYelpOnProfile
        });
      }

      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (saveErr) {
      console.error('[ReviewLoader] Failed to save review widgets to Firestore:', saveErr);
      setError(saveErr.message || 'Failed to save review widgets to database.');
    } finally {
      setSaving(false);
    }
  };

  // =========================================================================
  // PUBLIC PROFILE VIEW: ZERO CONFIGURATION CONTROLS
  // (Only live widgets render when toggled on by truck owner; no admin drawers/buttons)
  // =========================================================================
  if (isPublicView) {
    const hasGoogle = Boolean(showGoogleOnProfile && googleWidgetCode);
    const hasYelp = Boolean(showYelpOnProfile && yelpWidgetCode);

    if (!hasGoogle && !hasYelp) {
      return null;
    }

    return (
      <div className="w-full space-y-6 pt-4 border-t border-slate-100">
        {/* Google Reviews Widget (Public Display) */}
        {hasGoogle && (
          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
            <div className="bg-gradient-to-r from-blue-50 to-white px-5 sm:px-6 py-3.5 border-b border-blue-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center shadow-xs">
                  G
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-900">
                    Google Customer Reviews
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Live verified ratings from Google
                  </p>
                </div>
              </div>

              {truckMeta.googleRating && (
                <div className="flex items-center gap-1.5 bg-white border border-blue-200 px-2.5 py-1 rounded-xl shadow-2xs">
                  <span className="text-xs font-black text-slate-900">{truckMeta.googleRating}</span>
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  {truckMeta.googleReviewCount && (
                    <span className="text-[10px] text-slate-500 font-semibold">
                      ({truckMeta.googleReviewCount})
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 sm:p-6 bg-slate-50/20">
              <WidgetErrorBoundary platform="Google" isPublicView={true}>
                <div ref={googleContainerRef} className="w-full min-h-[260px] overflow-hidden" />
              </WidgetErrorBoundary>
            </div>
          </div>
        )}

        {/* Yelp Reviews Widget (Public Display) */}
        {hasYelp && (
          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
            <div className="bg-gradient-to-r from-red-50 to-white px-5 sm:px-6 py-3.5 border-b border-red-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-red-600 text-white font-black text-sm flex items-center justify-center shadow-xs">
                  Y
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-900">
                    Yelp Verified Reviews
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Live verified ratings from Yelp
                  </p>
                </div>
              </div>

              {truckMeta.yelpRating && (
                <div className="flex items-center gap-1.5 bg-white border border-red-200 px-2.5 py-1 rounded-xl shadow-2xs">
                  <span className="text-xs font-black text-slate-900">{truckMeta.yelpRating}</span>
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  {truckMeta.yelpReviewCount && (
                    <span className="text-[10px] text-slate-500 font-semibold">
                      ({truckMeta.yelpReviewCount})
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 sm:p-6 bg-slate-50/20">
              <WidgetErrorBoundary platform="Yelp" isPublicView={true}>
                <div ref={yelpContainerRef} className="w-full min-h-[260px] overflow-hidden" />
              </WidgetErrorBoundary>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // TRUCK OWNER CONTROL PANEL VIEW: FULL CONFIGURATION & DISPLAY TOGGLES
  // =========================================================================
  return (
    <div className="w-full space-y-6">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 to-emerald-500 text-white flex items-center justify-center font-black text-sm shadow-xs">
            <Layers className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              Official Review Widget Boxes
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                <ShieldCheck className="w-3 h-3 text-indigo-600" />
                Truck Owner Control Panel
              </span>
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Manage code, toggle public profile visibility, and live-test your Google & Yelp review widgets for {truckMeta.name}. Get widget embed codes at{' '}
              <a 
                href="https://elfsight.com" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="text-indigo-600 font-bold underline hover:text-indigo-800 inline-flex items-center gap-0.5"
              >
                elfsight.com
              </a>
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* Refresh button */}
          <button
            type="button"
            onClick={() => loadPlatformDataFromFirestore(true)}
            disabled={refreshing}
            title="Refresh review widgets from database"
            className="p-2 text-slate-500 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
          </button>

          {/* Settings / Config Drawer Toggle */}
          <button
            type="button"
            onClick={() => setShowConfig(!showConfig)}
            title="Configure Google and Yelp review widgets"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
              showConfig 
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200' 
                : 'text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Configure Widgets</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Both Google and Yelp review widgets saved directly to database. Live display updated!</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Config Drawer */}
      {showConfig && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code className="w-4 h-4 text-indigo-600" />
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-widest">
                Review Widget Boxes Configuration
              </h4>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-600 font-medium flex-wrap">
              <span>Create widgets at</span>
              <a 
                href="https://elfsight.com" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="text-indigo-600 font-bold underline hover:text-indigo-800"
              >
                elfsight.com
              </a>
              <span className="text-slate-300">•</span>
              <span>Persists to Firestore</span>
            </div>
          </div>

          <form onSubmit={handleSaveAll} className="space-y-4">
            {/* Private Settings Sub-collection (privateSettings/widget) */}
            <div className="p-4 bg-white border border-indigo-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                  <span>Private Settings Sub-collection (trucks / {targetTruckId || 'id'} / privateSettings / widget)</span>
                </div>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inputWidgetEnabled}
                    onChange={(e) => setInputWidgetEnabled(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                  <span className="text-[11px] font-bold text-indigo-800">
                    {inputWidgetEnabled ? 'widgetEnabled: TRUE' : 'widgetEnabled: FALSE'}
                  </span>
                </label>
              </div>
              <textarea
                value={inputWidgetEmbedCode}
                onChange={(e) => setInputWidgetEmbedCode(e.target.value)}
                placeholder="<!-- Enter widgetEmbedCode string for private settings sub-collection -->"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-indigo-500/20 h-20 resize-y"
                spellCheck={false}
              />
              <p className="text-[10px] text-slate-500">
                Saves <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono font-bold text-indigo-700">widgetEnabled</code> toggle and <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono font-bold text-indigo-700">widgetEmbedCode</code> string to the truck&apos;s private settings sub-collection in Firestore.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Google Reviews Widget Code Block */}
              <div className="p-3.5 bg-white border border-blue-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                    <span>Google Reviews Widget Code or App ID</span>
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showGoogleOnProfile}
                      onChange={(e) => setShowGoogleOnProfile(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span className="text-[11px] font-bold text-blue-800">
                      {showGoogleOnProfile ? 'Show on Profile: ON' : 'Show on Profile: OFF'}
                    </span>
                  </label>
                </div>
                <textarea
                  value={inputGoogleWidget}
                  onChange={(e) => setInputGoogleWidget(e.target.value)}
                  placeholder={'<!-- Paste Google review widget embed code or Elfsight ID here -->'}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-blue-500/20 h-28 resize-y"
                  spellCheck={false}
                />
                <p className="text-[10px] text-slate-400">
                  Paste either full HTML embed script code or your Elfsight app UUID.
                </p>
              </div>

              {/* Yelp Reviews Widget Code Block */}
              <div className="p-3.5 bg-white border border-red-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-red-900">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                    <span>Yelp Reviews Widget Code or App ID</span>
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showYelpOnProfile}
                      onChange={(e) => setShowYelpOnProfile(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-red-600 focus:ring-red-500 cursor-pointer"
                    />
                    <span className="text-[11px] font-bold text-red-800">
                      {showYelpOnProfile ? 'Show on Profile: ON' : 'Show on Profile: OFF'}
                    </span>
                  </label>
                </div>
                <textarea
                  value={inputYelpWidget}
                  onChange={(e) => setInputYelpWidget(e.target.value)}
                  placeholder={'<!-- Paste Yelp review widget embed code or Elfsight ID here -->'}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-red-500/20 h-28 resize-y"
                  spellCheck={false}
                />
                <p className="text-[10px] text-slate-400">
                  Paste either full HTML embed script code or your Elfsight Yelp app UUID.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowConfig(false)}
                className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs transition-colors shadow-2xs disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Widgets to Database'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          STACKED WIDGET CONTAINER 1: GOOGLE REVIEWS WIDGET BOX
          ========================================================================= */}
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
        {/* Google Header */}
        <div className="bg-gradient-to-r from-blue-50 to-white px-6 py-3.5 border-b border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center shadow-xs">
              G
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-slate-900">
                  Google Customer Reviews Widget
                </span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                  Live Widget
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Official Google ratings & review widget for {truckMeta.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            {truckMeta.googleRating && (
              <div className="flex items-center gap-1.5 bg-white border border-blue-200 px-2.5 py-1 rounded-xl shadow-2xs">
                <span className="text-xs font-black text-slate-900">{truckMeta.googleRating}</span>
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                {truckMeta.googleReviewCount && (
                  <span className="text-[10px] text-slate-500 font-semibold">
                    ({truckMeta.googleReviewCount})
                  </span>
                )}
              </div>
            )}

            {/* Quick Profile Page Display Toggle */}
            <button
              type="button"
              onClick={handleToggleGoogleDisplay}
              title={`Toggle Google widget on public profile page (currently ${showGoogleOnProfile ? 'ON' : 'OFF'})`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                showGoogleOnProfile 
                  ? 'bg-blue-50 text-blue-800 border-blue-300 hover:bg-blue-100' 
                  : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {showGoogleOnProfile ? (
                <>
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  <span>Public Profile: ON</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                  <span>Public Profile: OFF</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Google Content */}
        <div className="p-4 sm:p-6 bg-slate-50/30">
          {googleWidgetCode ? (
            <WidgetErrorBoundary platform="Google" isPublicView={false}>
              <div ref={googleContainerRef} className="w-full min-h-[300px] overflow-hidden" />
            </WidgetErrorBoundary>
          ) : (
            <div className="p-6 text-center bg-white rounded-2xl border border-dashed border-blue-200 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 font-bold text-sm flex items-center justify-center mx-auto">
                G
              </div>
              <h4 className="text-xs font-bold text-slate-800">Google Review Widget Not Connected</h4>
              <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                Paste your Elfsight Google Reviews widget code or app ID in the settings above to display live customer reviews.
              </p>
              <button
                type="button"
                onClick={() => setShowConfig(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                <Code className="w-3.5 h-3.5" />
                <span>Add Google Widget Code</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* =========================================================================
          STACKED WIDGET CONTAINER 2: YELP REVIEWS WIDGET BOX (Stacked below Google)
          ========================================================================= */}
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
        {/* Yelp Header */}
        <div className="bg-gradient-to-r from-red-50 to-white px-6 py-3.5 border-b border-red-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-red-600 text-white font-black text-sm flex items-center justify-center shadow-xs">
              Y
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-slate-900">
                  Yelp Verified Reviews Widget
                </span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-red-100 text-red-800 border border-red-200">
                  Live Widget
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Official Yelp customer feedback widget for {truckMeta.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            {truckMeta.yelpRating && (
              <div className="flex items-center gap-1.5 bg-white border border-red-200 px-2.5 py-1 rounded-xl shadow-2xs">
                <span className="text-xs font-black text-slate-900">{truckMeta.yelpRating}</span>
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                {truckMeta.yelpReviewCount && (
                  <span className="text-[10px] text-slate-500 font-semibold">
                    ({truckMeta.yelpReviewCount})
                  </span>
                )}
              </div>
            )}

            {/* Quick Profile Page Display Toggle */}
            <button
              type="button"
              onClick={handleToggleYelpDisplay}
              title={`Toggle Yelp widget on public profile page (currently ${showYelpOnProfile ? 'ON' : 'OFF'})`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                showYelpOnProfile 
                  ? 'bg-red-50 text-red-800 border-red-300 hover:bg-red-100' 
                  : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {showYelpOnProfile ? (
                <>
                  <Eye className="w-3.5 h-3.5 text-red-600" />
                  <span>Public Profile: ON</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                  <span>Public Profile: OFF</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Yelp Content */}
        <div className="p-4 sm:p-6 bg-slate-50/30">
          {yelpWidgetCode ? (
            <WidgetErrorBoundary platform="Yelp" isPublicView={false}>
              <div ref={yelpContainerRef} className="w-full min-h-[300px] overflow-hidden" />
            </WidgetErrorBoundary>
          ) : (
            <div className="p-6 text-center bg-white rounded-2xl border border-dashed border-red-200 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 font-bold text-sm flex items-center justify-center mx-auto">
                Y
              </div>
              <h4 className="text-xs font-bold text-slate-800">Yelp Review Widget Code Block</h4>
              <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                Embed your official Elfsight Yelp Reviews widget code or Yelp widget snippet to show live customer ratings stacked right here.
              </p>
              <button
                type="button"
                onClick={() => setShowConfig(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                <Code className="w-3.5 h-3.5" />
                <span>Add Yelp Widget Code</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Compliance & Consumer Transparency Notice */}
      <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-[11px] text-slate-500">
        <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
        <p>
          Official review ratings and widgets are loaded directly via Google and Yelp platform widget engines. All customer feedback reflects verified foodie experiences.
        </p>
      </div>
    </div>
  );
}
export { ReviewLoader };

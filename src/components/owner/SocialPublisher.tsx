import React, { useState, useEffect, useRef } from 'react';
import { 
  Share2, 
  Send, 
  Instagram, 
  Calendar, 
  Clock, 
  MapPin, 
  Copy, 
  Check, 
  Download, 
  ExternalLink, 
  Sparkles, 
  RefreshCw, 
  AlertCircle, 
  Settings2, 
  Eye, 
  History, 
  Radio, 
  MessageSquare, 
  Hash, 
  Sliders, 
  CheckCircle2,
  FileImage,
  Utensils,
  ChevronRight,
  Smartphone,
  Columns,
  Edit3,
  X as XIcon,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Trash2,
  UploadCloud,
  SunDim,
  Image as ImageIcon,
  Layers,
  Square,
  AlertTriangle
} from 'lucide-react';
import { Truck, Schedule, Location, MenuItem, SocialPlatform, SocialPostLog, SocialPublishingConfig, TruckGalleryAsset } from '../../types';
import { truckService } from '../../services/truckService';
import { scheduleService } from '../../services/scheduleService';
import { locationService } from '../../services/locationService';
import { menuItemService } from '../../services/menuItemService';
import { socialPublisherService } from '../../services/socialPublisherService';
import { useAuth } from '../../firebase';
import { SocialPreviewCard } from './SocialPreviewCard';
import { getTruckCoverImage } from '../../utils/defaultImages';

// Curated high-res food truck presets for immediate graphic generation
const PRESET_GALLERY_BACKGROUNDS = [
  {
    id: 'preset_burger',
    name: 'Sizzle Burger & Fireside',
    url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1200&q=80',
    source: 'preset' as const,
    tag: 'Burger / Grill'
  },
  {
    id: 'preset_tacos',
    name: 'Artisanal Street Tacos',
    url: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=1200&q=80',
    source: 'preset' as const,
    tag: 'Mexican / Street'
  },
  {
    id: 'preset_foodtruck_night',
    name: 'Twilight Food Truck Festival',
    url: 'https://images.unsplash.com/photo-1565123409695-7b5ef63a2efb?auto=format&fit=crop&w=1200&q=80',
    source: 'preset' as const,
    tag: 'Truck Atmosphere'
  },
  {
    id: 'preset_coffee_pastry',
    name: 'Morning Espresso & Crepes',
    url: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=1200&q=80',
    source: 'preset' as const,
    tag: 'Cafe / Bakery'
  }
];

// Helper to compress uploaded image client-side to keep Firestore payloads lightweight
function compressImage(file: File, maxDimension = 1200, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxDimension) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          }
        } else {
          if (height > maxDimension) {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(event.target?.result as string);
    };
    reader.onerror = (err) => reject(err);
  });
}

interface SocialPublisherProps {
  initialTruckId?: string;
  initialScheduleId?: string;
}

export function SocialPublisher({ initialTruckId, initialScheduleId }: SocialPublisherProps) {
  const { currentUser, isSuperAdmin } = useAuth();

  // Data states
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [selectedTruckId, setSelectedTruckId] = useState<string>(initialTruckId || '');
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>(initialScheduleId || '');
  const [locations, setLocations] = useState<Record<string, Location>>({});
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [postLogs, setPostLogs] = useState<SocialPostLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Platform & Configuration states
  const [activePlatform, setActivePlatform] = useState<SocialPlatform>('x_twitter');
  const [activeView, setActiveView] = useState<'composer' | 'graphic' | 'automation' | 'history'>('composer');
  const [composerMode, setComposerMode] = useState<'editor' | 'preview' | 'split'>('editor');
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [showInlinePreview, setShowInlinePreview] = useState(true);
  const [graphicDataUrl, setGraphicDataUrl] = useState<string | null>(null);
  const [tone, setTone] = useState<'enthusiastic' | 'concise' | 'urgent' | 'foodie'>('enthusiastic');
  const [customNote, setCustomNote] = useState('');
  const [selectedHighlights, setSelectedHighlights] = useState<string[]>([]);
  const [includeHashtags, setIncludeHashtags] = useState(true);
  const [includeDirectionsLink, setIncludeDirectionsLink] = useState(true);

  // Story & Banner Graphic Customizer states
  const [graphicAspectRatio, setGraphicAspectRatio] = useState<'1:1' | '9:16'>('1:1');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(45); // 0 to 90%
  const [selectedBgImage, setSelectedBgImage] = useState<string>('');
  const [isUploadingAsset, setIsUploadingAsset] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Broadcast History Deletion states
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);
  const [showClearHistoryModal, setShowClearHistoryModal] = useState<boolean>(false);
  const [isClearingHistory, setIsClearingHistory] = useState<boolean>(false);

  // Live copy state
  const [postText, setPostText] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Automation configuration
  const [autoPublishEnabled, setAutoPublishEnabled] = useState(false);
  const [publishTime, setPublishTime] = useState('09:00');
  const [xUsername, setXUsername] = useState('');
  const [igUsername, setIgUsername] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Canvas References
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Load trucks & base context
  useEffect(() => {
    async function initData() {
      if (!currentUser) return;
      try {
        setLoading(true);
        const ownerTrucks = await truckService.getTrucksByOwner(currentUser.uid);
        setTrucks(ownerTrucks);

        const activeTruckId = initialTruckId || (ownerTrucks[0]?.id ?? '');
        setSelectedTruckId(activeTruckId);

        const allLocs = await locationService.getAllLocations().catch(() => []);
        const locMap: Record<string, Location> = {};
        allLocs.forEach(l => { locMap[l.id] = l; });
        setLocations(locMap);

        if (activeTruckId) {
          await loadTruckContext(activeTruckId, ownerTrucks);
        }
      } catch (err) {
        console.error('Failed loading social publisher data:', err);
      } finally {
        setLoading(false);
      }
    }
    initData();
  }, [currentUser, initialTruckId]);

  // Load schedules, menu items, and logs for the selected truck
  const loadTruckContext = async (truckId: string, truckList = trucks) => {
    try {
      const [truckScheds, items, logs] = await Promise.all([
        scheduleService.getSchedulesByTruck(truckId).catch(() => []),
        menuItemService.getMenuByTruck(truckId).catch(() => []),
        socialPublisherService.getRecentLogs(truckId).catch(() => [])
      ]);

      setSchedules(truckScheds);
      setMenuItems(items);
      setPostLogs(logs);

      // Select default schedule: match initialScheduleId or find today's stop or the next upcoming stop
      const today = new Date().toISOString().split('T')[0];
      const todayStop = truckScheds.find(s => s.date === today);
      const upcomingStop = truckScheds
        .filter(s => s.date >= today)
        .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))[0];

      const defaultSchedule = initialScheduleId || todayStop?.id || upcomingStop?.id || truckScheds[0]?.id || '';
      setSelectedScheduleId(defaultSchedule);

      // Pick 2 top menu items for quick highlights
      if (items.length > 0) {
        setSelectedHighlights(items.slice(0, 2).map(i => i.name));
      }

      // Load truck's social config
      const targetTruck = truckList.find(t => t.id === truckId);
      if (targetTruck) {
        setXUsername(targetTruck.twitter || targetTruck.socialPublishingConfig?.xUsername || '');
        setIgUsername(targetTruck.instagram || targetTruck.socialPublishingConfig?.instagramUsername || '');
        setAutoPublishEnabled(Boolean(targetTruck.socialPublishingConfig?.autoPublishEnabled));
        setPublishTime(targetTruck.socialPublishingConfig?.publishTime || '09:00');
        setWebhookUrl(targetTruck.socialPublishingConfig?.webhookUrl || '');
        if (targetTruck.socialPublishingConfig?.preferredTone) {
          setTone(targetTruck.socialPublishingConfig.preferredTone);
        }
      }
    } catch (err) {
      console.warn('Error loading truck context:', err);
    }
  };

  const handleTruckChange = async (truckId: string) => {
    setSelectedTruckId(truckId);
    await loadTruckContext(truckId);
  };

  // Currently active truck and schedule objects
  const selectedTruck = trucks.find(t => t.id === selectedTruckId) || trucks[0] || null;
  const selectedSchedule = schedules.find(s => s.id === selectedScheduleId) || schedules[0] || null;
  const selectedLocation = selectedSchedule ? locations[selectedSchedule.locationId] : null;

  // Re-generate post text when parameters change
  useEffect(() => {
    if (!selectedTruck || !selectedSchedule) {
      setPostText('');
      return;
    }

    const generated = socialPublisherService.generatePostContent({
      truck: selectedTruck,
      schedule: selectedSchedule,
      location: selectedLocation,
      platform: activePlatform,
      tone,
      menuHighlights: selectedHighlights,
      customNote,
      includeHashtags,
      includeDirectionsLink
    });

    setPostText(generated);
  }, [
    selectedTruck, 
    selectedSchedule, 
    selectedLocation, 
    activePlatform, 
    tone, 
    selectedHighlights, 
    customNote, 
    includeHashtags, 
    includeDirectionsLink
  ]);

  // Render canvas graphic card when in graphic mode, preview mode, or when customizer parameters change
  useEffect(() => {
    if (selectedTruck && selectedSchedule) {
      const dateStr = socialPublisherService.formatScheduleDate(selectedSchedule.date);
      const timeRange = `${socialPublisherService.formatTime(selectedSchedule.startTime)} - ${socialPublisherService.formatTime(selectedSchedule.endTime)}`;
      
      const cardOptions = {
        truckName: selectedTruck.name,
        cuisine: selectedTruck.cuisine,
        dateStr,
        timeRange,
        locationName: selectedLocation?.name || 'Bellevue Food Trucks Hub',
        address: selectedLocation?.address || 'Downtown Bellevue, WA',
        featuredNote: customNote || (selectedHighlights.length > 0 ? `Serving: ${selectedHighlights.join(', ')}` : undefined),
        photoUrl: selectedBgImage || getTruckCoverImage(selectedTruck) || undefined,
        aspectRatio: graphicAspectRatio,
        overlayOpacity: overlayOpacity
      };

      if (activeView === 'graphic' && canvasRef.current) {
        socialPublisherService.drawSocialCard(canvasRef.current, cardOptions);
      }

      // Also synthesize offscreen for the live preview window
      let offscreen = offscreenCanvasRef.current;
      if (!offscreen) {
        offscreen = document.createElement('canvas');
        offscreenCanvasRef.current = offscreen;
      }
      socialPublisherService.drawSocialCard(offscreen, cardOptions);
      try {
        const dataUrl = offscreen.toDataURL('image/png');
        setGraphicDataUrl(dataUrl);
      } catch (err) {
        // Fallback gracefully if canvas is tainted
      }
    }
  }, [
    activeView, 
    selectedTruck, 
    selectedSchedule, 
    selectedLocation, 
    customNote, 
    selectedHighlights,
    graphicAspectRatio,
    overlayOpacity,
    selectedBgImage
  ]);

  // Upload new image to User Gallery & apply as canvas background
  const handleUploadFile = async (file: File) => {
    if (!selectedTruck) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', message: 'Please upload an image file (PNG, JPG, WEBP).' });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setFeedback({ type: 'error', message: 'Image exceeds 8MB limit. Please choose a smaller file.' });
      return;
    }

    try {
      setIsUploadingAsset(true);
      const dataUrl = await compressImage(file, 1200, 0.85);

      const newAsset: TruckGalleryAsset = {
        id: `upload_${Date.now()}`,
        url: dataUrl,
        name: file.name.replace(/\.[^/.]+$/, '').substring(0, 30),
        source: 'user_upload',
        uploadedAt: new Date().toISOString()
      };

      const existingGallery = (selectedTruck.galleryImages || []) as (string | TruckGalleryAsset)[];
      const updatedGallery = [newAsset, ...existingGallery.filter(g => typeof g === 'string' ? g !== dataUrl : g.id !== newAsset.id)];

      await truckService.updateTruck(selectedTruck.id, {
        galleryImages: updatedGallery
      });

      const updatedTruck = { ...selectedTruck, galleryImages: updatedGallery };
      setTrucks(prev => prev.map(t => t.id === selectedTruck.id ? updatedTruck : t));
      setSelectedBgImage(dataUrl);

      setFeedback({ type: 'success', message: 'Image uploaded and saved to your Reusable Truck Gallery!' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to upload image.' });
    } finally {
      setIsUploadingAsset(false);
    }
  };

  // Delete an asset from User Gallery
  const handleDeleteUploadedAsset = async (assetId: string, assetUrl: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedTruck) return;
    try {
      const existingGallery = (selectedTruck.galleryImages || []) as (string | TruckGalleryAsset)[];
      const updatedGallery = existingGallery.filter((item, idx) => {
        if (typeof item === 'string') return `upload_${idx}` !== assetId && item !== assetUrl;
        return item.id !== assetId && item.url !== assetUrl;
      });

      await truckService.updateTruck(selectedTruck.id, {
        galleryImages: updatedGallery
      });

      const updatedTruck = { ...selectedTruck, galleryImages: updatedGallery };
      setTrucks(prev => prev.map(t => t.id === selectedTruck.id ? updatedTruck : t));

      if (selectedBgImage === assetUrl) {
        setSelectedBgImage(getTruckCoverImage(selectedTruck));
      }

      setFeedback({ type: 'success', message: 'Asset removed from User Gallery.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: 'Failed to delete asset from gallery.' });
    }
  };

  // Delete individual broadcast post log
  const handleDeletePostLog = async (logId: string) => {
    try {
      setDeletingLogId(logId);
      await socialPublisherService.deletePostLog(logId);
      setPostLogs(prev => prev.filter(l => l.id !== logId));
      setFeedback({ type: 'success', message: 'Broadcast entry removed from history.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete broadcast record.' });
    } finally {
      setDeletingLogId(null);
    }
  };

  // Clear all post logs for truck
  const handleClearAllHistory = async () => {
    if (!selectedTruck) return;
    try {
      setIsClearingHistory(true);
      const deletedCount = await socialPublisherService.clearPostLogs(selectedTruck.id);
      setPostLogs([]);
      setShowClearHistoryModal(false);
      setFeedback({ 
        type: 'success', 
        message: `Cleared ${deletedCount} broadcast ${deletedCount === 1 ? 'record' : 'records'} from history.` 
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to clear broadcast history.' });
    } finally {
      setIsClearingHistory(false);
    }
  };

  // Handle Copy Post Text
  const handleCopyText = async () => {
    if (!postText) return;
    try {
      await navigator.clipboard.writeText(postText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);

      // Record in logs
      if (selectedTruck && currentUser) {
        await socialPublisherService.recordSocialPost({
          truckId: selectedTruck.id,
          ownerId: currentUser.uid,
          platform: activePlatform,
          content: postText,
          scheduleId: selectedSchedule?.id,
          status: 'copied'
        });
        const updatedLogs = await socialPublisherService.getRecentLogs(selectedTruck.id);
        setPostLogs(updatedLogs);
      }
    } catch (err) {
      console.error('Failed to copy to clipboard', err);
    }
  };

  // Handle Direct Publish to X / Twitter
  const handleShareToTwitter = async () => {
    if (!postText || !selectedTruck || !currentUser) return;
    setPublishing(true);
    try {
      socialPublisherService.openTwitterIntent(postText);
      
      await socialPublisherService.recordSocialPost({
        truckId: selectedTruck.id,
        ownerId: currentUser.uid,
        platform: 'x_twitter',
        content: postText,
        scheduleId: selectedSchedule?.id,
        status: 'intent_opened'
      });

      const updatedLogs = await socialPublisherService.getRecentLogs(selectedTruck.id);
      setPostLogs(updatedLogs);
      setFeedback({
        type: 'success',
        message: 'Opened Twitter/X composer with pre-filled daily schedule post.'
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Could not launch Twitter intent.' });
    } finally {
      setPublishing(false);
    }
  };

  // Handle Open Instagram
  const handleShareToInstagram = async () => {
    if (!selectedTruck || !currentUser) return;
    setPublishing(true);
    try {
      // 1. Copy caption to clipboard first for frictionless paste
      await navigator.clipboard.writeText(postText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);

      // 2. Open Instagram
      socialPublisherService.openInstagram(igUsername);

      await socialPublisherService.recordSocialPost({
        truckId: selectedTruck.id,
        ownerId: currentUser.uid,
        platform: 'instagram',
        content: postText,
        scheduleId: selectedSchedule?.id,
        status: 'intent_opened'
      });

      const updatedLogs = await socialPublisherService.getRecentLogs(selectedTruck.id);
      setPostLogs(updatedLogs);
      setFeedback({
        type: 'success',
        message: 'Caption copied to clipboard! Opened Instagram for posting.'
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Could not open Instagram.' });
    } finally {
      setPublishing(false);
    }
  };

  // Download Graphic Card
  const handleDownloadGraphic = () => {
    if (!canvasRef.current || !selectedTruck) return;
    const canvas = canvasRef.current;
    const dateSlug = selectedSchedule?.date || 'daily';
    const aspectSlug = graphicAspectRatio === '9:16' ? 'Story_9x16' : 'Feed_1x1';
    const link = document.createElement('a');
    link.download = `${selectedTruck.name.replace(/\s+/g, '_')}_${aspectSlug}_${dateSlug}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setFeedback({
      type: 'success',
      message: `High-res ${graphicAspectRatio === '9:16' ? 'Instagram Story (1080×1920)' : 'Feed Card (1080×1080)'} downloaded!`
    });
  };

  // Copy Graphic Image to Clipboard
  const handleCopyGraphicImage = async () => {
    if (!canvasRef.current) return;
    try {
      canvasRef.current.toBlob(async (blob) => {
        if (!blob) return;
        try {
          // Clipboard Item with PNG
          await navigator.clipboard.write([
            new ClipboardItem({ 'image/png': blob })
          ]);
          setCopiedImage(true);
          setTimeout(() => setCopiedImage(false), 2500);
          setFeedback({
            type: 'success',
            message: 'Schedule graphic image copied to clipboard!'
          });
        } catch (e) {
          handleDownloadGraphic();
        }
      });
    } catch {
      handleDownloadGraphic();
    }
  };

  // Save Social Settings & Webhook
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTruck) return;
    setSavingSettings(true);
    setFeedback(null);

    try {
      const config: SocialPublishingConfig = {
        autoPublishEnabled,
        publishTime,
        xUsername: xUsername.trim(),
        instagramUsername: igUsername.trim(),
        webhookUrl: webhookUrl.trim(),
        preferredTone: tone,
      };

      await truckService.updateTruck(selectedTruck.id, {
        twitter: xUsername.trim(),
        instagram: igUsername.trim(),
        socialPublishingConfig: config
      });

      // If webhook tested
      if (webhookUrl.trim() && autoPublishEnabled && selectedSchedule) {
        await socialPublisherService.triggerWebhookPublish(webhookUrl.trim(), {
          event: 'schedule.autopublish_test',
          truck: { id: selectedTruck.id, name: selectedTruck.name },
          schedule: selectedSchedule,
          location: selectedLocation,
          caption: postText
        });
      }

      setFeedback({
        type: 'success',
        message: 'Social auto-publisher settings successfully saved.'
      });
    } catch (err: any) {
      console.error(err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to save social settings.'
      });
    } finally {
      setSavingSettings(false);
    }
  };

  // Character Counter for Twitter / X
  const charLimit = 280;
  const charCount = postText.length;
  const isOverLimit = activePlatform === 'x_twitter' && charCount > charLimit;

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
        <RefreshCw className="h-7 w-7 text-indigo-600 animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-700">Loading your food truck schedules and social channels...</p>
      </div>
    );
  }

  if (trucks.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs">
        <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <Share2 className="h-6 w-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900 mb-1">No Food Trucks Registered</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto mb-4">
          You need at least one active food truck profile to generate and publish daily schedule broadcasts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-2xl shadow-xs">
              <Share2 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">Social Media Auto-Publisher</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200">
                  X / Twitter • Instagram
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically format, generate visual schedule graphics, and broadcast your daily stops directly to your followers.
              </p>
            </div>
          </div>

          {/* Truck Selector */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Truck:</span>
            <select
              value={selectedTruckId}
              onChange={(e) => handleTruckChange(e.target.value)}
              className="px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 bg-slate-50 hover:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
            >
              {trucks.map(t => (
                <option key={t.id} value={t.id}>{t.name} ({t.cuisine})</option>
              ))}
            </select>
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center gap-2 mt-6 pt-4 border-t border-slate-100 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveView('composer')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              activeView === 'composer' 
                ? 'bg-indigo-600 text-white shadow-xs' 
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            <span>Post Composer & 1-Click Share</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('graphic')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              activeView === 'graphic' 
                ? 'bg-indigo-600 text-white shadow-xs' 
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <FileImage className="h-3.5 w-3.5" />
            <span>Instagram Story / Banner Graphic</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('automation')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              activeView === 'automation' 
                ? 'bg-indigo-600 text-white shadow-xs' 
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Automation & Webhooks</span>
            {autoPublishEnabled && (
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveView('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              activeView === 'history' 
                ? 'bg-indigo-600 text-white shadow-xs' 
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Broadcast History ({postLogs.length})</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`p-4 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 shadow-xs ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
            : feedback.type === 'error'
              ? 'bg-rose-50 text-rose-800 border border-rose-200'
              : 'bg-blue-50 text-blue-800 border border-blue-200'
        }`}>
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-700">×</button>
        </div>
      )}

      {/* VIEW 1: COMPOSER & 1-CLICK SHARING */}
      {activeView === 'composer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Schedule Selection & Customization Controls */}
          <div className="lg:col-span-5 space-y-6">
            {/* Schedule Selector Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-indigo-600" />
                  Select Operating Schedule
                </label>
                <span className="text-[11px] text-slate-400 font-medium">
                  {schedules.length} stops available
                </span>
              </div>

              {schedules.length === 0 ? (
                <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 text-center space-y-2">
                  <p className="text-xs text-amber-900 font-medium">
                    No scheduled stops found for {selectedTruck?.name}.
                  </p>
                  <p className="text-[11px] text-amber-700">
                    Add a stop in your schedule tab to broadcast your location.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {schedules.slice(0, 4).map(s => {
                    const loc = locations[s.locationId];
                    const isSelected = s.id === selectedScheduleId;
                    const dateFormatted = socialPublisherService.formatScheduleDate(s.date);
                    const isToday = s.date === new Date().toISOString().split('T')[0];

                    return (
                      <button
                        type="button"
                        key={s.id}
                        onClick={() => setSelectedScheduleId(s.id)}
                        className={`w-full text-left p-3 rounded-xl border transition-all flex items-start justify-between gap-2 ${
                          isSelected 
                            ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-500 shadow-2xs' 
                            : 'border-slate-200 hover:border-slate-300 bg-slate-50/50 hover:bg-white'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">{dateFormatted}</span>
                            {isToday && (
                              <span className="px-1.5 py-0.2 bg-emerald-600 text-white text-[10px] font-bold rounded-full">
                                TODAY
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-slate-700 mt-1 flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-indigo-500 shrink-0" />
                            <span className="truncate">{loc?.name || 'Bellevue Hub'}</span>
                          </p>
                          <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5 pl-4">
                            <Clock className="h-3 w-3 shrink-0" />
                            <span>{socialPublisherService.formatTime(s.startTime)} - {socialPublisherService.formatTime(s.endTime)}</span>
                          </p>
                        </div>

                        {isSelected && (
                          <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0 mt-1" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Post Tone & Message Customization */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                  Post Tone & Hook
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['enthusiastic', 'concise', 'urgent', 'foodie'] as const).map(t => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => setTone(t)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold capitalize text-center border transition-all ${
                        tone === t 
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-300 ring-1 ring-indigo-400' 
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {t === 'enthusiastic' ? '🎉 Lunch Alert' : t === 'concise' ? '📋 Bullet Brief' : t === 'urgent' ? '🔥 Live Now' : '🌮 Foodie Craving'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Crew Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Custom Crew Note / Special
                </label>
                <input
                  type="text"
                  placeholder="e.g. Free Mexican Coke with combo orders!"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Menu Highlights Checkboxes */}
              {menuItems.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Featured Specials on Today's Post
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {menuItems.slice(0, 6).map(item => {
                      const isChecked = selectedHighlights.includes(item.name);
                      return (
                        <button
                          type="button"
                          key={item.id}
                          onClick={() => {
                            if (isChecked) {
                              setSelectedHighlights(selectedHighlights.filter(h => h !== item.name));
                            } else {
                              setSelectedHighlights([...selectedHighlights, item.name]);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                            isChecked 
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300' 
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {isChecked ? '✓ ' : '+ '}
                          {item.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Toggles */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeHashtags}
                    onChange={(e) => setIncludeHashtags(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                  />
                  <span>Include Bellevue & Cuisine Hashtags</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeDirectionsLink}
                    onChange={(e) => setIncludeDirectionsLink(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                  />
                  <span>Include Google Maps Navigation Link</span>
                </label>
              </div>
            </div>
          </div>

          {/* Right Column: Platform Preview & 1-Click Publishing Bar */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              {/* Platform Selector Header */}
              <div className="bg-slate-50 p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActivePlatform('x_twitter')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      activePlatform === 'x_twitter'
                        ? 'bg-black text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="font-extrabold text-sm">𝕏</span>
                    <span>X (Twitter)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePlatform('instagram')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      activePlatform === 'instagram'
                        ? 'bg-gradient-to-r from-pink-500 via-rose-500 to-amber-500 text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Instagram className="h-4 w-4" />
                    <span>Instagram</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {activePlatform === 'x_twitter' && (
                    <div className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                      isOverLimit 
                        ? 'bg-rose-50 text-rose-700 border-rose-200' 
                        : charCount > 240 
                          ? 'bg-amber-50 text-amber-700 border-amber-200' 
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}>
                      {charCount} / {charLimit} chars
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowPhoneModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-colors shadow-2xs"
                    title="Open full mobile phone preview"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-indigo-600" />
                    <span className="hidden sm:inline">Phone Mockup</span>
                  </button>
                </div>
              </div>

              {/* View Mode Bar: Editor / Live Feed Preview / Split */}
              <div className="px-5 py-2.5 bg-slate-100/60 border-b border-slate-200/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setComposerMode('editor')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      composerMode === 'editor'
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                    }`}
                  >
                    <Edit3 className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Post Editor</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setComposerMode('preview')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      composerMode === 'preview'
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Feed Preview Window</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setComposerMode('split')}
                    className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      composerMode === 'split'
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                    }`}
                  >
                    <Columns className="h-3.5 w-3.5 text-purple-600" />
                    <span>Split View</span>
                  </button>
                </div>

                <div className="text-[11px] font-medium text-slate-500 hidden md:block">
                  {composerMode === 'editor' ? 'Adjust copy & preview live' : composerMode === 'preview' ? 'Visual feed preview' : 'Real-time sync'}
                </div>
              </div>

              {/* MODE 1: POST EDITOR (With Collapsible Live Preview Window) */}
              {composerMode === 'editor' && (
                <div className="p-5 space-y-5">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                      <span className="font-semibold text-slate-700">
                        Live Formatted Post Copy (Editable)
                      </span>
                      <span>Adjust copy before 1-click posting</span>
                    </div>

                    <textarea
                      rows={activePlatform === 'instagram' ? 10 : 6}
                      value={postText}
                      onChange={(e) => setPostText(e.target.value)}
                      className="w-full p-4 border border-slate-300 rounded-xl text-sm font-mono leading-relaxed bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors shadow-2xs"
                      placeholder="Schedule details will render here..."
                    />

                    {isOverLimit && (
                      <p className="mt-2 text-xs text-rose-600 font-bold flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4" />
                        <span>Post exceeds Twitter 280-character limit. Trim copy or toggle hashtags.</span>
                      </p>
                    )}
                  </div>

                  {/* 1-Click Publishing Action Bar */}
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleCopyText}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-colors shadow-2xs"
                    >
                      {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                      <span>{copied ? 'Copied to Clipboard!' : 'Copy Caption Text'}</span>
                    </button>

                    <div className="flex items-center gap-2">
                      {activePlatform === 'x_twitter' ? (
                        <button
                          type="button"
                          onClick={handleShareToTwitter}
                          disabled={publishing || isOverLimit || !postText}
                          className="inline-flex items-center gap-2 px-6 py-2.5 bg-black hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                        >
                          <span className="font-extrabold text-sm">𝕏</span>
                          <span>Post Directly to X (Twitter)</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleShareToInstagram}
                          disabled={publishing || !postText}
                          className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-700 hover:to-rose-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                        >
                          <Instagram className="h-4 w-4" />
                          <span>Copy & Open Instagram Web / App</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expandable Live Social Preview Window */}
                  <div className="mt-4 pt-4 border-t border-slate-200">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Eye className="h-3.5 w-3.5 text-indigo-600" />
                          <span>Live Preview Window</span>
                        </span>
                        <span className="text-[10px] bg-slate-100 text-slate-600 font-semibold px-2 py-0.5 rounded-full">
                          Updates live as you type
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowInlinePreview(p => !p)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800"
                      >
                        <span>{showInlinePreview ? 'Collapse Preview' : 'Expand Preview Window'}</span>
                        {showInlinePreview ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                    </div>

                    {showInlinePreview && selectedTruck && (
                      <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200/90">
                        <SocialPreviewCard
                          platform={activePlatform}
                          truck={selectedTruck}
                          schedule={selectedSchedule}
                          location={selectedLocation}
                          content={postText}
                          xUsername={xUsername}
                          instagramUsername={igUsername}
                          graphicDataUrl={graphicDataUrl}
                          graphicAspectRatio={graphicAspectRatio}
                          onOpenGraphicTab={() => setActiveView('graphic')}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* MODE 2: DEDICATED FEED PREVIEW WINDOW */}
              {composerMode === 'preview' && selectedTruck && (
                <div className="p-6 space-y-6">
                  <div className="bg-slate-50/80 p-5 rounded-2xl border border-slate-200">
                    <SocialPreviewCard
                      platform={activePlatform}
                      truck={selectedTruck}
                      schedule={selectedSchedule}
                      location={selectedLocation}
                      content={postText}
                      xUsername={xUsername}
                      instagramUsername={igUsername}
                      graphicDataUrl={graphicDataUrl}
                      graphicAspectRatio={graphicAspectRatio}
                      onOpenGraphicTab={() => setActiveView('graphic')}
                    />
                  </div>

                  {/* 1-Click Publishing Bar directly inside the Preview Window */}
                  <div className="p-4 bg-slate-900 rounded-2xl text-white flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                        {activePlatform === 'x_twitter' ? <span className="font-extrabold text-lg">𝕏</span> : <Instagram className="h-5 w-5 text-pink-400" />}
                      </div>
                      <div>
                        <p className="text-xs font-bold">Ready to broadcast this stop?</p>
                        <p className="text-[11px] text-slate-300">
                          {activePlatform === 'x_twitter' ? 'Launches your X tweet composer pre-filled.' : 'Copies caption and launches Instagram directly.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setComposerMode('editor')}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-200 hover:text-white hover:bg-white/10 transition-colors border border-white/20"
                      >
                        Edit Copy
                      </button>

                      {activePlatform === 'x_twitter' ? (
                        <button
                          type="button"
                          onClick={handleShareToTwitter}
                          disabled={publishing || isOverLimit || !postText}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2 bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                        >
                          <span className="font-extrabold text-sm">𝕏</span>
                          <span>Post Directly to X</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleShareToInstagram}
                          disabled={publishing || !postText}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2 bg-gradient-to-r from-pink-500 via-rose-500 to-amber-500 hover:opacity-90 text-white text-xs font-bold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                        >
                          <Instagram className="h-4 w-4" />
                          <span>Copy & Open Instagram</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* MODE 3: SPLIT VIEW (Side-by-side or stacked) */}
              {composerMode === 'split' && selectedTruck && (
                <div className="p-5 space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                    {/* Left: Editor */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="font-bold flex items-center gap-1">
                          <Edit3 className="h-3.5 w-3.5 text-indigo-600" />
                          <span>Post Copy Editor</span>
                        </span>
                        <span>{charCount} chars</span>
                      </div>

                      <textarea
                        rows={14}
                        value={postText}
                        onChange={(e) => setPostText(e.target.value)}
                        className="w-full p-3.5 border border-slate-300 rounded-xl text-xs font-mono leading-relaxed bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors shadow-2xs"
                        placeholder="Schedule details..."
                      />

                      <button
                        type="button"
                        onClick={handleCopyText}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-colors shadow-2xs"
                      >
                        {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                        <span>{copied ? 'Copied to Clipboard!' : 'Copy Caption Text'}</span>
                      </button>
                    </div>

                    {/* Right: Real-time Live Preview */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="font-bold flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Real-Time Feed Preview</span>
                        </span>
                      </div>

                      <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 max-h-[460px] overflow-y-auto">
                        <SocialPreviewCard
                          platform={activePlatform}
                          truck={selectedTruck}
                          schedule={selectedSchedule}
                          location={selectedLocation}
                          content={postText}
                          xUsername={xUsername}
                          instagramUsername={igUsername}
                          graphicDataUrl={graphicDataUrl}
                          graphicAspectRatio={graphicAspectRatio}
                          onOpenGraphicTab={() => setActiveView('graphic')}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Bottom Unified 1-Click Publishing Bar */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                    {activePlatform === 'x_twitter' ? (
                      <button
                        type="button"
                        onClick={handleShareToTwitter}
                        disabled={publishing || isOverLimit || !postText}
                        className="inline-flex items-center gap-2 px-6 py-2.5 bg-black hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                      >
                        <span className="font-extrabold text-sm">𝕏</span>
                        <span>Post Directly to X (Twitter)</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleShareToInstagram}
                        disabled={publishing || !postText}
                        className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-700 hover:to-rose-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                      >
                        <Instagram className="h-4 w-4" />
                        <span>Copy & Open Instagram Web / App</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Helper Tips */}
            <div className="bg-indigo-50/70 border border-indigo-100 rounded-2xl p-4 text-xs text-indigo-900 space-y-1">
              <span className="font-bold flex items-center gap-1.5 text-indigo-950">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                Food Truck Owner Pro Tip:
              </span>
              <p className="text-slate-600 leading-relaxed">
                Bellevue lunch crowds check X & Instagram between 10:30 AM and 11:30 AM. Sharing your stop by 10:00 AM drives up to 40% higher lunchtime curbside turnout!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: INSTAGRAM STORY & BANNER GRAPHIC CUSTOMIZER */}
      {activeView === 'graphic' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
          {/* Header & Export Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileImage className="h-5 w-5 text-indigo-600" />
                <span>Story & Banner Graphic Customizer</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Design custom branded graphics for Instagram Stories and Feed banners using photos from your truck, menu dishes, or user uploads.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyGraphicImage}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-2xs"
              >
                {copiedImage ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedImage ? 'Image Copied!' : 'Copy Image'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadGraphic}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PNG ({graphicAspectRatio === '9:16' ? '1080×1920' : '1080×1080'})</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Graphic Canvas & Controls (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              {/* Aspect Ratio Switcher */}
              <div className="flex items-center justify-between bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setGraphicAspectRatio('1:1')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    graphicAspectRatio === '1:1'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>1:1 Square Feed</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGraphicAspectRatio('9:16')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    graphicAspectRatio === '9:16'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>9:16 Instagram Story</span>
                </button>
              </div>

              {/* Live Canvas Preview Frame */}
              <div className="bg-slate-950 p-2.5 rounded-2xl shadow-lg border border-slate-800 flex items-center justify-center overflow-hidden">
                <canvas
                  ref={canvasRef}
                  className={`w-full h-auto rounded-xl shadow-inner block transition-all ${
                    graphicAspectRatio === '9:16' ? 'max-h-[520px] aspect-[9/16]' : 'aspect-square'
                  }`}
                />
              </div>

              {/* Dynamic Background Overlay Scrim Slider */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <SunDim className="h-4 w-4 text-indigo-600" />
                    <span className="text-xs font-bold text-slate-900">Dynamic Background Overlay</span>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800">
                    {overlayOpacity}% Darkness
                  </span>
                </div>

                <div className="space-y-1.5">
                  <input
                    type="range"
                    min={0}
                    max={90}
                    step={5}
                    value={overlayOpacity}
                    onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                    className="w-full accent-indigo-600 cursor-pointer h-2 bg-slate-200 rounded-lg"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 font-medium px-0.5">
                    <span>0% (Clean Photo)</span>
                    <span>45% (Balanced)</span>
                    <span>90% (Maximum Contrast)</span>
                  </div>
                </div>

                {/* Quick Presets */}
                <div className="flex items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-slate-500 font-medium mr-1">Presets:</span>
                  {[
                    { label: 'Clear 15%', value: 15 },
                    { label: 'Subtle 30%', value: 30 },
                    { label: 'Default 45%', value: 45 },
                    { label: 'Bold 65%', value: 65 },
                    { label: 'Deep 80%', value: 80 }
                  ].map(preset => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setOverlayOpacity(preset.value)}
                      className={`text-[10px] px-2 py-0.5 rounded-md font-semibold transition-colors ${
                        overlayOpacity === preset.value
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed border-t border-slate-200/70 pt-2">
                  Tip: Adjusting the dark overlay guarantees your schedule hours and location remain sharp and readable regardless of photo brightness.
                </p>
              </div>
            </div>

            {/* RIGHT COLUMN: User Gallery & Background Asset Manager (7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              {/* Asset Manager Header */}
              <div className="flex items-center justify-between pb-1">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Layers className="h-4 w-4 text-indigo-600" />
                    <span>User Gallery & Background Assets</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    Select a photo from your food truck profile, upload custom banners, or pick a curated theme.
                  </p>
                </div>
              </div>

              {/* Drag & Drop Upload Zone */}
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  if (e.dataTransfer.files?.[0]) {
                    handleUploadFile(e.dataTransfer.files[0]);
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-all ${
                  isDraggingFile
                    ? 'border-indigo-600 bg-indigo-50/70'
                    : 'border-slate-300 hover:border-indigo-400 bg-slate-50/50 hover:bg-slate-50'
                }`}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleUploadFile(e.target.files[0]);
                    }
                  }}
                />

                <div className="space-y-2">
                  <div className="w-10 h-10 mx-auto rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                    {isUploadingAsset ? (
                      <RefreshCw className="h-5 w-5 animate-spin" />
                    ) : (
                      <UploadCloud className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {isUploadingAsset ? 'Optimizing & Saving Asset...' : 'Click to Upload or Drag & Drop Photo'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Supports JPG, PNG, WEBP (Saved into your food truck's Reusable Gallery)
                    </p>
                  </div>
                </div>
              </div>

              {/* Active Background Status Bar */}
              <div className="p-3 bg-slate-100 rounded-xl flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-medium">Active Background:</span>
                  <span className="font-bold text-slate-800">
                    {selectedBgImage ? 'Custom Asset Selected' : 'Truck Exterior (Default)'}
                  </span>
                </div>
                {selectedBgImage && (
                  <button
                    type="button"
                    onClick={() => setSelectedBgImage('')}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-800 underline"
                  >
                    Reset to Default Photo
                  </button>
                )}
              </div>

              {/* SECTION A: Reusable User Uploads */}
              {selectedTruck && (selectedTruck.galleryImages || []).length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                      Your Uploaded Assets ({(selectedTruck.galleryImages || []).length})
                    </span>
                    <span className="text-[11px] text-slate-400">Reusable across all future broadcasts</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto pr-1">
                    {(selectedTruck.galleryImages || []).map((img, idx) => {
                      const assetUrl = typeof img === 'string' ? img : img.url;
                      const assetId = typeof img === 'string' ? `upload_${idx}` : img.id;
                      const assetName = typeof img === 'string' ? `Upload ${idx + 1}` : img.name;
                      const isSelected = selectedBgImage === assetUrl;

                      return (
                        <div
                          key={assetId}
                          onClick={() => setSelectedBgImage(assetUrl)}
                          className={`group relative rounded-xl overflow-hidden border-2 cursor-pointer transition-all aspect-video bg-slate-900 ${
                            isSelected ? 'border-indigo-600 ring-2 ring-indigo-300' : 'border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <img
                            src={assetUrl}
                            alt={assetName}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between p-2">
                            <span className="text-[10px] font-bold text-white truncate max-w-[80px]">
                              {assetName}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteUploadedAsset(assetId, assetUrl, e)}
                              className="p-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors"
                              title="Delete from User Gallery"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                          {isSelected && (
                            <div className="absolute top-1.5 left-1.5 bg-indigo-600 text-white rounded-full p-0.5 shadow-sm">
                              <Check className="h-3 w-3" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SECTION B: Food Truck Profile & Menu Photos */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider text-[11px] block">
                  Profile & Menu Dish Photos
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {/* Truck Profile Photo */}
                  {(selectedTruck?.truckPhoto || selectedTruck?.image) && (
                    <div
                      onClick={() => setSelectedBgImage(getTruckCoverImage(selectedTruck))}
                      className={`relative rounded-xl overflow-hidden border-2 cursor-pointer transition-all aspect-video bg-slate-900 group ${
                        (!selectedBgImage || selectedBgImage === getTruckCoverImage(selectedTruck) || selectedBgImage === selectedTruck.truckPhoto || selectedBgImage === selectedTruck.image)
                          ? 'border-indigo-600 ring-2 ring-indigo-300'
                          : 'border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <img
                        src={getTruckCoverImage(selectedTruck)}
                        alt={selectedTruck.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-0 inset-x-0 bg-black/60 px-2 py-1">
                        <p className="text-[10px] text-white font-bold truncate">Truck Exterior</p>
                      </div>
                      {(!selectedBgImage || selectedBgImage === getTruckCoverImage(selectedTruck) || selectedBgImage === selectedTruck.truckPhoto || selectedBgImage === selectedTruck.image) && (
                        <div className="absolute top-1.5 left-1.5 bg-indigo-600 text-white rounded-full p-0.5 shadow-sm">
                          <Check className="h-3 w-3" />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Menu Board Photo */}
                  {selectedTruck?.menuPhoto && (
                    <div
                      onClick={() => setSelectedBgImage(selectedTruck.menuPhoto!)}
                      className={`relative rounded-xl overflow-hidden border-2 cursor-pointer transition-all aspect-video bg-slate-900 group ${
                        selectedBgImage === selectedTruck.menuPhoto
                          ? 'border-indigo-600 ring-2 ring-indigo-300'
                          : 'border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <img
                        src={selectedTruck.menuPhoto}
                        alt="Menu Board"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-0 inset-x-0 bg-black/60 px-2 py-1">
                        <p className="text-[10px] text-white font-bold truncate">Menu Board</p>
                      </div>
                      {selectedBgImage === selectedTruck.menuPhoto && (
                        <div className="absolute top-1.5 left-1.5 bg-indigo-600 text-white rounded-full p-0.5 shadow-sm">
                          <Check className="h-3 w-3" />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Additional Food Photos */}
                  {(selectedTruck?.foodPhotos || []).map((photoUrl, idx) => (
                    <div
                      key={`food_photo_${idx}`}
                      onClick={() => setSelectedBgImage(photoUrl)}
                      className={`relative rounded-xl overflow-hidden border-2 cursor-pointer transition-all aspect-video bg-slate-900 group ${
                        selectedBgImage === photoUrl
                          ? 'border-indigo-600 ring-2 ring-indigo-300'
                          : 'border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <img
                        src={photoUrl}
                        alt={`Dish ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-0 inset-x-0 bg-black/60 px-2 py-1">
                        <p className="text-[10px] text-white font-bold truncate">Food Photo {idx + 1}</p>
                      </div>
                      {selectedBgImage === photoUrl && (
                        <div className="absolute top-1.5 left-1.5 bg-indigo-600 text-white rounded-full p-0.5 shadow-sm">
                          <Check className="h-3 w-3" />
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Menu Items with Photos */}
                  {menuItems.filter(item => Boolean(item.photo || (item as any).image)).slice(0, 3).map((item) => {
                    const itemImageUrl = item.photo || (item as any).image;
                    return (
                      <div
                        key={`menu_item_${item.id}`}
                        onClick={() => setSelectedBgImage(itemImageUrl)}
                        className={`relative rounded-xl overflow-hidden border-2 cursor-pointer transition-all aspect-video bg-slate-900 group ${
                          selectedBgImage === itemImageUrl
                            ? 'border-indigo-600 ring-2 ring-indigo-300'
                            : 'border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <img
                          src={itemImageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute bottom-0 inset-x-0 bg-black/60 px-2 py-1">
                          <p className="text-[10px] text-white font-bold truncate">{item.name}</p>
                        </div>
                        {selectedBgImage === itemImageUrl && (
                          <div className="absolute top-1.5 left-1.5 bg-indigo-600 text-white rounded-full p-0.5 shadow-sm">
                            <Check className="h-3 w-3" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SECTION C: Curated Food Truck Presets */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider text-[11px] block">
                  Curated Atmosphere Themes
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {PRESET_GALLERY_BACKGROUNDS.map((preset) => {
                    const isSelected = selectedBgImage === preset.url;
                    return (
                      <div
                        key={preset.id}
                        onClick={() => setSelectedBgImage(preset.url)}
                        className={`relative rounded-xl overflow-hidden border-2 cursor-pointer transition-all aspect-video bg-slate-900 group ${
                          isSelected ? 'border-indigo-600 ring-2 ring-indigo-300' : 'border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.name}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute bottom-0 inset-x-0 bg-black/60 px-1.5 py-0.5">
                          <p className="text-[9px] text-white font-bold truncate">{preset.tag}</p>
                        </div>
                        {isSelected && (
                          <div className="absolute top-1 left-1 bg-indigo-600 text-white rounded-full p-0.5 shadow-sm">
                            <Check className="h-2.5 w-2.5" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: AUTOMATION & WEBHOOKS */}
      {activeView === 'automation' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="h-5 w-5 text-indigo-600" />
              <span>Social Handles & Automated Publishing Hub</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Connect your social accounts and set up webhooks for automated hands-off morning schedule dispatch.
            </p>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-6 max-w-2xl">
            {/* Social Handles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  X (Twitter) Handle
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold text-sm">@</span>
                  <input
                    type="text"
                    placeholder="GourminisTruck"
                    value={xUsername.replace('@', '')}
                    onChange={(e) => setXUsername(e.target.value)}
                    className="w-full pl-8 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Instagram Handle
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold text-sm">@</span>
                  <input
                    type="text"
                    placeholder="gourminis_bellevue"
                    value={igUsername.replace('@', '')}
                    onChange={(e) => setIgUsername(e.target.value)}
                    className="w-full pl-8 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* Automation Webhook Integration */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Automation Webhook Dispatch (Zapier / Make / Buffer)
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Trigger an external social scheduler automatically on operating days.
                  </p>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={autoPublishEnabled} 
                    onChange={(e) => setAutoPublishEnabled(e.target.checked)} 
                    className="sr-only peer" 
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              {autoPublishEnabled && (
                <div className="space-y-4 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Webhook Target URL
                    </label>
                    <input
                      type="url"
                      placeholder="https://hooks.zapier.com/hooks/catch/..."
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Preferred Morning Broadcast Time
                    </label>
                    <input
                      type="time"
                      value={publishTime}
                      onChange={(e) => setPublishTime(e.target.value)}
                      className="px-3.5 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <span className="text-[11px] text-slate-400 block mt-1">
                      Target notification window for lunch queue discovery.
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs disabled:opacity-50"
              >
                {savingSettings && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                Save Social Configuration
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW 4: BROADCAST HISTORY AUDIT WITH SECURE DELETION */}
      {activeView === 'history' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <History className="h-5 w-5 text-indigo-600" />
                <span>Publishing & Share Audit History</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Timestamped records of schedule broadcasts generated for {selectedTruck?.name}.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
                {postLogs.length} {postLogs.length === 1 ? 'entry' : 'entries'} logged
              </span>

              {postLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowClearHistoryModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear History</span>
                </button>
              )}
            </div>
          </div>

          {postLogs.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <History className="h-9 w-9 mx-auto mb-2.5 opacity-40" />
              <p className="text-xs font-bold text-slate-600">No broadcast history logged yet.</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Broadcast records will appear here whenever you post or copy schedule announcements.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {postLogs.map(log => {
                const dateFormatted = log.createdAt?.toDate 
                  ? log.createdAt.toDate().toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                  : 'Just now';

                const isDeletingThis = deletingLogId === log.id;

                return (
                  <div 
                    key={log.id} 
                    className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 hover:bg-white flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs transition-colors"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full font-bold uppercase tracking-wider text-[10px] ${
                          log.platform === 'x_twitter'
                            ? 'bg-black text-white'
                            : 'bg-gradient-to-r from-pink-500 to-rose-500 text-white'
                        }`}>
                          {log.platform === 'x_twitter' ? 'X (Twitter)' : 'Instagram'}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-500">{dateFormatted}</span>
                        <span className="text-slate-400">•</span>
                        <span className="text-emerald-700 font-bold capitalize">
                          {(log.status || 'unknown').replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-slate-800 font-mono line-clamp-2 bg-white p-2 rounded-lg border border-slate-200">
                        {log.content}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 sm:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(log.content);
                          setFeedback({ type: 'success', message: 'Re-copied historical post to clipboard!' });
                        }}
                        className="px-3 py-1.5 text-xs font-bold text-indigo-600 bg-white border border-slate-200 hover:bg-indigo-50 rounded-lg transition-colors"
                      >
                        Re-copy
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeletePostLog(log.id)}
                        disabled={isDeletingThis}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-slate-200 transition-colors disabled:opacity-50"
                        title="Delete this record"
                      >
                        {isDeletingThis ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin text-rose-600" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CLEAR ALL HISTORY CONFIRMATION MODAL */}
      {showClearHistoryModal && selectedTruck && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-full bg-rose-100 text-rose-600 shrink-0">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  Clear Broadcast History?
                </h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  This action will permanently scrub all <strong>{postLogs.length} broadcast records</strong> for <strong>{selectedTruck.name}</strong> from your internal audit log.
                </p>
                <div className="mt-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-500 space-y-1">
                  <p><strong>Note on Backend Data Scrubbing:</strong></p>
                  <p>• Scrubbing broadcast logs safely deletes audit trails without corrupting truck schedules or profile metadata.</p>
                  <p>• Live posts published to external social platforms (X or Instagram) remain live on those external services.</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowClearHistoryModal(false)}
                disabled={isClearingHistory}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearAllHistory}
                disabled={isClearingHistory}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors shadow-xs disabled:opacity-50"
              >
                {isClearingHistory && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                <span>{isClearingHistory ? 'Clearing History...' : 'Confirm & Clear History'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REALISTIC MOBILE PHONE PREVIEW MODAL */}
      {showPhoneModal && selectedTruck && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="relative w-full max-w-sm my-8">
            {/* Phone Shell */}
            <div className="bg-slate-900 border-4 border-slate-700 rounded-[46px] p-3.5 shadow-2xl shadow-black/80 ring-1 ring-white/10">
              {/* Dynamic Island / Bezel Top */}
              <div className="flex justify-between items-center px-4 py-1 text-[11px] font-semibold text-white/90 mb-1">
                <span>9:41</span>
                <div className="w-20 h-4 bg-black rounded-full mx-auto" />
                <div className="flex items-center gap-1.5 text-[10px]">
                  <span>5G</span>
                  <div className="w-4 h-2.5 border border-white/80 rounded-xs p-0.5 flex items-center">
                    <div className="w-full h-full bg-white rounded-2xs" />
                  </div>
                </div>
              </div>

              {/* Phone Screen Container */}
              <div className="bg-slate-100 rounded-[34px] overflow-hidden max-h-[620px] flex flex-col shadow-inner">
                {/* Modal Title / Platform Switch in Phone */}
                <div className="bg-white px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActivePlatform('x_twitter')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                        activePlatform === 'x_twitter' ? 'bg-black text-white' : 'text-slate-600 bg-slate-100'
                      }`}
                    >
                      𝕏 Feed
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePlatform('instagram')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                        activePlatform === 'instagram' ? 'bg-gradient-to-r from-pink-500 to-rose-500 text-white' : 'text-slate-600 bg-slate-100'
                      }`}
                    >
                      IG Post
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPhoneModal(false)}
                    className="p-1 text-slate-400 hover:text-slate-800 rounded-full hover:bg-slate-100"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>

                {/* Scrollable Feed Screen */}
                <div className="p-3.5 overflow-y-auto flex-1 space-y-3">
                  <SocialPreviewCard
                    platform={activePlatform}
                    truck={selectedTruck}
                    schedule={selectedSchedule}
                    location={selectedLocation}
                    content={postText}
                    xUsername={xUsername}
                    instagramUsername={igUsername}
                    graphicDataUrl={graphicDataUrl}
                    graphicAspectRatio={graphicAspectRatio}
                    onOpenGraphicTab={() => {
                      setShowPhoneModal(false);
                      setActiveView('graphic');
                    }}
                  />
                </div>

                {/* Phone Bottom Dock / 1-Click Publishing Button */}
                <div className="p-3 bg-white border-t border-slate-200 space-y-2">
                  {activePlatform === 'x_twitter' ? (
                    <button
                      type="button"
                      onClick={() => {
                        handleShareToTwitter();
                        setShowPhoneModal(false);
                      }}
                      disabled={publishing || isOverLimit || !postText}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-black hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                    >
                      <span className="font-extrabold text-sm">𝕏</span>
                      <span>1-Click Post to X (Twitter)</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        handleShareToInstagram();
                        setShowPhoneModal(false);
                      }}
                      disabled={publishing || !postText}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-700 hover:to-rose-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                    >
                      <Instagram className="h-4 w-4" />
                      <span>1-Click Copy & Open Instagram</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {/* Home Bar Indicator */}
                  <div className="w-28 h-1 bg-slate-300 rounded-full mx-auto" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

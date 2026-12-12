import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  deleteDoc,
  writeBatch,
  query, 
  where, 
  orderBy, 
  limit, 
  serverTimestamp, 
  Timestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { Truck, Schedule, Location, SocialPlatform, SocialPostLog, SocialPublishingConfig } from '../types';

const SOCIAL_POSTS_COLLECTION = 'socialPosts';

export interface GeneratePostOptions {
  truck: Truck;
  schedule: Schedule;
  location?: Location | null;
  platform: SocialPlatform;
  tone?: 'enthusiastic' | 'concise' | 'urgent' | 'foodie';
  menuHighlights?: string[];
  customNote?: string;
  includeHashtags?: boolean;
  includeDirectionsLink?: boolean;
}

export const socialPublisherService = {
  /**
   * Format human-readable date e.g. "Friday, Sep 18"
   */
  formatScheduleDate(dateStr: string): string {
    if (!dateStr) return 'Today';
    try {
      const [year, month, day] = dateStr.split('-').map(Number);
      const dateObj = new Date(year, month - 1, day);
      return dateObj.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return dateStr;
    }
  },

  /**
   * Format 24h time "11:00" -> "11:00 AM"
   */
  formatTime(timeStr?: string): string {
    if (!timeStr) return '';
    try {
      const [hours, minutes] = timeStr.split(':').map(Number);
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const h = hours % 12 || 12;
      return `${h}:${String(minutes).padStart(2, '0')} ${ampm}`;
    } catch {
      return timeStr;
    }
  },

  /**
   * Build smart hashtags based on cuisine & Bellevue area
   */
  generateHashtags(truck: Truck, location?: Location | null): string[] {
    const tags = ['#BellevueFoodTrucks', '#BellevueEats', '#SeattleFoodTrucks', '#StreetFood'];
    
    if (truck.cuisine) {
      const cleanCuisine = truck.cuisine.replace(/[^a-zA-Z0-9]/g, '');
      if (cleanCuisine) {
        tags.push(`#${cleanCuisine}`);
        tags.push(`#${cleanCuisine}FoodTruck`);
      }
    }

    if (location?.zone) {
      const cleanZone = location.zone.replace(/[^a-zA-Z0-9]/g, '');
      if (cleanZone) tags.push(`#${cleanZone}`);
    } else {
      tags.push('#DowntownBellevue');
    }

    return tags;
  },

  /**
   * Generates post copy optimized for X/Twitter or Instagram
   */
  generatePostContent(options: GeneratePostOptions): string {
    const { 
      truck, 
      schedule, 
      location, 
      platform, 
      tone = 'enthusiastic', 
      menuHighlights = [], 
      customNote,
      includeHashtags = true,
      includeDirectionsLink = true
    } = options;

    const formattedDate = this.formatScheduleDate(schedule.date);
    const timeRange = `${this.formatTime(schedule.startTime)} - ${this.formatTime(schedule.endTime)}`;
    const locationName = location?.name || 'Downtown Bellevue Hub';
    const address = location?.address || '';
    const tags = includeHashtags ? this.generateHashtags(truck, location) : [];
    
    // Google Maps search query link
    const directionsUrl = location?.address 
      ? `https://maps.google.com/?q=${encodeURIComponent(`${location.name} ${location.address}`)}`
      : '';

    // Highlights snippet
    const highlightsText = menuHighlights.length > 0 
      ? menuHighlights.slice(0, 2).join(' • ') 
      : '';

    if (platform === 'x_twitter') {
      // X / Twitter: Highly optimized for concise ~280 character limit
      let headline = '';
      if (tone === 'concise') {
        headline = `📍 ${truck.name} SCHEDULE: ${formattedDate}`;
      } else if (tone === 'urgent') {
        headline = `🔥 TODAY'S STOP! ${truck.name} is rolling in:`;
      } else if (tone === 'foodie') {
        headline = `🌮 CRAVING ${truck.cuisine.toUpperCase()}? Catch ${truck.name} today!`;
      } else {
        headline = `🚚 LUNCH ALERT! Catch ${truck.name} today (${formattedDate}):`;
      }

      const lines = [
        headline,
        `⏰ ${timeRange}`,
        `📍 ${locationName}${address ? ` (${address.split(',')[0]})` : ''}`
      ];

      if (customNote?.trim()) {
        lines.push(`✨ ${customNote.trim()}`);
      } else if (highlightsText) {
        lines.push(`🍴 On the menu: ${highlightsText}`);
      }

      if (includeDirectionsLink && directionsUrl) {
        lines.push(`🗺️ ${directionsUrl}`);
      }

      if (includeHashtags && tags.length > 0) {
        // Take top 3 tags for Twitter brevity
        lines.push(tags.slice(0, 3).join(' '));
      }

      return lines.join('\n');
    }

    // Instagram Post / Caption (Rich format with linebreaks, story suggestions, and full hashtag cloud)
    let intro = '';
    if (tone === 'concise') {
      intro = `📅 DAILY SCHEDULE UPDATE: ${formattedDate}`;
    } else if (tone === 'urgent') {
      intro = `🚨 FRESH DROP! Setting up at ${locationName}! Fresh & piping hot until sold out.`;
    } else if (tone === 'foodie') {
      intro = `✨ Food truck season in full swing! Treat yourself to authentic ${truck.cuisine} handcrafted by ${truck.name}.`;
    } else {
      intro = `🚚 Catch ${truck.name} in Bellevue today! We're parked and ready to serve you.`;
    }

    const igLines = [
      intro,
      '',
      `🗓️ Date: ${formattedDate}`,
      `⏰ Operating Hours: ${timeRange}`,
      `📍 Hub Location: ${locationName}`,
      address ? `📌 Address: ${address}` : null,
      '',
      customNote?.trim() ? `💬 Note from our crew: "${customNote.trim()}"` : null,
      highlightsText ? `🔥 Featured Specials today:\n👉 ${menuHighlights.join('\n👉 ')}` : null,
      '',
      '👉 Tag a lunch buddy who needs this today!',
      '📲 Check our live location, hours & full menu at Bellevue Food Trucks Hub.',
      includeDirectionsLink && directionsUrl ? `🗺️ Maps Link: ${directionsUrl}` : null,
      '',
      includeHashtags && tags.length > 0 ? tags.join(' ') : null
    ].filter(Boolean) as string[];

    return igLines.join('\n');
  },

  /**
   * Open native X (Twitter) Tweet Composer with prefilled copy
   */
  openTwitterIntent(text: string, customUrl?: string): void {
    const base = 'https://twitter.com/intent/tweet';
    const params = new URLSearchParams();
    params.set('text', text);
    if (customUrl) {
      params.set('url', customUrl);
    }
    const finalUrl = `${base}?${params.toString()}`;
    window.open(finalUrl, '_blank', 'noopener,noreferrer,width=600,height=500');
  },

  /**
   * Open Instagram Web / Creator Studio
   */
  openInstagram(username?: string): void {
    if (username) {
      const clean = username.replace('@', '').trim();
      window.open(`https://www.instagram.com/${clean}/`, '_blank', 'noopener,noreferrer');
    } else {
      window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
    }
  },

  /**
   * Save a social post publication log in Firestore
   */
  async recordSocialPost(log: {
    truckId: string;
    ownerId: string;
    platform: SocialPlatform;
    content: string;
    scheduleId?: string;
    status: 'published' | 'intent_opened' | 'copied' | 'scheduled';
  }): Promise<string> {
    const postRef = doc(collection(db, SOCIAL_POSTS_COLLECTION));
    const newId = postRef.id;

    await setDoc(postRef, {
      id: newId,
      truckId: log.truckId,
      ownerId: log.ownerId,
      platform: log.platform,
      content: log.content.substring(0, 3900),
      scheduleId: log.scheduleId || '',
      status: log.status,
      createdAt: serverTimestamp()
    });

    return newId;
  },

  /**
   * Retrieve recent social post logs for an owner's truck
   */
  async getRecentLogs(truckId: string, maxItems = 10): Promise<SocialPostLog[]> {
    try {
      const q = query(
        collection(db, SOCIAL_POSTS_COLLECTION),
        where('truckId', '==', truckId),
        limit(maxItems)
      );
      const snap = await getDocs(q);
      return snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      } as SocialPostLog))
      .sort((a, b) => {
        const timeA = a.createdAt?.seconds || 0;
        const timeB = b.createdAt?.seconds || 0;
        return timeB - timeA;
      });
    } catch (err) {
      console.warn('Failed to fetch post logs:', err);
      return [];
    }
  },

  /**
   * Delete an individual social post log
   */
  async deletePostLog(postId: string): Promise<void> {
    const postRef = doc(db, SOCIAL_POSTS_COLLECTION, postId);
    await deleteDoc(postRef);
  },

  /**
   * Clear all social post logs for a specific truck
   */
  async clearPostLogs(truckId: string): Promise<number> {
    const q = query(
      collection(db, SOCIAL_POSTS_COLLECTION),
      where('truckId', '==', truckId)
    );
    const snap = await getDocs(q);
    if (snap.empty) return 0;

    const batch = writeBatch(db);
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    return snap.size;
  },

  /**
   * Trigger external automation webhook (e.g. Zapier, Make, Buffer)
   */
  async triggerWebhookPublish(webhookUrl: string, payload: any): Promise<{ success: boolean; message: string }> {
    if (!webhookUrl || !webhookUrl.startsWith('http')) {
      return { success: false, message: 'Invalid webhook URL.' };
    }

    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        return { success: true, message: 'Webhook triggered successfully.' };
      } else {
        return { success: false, message: `Webhook responded with status ${res.status}` };
      }
    } catch (err: any) {
      return { success: false, message: err.message || 'Network error triggering webhook.' };
    }
  },

  /**
   * Draw high-resolution social graphic on an HTML5 canvas (1080x1080 Feed or 1080x1920 Story)
   */
  drawSocialCard(
    canvas: HTMLCanvasElement, 
    data: {
      truckName: string;
      cuisine: string;
      dateStr: string;
      timeRange: string;
      locationName: string;
      address: string;
      featuredNote?: string;
      photoUrl?: string;
      aspectRatio?: '1:1' | '9:16';
      overlayOpacity?: number; // 0 to 90 percent
    }
  ): Promise<void> {
    return new Promise((resolve) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve();
        return;
      }

      const isStory = data.aspectRatio === '9:16';
      const W = 1080;
      const H = isStory ? 1920 : 1080;
      canvas.width = W;
      canvas.height = H;

      // Base background color
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);

      const renderContent = (bgImg?: HTMLImageElement) => {
        // 1. Draw Background Image (cover mode) if available
        if (bgImg) {
          ctx.save();
          const imgAspect = bgImg.width / bgImg.height;
          const canvasAspect = W / H;
          let drawW = W;
          let drawH = H;
          let drawX = 0;
          let drawY = 0;

          if (imgAspect > canvasAspect) {
            drawH = H;
            drawW = H * imgAspect;
            drawX = (W - drawW) / 2;
          } else {
            drawW = W;
            drawH = W / imgAspect;
            drawY = (H - drawH) / 2;
          }

          ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
          ctx.restore();
        } else {
          // Fallback rich gradient
          const bgGradient = ctx.createLinearGradient(0, 0, W, H);
          bgGradient.addColorStop(0, '#0f172a');
          bgGradient.addColorStop(0.5, '#1e1b4b');
          bgGradient.addColorStop(1, '#020617');
          ctx.fillStyle = bgGradient;
          ctx.fillRect(0, 0, W, H);
        }

        // 2. Dynamic Dark Scrim Overlay from Slider (Default 45%)
        const opacityPercent = data.overlayOpacity !== undefined ? Math.max(0, Math.min(90, data.overlayOpacity)) : 45;
        const scrimAlpha = opacityPercent / 100;
        
        ctx.save();
        ctx.fillStyle = `rgba(15, 23, 42, ${scrimAlpha})`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        // 3. Subtle ambient glow accents
        ctx.save();
        const orbGrad = ctx.createRadialGradient(W - 200, 200, 20, W - 200, 200, 450);
        orbGrad.addColorStop(0, 'rgba(239, 68, 68, 0.2)');
        orbGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = orbGrad;
        ctx.beginPath();
        ctx.arc(W - 200, 200, 450, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 4. Render Layout
        if (isStory) {
          // --- 9:16 VERTICAL STORY LAYOUT (1080x1920) ---
          const topMargin = 220;

          // Header Tag
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText('FOOD TRUCKS • TODAY\'S STOP', 80, topMargin);

          // Date Badge
          ctx.save();
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.roundRect(80, topMargin + 40, 400, 56, 16);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(`🗓️ ${data.dateStr.toUpperCase()}`, 104, topMargin + 78);
          ctx.restore();

          // Large Truck Name
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 80px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          let displayName = data.truckName;
          if (displayName.length > 22) displayName = displayName.substring(0, 20) + '...';
          ctx.fillText(displayName, 80, topMargin + 200);

          // Cuisine Tag
          ctx.save();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(80, topMargin + 240, 360, 50, 25);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(`🍴 ${data.cuisine || 'Gourmet Street Food'}`, 108, topMargin + 274);
          ctx.restore();

          // Main Story Schedule Card Box
          const cardY = topMargin + 340;
          ctx.save();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(80, cardY, 920, 680, 32);
          ctx.fill();
          ctx.stroke();

          // Location Section
          ctx.fillStyle = '#f87171';
          ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText('PARKED TODAY AT:', 130, cardY + 80);

          ctx.fillStyle = '#ffffff';
          ctx.font = '800 56px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          let locName = data.locationName;
          if (locName.length > 26) locName = locName.substring(0, 24) + '...';
          ctx.fillText(locName, 130, cardY + 160);

          if (data.address) {
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            let addr = data.address;
            if (addr.length > 40) addr = addr.substring(0, 38) + '...';
            ctx.fillText(`📍 ${addr}`, 130, cardY + 230);
          }

          // Serving Hours Box in Story
          ctx.fillStyle = 'rgba(249, 115, 22, 0.2)';
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.7)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(130, cardY + 300, 820, 130, 20);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#fdba74';
          ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText('SERVING HOURS', 165, cardY + 350);

          ctx.fillStyle = '#ffffff';
          ctx.font = '900 48px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(`⏰ ${data.timeRange}`, 165, cardY + 406);

          // Note / Menu highlight
          ctx.fillStyle = '#e2e8f0';
          ctx.font = 'italic 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          let note = data.featuredNote ? `"${data.featuredNote}"` : '"Order curbside • Track real-time truck location online"';
          if (note.length > 55) note = note.substring(0, 52) + '..."';
          ctx.fillText(note, 130, cardY + 540);
          ctx.restore();

          // Swipe Up / Link sticker placeholder in Story
          ctx.save();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
          ctx.beginPath();
          ctx.roundRect(240, 1600, 600, 90, 45);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('TAP TO VIEW LIVE MENU & MAP 🔗', 540, 1656);
          ctx.textAlign = 'left';
          ctx.restore();

          // Footer
          ctx.fillStyle = '#94a3b8';
          ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText('Live Food Truck Directory & Map', 80, 1820);
        } else {
          // --- 1:1 SQUARE FEED LAYOUT (1080x1080) ---
          // Top Brand Bar
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText('FOOD TRUCKS • LIVE DIRECTORY', 72, 90);

          // Date Badge Container
          ctx.save();
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.roundRect(72, 130, 360, 48, 12);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(`🗓️ ${data.dateStr.toUpperCase()}`, 92, 162);
          ctx.restore();

          // Truck Name Heading
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 68px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          let displayName = data.truckName;
          if (displayName.length > 24) displayName = displayName.substring(0, 22) + '...';
          ctx.fillText(displayName, 72, 255);

          // Cuisine & Price Pill
          ctx.save();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(72, 280, 280, 42, 21);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(`🍴 ${data.cuisine || 'Street Food'} Specialist`, 92, 308);
          ctx.restore();

          // Main Schedule Card Box
          ctx.save();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(72, 360, 936, 480, 28);
          ctx.fill();
          ctx.stroke();

          // Section Title: Location Pin
          ctx.fillStyle = '#f87171';
          ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText('PARKED TODAY AT:', 116, 425);

          // Location Name (Large)
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 52px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          let locName = data.locationName;
          if (locName.length > 28) locName = locName.substring(0, 26) + '...';
          ctx.fillText(locName, 116, 495);

          // Street Address
          if (data.address) {
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            let addr = data.address;
            if (addr.length > 44) addr = addr.substring(0, 42) + '...';
            ctx.fillText(`📍 ${addr}`, 116, 550);
          }

          // Operating Hours Box
          ctx.fillStyle = 'rgba(249, 115, 22, 0.2)';
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.7)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(116, 600, 700, 100, 18);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#fdba74';
          ctx.font = 'bold 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText('SERVING HOURS', 146, 638);

          ctx.fillStyle = '#ffffff';
          ctx.font = '900 38px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(`⏰ ${data.timeRange}`, 146, 680);

          // Note/Featured item
          if (data.featuredNote) {
            ctx.fillStyle = '#e2e8f0';
            ctx.font = 'italic 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            let note = `"${data.featuredNote}"`;
            if (note.length > 55) note = note.substring(0, 52) + '..."';
            ctx.fillText(note, 116, 780);
          } else {
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.fillText('Order fresh curbside • Scan menu & verify real-time status online', 116, 780);
          }
          ctx.restore();

          // Bottom Footer
          ctx.fillStyle = '#94a3b8';
          ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText('Live Food Truck Schedule & Order Portal', 72, 980);

          ctx.fillStyle = '#f97316';
          ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText('FOLLOW ON INSTAGRAM & X FOR UPDATES', 480, 980);
        }

        resolve();
      };

      // Try loading image if provided
      if (data.photoUrl) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => renderContent(img);
        img.onerror = () => renderContent();
        img.src = data.photoUrl;
      } else {
        renderContent();
      }
    });
  }
};

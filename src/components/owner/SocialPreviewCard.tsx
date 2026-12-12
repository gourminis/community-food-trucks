import React, { useState } from 'react';
import { 
  Heart, 
  MessageCircle, 
  Repeat2, 
  Share, 
  Bookmark, 
  MoreHorizontal, 
  MapPin, 
  CheckCircle2, 
  BarChart2, 
  Send, 
  Smile, 
  Compass, 
  Moon, 
  Sun,
  Image as ImageIcon,
  ExternalLink
} from 'lucide-react';
import { Truck, Schedule, Location, SocialPlatform } from '../../types';
import { socialPublisherService } from '../../services/socialPublisherService';
import { getTruckCoverImage, getTruckProfileImage } from '../../utils/defaultImages';

interface SocialPreviewCardProps {
  platform: SocialPlatform;
  truck: Truck;
  schedule?: Schedule | null;
  location?: Location | null;
  content: string;
  xUsername?: string;
  instagramUsername?: string;
  graphicDataUrl?: string | null;
  graphicAspectRatio?: '1:1' | '9:16';
  onOpenGraphicTab?: () => void;
}

export function SocialPreviewCard({
  platform,
  truck,
  schedule,
  location,
  content,
  xUsername,
  instagramUsername,
  graphicDataUrl,
  graphicAspectRatio = '1:1',
  onOpenGraphicTab
}: SocialPreviewCardProps) {
  const [twitterDarkMode, setTwitterDarkMode] = useState(false);
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [likeCount, setLikeCount] = useState(38);

  const cleanXHandle = (xUsername || truck.twitter || truck.name.toLowerCase().replace(/[^a-z0-9]/g, '')).replace('@', '');
  const cleanIgHandle = (instagramUsername || truck.instagram || truck.name.toLowerCase().replace(/[^a-z0-9_]/g, '_')).replace('@', '');

  const truckAvatar = getTruckProfileImage(truck);

  // Format content with highlighted hashtags and URLs
  const renderFormattedText = (text: string, isTwitter = false) => {
    if (!text) {
      return <span className="text-slate-400 italic">No post copy generated yet. Select a schedule stop above.</span>;
    }

    const lines = text.split('\n');
    return lines.map((line, lIdx) => {
      // Split words to highlight hashtags, @mentions, and URLs
      const words = line.split(/(\s+)/);
      return (
        <React.Fragment key={lIdx}>
          {words.map((part, wIdx) => {
            if (part.startsWith('#')) {
              return (
                <span 
                  key={wIdx} 
                  className={isTwitter 
                    ? (twitterDarkMode ? 'text-sky-400 font-medium' : 'text-sky-600 font-medium') 
                    : 'text-indigo-900 font-semibold'
                  }
                >
                  {part}
                </span>
              );
            }
            if (part.startsWith('@')) {
              return (
                <span 
                  key={wIdx} 
                  className={isTwitter 
                    ? (twitterDarkMode ? 'text-sky-400 font-medium' : 'text-sky-600 font-medium') 
                    : 'text-indigo-700 font-semibold'
                  }
                >
                  {part}
                </span>
              );
            }
            if (part.startsWith('http://') || part.startsWith('https://')) {
              return (
                <span 
                  key={wIdx} 
                  className={`underline break-all ${
                    isTwitter 
                      ? (twitterDarkMode ? 'text-sky-400' : 'text-sky-600') 
                      : 'text-blue-600'
                  }`}
                >
                  {part}
                </span>
              );
            }
            return <span key={wIdx}>{part}</span>;
          })}
          {lIdx < lines.length - 1 && <br />}
        </React.Fragment>
      );
    });
  };

  const handleToggleLike = () => {
    if (liked) {
      setLikeCount(p => p - 1);
      setLiked(false);
    } else {
      setLikeCount(p => p + 1);
      setLiked(true);
    }
  };

  return (
    <div className="space-y-3">
      {/* Preview Header & Controls */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {platform === 'x_twitter' ? 'Live X (Twitter) Feed Preview' : 'Live Instagram Post Preview'}
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        </div>

        {platform === 'x_twitter' && (
          <button
            type="button"
            onClick={() => setTwitterDarkMode(p => !p)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            {twitterDarkMode ? (
              <>
                <Sun className="h-3 w-3 text-amber-500" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="h-3 w-3 text-indigo-500" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* ===================== X (TWITTER) PREVIEW MOCKUP ===================== */}
      {platform === 'x_twitter' && (
        <div className={`rounded-2xl border transition-colors shadow-xs overflow-hidden ${
          twitterDarkMode 
            ? 'bg-black border-slate-800 text-slate-100' 
            : 'bg-white border-slate-200 text-slate-900'
        }`}>
          {/* Twitter Top Bar */}
          <div className={`px-4 py-3 border-b flex items-center justify-between text-xs font-semibold ${
            twitterDarkMode ? 'border-slate-800/80 text-slate-400' : 'border-slate-100 text-slate-500'
          }`}>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-current">𝕏</span>
              <span>Post from @{cleanXHandle}</span>
            </div>
            <span className="text-[11px] font-normal">What's happening</span>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex gap-3">
              {/* Avatar */}
              <div className="shrink-0">
                {truckAvatar ? (
                  <img
                    src={truckAvatar}
                    alt={truck.name}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 shadow-2xs"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-white font-bold flex items-center justify-center text-sm shadow-2xs">
                    {truck.name.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>

              {/* Tweet Body */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`font-bold text-sm leading-none ${twitterDarkMode ? 'text-white' : 'text-slate-900'}`}>
                      {truck.name}
                    </span>
                    <span className="inline-flex items-center text-sky-500">
                      <CheckCircle2 className="h-3.5 w-3.5 fill-sky-500 text-white" />
                    </span>
                    <span className={`text-xs ${twitterDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                      @{cleanXHandle}
                    </span>
                    <span className={twitterDarkMode ? 'text-slate-500' : 'text-slate-400'}>·</span>
                    <span className={`text-xs ${twitterDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                      Just now
                    </span>
                  </div>

                  <button className={`${twitterDarkMode ? 'text-slate-500 hover:text-slate-300' : 'text-slate-400 hover:text-slate-600'}`}>
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </div>

                {/* Tweet Text */}
                <div className={`mt-2 text-sm leading-relaxed whitespace-pre-wrap ${twitterDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>
                  {renderFormattedText(content, true)}
                </div>

                {/* Attached Graphic or Media Card (if available) */}
                {graphicDataUrl ? (
                  <div className="mt-3 rounded-2xl overflow-hidden border border-slate-700/50 shadow-xs relative group">
                    <img
                      src={graphicDataUrl}
                      alt="Schedule Banner"
                      className="w-full h-auto object-cover max-h-72"
                    />
                    <div className="absolute top-2 right-2 bg-black/70 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                      Graphic Attached
                    </div>
                  </div>
                ) : truck.truckPhoto ? (
                  <div className="mt-3 rounded-2xl overflow-hidden border border-slate-200 shadow-xs max-h-60 relative">
                    <img
                      src={getTruckCoverImage(truck)}
                      alt={truck.name}
                      className="w-full h-48 object-cover"
                    />
                    {onOpenGraphicTab && (
                      <button
                        type="button"
                        onClick={onOpenGraphicTab}
                        className="absolute bottom-2 right-2 bg-black/75 hover:bg-black text-white text-[11px] font-semibold px-2.5 py-1 rounded-lg backdrop-blur-xs flex items-center gap-1 transition-colors"
                      >
                        <ImageIcon className="h-3 w-3" />
                        <span>Generate Custom Banner</span>
                      </button>
                    )}
                  </div>
                ) : null}

                {/* Simulated Twitter Actions Bar */}
                <div className={`mt-4 pt-3 border-t flex items-center justify-between text-xs max-w-md ${
                  twitterDarkMode ? 'border-slate-800/80 text-slate-400' : 'border-slate-100 text-slate-500'
                }`}>
                  <button className="flex items-center gap-1.5 hover:text-sky-500 transition-colors group">
                    <div className="p-1.5 rounded-full group-hover:bg-sky-500/10 transition-colors">
                      <MessageCircle className="h-4 w-4" />
                    </div>
                    <span>4</span>
                  </button>

                  <button className="flex items-center gap-1.5 hover:text-emerald-500 transition-colors group">
                    <div className="p-1.5 rounded-full group-hover:bg-emerald-500/10 transition-colors">
                      <Repeat2 className="h-4 w-4" />
                    </div>
                    <span>8</span>
                  </button>

                  <button 
                    onClick={handleToggleLike}
                    className={`flex items-center gap-1.5 transition-colors group ${
                      liked ? 'text-rose-500' : 'hover:text-rose-500'
                    }`}
                  >
                    <div className="p-1.5 rounded-full group-hover:bg-rose-500/10 transition-colors">
                      <Heart className={`h-4 w-4 ${liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </div>
                    <span>{likeCount}</span>
                  </button>

                  <button className="flex items-center gap-1.5 hover:text-sky-500 transition-colors group">
                    <div className="p-1.5 rounded-full group-hover:bg-sky-500/10 transition-colors">
                      <BarChart2 className="h-4 w-4" />
                    </div>
                    <span>842</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => setBookmarked(p => !p)}
                      className={`p-1.5 rounded-full transition-colors ${
                        bookmarked 
                          ? 'text-sky-500' 
                          : twitterDarkMode ? 'hover:text-sky-400 hover:bg-sky-500/10' : 'hover:text-sky-500 hover:bg-sky-50'
                      }`}
                    >
                      <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-sky-500 text-sky-500' : ''}`} />
                    </button>
                    <button className={`p-1.5 rounded-full transition-colors ${
                      twitterDarkMode ? 'hover:text-sky-400 hover:bg-sky-500/10' : 'hover:text-sky-500 hover:bg-sky-50'
                    }`}>
                      <Share className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== INSTAGRAM POST PREVIEW MOCKUP ===================== */}
      {platform === 'instagram' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden max-w-lg mx-auto">
          {/* IG Header */}
          <div className="p-3.5 flex items-center justify-between border-b border-slate-100">
            <div className="flex items-center gap-3">
              {/* Instagram Story Gradient Ring */}
              <div className="p-[2px] rounded-full bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600">
                <div className="p-[1.5px] bg-white rounded-full">
                  {truckAvatar ? (
                    <img
                      src={truckAvatar}
                      alt={truck.name}
                      className="w-8 h-8 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold flex items-center justify-center text-xs">
                      {truck.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1">
                  <span className="text-xs font-bold text-slate-900 hover:underline cursor-pointer">
                    {cleanIgHandle}
                  </span>
                  <CheckCircle2 className="h-3 w-3 fill-sky-500 text-white inline-block" />
                </div>
                <div className="flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                  <MapPin className="h-2.5 w-2.5 text-rose-500 shrink-0" />
                  <span>{location?.name || 'Downtown Bellevue, WA'}</span>
                </div>
              </div>
            </div>

            <button className="text-slate-500 hover:text-slate-800 p-1">
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>

          {/* IG Media Photo / Banner Box */}
          <div className={`relative bg-slate-950 ${graphicAspectRatio === '9:16' ? 'aspect-[9/16] max-h-[520px]' : 'aspect-square'} flex items-center justify-center overflow-hidden transition-all`}>
            {graphicDataUrl ? (
              <img
                src={graphicDataUrl}
                alt="Schedule Graphic"
                className="w-full h-full object-contain"
              />
            ) : truck.truckPhoto || truck.image ? (
              <img
                src={getTruckCoverImage(truck)}
                alt={truck.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center p-6 text-slate-400 space-y-2">
                <ImageIcon className="h-10 w-10 mx-auto text-slate-600" />
                <p className="text-xs font-medium text-slate-300">
                  Visual Schedule Card Preview
                </p>
                <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                  Click below to synthesize a ready-to-post 1080×1080 graphic for your feed & stories.
                </p>
              </div>
            )}

            {onOpenGraphicTab && (
              <button
                type="button"
                onClick={onOpenGraphicTab}
                className="absolute bottom-3 right-3 bg-black/75 hover:bg-black text-white text-[11px] font-bold px-3 py-1.5 rounded-xl backdrop-blur-xs flex items-center gap-1.5 transition-all shadow-md"
              >
                <ImageIcon className="h-3.5 w-3.5 text-indigo-400" />
                <span>{graphicDataUrl ? 'Regenerate Graphic' : 'Generate Graphic Card'}</span>
              </button>
            )}
          </div>

          {/* IG Actions Bar */}
          <div className="p-3.5 pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4 text-slate-800">
                <button 
                  onClick={handleToggleLike} 
                  className={`hover:scale-110 active:scale-95 transition-transform ${
                    liked ? 'text-rose-500' : 'text-slate-800 hover:text-rose-500'
                  }`}
                >
                  <Heart className={`h-6 w-6 ${liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>
                <button className="text-slate-800 hover:text-slate-600 hover:scale-110 active:scale-95 transition-transform">
                  <MessageCircle className="h-6 w-6" />
                </button>
                <button className="text-slate-800 hover:text-slate-600 hover:scale-110 active:scale-95 transition-transform -rotate-12">
                  <Send className="h-6 w-6" />
                </button>
              </div>

              <button 
                onClick={() => setBookmarked(p => !p)}
                className={`text-slate-800 hover:scale-110 active:scale-95 transition-transform ${
                  bookmarked ? 'text-slate-900' : ''
                }`}
              >
                <Bookmark className={`h-6 w-6 ${bookmarked ? 'fill-slate-900' : ''}`} />
              </button>
            </div>

            {/* IG Likes Count */}
            <p className="text-xs font-bold text-slate-900 mt-2.5">
              {likeCount.toLocaleString()} likes
            </p>

            {/* IG Caption Content */}
            <div className="mt-1.5 text-xs text-slate-800 leading-relaxed">
              <span className="font-bold text-slate-900 mr-2">{cleanIgHandle}</span>
              <span className="whitespace-pre-wrap">{renderFormattedText(content, false)}</span>
            </div>

            {/* Comments Snippet */}
            <p className="text-[11px] text-slate-400 font-medium mt-2 hover:underline cursor-pointer">
              View all 18 comments
            </p>

            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold mt-1">
              2 HOURS AGO • {location?.zone ? `${location.zone.toUpperCase()}` : 'OPERATING REGION'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

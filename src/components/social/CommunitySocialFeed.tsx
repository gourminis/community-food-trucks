import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Radio, 
  Flame, 
  Megaphone, 
  MapPin, 
  Sparkles, 
  Heart, 
  Share2, 
  PlusCircle, 
  Trash2, 
  Search, 
  Utensils, 
  Clock, 
  X, 
  Image as ImageIcon, 
  Check, 
  DollarSign, 
  ExternalLink,
  ChefHat,
  MessageSquare,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { SocialPost, PostType, Truck } from '../../types';
import { socialFeedService } from '../../services/socialFeedService';
import { getTruckCoverImage, getTruckLogoImage } from '../../utils/defaultImages';
import { EditableText } from '../common/EditableText';

interface CommunitySocialFeedProps {
  userTrucks?: Truck[];
  initialFilterType?: PostType | 'all';
}

const POST_TYPE_CONFIG: Record<PostType, { label: string; icon: React.ElementType; color: string; bg: string; border: string }> = {
  special: { 
    label: 'Daily Special', 
    icon: Flame, 
    color: 'text-amber-700', 
    bg: 'bg-amber-50', 
    border: 'border-amber-200' 
  },
  announcement: { 
    label: 'Announcement', 
    icon: Megaphone, 
    color: 'text-indigo-700', 
    bg: 'bg-indigo-50', 
    border: 'border-indigo-200' 
  },
  location_alert: { 
    label: 'Location Update', 
    icon: MapPin, 
    color: 'text-emerald-700', 
    bg: 'bg-emerald-50', 
    border: 'border-emerald-200' 
  },
  update: { 
    label: 'Truck News', 
    icon: Sparkles, 
    color: 'text-purple-700', 
    bg: 'bg-purple-50', 
    border: 'border-purple-200' 
  },
};

const SAMPLE_PHOTO_PRESETS = [
  'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=1200&q=80'
];

export function CommunitySocialFeed({ userTrucks = [], initialFilterType = 'all' }: CommunitySocialFeedProps) {
  const { currentUser, role, isSuperAdmin } = useAuth();
  
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<PostType | 'all'>(initialFilterType);
  const [showComposer, setShowComposer] = useState(false);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);

  // New Post Form State
  const [selectedTruckId, setSelectedTruckId] = useState<string>('');
  const [postType, setPostType] = useState<PostType>('special');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [specialPrice, setSpecialPrice] = useState<string>('');
  const [locationName, setLocationName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canPost = Boolean(currentUser && (isSuperAdmin || role === 'truck_owner' || userTrucks.length > 0));

  // Subscribe to real-time posts feed
  useEffect(() => {
    setLoading(true);
    const unsubscribe = socialFeedService.subscribeToFeed((updatedPosts) => {
      setPosts(updatedPosts);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Preselect first truck if available
  useEffect(() => {
    if (userTrucks.length > 0 && !selectedTruckId) {
      setSelectedTruckId(userTrucks[0].id);
    }
  }, [userTrucks, selectedTruckId]);

  const handleLike = async (post: SocialPost) => {
    if (!currentUser) {
      alert('Please sign in to like food truck updates and daily specials!');
      return;
    }

    // Optimistic UI update
    const hasLiked = post.likedBy?.includes(currentUser.uid);
    const updatedLikedBy = hasLiked
      ? (post.likedBy || []).filter(id => id !== currentUser.uid)
      : [...(post.likedBy || []), currentUser.uid];

    setPosts(prev => prev.map(p => p.id === post.id ? {
      ...p,
      likedBy: updatedLikedBy,
      likesCount: updatedLikedBy.length
    } : p));

    try {
      await socialFeedService.toggleLikePost(post.id, post.likedBy || [], currentUser.uid);
    } catch (err) {
      console.error('Failed to toggle like:', err);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!window.confirm('Are you sure you want to delete this community post?')) return;

    setPosts(prev => prev.filter(p => p.id !== postId));
    try {
      await socialFeedService.deletePost(postId, {
        hardDelete: isSuperAdmin,
        userUid: currentUser?.uid,
        isSuperAdmin
      });
    } catch (err) {
      console.error('Failed to delete post:', err);
      alert('Could not delete post. Please try again.');
    }
  };

  const handleCopyShareLink = (postId: string) => {
    const shareUrl = `${window.location.origin}/community#${postId}`;
    navigator.clipboard.writeText(shareUrl);
    setCopiedPostId(postId);
    setTimeout(() => setCopiedPostId(null), 2500);
  };

  const handleCreatePostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setFormError(null);

    if (!title.trim() || !content.trim()) {
      setFormError('Please enter a post title and description.');
      return;
    }

    let publishingTruck = userTrucks.find(t => t.id === selectedTruckId);
    
    // Fallback if no specific truck matched or super admin publishing without owner truck
    if (!publishingTruck && userTrucks.length > 0) {
      publishingTruck = userTrucks[0];
    }

    const truckName = publishingTruck ? publishingTruck.name : 'Bellevue Food Truck';
    const truckId = publishingTruck ? publishingTruck.id : (selectedTruckId || 'truck-default');
    const truckLogo = publishingTruck ? getTruckLogoImage(publishingTruck) : undefined;
    const truckCuisine = publishingTruck ? publishingTruck.cuisine : undefined;

    setIsSubmitting(true);
    try {
      await socialFeedService.createPost({
        truckId,
        truckName,
        truckLogo,
        truckCuisine,
        ownerId: currentUser.uid,
        postType,
        title: title.trim(),
        content: content.trim(),
        imageUrl: imageUrl.trim() || undefined,
        specialPrice: specialPrice ? parseFloat(specialPrice) : undefined,
        locationName: locationName.trim() || undefined,
      });

      // Reset form & close modal
      setTitle('');
      setContent('');
      setImageUrl('');
      setSpecialPrice('');
      setLocationName('');
      setShowComposer(false);
    } catch (err) {
      console.error('Error publishing post:', err);
      setFormError('Failed to publish update. Please verify your inputs and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter logic
  const filteredPosts = posts.filter(post => {
    const matchesCategory = selectedCategory === 'all' || post.postType === selectedCategory;
    const matchesSearch = !searchQuery.trim() || 
      post.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.truckName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (post.locationName && post.locationName.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchesCategory && matchesSearch;
  });

  const formatRelativeTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      const diffMinutes = Math.floor((Date.now() - date.getTime()) / (1000 * 60));
      if (diffMinutes < 1) return 'Just now';
      if (diffMinutes < 60) return `${diffMinutes}m ago`;
      const diffHours = Math.floor(diffMinutes / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 7) return `${diffDays}d ago`;
      return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch {
      return 'Recently';
    }
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Top Banner Hero */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-10 text-white shadow-xl border border-indigo-900/40 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-bold uppercase tracking-wider">
              <Radio className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
              <span>Live Foodie Community Feed</span>
            </div>
            <EditableText
              copyKey="community.header_title"
              defaultText="Bellevue Food Truck Live Feed & Daily Specials"
              as="h1"
              className="text-2xl sm:text-4xl font-black tracking-tight text-white leading-tight block"
              label="Community Feed Title"
            />
            <EditableText
              copyKey="community.header_subtitle"
              defaultText="Real-time updates, secret menu alerts, pop-up locations, and chef specials posted directly by local food truck owners."
              as="p"
              className="text-slate-300 text-sm sm:text-base leading-relaxed block"
              multiline
              label="Community Feed Subtitle"
            />
          </div>

          {canPost && (
            <button
              onClick={() => setShowComposer(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm rounded-2xl shadow-lg hover:shadow-amber-400/20 transition-all cursor-pointer shrink-0 active:scale-95"
            >
              <PlusCircle className="h-5 w-5" />
              <span>Post Truck Update</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Updates ({posts.length})
          </button>

          {(Object.keys(POST_TYPE_CONFIG) as PostType[]).map((type) => {
            const config = POST_TYPE_CONFIG[type];
            const Icon = config.icon;
            const count = posts.filter(p => p.postType === type).length;
            const isActive = selectedCategory === type;

            return (
              <button
                key={type}
                onClick={() => setSelectedCategory(type)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer border ${
                  isActive
                    ? `${config.bg} ${config.color} ${config.border} shadow-xs font-black`
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${config.color}`} />
                <span>{config.label}</span>
                {count > 0 && <span className="opacity-75 text-[10px]">({count})</span>}
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search specials, trucks..."
            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Feed List */}
      {loading ? (
        <div className="space-y-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs animate-pulse space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-slate-200 rounded-xl" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-slate-200 rounded-md w-1/3" />
                  <div className="h-3 bg-slate-200 rounded-md w-1/5" />
                </div>
              </div>
              <div className="h-5 bg-slate-200 rounded-md w-3/4" />
              <div className="h-16 bg-slate-200 rounded-xl w-full" />
            </div>
          ))}
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 space-y-4 shadow-xs">
          <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto">
            <MessageSquare className="h-8 w-8" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-lg font-bold text-slate-900">No updates found</h3>
            <p className="text-xs text-slate-500">
              {searchQuery ? `No posts matched "${searchQuery}". Try clearing your search.` : 'No community updates posted under this category yet.'}
            </p>
          </div>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Clear Search Filter
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {filteredPosts.map((post) => {
            const typeConfig = POST_TYPE_CONFIG[post.postType] || POST_TYPE_CONFIG.update;
            const TypeIcon = typeConfig.icon;
            const isLiked = currentUser ? post.likedBy?.includes(currentUser.uid) : false;
            const isOwner = currentUser && (isSuperAdmin || currentUser.uid === post.ownerId);

            return (
              <article
                key={post.id}
                id={post.id}
                className="bg-white rounded-3xl border border-slate-200 shadow-xs hover:shadow-md transition-all overflow-hidden"
              >
                {/* Post Header */}
                <div className="p-5 sm:p-6 pb-4 flex items-start justify-between gap-4 border-b border-slate-100">
                  <div className="flex items-center gap-3.5">
                    <Link to={`/trucks/${post.truckId}`} className="group relative shrink-0">
                      <img
                        src={post.truckLogo || getTruckLogoImage({ cuisine: post.truckCuisine })}
                        alt={post.truckName}
                        className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shadow-2xs group-hover:ring-2 ring-indigo-500/40 transition-all"
                      />
                    </Link>
                    <div>
                      <div className="flex items-center gap-2">
                        <Link 
                          to={`/trucks/${post.truckId}`}
                          className="font-bold text-slate-900 text-base hover:text-indigo-600 transition-colors"
                        >
                          {post.truckName}
                        </Link>
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200/60 rounded-md text-[10px] font-black uppercase tracking-wider">
                          Verified Vendor
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                        {post.truckCuisine && (
                          <>
                            <span className="font-medium text-slate-600">{post.truckCuisine}</span>
                            <span>•</span>
                          </>
                        )}
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <Clock className="h-3 w-3" />
                          {formatRelativeTime(post.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border ${typeConfig.bg} ${typeConfig.color} ${typeConfig.border}`}>
                      <TypeIcon className="h-3.5 w-3.5" />
                      <span>{typeConfig.label}</span>
                    </span>

                    {isOwner && (
                      <button
                        onClick={() => handleDeletePost(post.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Delete post update"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Post Content Body */}
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-4">
                      <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">
                        {post.title}
                      </h2>
                      {post.specialPrice !== undefined && post.specialPrice > 0 && (
                        <div className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-400 text-slate-950 font-black text-sm rounded-xl shadow-xs shrink-0">
                          <DollarSign className="h-4 w-4 -mr-1" />
                          <span>{post.specialPrice.toFixed(2)}</span>
                        </div>
                      )}
                    </div>
                    <p className="text-slate-700 text-sm sm:text-base leading-relaxed whitespace-pre-line">
                      {post.content}
                    </p>
                  </div>

                  {/* Location Tag */}
                  {post.locationName && (
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                      <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>Location: {post.locationName}</span>
                    </div>
                  )}

                  {/* Optional Image Banner */}
                  {post.imageUrl && (
                    <div className="rounded-2xl overflow-hidden border border-slate-200 max-h-96 bg-slate-950">
                      <img
                        src={post.imageUrl}
                        alt={post.title}
                        className="w-full h-full object-cover max-h-96 hover:scale-101 transition-transform duration-300"
                        loading="lazy"
                      />
                    </div>
                  )}
                </div>

                {/* Card Action Footer */}
                <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-4 text-xs font-semibold">
                  <div className="flex items-center gap-4">
                    {/* Like Button */}
                    <button
                      onClick={() => handleLike(post)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                        isLiked
                          ? 'bg-rose-50 text-rose-600 border border-rose-200 font-bold'
                          : 'text-slate-600 hover:text-rose-600 hover:bg-rose-50'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isLiked ? 'fill-rose-500 text-rose-500 animate-bounce' : ''}`} />
                      <span>{post.likesCount} {post.likesCount === 1 ? 'Like' : 'Likes'}</span>
                    </button>

                    {/* Share Button */}
                    <button
                      onClick={() => handleCopyShareLink(post.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all cursor-pointer"
                    >
                      {copiedPostId === post.id ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-600" />
                          <span className="text-emerald-700 font-bold">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="h-4 w-4" />
                          <span>Share</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* View Truck Profile Link */}
                  <Link
                    to={`/trucks/${post.truckId}`}
                    className="inline-flex items-center gap-1.5 text-indigo-600 hover:text-indigo-800 font-bold hover:underline transition-all"
                  >
                    <span>View Food Truck</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Post Composer Modal */}
      {showComposer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Megaphone className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Post Food Truck Update</h2>
                  <p className="text-xs text-slate-500">Publish public updates, daily specials, or location alerts</p>
                </div>
              </div>
              <button
                onClick={() => setShowComposer(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreatePostSubmit} className="space-y-5 text-xs font-semibold">
              {/* Select Truck */}
              {userTrucks.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-slate-700 font-bold">Select Food Truck</label>
                  <select
                    value={selectedTruckId}
                    onChange={(e) => setSelectedTruckId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {userTrucks.map((truck) => (
                      <option key={truck.id} value={truck.id}>
                        {truck.name} ({truck.cuisine || 'Gourmet Food'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Post Type Selector */}
              <div className="space-y-1.5">
                <label className="text-slate-700 font-bold">Update Category</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(Object.keys(POST_TYPE_CONFIG) as PostType[]).map((type) => {
                    const cfg = POST_TYPE_CONFIG[type];
                    const Icon = cfg.icon;
                    const isSelected = postType === type;

                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setPostType(type)}
                        className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                          isSelected
                            ? `${cfg.bg} ${cfg.color} ${cfg.border} ring-2 ring-indigo-500/40 font-black`
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className={`h-4 w-4 ${cfg.color}`} />
                        <span className="text-[11px]">{cfg.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title & Price Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-slate-700 font-bold">Post Headline / Title *</label>
                  <input
                    type="text"
                    required
                    maxLength={150}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={postType === 'special' ? 'e.g., 🔥 Birria Tacos with Consomé Dip!' : 'e.g., Downtown Location Change Today!'}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-700 font-bold">Special Price ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={specialPrice}
                    onChange={(e) => setSpecialPrice(e.target.value)}
                    placeholder="e.g. 14.99"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Content Description */}
              <div className="space-y-1.5">
                <label className="text-slate-700 font-bold">Update Details & Description *</label>
                <textarea
                  required
                  rows={4}
                  maxLength={3000}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Describe your dish, ingredients, service hours, or special announcements for registered foodies..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Location Tag */}
              <div className="space-y-1.5">
                <label className="text-slate-700 font-bold">Parked Location Tag (Optional)</label>
                <input
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="e.g., Spring District Hub / Downtown Bellevue Plaza"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Image URL & Preset Selection */}
              <div className="space-y-2">
                <label className="text-slate-700 font-bold flex items-center justify-between">
                  <span>Photo URL (Optional)</span>
                  <span className="text-[10px] text-slate-400 font-normal">Direct image link or select preset below</span>
                </label>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />

                {/* Preset Photo Chips */}
                <div className="space-y-1 pt-1">
                  <span className="text-[11px] text-slate-500 font-medium">Quick Preset Photos:</span>
                  <div className="grid grid-cols-6 gap-2">
                    {SAMPLE_PHOTO_PRESETS.map((presetUrl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setImageUrl(presetUrl)}
                        className={`relative rounded-xl overflow-hidden h-12 border-2 transition-all cursor-pointer ${
                          imageUrl === presetUrl ? 'border-indigo-600 ring-2 ring-indigo-500/50' : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img src={presetUrl} alt="preset photo" className="w-full h-full object-cover" />
                        {imageUrl === presetUrl && (
                          <div className="absolute inset-0 bg-indigo-900/40 flex items-center justify-center">
                            <Check className="h-4 w-4 text-white" />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowComposer(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer active:scale-95"
                >
                  <Megaphone className="h-4 w-4" />
                  <span>{isSubmitting ? 'Publishing...' : 'Publish Update to Feed'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

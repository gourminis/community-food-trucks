import React from 'react';
import { Heart } from 'lucide-react';
import { useFavorites } from '../../hooks/useFavorites';

interface FavoriteButtonProps {
  truckId: string;
  variant?: 'card-badge' | 'button' | 'icon';
  showText?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function FavoriteButton({
  truckId,
  variant = 'button',
  showText = true,
  className = '',
  size = 'md'
}: FavoriteButtonProps) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const favorited = isFavorite(truckId);

  const handleClick = (e: React.MouseEvent) => {
    toggleFavorite(truckId, e);
  };

  if (variant === 'card-badge') {
    return (
      <button
        onClick={handleClick}
        type="button"
        aria-label={favorited ? 'Remove from favorites' : 'Add to favorites'}
        title={favorited ? 'Favorited truck (Click to remove)' : 'Save to My Favorites'}
        className={`p-2 rounded-full backdrop-blur-md transition-all duration-200 z-10 cursor-pointer shadow-md ${
          favorited
            ? 'bg-rose-500 text-white hover:bg-rose-600 scale-105'
            : 'bg-slate-900/60 text-white/90 hover:bg-slate-900 hover:text-white hover:scale-110 border border-white/20'
        } ${className}`}
      >
        <Heart
          className={`w-4 h-4 transition-transform duration-200 ${
            favorited ? 'fill-white scale-110' : ''
          }`}
        />
      </button>
    );
  }

  if (variant === 'icon') {
    return (
      <button
        onClick={handleClick}
        type="button"
        aria-label={favorited ? 'Remove from favorites' : 'Add to favorites'}
        title={favorited ? 'Favorited truck' : 'Save to My Favorites'}
        className={`p-2 rounded-xl border transition-all duration-200 cursor-pointer ${
          favorited
            ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
            : 'bg-white border-slate-200 text-slate-500 hover:text-rose-500 hover:border-rose-200 hover:bg-rose-50/50'
        } ${className}`}
      >
        <Heart
          className={`w-5 h-5 ${
            favorited ? 'fill-rose-500 text-rose-500' : ''
          }`}
        />
      </button>
    );
  }

  // Full Button variant
  return (
    <button
      onClick={handleClick}
      type="button"
      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all duration-200 cursor-pointer shadow-2xs ${
        favorited
          ? 'bg-rose-500 text-white hover:bg-rose-600 border border-rose-600 shadow-rose-200'
          : 'bg-white text-slate-700 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-300'
      } ${className}`}
    >
      <Heart
        className={`w-4 h-4 transition-all ${
          favorited ? 'fill-white text-white animate-in zoom-in-75' : 'text-rose-500'
        }`}
      />
      {showText && (
        <span>{favorited ? 'Saved to Favorites' : 'Add to Favorites'}</span>
      )}
    </button>
  );
}

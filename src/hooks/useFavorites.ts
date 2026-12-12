import { useState, useEffect, useCallback } from 'react';
import { favoritesService } from '../services/favoritesService';

export function useFavorites() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => favoritesService.getFavoriteTruckIds());

  useEffect(() => {
    const handleFavoritesChange = () => {
      setFavoriteIds(favoritesService.getFavoriteTruckIds());
    };

    window.addEventListener('bft_favorites_changed', handleFavoritesChange);
    window.addEventListener('app_logout', handleFavoritesChange);
    window.addEventListener('storage', handleFavoritesChange);

    return () => {
      window.removeEventListener('bft_favorites_changed', handleFavoritesChange);
      window.removeEventListener('app_logout', handleFavoritesChange);
      window.removeEventListener('storage', handleFavoritesChange);
    };
  }, []);

  const isFavorite = useCallback((truckId: string) => {
    return favoriteIds.includes(truckId);
  }, [favoriteIds]);

  const toggleFavorite = useCallback((truckId: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const updated = favoritesService.toggleFavorite(truckId);
    setFavoriteIds(updated);
  }, []);

  return {
    favoriteIds,
    favoritesCount: favoriteIds.length,
    isFavorite,
    toggleFavorite
  };
}

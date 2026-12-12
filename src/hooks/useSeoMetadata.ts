import { useState, useEffect } from 'react';
import { seoCmsService, PageSeoMetadata, DEFAULT_SEO_PAGES } from '../services/seoCmsService';

export function useSeoMetadata() {
  const [seoPages, setSeoPages] = useState<PageSeoMetadata[]>(DEFAULT_SEO_PAGES);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = seoCmsService.subscribeSeoPages((pages) => {
      setSeoPages(pages);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return { seoPages, loading };
}

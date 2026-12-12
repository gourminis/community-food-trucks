import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useSeoMetadata } from '../../hooks/useSeoMetadata';
import { DEFAULT_SEO_PAGES } from '../../services/seoCmsService';

export function SeoHeadManager() {
  const location = useLocation();
  const { seoPages } = useSeoMetadata();

  useEffect(() => {
    const pathname = location.pathname;

    // Match route config or fallback to Home
    const matchingConfig = seoPages.find(p => p.route === pathname) || 
      seoPages.find(p => p.route === '/') || 
      DEFAULT_SEO_PAGES[0];

    // 1. Update Document Title
    if (matchingConfig.titleTag) {
      document.title = matchingConfig.titleTag;
    }

    // Helper to update or create meta element
    const setMetaTag = (nameOrProperty: string, content: string, isProperty = false) => {
      const attributeName = isProperty ? 'property' : 'name';
      let element = document.querySelector(`meta[${attributeName}="${nameOrProperty}"]`);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attributeName, nameOrProperty);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
    };

    // 2. Standard Meta Tags
    setMetaTag('description', matchingConfig.metaDescription || '');
    if (matchingConfig.keywords && matchingConfig.keywords.length > 0) {
      setMetaTag('keywords', matchingConfig.keywords.join(', '));
    }

    // 3. OpenGraph Tags
    setMetaTag('og:title', matchingConfig.titleTag || '', true);
    setMetaTag('og:description', matchingConfig.metaDescription || '', true);
    setMetaTag('og:type', 'website', true);
    if (matchingConfig.ogImage) {
      setMetaTag('og:image', matchingConfig.ogImage, true);
    }
    const currentUrl = window.location.origin + pathname;
    setMetaTag('og:url', matchingConfig.canonicalUrl || currentUrl, true);

    // 4. Twitter Card Tags
    setMetaTag('twitter:card', 'summary_large_image');
    setMetaTag('twitter:title', matchingConfig.titleTag || '');
    setMetaTag('twitter:description', matchingConfig.metaDescription || '');
    if (matchingConfig.ogImage) {
      setMetaTag('twitter:image', matchingConfig.ogImage);
    }

    // 5. Canonical Link
    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', matchingConfig.canonicalUrl || currentUrl);

    // 6. JSON-LD Structured Data
    if (matchingConfig.jsonLdSchema) {
      let scriptTag = document.querySelector('script[id="dynamic-jsonld-schema"]');
      if (!scriptTag) {
        scriptTag = document.createElement('script');
        scriptTag.setAttribute('type', 'application/ld+json');
        scriptTag.setAttribute('id', 'dynamic-jsonld-schema');
        document.head.appendChild(scriptTag);
      }
      scriptTag.textContent = matchingConfig.jsonLdSchema;
    }

  }, [location.pathname, seoPages]);

  return null; // Side-effect head manager
}

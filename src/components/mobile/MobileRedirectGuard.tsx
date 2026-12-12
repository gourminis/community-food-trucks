import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMobileLayout } from '../../context/MobileLayoutContext';
import { mobileBuilderService } from '../../services/mobileBuilderService';

/**
 * Automatically routes smartphone visitors (<= 768px or mobile UA) from desktop routes
 * (/, /explore, /catering, /trucks/:id, /portal) to the dedicated /m/* mobile routes,
 * unless they explicitly chose "Switch to Full Desktop Site" in the current session.
 */
export const MobileRedirectGuard: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { config } = useMobileLayout();

  useEffect(() => {
    const path = location.pathname;
    const search = location.search || '';
    const isDedicatedMobileRoute = path === '/m' || path.startsWith('/m/');
    const isAdminPreview = new URLSearchParams(search).get('preview') === '1';

    // When Mobile Theme is disabled globally by Super Admin, route any /m/* visitors back to standard site
    if (!config.mobileThemeEnabled) {
      if (isDedicatedMobileRoute && !isAdminPreview) {
        if (path === '/m' || path === '/m/') {
          navigate(`/${search}`, { replace: true });
        } else if (path.startsWith('/m/explore') || path.startsWith('/m/locations')) {
          navigate(`/explore${search}`, { replace: true });
        } else if (path.startsWith('/m/catering')) {
          navigate(`/catering${search}`, { replace: true });
        } else if (path.startsWith('/m/trucks/')) {
          navigate(`${path.replace('/m/trucks/', '/trucks/')}${search}`, { replace: true });
        } else if (path.startsWith('/m/trucks')) {
          navigate(`/trucks${search}`, { replace: true });
        } else if (path.startsWith('/m/portal')) {
          navigate(`/portal${search}`, { replace: true });
        } else {
          navigate('/', { replace: true });
        }
      }
      return;
    }

    if (!config.autoRedirectMobileVisitors) return;
    if (mobileBuilderService.isDesktopPreferenceActive()) return;

    // Never redirect if already on /m or in /admin or /auth or /qr
    if (
      isDedicatedMobileRoute ||
      path.startsWith('/admin') ||
      path.startsWith('/auth') ||
      path.startsWith('/login') ||
      path.startsWith('/signup') ||
      path.startsWith('/qr')
    ) {
      return;
    }

    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth <= 768;
    const isMobileUserAgent =
      typeof navigator !== 'undefined' &&
      /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    if (!isMobileViewport && !isMobileUserAgent) return;

    if (path === '/') {
      navigate(`/m${search}`, { replace: true });
    } else if (path === '/explore' || path === '/locations') {
      navigate(`/m/explore${search}`, { replace: true });
    } else if (path === '/catering' || path === '/catering/inquire' || path === '/catering-inquiry') {
      navigate(`/m/catering${search}`, { replace: true });
    } else if (path === '/trucks') {
      navigate(`/m/trucks${search}`, { replace: true });
    } else if (path.startsWith('/trucks/')) {
      navigate(`/m${path}${search}`, { replace: true });
    } else if (path === '/portal') {
      navigate(`/m/portal${search}`, { replace: true });
    }
  }, [location.pathname, location.search, config.mobileThemeEnabled, config.autoRedirectMobileVisitors, navigate]);

  return null;
};

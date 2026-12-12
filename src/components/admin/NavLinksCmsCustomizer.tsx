import React, { useState, useEffect } from 'react';
import { 
  Sliders, Save, RotateCcw, Check, Sparkles, Globe, 
  BarChart2, Truck as TruckIcon, QrCode, Image as ImageIcon, Utensils, 
  Calendar, UtensilsCrossed, ShieldCheck, Share2, Bell, MessageSquare, Star
} from 'lucide-react';
import { siteCopyService, SiteCopyBlock, DEFAULT_SITE_COPY_BLOCKS } from '../../services/siteCopyService';

export interface NavLinkCmsItemConfig {
  id: string;
  defaultTitle: string;
  defaultDesc: string;
  defaultMetaDesc: string;
  icon: any;
  category: string;
}

export const NAV_LINK_CONFIGS: NavLinkCmsItemConfig[] = [
  {
    id: 'analytics',
    defaultTitle: 'Analytics & Trends',
    defaultDesc: 'Revenue velocity, ticket size & telemetry',
    defaultMetaDesc: 'Track real-time sales performance, surge hours, and financial telemetry for your food truck.',
    icon: BarChart2,
    category: 'Core Operations'
  },
  {
    id: 'profile',
    defaultTitle: 'Basic Profile',
    defaultDesc: 'Truck identity, cuisine, phone & home base',
    defaultMetaDesc: 'Manage your food truck branding, contact phone, cuisine specialty, and home depot origin.',
    icon: TruckIcon,
    category: 'Core Operations'
  },
  {
    id: 'qr-sign',
    defaultTitle: 'QR Code Studio',
    defaultDesc: 'Printable window signs & scan analytics',
    defaultMetaDesc: 'Generate printable window QR signs, table ordering markers, and track physical scan analytics.',
    icon: QrCode,
    category: 'Growth & Signage'
  },
  {
    id: 'media',
    defaultTitle: 'Media & Photos',
    defaultDesc: 'Logo, hero banner & menu photo vault',
    defaultMetaDesc: 'Upload high-resolution food truck logos, menu dish photography, and storefront banners.',
    icon: ImageIcon,
    category: 'Growth & Signage'
  },
  {
    id: 'menu',
    defaultTitle: 'Menu Dashboard',
    defaultDesc: 'Food items, pricing & availability',
    defaultMetaDesc: 'Manage your food truck menu items, prices, dietary badges, and item availability.',
    icon: Utensils,
    category: 'Core Operations'
  },
  {
    id: 'schedule',
    defaultTitle: 'Schedule & Spots',
    defaultDesc: 'Parking dates, spot bookings & conflict alerts',
    defaultMetaDesc: 'Schedule parking dates, reserve Bellevue food hub spots, and resolve schedule conflicts.',
    icon: Calendar,
    category: 'Core Operations'
  },
  {
    id: 'catering',
    defaultTitle: 'Catering RFPs & Bids',
    defaultDesc: 'Corporate RFPs, bids & custom quotes',
    defaultMetaDesc: 'View incoming corporate catering inquiries, build custom quote proposals, and place competitive bids.',
    icon: UtensilsCrossed,
    category: 'Marketing & CRM'
  },
  {
    id: 'compliance',
    defaultTitle: 'Compliance Vault',
    defaultDesc: 'Health permits, commissary proof & insurance',
    defaultMetaDesc: 'Store and manage verified city health permits, commissary agreements, and liability insurance.',
    icon: ShieldCheck,
    category: 'Financials & Support'
  },
  {
    id: 'social',
    defaultTitle: 'Social Auto-Publisher',
    defaultDesc: 'Automated social drop announcements',
    defaultMetaDesc: 'Publish daily drop announcements and special location updates directly to your social feeds.',
    icon: Share2,
    category: 'Growth & Signage'
  },
  {
    id: 'subscribers',
    defaultTitle: 'Subscribers & CRM',
    defaultDesc: 'Diner follower list, email alerts & campaigns',
    defaultMetaDesc: 'Connect with your food truck followers, send email blasts, and manage customer CRM campaigns.',
    icon: Bell,
    category: 'Marketing & CRM'
  },
  {
    id: 'messaging',
    defaultTitle: 'Live Messenger',
    defaultDesc: 'Real-time customer & coordinator chat',
    defaultMetaDesc: 'Direct thread messaging with diners, event coordinators, and Bellevue venue hosts.',
    icon: MessageSquare,
    category: 'Marketing & CRM'
  },
  {
    id: 'reviews',
    defaultTitle: 'Reviews & Rating Sync',
    defaultDesc: 'Public feedback, ratings & review sync',
    defaultMetaDesc: 'Sync and manage Google Maps and Yelp reviews, customer feedback, and online reputation.',
    icon: Star,
    category: 'Marketing & CRM'
  }
];

export function NavLinksCmsCustomizer() {
  const [copyBlocks, setCopyBlocks] = useState<Record<string, SiteCopyBlock>>(DEFAULT_SITE_COPY_BLOCKS);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const unsubscribe = siteCopyService.subscribeToAllCopyBlocks((blocks) => {
      setCopyBlocks(blocks);
    });
    return () => unsubscribe();
  }, []);

  const handleSave = async (id: string, title: string, desc: string) => {
    setSavingId(id);
    try {
      const titleKey = `nav.${id}.title`;
      const descKey = `nav.${id}.desc`;

      await Promise.all([
        siteCopyService.updateCopyBlock(titleKey, title, { section: 'general', label: `Nav Link: ${id} Title` }),
        siteCopyService.updateCopyBlock(descKey, desc, { section: 'general', label: `Nav Link: ${id} Description` })
      ]);

      setSavedIds((prev) => ({ ...prev, [id]: true }));
      setTimeout(() => {
        setSavedIds((prev) => ({ ...prev, [id]: false }));
      }, 2500);
    } catch (err) {
      console.error(`Failed to save nav CMS customizer for ${id}:`, err);
    } finally {
      setSavingId(null);
    }
  };

  const handleReset = async (id: string) => {
    const config = NAV_LINK_CONFIGS.find((c) => c.id === id);
    if (!config) return;

    setSavingId(id);
    try {
      const titleKey = `nav.${id}.title`;
      const descKey = `nav.${id}.desc`;

      await Promise.all([
        siteCopyService.resetCopyBlock(titleKey),
        siteCopyService.resetCopyBlock(descKey)
      ]);

      setSavedIds((prev) => ({ ...prev, [id]: true }));
      setTimeout(() => {
        setSavedIds((prev) => ({ ...prev, [id]: false }));
      }, 2500);
    } catch (err) {
      console.error(`Failed to reset nav CMS for ${id}:`, err);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-indigo-900/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/30 inline-flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>Site-Wide Nav Links CMS</span>
            </span>
            <h2 className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
              Truck Management Links Customizer
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Modify link titles, descriptions, and SEO page metadata for all 12 operational truck tools. Changes persist in Firestore and sync live across all navigation menus and deep links.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white/10 text-white border border-white/10 flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-emerald-400" />
              <span>Firestore Sync Active</span>
            </span>
          </div>
        </div>
      </div>

      {/* Grid of Link Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {NAV_LINK_CONFIGS.map((config) => {
          const titleKey = `nav.${config.id}.title`;
          const descKey = `nav.${config.id}.desc`;

          const currentTitle = copyBlocks[titleKey]?.content || config.defaultTitle;
          const currentDesc = copyBlocks[descKey]?.content || config.defaultDesc;

          const IconComponent = config.icon;
          const isSaving = savingId === config.id;
          const isSaved = savedIds[config.id];

          return (
            <div
              key={config.id}
              className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
                      <IconComponent className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-black text-slate-900 dark:text-white block">
                        {config.defaultTitle}
                      </span>
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                        Category: {config.category}
                      </span>
                    </div>
                  </div>

                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500">
                    ID: {config.id}
                  </span>
                </div>

                {/* Title Input */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Navigation Link Title
                  </label>
                  <input
                    type="text"
                    value={currentTitle}
                    onChange={(e) => {
                      const newTitle = e.target.value;
                      setCopyBlocks((prev) => ({
                        ...prev,
                        [titleKey]: { ...(prev[titleKey] || { id: titleKey, section: 'general', label: titleKey }), content: newTitle }
                      }));
                    }}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder={config.defaultTitle}
                  />
                </div>

                {/* Description Input */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Link Subtitle Description
                  </label>
                  <textarea
                    rows={2}
                    value={currentDesc}
                    onChange={(e) => {
                      const newDesc = e.target.value;
                      setCopyBlocks((prev) => ({
                        ...prev,
                        [descKey]: { ...(prev[descKey] || { id: descKey, section: 'general', label: descKey }), content: newDesc }
                      }));
                    }}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder={config.defaultDesc}
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleReset(config.id)}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Reset to default system title & description"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Default</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSave(config.id, currentTitle, currentDesc)}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-2xs transition-all cursor-pointer"
                >
                  {isSaved ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-slate-950" />
                      <span>Synced Live!</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSaving ? 'Saving...' : 'Save Custom Copy'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default NavLinksCmsCustomizer;

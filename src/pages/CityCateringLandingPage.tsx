import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { 
  ShieldCheck, MapPin, Award, Building2, UtensilsCrossed, 
  Calendar, Users, ArrowRight, CheckCircle2, ChevronRight, 
  Clock, DollarSign, FileText, Sparkles, Phone, Mail, HelpCircle,
  Truck as TruckIcon, ExternalLink, Compass, Star
} from 'lucide-react';
import { getCityCateringData, WA_CURATED_CITIES } from '../data/waCitiesData';
import { seoAnalyticsService } from '../services/seoAnalyticsService';
import { Truck } from '../types';
import { useTrucks } from '../hooks/useFirestore';
import { SleekDatePicker } from '../components/common/SleekDatePicker';

export function CityCateringLandingPage() {
  const { city } = useParams<{ city: string }>();
  const navigate = useNavigate();
  
  // Resolve city data
  const cityData = getCityCateringData(city || 'seattle');

  // Trucks state from real-time hook (exclude internal test entries & normalize cuisine display)
  const { data: rawTrucks, loading: loadingTrucks } = useTrucks();
  const trucks = rawTrucks
    .filter((t) => !/^test\s+truck$/i.test((t.name || '').trim()))
    .map((t) => ({
      ...t,
      cuisine: typeof t.cuisine === 'string' ? t.cuisine.replace(/\bBBW\b/g, 'BBQ') : t.cuisine,
    }));

  // Quick inquiry state
  const [quickGuests, setQuickGuests] = useState('75');
  const [quickDate, setQuickDate] = useState('');
  const [quickEventType, setQuickEventType] = useState('Corporate Event');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Update dynamic document title, meta tags, and scroll to top
  useEffect(() => {
    document.title = cityData.metaTitle;

    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute('content', cityData.metaDescription);

    let ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', cityData.metaTitle);

    let ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', cityData.metaDescription);

    // Track programmatic SEO landing pattern
    seoAnalyticsService.recordLandingEvent(cityData.slug);

    window.scrollTo({ top: 0, behavior: 'smooth' });

    return () => {
      document.title = 'Community Food Trucks';
    };
  }, [cityData]);

  // Structured Data Schema for Search Engines (JSON-LD)
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["LocalBusiness", "FoodEstablishment"],
        "@id": `https://www.communityfoodtrucks.com/catering/${cityData.slug}#localbusiness`,
        "name": `Food Truck Catering & Event Services ${cityData.cityName} WA`,
        "url": `https://www.communityfoodtrucks.com/catering/${cityData.slug}`,
        "description": cityData.metaDescription,
        "email": "catering@communityfoodtrucks.com",
        "priceRange": "$$",
        "address": {
          "@type": "PostalAddress",
          "addressLocality": cityData.cityName,
          "addressRegion": "WA",
          "addressCountry": "US"
        },
        "areaServed": [
          {
            "@type": "City",
            "name": cityData.cityName
          },
          {
            "@type": "AdministrativeArea",
            "name": cityData.county
          },
          {
            "@type": "State",
            "name": "Washington"
          }
        ]
      },
      {
        "@type": "Service",
        "@id": `https://www.communityfoodtrucks.com/catering/${cityData.slug}#service`,
        "serviceType": `Food Truck Catering in ${cityData.cityName} WA`,
        "provider": {
          "@id": `https://www.communityfoodtrucks.com/catering/${cityData.slug}#localbusiness`
        },
        "areaServed": {
          "@type": "City",
          "name": cityData.cityName
        },
        "hasOfferCatalog": {
          "@type": "OfferCatalog",
          "name": `${cityData.cityName} Catering Services`,
          "itemListElement": [
            {
              "@type": "Offer",
              "itemOffered": {
                "@type": "Service",
                "name": `Corporate Food Truck Catering in ${cityData.cityName}`,
                "description": `Health-inspected mobile catering solutions for corporate lunches, employee summits, and business milestones in ${cityData.cityName}, WA.`
              }
            },
            {
              "@type": "Offer",
              "itemOffered": {
                "@type": "Service",
                "name": `Wedding & Private Catering in ${cityData.cityName}`,
                "description": `Artisan food trucks and customized menu packages for weddings, anniversaries, and outdoor receptions across ${cityData.county}.`
              }
            }
          ]
        }
      }
    ]
  };

  const handleStartInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    const queryParams = new URLSearchParams({
      city: cityData.cityName,
      county: cityData.county,
      guests: quickGuests,
      date: quickDate || '',
      eventType: quickEventType
    });
    navigate(`/catering?${queryParams.toString()}`);
  };

  return (
    <div id="city-catering-landing-view" className="space-y-12 -mt-2 pb-16">
      {/* Injected Schema.org JSON-LD Script */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      {/* Regional Quick City Switcher Bar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-3 shadow-xs">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs no-scrollbar">
          <span className="text-slate-400 font-semibold px-2 flex items-center gap-1 shrink-0">
            <Compass className="h-3.5 w-3.5 text-indigo-500" />
            <span>WA Locations:</span>
          </span>
          {Object.values(WA_CURATED_CITIES).map(loc => {
            const isActive = loc.slug === cityData.slug;
            return (
              <Link
                key={loc.slug}
                to={`/catering/${loc.slug}`}
                id={`pill-city-${loc.slug}`}
                className={`px-3 py-1.5 rounded-xl font-medium whitespace-nowrap transition-all flex items-center gap-1 ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                <span>{loc.cityName}</span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Hero Section */}
      <header className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-10 lg:p-14 shadow-xl border border-slate-800">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#818cf8_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
        
        <div className="relative z-10 max-w-4xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <ShieldCheck className="h-4 w-4" />
            <span>Health-Inspected & Permitted in {cityData.county}, WA</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
            {cityData.heroHeadline}
          </h1>

          <p className="text-base sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
            {cityData.heroSubheadline}
          </p>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <p className="text-xs text-slate-400">Avg. Quote Time</p>
              <p className="text-sm sm:text-base font-bold text-white flex items-center gap-1 mt-0.5">
                <Clock className="h-4 w-4 text-emerald-400" />
                <span>{cityData.typicalResponseTime}</span>
              </p>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <p className="text-xs text-slate-400">Catering Range</p>
              <p className="text-sm sm:text-base font-bold text-white flex items-center gap-1 mt-0.5">
                <DollarSign className="h-4 w-4 text-amber-400" />
                <span>{cityData.averagePricePerPerson}</span>
              </p>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <p className="text-xs text-slate-400">Permit Standards</p>
              <p className="text-sm sm:text-base font-bold text-white flex items-center gap-1 mt-0.5">
                <ShieldCheck className="h-4 w-4 text-indigo-400" />
                <span>100% Inspected</span>
              </p>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <p className="text-xs text-slate-400">Commercial Liability</p>
              <p className="text-sm sm:text-base font-bold text-white flex items-center gap-1 mt-0.5">
                <Award className="h-4 w-4 text-cyan-400" />
                <span>$2M COI Verified</span>
              </p>
            </div>
          </div>

          {/* CTA Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <a
              href="#fast-quote-calculator"
              id="cta-hero-quote"
              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-all shadow-md hover:shadow-indigo-500/25 flex items-center gap-2"
            >
              <span>Instant Quote for {cityData.cityName}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
            <Link
              to="/trucks"
              id="cta-hero-browse-trucks"
              className="px-6 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl text-sm transition-all border border-white/10 flex items-center gap-2"
            >
              <TruckIcon className="h-4 w-4 text-slate-300" />
              <span>Browse Certified Trucks</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Grid: Left Content (2 cols) & Right Quick Quote Card (1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* Left Column: Local Authority Content */}
        <div className="lg:col-span-2 space-y-10">
          
          {/* Section 1: Health Department & Regulatory Compliance (H2) */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs uppercase tracking-wider">
              <ShieldCheck className="h-4 w-4" />
              <span>Local Compliance & Safety Guarantee</span>
            </div>
            
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Health Permits & Food Safety Standards in {cityData.cityName}, WA
            </h2>

            <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
              Organizing corporate hospitality or private catering in <strong className="font-semibold text-slate-900">{cityData.cityName}</strong> requires stringent health oversight. Our marketplace enforces compliance with <strong className="font-semibold text-indigo-700">{cityData.healthDepartment}</strong> and Washington State Department of Health food safety frameworks.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Licensed Mobile Food Unit</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Every truck holds valid annual permits issued under {cityData.permitFramework} with verified commissary base agreements.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>$2,000,000 COI Insurance</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Commercial General Liability certificates naming your company, venue, or municipality as an Additional Insured upon request.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Fire & Fuel Safety Inspections</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Compliant with local fire marshal suppression standards, propane safety, and quiet-generator decibel limitations.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Custom Dietary Handling</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Cross-contamination prevention protocols for Gluten-Free, Halal, Kosher, Nut-Free, and Vegan event requests.
                </p>
              </div>
            </div>
          </section>

          {/* Section 2: Popular Business Hubs & Venues in City */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs uppercase tracking-wider">
              <Building2 className="h-4 w-4" />
              <span>Regional Coverage & Venues</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Top Corporate Hubs & Event Spaces Served in {cityData.cityName}
            </h2>

            <p className="text-slate-600 text-sm leading-relaxed">
              Our mobile catering network services office complexes, outdoor waterfront pavilions, private residences, and business parks across {cityData.county}.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                  Major Business Hubs
                </h3>
                <ul className="space-y-2 text-sm text-slate-700">
                  {cityData.majorBusinessHubs.map((hub, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-indigo-500 shrink-0" />
                      <span>{hub}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                  Popular Catering Venues
                </h3>
                <ul className="space-y-2 text-sm text-slate-700">
                  {cityData.popularVenues.map((venue, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-amber-500 shrink-0" />
                      <span>{venue}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-700">Serving Zip Codes:</span>
              {cityData.zipCodes.map(zip => (
                <span key={zip} className="px-2 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">
                  {zip}
                </span>
              ))}
            </div>
          </section>

          {/* Section 3: Available Food Trucks in Network */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs uppercase tracking-wider">
                  <UtensilsCrossed className="h-4 w-4" />
                  <span>Licensed Network</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-1">
                  Featured Mobile Caterers Ready to Dispatch in {cityData.cityName}
                </h2>
              </div>
              <Link
                to="/trucks"
                className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
              >
                <span>View Full Fleet</span>
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            {loadingTrucks ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-pulse">
                <div className="h-40 bg-slate-100 rounded-xl"></div>
                <div className="h-40 bg-slate-100 rounded-xl"></div>
              </div>
            ) : trucks.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {trucks.slice(0, 4).map(truck => (
                  <div 
                    key={truck.id} 
                    className="border border-slate-200 rounded-xl p-4 hover:border-indigo-300 hover:shadow-xs transition-all space-y-3 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-slate-900 text-sm truncate">{truck.name}</h3>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold shrink-0">
                          {truck.cuisine || 'Gourmet'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 mt-1">
                        {truck.description || `Specialized catering truck operating throughout ${cityData.county}, WA.`}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Inspected & Certified</span>
                      </span>
                      <Link
                        to={`/catering?truckId=${truck.id}&city=${cityData.cityName}`}
                        className="text-xs font-semibold px-2.5 py-1 bg-slate-900 text-white rounded-lg hover:bg-indigo-600 transition-colors"
                      >
                        Request Quote
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  Multiple Certified Trucks Dispatched Daily in {cityData.cityName}
                </p>
                <p className="text-xs text-slate-500">
                  Submit an inquiry to receive bids from all active vendors servicing {cityData.county}.
                </p>
              </div>
            )}
          </section>

          {/* Section 4: Popular Cuisines & Custom Menu Packages */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Popular Catering Cuisines in {cityData.cityName}, WA
            </h2>
            <p className="text-slate-600 text-sm leading-relaxed">
              From corporate buffet lines to made-to-order window service, explore the top cuisines requested for {cityData.cityName} weddings, birthdays, and tech celebrations:
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {cityData.popularCuisines.map((cuisine, idx) => (
                <div 
                  key={idx}
                  className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex items-center gap-2 text-xs font-semibold text-slate-800 hover:border-indigo-300 transition-colors"
                >
                  <UtensilsCrossed className="h-4 w-4 text-indigo-500 shrink-0" />
                  <span className="truncate">{cuisine}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Section 5: Local FAQs (H2 & H3s) */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs uppercase tracking-wider">
              <HelpCircle className="h-4 w-4" />
              <span>Questions & Answers</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Frequently Asked Questions About Food Truck Catering in {cityData.cityName}, WA
            </h2>

            <div className="space-y-3">
              {cityData.faqs.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div 
                    key={idx}
                    className="border border-slate-200 rounded-xl overflow-hidden transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full text-left p-4 flex items-center justify-between gap-4 bg-slate-50 hover:bg-slate-100/80 transition-colors"
                    >
                      <h3 className="font-bold text-slate-900 text-sm">
                        {faq.question}
                      </h3>
                      <ChevronRight className={`h-4 w-4 text-slate-400 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                    </button>
                    {isOpen && (
                      <div className="p-4 bg-white text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 6: Regional Internal Linking Graph (Nearby WA Cities) */}
          <section className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
            <div className="flex items-center gap-2 text-indigo-400 font-semibold text-xs uppercase tracking-wider">
              <Compass className="h-4 w-4" />
              <span>Regional Washington Internal Linking Directory</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Food Truck Catering Across Washington State
            </h2>

            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
              Looking for mobile culinary services outside {cityData.cityName}? Explore our verified food truck directories across neighboring municipalities and business corridors:
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
              {cityData.nearbyCitySlugs.map(item => (
                <Link
                  key={item.slug}
                  to={`/catering/${item.slug}`}
                  id={`link-nearby-${item.slug}`}
                  className="p-3 bg-slate-800/80 hover:bg-indigo-900/40 border border-slate-700/80 hover:border-indigo-500/50 rounded-xl text-xs font-medium text-slate-200 hover:text-white transition-all flex items-center justify-between group"
                >
                  <span className="truncate">{item.name}</span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-indigo-400 transition-colors" />
                </Link>
              ))}
            </div>
          </section>

        </div>

        {/* Right Column: Sticky Quick RFP / Quote Intake Widget */}
        <div id="fast-quote-calculator" className="lg:sticky lg:top-24 space-y-6">
          <div className="bg-white border-2 border-indigo-500/20 rounded-2xl p-6 shadow-md space-y-6">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Instant {cityData.cityName} Intake</span>
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                Request Catering Quotes in {cityData.cityName}
              </h3>
              <p className="text-xs text-slate-500">
                Receive free, customized menu packages from certified food trucks servicing {cityData.county}.
              </p>
            </div>

            <form onSubmit={handleStartInquiry} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Expected Guest Headcount
                </label>
                <div className="relative">
                  <Users className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                  <select
                    value={quickGuests}
                    onChange={(e) => setQuickGuests(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  >
                    <option value="35">35 – 50 guests (Boutique Gathering)</option>
                    <option value="75">50 – 100 guests (Standard Event)</option>
                    <option value="150">100 – 250 guests (Corporate / Wedding)</option>
                    <option value="400">250 – 500 guests (Multi-Truck Fleet)</option>
                    <option value="1000">500+ guests (Festival / Campus)</option>
                  </select>
                </div>
              </div>

              <SleekDatePicker
                label="Target Event Date"
                value={quickDate}
                onChange={setQuickDate}
                placeholder="Select Target Event Date"
                darkTheme={false}
              />

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Event Category
                </label>
                <select
                  value={quickEventType}
                  onChange={(e) => setQuickEventType(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                >
                  <option value="Corporate Event">Corporate Lunch / Summit</option>
                  <option value="Wedding & Reception">Wedding & Reception</option>
                  <option value="Private Celebration">Birthday / Anniversary Party</option>
                  <option value="Campus Festival">Tech Campus / Festival</option>
                  <option value="Film Production">Film / Media Crew Catering</option>
                </select>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Destination:</span>
                  <span className="font-bold text-slate-900">{cityData.cityName}, WA</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Jurisdiction:</span>
                  <span className="font-semibold text-indigo-700">{cityData.county}</span>
                </div>
              </div>

              <button
                type="submit"
                id="btn-submit-quick-rfp"
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-sm transition-all shadow-md hover:shadow-indigo-500/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue to Full Proposal</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="border-t border-slate-100 pt-4 space-y-2 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                <span>Zero service obligation & 100% free quotes</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                <span>Verified permits in {cityData.county}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                <span>Direct food truck owner responses</span>
              </div>
            </div>
          </div>

          {/* Direct Contact Card */}
          <div className="bg-slate-900 text-slate-200 rounded-2xl p-5 border border-slate-800 space-y-3 text-xs">
            <p className="font-bold text-white text-sm">Need Expedited Corporate Bidding?</p>
            <p className="text-slate-400">
              Our regional dispatch team handles multi-truck coordination and corporate billing across {cityData.cityName}.
            </p>
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center gap-2 text-slate-300">
                <Phone className="h-3.5 w-3.5 text-indigo-400" />
                <span>(425) 555-0199 (Mon–Sun 7am–8pm PST)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <Mail className="h-3.5 w-3.5 text-indigo-400" />
                <span>catering@communityfoodtrucks.com</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

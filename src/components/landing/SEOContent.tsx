import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Award, FileText, MapPin, CheckCircle2, ChevronRight, Building2 } from 'lucide-react';
import { EditableText } from '../common/EditableText';

export function SEOContent() {
  // Structured Data Schema for Search Engines (JSON-LD)
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["LocalBusiness", "FoodEstablishment"],
        "@id": "https://bellevuefoodtrucks.com/#organization",
        "name": "Bellevue & Washington Food Truck Catering Marketplace",
        "url": "https://bellevuefoodtrucks.com",
        "description": "Washington State's premier on-demand food truck catering marketplace. Connecting corporate event planners, wedding coordinators, and private hosts with health-certified, licensed mobile food vendors across King, Pierce, Snohomish, and Spokane counties.",
        "telephone": "+1-425-555-0199",
        "email": "catering@bellevuefoodtrucks.com",
        "address": {
          "@type": "PostalAddress",
          "streetAddress": "10900 NE 4th St, Suite 2300",
          "addressLocality": "Bellevue",
          "addressRegion": "WA",
          "postalCode": "98004",
          "addressCountry": "US"
        },
        "areaServed": [
          { "@type": "AdministrativeArea", "name": "King County, WA" },
          { "@type": "AdministrativeArea", "name": "Pierce County, WA" },
          { "@type": "AdministrativeArea", "name": "Snohomish County, WA" },
          { "@type": "AdministrativeArea", "name": "Spokane County, WA" },
          { "@type": "City", "name": "Seattle" },
          { "@type": "City", "name": "Bellevue" },
          { "@type": "City", "name": "Tacoma" },
          { "@type": "City", "name": "Spokane" }
        ]
      },
      {
        "@type": "Service",
        "@id": "https://bellevuefoodtrucks.com/#catering-service",
        "serviceType": "Food Truck Catering & Corporate Event Hospitality",
        "provider": { "@id": "https://bellevuefoodtrucks.com/#organization" },
        "areaServed": { "@type": "State", "name": "Washington" }
      }
    ]
  };

  return (
    <section 
      id="seo-catering-directory" 
      aria-label="Washington State Food Truck Catering Directory and Health Compliance Guide"
      className="bg-slate-900 text-slate-100 py-16 px-4 sm:px-6 lg:px-8 border-t border-slate-800"
    >
      {/* Inject Structured Data Schema for Google Rich Snippets */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <div className="max-w-7xl mx-auto space-y-12">
        {/* Header Block with Primary Keywords */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <ShieldCheck className="h-4 w-4" />
            <span>Washington State Compliant & Licensed Vendor Network</span>
          </div>
          <EditableText
            copyKey="seo.directory_title"
            defaultText="Premier Food Truck Catering & Event Hospitality Solutions in Washington State"
            as="h2"
            className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-tight block"
            label="SEO Directory Section Title"
          />
          <EditableText
            copyKey="seo.directory_subtitle"
            defaultText="Connecting corporate event managers, wedding coordinators, and private hosts with verified, health-permitted mobile food vendors across King, Pierce, Snohomish, and Spokane counties."
            as="p"
            className="text-slate-400 text-sm sm:text-base leading-relaxed block"
            multiline
            label="SEO Directory Section Subtitle"
          />
        </div>

        {/* Semantic Content Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {/* Section 1: Washington Health Permits & Compliance */}
          <article className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-6 space-y-4 hover:border-slate-600 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
              <Award className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-white tracking-tight">
              Washington Department of Health Permit Verification
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Every mobile food vendor in our catering network holds active permits issued by the <strong className="text-emerald-400 font-semibold">Washington Department of Health</strong> and local county health districts (including King County Public Health, Tacoma-Pierce County Health Department, and Spokane Regional Health District).
            </p>
            <ul className="text-xs text-slate-400 space-y-2 pt-2 border-t border-slate-700/50">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Verified primary commissary kitchen agreements</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Up to $2,000,000 Commercial General Liability Insurance & COI</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>City of Bellevue & Seattle active business licenses</span>
              </li>
            </ul>
          </article>

          {/* Section 2: Corporate Catering & Custom Packages */}
          <article className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-6 space-y-4 hover:border-slate-600 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 flex items-center justify-center">
              <Building2 className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-white tracking-tight">
              Corporate Catering Solutions & Custom Menu Packages
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Elevate employee appreciation lunches, corporate summits, and tech campus gatherings across <strong className="text-indigo-400 font-semibold">Downtown Bellevue, Seattle, Redmond, and Tacoma</strong>. Our marketplace enables seamless ordering with standardized invoice billing and dietary accommodations.
            </p>
            <ul className="text-xs text-slate-400 space-y-2 pt-2 border-t border-slate-700/50">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
                <span>Custom menu packages for gluten-free, vegan, and halal preferences</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
                <span>Rapid service speed models (up to 150+ guests served per hour per truck)</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
                <span>Flexible payment options: Corporate Purchase Orders, ACH & Cards</span>
              </li>
            </ul>
          </article>

          {/* Section 3: RFP Bidding & Multi-Truck Deployments */}
          <article className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-6 space-y-4 hover:border-slate-600 transition-colors md:col-span-2 lg:col-span-1">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center">
              <FileText className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-white tracking-tight">
              Programmatic RFP Submission & Festival Bidding
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Planning a high-headcount festival, university campus event, or municipal gathering? Utilize our <strong className="text-amber-400 font-semibold">Request for Proposal (RFP) engine</strong> to dispatch competitive bidding requests to dozens of certified mobile vendors simultaneously.
            </p>
            <ul className="text-xs text-slate-400 space-y-2 pt-2 border-t border-slate-700/50">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Multi-truck fleet curation with synchronized arrival times</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Transparent revenue share & minimum guarantee modeling</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Dedicated event manager oversight from submission to cleanup</span>
              </li>
            </ul>
          </article>
        </div>

        {/* Regional Keywords & County Service Coverage */}
        <div className="bg-slate-800/40 border border-slate-700/40 rounded-2xl p-6 lg:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-700/60 pb-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <MapPin className="h-5 w-5 text-indigo-400" />
                <span>Washington Regional Service Areas & Coverage Map</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Providing health-permitted mobile catering services across major municipalities and business parks.
              </p>
            </div>
            <a
              href="#intake-funnels"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <span>Submit Catering RFP</span>
              <ChevronRight className="h-4 w-4" />
            </a>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
            <div className="space-y-1.5">
              <p className="font-bold text-slate-200">King County</p>
              <ul className="text-slate-400 space-y-1">
                <li><Link to="/catering/seattle-wa" className="hover:text-indigo-400 transition-colors">Seattle Catering</Link></li>
                <li><Link to="/catering/bellevue-wa" className="hover:text-indigo-400 transition-colors">Bellevue Food Trucks</Link></li>
                <li><Link to="/catering/redmond-wa" className="hover:text-indigo-400 transition-colors">Redmond Tech Hubs</Link></li>
                <li><Link to="/catering/kirkland-wa" className="hover:text-indigo-400 transition-colors">Kirkland Waterfront</Link></li>
                <li><Link to="/catering/renton-wa" className="hover:text-indigo-400 transition-colors">Renton & Kent</Link></li>
              </ul>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold text-slate-200">Pierce County</p>
              <ul className="text-slate-400 space-y-1">
                <li><Link to="/catering/tacoma-wa" className="hover:text-indigo-400 transition-colors">Tacoma Downtown</Link></li>
                <li><Link to="/catering/puyallup-wa" className="hover:text-indigo-400 transition-colors">Puyallup Fairgrounds</Link></li>
                <li><Link to="/catering/gig-harbor-wa" className="hover:text-indigo-400 transition-colors">Gig Harbor Events</Link></li>
                <li><Link to="/catering/lakewood-wa" className="hover:text-indigo-400 transition-colors">Lakewood Catering</Link></li>
                <li><Link to="/catering/pierce-county" className="hover:text-indigo-400 transition-colors">JBLM Military Area</Link></li>
              </ul>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold text-slate-200">Snohomish County</p>
              <ul className="text-slate-400 space-y-1">
                <li><Link to="/catering/everett-wa" className="hover:text-indigo-400 transition-colors">Everett Industrial</Link></li>
                <li><Link to="/catering/lynnwood-wa" className="hover:text-indigo-400 transition-colors">Lynnwood Center</Link></li>
                <li><Link to="/catering/bothell-wa" className="hover:text-indigo-400 transition-colors">Bothell Biotech</Link></li>
                <li><Link to="/catering/edmonds-wa" className="hover:text-indigo-400 transition-colors">Edmonds & Mukilteo</Link></li>
                <li><Link to="/catering/snohomish-wa" className="hover:text-indigo-400 transition-colors">Snohomish Venues</Link></li>
              </ul>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold text-slate-200">Spokane County</p>
              <ul className="text-slate-400 space-y-1">
                <li><Link to="/catering/spokane-wa" className="hover:text-indigo-400 transition-colors">Spokane Urban Core</Link></li>
                <li><Link to="/catering/spokane-valley-wa" className="hover:text-indigo-400 transition-colors">Spokane Valley</Link></li>
                <li><Link to="/catering/liberty-lake-wa" className="hover:text-indigo-400 transition-colors">Liberty Lake Tech</Link></li>
                <li><Link to="/catering/cheney-wa" className="hover:text-indigo-400 transition-colors">Cheney University</Link></li>
                <li><Link to="/catering/spokane-wa" className="hover:text-indigo-400 transition-colors">North Spokane</Link></li>
              </ul>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold text-slate-200">Cuisine Diversity</p>
              <ul className="text-slate-400 space-y-1">
                <li>Artisan Street Tacos</li>
                <li>Wood-Fired Pizza</li>
                <li>Korean Fusion BBQ</li>
                <li>Gourmet Burgers</li>
                <li>Asian Dumplings</li>
              </ul>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold text-slate-200">Event Categories</p>
              <ul className="text-slate-400 space-y-1">
                <li>Corporate Summits</li>
                <li>Weddings & Receptions</li>
                <li>Film Set Catering</li>
                <li>HOA & Block Parties</li>
                <li>University Festivals</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Footer Authority Micro-Copy */}
        <div className="text-center text-xs text-slate-500 pt-4 border-t border-slate-800/80">
          <p>
            BellevueFoodTrucks.com is Washington State's central directory and dispatch engine for certified mobile food vendors. All featured food truck operators carry active health permits, commercial general liability insurance, and commissary verification.
          </p>
        </div>
      </div>
    </section>
  );
}

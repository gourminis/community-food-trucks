import React from 'react';

/**
 * RegisterFoodTruckGraphic
 * 
 * High-definition cartoonish vector graphic depicting a food truck alongside
 * a modern digital tablet showcasing vendor registration forms, verified credentials,
 * and onboarding action.
 */
export const RegisterFoodTruckGraphic: React.FC<{ className?: string }> = ({
  className = "w-full h-full object-cover"
}) => {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox="0 0 1200 675" 
      className={className}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        {/* Sky & Atmosphere Gradients */}
        <linearGradient id="regCompSkyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#312E81"/>
          <stop offset="30%" stopColor="#4F46E5"/>
          <stop offset="65%" stopColor="#8B5CF6"/>
          <stop offset="85%" stopColor="#EC4899"/>
          <stop offset="100%" stopColor="#F59E0B"/>
        </linearGradient>

        <radialGradient id="regCompGlowHorizon" cx="50%" cy="90%" r="60%">
          <stop offset="0%" stopColor="#FDE047" stopOpacity="0.65"/>
          <stop offset="50%" stopColor="#FB923C" stopOpacity="0.35"/>
          <stop offset="100%" stopColor="#4F46E5" stopOpacity="0"/>
        </radialGradient>

        <linearGradient id="regCompMtnGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#4338CA"/>
          <stop offset="100%" stopColor="#312E81"/>
        </linearGradient>

        <linearGradient id="regCompTruckBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6366F1"/>
          <stop offset="40%" stopColor="#818CF8"/>
          <stop offset="80%" stopColor="#A5B4FC"/>
          <stop offset="100%" stopColor="#4F46E5"/>
        </linearGradient>

        <linearGradient id="regCompWindowWarm" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A"/>
          <stop offset="100%" stopColor="#FDE047"/>
        </linearGradient>

        <linearGradient id="regCompTabletBezel" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#475569"/>
          <stop offset="40%" stopColor="#334155"/>
          <stop offset="100%" stopColor="#1E293B"/>
        </linearGradient>

        <linearGradient id="regCompTabletScreen" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1E293B"/>
          <stop offset="50%" stopColor="#334155"/>
          <stop offset="100%" stopColor="#1E293B"/>
        </linearGradient>

        <linearGradient id="regCompTabletHeader" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#4F46E5"/>
          <stop offset="100%" stopColor="#7C3AED"/>
        </linearGradient>

        <linearGradient id="regCompBtnSubmit" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#10B981"/>
          <stop offset="50%" stopColor="#059669"/>
          <stop offset="100%" stopColor="#047857"/>
        </linearGradient>

        <linearGradient id="regCompLotGround" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#475569"/>
          <stop offset="40%" stopColor="#334155"/>
          <stop offset="100%" stopColor="#1E293B"/>
        </linearGradient>

        {/* Filters */}
        <filter id="regCompDropShadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#000000" floodOpacity="0.65"/>
        </filter>

        <filter id="regCompTabletGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="12" stdDeviation="16" floodColor="#6366F1" floodOpacity="0.35"/>
        </filter>

        <filter id="regCompBadgeFloatShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="5" stdDeviation="6" floodColor="#000000" floodOpacity="0.5"/>
        </filter>
      </defs>

      {/* Sky Background */}
      <rect x="0" y="0" width="1200" height="675" fill="url(#regCompSkyGrad)"/>
      <rect x="0" y="200" width="1200" height="475" fill="url(#regCompGlowHorizon)"/>

      {/* Stars & Twinkles in Twilight Sky */}
      <g fill="#FEF08A">
        <circle cx="90" cy="60" r="1.5" opacity="0.8"/>
        <circle cx="180" cy="40" r="2" opacity="0.9"/>
        <circle cx="280" cy="80" r="1" opacity="0.7"/>
        <circle cx="390" cy="50" r="2.5" opacity="0.85"/>
        <circle cx="520" cy="70" r="1.5" opacity="0.9"/>
        <circle cx="680" cy="35" r="2" opacity="0.75"/>
        <circle cx="820" cy="65" r="1.5" opacity="0.8"/>
        <circle cx="960" cy="45" r="2" opacity="0.95"/>
        <circle cx="1080" cy="75" r="1.5" opacity="0.85"/>
        <circle cx="1150" cy="30" r="2" opacity="0.9"/>
        
        <path d="M480,45 L483,55 L493,58 L483,61 L480,71 L477,61 L467,58 L477,55 Z" fill="#FFFFFF" opacity="0.95"/>
        <path d="M760,60 L762,68 L770,70 L762,72 L760,80 L758,72 L750,70 L758,68 Z" fill="#FDE047" opacity="0.9"/>
      </g>

      {/* Mountain Silhouettes */}
      <polygon points="0,320 120,250 260,310 420,210 560,290 700,240 860,310 1020,230 1140,280 1200,260 1200,460 0,460" fill="url(#regCompMtnGrad)" opacity="0.85"/>
      <polygon points="420,210 395,245 445,245" fill="#E0E7FF" opacity="0.6"/>
      <polygon points="1020,230 998,258 1042,258" fill="#E0E7FF" opacity="0.6"/>

      {/* Pine Trees Ridge */}
      <g fill="#0F766E" opacity="0.75">
        <polygon points="50,420 70,350 90,420"/>
        <polygon points="80,420 100,360 120,420"/>
        <polygon points="140,420 160,340 180,420"/>
        <polygon points="210,420 230,355 250,420"/>
        <polygon points="300,420 325,345 350,420"/>
        <polygon points="450,420 470,360 490,420"/>
        <polygon points="580,420 600,350 620,420"/>
        <polygon points="880,420 905,340 930,420"/>
        <polygon points="1050,420 1075,345 1100,420"/>
      </g>

      {/* Overhead Festoon Lights */}
      <path d="M0,150 Q300,220 600,165 Q900,225 1200,150" fill="none" stroke="#FDE047" strokeWidth="1.5" strokeDasharray="2 12"/>
      <g fill="#FDE047" filter="url(#regCompBadgeFloatShadow)">
        <circle cx="80" cy="168" r="4"/>
        <circle cx="160" cy="182" r="4.5"/>
        <circle cx="240" cy="190" r="5"/>
        <circle cx="320" cy="192" r="5"/>
        <circle cx="400" cy="186" r="4.5"/>
        <circle cx="480" cy="176" r="4"/>
        <circle cx="560" cy="168" r="4"/>
        <circle cx="640" cy="172" r="4.5"/>
        <circle cx="720" cy="182" r="5"/>
        <circle cx="800" cy="191" r="5"/>
        <circle cx="880" cy="192" r="5"/>
        <circle cx="960" cy="185" r="4.5"/>
        <circle cx="1040" cy="174" r="4"/>
        <circle cx="1120" cy="160" r="4"/>
      </g>

      {/* Ground / Parking Lot */}
      <path d="M0,430 L1200,430 L1200,675 L0,675 Z" fill="url(#regCompLotGround)"/>
      <line x1="80" y1="520" x2="480" y2="520" stroke="#F59E0B" strokeWidth="3" strokeDasharray="20 15" opacity="0.6"/>
      <line x1="60" y1="610" x2="520" y2="610" stroke="#F59E0B" strokeWidth="3" strokeDasharray="20 15" opacity="0.6"/>

      {/* ========================================================================= */}
      {/* 1. FOOD TRUCK HERO (Left side)                                             */}
      {/* ========================================================================= */}
      <g filter="url(#regCompDropShadow)" transform="translate(60, 240)">
        <ellipse cx="230" cy="340" rx="230" ry="24" fill="#000000" opacity="0.6"/>

        <rect x="130" y="55" width="55" height="18" rx="4" fill="#475569"/>
        <ellipse cx="157" cy="55" rx="16" ry="6" fill="#64748B"/>
        <rect x="230" y="45" width="22" height="28" rx="3" fill="#64748B"/>
        <path d="M236,40 Q230,25 240,15 T235,0" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity="0.4"/>
        <path d="M244,40 Q250,25 242,15 T248,0" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity="0.4"/>

        <path d="M25,70 L340,70 Q390,70 410,120 L445,200 Q455,220 455,260 L455,305 Q455,315 440,315 L35,315 Q20,315 20,300 L20,90 Q20,70 35,70 Z" fill="url(#regCompTruckBody)"/>

        <path d="M350,90 L395,90 L425,185 L350,185 Z" fill="#0F172A" stroke="#818CF8" strokeWidth="3"/>
        <path d="M356,98 L388,98 L415,178 L356,178 Z" fill="#C7D2FE" opacity="0.75"/>
        <circle cx="375" cy="140" r="14" fill="#1E1B4B"/>

        <rect x="430" y="240" width="22" height="24" rx="6" fill="#FEF08A" stroke="#F59E0B" strokeWidth="2"/>
        <path d="M435,275 L452,275 L452,305 L435,305 Z" fill="#64748B"/>
        <line x1="437" y1="282" x2="450" y2="282" stroke="#E2E8F0" strokeWidth="2"/>
        <line x1="437" y1="290" x2="450" y2="290" stroke="#E2E8F0" strokeWidth="2"/>
        <line x1="437" y1="298" x2="450" y2="298" stroke="#E2E8F0" strokeWidth="2"/>

        {/* Striped Awning */}
        <g filter="url(#regCompBadgeFloatShadow)">
          <path d="M30,72 L325,72 L338,112 L15,112 Z" fill="#EA580C"/>
          <path d="M60,72 L95,72 L85,112 L50,112 Z" fill="#FEF08A"/>
          <path d="M130,72 L165,72 L155,112 L120,112 Z" fill="#FEF08A"/>
          <path d="M200,72 L235,72 L225,112 L190,112 Z" fill="#FEF08A"/>
          <path d="M270,72 L305,72 L295,112 L260,112 Z" fill="#FEF08A"/>
          <path d="M15,112 Q26,122 37,112 Q48,122 59,112 Q70,122 81,112 Q92,122 103,112 Q114,122 125,112 Q136,122 147,112 Q158,122 169,112 Q180,122 191,112 Q202,122 213,112 Q224,122 235,112 Q246,122 257,112 Q268,122 279,112 Q290,122 301,112 Q312,122 323,112 Q334,122 338,112" fill="#EA580C"/>
        </g>

        {/* Serving Window */}
        <rect x="40" y="125" width="260" height="95" rx="5" fill="#0B0F19"/>
        <rect x="46" y="131" width="248" height="83" rx="3" fill="url(#regCompWindowWarm)"/>
        <rect x="52" y="135" width="236" height="22" fill="#E2E8F0" opacity="0.9"/>
        <line x1="52" y1="145" x2="288" y2="145" stroke="#94A3B8" strokeWidth="1.5"/>

        {/* Happy Chef with Toque and Thumbs Up */}
        <g transform="translate(145, 138)">
          <rect x="18" y="32" width="38" height="36" rx="6" fill="#FFFFFF"/>
          <line x1="37" y1="32" x2="37" y2="68" stroke="#E2E8F0" strokeWidth="2"/>
          <circle cx="32" cy="42" r="2" fill="#475569"/>
          <circle cx="32" cy="52" r="2" fill="#475569"/>
          <polygon points="32,32 42,32 37,40" fill="#EF4444"/>

          <circle cx="37" cy="20" r="14" fill="#FBBF24"/>
          <circle cx="32" cy="18" r="2" fill="#1E1B4B"/>
          <circle cx="42" cy="18" r="2" fill="#1E1B4B"/>
          <path d="M32,24 Q37,30 42,24" fill="none" stroke="#7C2D12" strokeWidth="2" strokeLinecap="round"/>
          <circle cx="28" cy="22" r="3" fill="#F87171" opacity="0.6"/>
          <circle cx="46" cy="22" r="3" fill="#F87171" opacity="0.6"/>

          <path d="M24,10 L50,10 L54,-6 Q48,-16 37,-16 Q26,-16 20,-6 Z" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="2"/>
          <rect x="23" y="6" width="28" height="6" rx="2" fill="#FFFFFF"/>

          <path d="M54,42 Q70,40 76,28" fill="none" stroke="#FFFFFF" strokeWidth="8" strokeLinecap="round"/>
          <circle cx="76" cy="26" r="6" fill="#FBBF24"/>
          <line x1="76" y1="26" x2="76" y2="18" stroke="#FBBF24" strokeWidth="4" strokeLinecap="round"/>
        </g>

        {/* Counter Shelf & Dish */}
        <rect x="32" y="215" width="278" height="12" rx="3" fill="#F1F5F9" stroke="#94A3B8" strokeWidth="1.5"/>
        <ellipse cx="80" cy="216" rx="18" ry="4" fill="#CBD5E1"/>
        <ellipse cx="80" cy="212" rx="12" ry="5" fill="#D97706"/>
        <rect x="70" y="208" width="20" height="3" rx="1" fill="#10B981"/>
        <ellipse cx="80" cy="206" rx="11" ry="4" fill="#78350F"/>
        <ellipse cx="80" cy="202" rx="12" ry="5" fill="#F59E0B"/>
        <path d="M78,198 Q74,190 80,184" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.7"/>

        {/* Livery Stamp */}
        <g transform="translate(45, 238)">
          <rect x="0" y="0" width="260" height="42" rx="8" fill="#1E1B4B" stroke="#818CF8" strokeWidth="1.5"/>
          <circle cx="28" cy="21" r="14" fill="#F59E0B"/>
          <path d="M28,12 L31,18 L34,14 L32,26 L24,26 L22,14 L25,18 Z" fill="#7C2D12"/>
          <text x="52" y="19" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="12" fontWeight="900" letterSpacing="1">PACIFIC CRAVE GRILL</text>
          <text x="52" y="32" fill="#38BDF8" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="700">★ CERTIFIED PNW MOBILE VENDOR</text>
        </g>

        {/* Chrome Bumper */}
        <rect x="10" y="305" width="445" height="14" rx="4" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2"/>

        {/* Wheels */}
        <g transform="translate(95, 315)">
          <circle cx="0" cy="0" r="38" fill="#0F172A"/>
          <circle cx="0" cy="0" r="26" fill="#334155"/>
          <circle cx="0" cy="0" r="18" fill="#E2E8F0"/>
          <circle cx="0" cy="0" r="8" fill="#64748B"/>
          <line x1="0" y1="-18" x2="0" y2="18" stroke="#64748B" strokeWidth="3"/>
          <line x1="-18" y1="0" x2="18" y2="0" stroke="#64748B" strokeWidth="3"/>
        </g>

        <g transform="translate(365, 315)">
          <circle cx="0" cy="0" r="38" fill="#0F172A"/>
          <circle cx="0" cy="0" r="26" fill="#334155"/>
          <circle cx="0" cy="0" r="18" fill="#E2E8F0"/>
          <circle cx="0" cy="0" r="8" fill="#64748B"/>
          <line x1="0" y1="-18" x2="0" y2="18" stroke="#64748B" strokeWidth="3"/>
          <line x1="-18" y1="0" x2="18" y2="0" stroke="#64748B" strokeWidth="3"/>
        </g>
      </g>

      {/* ========================================================================= */}
      {/* 2. DIGITAL TABLET WITH REGISTRATION FORMS (Right side foreground)          */}
      {/* ========================================================================= */}
      <g filter="url(#regCompTabletGlow)" transform="translate(630, 85)">
        <rect x="0" y="0" width="510" height="535" rx="32" fill="url(#regCompTabletBezel)" stroke="#475569" strokeWidth="3"/>
        <rect x="8" y="8" width="494" height="519" rx="26" fill="none" stroke="#64748B" strokeWidth="1.5" opacity="0.6"/>

        <circle cx="255" cy="18" r="4" fill="#0F172A" stroke="#334155" strokeWidth="1"/>
        <circle cx="255" cy="18" r="1.5" fill="#38BDF8"/>
        <circle cx="275" cy="18" r="2" fill="#1E293B"/>

        {/* Tablet Screen Surface */}
        <g transform="translate(18, 32)">
          <rect x="0" y="0" width="474" height="476" rx="20" fill="url(#regCompTabletScreen)"/>

          {/* Status Bar */}
          <rect x="0" y="0" width="474" height="28" rx="20" fill="#0F172A"/>
          <text x="24" y="18" fill="#94A3B8" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="700">9:41 AM</text>
          <g fill="#94A3B8" transform="translate(420, 10)">
            <rect x="15" y="1" width="18" height="9" rx="2" fill="none" stroke="#94A3B8" strokeWidth="1.5"/>
            <rect x="17" y="3" width="12" height="5" rx="1" fill="#10B981"/>
            <path d="M0,8 A8,8 0 0 1 10,8" stroke="#94A3B8" strokeWidth="1.5" fill="none"/>
          </g>

          {/* App Header Bar */}
          <g transform="translate(16, 36)">
            <rect x="0" y="0" width="442" height="54" rx="12" fill="url(#regCompTabletHeader)"/>
            
            <rect x="12" y="9" width="36" height="36" rx="8" fill="#FFFFFF"/>
            <path d="M18,31 L38,31 L38,24 Q38,20 34,20 L28,20 L24,24 L18,24 Z" fill="#4F46E5"/>
            <circle cx="23" cy="33" r="3" fill="#F59E0B"/>
            <circle cx="33" cy="33" r="3" fill="#F59E0B"/>

            <text x="58" y="24" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="900" letterSpacing="0.5">FOOD TRUCK VENDOR REGISTRATION</text>
            <text x="58" y="39" fill="#C7D2FE" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="600">Official Pacific Northwest Fleet Onboarding</text>
          </g>

          {/* 3-Step Progress Indicator */}
          <g transform="translate(24, 104)">
            <rect x="0" y="0" width="426" height="28" rx="14" fill="#0F172A" stroke="#334155" strokeWidth="1"/>
            
            <circle cx="20" cy="14" r="8" fill="#10B981"/>
            <text x="20" y="18" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="900" textAnchor="middle">✓</text>
            <text x="34" y="18" fill="#E2E8F0" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="700">1. Profile</text>

            <line x1="86" y1="14" x2="140" y2="14" stroke="#10B981" strokeWidth="2"/>

            <circle cx="156" cy="14" r="8" fill="#10B981"/>
            <text x="156" y="18" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="900" textAnchor="middle">✓</text>
            <text x="170" y="18" fill="#E2E8F0" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="700">2. Menu &amp; Photos</text>

            <line x1="262" y1="14" x2="310" y2="14" stroke="#6366F1" strokeWidth="2"/>

            <circle cx="326" cy="14" r="8" fill="#6366F1"/>
            <text x="326" y="18" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="900" textAnchor="middle">3</text>
            <text x="340" y="18" fill="#A5B4FC" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="700">3. Verification</text>
          </g>

          {/* Form Fields Box */}
          <g transform="translate(16, 142)">
            <rect x="0" y="0" width="442" height="258" rx="14" fill="#0F172A" stroke="#1E293B" strokeWidth="1.5"/>

            {/* Field 1 */}
            <g transform="translate(16, 12)">
              <text x="0" y="10" fill="#94A3B8" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="700">FOOD TRUCK BUSINESS NAME</text>
              <rect x="0" y="16" width="410" height="34" rx="8" fill="#1E293B" stroke="#334155" strokeWidth="1.5"/>
              <text x="12" y="38" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="12" fontWeight="800">Pacific Crave Mobile Kitchen</text>
              <circle cx="390" cy="33" r="9" fill="#10B981"/>
              <text x="390" y="37" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="900" textAnchor="middle">✓</text>
            </g>

            {/* Field 2 */}
            <g transform="translate(16, 72)">
              <text x="0" y="10" fill="#94A3B8" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="700">CUISINE SPECIALTIES</text>
              <rect x="0" y="16" width="410" height="34" rx="8" fill="#1E293B" stroke="#334155" strokeWidth="1.5"/>
              <text x="12" y="38" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="12" fontWeight="800">Gourmet Smash Burgers, Tacos &amp; Rice Bowls</text>
              <circle cx="390" cy="33" r="9" fill="#10B981"/>
              <text x="390" y="37" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="900" textAnchor="middle">✓</text>
            </g>

            {/* Field 3 */}
            <g transform="translate(16, 132)">
              <text x="0" y="10" fill="#94A3B8" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="700">HEALTH PERMITS &amp; COMMERCIAL INSURANCE</text>
              
              <rect x="0" y="16" width="198" height="36" rx="8" fill="#064E3B" stroke="#10B981" strokeWidth="1.5"/>
              <circle cx="20" cy="34" r="8" fill="#10B981"/>
              <text x="20" y="38" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="900" textAnchor="middle">✓</text>
              <text x="36" y="30" fill="#6EE7B7" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="800">King &amp; Pierce Health</text>
              <text x="36" y="42" fill="#A7F3D0" fontFamily="system-ui, sans-serif" fontSize="8" fontWeight="600">Active &amp; Inspected</text>

              <rect x="212" y="16" width="198" height="36" rx="8" fill="#064E3B" stroke="#10B981" strokeWidth="1.5"/>
              <circle cx="232" cy="34" r="8" fill="#10B981"/>
              <text x="232" y="38" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="900" textAnchor="middle">✓</text>
              <text x="248" y="30" fill="#6EE7B7" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="800">$2M Liability Policy</text>
              <text x="248" y="42" fill="#A7F3D0" fontFamily="system-ui, sans-serif" fontSize="8" fontWeight="600">Verified Coverage</text>
            </g>

            {/* Field 4 */}
            <g transform="translate(16, 196)">
              <text x="0" y="10" fill="#94A3B8" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="700">PRIMARY SERVICE CITIES</text>
              <rect x="0" y="16" width="410" height="34" rx="8" fill="#1E293B" stroke="#334155" strokeWidth="1.5"/>
              <text x="12" y="38" fill="#38BDF8" fontFamily="system-ui, sans-serif" fontSize="11" fontWeight="700">Seattle · Bellevue · Redmond · Kirkland · Tacoma</text>
              <circle cx="390" cy="33" r="9" fill="#10B981"/>
              <text x="390" y="37" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="900" textAnchor="middle">✓</text>
            </g>
          </g>

          {/* Action Button */}
          <g transform="translate(16, 412)" filter="url(#regCompBadgeFloatShadow)">
            <rect x="0" y="0" width="442" height="48" rx="12" fill="url(#regCompBtnSubmit)"/>
            <path d="M0,0 L442,0 L442,16 Q221,28 0,16 Z" fill="#FFFFFF" opacity="0.15"/>
            <text x="221" y="29" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="900" textAnchor="middle" letterSpacing="1">
              SUBMIT APPLICATION &amp; LAUNCH FREE ✓
            </text>
          </g>
        </g>
      </g>

      {/* Floating Badges */}
      <g filter="url(#regCompBadgeFloatShadow)" transform="translate(560, 48)">
        <rect x="0" y="0" width="180" height="42" rx="21" fill="#0F172A" stroke="#F59E0B" strokeWidth="1.5"/>
        <circle cx="21" cy="21" r="14" fill="#F59E0B"/>
        <path d="M17,25 L25,25 L25,20 C25,17 23,15 21,15 C19,15 17,17 17,20 Z M20,27 A2,2 0 0 0 22,27" fill="#7C2D12" stroke="#7C2D12" strokeWidth="1"/>
        <text x="44" y="20" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="800">INSTANT LEADS</text>
        <text x="44" y="32" fill="#FDE047" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="600">Daily Shift Requests</text>
      </g>

      <g filter="url(#regCompBadgeFloatShadow)" transform="translate(1000, 55)">
        <rect x="0" y="0" width="175" height="42" rx="21" fill="#0F172A" stroke="#10B981" strokeWidth="1.5"/>
        <circle cx="21" cy="21" r="14" fill="#10B981"/>
        <path d="M21,12 L28,15 L28,22 C28,26 21,30 21,30 C21,30 14,26 14,22 L14,15 Z" fill="#064E3B"/>
        <text x="21" y="24" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="900" textAnchor="middle">★</text>
        <text x="44" y="20" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="800">VERIFIED FLEET</text>
        <text x="44" y="32" fill="#6EE7B7" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="600">Trusted by Top Hosts</text>
      </g>

      <g filter="url(#regCompBadgeFloatShadow)" transform="translate(480, 608)">
        <rect x="0" y="0" width="280" height="42" rx="21" fill="#0F172A" stroke="#818CF8" strokeWidth="1.5"/>
        <circle cx="22" cy="21" r="14" fill="#6366F1"/>
        <text x="22" y="26" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="900" textAnchor="middle">0%</text>
        <text x="46" y="20" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="11" fontWeight="800">ZERO COMMISSION FEES</text>
        <text x="46" y="33" fill="#A5B4FC" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="600">Keep 100% of Your Shift Earnings</text>
      </g>

      {/* Floating Confetti */}
      <circle cx="610" cy="210" r="4" fill="#F43F5E"/>
      <rect x="585" y="260" width="7" height="7" rx="1.5" fill="#FBBF24" transform="rotate(25 588 263)"/>
      <rect x="1110" y="240" width="8" height="8" rx="1.5" fill="#38BDF8" transform="rotate(40 1114 244)"/>
      <circle cx="1135" cy="350" r="3.5" fill="#10B981"/>
      <rect x="1080" y="470" width="6" height="6" rx="1" fill="#F43F5E" transform="rotate(15 1083 473)"/>
    </svg>
  );
};

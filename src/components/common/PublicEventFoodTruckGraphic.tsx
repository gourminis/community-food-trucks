import React from 'react';

/**
 * PublicEventFoodTruckGraphic
 * 
 * High-definition vector graphic showcasing a vibrant outdoor community public festival
 * and street rally lined with multiple colorful gourmet food trucks (Taco truck, BBQ smokehouse,
 * Gelato & Drinks truck), sunny blue skies, festive colorful bunting flags, park greenery,
 * and joyful crowds of festivalgoers ordering and dining together.
 *
 * Rendered natively in React to guarantee zero network latency, zero broken image fallbacks,
 * perfect Retina clarity, and instant loading across all environments.
 */
export const PublicEventFoodTruckGraphic: React.FC<{ className?: string }> = ({ 
  className = "w-full h-full object-cover" 
}) => {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox="0 0 1200 675" 
      className={className}
      preserveAspectRatio="xMidYMid slice"
      aria-label="Vibrant outdoor public festival and food truck rally with happy crowds enjoying meals"
      role="img"
    >
      <defs>
        {/* Sky & Atmosphere Gradients */}
        <linearGradient id="peSkyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#0284C7"/>
          <stop offset="40%" stopColor="#38BDF8"/>
          <stop offset="75%" stopColor="#BAE6FD"/>
          <stop offset="100%" stopColor="#FEF08A"/>
        </linearGradient>

        {/* Warm Golden Festival Sun Glow */}
        <radialGradient id="peSunGlow" cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#FFFBEB" stopOpacity="0.9"/>
          <stop offset="30%" stopColor="#FDE047" stopOpacity="0.45"/>
          <stop offset="70%" stopColor="#F59E0B" stopOpacity="0.15"/>
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0"/>
        </radialGradient>

        {/* Park Grass & Plaza Ground */}
        <linearGradient id="peGroundGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#15803D"/>
          <stop offset="35%" stopColor="#166534"/>
          <stop offset="65%" stopColor="#334155"/>
          <stop offset="100%" stopColor="#0F172A"/>
        </linearGradient>

        {/* Brick Paved Plaza Walkway */}
        <linearGradient id="pePlazaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#475569"/>
          <stop offset="40%" stopColor="#334155"/>
          <stop offset="100%" stopColor="#1E293B"/>
        </linearGradient>

        {/* Truck 1 Body: Crimson Fiesta Tacos */}
        <linearGradient id="peTruck1Grad" x1="0%" y1="0%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#DC2626"/>
          <stop offset="60%" stopColor="#B91C1C"/>
          <stop offset="100%" stopColor="#991B1B"/>
        </linearGradient>

        {/* Truck 2 Body: Amber BBQ & Smokehouse */}
        <linearGradient id="peTruck2Grad" x1="0%" y1="0%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#EA580C"/>
          <stop offset="60%" stopColor="#C2410C"/>
          <stop offset="100%" stopColor="#9A3412"/>
        </linearGradient>

        {/* Truck 3 Body: Vibrant Turquoise Artisan Cafe & Ice Cream */}
        <linearGradient id="peTruck3Grad" x1="0%" y1="0%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#0D9488"/>
          <stop offset="60%" stopColor="#0F766E"/>
          <stop offset="100%" stopColor="#115E59"/>
        </linearGradient>

        {/* Awnings */}
        <linearGradient id="peAwningYellow" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#F59E0B"/>
          <stop offset="100%" stopColor="#FDE047"/>
        </linearGradient>

        <linearGradient id="peAwningRed" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#EF4444"/>
          <stop offset="100%" stopColor="#F87171"/>
        </linearGradient>

        {/* Shadow filter */}
        <filter id="peShadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#000000" floodOpacity="0.35"/>
        </filter>
      </defs>

      {/* SKY BACKGROUND */}
      <rect width="1200" height="675" fill="url(#peSkyGrad)"/>
      <rect width="1200" height="675" fill="url(#peSunGlow)"/>

      {/* SUN */}
      <circle cx="600" cy="140" r="65" fill="#FEF08A" opacity="0.8"/>
      <circle cx="600" cy="140" r="95" fill="#FEF08A" opacity="0.25"/>

      {/* DISTANT CITY SKYLINE & PARK HILLS */}
      <g opacity="0.35">
        <rect x="80" y="220" width="85" height="180" fill="#0284C7" rx="3"/>
        <rect x="180" y="200" width="110" height="200" fill="#0369A1" rx="3"/>
        <rect x="310" y="235" width="75" height="165" fill="#0284C7" rx="3"/>
        <rect x="820" y="210" width="95" height="190" fill="#0369A1" rx="3"/>
        <rect x="930" y="190" width="120" height="210" fill="#0284C7" rx="3"/>
        <rect x="1065" y="225" width="80" height="175" fill="#0369A1" rx="3"/>
      </g>

      {/* MIDGROUND GREEN TREES & PARK CANOPY */}
      <g opacity="0.85">
        <path d="M 0,380 Q 200,320 420,370 Q 640,310 880,365 Q 1060,330 1200,375 L 1200,480 L 0,480 Z" fill="#15803D"/>
        {/* Tree silhouettes */}
        <circle cx="90" cy="350" r="45" fill="#16A34A"/>
        <circle cx="160" cy="340" r="55" fill="#22C55E"/>
        <circle cx="230" cy="355" r="42" fill="#15803D"/>
        <circle cx="970" cy="345" r="48" fill="#16A34A"/>
        <circle cx="1040" cy="335" r="58" fill="#22C55E"/>
        <circle cx="1120" cy="350" r="45" fill="#15803D"/>
      </g>

      {/* FESTIVAL BUNTING PENNANT FLAGS */}
      <g>
        {/* String 1 */}
        <path d="M 0,160 Q 300,240 600,180" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity="0.7"/>
        <polygon points="40,172 65,178 52,215" fill="#EF4444"/>
        <polygon points="90,184 115,190 102,226" fill="#F59E0B"/>
        <polygon points="140,195 165,200 152,236" fill="#10B981"/>
        <polygon points="190,204 215,208 202,243" fill="#3B82F6"/>
        <polygon points="240,211 265,213 252,248" fill="#8B5CF6"/>
        <polygon points="290,214 315,215 302,249" fill="#EC4899"/>
        <polygon points="340,213 365,212 352,246" fill="#EF4444"/>
        <polygon points="390,209 415,206 402,241" fill="#F59E0B"/>
        <polygon points="440,203 465,199 452,234" fill="#10B981"/>
        <polygon points="490,195 515,190 502,225" fill="#3B82F6"/>
        <polygon points="540,186 565,181 552,216" fill="#8B5CF6"/>

        {/* String 2 */}
        <path d="M 600,180 Q 900,245 1200,165" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity="0.7"/>
        <polygon points="640,189 665,195 652,229" fill="#F59E0B"/>
        <polygon points="690,199 715,204 702,238" fill="#EF4444"/>
        <polygon points="740,207 765,211 752,245" fill="#10B981"/>
        <polygon points="790,213 815,215 802,249" fill="#3B82F6"/>
        <polygon points="840,215 865,215 852,249" fill="#EC4899"/>
        <polygon points="890,214 915,212 902,246" fill="#8B5CF6"/>
        <polygon points="940,210 965,206 952,241" fill="#F59E0B"/>
        <polygon points="990,203 1015,198 1002,233" fill="#EF4444"/>
        <polygon points="1040,194 1065,188 1052,223" fill="#10B981"/>
        <polygon points="1090,183 1115,176 1102,211" fill="#3B82F6"/>
        <polygon points="1140,171 1165,163 1152,198" fill="#EC4899"/>
      </g>

      {/* FOREGROUND PLAZA GROUND */}
      <polygon points="0,420 1200,420 1200,675 0,675" fill="url(#pePlazaGrad)"/>
      <g stroke="#64748B" strokeWidth="1.5" opacity="0.3">
        <line x1="0" y1="465" x2="1200" y2="465"/>
        <line x1="0" y1="520" x2="1200" y2="520"/>
        <line x1="0" y1="580" x2="1200" y2="580"/>
        <line x1="0" y1="640" x2="1200" y2="640"/>
        <line x1="150" y1="420" x2="60" y2="675"/>
        <line x1="380" y1="420" x2="300" y2="675"/>
        <line x1="620" y1="420" x2="570" y2="675"/>
        <line x1="860" y1="420" x2="830" y2="675"/>
        <line x1="1080" y1="420" x2="1060" y2="675"/>
      </g>

      {/* ==================== LEFT FOOD TRUCK 1: TACO SUPREME ==================== */}
      <g transform="translate(60, 290)" filter="url(#peShadow)">
        {/* Ground Shadow */}
        <ellipse cx="170" cy="225" rx="160" ry="18" fill="#000000" opacity="0.5"/>
        {/* Wheels */}
        <circle cx="70" cy="210" r="30" fill="#1E293B"/>
        <circle cx="70" cy="210" r="20" fill="#475569"/>
        <circle cx="70" cy="210" r="10" fill="#CBD5E1"/>
        <circle cx="270" cy="210" r="30" fill="#1E293B"/>
        <circle cx="270" cy="210" r="20" fill="#475569"/>
        <circle cx="270" cy="210" r="10" fill="#CBD5E1"/>

        {/* Body */}
        <path d="M 20,40 L 250,40 L 265,75 L 330,85 L 340,195 L 20,195 Z" fill="url(#peTruck1Grad)"/>
        <rect x="20" y="135" width="315" height="10" fill="#F8FAFC"/>
        <rect x="20" y="147" width="315" height="4" fill="#F59E0B"/>

        {/* Windshield */}
        <path d="M 270,90 L 322,100 L 324,130 L 265,130 Z" fill="#38BDF8" opacity="0.9"/>
        <circle cx="290" cy="115" r="7" fill="#0F172A" opacity="0.7"/>

        {/* Order Window */}
        <rect x="45" y="60" width="185" height="70" fill="#0F172A" rx="3"/>
        <rect x="48" y="63" width="179" height="64" fill="#1E293B"/>
        <rect x="48" y="100" width="179" height="27" fill="#F59E0B"/>
        
        {/* Chef with Chef Hat */}
        <circle cx="100" cy="80" r="9" fill="#FED7AA"/>
        <path d="M 91,76 C 89,64 111,64 109,76 Z" fill="#FFFFFF"/>
        <rect x="90" y="89" width="20" height="22" rx="3" fill="#FFFFFF"/>
        {/* Menu Board Sign */}
        <rect x="18" y="65" width="22" height="40" fill="#0F172A" stroke="#CBD5E1" strokeWidth="1" rx="2"/>
        <line x1="22" y1="74" x2="36" y2="74" stroke="#FDE047" strokeWidth="1.5"/>
        <line x1="22" y1="82" x2="34" y2="82" stroke="#FFFFFF" strokeWidth="1"/>
        <line x1="22" y1="90" x2="35" y2="90" stroke="#FFFFFF" strokeWidth="1"/>

        {/* Striped Awning */}
        <g transform="translate(35, 38)">
          <polygon points="0,0 205,0 215,26 0,26" fill="url(#peAwningYellow)"/>
          <polygon points="25,0 50,0 55,26 30,26" fill="#DC2626"/>
          <polygon points="75,0 100,0 105,26 80,26" fill="#DC2626"/>
          <polygon points="125,0 150,0 155,26 130,26" fill="#DC2626"/>
          <polygon points="175,0 200,0 205,26 180,26" fill="#DC2626"/>
        </g>

        {/* Branding Text */}
        <rect x="105" y="156" width="125" height="26" rx="13" fill="#0F172A" opacity="0.9"/>
        <text x="167" y="173" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="900" fill="#FEF08A" textAnchor="middle" letterSpacing="1">🌮 STREET TACOS</text>
      </g>

      {/* ==================== CENTER HERO FOOD TRUCK 2: SMOKEHOUSE BBQ ==================== */}
      <g transform="translate(425, 260)" filter="url(#peShadow)">
        {/* Ground Shadow */}
        <ellipse cx="190" cy="255" rx="180" ry="20" fill="#000000" opacity="0.55"/>
        {/* Wheels */}
        <circle cx="80" cy="235" r="34" fill="#1E293B"/>
        <circle cx="80" cy="235" r="23" fill="#475569"/>
        <circle cx="80" cy="235" r="11" fill="#CBD5E1"/>
        <circle cx="310" cy="235" r="34" fill="#1E293B"/>
        <circle cx="310" cy="235" r="23" fill="#475569"/>
        <circle cx="310" cy="235" r="11" fill="#CBD5E1"/>

        {/* Body */}
        <path d="M 25,45 L 290,45 L 310,85 L 385,95 L 395,220 L 25,220 Z" fill="url(#peTruck2Grad)"/>
        <rect x="25" y="152" width="365" height="12" fill="#F8FAFC"/>
        <rect x="25" y="166" width="365" height="4" fill="#FEF08A"/>

        {/* Cab Windshield */}
        <path d="M 315,100 L 375,110 L 378,146 L 310,146 Z" fill="#38BDF8" opacity="0.9"/>
        <circle cx="335" cy="128" r="8" fill="#0F172A" opacity="0.7"/>

        {/* Window Service Bay */}
        <rect x="55" y="68" width="220" height="78" fill="#0F172A" rx="4"/>
        <rect x="58" y="71" width="214" height="72" fill="#1E293B"/>
        <rect x="58" y="112" width="214" height="31" fill="#F59E0B"/>

        {/* Chef serving hot burger/meal */}
        <circle cx="120" cy="90" r="10" fill="#FED7AA"/>
        <path d="M 110,86 C 108,72 132,72 130,86 Z" fill="#FFFFFF"/>
        <rect x="109" y="100" width="22" height="26" rx="3" fill="#FFFFFF"/>
        <ellipse cx="175" cy="110" rx="12" ry="5" fill="#FEF08A"/>
        <circle cx="175" cy="107" r="6" fill="#DC2626"/>

        {/* Striped Festive Awning */}
        <g transform="translate(42, 42)">
          <polygon points="0,0 245,0 258,30 0,30" fill="url(#peAwningRed)"/>
          <polygon points="30,0 60,0 65,30 35,30" fill="#FFFFFF"/>
          <polygon points="90,0 120,0 125,30 95,30" fill="#FFFFFF"/>
          <polygon points="150,0 180,0 185,30 155,30" fill="#FFFFFF"/>
          <polygon points="210,0 240,0 245,30 215,30" fill="#FFFFFF"/>
        </g>

        {/* Smoky Chimney Pipe */}
        <rect x="55" y="22" width="14" height="24" fill="#64748B"/>
        <ellipse cx="62" cy="14" rx="8" ry="4" fill="#94A3B8" opacity="0.6"/>
        <ellipse cx="68" cy="6" rx="11" ry="5" fill="#CBD5E1" opacity="0.4"/>

        {/* Center Truck Livery */}
        <rect x="120" y="176" width="160" height="30" rx="15" fill="#0F172A" opacity="0.95"/>
        <text x="200" y="195" fontFamily="system-ui, sans-serif" fontSize="11" fontWeight="900" fill="#FEF08A" textAnchor="middle" letterSpacing="1">🔥 SMOKEHOUSE BBQ</text>
      </g>

      {/* ==================== RIGHT FOOD TRUCK 3: ARTISAN SWEETS & DRINKS ==================== */}
      <g transform="translate(820, 290)" filter="url(#peShadow)">
        {/* Ground Shadow */}
        <ellipse cx="170" cy="225" rx="160" ry="18" fill="#000000" opacity="0.5"/>
        {/* Wheels */}
        <circle cx="70" cy="210" r="30" fill="#1E293B"/>
        <circle cx="70" cy="210" r="20" fill="#475569"/>
        <circle cx="70" cy="210" r="10" fill="#CBD5E1"/>
        <circle cx="270" cy="210" r="30" fill="#1E293B"/>
        <circle cx="270" cy="210" r="20" fill="#475569"/>
        <circle cx="270" cy="210" r="10" fill="#CBD5E1"/>

        {/* Body */}
        <path d="M 20,40 L 250,40 L 265,75 L 330,85 L 340,195 L 20,195 Z" fill="url(#peTruck3Grad)"/>
        <rect x="20" y="135" width="315" height="10" fill="#F8FAFC"/>
        <rect x="20" y="147" width="315" height="4" fill="#2DD4BF"/>

        {/* Windshield */}
        <path d="M 270,90 L 322,100 L 324,130 L 265,130 Z" fill="#38BDF8" opacity="0.9"/>
        <circle cx="290" cy="115" r="7" fill="#0F172A" opacity="0.7"/>

        {/* Order Window */}
        <rect x="45" y="60" width="185" height="70" fill="#0F172A" rx="3"/>
        <rect x="48" y="63" width="179" height="64" fill="#1E293B"/>
        <rect x="48" y="100" width="179" height="27" fill="#14B8A6"/>

        {/* Chef serving ice cream/cold drink */}
        <circle cx="100" cy="80" r="9" fill="#FED7AA"/>
        <path d="M 91,76 C 89,64 111,64 109,76 Z" fill="#FFFFFF"/>
        <rect x="90" y="89" width="20" height="22" rx="3" fill="#FFFFFF"/>
        <path d="M 155,95 L 165,115 L 145,115 Z" fill="#F59E0B"/>
        <circle cx="155" cy="94" r="7" fill="#F472B6"/>

        {/* Striped Awning */}
        <g transform="translate(35, 38)">
          <polygon points="0,0 205,0 215,26 0,26" fill="#0D9488"/>
          <polygon points="25,0 50,0 55,26 30,26" fill="#FFFFFF"/>
          <polygon points="75,0 100,0 105,26 80,26" fill="#FFFFFF"/>
          <polygon points="125,0 150,0 155,26 130,26" fill="#FFFFFF"/>
          <polygon points="175,0 200,0 205,26 180,26" fill="#FFFFFF"/>
        </g>

        {/* Branding Text */}
        <rect x="105" y="156" width="130" height="26" rx="13" fill="#0F172A" opacity="0.9"/>
        <text x="170" y="173" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="900" fill="#5EEAD4" textAnchor="middle" letterSpacing="1">🍦 GELATO & DRINKS</text>
      </g>

      {/* ==================== LIVELY PUBLIC FESTIVAL CROWD ==================== */}
      {/* Left Crowd (Ordering at Taco Truck) */}
      <g transform="translate(190, 440)" filter="url(#peShadow)">
        {/* Person 1 (Ordering food) */}
        <circle cx="20" cy="20" r="11" fill="#FED7AA"/>
        <path d="M 9,18 C 9,8 31,8 31,18 Z" fill="#451A03"/>
        <path d="M 6,38 L 34,38 L 32,105 L 8,105 Z" fill="#2563EB"/>
        <path d="M 28,48 L 48,40" stroke="#2563EB" strokeWidth="6" strokeLinecap="round"/>
        <rect x="10" y="105" width="8" height="65" fill="#1E293B" rx="2"/>
        <rect x="22" y="105" width="8" height="65" fill="#1E293B" rx="2"/>

        {/* Person 2 (In queue) */}
        <g transform="translate(-40, 20)">
          <circle cx="20" cy="20" r="11" fill="#FCD34D"/>
          <path d="M 7,22 C 7,6 33,6 33,22 Z" fill="#1F2937"/>
          <path d="M 7,38 L 33,38 L 31,100 L 9,100 Z" fill="#EC4899"/>
          <rect x="11" y="100" width="8" height="60" fill="#374151" rx="2"/>
          <rect x="21" y="100" width="8" height="60" fill="#374151" rx="2"/>
        </g>

        {/* Person 3 (Holding taco plate) */}
        <g transform="translate(70, 30)">
          <circle cx="18" cy="18" r="11" fill="#FED7AA"/>
          <path d="M 7,16 C 7,6 29,6 29,16 Z" fill="#78350F"/>
          <path d="M 6,36 L 30,36 L 28,95 L 8,95 Z" fill="#10B981"/>
          <ellipse cx="36" cy="50" rx="10" ry="4" fill="#FEF08A"/>
          <circle cx="36" cy="48" r="4" fill="#DC2626"/>
          <rect x="9" y="95" width="7" height="55" fill="#1E293B" rx="2"/>
          <rect x="20" y="95" width="7" height="55" fill="#1E293B" rx="2"/>
        </g>
      </g>

      {/* Center Crowd (Bustling queue and gathering at BBQ truck) */}
      <g transform="translate(540, 430)" filter="url(#peShadow)">
        {/* Person A (Receiving food box) */}
        <circle cx="20" cy="20" r="12" fill="#FED7AA"/>
        <path d="M 8,18 C 8,6 32,6 32,18 Z" fill="#B45309"/>
        <path d="M 5,40 L 35,40 L 33,115 L 7,115 Z" fill="#EA580C"/>
        <path d="M 28,52 L 48,50" stroke="#EA580C" strokeWidth="7" strokeLinecap="round"/>
        <rect x="44" y="44" width="16" height="12" rx="2" fill="#FEF08A"/>
        <rect x="9" y="115" width="9" height="70" fill="#1E293B" rx="2"/>
        <rect x="22" y="115" width="9" height="70" fill="#1E293B" rx="2"/>

        {/* Person B (Walking with friend) */}
        <g transform="translate(-50, 15)">
          <circle cx="20" cy="20" r="11" fill="#FCD34D"/>
          <path d="M 6,24 C 6,6 34,6 34,24 Z" fill="#111827"/>
          <path d="M 6,38 L 34,38 L 32,110 L 8,110 Z" fill="#8B5CF6"/>
          <rect x="9" y="110" width="8" height="65" fill="#1E293B" rx="2"/>
          <rect x="22" y="110" width="8" height="65" fill="#1E293B" rx="2"/>
        </g>

        {/* Person C (Laughing with drink) */}
        <g transform="translate(60, 25)">
          <circle cx="18" cy="18" r="11" fill="#FED7AA"/>
          <path d="M 6,18 C 6,6 30,6 30,18 Z" fill="#451A03"/>
          <path d="M 5,36 L 31,36 L 29,105 L 7,105 Z" fill="#F59E0B"/>
          <rect x="30" y="42" width="6" height="10" rx="1" fill="#38BDF8"/>
          <rect x="9" y="105" width="8" height="60" fill="#334155" rx="2"/>
          <rect x="20" y="105" width="8" height="60" fill="#334155" rx="2"/>
        </g>
      </g>

      {/* Right Crowd (Delighted ice cream dessert crowd) */}
      <g transform="translate(930, 440)" filter="url(#peShadow)">
        {/* Person X (Holding ice cream cone) */}
        <circle cx="18" cy="18" r="11" fill="#FED7AA"/>
        <path d="M 7,16 C 7,6 29,6 29,16 Z" fill="#92400E"/>
        <path d="M 5,36 L 31,36 L 29,105 L 7,105 Z" fill="#14B8A6"/>
        <path d="M 28,48 L 44,40" stroke="#14B8A6" strokeWidth="6" strokeLinecap="round"/>
        {/* Ice Cream Cone */}
        <polygon points="44,40 50,52 40,52" fill="#F59E0B"/>
        <circle cx="45" cy="36" r="6" fill="#F472B6"/>
        <rect x="8" y="105" width="8" height="65" fill="#1E293B" rx="2"/>
        <rect x="20" y="105" width="8" height="65" fill="#1E293B" rx="2"/>

        {/* Person Y (Friend smiling) */}
        <g transform="translate(-40, 20)">
          <circle cx="18" cy="18" r="11" fill="#FCD34D"/>
          <path d="M 6,20 C 6,6 30,6 30,20 Z" fill="#1E293B"/>
          <path d="M 5,36 L 31,36 L 29,100 L 7,100 Z" fill="#6366F1"/>
          <rect x="9" y="100" width="8" height="60" fill="#334155" rx="2"/>
          <rect x="20" y="100" width="8" height="60" fill="#334155" rx="2"/>
        </g>
      </g>

      {/* ==================== FRONT STAGE FESTIVAL BANNER BADGE ==================== */}
      <g transform="translate(360, 605)">
        <rect x="0" y="0" width="480" height="46" rx="23" fill="#0F172A" opacity="0.95" stroke="#F59E0B" strokeWidth="2.5" filter="url(#peShadow)"/>
        <circle cx="30" cy="23" r="11" fill="#EA580C"/>
        <text x="30" y="27" fontFamily="system-ui, sans-serif" fontSize="12" fontWeight="900" fill="#FFFFFF" textAnchor="middle">🎪</text>
        <text x="56" y="28" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="900" fill="#FFFFFF" letterSpacing="0.5">PUBLIC EVENT &amp; FOOD TRUCK RALLY</text>
        <text x="390" y="28" fontFamily="system-ui, sans-serif" fontSize="11" fontWeight="800" fill="#F59E0B">★ MULTI-TRUCK</text>
      </g>
    </svg>
  );
};

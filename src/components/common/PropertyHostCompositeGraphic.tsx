import React from 'react';

/**
 * PropertyHostCompositeGraphic
 * 
 * High-definition, cartoonish, light, and warm SVG illustration for "Host Food Trucks at My Property".
 * Features:
 * - Charming 2-story small business commercial building with awnings, storefront windows, and flower boxes.
 * - Paved small business parking lot with yellow painted parking spaces.
 * - Colorful cartoon food truck parked in the parking lot serving gourmet lunch to employees.
 * - Outdoor wooden picnic table with umbrella, festive string lights, green trees, and sunny warm sky.
 */
export const PropertyHostCompositeGraphic: React.FC<{ className?: string }> = ({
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
        {/* Warm & Light Sky Gradient */}
        <linearGradient id="warmSunnySky" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#7DD3FC"/>
          <stop offset="40%" stopColor="#BAE6FD"/>
          <stop offset="75%" stopColor="#E0F2FE"/>
          <stop offset="100%" stopColor="#FEF3C7"/>
        </linearGradient>

        {/* Sun Glow Gradient */}
        <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.9"/>
          <stop offset="40%" stopColor="#FDE047" stopOpacity="0.5"/>
          <stop offset="100%" stopColor="#FACC15" stopOpacity="0"/>
        </radialGradient>

        {/* Small Business Building Gradients */}
        <linearGradient id="bizBrickGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FB7185"/>
          <stop offset="50%" stopColor="#E11D48"/>
          <stop offset="100%" stopColor="#BE123C"/>
        </linearGradient>

        <linearGradient id="bizWallCream" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFBEB"/>
          <stop offset="100%" stopColor="#FEF3C7"/>
        </linearGradient>

        <linearGradient id="roofRoofGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0F766E"/>
          <stop offset="50%" stopColor="#0D9488"/>
          <stop offset="100%" stopColor="#115E59"/>
        </linearGradient>

        {/* Parking Lot Asphalt Gradient */}
        <linearGradient id="parkingLotGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#64748B"/>
          <stop offset="40%" stopColor="#475569"/>
          <stop offset="100%" stopColor="#334155"/>
        </linearGradient>

        {/* Food Truck Body Gradients */}
        <linearGradient id="truckOrangeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FB923C"/>
          <stop offset="50%" stopColor="#F97316"/>
          <stop offset="100%" stopColor="#EA580C"/>
        </linearGradient>

        <linearGradient id="truckTealGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#2DD4BF"/>
          <stop offset="50%" stopColor="#14B8A6"/>
          <stop offset="100%" stopColor="#0D9488"/>
        </linearGradient>

        <linearGradient id="truckYellowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FDE047"/>
          <stop offset="100%" stopColor="#F59E0B"/>
        </linearGradient>

        {/* Window Glow */}
        <linearGradient id="windowGlow" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95"/>
          <stop offset="100%" stopColor="#FDE047" stopOpacity="0.8"/>
        </linearGradient>

        {/* Soft Drop Shadows */}
        <filter id="warmSoftShadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#1E293B" floodOpacity="0.25"/>
        </filter>

        <filter id="badgeShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#0F172A" floodOpacity="0.3"/>
        </filter>

        {/* Brick Pattern */}
        <pattern id="smallBrickPattern" width="16" height="10" patternUnits="userSpaceOnUse">
          <rect width="16" height="10" fill="none"/>
          <line x1="0" y1="5" x2="16" y2="5" stroke="#9F1239" strokeWidth="0.8" opacity="0.4"/>
          <line x1="0" y1="10" x2="16" y2="10" stroke="#9F1239" strokeWidth="0.8" opacity="0.4"/>
          <line x1="8" y1="0" x2="8" y2="5" stroke="#9F1239" strokeWidth="0.8" opacity="0.4"/>
          <line x1="16" y1="5" x2="16" y2="10" stroke="#9F1239" strokeWidth="0.8" opacity="0.4"/>
          <line x1="0" y1="5" x2="0" y2="10" stroke="#9F1239" strokeWidth="0.8" opacity="0.4"/>
        </pattern>
      </defs>

      {/* ========================================================================= */}
      {/* 1. LIGHT & WARM SKY WITH SUN AND CLOUDS                                   */}
      {/* ========================================================================= */}
      <rect x="0" y="0" width="1200" height="675" fill="url(#warmSunnySky)"/>

      {/* Radiant Sun in Top Left */}
      <circle cx="160" cy="90" r="110" fill="url(#sunGlow)"/>
      <circle cx="160" cy="90" r="42" fill="#FDE047"/>
      <circle cx="160" cy="90" r="34" fill="#FEF08A"/>

      {/* Sun Rays */}
      <g stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" opacity="0.5">
        <line x1="160" y1="30" x2="160" y2="15"/>
        <line x1="160" y1="150" x2="160" y2="165"/>
        <line x1="100" y1="90" x2="85" y2="90"/>
        <line x1="220" y1="90" x2="235" y2="90"/>
        <line x1="118" y1="48" x2="106" y2="36"/>
        <line x1="202" y1="132" x2="214" y2="144"/>
        <line x1="118" y1="132" x2="106" y2="144"/>
        <line x1="202" y1="48" x2="214" y2="36"/>
      </g>

      {/* Cheerful Fluffy Cartoon Clouds */}
      <g fill="#FFFFFF" opacity="0.95" filter="url(#warmSoftShadow)">
        {/* Cloud 1 */}
        <path d="M 320 85 Q 335 65 360 65 Q 380 60 395 75 Q 415 70 425 85 Q 435 100 415 110 Q 330 115 320 85 Z"/>
        {/* Cloud 2 */}
        <path d="M 780 70 Q 800 50 825 50 Q 850 45 870 65 Q 890 60 905 75 Q 915 95 895 105 Q 810 110 780 70 Z"/>
        {/* Cloud 3 */}
        <path d="M 1020 95 Q 1035 80 1055 80 Q 1070 75 1085 90 Q 1100 95 1090 110 Q 1020 115 1020 95 Z"/>
      </g>

      {/* Distant Hills / Tree Line */}
      <path d="M 0 380 Q 200 340 450 365 Q 700 390 950 350 Q 1100 335 1200 360 L 1200 460 L 0 460 Z" fill="#A7F3D0" opacity="0.7"/>
      <path d="M 0 400 Q 250 370 550 395 Q 850 420 1200 380 L 1200 460 L 0 460 Z" fill="#6EE7B7" opacity="0.85"/>

      {/* Background Trees */}
      <g fill="#10B981">
        <circle cx="80" cy="380" r="35"/>
        <circle cx="115" cy="370" r="28"/>
        <circle cx="1080" cy="360" r="40"/>
        <circle cx="1125" cy="375" r="30"/>
      </g>

      {/* ========================================================================= */}
      {/* 2. CHARMING SMALL BUSINESS BUILDING (LEFT-CENTER: x=120 to 650)           */}
      {/* ========================================================================= */}
      <g filter="url(#warmSoftShadow)">
        {/* Building Structure */}
        {/* Second Floor Wall (Warm Cream) */}
        <rect x="140" y="150" width="500" height="160" rx="4" fill="url(#bizWallCream)"/>
        
        {/* Ground Floor Wall (Warm Red Brick) */}
        <rect x="140" y="300" width="500" height="150" fill="url(#bizBrickGrad)"/>
        <rect x="140" y="300" width="500" height="150" fill="url(#smallBrickPattern)"/>

        {/* Decorative Roof Parapet & Roof Line */}
        <rect x="130" y="130" width="520" height="24" rx="4" fill="url(#roofRoofGrad)"/>
        <rect x="135" y="134" width="510" height="6" fill="#2DD4BF" opacity="0.6"/>
        
        {/* Small Business Sign Header */}
        <rect x="230" y="105" width="320" height="38" rx="8" fill="#0F766E" stroke="#2DD4BF" strokeWidth="2"/>
        <rect x="234" y="109" width="312" height="30" rx="6" fill="#134E4A"/>
        <text x="390" y="130" fill="#FDE047" fontFamily="system-ui, sans-serif" fontSize="16" fontWeight="900" textAnchor="middle" letterSpacing="1.5">
          LOCAL BUSINESS PLAZA
        </text>

        {/* --- 2nd Floor Windows & Flower Boxes --- */}
        {/* Window 1 */}
        <g transform="translate(180, 180)">
          <rect x="0" y="0" width="70" height="90" rx="35" fill="#0D9488"/>
          <rect x="4" y="4" width="62" height="82" rx="31" fill="url(#windowGlow)"/>
          <line x1="35" y1="4" x2="35" y2="86" stroke="#0F766E" strokeWidth="2.5"/>
          <line x1="4" y1="45" x2="66" y2="45" stroke="#0F766E" strokeWidth="2.5"/>
          {/* Shutters */}
          <rect x="-14" y="10" width="12" height="70" rx="2" fill="#0F766E"/>
          <rect x="72" y="10" width="12" height="70" rx="2" fill="#0F766E"/>
          {/* Flower Box */}
          <rect x="-6" y="82" width="82" height="14" rx="3" fill="#D97706"/>
          <circle cx="10" cy="80" r="6" fill="#F43F5E"/>
          <circle cx="25" cy="78" r="7" fill="#FBBF24"/>
          <circle cx="42" cy="80" r="6" fill="#EC4899"/>
          <circle cx="58" cy="78" r="7" fill="#F43F5E"/>
        </g>

        {/* Window 2 (Center-Left) */}
        <g transform="translate(300, 180)">
          <rect x="0" y="0" width="70" height="90" rx="35" fill="#0D9488"/>
          <rect x="4" y="4" width="62" height="82" rx="31" fill="url(#windowGlow)"/>
          <line x1="35" y1="4" x2="35" y2="86" stroke="#0F766E" strokeWidth="2.5"/>
          <line x1="4" y1="45" x2="66" y2="45" stroke="#0F766E" strokeWidth="2.5"/>
          {/* Shutters */}
          <rect x="-14" y="10" width="12" height="70" rx="2" fill="#0F766E"/>
          <rect x="72" y="10" width="12" height="70" rx="2" fill="#0F766E"/>
          {/* Flower Box */}
          <rect x="-6" y="82" width="82" height="14" rx="3" fill="#D97706"/>
          <circle cx="10" cy="78" r="7" fill="#F43F5E"/>
          <circle cx="28" cy="80" r="6" fill="#A855F7"/>
          <circle cx="45" cy="78" r="7" fill="#FBBF24"/>
          <circle cx="60" cy="80" r="6" fill="#F43F5E"/>
        </g>

        {/* Window 3 (Center-Right) */}
        <g transform="translate(420, 180)">
          <rect x="0" y="0" width="70" height="90" rx="35" fill="#0D9488"/>
          <rect x="4" y="4" width="62" height="82" rx="31" fill="url(#windowGlow)"/>
          <line x1="35" y1="4" x2="35" y2="86" stroke="#0F766E" strokeWidth="2.5"/>
          <line x1="4" y1="45" x2="66" y2="45" stroke="#0F766E" strokeWidth="2.5"/>
          {/* Shutters */}
          <rect x="-14" y="10" width="12" height="70" rx="2" fill="#0F766E"/>
          <rect x="72" y="10" width="12" height="70" rx="2" fill="#0F766E"/>
          {/* Flower Box */}
          <rect x="-6" y="82" width="82" height="14" rx="3" fill="#D97706"/>
          <circle cx="12" cy="80" r="6" fill="#FBBF24"/>
          <circle cx="28" cy="78" r="7" fill="#F43F5E"/>
          <circle cx="46" cy="80" r="6" fill="#38BDF8"/>
          <circle cx="60" cy="78" r="7" fill="#FBBF24"/>
        </g>

        {/* Window 4 (Right) */}
        <g transform="translate(540, 180)">
          <rect x="0" y="0" width="70" height="90" rx="35" fill="#0D9488"/>
          <rect x="4" y="4" width="62" height="82" rx="31" fill="url(#windowGlow)"/>
          <line x1="35" y1="4" x2="35" y2="86" stroke="#0F766E" strokeWidth="2.5"/>
          <line x1="4" y1="45" x2="66" y2="45" stroke="#0F766E" strokeWidth="2.5"/>
          {/* Shutters */}
          <rect x="-14" y="10" width="12" height="70" rx="2" fill="#0F766E"/>
          <rect x="72" y="10" width="12" height="70" rx="2" fill="#0F766E"/>
          {/* Flower Box */}
          <rect x="-6" y="82" width="82" height="14" rx="3" fill="#D97706"/>
          <circle cx="10" cy="78" r="7" fill="#EC4899"/>
          <circle cx="28" cy="80" r="6" fill="#FBBF24"/>
          <circle cx="45" cy="78" r="7" fill="#F43F5E"/>
          <circle cx="62" cy="80" r="6" fill="#A855F7"/>
        </g>

        {/* --- Ground Floor Entrance & Storefront --- */}
        {/* Main Entrance Canopy Awning */}
        <path d="M 320 300 L 460 300 L 475 330 L 305 330 Z" fill="#F97316"/>
        {/* Awning Stripes */}
        <path d="M 340 300 L 365 300 L 360 330 L 335 330 Z" fill="#FEF3C7"/>
        <path d="M 390 300 L 415 300 L 410 330 L 385 330 Z" fill="#FEF3C7"/>
        <path d="M 440 300 L 460 300 L 452 330 L 435 330 Z" fill="#FEF3C7"/>

        {/* Double Glass Doors */}
        <rect x="330" y="330" width="120" height="120" fill="#0F172A"/>
        <rect x="336" y="336" width="52" height="114" fill="#E0F2FE" opacity="0.9"/>
        <rect x="392" y="336" width="52" height="114" fill="#E0F2FE" opacity="0.9"/>
        {/* Door Handles */}
        <rect x="380" y="380" width="4" height="24" rx="2" fill="#D97706"/>
        <rect x="396" y="380" width="4" height="24" rx="2" fill="#D97706"/>
        {/* Welcome Mat */}
        <rect x="330" y="445" width="120" height="8" rx="2" fill="#0F766E"/>

        {/* Large Ground Floor Storefront Windows */}
        {/* Left Storefront */}
        <rect x="170" y="325" width="120" height="110" rx="6" fill="#0F172A" stroke="#78350F" strokeWidth="4"/>
        <rect x="176" y="331" width="108" height="98" rx="3" fill="url(#windowGlow)"/>
        <text x="230" y="380" fill="#92400E" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="800" textAnchor="middle">
          SUITE A & B
        </text>

        {/* Right Storefront */}
        <rect x="490" y="325" width="120" height="110" rx="6" fill="#0F172A" stroke="#78350F" strokeWidth="4"/>
        <rect x="496" y="331" width="108" height="98" rx="3" fill="url(#windowGlow)"/>
        <text x="550" y="380" fill="#92400E" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="800" textAnchor="middle">
          SUITE C & D
        </text>

        {/* Potted Plants by Entrance */}
        <path d="M 300 420 L 320 420 L 316 448 L 304 448 Z" fill="#B45309"/>
        <circle cx="310" cy="410" r="16" fill="#10B981"/>
        <circle cx="310" cy="398" r="12" fill="#34D399"/>

        <path d="M 460 420 L 480 420 L 476 448 L 464 448 Z" fill="#B45309"/>
        <circle cx="470" cy="410" r="16" fill="#10B981"/>
        <circle cx="470" cy="398" r="12" fill="#34D399"/>
      </g>

      {/* ========================================================================= */}
      {/* 3. PAVED SMALL BIZ PARKING LOT WITH PARKING SPACES                        */}
      {/* ========================================================================= */}
      {/* Parking Lot Ground Surface */}
      <path d="M 0 445 L 1200 445 L 1200 675 L 0 675 Z" fill="url(#parkingLotGrad)"/>

      {/* Curb & Sidewalk in Front of Small Business */}
      <rect x="0" y="445" width="1200" height="15" fill="#CBD5E1"/>
      <rect x="0" y="457" width="1200" height="5" fill="#94A3B8"/>

      {/* Bright Yellow Painted Parking Space Lines */}
      <g stroke="#FDE047" strokeWidth="4" opacity="0.85" strokeDasharray="12 0">
        {/* Parking Bay 1 */}
        <line x1="80" y1="465" x2="80" y2="600"/>
        {/* Parking Bay 2 */}
        <line x1="320" y1="465" x2="320" y2="600"/>
        {/* Parking Bay 3 (Where Food Truck is Parked) */}
        <line x1="560" y1="465" x2="560" y2="660"/>
        {/* Parking Bay 4 */}
        <line x1="920" y1="465" x2="920" y2="660"/>
      </g>

      {/* Painted "FOOD TRUCK PARKING" Sign on Asphalt */}
      <g transform="translate(620, 600)" opacity="0.6">
        <rect x="0" y="0" width="240" height="30" rx="4" fill="none" stroke="#FDE047" strokeWidth="2"/>
        <text x="120" y="20" fill="#FDE047" fontFamily="system-ui, sans-serif" fontSize="12" fontWeight="900" textAnchor="middle" letterSpacing="1.5">
          RESERVED FOOD TRUCK SLOT
        </text>
      </g>

      {/* ========================================================================= */}
      {/* 4. FESTOON STRING LIGHTS DROPPED ACROSS PARKING LOT                       */}
      {/* ========================================================================= */}
      <path d="M 140 220 Q 380 270 620 230 Q 860 270 1100 220" fill="none" stroke="#FEF08A" strokeWidth="2" strokeDasharray="2 10"/>
      <g fill="#FDE047" filter="url(#badgeShadow)">
        <circle cx="200" cy="235" r="4.5"/>
        <circle cx="280" cy="248" r="5"/>
        <circle cx="360" cy="254" r="5.5"/>
        <circle cx="440" cy="252" r="5"/>
        <circle cx="520" cy="242" r="4.5"/>
        <circle cx="600" cy="232" r="4.5"/>
        <circle cx="680" cy="242" r="5"/>
        <circle cx="760" cy="252" r="5.5"/>
        <circle cx="840" cy="254" r="5"/>
        <circle cx="920" cy="248" r="4.5"/>
        <circle cx="1000" cy="235" r="4"/>
      </g>

      {/* ========================================================================= */}
      {/* 5. COLORFUL CARTOON FOOD TRUCK IN THE PARKING LOT                         */}
      {/* ========================================================================= */}
      <g filter="url(#warmSoftShadow)" transform="translate(580, 390)">
        {/* Truck Shadow on Asphalt */}
        <ellipse cx="160" cy="180" rx="160" ry="18" fill="#0F172A" opacity="0.45"/>

        {/* Main Truck Body */}
        {/* Cab & Rear Container */}
        <path d="M 20 40 L 230 40 Q 260 40 275 70 L 295 115 Q 305 135 305 155 L 20 155 Q 10 155 10 140 L 10 55 Q 10 40 20 40 Z" fill="url(#truckOrangeGrad)"/>

        {/* Bottom Trim (Teal Accent) */}
        <path d="M 10 135 L 302 135 L 305 155 L 10 155 Z" fill="url(#truckTealGrad)"/>

        {/* Truck Front Windshield */}
        <path d="M 235 52 L 268 52 L 285 95 L 235 95 Z" fill="#0F172A" stroke="#2DD4BF" strokeWidth="2"/>
        <path d="M 240 56 L 263 56 L 278 90 L 240 90 Z" fill="#E0F2FE" opacity="0.9"/>
        {/* Driver Silhouette */}
        <circle cx="255" cy="74" r="8" fill="#1E293B"/>

        {/* Front Bumper & Headlight */}
        <rect x="295" y="130" width="18" height="22" rx="4" fill="#CBD5E1" stroke="#475569" strokeWidth="1.5"/>
        <circle cx="300" cy="120" r="7" fill="#FDE047" stroke="#EA580C" strokeWidth="2"/>

        {/* Roof Awning / Banner Striping */}
        <path d="M 15 40 L 225 40 L 232 62 L 8 62 Z" fill="#14B8A6"/>
        <path d="M 35 40 L 55 40 L 48 62 L 28 62 Z" fill="#FEF3C7"/>
        <path d="M 75 40 L 95 40 L 88 62 L 68 62 Z" fill="#FEF3C7"/>
        <path d="M 115 40 L 135 40 L 128 62 L 108 62 Z" fill="#FEF3C7"/>
        <path d="M 155 40 L 175 40 L 168 62 L 148 62 Z" fill="#FEF3C7"/>
        <path d="M 195 40 L 215 40 L 208 62 L 188 62 Z" fill="#FEF3C7"/>

        {/* Order Window Area */}
        <rect x="30" y="70" width="165" height="58" rx="4" fill="#0F172A"/>
        {/* Interior Glow of Truck Kitchen */}
        <rect x="34" y="74" width="157" height="50" rx="2" fill="url(#windowGlow)"/>
        
        {/* Chef Inside Handing Food */}
        <circle cx="80" cy="92" r="10" fill="#FDBA74"/>
        <path d="M 72 82 Q 80 72 88 82 Z" fill="#FFFFFF"/> {/* Chef Hat */}
        <rect x="70" y="102" width="20" height="20" fill="#FFFFFF"/>
        <rect x="100" y="98" width="18" height="12" rx="2" fill="#EF4444"/> {/* Lunch Box */}

        {/* Customer Counter Shelf */}
        <rect x="24" y="125" width="177" height="8" rx="2" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1"/>

        {/* Food Truck Brand Sign */}
        <rect x="40" y="138" width="145" height="16" rx="4" fill="#0F766E"/>
        <text x="112" y="150" fill="#FDE047" fontFamily="system-ui, sans-serif" fontSize="10" fontWeight="900" textAnchor="middle" letterSpacing="1">
          LOCAL BITES & TACOS
        </text>

        {/* Big Cartoon Wheels */}
        <g filter="url(#warmSoftShadow)">
          {/* Back Wheel */}
          <circle cx="70" cy="158" r="22" fill="#1E293B"/>
          <circle cx="70" cy="158" r="13" fill="#94A3B8"/>
          <circle cx="70" cy="158" r="6" fill="#F8FAFC"/>

          {/* Front Wheel */}
          <circle cx="235" cy="158" r="22" fill="#1E293B"/>
          <circle cx="235" cy="158" r="13" fill="#94A3B8"/>
          <circle cx="235" cy="158" r="6" fill="#F8FAFC"/>
        </g>
      </g>

      {/* A-Frame Chalkboard Menu Sign in Parking Lot */}
      <g transform="translate(520, 510)" filter="url(#warmSoftShadow)">
        <polygon points="12,0 32,0 40,55 4,55" fill="#78350F"/>
        <rect x="8" y="6" width="28" height="42" rx="2" fill="#0F172A" stroke="#FDE047" strokeWidth="1.5"/>
        <line x1="12" y1="14" x2="32" y2="14" stroke="#FDE047" strokeWidth="2"/>
        <line x1="12" y1="22" x2="28" y2="22" stroke="#FFFFFF" strokeWidth="1.5"/>
        <line x1="12" y1="28" x2="30" y2="28" stroke="#38BDF8" strokeWidth="1.5"/>
        <line x1="12" y1="34" x2="24" y2="34" stroke="#4ADE80" strokeWidth="1.5"/>
      </g>

      {/* ========================================================================= */}
      {/* 6. OUTDOOR PICNIC DINING AREA & HAPPY SMALL BIZ EMPLOYEES                 */}
      {/* ========================================================================= */}
      <g filter="url(#warmSoftShadow)" transform="translate(930, 480)">
        {/* Shadow under Table & Bench */}
        <ellipse cx="100" cy="100" rx="90" ry="12" fill="#0F172A" opacity="0.3"/>

        {/* Umbrella */}
        <path d="M 40 10 Q 100 -30 160 10 Z" fill="#EF4444"/>
        <path d="M 70 0 Q 100 -30 130 0 Z" fill="#FFFFFF"/>
        <line x1="100" y1="0" x2="100" y2="90" stroke="#78350F" strokeWidth="4"/>

        {/* Wooden Picnic Table */}
        <rect x="40" y="65" width="120" height="10" rx="2" fill="#B45309"/>
        <line x1="55" y1="75" x2="45" y2="95" stroke="#78350F" strokeWidth="4"/>
        <line x1="145" y1="75" x2="155" y2="95" stroke="#78350F" strokeWidth="4"/>

        {/* Bench Seats */}
        <rect x="25" y="80" width="150" height="6" rx="1" fill="#92400E"/>

        {/* Small Biz Employee 1 (Left - Blue Shirt, Smiling) */}
        <g transform="translate(45, 25)">
          <circle cx="15" cy="12" r="9" fill="#FDBA74"/>
          <path d="M 8 7 Q 15 0 22 7 Z" fill="#78350F"/> {/* Hair */}
          <rect x="7" y="21" width="16" height="22" rx="3" fill="#0284C7"/> {/* Blue shirt */}
          <rect x="10" y="43" width="10" height="20" fill="#1E293B"/>
        </g>

        {/* Small Biz Employee 2 (Right - Pink Top, Waving) */}
        <g transform="translate(125, 25)">
          <circle cx="15" cy="12" r="9" fill="#FDBA74"/>
          <path d="M 6 5 Q 15 -2 24 5 Z" fill="#D97706"/> {/* Hair */}
          <rect x="7" y="21" width="16" height="22" rx="3" fill="#EC4899"/> {/* Pink top */}
          <rect x="10" y="43" width="10" height="20" fill="#334155"/>
        </g>

        {/* Lunch Items on Table */}
        <rect x="85" y="58" width="12" height="7" fill="#FDE047"/>
        <circle cx="108" cy="60" r="4" fill="#38BDF8"/>
      </g>

      {/* ========================================================================= */}
      {/* 7. BADGES & CAPTIONS FOR SMALL BUSINESS PROPERTY HOSTING                  */}
      {/* ========================================================================= */}
      {/* Top Main Feature Badge */}
      <g filter="url(#badgeShadow)" transform="translate(30, 30)">
        <rect x="0" y="0" width="310" height="42" rx="21" fill="#0F766E" stroke="#2DD4BF" strokeWidth="2"/>
        <circle cx="22" cy="21" r="14" fill="#FDE047"/>
        {/* Building Icon inside Badge */}
        <path d="M 16 26 L 16 16 L 28 16 L 28 26 Z M 19 18 L 21 18 L 21 20 L 19 20 Z M 23 18 L 25 18 L 25 20 L 23 20 Z" fill="#0F766E"/>
        <text x="48" y="26" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="900" letterSpacing="0.5">
          SMALL BIZ & PROPERTY HOSTING
        </text>
      </g>

      {/* Bottom Global Banner Pill */}
      <g filter="url(#badgeShadow)" transform="translate(280, 615)">
        <rect x="0" y="0" width="640" height="44" rx="22" fill="#0F172A" opacity="0.95" stroke="#FDE047" strokeWidth="2"/>
        <text x="320" y="27" fill="#FDE047" fontFamily="system-ui, sans-serif" fontSize="14" fontWeight="900" textAnchor="middle" letterSpacing="1">
          ★ RECURRING FOOD TRUCK LUNCHES FOR SMALL BUSINESSES & COMMERCIAL PARKS ★
        </text>
      </g>
    </svg>
  );
};

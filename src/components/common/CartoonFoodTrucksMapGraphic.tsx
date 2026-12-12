import React from 'react';

/**
 * CartoonFoodTrucksMapGraphic
 * 
 * First-class native SVG graphic illustrating colorful cartoon food trucks
 * situated across a vibrant community street map, complete with cartoon foodies
 * eating tacos, burgers, and ice cream, road networks, GPS routes, 3D pins, and landmarks.
 * 
 * Rendered natively in React to guarantee zero network latency, zero broken image fallbacks,
 * perfect crispness on Retina/HiDPI screens, and 100% reliable display in all webview sandboxes.
 */
export function CartoonFoodTrucksMapGraphic({ 
  className = "w-full h-full object-cover",
  aspectRatio = "xMidYMid slice" 
}: { 
  className?: string;
  aspectRatio?: string;
}) {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox="0 0 1200 675" 
      preserveAspectRatio={aspectRatio}
      className={className}
      aria-label="Cartoon food trucks on a vibrant map with happy cartoon foodies eating from mobile kitchens"
      role="img"
    >
      <defs>
        {/* Sky Gradient */}
        <linearGradient id="cfSkyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8"/>
          <stop offset="60%" stopColor="#7dd3fc"/>
          <stop offset="100%" stopColor="#bae6fd"/>
        </linearGradient>

        {/* Map Ground Park Gradient */}
        <linearGradient id="cfGroundGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#86efac"/>
          <stop offset="50%" stopColor="#4ade80"/>
          <stop offset="100%" stopColor="#22c55e"/>
        </linearGradient>

        {/* Truck 1: Taco Truck (Tangerine / Orange) */}
        <linearGradient id="cfTacoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fb923c"/>
          <stop offset="100%" stopColor="#ea580c"/>
        </linearGradient>

        {/* Truck 2: Smash Burger Truck (Cherry Red) */}
        <linearGradient id="cfBurgerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f87171"/>
          <stop offset="100%" stopColor="#b91c1c"/>
        </linearGradient>

        {/* Truck 3: Sweet Drops Ice Cream Truck (Pastel Pink / Violet) */}
        <linearGradient id="cfIceCreamGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f472b6"/>
          <stop offset="100%" stopColor="#a855f7"/>
        </linearGradient>

        {/* Map Location Pins Gradients */}
        <linearGradient id="cfPinRedGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ef4444"/>
          <stop offset="100%" stopColor="#991b1b"/>
        </linearGradient>

        <linearGradient id="cfPinGoldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fbbf24"/>
          <stop offset="100%" stopColor="#d97706"/>
        </linearGradient>

        <linearGradient id="cfPinTealGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#2dd4bf"/>
          <stop offset="100%" stopColor="#0f766e"/>
        </linearGradient>

        {/* Soft Drop Shadows */}
        <filter id="cfShadow" x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#0f172a" floodOpacity="0.25"/>
        </filter>
        <filter id="cfSoftGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" result="blur"/>
          <feComposite in="SourceGraphic" in2="blur" operator="over"/>
        </filter>
      </defs>

      {/* 1. SKY & SUNNY HORIZON */}
      <rect x="0" y="0" width="1200" height="260" fill="url(#cfSkyGrad)"/>
      <circle cx="1020" cy="110" r="70" fill="#fef08a" opacity="0.8"/>
      <circle cx="1020" cy="110" r="50" fill="#fde047"/>

      {/* Fluffy Cartoon Clouds */}
      <g fill="#ffffff" opacity="0.92">
        <path d="M 160 90 q 25 -30 50 0 q 25 -15 45 10 q 15 25 -15 35 h -80 q -25 -20 0 -45 z"/>
        <path d="M 520 70 q 30 -35 60 0 q 30 -20 50 15 q 20 30 -15 40 h -95 q -30 -25 0 -55 z"/>
        <path d="M 820 85 q 20 -25 45 0 q 20 -15 40 10 q 15 20 -10 30 h -75 q -20 -18 0 -40 z"/>
      </g>

      {/* City Skyline Silhouette */}
      <g fill="#93c5fd" opacity="0.55">
        <rect x="80" y="160" width="60" height="100" rx="4"/>
        <rect x="150" y="130" width="70" height="130" rx="4"/>
        <rect x="230" y="170" width="50" height="90" rx="4"/>
        <rect x="420" y="140" width="80" height="120" rx="6"/>
        <rect x="510" y="110" width="65" height="150" rx="6"/>
        <polygon points="542,80 525,110 560,110"/>
        <rect x="585" y="150" width="75" height="110" rx="4"/>
        <rect x="740" y="135" width="70" height="125" rx="4"/>
        <rect x="820" y="155" width="90" height="105" rx="4"/>
        <rect x="920" y="125" width="65" height="135" rx="4"/>
      </g>

      {/* 2. THE MAP GROUND (Vibrant Rolling Park Green) */}
      <path d="M 0 250 Q 300 230 600 245 T 1200 235 L 1200 675 L 0 675 Z" fill="url(#cfGroundGrad)"/>

      {/* Topographic Contour Curves on Map */}
      <path d="M -50 360 C 250 300, 450 420, 800 330 C 1000 280, 1150 360, 1250 320" fill="none" stroke="#6ee7b7" strokeWidth="4" strokeDasharray="10 8" opacity="0.6"/>
      <path d="M -50 510 C 300 460, 600 580, 950 490 C 1100 450, 1200 520, 1250 500" fill="none" stroke="#6ee7b7" strokeWidth="4" strokeDasharray="10 8" opacity="0.6"/>

      {/* 3. WINDING BOULEVARD & MAP ROADS */}
      {/* Asphalt Surface */}
      <path d="M -20 490 C 280 470, 360 320, 700 360 C 950 390, 1020 540, 1220 510" fill="none" stroke="#334155" strokeWidth="120" strokeLinecap="round"/>
      <path d="M -20 490 C 280 470, 360 320, 700 360 C 950 390, 1020 540, 1220 510" fill="none" stroke="#475569" strokeWidth="110" strokeLinecap="round"/>
      {/* Dashed Center Yellow Line */}
      <path d="M -20 490 C 280 470, 360 320, 700 360 C 950 390, 1020 540, 1220 510" fill="none" stroke="#facc15" strokeWidth="5" strokeDasharray="24 18"/>

      {/* Crosswalk Zebra Crossing */}
      <g stroke="#ffffff" strokeWidth="6" strokeLinecap="round">
        <line x1="560" y1="310" x2="575" y2="360"/>
        <line x1="575" y1="313" x2="590" y2="363"/>
        <line x1="590" y1="316" x2="605" y2="366"/>
        <line x1="605" y1="319" x2="620" y2="369"/>
        <line x1="620" y1="322" x2="635" y2="372"/>
      </g>

      {/* GPS Navigator Route Trail (Glowing Cyan) */}
      <path d="M 120 440 C 320 410, 420 300, 760 330 C 880 340, 960 410, 1020 420" fill="none" stroke="#38bdf8" strokeWidth="7" strokeDasharray="14 10" filter="url(#cfSoftGlow)"/>
      <circle cx="1020" cy="420" r="14" fill="#0284c7" opacity="0.3"/>
      <circle cx="1020" cy="420" r="8" fill="#38bdf8"/>
      <circle cx="1020" cy="420" r="4" fill="#ffffff"/>

      {/* Park Trees */}
      <g>
        <rect x="70" y="320" width="12" height="25" fill="#78350f" rx="3"/>
        <circle cx="76" cy="310" r="26" fill="#15803d"/>
        <circle cx="76" cy="305" r="20" fill="#22c55e"/>

        <rect x="420" y="240" width="10" height="22" fill="#78350f" rx="2"/>
        <circle cx="425" cy="230" r="22" fill="#16a34a"/>
        <circle cx="425" cy="225" r="17" fill="#4ade80"/>

        <rect x="1110" y="330" width="14" height="30" fill="#78350f" rx="3"/>
        <circle cx="1117" cy="315" r="30" fill="#15803d"/>
        <circle cx="1117" cy="308" r="24" fill="#22c55e"/>

        <rect x="820" y="235" width="10" height="20" fill="#78350f" rx="2"/>
        <circle cx="825" cy="225" r="20" fill="#15803d"/>
        <circle cx="825" cy="220" r="15" fill="#4ade80"/>
      </g>

      {/* 4. CARTOON FOOD TRUCK 1: TACO ROLLER (Orange) */}
      <g transform="translate(140, 360)" filter="url(#cfShadow)">
        <ellipse cx="110" cy="140" rx="110" ry="16" fill="#0f172a" opacity="0.25"/>
        <rect x="20" y="30" width="180" height="95" rx="16" fill="url(#cfTacoGrad)"/>
        <path d="M 180 50 L 225 75 L 225 125 L 180 125 Z" fill="#ea580c"/>
        <path d="M 180 55 L 210 75 L 180 75 Z" fill="#bae6fd"/>

        {/* Window & Striped Awning */}
        <rect x="40" y="50" width="100" height="50" rx="6" fill="#1e293b"/>
        <rect x="44" y="54" width="92" height="42" rx="4" fill="#f8fafc"/>
        <path d="M 35 48 L 145 48 L 155 60 L 25 60 Z" fill="#ef4444"/>
        <path d="M 45 48 L 65 48 L 62 60 L 42 60 Z" fill="#ffffff"/>
        <path d="M 85 48 L 105 48 L 102 60 L 82 60 Z" fill="#ffffff"/>
        <path d="M 125 48 L 145 48 L 142 60 L 122 60 Z" fill="#ffffff"/>

        {/* Smiling Chef Inside Window */}
        <circle cx="88" cy="74" r="14" fill="#fed7aa"/>
        <circle cx="84" cy="73" r="2" fill="#0f172a"/>
        <circle cx="92" cy="73" r="2" fill="#0f172a"/>
        <path d="M 84 79 Q 88 83 92 79" stroke="#ea580c" strokeWidth="2" fill="none"/>
        <path d="M 76 64 C 76 56, 84 52, 88 52 C 92 52, 100 56, 100 64 Z" fill="#ffffff"/>
        <rect x="78" y="62" width="20" height="4" fill="#ffffff"/>

        {/* Giant 3D Taco on Roof with Cute Face */}
        <g transform="translate(70, -10)">
          <path d="M 0 35 C 10 5, 70 5, 80 35 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="4"/>
          <circle cx="20" cy="30" r="7" fill="#22c55e"/>
          <circle cx="35" cy="27" r="7" fill="#ef4444"/>
          <circle cx="50" cy="28" r="8" fill="#78350f"/>
          <circle cx="65" cy="31" r="7" fill="#22c55e"/>
          <circle cx="34" cy="18" r="2.5" fill="#78350f"/>
          <circle cx="46" cy="18" r="2.5" fill="#78350f"/>
          <path d="M 36 22 Q 40 26 44 22" stroke="#78350f" strokeWidth="2" fill="none"/>
        </g>

        {/* Wheels */}
        <circle cx="60" cy="125" r="20" fill="#1e293b"/>
        <circle cx="60" cy="125" r="10" fill="#94a3b8"/>
        <circle cx="180" cy="125" r="20" fill="#1e293b"/>
        <circle cx="180" cy="125" r="10" fill="#94a3b8"/>

        <text x="50" y="112" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="11" fill="#ffffff" letterSpacing="1">TACO ROLLER</text>
      </g>

      {/* 5. CARTOON FOOD TRUCK 2: SMASH BURGER TRUCK (Red) */}
      <g transform="translate(680, 220)" filter="url(#cfShadow)">
        <ellipse cx="120" cy="140" rx="115" ry="16" fill="#0f172a" opacity="0.25"/>
        <rect x="25" y="30" width="185" height="95" rx="16" fill="url(#cfBurgerGrad)"/>
        <path d="M 25 50 L -15 75 L -15 125 L 25 125 Z" fill="#991b1b"/>
        <path d="M 25 55 L -3 75 L 25 75 Z" fill="#bae6fd"/>

        <rect x="65" y="50" width="105" height="50" rx="6" fill="#1e293b"/>
        <rect x="69" y="54" width="97" height="42" rx="4" fill="#fef08a"/>
        <path d="M 60 48 L 175 48 L 185 60 L 50 60 Z" fill="#f59e0b"/>
        <path d="M 70 48 L 90 48 L 87 60 L 67 60 Z" fill="#ffffff"/>
        <path d="M 110 48 L 130 48 L 127 60 L 107 60 Z" fill="#ffffff"/>
        <path d="M 150 48 L 170 48 L 167 60 L 147 60 Z" fill="#ffffff"/>

        {/* Giant Burger on Roof */}
        <g transform="translate(85, -12)">
          <path d="M 0 25 C 0 5, 70 5, 70 25 Z" fill="#d97706" stroke="#b45309" strokeWidth="2"/>
          <ellipse cx="25" cy="15" rx="2" ry="1" fill="#fef08a"/>
          <ellipse cx="40" cy="12" rx="2" ry="1" fill="#fef08a"/>
          <ellipse cx="50" cy="18" rx="2" ry="1" fill="#fef08a"/>
          <polygon points="10,25 25,32 35,25 50,33 65,25 60,28 0,28" fill="#facc15"/>
          <rect x="2" y="27" width="66" height="8" rx="3" fill="#78350f"/>
          <path d="M 0 35 Q 10 32 20 35 Q 30 32 40 35 Q 50 32 60 35 Q 70 32 72 35" stroke="#22c55e" strokeWidth="4" fill="none"/>
          <rect x="5" y="37" width="60" height="7" rx="3" fill="#d97706"/>
        </g>

        {/* Wheels */}
        <circle cx="50" cy="125" r="20" fill="#1e293b"/>
        <circle cx="50" cy="125" r="10" fill="#cbd5e1"/>
        <circle cx="170" cy="125" r="20" fill="#1e293b"/>
        <circle cx="170" cy="125" r="10" fill="#cbd5e1"/>

        <text x="80" y="112" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="11" fill="#ffffff" letterSpacing="1">SMASH &amp; CO.</text>
      </g>

      {/* 6. CARTOON FOOD TRUCK 3: SWEET DROPS ICE CREAM (Pink) */}
      <g transform="translate(860, 420)" filter="url(#cfShadow)">
        <ellipse cx="100" cy="120" rx="95" ry="14" fill="#0f172a" opacity="0.25"/>
        <rect x="20" y="25" width="160" height="80" rx="14" fill="url(#cfIceCreamGrad)"/>
        <path d="M 180 40 L 210 60 L 210 105 L 180 105 Z" fill="#9333ea"/>
        <path d="M 180 45 L 200 60 L 180 60 Z" fill="#e0f2fe"/>
        <rect x="40" y="40" width="85" height="40" rx="6" fill="#ffffff"/>

        {/* Ice Cream Soft Serve Topper */}
        <g transform="translate(80, -18)">
          <polygon points="15,40 25,60 35,40" fill="#d97706"/>
          <ellipse cx="25" cy="36" rx="14" ry="7" fill="#fbcfe8"/>
          <ellipse cx="25" cy="30" rx="11" ry="6" fill="#f472b6"/>
          <ellipse cx="25" cy="24" rx="8" ry="5" fill="#fbcfe8"/>
          <circle cx="25" cy="18" r="4" fill="#ef4444"/>
        </g>

        <circle cx="55" cy="105" r="16" fill="#1e293b"/>
        <circle cx="55" cy="105" r="8" fill="#f472b6"/>
        <circle cx="155" cy="105" r="16" fill="#1e293b"/>
        <circle cx="155" cy="105" r="8" fill="#f472b6"/>

        <text x="45" y="94" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="10" fill="#ffffff" letterSpacing="1">SWEET DROPS</text>
      </g>

      {/* 7. CARTOON FOODIES EATING FROM FOOD TRUCKS */}

      {/* FOODIE 1: Boy eating giant taco with thumbs up */}
      <g transform="translate(370, 440)" filter="url(#cfShadow)">
        <ellipse cx="30" cy="115" rx="24" ry="7" fill="#0f172a" opacity="0.25"/>
        <rect x="18" y="45" width="26" height="45" rx="8" fill="#0284c7"/>
        <rect x="20" y="85" width="9" height="28" rx="4" fill="#1e3a8a"/>
        <rect x="31" y="85" width="9" height="28" rx="4" fill="#1e3a8a"/>
        <ellipse cx="23" cy="113" rx="8" ry="4" fill="#ef4444"/>
        <ellipse cx="36" cy="113" rx="8" ry="4" fill="#ef4444"/>

        {/* Head with joyful face */}
        <circle cx="31" cy="28" r="16" fill="#fed7aa"/>
        <path d="M 16 26 Q 31 10 46 24 Q 40 12 28 14 Z" fill="#78350f"/>
        <circle cx="27" cy="28" r="2" fill="#0f172a"/>
        <circle cx="35" cy="28" r="2" fill="#0f172a"/>
        <path d="M 27 34 Q 31 39 35 34" stroke="#ea580c" strokeWidth="2.5" fill="#ffffff"/>
        <circle cx="23" cy="32" r="3" fill="#fca5a5" opacity="0.6"/>
        <circle cx="39" cy="32" r="3" fill="#fca5a5" opacity="0.6"/>

        {/* Hand holding delicious taco */}
        <path d="M 40 50 Q 55 45 60 55" stroke="#fed7aa" strokeWidth="6" strokeLinecap="round" fill="none"/>
        <g transform="translate(56, 44)">
          <path d="M 0 16 C 4 2, 24 2, 28 16 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="1.5"/>
          <circle cx="8" cy="14" r="3" fill="#22c55e"/>
          <circle cx="16" cy="12" r="3" fill="#ef4444"/>
          <circle cx="22" cy="13" r="3" fill="#78350f"/>
        </g>

        {/* YUM Speech Bubble */}
        <g transform="translate(42, -5)">
          <rect x="0" y="0" width="52" height="24" rx="10" fill="#ffffff" filter="url(#cfShadow)"/>
          <polygon points="12,24 16,30 20,24" fill="#ffffff"/>
          <text x="7" y="16" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="11" fill="#ea580c">YUM! ❤️</text>
        </g>
      </g>

      {/* FOODIE 2: Girl eating tasty burger with sunglasses */}
      <g transform="translate(490, 360)" filter="url(#cfShadow)">
        <ellipse cx="25" cy="105" rx="22" ry="6" fill="#0f172a" opacity="0.25"/>
        <path d="M 18 42 L 34 42 L 40 75 L 12 75 Z" fill="#f59e0b"/>
        <rect x="18" y="75" width="6" height="26" rx="3" fill="#fed7aa"/>
        <rect x="28" y="75" width="6" height="26" rx="3" fill="#fed7aa"/>
        <ellipse cx="20" cy="103" rx="6" ry="3" fill="#ffffff"/>
        <ellipse cx="32" cy="103" rx="6" ry="3" fill="#ffffff"/>

        <circle cx="26" cy="25" r="14" fill="#fed7aa"/>
        <circle cx="36" cy="18" r="8" fill="#1e293b"/>
        <path d="M 14 24 Q 26 12 38 22" fill="#1e293b"/>
        <rect x="18" y="22" width="7" height="6" rx="2" fill="#0f172a"/>
        <rect x="27" y="22" width="7" height="6" rx="2" fill="#0f172a"/>
        <line x1="25" y1="24" x2="27" y2="24" stroke="#0f172a" strokeWidth="2"/>
        <path d="M 22 32 Q 26 36 30 32" stroke="#e11d48" strokeWidth="2" fill="none"/>

        {/* Hand holding juicy burger */}
        <g transform="translate(16, 46)">
          <path d="M 0 8 C 0 0, 20 0, 20 8 Z" fill="#d97706"/>
          <rect x="1" y="9" width="18" height="3" fill="#78350f"/>
          <rect x="2" y="12" width="16" height="3" fill="#d97706"/>
        </g>
      </g>

      {/* FOODIE 3 & 4: PICNIC TABLE WITH TWO FOODIES EATING */}
      <g transform="translate(560, 470)" filter="url(#cfShadow)">
        <ellipse cx="80" cy="110" rx="75" ry="14" fill="#0f172a" opacity="0.25"/>

        {/* Picnic Table & Bench */}
        <rect x="20" y="80" width="120" height="12" rx="4" fill="#b45309"/>
        <rect x="30" y="55" width="100" height="15" rx="5" fill="#d97706"/>
        <line x1="45" y1="70" x2="40" y2="105" stroke="#78350f" strokeWidth="6" strokeLinecap="round"/>
        <line x1="115" y1="70" x2="120" y2="105" stroke="#78350f" strokeWidth="6" strokeLinecap="round"/>

        {/* Food plates on table */}
        <circle cx="65" cy="52" r="7" fill="#ffffff"/>
        <circle cx="65" cy="52" r="5" fill="#f97316"/>
        <circle cx="85" cy="52" r="7" fill="#ffffff"/>
        <circle cx="85" cy="52" r="4" fill="#22c55e"/>
        <rect x="100" y="42" width="7" height="12" rx="2" fill="#ef4444"/>
        <line x1="104" y1="42" x2="106" y2="36" stroke="#ffffff" strokeWidth="2"/>

        {/* Striped Patio Umbrella */}
        <line x1="80" y1="55" x2="80" y2="-40" stroke="#475569" strokeWidth="5"/>
        <path d="M 20 -40 C 20 -90, 140 -90, 140 -40 Z" fill="#facc15"/>
        <path d="M 50 -40 C 50 -85, 110 -85, 110 -40 Z" fill="#ef4444"/>
        <path d="M 70 -40 C 70 -88, 90 -88, 90 -40 Z" fill="#ffffff"/>

        {/* Seated Foodies */}
        <g transform="translate(0, 30)">
          <circle cx="28" cy="12" r="10" fill="#fed7aa"/>
          <circle cx="26" cy="11" r="1.5" fill="#0f172a"/>
          <circle cx="30" cy="11" r="1.5" fill="#0f172a"/>
          <path d="M 26 16 Q 28 19 30 16" stroke="#0f172a" strokeWidth="1.5" fill="none"/>
          <rect x="22" y="22" width="14" height="22" rx="4" fill="#16a34a"/>
        </g>
        <g transform="translate(110, 30)">
          <circle cx="28" cy="12" r="10" fill="#fed7aa"/>
          <circle cx="26" cy="11" r="1.5" fill="#0f172a"/>
          <circle cx="30" cy="11" r="1.5" fill="#0f172a"/>
          <path d="M 26 16 Q 28 19 30 16" stroke="#0f172a" strokeWidth="1.5" fill="none"/>
          <rect x="22" y="22" width="14" height="22" rx="4" fill="#a855f7"/>
        </g>
      </g>

      {/* 8. 3D MAP LOCATION PINS */}
      {/* Pin 1: Over Taco Truck */}
      <g transform="translate(230, 240)" filter="url(#cfShadow)">
        <path d="M 30 75 C 30 75, 60 40, 60 25 C 60 11, 46 0, 30 0 C 14 0, 0 11, 0 25 C 0 40, 30 75, 30 75 Z" fill="url(#cfPinRedGrad)"/>
        <circle cx="30" cy="25" r="14" fill="#ffffff"/>
        <path d="M 26 17 L 26 31 M 24 17 L 24 23 M 28 17 L 28 23" stroke="#ef4444" strokeWidth="1.8" strokeLinecap="round"/>
        <path d="M 34 17 C 36 21, 36 26, 34 31" stroke="#ef4444" strokeWidth="1.8" strokeLinecap="round" fill="none"/>
      </g>

      {/* Pin 2: Over Burger Truck */}
      <g transform="translate(790, 130)" filter="url(#cfShadow)">
        <path d="M 30 75 C 30 75, 60 40, 60 25 C 60 11, 46 0, 30 0 C 14 0, 0 11, 0 25 C 0 40, 30 75, 30 75 Z" fill="url(#cfPinGoldGrad)"/>
        <circle cx="30" cy="25" r="14" fill="#ffffff"/>
        <polygon points="30,17 33,23 39,24 35,28 36,34 30,31 24,34 25,28 21,24 27,23" fill="#f59e0b"/>
      </g>

      {/* Pin 3: Over Ice Cream Truck */}
      <g transform="translate(970, 320)" filter="url(#cfShadow)">
        <path d="M 25 62 C 25 62, 50 33, 50 20 C 50 9, 39 0, 25 0 C 11 0, 0 9, 0 20 C 0 33, 25 62, 25 62 Z" fill="url(#cfPinTealGrad)"/>
        <circle cx="25" cy="20" r="11" fill="#ffffff"/>
        <circle cx="25" cy="20" r="5" fill="#0f766e"/>
      </g>

      {/* 9. COMPASS ROSE & BOTTOM BADGE */}
      <g transform="translate(70, 570)" opacity="0.88">
        <circle cx="30" cy="30" r="28" fill="#ffffff" filter="url(#cfShadow)"/>
        <circle cx="30" cy="30" r="24" fill="none" stroke="#e2e8f0" strokeWidth="2"/>
        <polygon points="30,8 35,30 30,26 25,30" fill="#ef4444"/>
        <polygon points="30,52 35,30 30,34 25,30" fill="#64748b"/>
        <polygon points="52,30 30,35 34,30 30,25" fill="#94a3b8"/>
        <polygon points="8,30 30,35 26,30 30,25" fill="#94a3b8"/>
        <circle cx="30" cy="30" r="3" fill="#1e293b"/>
        <text x="27" y="6" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="7" fill="#ef4444">N</text>
      </g>

      <g transform="translate(480, 620)">
        <rect x="0" y="0" width="240" height="34" rx="17" fill="#0f172a" opacity="0.9" filter="url(#cfShadow)"/>
        <circle cx="22" cy="17" r="7" fill="#22c55e"/>
        <circle cx="22" cy="17" r="3" fill="#ffffff"/>
        <text x="36" y="22" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="12" fill="#ffffff" letterSpacing="0.5">LIVE STREET FOOD MAP</text>
      </g>
    </svg>
  );
}

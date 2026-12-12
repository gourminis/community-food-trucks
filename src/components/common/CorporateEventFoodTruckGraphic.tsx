import React from 'react';

/**
 * High-definition vector graphic depicting a corporate campus outdoor catered event
 * with a stylish food truck, modern office skyscrapers, colleagues dining, and celebratory string lights.
 */
export const CorporateEventFoodTruckGraphic: React.FC<{ className?: string }> = ({ 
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
        {/* Sky & Background Gradients */}
        <linearGradient id="cSkyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#0284C7"/>
          <stop offset="45%" stopColor="#38BDF8"/>
          <stop offset="80%" stopColor="#FBBF24"/>
          <stop offset="100%" stopColor="#F97316"/>
        </linearGradient>

        <radialGradient id="cHorizonGlow" cx="60%" cy="80%" r="65%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.65"/>
          <stop offset="45%" stopColor="#FB923C" stopOpacity="0.35"/>
          <stop offset="100%" stopColor="#0284C7" stopOpacity="0"/>
        </radialGradient>

        <linearGradient id="cTower1" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0369A1"/>
          <stop offset="35%" stopColor="#0EA5E9"/>
          <stop offset="70%" stopColor="#38BDF8"/>
          <stop offset="100%" stopColor="#0284C7"/>
        </linearGradient>

        <linearGradient id="cTower2" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0284C7"/>
          <stop offset="50%" stopColor="#7DD3FC"/>
          <stop offset="100%" stopColor="#0369A1"/>
        </linearGradient>

        <linearGradient id="cTower3" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1D4ED8"/>
          <stop offset="50%" stopColor="#60A5FA"/>
          <stop offset="100%" stopColor="#2563EB"/>
        </linearGradient>

        <linearGradient id="cPlaza" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#64748B"/>
          <stop offset="40%" stopColor="#475569"/>
          <stop offset="100%" stopColor="#334155"/>
        </linearGradient>

        <linearGradient id="cTruckBody" x1="0%" y1="0%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#EA580C"/>
          <stop offset="60%" stopColor="#C2410C"/>
          <stop offset="100%" stopColor="#9A3412"/>
        </linearGradient>

        <linearGradient id="cAwning" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#F97316"/>
          <stop offset="100%" stopColor="#FDBA74"/>
        </linearGradient>

        <filter id="cSubtleShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#000000" floodOpacity="0.45"/>
        </filter>
      </defs>

      {/* SKY & HORIZON */}
      <rect width="1200" height="675" fill="url(#cSkyGrad)"/>
      <rect width="1200" height="675" fill="url(#cHorizonGlow)"/>

      {/* DISTANT CORPORATE BUILDINGS */}
      <g opacity="0.45">
        <rect x="60" y="80" width="110" height="420" fill="#0B132B" rx="4"/>
        <rect x="190" y="50" width="130" height="450" fill="#1C2541" rx="4"/>
        <rect x="340" y="110" width="90" height="390" fill="#0B132B" rx="4"/>
        <rect x="850" y="70" width="140" height="430" fill="#1C2541" rx="4"/>
        <rect x="1010" y="90" width="120" height="410" fill="#0B132B" rx="4"/>
      </g>

      {/* LEFT MODERN GLASS HEADQUARTERS TOWER */}
      <g filter="url(#cSubtleShadow)">
        <rect x="90" y="90" width="180" height="440" fill="url(#cTower1)" rx="6"/>
        <g fill="#7DD3FC" opacity="0.65">
          <rect x="110" y="110" width="30" height="15" rx="2"/><rect x="150" y="110" width="30" height="15" rx="2"/><rect x="190" y="110" width="30" height="15" rx="2"/><rect x="230" y="110" width="24" height="15" rx="2"/>
          <rect x="110" y="140" width="30" height="15" rx="2"/><rect x="150" y="140" width="30" height="15" rx="2"/><rect x="190" y="140" width="30" height="15" rx="2"/><rect x="230" y="140" width="24" height="15" rx="2"/>
          <rect x="110" y="170" width="30" height="15" rx="2"/><rect x="150" y="170" width="30" height="15" rx="2"/><rect x="190" y="170" width="30" height="15" rx="2"/><rect x="230" y="170" width="24" height="15" rx="2"/>
          <rect x="110" y="200" width="30" height="15" rx="2"/><rect x="150" y="200" width="30" height="15" rx="2"/><rect x="190" y="200" width="30" height="15" rx="2"/><rect x="230" y="200" width="24" height="15" rx="2"/>
          <rect x="110" y="230" width="30" height="15" rx="2"/><rect x="150" y="230" width="30" height="15" rx="2"/><rect x="190" y="230" width="30" height="15" rx="2"/><rect x="230" y="230" width="24" height="15" rx="2"/>
          <rect x="110" y="260" width="30" height="15" rx="2"/><rect x="150" y="260" width="30" height="15" rx="2"/><rect x="190" y="260" width="30" height="15" rx="2"/><rect x="230" y="260" width="24" height="15" rx="2"/>
          <rect x="110" y="290" width="30" height="15" rx="2"/><rect x="150" y="290" width="30" height="15" rx="2"/><rect x="190" y="290" width="30" height="15" rx="2"/><rect x="230" y="290" width="24" height="15" rx="2"/>
        </g>
        <rect x="120" y="70" width="50" height="20" fill="#0284C7" rx="3"/>
        <line x1="145" y1="40" x2="145" y2="70" stroke="#38BDF8" strokeWidth="3"/>
        <circle cx="145" cy="38" r="4" fill="#F43F5E"/>
      </g>

      {/* RIGHT TOWER: TECH CAMPUS HEADQUARTERS */}
      <g filter="url(#cSubtleShadow)">
        <rect x="760" y="40" width="220" height="490" fill="url(#cTower2)" rx="8"/>
        <polygon points="780,40 840,40 960,530 900,530" fill="#BAE6FD" opacity="0.18"/>
        <g fill="#FEF08A" opacity="0.45">
          <rect x="785" y="70" width="36" height="18" rx="2"/><rect x="835" y="70" width="36" height="18" rx="2"/><rect x="885" y="70" width="36" height="18" rx="2"/><rect x="935" y="70" width="30" height="18" rx="2"/>
          <rect x="785" y="105" width="36" height="18" rx="2"/><rect x="835" y="105" width="36" height="18" rx="2"/><rect x="885" y="105" width="36" height="18" rx="2"/><rect x="935" y="105" width="30" height="18" rx="2"/>
          <rect x="785" y="140" width="36" height="18" rx="2"/><rect x="835" y="140" width="36" height="18" rx="2"/><rect x="885" y="140" width="36" height="18" rx="2"/><rect x="935" y="140" width="30" height="18" rx="2"/>
          <rect x="785" y="175" width="36" height="18" rx="2"/><rect x="835" y="175" width="36" height="18" rx="2"/><rect x="885" y="175" width="36" height="18" rx="2"/><rect x="935" y="175" width="30" height="18" rx="2"/>
          <rect x="785" y="210" width="36" height="18" rx="2"/><rect x="835" y="210" width="36" height="18" rx="2"/><rect x="885" y="210" width="36" height="18" rx="2"/><rect x="935" y="210" width="30" height="18" rx="2"/>
          <rect x="785" y="245" width="36" height="18" rx="2"/><rect x="835" y="245" width="36" height="18" rx="2"/><rect x="885" y="245" width="36" height="18" rx="2"/><rect x="935" y="245" width="30" height="18" rx="2"/>
          <rect x="785" y="280" width="36" height="18" rx="2"/><rect x="835" y="280" width="36" height="18" rx="2"/><rect x="885" y="280" width="36" height="18" rx="2"/><rect x="935" y="280" width="30" height="18" rx="2"/>
        </g>
      </g>

      <rect x="1000" y="120" width="160" height="410" fill="url(#cTower3)" rx="6"/>
      <g fill="#38BDF8" opacity="0.35">
        <rect x="1020" y="140" width="35" height="14" rx="2"/><rect x="1065" y="140" width="35" height="14" rx="2"/><rect x="1110" y="140" width="35" height="14" rx="2"/>
        <rect x="1020" y="170" width="35" height="14" rx="2"/><rect x="1065" y="170" width="35" height="14" rx="2"/><rect x="1110" y="170" width="35" height="14" rx="2"/>
      </g>

      {/* COURTYARD GROUND */}
      <polygon points="0,460 1200,460 1200,675 0,675" fill="url(#cPlaza)"/>
      <g stroke="#475569" strokeWidth="1.5" opacity="0.35">
        <line x1="0" y1="510" x2="1200" y2="510"/>
        <line x1="0" y1="565" x2="1200" y2="565"/>
        <line x1="0" y1="620" x2="1200" y2="620"/>
        <line x1="180" y1="460" x2="100" y2="675"/>
        <line x1="360" y1="460" x2="300" y2="675"/>
        <line x1="560" y1="460" x2="520" y2="675"/>
        <line x1="780" y1="460" x2="760" y2="675"/>
      </g>

      {/* Campus Planters */}
      <polygon points="40,470 240,470 210,505 20,505" fill="#15803D" opacity="0.85"/>
      <circle cx="70" cy="455" r="18" fill="#16A34A"/>
      <circle cx="120" cy="450" r="22" fill="#22C55E"/>
      <circle cx="170" cy="455" r="18" fill="#15803D"/>

      <polygon points="980,470 1170,470 1190,505 960,505" fill="#15803D" opacity="0.85"/>
      <circle cx="1020" cy="455" r="20" fill="#22C55E"/>
      <circle cx="1080" cy="450" r="24" fill="#16A34A"/>
      <circle cx="1140" cy="455" r="19" fill="#15803D"/>

      {/* FESTOON BISTRO STRING LIGHTS */}
      <g>
        <path d="M 60,180 Q 280,260 520,200" fill="none" stroke="#FEF08A" strokeWidth="2" opacity="0.6"/>
        <path d="M 520,200 Q 750,280 980,180" fill="none" stroke="#FEF08A" strokeWidth="2" opacity="0.6"/>
        <path d="M 240,240 Q 580,330 920,240" fill="none" stroke="#FEF08A" strokeWidth="2" opacity="0.75"/>

        <circle cx="140" cy="225" r="5" fill="#FDE047"/>
        <circle cx="220" cy="242" r="5" fill="#FDE047"/>
        <circle cx="300" cy="246" r="5.5" fill="#FDE047"/>
        <circle cx="380" cy="238" r="5" fill="#FDE047"/>
        <circle cx="600" cy="230" r="5" fill="#FDE047"/>
        <circle cx="680" cy="248" r="5.5" fill="#FDE047"/>
        <circle cx="760" cy="250" r="5.5" fill="#FDE047"/>
        <circle cx="840" cy="236" r="5" fill="#FDE047"/>

        {/* Center Stage Halo Lights */}
        <circle cx="340" cy="280" r="6" fill="#FFFBEB"/>
        <circle cx="440" cy="305" r="6" fill="#FFFBEB"/>
        <circle cx="560" cy="318" r="6.5" fill="#FFFBEB"/>
        <circle cx="680" cy="312" r="6" fill="#FFFBEB"/>
        <circle cx="800" cy="288" r="6" fill="#FFFBEB"/>
      </g>

      {/* CORPORATE EVENT WELCOME BOARD (Left) */}
      <g transform="translate(140, 390)">
        <rect x="0" y="0" width="130" height="170" rx="8" fill="#1E293B" stroke="#F59E0B" strokeWidth="2.5" filter="url(#cSubtleShadow)"/>
        <rect x="8" y="8" width="114" height="154" rx="5" fill="#0F172A"/>
        <line x1="20" y1="170" x2="10" y2="215" stroke="#94A3B8" strokeWidth="4"/>
        <line x1="110" y1="170" x2="120" y2="215" stroke="#94A3B8" strokeWidth="4"/>
        <rect x="0" y="213" width="130" height="4" fill="#64748B" rx="2"/>

        <rect x="18" y="20" width="94" height="22" rx="11" fill="#EA580C"/>
        <text x="65" y="35" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="900" fill="#FFFFFF" textAnchor="middle" letterSpacing="1">PRIVATE PARTY</text>

        <text x="65" y="62" fontFamily="system-ui, sans-serif" fontSize="11" fontWeight="800" fill="#F8FAFC" textAnchor="middle">CORPORATE</text>
        <text x="65" y="78" fontFamily="system-ui, sans-serif" fontSize="11" fontWeight="800" fill="#F8FAFC" textAnchor="middle">CAMPUS BASH</text>

        <line x1="28" y1="92" x2="102" y2="92" stroke="#F59E0B" strokeWidth="1.5"/>

        <text x="65" y="110" fontFamily="system-ui, sans-serif" fontSize="8" fontWeight="700" fill="#38BDF8" textAnchor="middle">★ HOST-PAID ★</text>
        <text x="65" y="125" fontFamily="system-ui, sans-serif" fontSize="7.5" fontWeight="600" fill="#CBD5E1" textAnchor="middle">VIP GOURMET TRUCK</text>
        <text x="65" y="139" fontFamily="system-ui, sans-serif" fontSize="7" fontWeight="500" fill="#94A3B8" textAnchor="middle">ALL-INCLUSIVE MENU</text>
      </g>

      {/* GOURMET FOOD TRUCK */}
      <g transform="translate(360, 310)" filter="url(#cSubtleShadow)">
        <ellipse cx="230" cy="275" rx="210" ry="24" fill="#000000" opacity="0.6"/>

        {/* Wheels */}
        <circle cx="95" cy="255" r="38" fill="#1E293B"/>
        <circle cx="95" cy="255" r="26" fill="#334155"/>
        <circle cx="95" cy="255" r="14" fill="#94A3B8"/>

        <circle cx="360" cy="255" r="38" fill="#1E293B"/>
        <circle cx="360" cy="255" r="26" fill="#334155"/>
        <circle cx="360" cy="255" r="14" fill="#94A3B8"/>

        {/* Body */}
        <path d="M 30,50 L 320,50 L 340,95 L 430,110 L 440,240 L 30,240 Z" fill="url(#cTruckBody)"/>
        <rect x="30" y="165" width="405" height="14" fill="#F1F5F9" opacity="0.95"/>
        <rect x="30" y="182" width="405" height="4" fill="#F59E0B"/>

        {/* Cab Windows */}
        <path d="M 345,102 L 418,118 L 420,160 L 338,160 Z" fill="#38BDF8" opacity="0.85"/>
        <circle cx="370" cy="138" r="10" fill="#0F172A" opacity="0.6"/>
        <rect x="432" y="175" width="12" height="24" rx="4" fill="#FEF08A"/>

        {/* Window Service Bay */}
        <rect x="65" y="75" width="235" height="85" fill="#0F172A" rx="4"/>
        <rect x="68" y="78" width="229" height="79" fill="#1E293B"/>
        <rect x="68" y="125" width="229" height="32" fill="#F59E0B" opacity="0.9"/>

        {/* Chef Inside */}
        <circle cx="140" cy="100" r="12" fill="#F8FAFC"/>
        <path d="M 128,95 C 126,80 154,80 152,95 Z" fill="#FFFFFF"/>
        <rect x="127" y="112" width="26" height="30" rx="4" fill="#FFFFFF"/>
        {/* Plated Dish */}
        <ellipse cx="205" cy="123" rx="14" ry="5" fill="#FEF08A"/>
        <circle cx="205" cy="119" r="7" fill="#EA580C"/>
        <path d="M 200,112 Q 198,100 205,92" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.75"/>

        {/* Striped Awning */}
        <g transform="translate(50, 48)">
          <polygon points="0,0 265,0 280,32 0,32" fill="url(#cAwning)"/>
          <polygon points="35,0 70,0 75,32 40,32" fill="#FFFFFF" opacity="0.9"/>
          <polygon points="105,0 140,0 145,32 110,32" fill="#FFFFFF" opacity="0.9"/>
          <polygon points="175,0 210,0 215,32 180,32" fill="#FFFFFF" opacity="0.9"/>
          <polygon points="245,0 265,0 280,32 255,32" fill="#FFFFFF" opacity="0.9"/>
        </g>

        {/* Chalkboard */}
        <rect x="25" y="85" width="34" height="55" rx="3" fill="#020617" stroke="#94A3B8" strokeWidth="1.5"/>
        <line x1="30" y1="95" x2="54" y2="95" stroke="#FEF08A" strokeWidth="1.5"/>
        <line x1="30" y1="105" x2="50" y2="105" stroke="#CBD5E1" strokeWidth="1"/>
        <line x1="30" y1="115" x2="52" y2="115" stroke="#CBD5E1" strokeWidth="1"/>

        {/* Truck Livery */}
        <g transform="translate(145, 190)">
          <rect x="0" y="0" width="160" height="34" rx="17" fill="#0F172A" opacity="0.9"/>
          <text x="80" y="16" fontFamily="system-ui, sans-serif" fontSize="11" fontWeight="900" fill="#FEF08A" textAnchor="middle" letterSpacing="1">CORPORATE</text>
          <text x="80" y="28" fontFamily="system-ui, sans-serif" fontSize="8.5" fontWeight="700" fill="#F8FAFC" textAnchor="middle" letterSpacing="1.5">PRIVATE PARTY CATERING</text>
        </g>
      </g>

      {/* COWORKERS / GUESTS SOCIALIZING */}
      <g transform="translate(860, 430)">
        <path d="M 30,0 C 30,-50 170,-50 170,0 Z" fill="#0284C7" filter="url(#cSubtleShadow)"/>
        <line x1="100" y1="0" x2="100" y2="120" stroke="#64748B" strokeWidth="4"/>
        <ellipse cx="100" cy="115" rx="55" ry="12" fill="#E2E8F0" filter="url(#cSubtleShadow)"/>
        <line x1="100" y1="115" x2="100" y2="175" stroke="#475569" strokeWidth="5"/>
        <ellipse cx="100" cy="175" rx="30" ry="8" fill="#334155"/>
      </g>

      {/* Person 1 (Tech Manager in Navy Blazer) */}
      <g transform="translate(830, 440)" filter="url(#cSubtleShadow)">
        <circle cx="20" cy="20" r="12" fill="#FED7AA"/>
        <path d="M 8,18 C 8,6 32,6 32,18 Z" fill="#451A03"/>
        <path d="M 4,40 L 36,40 L 34,120 L 6,120 Z" fill="#1E3A8A"/>
        <polygon points="16,40 24,40 20,65" fill="#FFFFFF"/>
        <path d="M 17,40 L 20,68 L 23,40" stroke="#EA580C" strokeWidth="1.5" fill="none"/>
        <rect x="16" y="68" width="8" height="10" rx="1" fill="#FFFFFF"/>
        <path d="M 28,52 L 48,65" stroke="#1E3A8A" strokeWidth="8" strokeLinecap="round"/>
        <ellipse cx="54" cy="67" rx="10" ry="4" fill="#FFFFFF"/>
        <circle cx="54" cy="65" r="4" fill="#F59E0B"/>
        <rect x="8" y="120" width="10" height="75" fill="#334155" rx="2"/>
        <rect x="22" y="120" width="10" height="75" fill="#334155" rx="2"/>
        <ellipse cx="13" cy="195" rx="9" ry="4" fill="#0F172A"/>
        <ellipse cx="27" cy="195" rx="9" ry="4" fill="#0F172A"/>
      </g>

      {/* Person 2 (Colleague with drink) */}
      <g transform="translate(900, 445)" filter="url(#cSubtleShadow)">
        <circle cx="20" cy="20" r="12" fill="#FCD34D"/>
        <path d="M 6,24 C 6,4 34,4 34,24 Z" fill="#1E293B"/>
        <path d="M 6,42 L 34,42 L 38,118 L 2,118 Z" fill="#059669"/>
        <path d="M 16,42 L 20,66 L 24,42" stroke="#38BDF8" strokeWidth="1.5" fill="none"/>
        <rect x="16" y="66" width="8" height="10" rx="1" fill="#FFFFFF"/>
        <path d="M 10,55 L -6,68" stroke="#059669" strokeWidth="7" strokeLinecap="round"/>
        <rect x="-10" y="60" width="6" height="12" rx="1" fill="#38BDF8"/>
        <rect x="9" y="118" width="9" height="75" fill="#1E293B" rx="2"/>
        <rect x="22" y="118" width="9" height="75" fill="#1E293B" rx="2"/>
        <ellipse cx="13" cy="193" rx="8" ry="4" fill="#020617"/>
        <ellipse cx="26" cy="193" rx="8" ry="4" fill="#020617"/>
      </g>

      {/* Person 3 (Approaching order counter) */}
      <g transform="translate(685, 410)" filter="url(#cSubtleShadow)">
        <circle cx="16" cy="18" r="11" fill="#FED7AA"/>
        <circle cx="16" cy="14" r="12" fill="#78350F"/>
        <path d="M 6,36 L 26,36 L 28,110 L 4,110 Z" fill="#EA580C"/>
        <path d="M 18,48 L 40,42" stroke="#EA580C" strokeWidth="6" strokeLinecap="round"/>
        <rect x="8" y="110" width="8" height="65" fill="#1E3A8A" rx="2"/>
        <rect x="18" y="110" width="8" height="65" fill="#1E3A8A" rx="2"/>
        <ellipse cx="12" cy="175" rx="7" ry="3.5" fill="#0F172A"/>
        <ellipse cx="22" cy="175" rx="7" ry="3.5" fill="#0F172A"/>
      </g>

      {/* BOTTOM BANNER BADGE */}
      <g transform="translate(380, 605)">
        <rect x="0" y="0" width="440" height="44" rx="22" fill="#0F172A" opacity="0.94" stroke="#F59E0B" strokeWidth="2" filter="url(#cSubtleShadow)"/>
        <circle cx="28" cy="22" r="10" fill="#EA580C"/>
        <text x="28" y="26" fontFamily="system-ui, sans-serif" fontSize="11" fontWeight="900" fill="#FFFFFF" textAnchor="middle">✓</text>
        <text x="50" y="27" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="800" fill="#FFFFFF">PRIVATE & CORPORATE EVENT CATERING</text>
        <text x="350" y="27" fontFamily="system-ui, sans-serif" fontSize="11" fontWeight="700" fill="#F59E0B">★ ALL-INCLUSIVE</text>
      </g>
    </svg>
  );
};

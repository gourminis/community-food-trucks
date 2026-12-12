/**
 * Starting Home Page Portal Artwork & Visual Identity
 * Provides curated photorealistic gourmet food truck scenes, visual badges,
 * preset photo libraries, and structured navigation metadata for the simplified MasterEntryPortal.
 */

export interface PortalPresetImage {
  id: string;
  title: string;
  url: string;
  description: string;
}

export interface PortalArtworkConfig {
  id: string;
  copyKeyPrefix: string;
  copyKeyImage: string;
  defaultTitle: string;
  defaultSubtext: string;
  defaultBadge: string;
  route: string;
  defaultImage: string;
  fallbackImage: string;
  imageAlt: string;
  accentColor: string;
  badgeBg: string;
  borderHover: string;
  glowColor: string;
  presets: PortalPresetImage[];
}

export const PORTAL_ARTWORK_CONFIGS: {
  top: PortalArtworkConfig;
  services: PortalArtworkConfig[];
} = {
  // Top Double-Wide Featured Portal: Live Trucks & Map
  top: {
    id: 'find-trucks',
    copyKeyPrefix: 'portal.card1',
    copyKeyImage: 'portal.card1_image',
    defaultTitle: 'Find Food Trucks Near You',
    defaultSubtext: 'See who is open right now and explore live trucks with our real-time interactive street map.',
    defaultBadge: 'Live Street Map · Split View',
    route: '/locations',
    defaultImage: '/assets/live-street-map-editorial.jpg',
    fallbackImage: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=1600&q=80',
    imageAlt: 'Sunlit Pacific Northwest urban plaza with modern gourmet food trucks serving fresh street food',
    accentColor: '#F59E0B',
    badgeBg: 'bg-amber-500/90 text-slate-950 font-bold',
    borderHover: 'hover:border-amber-400/80',
    glowColor: 'group-hover:shadow-amber-500/20',
    presets: [
      {
        id: 'ft-cartoon-map',
        title: 'Cartoon Food Trucks & Foodies Map (Default)',
        url: '/assets/cartoon_food_trucks_map.svg',
        description: 'Colorful cartoon food trucks on an interactive map with smiling foodies eating'
      },
      {
        id: 'ft-twilight-rally',
        title: 'Twilight Food Truck Rally',
        url: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=1600&q=80',
        description: 'Vibrant evening street food rally with string bulbs and diners'
      },
      {
        id: 'ft-urban-food',
        title: 'Bustling Urban Street Food',
        url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1600&q=80',
        description: 'Atmospheric city food court with warm lanterns and active dining'
      },
      {
        id: 'ft-night-market',
        title: 'Pacific Northwest Night Gathering',
        url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1600&q=80',
        description: 'Artisanal culinary truck plaza with communal wooden benches'
      },
      {
        id: 'ft-street-tacos',
        title: 'Gourmet Taco & Slider Lineup',
        url: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=1600&q=80',
        description: 'Close-up artisanal street tacos and food truck order window'
      }
    ]
  },

  // 4 Service Portals in 2x2 Grid
  services: [
    {
      id: 'private-party',
      copyKeyPrefix: 'portal.card2',
      copyKeyImage: 'portal.card2_image',
      defaultTitle: 'Book a Truck for a Private Party',
      defaultSubtext: 'Seamless gourmet catering for corporate events, office celebrations, birthdays, and private gatherings.',
      defaultBadge: 'Host-Paid Catering',
      route: '/catering?type=private',
      defaultImage: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1600&q=85',
      fallbackImage: 'https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=1400&q=80',
      imageAlt: 'Upscale private party and corporate reception dining with warm evening string lights',
      accentColor: '#EA580C',
      badgeBg: 'bg-orange-600/90 text-white font-semibold',
      borderHover: 'hover:border-orange-400/80',
      glowColor: 'group-hover:shadow-orange-500/20',
      presets: [
        {
          id: 'party-corp-graphic',
          title: 'Corporate Event & Food Truck Graphic (Default)',
          url: '/assets/corporate_event_food_truck_graphic.svg',
          description: 'Vector illustration of corporate tech campus courtyard event with food truck and dining colleagues'
        },
        {
          id: 'party-corp-gala',
          title: 'Corporate Tech Campus Courtyard',
          url: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80',
          description: 'Festive corporate celebration dining with evening lights and catered treats'
        },
        {
          id: 'party-team-lunch',
          title: 'Corporate Team Dining Gathering',
          url: 'https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=1200&q=80',
          description: 'Coworkers and colleagues enjoying outdoor catered lunch together'
        },
        {
          id: 'party-wedding',
          title: 'String Light Celebration Gathering',
          url: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80',
          description: 'Festive outdoor celebration party with warm ambient string lights'
        }
      ]
    },
    {
      id: 'public-event',
      copyKeyPrefix: 'portal.card3',
      copyKeyImage: 'portal.card3_image',
      defaultTitle: 'Request Trucks for a Public Event',
      defaultSubtext: 'Invite mobile food trucks to community festivals, public street rallies, school games, and outdoor fairs.',
      defaultBadge: 'Festivals & Street Rallies',
      route: '/catering?type=public',
      defaultImage: '/assets/catering-festival-editorial.jpg',
      fallbackImage: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1400&q=80',
      imageAlt: 'Upscale twilight outdoor food truck festival and street rally under warm Edison string lights',
      accentColor: '#D97706',
      badgeBg: 'bg-amber-600/90 text-white font-semibold',
      borderHover: 'hover:border-amber-400/80',
      glowColor: 'group-hover:shadow-amber-500/20',
      presets: [
        {
          id: 'event-truck-rally-graphic',
          title: 'Public Festival & Food Truck Rally Graphic (Default)',
          url: '/assets/public_event_food_trucks_graphic.svg',
          description: 'Vector illustration of sunny outdoor community festival with colorful food truck rally and crowd'
        },
        {
          id: 'event-truck-rally-photo',
          title: 'Public Food Truck Rally & Festival Photo',
          url: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=1200&q=80',
          description: 'Vibrant public community street festival with food trucks lined up and crowds of festivalgoers'
        },
        {
          id: 'event-street-fair',
          title: 'Bustling Street Food Fair with Trucks',
          url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1200&q=80',
          description: 'Active public food truck lineup with orders, warm lights, and festive attendees'
        },
        {
          id: 'event-culinary-plaza',
          title: 'Community Culinary Plaza Festival',
          url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80',
          description: 'Outdoor food truck gathering with communal seating and lively festival atmosphere'
        },
        {
          id: 'event-park-fair',
          title: 'Sunny Food Truck Park Rally',
          url: 'https://images.unsplash.com/photo-1561651823-34feb02250e4?auto=format&fit=crop&w=1200&q=80',
          description: 'Park festival with picnic benches and mobile food trucks serving the public'
        }
      ]
    },
    {
      id: 'host-property',
      copyKeyPrefix: 'portal.card4',
      copyKeyImage: 'portal.card4_image',
      defaultTitle: 'Host Trucks at My Property Regularly',
      defaultSubtext: 'Set up recurring food truck stops for corporate office buildings, business parks, tech campuses, or residential hubs.',
      defaultBadge: 'Recurring Property Stops',
      route: '/host',
      defaultImage: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1400&q=85',
      fallbackImage: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=80',
      imageAlt: 'Modern corporate campus buildings and architectural plaza hosting curated food truck rotations',
      accentColor: '#059669',
      badgeBg: 'bg-emerald-600/90 text-white font-semibold',
      borderHover: 'hover:border-emerald-400/80',
      glowColor: 'group-hover:shadow-emerald-500/20',
      presets: [
        {
          id: 'host-composite-cartoon',
          title: 'Small Business & Food Truck Graphic (Default)',
          url: '/assets/property_host_composite_graphic.svg',
          description: 'Warm cartoon illustration of a small business building with a gourmet food truck parked in the lot'
        },
        {
          id: 'host-corp-towers',
          title: 'Modern Corporate Glass Office Buildings',
          url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
          description: 'Contemporary glass and steel corporate skyscrapers with expansive plaza for visiting food trucks'
        },
        {
          id: 'host-tech-campus',
          title: 'Corporate Tech Campus Courtyard',
          url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80',
          description: 'Modern corporate building grounds and pedestrian plaza ready for scheduled lunch service'
        },
        {
          id: 'host-business-park',
          title: 'Commercial Business Park Complex',
          url: 'https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=1200&q=80',
          description: 'Corporate business center walkways hosting scheduled weekly food truck rotations'
        },
        {
          id: 'host-commercial-plaza',
          title: 'Modern Commercial Office Plaza',
          url: 'https://images.unsplash.com/photo-1577495508048-b635879837f1?auto=format&fit=crop&w=1200&q=80',
          description: 'Contemporary architectural courtyard with paved plaza for mobile vendor parking'
        }
      ]
    },
    {
      id: 'register-truck',
      copyKeyPrefix: 'portal.card5',
      copyKeyImage: 'portal.card5_image',
      defaultTitle: 'Register My Food Truck',
      defaultSubtext: 'Join the Pacific Northwest network to receive booking requests, boost sales, and manage shifts.',
      defaultBadge: 'Vendor Onboarding',
      route: '/register-truck',
      defaultImage: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=1400&q=85',
      fallbackImage: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1400&q=80',
      imageAlt: 'Executive chef finishing an artisanal plated dish inside a gourmet mobile kitchen',
      accentColor: '#6366F1',
      badgeBg: 'bg-indigo-600/90 text-white font-semibold',
      borderHover: 'hover:border-indigo-400/80',
      glowColor: 'group-hover:shadow-indigo-500/20',
      presets: [
        {
          id: 'register-truck-tablet-cartoon',
          title: 'Food Truck & Registration Tablet (Default)',
          url: '/assets/register_food_truck_graphic.svg',
          description: 'Vibrant cartoon food truck parked with floating digital tablet showing vendor onboarding forms'
        },
        {
          id: 'truck-chef-plating',
          title: 'Chef Plating Gourmet Dish',
          url: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=1200&q=80',
          description: 'Professional chef preparing artisan food in commercial kitchen'
        },
        {
          id: 'truck-kitchen-action',
          title: 'Mobile Kitchen in Action',
          url: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=1200&q=80',
          description: 'Gleaming stainless steel equipment and food truck prep station'
        },
        {
          id: 'truck-grillmaster',
          title: 'Artisanal Grill & Smokehouse',
          url: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=80',
          description: 'Specialty meats and burgers sizzling on the truck griddle'
        },
        {
          id: 'truck-owner-smile',
          title: 'Smiling Food Truck Entrepreneur',
          url: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=1200&q=80',
          description: 'Friendly food business owner serving customers at order window'
        }
      ]
    }
  ]
};

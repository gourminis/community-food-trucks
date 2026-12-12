export interface WACityCateringInfo {
  slug: string;
  cityName: string;
  state: string;
  county: string;
  healthDepartment: string;
  permitFramework: string;
  populationEstimate?: string;
  majorBusinessHubs: string[];
  popularVenues: string[];
  zipCodes: string[];
  metaTitle: string;
  metaDescription: string;
  heroHeadline: string;
  heroSubheadline: string;
  popularCuisines: string[];
  averagePricePerPerson: string;
  typicalResponseTime: string;
  nearbyCitySlugs: { slug: string; name: string }[];
  faqs: { question: string; answer: string }[];
}

export const WA_CURATED_CITIES: Record<string, WACityCateringInfo> = {
  'seattle': {
    slug: 'seattle',
    cityName: 'Seattle',
    state: 'WA',
    county: 'King County',
    healthDepartment: 'Public Health – Seattle & King County',
    permitFramework: 'King County Environmental Health Food Safety Section',
    populationEstimate: '750,000+',
    majorBusinessHubs: ['South Lake Union Tech Corridor', 'Downtown Seattle Financial District', 'Pioneer Square', 'Fremont Innovation Hub', 'Capitol Hill District'],
    popularVenues: ['Seattle Waterfront Promenade', 'Olympic Sculpture Park', 'Magnuson Park Hangar 30', 'Fisher Pavilion at Seattle Center', 'Gas Works Park Perimeter'],
    zipCodes: ['98101', '98104', '98109', '98119', '98121', '98122', '98125', '98134'],
    metaTitle: 'Food Truck Catering Seattle WA | Licensed Mobile Event Caterers',
    metaDescription: 'Book licensed food truck caterers in Seattle, WA. Instant RFP submission, custom menu packages, King County health compliance, and verified mobile vendors.',
    heroHeadline: 'Premier Food Truck Catering in Seattle, WA',
    heroSubheadline: 'Top-Rated, Health-Certified Mobile Food Trucks for Corporate Summits, Weddings, Tech Campus Lunches & Private Parties in King County',
    popularCuisines: ['Artisan Northwest Seafood', 'Wood-Fired Neapolitan Pizza', 'Authentic Street Tacos', 'Korean Fusion BBQ', 'Gourmet Sliders', 'Boba & Organic Coffee'],
    averagePricePerPerson: '$18 – $34 / guest',
    typicalResponseTime: '< 2 Hours',
    nearbyCitySlugs: [
      { slug: 'bellevue', name: 'Bellevue, WA' },
      { slug: 'redmond', name: 'Redmond, WA' },
      { slug: 'kirkland', name: 'Kirkland, WA' },
      { slug: 'renton', name: 'Renton, WA' },
      { slug: 'tacoma', name: 'Tacoma, WA' },
      { slug: 'everett', name: 'Everett, WA' }
    ],
    faqs: [
      {
        question: 'What permits are required for food truck catering in Seattle, WA?',
        answer: 'All trucks operating in Seattle must possess an active Public Health – Seattle & King County Mobile Food Establishment Permit, Washington Department of Health approval, an approved commissary kitchen verification, and a valid City of Seattle Business License with Commercial General Liability (COI) insurance.'
      },
      {
        question: 'Can food trucks cater on private property vs public streets in Seattle?',
        answer: 'Yes! On private property (office plazas, backyards, wedding venues), you only need property owner authorization. For public right-of-way street parking, trucks utilize Seattle SDOT street vending permits or temporary curb use reservations.'
      },
      {
        question: 'How many guests can a single food truck serve per hour in Seattle?',
        answer: 'Our professional catering trucks operate streamlined catering menus designed for speed, typically serving 80 to 140 guests per hour per truck. For events exceeding 200 guests, we coordinate multi-truck fleets.'
      }
    ]
  },
  'bellevue': {
    slug: 'bellevue',
    cityName: 'Bellevue',
    state: 'WA',
    county: 'King County',
    healthDepartment: 'Public Health – Seattle & King County (Eastgate Center)',
    permitFramework: 'City of Bellevue Community Development & King County Health',
    populationEstimate: '155,000+',
    majorBusinessHubs: ['Downtown Bellevue Tech Core', 'The Spring District', 'BelRed Innovation & Arts District', 'Factoria Campus Center', 'Overlake Border'],
    popularVenues: ['Bellevue Downtown Park Plaza', 'Meydenbauer Center', 'Crossroads Park Amphitheater', 'Mercer Slough Environmental Center', 'Bellevue Botanical Garden Terrace'],
    zipCodes: ['98004', '98005', '98006', '98007', '98008'],
    metaTitle: 'Food Truck Catering Bellevue WA | Corporate & Event Mobile Catering',
    metaDescription: 'Book top-tier food truck catering in Bellevue, WA. Serving tech campuses, corporate events, and private gatherings across Downtown Bellevue & the Spring District.',
    heroHeadline: 'Corporate & Private Food Truck Catering in Bellevue, WA',
    heroSubheadline: 'Curated Mobile Caterers Serving Bellevue Downtown, Spring District, Factoria, and Eastside Tech Headquarters',
    popularCuisines: ['Artisan Street Tacos', 'Asian Fusion Rice Bowls', 'Wood-Fired Pizza', 'Mediterranean Gyros', 'Craft Burgers', 'Matcha & Sweet Crepes'],
    averagePricePerPerson: '$20 – $38 / guest',
    typicalResponseTime: '< 1 Hour',
    nearbyCitySlugs: [
      { slug: 'seattle', name: 'Seattle, WA' },
      { slug: 'kirkland', name: 'Kirkland, WA' },
      { slug: 'redmond', name: 'Redmond, WA' },
      { slug: 'issaquah', name: 'Issaquah, WA' },
      { slug: 'renton', name: 'Renton, WA' },
      { slug: 'bothell', name: 'Bothell, WA' }
    ],
    faqs: [
      {
        question: 'Can food trucks cater on corporate office plazas in Bellevue?',
        answer: 'Absolutely. Many tech and corporate office towers in Downtown Bellevue and The Spring District regularly host food trucks on private plaza surfaces with building management sign-off.'
      },
      {
        question: 'Do food trucks in Bellevue meet Eastside corporate insurance guidelines?',
        answer: 'Yes, every vendor in our network maintains $2,000,000+ in Commercial General Liability Insurance with Additional Insured endorsement capabilities for corporate properties.'
      },
      {
        question: 'Are there power hookups required for food trucks in Bellevue?',
        answer: 'Most trucks are completely self-sufficient with onboard whisper-quiet generators, though 50-amp / 30-amp shore power hookups can be utilized if provided by the venue.'
      }
    ]
  },
  'tacoma': {
    slug: 'tacoma',
    cityName: 'Tacoma',
    state: 'WA',
    county: 'Pierce County',
    healthDepartment: 'Tacoma-Pierce County Health Department (TPCHD)',
    permitFramework: 'TPCHD Mobile Food Unit Permitting & City of Tacoma Tax & License',
    populationEstimate: '220,000+',
    majorBusinessHubs: ['Downtown Tacoma Pacific Ave', 'Port of Tacoma Industrial District', 'Museum District', 'Proctor Business Corridor', 'South Tacoma Way'],
    popularVenues: ['Point Ruston Waterfront Promenade', 'Tacoma Dome Exhibition Hall', 'Foss Waterway Seaport', 'Wright Park Pavilion', 'Dune Peninsula'],
    zipCodes: ['98402', '98403', '98405', '98406', '98407', '98409', '98421'],
    metaTitle: 'Food Truck Catering Tacoma WA | Pierce County Mobile Catering',
    metaDescription: 'Hire certified food truck catering in Tacoma, WA and Pierce County. Verified permits, customized menus for weddings, private parties, and corporate lunches.',
    heroHeadline: 'Exceptional Food Truck Catering in Tacoma, WA',
    heroSubheadline: 'Handpicked Mobile Culinary Masters Serving Downtown Tacoma, Point Ruston, University of Puget Sound, and Greater Pierce County',
    popularCuisines: ['Pacific Northwest Smoked BBQ', 'Gourmet Tacos & Burritos', 'Artisan Fried Chicken & Waffles', 'Wood-Fired Pizza', 'Vietnamese Banh Mi', 'Gelato & Shaved Ice'],
    averagePricePerPerson: '$16 – $30 / guest',
    typicalResponseTime: '< 3 Hours',
    nearbyCitySlugs: [
      { slug: 'seattle', name: 'Seattle, WA' },
      { slug: 'puyallup', name: 'Puyallup, WA' },
      { slug: 'gig-harbor', name: 'Gig Harbor, WA' },
      { slug: 'lakewood', name: 'Lakewood, WA' },
      { slug: 'federal-way', name: 'Federal Way, WA' },
      { slug: 'olympia', name: 'Olympia, WA' }
    ],
    faqs: [
      {
        question: 'Are trucks compliant with Tacoma-Pierce County Health Department regulations?',
        answer: 'Yes, all trucks serving Tacoma carry active TPCHD Mobile Food Unit approvals and current annual food safety inspection certificates.'
      },
      {
        question: 'Can food trucks cater waterfront weddings at Point Ruston or Foss Waterway?',
        answer: 'Yes! Waterfront venues frequently accommodate food trucks, providing a memorable, interactive dining experience for wedding guests.'
      },
      {
        question: 'What is the minimum guest count for Tacoma food truck catering?',
        answer: 'Most mobile caterers accommodate groups starting at 35 to 50 guests, with scalable menus up to 1,000+ attendees.'
      }
    ]
  },
  'spokane': {
    slug: 'spokane',
    cityName: 'Spokane',
    state: 'WA',
    county: 'Spokane County',
    healthDepartment: 'Spokane Regional Health District (SRHD)',
    permitFramework: 'SRHD Food Safety Program Mobile Unit Licensing',
    populationEstimate: '230,000+',
    majorBusinessHubs: ['Downtown Spokane Core', 'Kendall Yards Arts & Business District', 'University District', 'Spokane Valley Commercial Park', 'Northtown Business Sector'],
    popularVenues: ['Riverfront Park Pavilion', 'Spokane County Fair & Expo Center', 'Manito Park Bench Area', 'Davenport Grand Plaza', 'Camp Sekani Event Grounds'],
    zipCodes: ['99201', '99202', '99204', '99205', '99207', '99212', '99224'],
    metaTitle: 'Spokane Private Catering & Food Trucks | Spokane County WA',
    metaDescription: 'Find top food trucks for private and corporate catering in Spokane, WA. Verified SRHD permits, customized menu packages, and quick quotes for Eastern Washington.',
    heroHeadline: 'Spokane Private Catering & Event Food Trucks',
    heroSubheadline: 'Eastern Washington’s Leading Mobile Food Truck Network Serving Spokane, Spokane Valley, Liberty Lake, and Inland Northwest Events',
    popularCuisines: ['Hickory Pit Smoked BBQ', 'Gourmet Loaded Fries', 'Hand-Pressed Smashburgers', 'Baja Fish Tacos', 'Artisan Donuts & Cider', 'Espresso & Cold Brew'],
    averagePricePerPerson: '$15 – $28 / guest',
    typicalResponseTime: '< 2 Hours',
    nearbyCitySlugs: [
      { slug: 'spokane-valley', name: 'Spokane Valley, WA' },
      { slug: 'liberty-lake', name: 'Liberty Lake, WA' },
      { slug: 'cheney', name: 'Cheney, WA' },
      { slug: 'post-falls', name: 'Post Falls, ID' },
      { slug: 'coeur-d-alene', name: 'Coeur d’Alene, ID' }
    ],
    faqs: [
      {
        question: 'Are Eastern Washington food trucks certified by Spokane Regional Health District?',
        answer: 'Yes, every truck dispatched in Spokane County carries current SRHD permits and meets Washington State Department of Health mobile food safety codes.'
      },
      {
        question: 'Can trucks operate in colder months in Spokane?',
        answer: 'Yes, our winter-ready fleet is insulated and equipped with internal heating elements to cater year-round outdoor and covered events.'
      },
      {
        question: 'How do minimum sales guarantees work for Spokane events?',
        answer: 'Depending on event size and date, trucks may request a minimum sales commitment or flat catering fee that is applied directly against food served.'
      }
    ]
  },
  'redmond': {
    slug: 'redmond',
    cityName: 'Redmond',
    state: 'WA',
    county: 'King County',
    healthDepartment: 'Public Health – Seattle & King County',
    permitFramework: 'King County Mobile Food Safety & City of Redmond Fire Prevention',
    populationEstimate: '76,000+',
    majorBusinessHubs: ['Microsoft World Headquarters Campus', 'Downtown Redmond Urban Center', 'Willows Road Tech & Biotech Corridor', 'Overlake Commercial Center', 'Redmond Town Center'],
    popularVenues: ['Marymoor Park Event Grounds', 'Redmond Town Center Plaza', 'Idylwood Beach Park', 'Perrigo Park Pavilion', 'Grass Lawn Community Center'],
    zipCodes: ['98052', '98053', '98073'],
    metaTitle: 'Food Truck Catering Redmond WA | Tech Campus & Private Events',
    metaDescription: 'Premier food truck catering in Redmond, WA. Serving tech corporate headquarters, Marymoor Park events, weddings, and private parties in King County.',
    heroHeadline: 'Tech Campus & Corporate Food Truck Catering in Redmond, WA',
    heroSubheadline: 'High-Efficiency Mobile Kitchens Serving Redmond Tech Hubs, Marymoor Park Gatherings, and Private Receptions',
    popularCuisines: ['Pan-Asian Fusion', 'Street Tacos & Quesadillas', 'Artisan Flatbreads', 'Indian Curry Bowls', 'Organic Acai & Smoothies', 'Specialty Coffee'],
    averagePricePerPerson: '$19 – $35 / guest',
    typicalResponseTime: '< 1 Hour',
    nearbyCitySlugs: [
      { slug: 'bellevue', name: 'Bellevue, WA' },
      { slug: 'kirkland', name: 'Kirkland, WA' },
      { slug: 'seattle', name: 'Seattle, WA' },
      { slug: 'sammamish', name: 'Sammamish, WA' },
      { slug: 'woodinville', name: 'Woodinville, WA' },
      { slug: 'bothell', name: 'Bothell, WA' }
    ],
    faqs: [
      {
        question: 'Can food trucks serve on tech campus parking structures in Redmond?',
        answer: 'Yes, our trucks frequently serve Redmond tech campuses with tailored service setups complying with City of Redmond fire lane clearances.'
      },
      {
        question: 'Can we book multi-truck lineups for Redmond company field days?',
        answer: 'Yes, we curate multi-truck festivals serving thousands of employees with staggered menu offerings and synchronized service windows.'
      },
      {
        question: 'Are gluten-free and vegan options guaranteed for Redmond catered events?',
        answer: 'Yes, our caterers provide labeled allergy-friendly and dietary-specific menus upon request.'
      }
    ]
  },
  'kirkland': {
    slug: 'kirkland',
    cityName: 'Kirkland',
    state: 'WA',
    county: 'King County',
    healthDepartment: 'Public Health – Seattle & King County',
    permitFramework: 'King County Public Health & City of Kirkland Parks & Community Services',
    populationEstimate: '92,000+',
    majorBusinessHubs: ['Downtown Kirkland Waterfront', 'Totem Lake Urban Village', 'Carillon Point Marina Plaza', 'Google Kirkland Campus Core', 'Houghton Commercial Hub'],
    popularVenues: ['Marina Park Pavilion & Pier', 'Heritage Park', 'Carillon Point Waterfront Terrace', 'Juanita Beach Park', 'Peter Kirk Community Center'],
    zipCodes: ['98033', '98034', '98083'],
    metaTitle: 'Food Truck Catering Kirkland WA | Waterfront & Private Events',
    metaDescription: 'Book gourmet food truck catering in Kirkland, WA. Waterfront parties, Lake Washington corporate events, and wedding catering across King County.',
    heroHeadline: 'Boutique Food Truck Catering in Kirkland, WA',
    heroSubheadline: 'Handpicked Mobile Culinary Experiences for Lake Washington Waterfront Events, Carillon Point Summits, and Private Celebrations',
    popularCuisines: ['Artisan Wood-Fired Pizza', 'Pacific Poke & Seafood', 'Gourmet Sliders', 'Authentic Mexican Street Food', 'Crepes & Espresso', 'Churro Sundaes'],
    averagePricePerPerson: '$18 – $36 / guest',
    typicalResponseTime: '< 2 Hours',
    nearbyCitySlugs: [
      { slug: 'bellevue', name: 'Bellevue, WA' },
      { slug: 'redmond', name: 'Redmond, WA' },
      { slug: 'seattle', name: 'Seattle, WA' },
      { slug: 'bothell', name: 'Bothell, WA' },
      { slug: 'woodinville', name: 'Woodinville, WA' }
    ],
    faqs: [
      {
        question: 'Can food trucks cater waterfront park gatherings in Kirkland?',
        answer: 'Yes, subject to Kirkland Parks department guidelines for designated parking spots at Marina Park, Juanita Beach, and Heritage Park.'
      },
      {
        question: 'How do you handle trash and cleanup after food truck service?',
        answer: 'All participating vendors bring self-contained waste bins and ensure 100% cleanup of the immediate service area prior to departure.'
      },
      {
        question: 'Can we arrange cocktail or beverage trucks alongside food trucks in Kirkland?',
        answer: 'Yes, non-alcoholic mobile beverage bars and coffee trucks can be bundled directly with culinary food trucks.'
      }
    ]
  },
  'everett': {
    slug: 'everett',
    cityName: 'Everett',
    state: 'WA',
    county: 'Snohomish County',
    healthDepartment: 'Snohomish Health District / Snohomish County Health Department',
    permitFramework: 'Snohomish County Environmental Health Food Safety Permits',
    populationEstimate: '112,000+',
    majorBusinessHubs: ['Boeing Everett Production Plant', 'Port of Everett Waterfront', 'Downtown Everett Business District', 'Paine Field Aerospace Hub', 'Silver Lake Commercial Corridor'],
    popularVenues: ['Port Gardner Waterfront Plaza', 'Legion Memorial Park', 'Everett Arena Grounds', 'Forest Park Pavilion', 'Boxcar Park at Port of Everett'],
    zipCodes: ['98201', '98203', '98204', '98208'],
    metaTitle: 'Food Truck Catering Everett WA | Snohomish County Mobile Catering',
    metaDescription: 'Certified food truck catering in Everett, WA. Industrial employee lunches, waterfront gatherings, and private events across Snohomish County.',
    heroHeadline: 'Dynamic Food Truck Catering in Everett, WA',
    heroSubheadline: 'Reliable Mobile Catering Solutions for Aerospace Campuses, Waterfront Festivals, and Private Celebrations Across Snohomish County',
    popularCuisines: ['Smoked BBQ & Brisket', 'Crispy Chicken & Waffles', 'Artisan Tacos', 'Handmade Empanadas', 'Teriyaki Rice Bowls', 'Mini Doughnuts & Shakes'],
    averagePricePerPerson: '$16 – $28 / guest',
    typicalResponseTime: '< 2 Hours',
    nearbyCitySlugs: [
      { slug: 'seattle', name: 'Seattle, WA' },
      { slug: 'lynnwood', name: 'Lynnwood, WA' },
      { slug: 'snohomish', name: 'Snohomish, WA' },
      { slug: 'marysville', name: 'Marysville, WA' },
      { slug: 'bothell', name: 'Bothell, WA' },
      { slug: 'edmonds', name: 'Edmonds, WA' }
    ],
    faqs: [
      {
        question: 'Do food trucks have permits for Snohomish County Health District?',
        answer: 'Yes, our trucks operate under active Snohomish County Environmental Health mobile food permits.'
      },
      {
        question: 'Can food trucks service shift-based industrial shifts in Everett?',
        answer: 'Yes, our mobile caterers accommodate flexible shift schedules including late afternoon, graveyard, or early morning shifts.'
      },
      {
        question: 'How fast can we book catering in Everett?',
        answer: 'Standard bookings are confirmed 1 to 3 weeks ahead, with emergency/short-notice dispatch available in as little as 48 hours.'
      }
    ]
  },
  'olympia': {
    slug: 'olympia',
    cityName: 'Olympia',
    state: 'WA',
    county: 'Thurston County',
    healthDepartment: 'Thurston County Public Health & Social Services',
    permitFramework: 'Thurston County Food Protection Program Mobile Licensing',
    populationEstimate: '55,000+',
    majorBusinessHubs: ['Washington State Capitol Campus', 'Downtown Olympia Historic Waterfront', 'West Olympia Commercial Center', 'Lilly Road Medical District'],
    popularVenues: ['Percival Landing Boardwalk', 'Heritage Park Fountain Grounds', 'Squaxin Park', 'Olympia Farmers Market Plaza', 'Priest Point Pavilion'],
    zipCodes: ['98501', '98502', '98506', '98516'],
    metaTitle: 'Food Truck Catering Olympia WA | Thurston County Catering',
    metaDescription: 'Top food truck catering in Olympia, WA. Government events, weddings, private gatherings, and corporate events across Thurston County.',
    heroHeadline: 'Government & Event Food Truck Catering in Olympia, WA',
    heroSubheadline: 'Licensed Mobile Caterers Serving the Washington State Capitol Campus, Percival Landing, and South Sound Communities',
    popularCuisines: ['Artisan Wood-Fired Pizza', 'Pacific Northwest Seafood', 'Traditional Mexican Street Food', 'Farm-to-Table Bowls', 'Espresso & Pastries'],
    averagePricePerPerson: '$16 – $30 / guest',
    typicalResponseTime: '< 3 Hours',
    nearbyCitySlugs: [
      { slug: 'tacoma', name: 'Tacoma, WA' },
      { slug: 'lacey', name: 'Lacey, WA' },
      { slug: 'tumwater', name: 'Tumwater, WA' },
      { slug: 'centralia', name: 'Centralia, WA' }
    ],
    faqs: [
      {
        question: 'Can food trucks cater on Washington State Capitol Campus grounds?',
        answer: 'Yes, with standard Department of Enterprise Services (DES) event permits and required food truck health certifications.'
      },
      {
        question: 'Are trucks licensed in Thurston County?',
        answer: 'All dispatched trucks maintain Thurston County Public Health mobile food safety approvals.'
      },
      {
        question: 'Can we request environmentally sustainable packaging?',
        answer: 'Yes, Washington food trucks comply with statewide single-use plastic restrictions, offering compostable bowls, utensils, and recycled napkins.'
      }
    ]
  }
};

/**
 * Normalizes city slug (e.g. "seattle-wa" or "SEATTLE" -> "seattle")
 * and returns rich data for either known curated cities or dynamically derived Washington cities.
 */
export function getCityCateringData(rawParam: string): WACityCateringInfo {
  // Strip trailing -wa, -washington, and trim
  const cleanParam = (rawParam || '')
    .toLowerCase()
    .trim()
    .replace(/-wa$/, '')
    .replace(/-washington$/, '');

  if (WA_CURATED_CITIES[cleanParam]) {
    return WA_CURATED_CITIES[cleanParam];
  }

  // Format capitalized city name from slug
  const formattedCityName = cleanParam
    .split('-')
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ') || 'Washington';

  return {
    slug: cleanParam || 'washington',
    cityName: formattedCityName,
    state: 'WA',
    county: `${formattedCityName} Regional Area`,
    healthDepartment: `Washington Department of Health & Local County Health District`,
    permitFramework: `Washington State Mobile Food Unit Compliance (WAC 246-215)`,
    populationEstimate: 'Regional Hub',
    majorBusinessHubs: [
      `${formattedCityName} City Center`,
      `${formattedCityName} Commercial Business Park`,
      `${formattedCityName} Waterfront & Downtown District`,
      `${formattedCityName} Community Plaza`
    ],
    popularVenues: [
      `${formattedCityName} Central Community Park`,
      `${formattedCityName} Event Pavilion`,
      `${formattedCityName} Civic Plaza`
    ],
    zipCodes: ['98000', '98100', '98200'],
    metaTitle: `Food Truck Catering ${formattedCityName} WA | Mobile Event Caterers`,
    metaDescription: `Book verified food truck catering in ${formattedCityName}, WA. Licensed mobile vendors, custom menus, and instant quotes for events in Washington State.`,
    heroHeadline: `Premier Food Truck Catering in ${formattedCityName}, WA`,
    heroSubheadline: `Health-Permitted Mobile Caterers Serving Corporate Summits, Weddings, Private Parties, and Festivals Across ${formattedCityName} and Surrounding Communities`,
    popularCuisines: [
      'Artisan Street Tacos',
      'Wood-Fired Pizza',
      'Smoked Craft BBQ',
      'Pacific Northwest Seafood',
      'Asian Fusion & Rice Bowls',
      'Specialty Coffee & Desserts'
    ],
    averagePricePerPerson: '$17 – $32 / guest',
    typicalResponseTime: '< 2 Hours',
    nearbyCitySlugs: [
      { slug: 'seattle', name: 'Seattle, WA' },
      { slug: 'bellevue', name: 'Bellevue, WA' },
      { slug: 'tacoma', name: 'Tacoma, WA' },
      { slug: 'spokane', name: 'Spokane, WA' },
      { slug: 'everett', name: 'Everett, WA' }
    ],
    faqs: [
      {
        question: `How does food truck catering work in ${formattedCityName}, WA?`,
        answer: `Submit your event date, headcount, and venue location in ${formattedCityName}. Our platform matches your requirements with health-inspected food trucks that provide custom menus, arrival setup, service, and complete clean-up.`
      },
      {
        question: `Are all food trucks in ${formattedCityName} licensed and insured?`,
        answer: `Yes. All participating vendors hold verified Washington State Department of Health operating permits, local county health approvals, commissary kitchen documentation, and active $2M commercial general liability insurance.`
      },
      {
        question: `What is the cancellation or weather policy for ${formattedCityName} events?`,
        answer: `Our catering platform provides flexible contingency plans including awning protection, canopy extensions, or indoor buffet transition options depending on venue capabilities.`
      }
    ]
  };
}

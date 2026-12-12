export interface SeedGhostLocationItem {
  name: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  zone: string;
  latitude: number;
  longitude: number;
  maxTruckCapacity: number;
  operatingHours: string;
  parkingInstructions: string;
  publicCalendarEmbedUrl?: string;
  externalScheduleUrl?: string;
  icalFeedUrl?: string;
}

export interface SeedGhostTruckItem {
  name: string;
  cuisine: string;
  description: string;
  priceCategory: '$' | '$$' | '$$$';
  city: string;
  state: string;
  website?: string;
  instagram?: string;
  phone?: string;
  rating: number;
  reviewCount: number;
  promoBannerText?: string;
}

export interface MajorCityGhostPack {
  id: string;
  city: string;
  state: string;
  metroLabel: string;
  tagline: string;
  locations: SeedGhostLocationItem[];
  trucks: SeedGhostTruckItem[];
}

export const MAJOR_CITIES_GHOST_PACKS: MajorCityGhostPack[] = [
  {
    id: 'seattle-bellevue-wa',
    city: 'Seattle',
    state: 'WA',
    metroLabel: 'Seattle & Eastside, WA',
    tagline: 'South Lake Union tech plazas, Fremont breweries, and Bellevue office pods',
    locations: [
      {
        name: 'Westlake Park Food Truck Plaza',
        address: '401 Pine St, Seattle, WA 98101',
        city: 'Seattle',
        state: 'WA',
        zipCode: '98101',
        zone: 'Downtown Seattle',
        latitude: 47.6114,
        longitude: -122.3375,
        maxTruckCapacity: 6,
        operatingHours: '11:00 AM - 2:30 PM',
        parkingInstructions: 'Curbside load-in along 4th Ave plaza bay. Generator friendly.',
        externalScheduleUrl: 'https://www.seattlefoodtruck.com/schedule/westlake-park',
        publicCalendarEmbedUrl: 'https://calendar.google.com/calendar/embed?src=en.usa%23holiday%40group.v.calendar.google.com&ctz=America%2FLos_Angeles'
      },
      {
        name: 'South Lake Union Discovery Center Pod',
        address: '101 Westlake Ave N, Seattle, WA 98109',
        city: 'Seattle',
        state: 'WA',
        zipCode: '98109',
        zone: 'South Lake Union',
        latitude: 47.6195,
        longitude: -122.3386,
        maxTruckCapacity: 8,
        operatingHours: '10:30 AM - 2:30 PM',
        parkingInstructions: 'North courtyard lot adjacent to Denny Way.',
        externalScheduleUrl: 'https://www.seattlefoodtruck.com/schedule/south-lake-union'
      },
      {
        name: 'Fremont Brewing Urban Beer Garden Lot',
        address: '1050 N 34th St, Seattle, WA 98103',
        city: 'Seattle',
        state: 'WA',
        zipCode: '98103',
        zone: 'Fremont',
        latitude: 47.6490,
        longitude: -122.3444,
        maxTruckCapacity: 3,
        operatingHours: '12:00 PM - 9:00 PM',
        parkingInstructions: 'East curb bay outside beer garden patio entrance.',
        externalScheduleUrl: 'https://www.fremontbrewing.com/urban-beer-garden'
      },
      {
        name: 'Bellevue City Hall Plaza Rotation',
        address: '450 110th Ave NE, Bellevue, WA 98004',
        city: 'Bellevue',
        state: 'WA',
        zipCode: '98004',
        zone: 'Downtown Bellevue',
        latitude: 47.6148,
        longitude: -122.1934,
        maxTruckCapacity: 5,
        operatingHours: '11:00 AM - 2:00 PM',
        parkingInstructions: 'Upper civic plaza turnaround near transit center.'
      }
    ],
    trucks: [
      {
        name: 'Marination Mobile (Ma Kai)',
        cuisine: 'Hawaiian-Korean Fusion',
        description: 'Iconic Seattle Curbside kitchen serving Kalbi beef tacos, spam sliders, and kimchi quesadillas.',
        priceCategory: '$$',
        city: 'Seattle',
        state: 'WA',
        website: 'https://marinationmobile.com',
        instagram: 'curbsidehawaii',
        phone: '(206) 327-9860',
        rating: 4.9,
        reviewCount: 412,
        promoBannerText: 'Aloha Sliders & Nunya Sauce Daily'
      },
      {
        name: 'Where Ya At Matt',
        cuisine: 'New Orleans Cajun & Po-Boys',
        description: 'Authentic New Orleans soul food, cornmeal-crusted catfish po-boys, jambalaya, and hot powdered beignets.',
        priceCategory: '$$',
        city: 'Seattle',
        state: 'WA',
        website: 'https://whereyaatmatt.com',
        instagram: 'whereyaatmatt',
        phone: '(206) 499-8242',
        rating: 4.8,
        reviewCount: 328,
        promoBannerText: 'Fresh Quarter Beignets & Fried Oyster Po-Boys'
      },
      {
        name: 'Tacos Chukis Roaming Kitchen',
        cuisine: 'Tijuana Street Tacos',
        description: 'House adobada pork shaved off the trompo with grilled pineapple, guacamole, and mulitas.',
        priceCategory: '$',
        city: 'Seattle',
        state: 'WA',
        instagram: 'tacoschukis',
        phone: '(206) 328-4447',
        rating: 4.9,
        reviewCount: 510,
        promoBannerText: 'Signature House Tacos Chukis with Melted Cheese'
      },
      {
        name: 'Yumbit Bao & Dumplings',
        cuisine: 'Taiwanese Gua Bao',
        description: 'Fluffy handmade steamed buns stuffed with braised pork belly, crispy chicken, and pickled mustard greens.',
        priceCategory: '$$',
        city: 'Bellevue',
        state: 'WA',
        instagram: 'yumbitseattle',
        phone: '(425) 298-6155',
        rating: 4.7,
        reviewCount: 194,
        promoBannerText: 'Combo Box: 2 Gua Bao + Truffle Fries'
      }
    ]
  },
  {
    id: 'portland-or',
    city: 'Portland',
    state: 'OR',
    metroLabel: 'Portland, OR',
    tagline: 'Hawthorne Asylum, Prost Marketplace, and Pioneer Courthouse Square pods',
    locations: [
      {
        name: 'Hawthorne Asylum Food Cart Pod',
        address: '1080 SE Madison St, Portland, OR 97214',
        city: 'Portland',
        state: 'OR',
        zipCode: '97214',
        zone: 'Central Eastside / Hawthorne',
        latitude: 45.5128,
        longitude: -122.6548,
        maxTruckCapacity: 18,
        operatingHours: '11:00 AM - 10:00 PM',
        parkingInstructions: 'Covered fire-pit courtyard at SE 11th & Madison.',
        externalScheduleUrl: 'https://www.travelportland.com/culture/food-cart-pods/'
      },
      {
        name: 'Prost! Marketplace Mississippi Pod',
        address: '4237 N Mississippi Ave, Portland, OR 97217',
        city: 'Portland',
        state: 'OR',
        zipCode: '97217',
        zone: 'North Mississippi',
        latitude: 45.5542,
        longitude: -122.6756,
        maxTruckCapacity: 10,
        operatingHours: '11:00 AM - 9:00 PM',
        parkingInstructions: 'Corner courtyard next to German bierhalle patio.'
      },
      {
        name: 'Pioneer Courthouse Square Carts',
        address: '701 SW 6th Ave, Portland, OR 97204',
        city: 'Portland',
        state: 'OR',
        zipCode: '97204',
        zone: 'Downtown Portland',
        latitude: 45.5189,
        longitude: -122.6793,
        maxTruckCapacity: 6,
        operatingHours: '10:30 AM - 4:00 PM',
        parkingInstructions: 'SW Broadway & Yamhill brick plaza bays.',
        externalScheduleUrl: 'https://thesquarepdx.org/food-carts/'
      }
    ],
    trucks: [
      {
        name: 'Nong’s Khao Man Gai Cart',
        cuisine: 'Thai Chicken & Rice',
        description: 'Poached organic chicken over jasmine rice simmered in aromatic stock with ginger-soy chili sauce.',
        priceCategory: '$$',
        city: 'Portland',
        state: 'OR',
        website: 'https://khaomangai.com',
        instagram: 'nongskhaomangai',
        phone: '(503) 740-2907',
        rating: 4.9,
        reviewCount: 640,
        promoBannerText: 'Portland Classic Khao Man Gai Wrapped in Butcher Paper'
      },
      {
        name: 'Matt’s BBQ Cart',
        cuisine: 'Texas Craft Barbecue',
        description: 'Central Texas oak-smoked brisket, jalapeño cheddar sausage, and house-made queso mac and cheese.',
        priceCategory: '$$',
        city: 'Portland',
        state: 'OR',
        website: 'https://mattsbbqpdx.com',
        instagram: 'mattsbbqpdx',
        phone: '(503) 504-0870',
        rating: 4.9,
        reviewCount: 520,
        promoBannerText: 'Sliced Prime Brisket & Pork Belly Burnt Ends'
      },
      {
        name: 'Bake on the Run',
        cuisine: 'Guyanese Caribbean Street Food',
        description: 'Crispy savory Guyanese bakes filled with saltfish, curried chickpeas, tamarind sauce, and cassava balls.',
        priceCategory: '$',
        city: 'Portland',
        state: 'OR',
        instagram: 'bakeontherun',
        rating: 4.8,
        reviewCount: 275,
        promoBannerText: 'Warm Stuffed Guyanese Bakes & Ginger Beer'
      }
    ]
  },
  {
    id: 'austin-tx',
    city: 'Austin',
    state: 'TX',
    metroLabel: 'Austin, TX',
    tagline: 'South Congress trailer parks, Barton Springs picnic hubs, and East 6th yards',
    locations: [
      {
        name: 'The Picnic Barton Springs Food Trailer Park',
        address: '1720 Barton Springs Rd, Austin, TX 78704',
        city: 'Austin',
        state: 'TX',
        zipCode: '78704',
        zone: 'Zilker / Barton Springs',
        latitude: 30.2618,
        longitude: -97.7634,
        maxTruckCapacity: 10,
        operatingHours: '11:00 AM - 9:00 PM',
        parkingInstructions: 'Paved food trailer park with shaded pavilion dining and guest parking.',
        externalScheduleUrl: 'https://www.thepicnicaustin.com'
      },
      {
        name: 'Arbor Food Park East 12th',
        address: '1103 E 12th St, Austin, TX 78702',
        city: 'Austin',
        state: 'TX',
        zipCode: '78702',
        zone: 'East Austin',
        latitude: 30.2725,
        longitude: -97.7279,
        maxTruckCapacity: 7,
        operatingHours: '11:00 AM - 11:00 PM',
        parkingInstructions: 'Live oak shaded courtyard along East 12th corridor.'
      },
      {
        name: 'Rainey Street Container Bar & Trailer Yard',
        address: '90 Rainey St, Austin, TX 78701',
        city: 'Austin',
        state: 'TX',
        zipCode: '78701',
        zone: 'Rainey Street District',
        latitude: 30.2589,
        longitude: -97.7385,
        maxTruckCapacity: 6,
        operatingHours: '12:00 PM - 12:00 AM',
        parkingInstructions: 'South alleyway load-in prior to 11:00 AM daily.'
      }
    ],
    trucks: [
      {
        name: 'Veracruz All Natural Trailer',
        cuisine: 'Authentic Mexican & Migas Tacos',
        description: 'Austin legend famous for handmade corn tortillas, migas poblanas tacos, grilled al pastor, and fresh aguas frescas.',
        priceCategory: '$',
        city: 'Austin',
        state: 'TX',
        website: 'https://veracruzallnatural.com',
        instagram: 'veracruzallnatural',
        phone: '(512) 981-1760',
        rating: 4.9,
        reviewCount: 890,
        promoBannerText: 'World-Famous Migas Tacos & Fresh Watermelon Agua Fresca'
      },
      {
        name: 'Cuantos Tacos',
        cuisine: 'Mexico City Street Suadero',
        description: 'Longaniza, suadero confit brisket, cachete, and campechano street tacos served on double nixtamal tortillas.',
        priceCategory: '$',
        city: 'Austin',
        state: 'TX',
        instagram: 'cuantostacos512',
        rating: 4.9,
        reviewCount: 465,
        promoBannerText: 'Mix & Match CDMX Street Taco Platter'
      },
      {
        name: 'Spicy Boys Fried Chicken Truck',
        cuisine: 'Pan-Asian Crispy Fried Chicken',
        description: 'Boneless thigh nuggets and OG spicy chicken sandwiches with papaya salad, Thai basil ranch, and tater tots.',
        priceCategory: '$$',
        city: 'Austin',
        state: 'TX',
        website: 'https://spicyboyschicken.com',
        instagram: 'spicyboyschicken',
        rating: 4.8,
        reviewCount: 380,
        promoBannerText: 'OG Spicy Chicken Sandwich + Som Tum Slaw'
      }
    ]
  },
  {
    id: 'los-angeles-ca',
    city: 'Los Angeles',
    state: 'CA',
    metroLabel: 'Los Angeles, CA',
    tagline: 'Miracle Mile LACMA row, Arts District breweries, and Santa Monica Ocean Park lots',
    locations: [
      {
        name: 'Wilshire Miracle Mile Food Truck Row (LACMA)',
        address: '5900 Wilshire Blvd, Los Angeles, CA 90036',
        city: 'Los Angeles',
        state: 'CA',
        zipCode: '90036',
        zone: 'Miracle Mile',
        latitude: 34.0630,
        longitude: -118.3581,
        maxTruckCapacity: 10,
        operatingHours: '11:00 AM - 3:30 PM',
        parkingInstructions: 'South curb along Wilshire Blvd directly across from Urban Light installation.'
      },
      {
        name: 'Smorgasburg ROW DTLA Sunday Market Lot',
        address: '777 S Alameda St, Los Angeles, CA 90021',
        city: 'Los Angeles',
        state: 'CA',
        zipCode: '90021',
        zone: 'Arts District DTLA',
        latitude: 34.0328,
        longitude: -118.2398,
        maxTruckCapacity: 20,
        operatingHours: '10:00 AM - 4:00 PM',
        parkingInstructions: 'Produce market tarmac gate #3 along Alameda St.',
        externalScheduleUrl: 'https://la.smorgasburg.com'
      },
      {
        name: 'Santa Monica Victorian Main Street Lot',
        address: '2612 Main St, Santa Monica, CA 90405',
        city: 'Los Angeles',
        state: 'CA',
        zipCode: '90405',
        zone: 'Santa Monica / Ocean Park',
        latitude: 34.0014,
        longitude: -118.4832,
        maxTruckCapacity: 8,
        operatingHours: '5:00 PM - 9:30 PM',
        parkingInstructions: 'Heritage museum brick lot at Main & Ocean Park Blvd.'
      }
    ],
    trucks: [
      {
        name: 'Kogi BBQ Taco Truck',
        cuisine: 'Korean-Mexican Street Fusion',
        description: 'Chef Roy Choi’s pioneering LA taco truck serving caramelized short rib tacos, blackjack quesadillas, and calamari.',
        priceCategory: '$',
        city: 'Los Angeles',
        state: 'CA',
        website: 'https://kogibbq.com',
        instagram: 'kogibbq',
        rating: 4.9,
        reviewCount: 1240,
        promoBannerText: 'Short Rib Tacos & Kogi Kimchi Quesadillas'
      },
      {
        name: 'Mariscos Jalisco Original Truck',
        cuisine: 'Sinaloan Seafood & Tacos de Camarón',
        description: 'Crispy fried shrimp tacos topped with fresh avocado slices and spicy tomatillo aguachile salsa.',
        priceCategory: '$',
        city: 'Los Angeles',
        state: 'CA',
        instagram: 'mariscosjalisco',
        phone: '(323) 528-6701',
        rating: 4.9,
        reviewCount: 980,
        promoBannerText: 'Award-Winning Crispy Tacos de Camarón & Ceviche'
      },
      {
        name: 'Leo’s Tacos Truck',
        cuisine: 'Al Pastor Street Taqueria',
        description: 'Flame-roasted al pastor carved straight off the vertical spit onto warm handmade corn tortillas with pineapple.',
        priceCategory: '$',
        city: 'Los Angeles',
        state: 'CA',
        website: 'https://leostacostruck.com',
        instagram: 'leostacostruck',
        rating: 4.8,
        reviewCount: 850,
        promoBannerText: 'Late-Night Trompo Al Pastor & Suadero Mulitas'
      }
    ]
  },
  {
    id: 'new-york-ny',
    city: 'New York',
    state: 'NY',
    metroLabel: 'New York City, NY',
    tagline: 'Midtown 6th Ave lunch row, Union Square West, and DUMBO Brooklyn plazas',
    locations: [
      {
        name: 'Midtown 6th Ave & 50th Street Curb Hub',
        address: '1251 Avenue of the Americas, New York, NY 10020',
        city: 'New York',
        state: 'NY',
        zipCode: '10020',
        zone: 'Midtown Manhattan',
        latitude: 40.7597,
        longitude: -73.9808,
        maxTruckCapacity: 6,
        operatingHours: '11:00 AM - 3:00 PM',
        parkingInstructions: 'West curb of 6th Ave between W 49th & W 51st Streets.',
        externalScheduleUrl: 'https://www.nycfoodtrucks.org'
      },
      {
        name: 'Union Square West Food Truck Lineup',
        address: '31 Union Square W, New York, NY 10003',
        city: 'New York',
        state: 'NY',
        zipCode: '10003',
        zone: 'Union Square',
        latitude: 40.7366,
        longitude: -73.9906,
        maxTruckCapacity: 5,
        operatingHours: '11:00 AM - 4:00 PM',
        parkingInstructions: 'Broadway & E 16th St northwest plaza perimeter.'
      },
      {
        name: 'DUMBO Archway & Manhattan Bridge Lot',
        address: '155 Water St, Brooklyn, NY 11201',
        city: 'New York',
        state: 'NY',
        zipCode: '11201',
        zone: 'DUMBO Brooklyn',
        latitude: 40.7027,
        longitude: -73.9888,
        maxTruckCapacity: 5,
        operatingHours: '11:00 AM - 3:30 PM',
        parkingInstructions: 'Cobblestone triangle at Anchorage Pl & Pearl St.'
      }
    ],
    trucks: [
      {
        name: 'Birria-Landia NYC Truck',
        cuisine: 'Tijuana Beef Birria & Consomé',
        description: 'Rich slow-braised beef birria tacos dipped in red chile oil, tostadas, and steaming cups of consomé.',
        priceCategory: '$',
        city: 'New York',
        state: 'NY',
        instagram: 'birrialandia',
        rating: 4.9,
        reviewCount: 910,
        promoBannerText: 'Quesabirria Tacos + Rich Beef Consomé Dip'
      },
      {
        name: 'Wafels & Dinges Yellow Truck',
        cuisine: 'Belgian Liege Waffles & Speculoos',
        description: 'Warm caramelized pearl-sugar Belgian waffles topped with spekuloos cookie butter, strawberries, and whipped cream.',
        priceCategory: '$$',
        city: 'New York',
        state: 'NY',
        website: 'https://wafels.com',
        instagram: 'wafelsanddinges',
        rating: 4.8,
        reviewCount: 670,
        promoBannerText: 'De Throwdown Wafel with Spekuloos & Belgian Fudge'
      },
      {
        name: 'Uncle Gussy’s Greek Kitchen Truck',
        cuisine: 'Authentic Greek Souvlaki & Gyros',
        description: 'Midtown staple serving charcoal-grilled pork and chicken souvlaki, hand-stacked gyro pitas, and lemon potatoes.',
        priceCategory: '$$',
        city: 'New York',
        state: 'NY',
        website: 'https://unclegussys.com',
        instagram: 'unclegussys',
        rating: 4.8,
        reviewCount: 540,
        promoBannerText: 'Charcoal Souvlaki Platter over Greek Lemon Rice'
      }
    ]
  },
  {
    id: 'chicago-il',
    city: 'Chicago',
    state: 'IL',
    metroLabel: 'Chicago, IL',
    tagline: 'Daley Plaza Loop stands, Willis Tower Wacker Drive, and Fulton Market',
    locations: [
      {
        name: 'Daley Plaza Loop Food Truck Stand',
        address: '50 W Washington St, Chicago, IL 60602',
        city: 'Chicago',
        state: 'IL',
        zipCode: '60602',
        zone: 'The Loop',
        latitude: 41.8842,
        longitude: -87.6301,
        maxTruckCapacity: 6,
        operatingHours: '10:30 AM - 2:30 PM',
        parkingInstructions: 'Designated City of Chicago food truck zone on Dearborn &clark.',
        externalScheduleUrl: 'https://www.chicago.gov/city/en/depts/bacp/supp_info/mobile_food_vendor.html'
      },
      {
        name: 'Willis Tower South Wacker Curb Zone',
        address: '233 S Wacker Dr, Chicago, IL 60606',
        city: 'Chicago',
        state: 'IL',
        zipCode: '60606',
        zone: 'West Loop / Wacker',
        latitude: 41.8789,
        longitude: -87.6359,
        maxTruckCapacity: 5,
        operatingHours: '11:00 AM - 2:00 PM',
        parkingInstructions: 'Adams St & Wacker Dr designated food truck bay.'
      }
    ],
    trucks: [
      {
        name: 'The Fat Shallot Gourmet Sandwiches',
        cuisine: 'Artisanal Toasted Sandwiches & Fries',
        description: 'Classic Chicago food truck famous for truffle BLTs on challah, grilled cheese with caramelized onions, and spicy sesame fries.',
        priceCategory: '$$',
        city: 'Chicago',
        state: 'IL',
        website: 'https://thefatshallot.com',
        instagram: 'thefatshallot',
        rating: 4.8,
        reviewCount: 430,
        promoBannerText: 'Truffle BLT + Hand-Cut Herb Fries'
      },
      {
        name: 'Aztec Dave’s Cantina Truck',
        cuisine: 'Chicago Street Tacos & Elotes',
        description: 'Skirt steak asada tacos, crispy Dorilocos, loaded Mexican street corn in a cup, and horchata.',
        priceCategory: '$$',
        city: 'Chicago',
        state: 'IL',
        instagram: 'aztecdaves',
        rating: 4.8,
        reviewCount: 315,
        promoBannerText: 'Carne Asada Burrito & Loaded Street Elote'
      }
    ]
  },
  {
    id: 'miami-fl',
    city: 'Miami',
    state: 'FL',
    metroLabel: 'Miami, FL',
    tagline: 'Wynwood Arts District beer gardens, Brickell courtyard hubs, and Little Havana',
    locations: [
      {
        name: 'Wynwood Marketplace Deck & Truck Yard',
        address: '2250 NW 2nd Ave, Miami, FL 33127',
        city: 'Miami',
        state: 'FL',
        zipCode: '33127',
        zone: 'Wynwood Arts District',
        latitude: 25.7988,
        longitude: -80.1991,
        maxTruckCapacity: 8,
        operatingHours: '12:00 PM - 11:00 PM',
        parkingInstructions: 'Enter via NW 22nd Lane mural courtyard.'
      },
      {
        name: 'Brickell City Centre Food Truck Promenade',
        address: '701 S Miami Ave, Miami, FL 33131',
        city: 'Miami',
        state: 'FL',
        zipCode: '33131',
        zone: 'Brickell Financial District',
        latitude: 25.7672,
        longitude: -80.1932,
        maxTruckCapacity: 5,
        operatingHours: '11:30 AM - 3:00 PM',
        parkingInstructions: 'South Miami Ave palm promenade bays.'
      }
    ],
    trucks: [
      {
        name: 'Ms. Cheezious Grilled Cheese Truck',
        cuisine: 'Gourmet Melts & Miami Comfort',
        description: 'Croqueta Monsieur melts, Frito Pie melts, and Southern fried chicken & waffle grilled cheese sandwiches.',
        priceCategory: '$$',
        city: 'Miami',
        state: 'FL',
        website: 'https://mscheezious.com',
        instagram: 'mscheezious',
        rating: 4.8,
        reviewCount: 515,
        promoBannerText: 'Croqueta Monsieur & Crabby Cheese Melt'
      },
      {
        name: 'Caja Caliente Cuban Tacos',
        cuisine: 'Cuban-Fusion Lechon & Vaca Frita',
        description: 'Original Miami Cuban tacos filled with slow-roasted lechon pork, vaca frita, maduros, and crispy octopulpito.',
        priceCategory: '$$',
        city: 'Miami',
        state: 'FL',
        website: 'https://caja-caliente.com',
        instagram: 'cajacaliente',
        rating: 4.9,
        reviewCount: 440,
        promoBannerText: 'Original Lechon Cuban Tacos & Tamal En Cazuela'
      }
    ]
  },
  {
    id: 'denver-co',
    city: 'Denver',
    state: 'CO',
    metroLabel: 'Denver, CO',
    tagline: 'Civic Center Eats park rally, RiNo Art District taprooms, and Union Station',
    locations: [
      {
        name: 'Civic Center EATS Amphitheater Rally',
        address: '101 W 14th Ave, Denver, CO 80204',
        city: 'Denver',
        state: 'CO',
        zipCode: '80204',
        zone: 'Civic Center Park',
        latitude: 39.7392,
        longitude: -104.9889,
        maxTruckCapacity: 16,
        operatingHours: '11:00 AM - 2:00 PM',
        parkingInstructions: 'Greek Theater promenade circle between Broadway & Bannock.',
        externalScheduleUrl: 'https://civiccenterpark.org/events/civic-center-eats/'
      },
      {
        name: 'RiNo Improper City Truck Yard',
        address: '3201 Walnut St, Denver, CO 80205',
        city: 'Denver',
        state: 'CO',
        zipCode: '80205',
        zone: 'RiNo Art District',
        latitude: 39.7654,
        longitude: -104.9789,
        maxTruckCapacity: 5,
        operatingHours: '12:00 PM - 10:00 PM',
        parkingInstructions: 'Gravel patio food truck bays with 50A shore power hookups.',
        externalScheduleUrl: 'https://impropercity.com'
      }
    ],
    trucks: [
      {
        name: 'Quiero Arepas Venezuelan Kitchen',
        cuisine: 'Gluten-Free Venezuelan Arepas',
        description: 'Crisp stone-ground white corn arepas stuffed with Reina Pepiada chicken avocado salad, pabellón beef, and sweet plantains.',
        priceCategory: '$$',
        city: 'Denver',
        state: 'CO',
        website: 'https://quieroarepas.com',
        instagram: 'quieroarepas',
        rating: 4.9,
        reviewCount: 390,
        promoBannerText: '100% Gluten-Free Stuffed Corn Arepas & Yuca Fries'
      },
      {
        name: 'Machete Tequila + Tacos Roamer',
        cuisine: 'Colorado Artisan Street Tacos',
        description: 'Char-grilled steak, pork belly al pastor, and crispy beer-battered fish tacos with roasted habanero salsas.',
        priceCategory: '$$',
        city: 'Denver',
        state: 'CO',
        instagram: 'machetedenver',
        rating: 4.7,
        reviewCount: 280,
        promoBannerText: '3 Artisan Street Tacos + Chips & Queso Blanco'
      }
    ]
  }
];

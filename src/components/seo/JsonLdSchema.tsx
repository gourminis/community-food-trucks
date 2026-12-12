import React from 'react';

export interface JsonLdSchemaProps {
  businessName?: string;
  url?: string;
  telephone?: string;
  email?: string;
  description?: string;
  streetAddress?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
  priceRange?: string;
  serviceAreas?: string[];
}

export function JsonLdSchema({
  businessName = 'Bellevue & Washington Food Truck Catering Marketplace',
  url = 'https://www.communityfoodtrucks.com',
  telephone = '+1-425-555-0199',
  email = 'catering@communityfoodtrucks.com',
  description = "Washington State's premier on-demand mobile food truck catering marketplace. Connecting corporate event planners, wedding coordinators, tech campuses, and private event hosts with health-certified, licensed mobile food vendors across King, Pierce, Snohomish, and Spokane counties.",
  streetAddress = '10900 NE 4th St, Suite 2300',
  city = 'Bellevue',
  state = 'WA',
  postalCode = '98004',
  latitude = 47.6149,
  longitude = -122.1938,
  priceRange = '$$',
  serviceAreas = [
    'King County, WA',
    'Pierce County, WA',
    'Snohomish County, WA',
    'Spokane County, WA',
    'Thurston County, WA',
    'Seattle, WA',
    'Bellevue, WA',
    'Redmond, WA',
    'Kirkland, WA',
    'Tacoma, WA',
    'Everett, WA',
    'Spokane, WA',
    'Olympia, WA',
    'Renton, WA',
    'Bothell, WA'
  ]
}: JsonLdSchemaProps) {
  const schemaData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['LocalBusiness', 'FoodEstablishment'],
        '@id': `${url}/#organization`,
        'name': businessName,
        'alternateName': 'Bellevue Food Trucks Catering Network',
        'url': url,
        'logo': `${url}/favicon.ico`,
        'image': `${url}/assets/hero-catering.jpg`,
        'description': description,
        'telephone': telephone,
        'email': email,
        'priceRange': priceRange,
        'currenciesAccepted': 'USD',
        'paymentAccepted': 'Credit Card, ACH, Corporate Purchase Order, Direct Deposit, Apple Pay',
        'address': {
          '@type': 'PostalAddress',
          'streetAddress': streetAddress,
          'addressLocality': city,
          'addressRegion': state,
          'postalCode': postalCode,
          'addressCountry': 'US'
        },
        'geo': {
          '@type': 'GeoCoordinates',
          'latitude': latitude,
          'longitude': longitude
        },
        'areaServed': serviceAreas.map((area) => ({
          '@type': area.includes('County') ? 'AdministrativeArea' : 'City',
          'name': area,
          'containedInPlace': {
            '@type': 'State',
            'name': 'Washington',
            'alternateName': 'WA'
          }
        })),
        'openingHoursSpecification': [
          {
            '@type': 'OpeningHoursSpecification',
            'dayOfWeek': [
              'Monday',
              'Tuesday',
              'Wednesday',
              'Thursday',
              'Friday',
              'Saturday',
              'Sunday'
            ],
            'opens': '06:00',
            'closes': '23:00'
          }
        ],
        'makesOffer': [
          {
            '@type': 'Offer',
            'name': 'Corporate Food Truck Catering',
            'description': 'On-site mobile catering for corporate lunches, summits, employee appreciation, and tech campuses in Washington State.'
          },
          {
            '@type': 'Offer',
            'name': 'Wedding & Reception Food Truck Catering',
            'description': 'Curated culinary truck fleets and boutique menus for outdoor weddings and receptions throughout Washington.'
          },
          {
            '@type': 'Offer',
            'name': 'Multi-Truck Festival & Municipal Event Bidding',
            'description': 'Programmatic RFP dispatch and multi-truck fleet management for high-capacity festivals and campus gatherings.'
          }
        ]
      },
      {
        '@type': 'Service',
        '@id': `${url}/#catering-service`,
        'serviceType': 'Mobile Food Truck Catering & Event Services',
        'provider': {
          '@id': `${url}/#organization`
        },
        'areaServed': {
          '@type': 'State',
          'name': 'Washington',
          'sameAs': 'https://en.wikipedia.org/wiki/Washington_(state)'
        },
        'hasOfferCatalog': {
          '@type': 'OfferCatalog',
          'name': 'Washington State Mobile Catering Solutions',
          'itemListElement': [
            {
              '@type': 'OfferCatalog',
              'name': 'Corporate & Tech Campus Services',
              'itemListElement': [
                {
                  '@type': 'Offer',
                  'itemOffered': {
                    '@type': 'Service',
                    'name': 'Employee Appreciation Lunches & Tech Summits'
                  }
                }
              ]
            },
            {
              '@type': 'OfferCatalog',
              'name': 'Private Parties & Weddings',
              'itemListElement': [
                {
                  '@type': 'Offer',
                  'itemOffered': {
                    '@type': 'Service',
                    'name': 'Boutique Food Truck Clusters & Custom Menus'
                  }
                }
              ]
            }
          ]
        }
      }
    ]
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaData) }}
    />
  );
}

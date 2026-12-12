import { Schedule, Truck } from '../types';

/**
 * Resolves the active special offer text to display on a shift/booking/location card.
 *
 * Rules:
 * 1. If the shift itself has an explicit `promoDeal` or `specialOffer`, return it.
 * 2. If the truck has `specialOffersEnabled === false`, return `null`.
 * 3. Only display a truck-level offer when an actual `promoBannerText` headline is configured —
 *    never show a bare default `"Special Offer"` badge when no offer text is set.
 */
export function getActiveSpecialOfferLabel(
  truck?: Partial<Truck> | null,
  schedule?: Partial<Schedule> | Record<string, any> | null
): string | null {
  const shiftDeal = String(
    (schedule as any)?.promoDeal || (schedule as any)?.specialOffer || ''
  ).trim();
  if (shiftDeal) return shiftDeal;

  if (!truck || truck.specialOffersEnabled === false) return null;

  const bannerText = String(truck.promoBannerText || '').trim();
  if (!bannerText) return null;

  const badgeText = String(truck.promotionalBadge || '').trim();
  const isGenericBadge =
    !badgeText || badgeText.toLowerCase() === 'special offer';

  return isGenericBadge ? bannerText : `${badgeText}: ${bannerText}`;
}

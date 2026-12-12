import { z } from 'zod';

export const cateringInquirySchema = z.object({
  clientName: z
    .string()
    .trim()
    .min(2, { message: 'Organizer name must be at least 2 characters long.' }),
  
  clientEmail: z
    .string()
    .trim()
    .email({ message: 'Please enter a valid email address (e.g. name@company.com).' }),
  
  clientPhone: z
    .string()
    .trim()
    .refine((val) => {
      const cleanDigits = val.replace(/\D/g, '');
      return cleanDigits.length >= 10;
    }, { message: 'Please enter a valid 10-digit mobile phone number.' }),

  venueStreet: z
    .string()
    .trim()
    .min(3, { message: 'Street address or venue location is required.' }),
  
  venueSuite: z.string().trim().optional().default(''),
  
  venueCity: z
    .string()
    .trim()
    .min(2, { message: 'City is required (e.g. Bellevue, Redmond).' }),
  
  venueState: z
    .string()
    .trim()
    .min(2, { message: 'State abbreviation is required (e.g. WA).' }),
  
  venueZip: z
    .string()
    .trim()
    .min(5, { message: 'Please enter a valid 5-digit ZIP code.' }),

  eventAddress: z
    .string()
    .trim()
    .min(5, { message: 'Please provide a complete event location address.' }),

  eventTypeCategory: z.enum(['PRIVATE_CATERING', 'PUBLIC_EVENT']),
  
  eventType: z
    .string()
    .trim()
    .min(1, { message: 'Please select an event type.' }),

  headcount: z.coerce.number().min(1, { message: 'Please enter a valid guest count (at least 1 guest).' }),
  
  budgetType: z.enum(['PER_PERSON', 'TOTAL', 'NO_BUDGET']),
  
  budgetAmount: z.coerce.number().min(0, { message: 'Target budget amount cannot be negative.' }),

  serviceDate: z
    .string()
    .trim()
    .min(1, { message: 'Please select a valid event date.' }),

  serviceStartTime: z
    .string()
    .trim()
    .min(1, { message: 'Please select a service start time.' }),

  serviceEndTime: z
    .string()
    .trim()
    .min(1, { message: 'Please select a service end time.' }),

  drinksNeeded: z.boolean().default(true),
  dietaryPreferences: z.array(z.string()).default([]),
  specialRequests: z.string().trim().optional().default(''),
  customEventDescription: z.string().trim().optional().default(''),
  parkingDetails: z.string().trim().optional().default(''),
  loadInInstructions: z.string().trim().optional().default(''),
  speedOfService: z.string().trim().optional().default('standard'),
  acceleratedThroughput: z.boolean().default(false),
  organizationName: z.string().trim().optional().default(''),
  additionalTimeSlots: z.array(z.object({
    id: z.string(),
    label: z.string(),
    startTime: z.string(),
    endTime: z.string()
  })).default([])
}).refine((data) => {
  if (data.budgetType !== 'NO_BUDGET' && (!data.budgetAmount || data.budgetAmount < 1)) {
    return false;
  }
  return true;
}, {
  message: 'Target budget amount must be greater than $0.',
  path: ['budgetAmount']
}).refine((data) => {
  // 1. Strict past date lockout validation
  if (data.serviceDate) {
    const todayStr = new Date().toISOString().split('T')[0];
    if (data.serviceDate < todayStr) {
      return false;
    }
  }
  return true;
}, {
  message: 'Event date cannot be in the past. Please select today or a future date.',
  path: ['serviceDate']
}).refine((data) => {
  if (data.serviceDate && data.serviceStartTime && data.serviceEndTime) {
    const startObj = new Date(`${data.serviceDate}T${data.serviceStartTime}`);
    const endObj = new Date(`${data.serviceDate}T${data.serviceEndTime}`);
    if (!isNaN(startObj.getTime()) && !isNaN(endObj.getTime())) {
      return endObj.getTime() > startObj.getTime();
    }
  }
  return true;
}, {
  message: 'Service end time must be after service start time.',
  path: ['serviceEndTime']
});

export type CateringInquirySchemaInput = z.infer<typeof cateringInquirySchema>;

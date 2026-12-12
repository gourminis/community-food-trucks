/**
 * FIRESTORE DATA SANITIZER UTILITY
 * Programmatically intercepts, scrubs, and normalizes payloads before dispatching to Firestore.
 * Prevents "Unsupported field value: undefined" runtime exceptions across financial ledger & billing pipelines.
 */

export interface SanitizerOptions {
  /**
   * If true, converts 'undefined' property values to explicit 'null' primitives.
   * If false, deletes the key holding 'undefined'. Defaults to true for standard document consistency.
   */
  convertUndefinedToNull?: boolean;
  /**
   * Context description string used for structured telemetry logs.
   */
  contextName?: string;
  /**
   * Whether to output dev console warning logs when undefined fields are scrubbed. Defaults to true.
   */
  logWarnings?: boolean;
}

/**
 * RECURSIVE DATA SCRUBBER
 * Accepts any JavaScript data object or array, iterates through top-level and nested key-value pairs,
 * and programmatically converts 'undefined' values to explicit 'null' or strips them.
 */
export function sanitizeFirestorePayload<T = any>(
  obj: T,
  options: SanitizerOptions = {}
): T {
  const {
    convertUndefinedToNull = true,
    contextName = 'FirestorePayload',
    logWarnings = true
  } = options;

  const scrubbedKeys: string[] = [];

  function recursiveScrub(val: any, currentPath: string = ''): any {
    if (val === undefined) {
      if (currentPath) scrubbedKeys.push(currentPath);
      return convertUndefinedToNull ? null : undefined;
    }

    if (val === null || typeof val !== 'object') {
      return val;
    }

    // Skip special objects like Date instances or custom class instances (e.g. FieldValue)
    if (val instanceof Date) {
      return val;
    }

    if (
      val.constructor &&
      val.constructor.name &&
      val.constructor.name !== 'Object' &&
      val.constructor.name !== 'Array'
    ) {
      return val;
    }

    if (Array.isArray(val)) {
      return val.map((item, idx) => recursiveScrub(item, `${currentPath}[${idx}]`));
    }

    const cleanedObj: Record<string, any> = {};
    for (const key of Object.keys(val)) {
      const fieldPath = currentPath ? `${currentPath}.${key}` : key;
      const rawVal = val[key];

      if (rawVal === undefined) {
        scrubbedKeys.push(fieldPath);
        if (convertUndefinedToNull) {
          cleanedObj[key] = null;
        }
      } else {
        cleanedObj[key] = recursiveScrub(rawVal, fieldPath);
      }
    }

    return cleanedObj;
  }

  const sanitized = recursiveScrub(obj);

  if (scrubbedKeys.length > 0 && logWarnings) {
    console.warn(
      `[FirestoreDataSanitizer] 🛡️ Scrubbed ${scrubbedKeys.length} 'undefined' field(s) in '${contextName}':`,
      scrubbedKeys
    );
  }

  return sanitized;
}

/**
 * COMPILED BILLING PROFILE SNAPSHOT CLEANER
 * Specific domain sanitizer for truck_billing_profiles and truck_stripe_accounts.
 */
export function sanitizeBillingProfilePayload<T extends Record<string, any>>(payload: T): T {
  // First run general recursive scrubber
  const baseScrubbed: Record<string, any> = sanitizeFirestorePayload(payload, {
    contextName: 'TruckBillingProfile',
    convertUndefinedToNull: true,
    logWarnings: true
  });

  // Apply explicit domain boolean defaults for billing attributes
  if (baseScrubbed.autoPaySpotFees !== undefined && baseScrubbed.autoPaySpotFees !== null) {
    baseScrubbed.autoPaySpotFees = Boolean(baseScrubbed.autoPaySpotFees);
  } else if ('autoPaySpotFees' in baseScrubbed) {
    baseScrubbed.autoPaySpotFees = false;
  }

  if (baseScrubbed.autoPayEnabled !== undefined && baseScrubbed.autoPayEnabled !== null) {
    baseScrubbed.autoPayEnabled = Boolean(baseScrubbed.autoPayEnabled);
  } else if ('autoPayEnabled' in baseScrubbed) {
    baseScrubbed.autoPayEnabled = false;
  }

  return baseScrubbed as T;
}

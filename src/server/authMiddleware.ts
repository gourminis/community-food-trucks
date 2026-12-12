import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type UserRole = 'super_admin' | 'location_admin' | 'truck_owner' | 'foodie';

export interface AuthenticatedUserContext {
  uid: string;
  email?: string;
  emailVerified: boolean;
  role: UserRole;
  isFoodie: boolean;
  isVendor: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isSuspended: boolean;
  idToken: string;
}

declare global {
  namespace Express {
    interface Request {
      userContext?: AuthenticatedUserContext;
    }
  }
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface FirebaseRuntimeConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedFirebaseConfig: FirebaseRuntimeConfig | null = null;
function getFirebaseRuntimeConfig(): FirebaseRuntimeConfig {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  let projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '';
  let firestoreDatabaseId =
    process.env.FIRESTORE_DATABASE_ID || process.env.VITE_FIRESTORE_DATABASE_ID || '(default)';

  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      if (parsed.projectId) projectId = parsed.projectId;
      if (parsed.firestoreDatabaseId) firestoreDatabaseId = parsed.firestoreDatabaseId;
    }
  } catch (err) {
    console.warn('[AuthMiddleware] Failed to read firebase-applet-config.json:', err);
  }

  cachedFirebaseConfig = { projectId, firestoreDatabaseId };
  return cachedFirebaseConfig;
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certsExpiresAt > now && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (HTTP ${res.status})`);
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(86400, Math.max(60, parseInt(maxAgeMatch[1], 10))) : 3600;
  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function base64UrlDecode(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export interface VerifiedFirebaseToken {
  uid: string;
  email?: string;
  emailVerified: boolean;
  claims: Record<string, any>;
}

/**
 * Cryptographically verifies a Firebase Auth ID Token (RS256 JWT) against
 * Google's official x509 certificates and validates all Firebase token claims.
 */
export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseToken | null> {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: any;
  let payload: any;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf-8'));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf-8'));
  } catch {
    return null;
  }

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    return null;
  }

  const { projectId } = getFirebaseRuntimeConfig();
  if (!projectId) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload?.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload?.iat !== 'number' || payload.iat > nowSec + 300) return null;
  if (payload?.auth_time !== undefined && (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300)) {
    return null;
  }
  if (payload?.aud !== projectId) return null;
  if (payload?.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (typeof payload?.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    return null;
  }

  let certs = await fetchGooglePublicCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    certs = await fetchGooglePublicCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) return null;

  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signature = base64UrlDecode(signatureB64);
    const valid = verifier.verify(cert, signature);
    if (!valid) return null;
  } catch {
    return null;
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined,
    emailVerified: payload.email_verified === true,
    claims: payload,
  };
}

/**
 * Decodes a Firestore REST document value into plain JS primitives.
 */
function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(decodeFirestoreValue)
      : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

/**
 * Fetches an IAM OAuth2 access token from the GCP Metadata Server when running on Cloud Run / GCE.
 * Cached in-memory until 60 seconds prior to expiry; fails fast locally.
 */
let cachedGcpAccessToken = '';
let cachedGcpTokenExpiresAt = 0;

export async function fetchGcpServiceAccountToken(): Promise<string | null> {
  const now = Date.now();
  if (cachedGcpAccessToken && cachedGcpTokenExpiresAt > now) {
    return cachedGcpAccessToken;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: controller.signal,
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data?.access_token) return null;
    const ttlSec = Math.max(60, (Number(data.expires_in) || 300) - 60);
    cachedGcpAccessToken = data.access_token;
    cachedGcpTokenExpiresAt = now + ttlSec * 1000;
    return cachedGcpAccessToken;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

/**
 * Reads a Firestore document via REST API using the Cloud Run IAM Service Account
 * (bypasses client security rules safely on the server), with optional Super Admin user-token fallback for local dev.
 */
export async function fetchFirestoreDocAsAdmin(
  collectionName: string,
  docId: string,
  fallbackSuperAdminIdToken?: string
): Promise<Record<string, any> | null> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(docId)) return null;
  const gcpToken = await fetchGcpServiceAccountToken();
  if (gcpToken) {
    const docData = await fetchFirestoreDocAsUser(collectionName, docId, gcpToken);
    if (docData) return docData;
  }
  if (fallbackSuperAdminIdToken) {
    return fetchFirestoreDocAsUser(collectionName, docId, fallbackSuperAdminIdToken);
  }
  return null;
}

/**
 * Writes/merges a Firestore document via REST API using the Cloud Run IAM Service Account
 * (or optional Super Admin user token fallback).
 */
function encodeFirestoreValue(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(encodeFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export async function patchFirestoreDocAsAdmin(
  collectionName: string,
  docId: string,
  payload: Record<string, any>,
  fallbackSuperAdminIdToken?: string
): Promise<boolean> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(docId)) return false;
  const { projectId, firestoreDatabaseId } = getFirebaseRuntimeConfig();
  if (!projectId) return false;

  const token = (await fetchGcpServiceAccountToken()) || fallbackSuperAdminIdToken;
  if (!token) return false;

  const keys = Object.keys(payload).filter((k) => payload[k] !== undefined);
  if (keys.length === 0) return true;

  const dbPath = encodeURIComponent(firestoreDatabaseId || '(default)');
  const maskParams = keys.map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${dbPath}/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(
    docId
  )}?${maskParams}`;

  const fields: Record<string, any> = {};
  for (const k of keys) {
    fields[k] = encodeFirestoreValue(payload[k]);
  }

  try {
    const res = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ fields }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Reads a Firestore document via REST API authenticated as the verified caller.
 */
export async function fetchFirestoreDocAsUser(
  collectionName: string,
  docId: string,
  idToken?: string
): Promise<Record<string, any> | null> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(docId)) return null;
  const { projectId, firestoreDatabaseId } = getFirebaseRuntimeConfig();
  if (!projectId) return null;

  const dbPath = encodeURIComponent(firestoreDatabaseId || '(default)');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${dbPath}/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (idToken) {
    headers['Authorization'] = `Bearer ${idToken}`;
  }

  try {
    const res = await fetch(url, { headers });
    if (!res.ok) return null;
    const json = (await res.json()) as any;
    const fields = json?.fields || {};
    const result: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      result[k] = decodeFirestoreValue(v);
    }
    return result;
  } catch {
    return null;
  }
}

interface CachedProfileEntry {
  role: UserRole;
  isSuspended: boolean;
  expiresAt: number;
}
const ownerProfileCache = new Map<string, CachedProfileEntry>();

async function resolveAuthoritativeRole(
  verified: VerifiedFirebaseToken,
  idToken: string
): Promise<{ role: UserRole; isSuspended: boolean }> {
  // Bootstrapped Super Admin requires verified email
  if (verified.emailVerified && verified.email === 'gourminis@gmail.com') {
    return { role: 'super_admin', isSuspended: false };
  }

  // Respect signed Firebase Custom Claims if present
  if (verified.claims?.super_admin === true || verified.claims?.role === 'super_admin') {
    return { role: 'super_admin', isSuspended: false };
  }

  const cached = ownerProfileCache.get(verified.uid);
  if (cached && cached.expiresAt > Date.now()) {
    return { role: cached.role, isSuspended: cached.isSuspended };
  }

  const ownerDoc = await fetchFirestoreDocAsUser('owners', verified.uid, idToken);
  let role: UserRole = 'foodie';
  let isSuspended = false;

  if (ownerDoc) {
    isSuspended = ownerDoc.isSuspended === true || ownerDoc.status === 'suspended';
    const rawRole = typeof ownerDoc.role === 'string' ? ownerDoc.role.toLowerCase().trim() : '';
    if (rawRole === 'super_admin' || ownerDoc.isAdmin === true) {
      role = 'super_admin';
    } else if (rawRole === 'location_admin') {
      role = 'location_admin';
    } else if (rawRole === 'truck_owner') {
      role = 'truck_owner';
    } else {
      role = 'foodie';
    }
  }

  if (ownerProfileCache.size > 5000) {
    ownerProfileCache.clear();
  }
  ownerProfileCache.set(verified.uid, {
    role,
    isSuspended,
    expiresAt: Date.now() + 60 * 1000,
  });

  return { role, isSuspended };
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers['authorization'];
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/**
 * Cryptographically resolves authenticated user context strictly from
 * Authorization: Bearer <Firebase ID Token>. Never trusts spoofable headers,
 * query params, or request body role claims.
 */
export async function resolveUserContext(req: Request): Promise<AuthenticatedUserContext | undefined> {
  if (req.userContext) return req.userContext;

  const token = extractBearerToken(req);
  if (!token) return undefined;

  const verified = await verifyFirebaseIdToken(token);
  if (!verified) return undefined;

  const { role, isSuspended } = await resolveAuthoritativeRole(verified, token);
  const context: AuthenticatedUserContext = {
    uid: verified.uid,
    email: verified.email,
    emailVerified: verified.emailVerified,
    role,
    isFoodie: role === 'foodie',
    isVendor: role === 'truck_owner',
    isAdmin: role === 'location_admin' || role === 'super_admin',
    isSuperAdmin: role === 'super_admin',
    isSuspended,
    idToken: token,
  };

  req.userContext = context;
  return context;
}

/**
 * Middleware: Verifies Bearer token if present and attaches req.userContext.
 */
export async function attachUserContextMiddleware(req: Request, _res: Response, next: NextFunction) {
  try {
    await resolveUserContext(req);
  } catch (err) {
    console.warn('[AuthMiddleware] Token verification warning:', err);
  }
  next();
}

/**
 * Middleware: Requires any cryptographically authenticated, non-suspended user.
 */
export async function requireAuthenticated(req: Request, res: Response, next: NextFunction) {
  const user = await resolveUserContext(req);
  if (!user) {
    return res.status(401).json({
      error: 'Unauthorized',
      code: 'AUTHENTICATION_REQUIRED',
      message: 'A valid Firebase ID token (Authorization: Bearer <token>) is required.',
    });
  }
  if (user.isSuspended && !user.isSuperAdmin) {
    return res.status(403).json({
      error: 'Forbidden',
      code: 'ACCOUNT_SUSPENDED',
      message: 'This account has been suspended.',
    });
  }
  next();
}

/**
 * PRIMARY MIDDLEWARE: Restricts unauthenticated and 'foodie' users from accessing
 * internal vendor or admin routes/APIs.
 */
export async function restrictFoodieFromVendorAdminRoutes(req: Request, res: Response, next: NextFunction) {
  const user = await resolveUserContext(req);
  if (!user) {
    return res.status(401).json({
      error: 'Unauthorized',
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Authentication required to access vendor or administrative endpoints.',
    });
  }

  if (user.isSuspended && !user.isSuperAdmin) {
    return res.status(403).json({
      error: 'Forbidden',
      code: 'ACCOUNT_SUSPENDED',
      message: 'This account has been suspended.',
    });
  }

  if (user.role === 'foodie') {
    console.warn(
      `[Security Alert] Access Denied: Foodie user (${user.uid}) attempted to access restricted route: ${req.method} ${req.originalUrl}`
    );
    return res.status(403).json({
      error: 'Forbidden',
      code: 'FOODIE_ACCESS_RESTRICTED',
      message:
        'Access restricted: Foodie consumer accounts cannot access internal vendor operations, POS configurations, or administrative endpoints.',
      attemptedPath: req.originalUrl,
      currentRole: 'foodie',
      requiredRoles: ['truck_owner', 'location_admin', 'super_admin'],
    });
  }

  next();
}

/**
 * Strict Middleware: Requires verified Vendor (truck_owner) or Admin (location_admin, super_admin) role
 */
export async function requireVendorOrAdmin(req: Request, res: Response, next: NextFunction) {
  const user = await resolveUserContext(req);
  if (!user) {
    return res.status(401).json({
      error: 'Unauthorized',
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Authentication required. Please sign in with a verified Vendor or Admin account.',
    });
  }
  if (user.isSuspended && !user.isSuperAdmin) {
    return res.status(403).json({
      error: 'Forbidden',
      code: 'ACCOUNT_SUSPENDED',
      message: 'This account has been suspended.',
    });
  }

  const allowedRoles: UserRole[] = ['truck_owner', 'location_admin', 'super_admin'];
  if (!allowedRoles.includes(user.role)) {
    return res.status(403).json({
      error: 'Forbidden',
      code: 'VENDOR_OR_ADMIN_REQUIRED',
      message: 'This operation requires verified Food Truck Vendor or Platform Administrator privileges.',
      currentRole: user.role,
      requiredRoles: allowedRoles,
    });
  }

  next();
}

/**
 * Strict Middleware: Requires Platform Admin (location_admin or super_admin)
 */
export async function requireAdminOnly(req: Request, res: Response, next: NextFunction) {
  const user = await resolveUserContext(req);
  if (!user) {
    return res.status(401).json({
      error: 'Unauthorized',
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Authentication required for administrative operations.',
    });
  }
  if (user.isSuspended && !user.isSuperAdmin) {
    return res.status(403).json({
      error: 'Forbidden',
      code: 'ACCOUNT_SUSPENDED',
      message: 'This account has been suspended.',
    });
  }

  if (!user.isAdmin) {
    return res.status(403).json({
      error: 'Forbidden',
      code: 'ADMIN_PRIVILEGES_REQUIRED',
      message: 'Access restricted to Regional Location Admins and Super Admins only.',
      currentRole: user.role,
      requiredRoles: ['location_admin', 'super_admin'],
    });
  }

  next();
}

/**
 * Strict Middleware: Requires Master Super Admin
 */
export async function requireSuperAdminOnly(req: Request, res: Response, next: NextFunction) {
  const user = await resolveUserContext(req);
  if (!user) {
    return res.status(401).json({
      error: 'Unauthorized',
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Authentication required for Super Admin operations.',
    });
  }

  if (!user.isSuperAdmin) {
    return res.status(403).json({
      error: 'Forbidden',
      code: 'SUPER_ADMIN_REQUIRED',
      message: 'Master Super Admin credentials required for this sensitive system operation.',
      currentRole: user.role,
      requiredRoles: ['super_admin'],
    });
  }

  next();
}

/**
 * Enforces that an owner-scoped route parameter matches the authenticated user's UID
 * unless the caller is a verified Super Admin.
 */
export function requireSelfOrSuperAdmin(paramName = 'ownerId') {
  return async (req: Request, res: Response, next: NextFunction) => {
    const user = await resolveUserContext(req);
    if (!user) {
      return res.status(401).json({
        error: 'Unauthorized',
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication required.',
      });
    }
    if (user.isSuspended && !user.isSuperAdmin) {
      return res.status(403).json({ error: 'Forbidden', code: 'ACCOUNT_SUSPENDED' });
    }
    const targetId = req.params?.[paramName];
    if (!user.isSuperAdmin && (!targetId || targetId !== user.uid)) {
      return res.status(403).json({
        error: 'Forbidden',
        code: 'OWNER_MISMATCH',
        message: 'You are not authorized to access or modify another owner account.',
      });
    }
    next();
  };
}

/**
 * Verifies that the authenticated user owns the specified truck (or is Super Admin).
 */
export async function verifyTruckOwnership(
  truckId: string,
  user: AuthenticatedUserContext
): Promise<boolean> {
  if (user.isSuperAdmin) return true;
  if (!truckId) return false;
  const truckDoc = await fetchFirestoreDocAsUser('trucks', truckId, user.idToken);
  return Boolean(truckDoc && truckDoc.ownerId === user.uid);
}

/**
 * Verifies that the authenticated user manages the specified location (or is Super Admin).
 */
export async function verifyLocationManagement(
  locationId: string,
  user: AuthenticatedUserContext
): Promise<boolean> {
  if (user.isSuperAdmin) return true;
  if (!locationId) return false;
  const locDoc = await fetchFirestoreDocAsUser('locations', locationId, user.idToken);
  if (!locDoc) return false;
  if (
    locDoc.managerId === user.uid ||
    locDoc.managerUserId === user.uid ||
    locDoc.primaryManagerUid === user.uid ||
    locDoc.assignedAdminUid === user.uid
  ) {
    return true;
  }
  return Array.isArray(locDoc.coManagerUserIds) && locDoc.coManagerUserIds.includes(user.uid);
}

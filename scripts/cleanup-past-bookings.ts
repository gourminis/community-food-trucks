import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore, collection, getDocs, doc, deleteDoc } from 'firebase/firestore';
import * as fs from 'fs';
import * as path from 'path';

// Load Firebase configuration
const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

function isDateInPast(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const todayStr = `${year}-${month}-${day}`;
  const cleanDateStr = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  return cleanDateStr < todayStr;
}

async function runCleanup() {
  const todayStr = new Date().toISOString().split('T')[0];
  console.log(`[Firestore Cleanup] Authenticating anonymously...`);
  await signInAnonymously(auth);
  console.log(`[Firestore Cleanup] Signed in as UID: ${auth.currentUser?.uid}`);

  console.log(`[Firestore Cleanup] Starting scan for past bookings/schedules before ${todayStr}...`);

  let totalSchedulesDeleted = 0;
  let totalBookingsDeleted = 0;

  // 1. Scan 'schedules' collection
  try {
    const schedulesRef = collection(db, 'schedules');
    const snapshot = await getDocs(schedulesRef);
    console.log(`[Firestore Cleanup] Total documents found in 'schedules': ${snapshot.size}`);

    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      const dateVal = data.date || data.bookingDate || data.eventDate || data.startDate;
      if (isDateInPast(dateVal)) {
        console.log(` -> Deleting past schedule: ID=${docSnap.id}, date=${dateVal}, truckId=${data.truckId || 'N/A'}, locationId=${data.locationId || 'N/A'}`);
        await deleteDoc(doc(db, 'schedules', docSnap.id));
        totalSchedulesDeleted++;
      }
    }
  } catch (err) {
    console.error(`[Firestore Cleanup] Error scanning 'schedules':`, err);
  }

  // 2. Scan 'bookings' collection
  try {
    const bookingsRef = collection(db, 'bookings');
    const snapshot = await getDocs(bookingsRef);
    console.log(`[Firestore Cleanup] Total documents found in 'bookings': ${snapshot.size}`);

    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      const dateVal = data.date || data.bookingDate || data.eventDate || data.startDate;
      if (isDateInPast(dateVal)) {
        console.log(` -> Deleting past booking: ID=${docSnap.id}, date=${dateVal}`);
        await deleteDoc(doc(db, 'bookings', docSnap.id));
        totalBookingsDeleted++;
      }
    }
  } catch (err) {
    console.error(`[Firestore Cleanup] Error scanning 'bookings':`, err);
  }

  console.log(`\n========================================`);
  console.log(`[Firestore Cleanup Summary]`);
  console.log(`Past schedules deleted: ${totalSchedulesDeleted}`);
  console.log(`Past bookings deleted:  ${totalBookingsDeleted}`);
  console.log(`Total cleaned up:       ${totalSchedulesDeleted + totalBookingsDeleted}`);
  console.log(`========================================\n`);
  process.exit(0);
}

runCleanup().catch(err => {
  console.error('[Firestore Cleanup Fatal Error]:', err);
  process.exit(1);
});

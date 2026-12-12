import { 
  collection, 
  doc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  query, 
  orderBy, 
  serverTimestamp,
  getDoc
} from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile } from '../types';

export interface BugLog {
  id: string;
  reporter_id: string | null;
  reporter_email: string | null;
  reporter_role: string | null;
  source_type: 'USER_SUBMISSION' | 'AUTOMATED_EXCEPTION';
  severity: 'P1_BLOCKER' | 'P2_CRITICAL' | 'P3_MINOR' | 'P4_ENHANCEMENT';
  status: 'OPEN' | 'INVESTIGATING' | 'IN_PROGRESS' | 'RESOLVED' | 'ARCHIVED';
  page_url: string;
  error_message: string;
  reproduction_steps: string | null;
  stack_trace: string | null;
  device_metadata: {
    userAgent?: string;
    os?: string;
    browser?: string;
    screen_dimensions?: string;
    ip?: string;
  };
  assigned_developer_id: string | null;
  assigned_developer_name: string | null;
  admin_notes: string | null;
  created_at: number;
  updated_at: number;
}

const BUGS_COLLECTION = 'admin_bug_logs';
const USERS_COLLECTION = 'owners';

export const bugService = {
  /**
   * Fetch all bug logs ordered by creation timestamp descending
   */
  async getAllBugLogs(): Promise<BugLog[]> {
    try {
      const q = query(collection(db, BUGS_COLLECTION), orderBy('created_at', 'desc'));
      const snap = await getDocs(q);
      const bugs: BugLog[] = [];
      snap.forEach((doc) => {
        const data = doc.data();
        bugs.push({
          id: doc.id,
          reporter_id: data.reporter_id || null,
          reporter_email: data.reporter_email || null,
          reporter_role: data.reporter_role || null,
          source_type: data.source_type || 'USER_SUBMISSION',
          severity: data.severity || 'P3_MINOR',
          status: data.status || 'OPEN',
          page_url: data.page_url || '',
          error_message: data.error_message || '',
          reproduction_steps: data.reproduction_steps || null,
          stack_trace: data.stack_trace || null,
          device_metadata: data.device_metadata || {},
          assigned_developer_id: data.assigned_developer_id || null,
          assigned_developer_name: data.assigned_developer_name || null,
          admin_notes: data.admin_notes || null,
          created_at: data.created_at || Date.now(),
          updated_at: data.updated_at || Date.now(),
        });
      });
      return bugs;
    } catch (err) {
      console.error('Error fetching all bug logs:', err);
      return [];
    }
  },

  /**
   * Log a new bug/telemetry report
   */
  async addBugLog(bugData: Partial<Omit<BugLog, 'id' | 'created_at' | 'updated_at'>>): Promise<string> {
    try {
      const payload = {
        reporter_id: bugData.reporter_id || null,
        reporter_email: bugData.reporter_email || null,
        reporter_role: bugData.reporter_role || null,
        source_type: bugData.source_type || 'USER_SUBMISSION',
        severity: bugData.severity || 'P3_MINOR',
        status: bugData.status || 'OPEN',
        page_url: bugData.page_url || '',
        error_message: bugData.error_message || 'Unhandled Error',
        reproduction_steps: bugData.reproduction_steps || null,
        stack_trace: bugData.stack_trace || null,
        device_metadata: bugData.device_metadata || {},
        assigned_developer_id: bugData.assigned_developer_id || null,
        assigned_developer_name: bugData.assigned_developer_name || null,
        admin_notes: bugData.admin_notes || null,
        created_at: Date.now(),
        updated_at: Date.now(),
      };

      const docRef = await addDoc(collection(db, BUGS_COLLECTION), payload);
      return docRef.id;
    } catch (err) {
      console.error('Error writing bug log:', err);
      throw err;
    }
  },

  /**
   * Update bug status, notes, developer assignment
   */
  async updateBugLog(id: string, updates: Partial<Pick<BugLog, 'status' | 'assigned_developer_id' | 'assigned_developer_name' | 'admin_notes'>>): Promise<void> {
    try {
      const docRef = doc(db, BUGS_COLLECTION, id);
      const payload = {
        ...updates,
        updated_at: Date.now()
      };
      await updateDoc(docRef, payload);
    } catch (err) {
      console.error('Error updating bug log:', err);
      throw err;
    }
  },

  /**
   * Get list of potential developers (all administrators / super admins)
   */
  async getPotentialDevelopers(): Promise<UserProfile[]> {
    try {
      const snap = await getDocs(collection(db, USERS_COLLECTION));
      const devs: UserProfile[] = [];
      snap.forEach((doc) => {
        const data = doc.data();
        const role = data.role || (data.isAdmin ? 'super_admin' : 'truck_owner');
        if (role === 'super_admin' || role === 'location_admin') {
          devs.push({
            uid: doc.id,
            email: data.email || '',
            name: data.name || data.firstName ? `${data.firstName} ${data.lastName || ''}`.trim() : data.email?.split('@')[0] || 'Admin',
            role,
            isAdmin: true,
            assignedLocations: data.assignedLocations || [],
            phone: data.phone || '',
          } as UserProfile);
        }
      });
      return devs;
    } catch (err) {
      console.error('Error listing potential developers:', err);
      return [];
    }
  }
};

import { Router } from 'express';
import { doc, getDoc, updateDoc, Firestore } from 'firebase/firestore/lite';
import { requireSuperAdminOnly } from '../authMiddleware';

const ALLOWED_STATUSES = ['OPEN', 'INVESTIGATING', 'IN_PROGRESS', 'RESOLVED', 'ARCHIVED'];
const ALLOWED_SEVERITIES = ['P1_BLOCKER', 'P2_CRITICAL', 'P3_MINOR', 'P4_ENHANCEMENT'];

export function createAdminBugsRouter(firestoreDb: Firestore) {
  const router = Router();

  /**
   * PATCH /api/admin/bugs/:id
   * Fully validated mutation route for updating bug tracker state parameters.
   * Requires cryptographically verified Super Admin Firebase ID token.
   */
  router.patch('/:id', requireSuperAdminOnly, async (req: any, res: any) => {
    try {
      const { id } = req.params;
      const { status, severity, assigned_developer_id, assigned_developer_name, admin_notes } = req.body;

      if (!id) {
        return res.status(400).json({ error: 'Bad Request', message: 'Missing target bug log document ID.' });
      }

      const docRef = doc(firestoreDb, 'admin_bug_logs', id);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        return res.status(404).json({ error: 'Not Found', message: `No bug log found matching ID: ${id}` });
      }

      const updates: any = {
        updated_at: Date.now()
      };

      // Type & enum safety validations
      if (status !== undefined) {
        if (!ALLOWED_STATUSES.includes(status)) {
          return res.status(400).json({ 
            error: 'Validation Error', 
            message: `Invalid status. Must be one of: ${ALLOWED_STATUSES.join(', ')}` 
          });
        }
        updates.status = status;
      }

      if (severity !== undefined) {
        if (!ALLOWED_SEVERITIES.includes(severity)) {
          return res.status(400).json({ 
            error: 'Validation Error', 
            message: `Invalid severity level. Must be one of: ${ALLOWED_SEVERITIES.join(', ')}` 
          });
        }
        updates.severity = severity;
      }

      if (assigned_developer_id !== undefined) {
        updates.assigned_developer_id = assigned_developer_id || null;
      }

      if (assigned_developer_name !== undefined) {
        updates.assigned_developer_name = assigned_developer_name || null;
      }

      if (admin_notes !== undefined) {
        if (admin_notes && typeof admin_notes === 'string' && admin_notes.length > 8192) {
          return res.status(400).json({ 
            error: 'Validation Error', 
            message: 'Administrative notes exceed the maximum limit of 8192 characters.' 
          });
        }
        updates.admin_notes = admin_notes || null;
      }

      // Mutate database record
      await updateDoc(docRef, updates);

      return res.json({ 
        success: true, 
        message: 'Bug log status successfully mutated.',
        id,
        updates 
      });
    } catch (err: any) {
      console.error('[PATCH Bug Log Error]:', err);
      return res.status(500).json({ 
        error: 'Failed to update bug log', 
        details: err.message 
      });
    }
  });

  return router;
}

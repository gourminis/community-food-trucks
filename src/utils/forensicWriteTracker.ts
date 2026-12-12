/**
 * Forensic Firestore Write Interceptor & Quota Shield
 * Tracks, logs, and protects the application from runaway loops and write explosions.
 */

export interface WriteEvent {
  timestamp: string;
  operation: 'addDoc' | 'setDoc' | 'updateDoc' | 'deleteDoc';
  collectionPath: string;
  docId?: string;
  callerStack: string;
}

class FirestoreForensics {
  private writeCount = 0;
  private writeLog: WriteEvent[] = [];
  private readonly ALERT_THRESHOLD = 30; // Alert if >30 writes within 10s
  private windowStartTime = Date.now();
  private windowWriteCount = 0;

  public trackWrite(operation: WriteEvent['operation'], collectionPath: string, docId?: string): boolean {
    this.writeCount++;
    this.windowWriteCount++;
    const now = Date.now();

    // Extract exact caller line from stack trace
    const stack = new Error().stack || '';
    const lines = stack.split('\n');
    const callerLine = lines[3]?.trim() || lines[2]?.trim() || 'Unknown Caller';

    const event: WriteEvent = {
      timestamp: new Date().toISOString(),
      operation,
      collectionPath,
      docId,
      callerStack: callerLine
    };

    this.writeLog.push(event);
    if (this.writeLog.length > 500) {
      this.writeLog.shift(); // Keep bounded memory
    }

    if (process.env.NODE_ENV !== 'production' || window.location.hostname === 'localhost') {
      console.info(`[FirestoreWriteTracker #${this.writeCount}] [${operation}] -> ${collectionPath}/${docId || 'NEW'}`);
    }

    // Velocity / Runaway Loop Check
    if (now - this.windowStartTime <= 10000) {
      if (this.windowWriteCount > this.ALERT_THRESHOLD) {
        console.error(`🚨 [RUNAWAY WRITE SHIELD] Over ${this.ALERT_THRESHOLD} writes detected in 10s! Source:`, callerLine);
      }
    } else {
      this.windowStartTime = now;
      this.windowWriteCount = 0;
    }

    return true;
  }

  public getSummary() {
    const frequencyBySource: Record<string, number> = {};
    for (const log of this.writeLog) {
      const key = `${log.operation} @ ${log.collectionPath}`;
      frequencyBySource[key] = (frequencyBySource[key] || 0) + 1;
    }
    return {
      totalWrites: this.writeCount,
      frequencyByCollection: frequencyBySource,
      recentLogs: this.writeLog.slice(-20)
    };
  }
}

export const writeTracker = new FirestoreForensics();

/**
 * Synthesized Web Audio API Chime & Tone Utilities for Real-Time Booking Alerts
 * Ensures reliable audio alerts without external audio file download dependencies.
 */

class AudioChimeManager {
  private audioCtx: AudioContext | null = null;
  private isMuted: boolean = false;

  constructor() {
    // Load mute preference from localStorage if available
    try {
      const stored = localStorage.getItem('bellevue_audio_chime_muted');
      this.isMuted = stored === 'true';
    } catch {
      this.isMuted = false;
    }
  }

  private getAudioContext(): AudioContext | null {
    try {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          this.audioCtx = new AudioContextClass();
        }
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch (e) {
      console.debug('[AudioChimeManager] AudioContext not available:', e);
      return null;
    }
  }

  /**
   * Unlock AudioContext on first user gesture
   */
  public unlockAudio(): void {
    const ctx = this.getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  public isAudioMuted(): boolean {
    return this.isMuted;
  }

  public setAudioMuted(muted: boolean): void {
    this.isMuted = muted;
    try {
      localStorage.setItem('bellevue_audio_chime_muted', String(muted));
    } catch {
      // Ignore storage restrictions
    }
  }

  public toggleAudioMute(): boolean {
    this.setAudioMuted(!this.isMuted);
    return this.isMuted;
  }

  /**
   * Plays a pleasant ascending 3-bell notification chime (523.25Hz -> 659.25Hz -> 783.99Hz / C5 -> E5 -> G5)
   */
  public playBookingRequestChime(): void {
    if (this.isMuted) return;

    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const notes = [
        { freq: 523.25, time: now + 0.00, dur: 0.22 }, // C5
        { freq: 659.25, time: now + 0.12, dur: 0.25 }, // E5
        { freq: 783.99, time: now + 0.26, dur: 0.45 }, // G5
        { freq: 1046.50, time: now + 0.40, dur: 0.60 } // C6
      ];

      notes.forEach(({ freq, time, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        // Warm sine-triangle mix
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, time);

        // Exponential decay envelope (soft bell resonance)
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.exponentialRampToValueAtTime(0.18, time + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(time);
        osc.stop(time + dur + 0.05);
      });
    } catch (err) {
      console.debug('[AudioChimeManager] Could not play synthesized chime:', err);
    }
  }

  /**
   * Plays a soft approval confirmation chime
   */
  public playApprovalChime(): void {
    if (this.isMuted) return;

    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const notes = [
        { freq: 587.33, time: now + 0.00, dur: 0.18 }, // D5
        { freq: 880.00, time: now + 0.14, dur: 0.40 }  // A5
      ];

      notes.forEach(({ freq, time, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, time);

        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.exponentialRampToValueAtTime(0.14, time + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(time);
        osc.stop(time + dur + 0.05);
      });
    } catch (err) {
      console.debug('[AudioChimeManager] Could not play approval chime:', err);
    }
  }
}

export const audioChime = new AudioChimeManager();

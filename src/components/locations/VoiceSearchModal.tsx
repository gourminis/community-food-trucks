import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Mic, MicOff, X, Sparkles, Volume2, CheckCircle2, 
  MapPin, Utensils, RotateCcw, Compass, ArrowRight, Info
} from 'lucide-react';

interface VoiceSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  isListening: boolean;
  isSupported: boolean;
  interimTranscript: string;
  transcript: string;
  error: string | null;
  onStartListening: () => void;
  onStopListening: () => void;
  onClearError: () => void;
  onExecuteCommand: (command: string) => void;
  lastFeedback: {
    type: 'success' | 'info' | 'error';
    text: string;
    details?: string;
  } | null;
}

export function VoiceSearchModal({
  isOpen,
  onClose,
  isListening,
  isSupported,
  interimTranscript,
  transcript,
  error,
  onStartListening,
  onStopListening,
  onClearError,
  onExecuteCommand,
  lastFeedback
}: VoiceSearchModalProps) {
  const [testInput, setTestInput] = useState('');

  if (!isOpen) return null;

  const SAMPLE_COMMANDS = [
    {
      label: 'Show me taco trucks in Bellevue',
      icon: '🌮',
      description: 'Filters by Bellevue + Tacos & Mexican',
      category: 'Cuisine & City'
    },
    {
      label: 'Find burgers in Redmond',
      icon: '🍔',
      description: 'Filters by Redmond + Burgers & BBQ',
      category: 'Cuisine & City'
    },
    {
      label: 'Food trucks near me',
      icon: '📍',
      description: 'Sorts by proximity using browser GPS',
      category: 'Proximity'
    },
    {
      label: 'Asian street food in Seattle',
      icon: '🍱',
      description: 'Filters by Seattle + Asian & Boba',
      category: 'Cuisine & City'
    },
    {
      label: 'Woodfired pizza in Kirkland',
      icon: '🍕',
      description: 'Filters by Kirkland + Pizza',
      category: 'Cuisine & City'
    },
    {
      label: 'Sweet treats in Tacoma',
      icon: '🍦',
      description: 'Filters by Tacoma + Sweets & Dessert',
      category: 'Cuisine & City'
    },
    {
      label: 'Active booked trucks today',
      icon: '📅',
      description: 'Shows spots with active scheduled trucks',
      category: 'Status'
    },
    {
      label: 'Show my favorite trucks',
      icon: '⭐',
      description: 'Filters down to your bookmarked trucks',
      category: 'Favorites'
    },
    {
      label: 'Clear all filters',
      icon: '🔄',
      description: 'Resets all filters to show everything',
      category: 'Reset'
    }
  ];

  const handleRunSample = (cmd: string) => {
    onExecuteCommand(cmd);
    onClose();
  };

  const handleTestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (testInput.trim()) {
      onExecuteCommand(testInput.trim());
      setTestInput('');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border-2 border-amber-500/40 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-transparent flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-2xl bg-amber-500 text-slate-950 shadow-md">
              <Mic className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-base text-slate-900 dark:text-white">
                  Voice Food Truck Search
                </h3>
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                  Web Speech API
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Speak natural commands to find trucks, cities, and cuisines
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          
          {/* Active Listening / Mic Status Card */}
          <div className={`p-4 rounded-2xl border transition-all text-center space-y-3 ${
            isListening
              ? 'bg-gradient-to-b from-rose-500/15 to-rose-500/5 border-rose-500/50 shadow-lg'
              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-750'
          }`}>
            <div className="flex flex-col items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isListening) {
                    onStopListening();
                  } else {
                    onStartListening();
                  }
                }}
                className={`w-16 h-16 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg active:scale-95 ${
                  isListening
                    ? 'bg-rose-600 text-white animate-pulse ring-4 ring-rose-400'
                    : 'bg-gradient-to-tr from-amber-500 to-orange-500 text-slate-950 hover:brightness-105 hover:scale-105'
                }`}
                title={isListening ? 'Click to stop listening' : 'Click to start speaking'}
              >
                {isListening ? (
                  <MicOff className="w-7 h-7 animate-bounce" />
                ) : (
                  <Mic className="w-7 h-7 stroke-[2.5]" />
                )}
              </button>

              <div className="space-y-0.5">
                <p className="text-sm font-black text-slate-900 dark:text-white">
                  {isListening ? 'Listening... Speak your command now' : 'Tap Microphone to Speak'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isListening ? (
                    interimTranscript ? `"${interimTranscript}"` : 'Listening for city, cuisine, or proximity...'
                  ) : (
                    'Say: "Show me taco trucks in Bellevue" or "Find burgers near me"'
                  )}
                </p>
              </div>

              {/* Animated audio wave bars when listening */}
              {isListening && (
                <div className="flex items-center gap-1 h-6 pt-1">
                  {[40, 75, 100, 60, 90, 45, 80, 55, 95, 30].map((h, i) => (
                    <motion.span
                      key={i}
                      className="w-1 bg-rose-500 rounded-full"
                      animate={{ height: [`${h * 0.2}%`, `${h}%`, `${h * 0.3}%`] }}
                      transition={{ repeat: Infinity, duration: 0.6 + (i * 0.05), ease: 'easeInOut' }}
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Browser Support Notice */}
            {!isSupported && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2 text-left">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Web Speech API Browser Support:</span> Natively supported in Google Chrome, Apple Safari (iOS & macOS), and Microsoft Edge. You can also click any sample command below to test the parser!
                </div>
              </div>
            )}

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between gap-2 text-left">
                <span className="truncate">{error}</span>
                <button
                  type="button"
                  onClick={onClearError}
                  className="text-xs font-bold underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>

          {/* Last feedback banner if available */}
          {lastFeedback && (
            <div className={`p-3 rounded-2xl text-xs border flex items-center justify-between gap-2 ${
              lastFeedback.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-800 dark:text-rose-200'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-900 dark:text-emerald-200'
            }`}>
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="truncate">
                  <div className="font-black truncate">{lastFeedback.text}</div>
                  {lastFeedback.details && (
                    <div className="text-[11px] opacity-80 truncate">{lastFeedback.details}</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Sample Spoken Commands (Click to simulate/run) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Try These Spoken Commands
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                Tap to apply instantly
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SAMPLE_COMMANDS.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleRunSample(sample.label)}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500 bg-white dark:bg-slate-800/80 hover:bg-amber-50/50 dark:hover:bg-amber-950/30 text-left transition-all group flex items-start gap-2.5 cursor-pointer shadow-2xs hover:shadow-xs active:scale-98"
                >
                  <span className="text-xl shrink-0 group-hover:scale-110 transition-transform">
                    {sample.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 truncate">
                      "{sample.label}"
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {sample.description}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-500 shrink-0 self-center opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              ))}
            </div>
          </div>

          {/* Test Any Typed Voice Phrase */}
          <form onSubmit={handleTestSubmit} className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Or test a custom voice command phrase:
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={testInput}
                onChange={(e) => setTestInput(e.target.value)}
                placeholder='e.g. "Show me taco trucks in Bellevue"'
                className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
              <button
                type="submit"
                disabled={!testInput.trim()}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black rounded-xl text-xs transition-colors cursor-pointer"
              >
                Apply
              </button>
            </div>
          </form>

        </div>

        {/* Footer */}
        <div className="p-3 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 flex items-center justify-between shrink-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Powered by Browser Web Speech API
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-200 font-bold rounded-xl text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </motion.div>
    </div>
  );
}

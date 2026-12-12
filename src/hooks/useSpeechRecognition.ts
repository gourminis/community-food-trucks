import { useState, useEffect, useRef, useCallback } from 'react';

export interface ParsedVoiceCommand {
  rawTranscript: string;
  detectedCity?: string;
  detectedCraving?: string;
  detectedKeyword?: string;
  isProximityIntent?: boolean;
  isResetIntent?: boolean;
  isBookedOnlyIntent?: boolean;
  isFavoritesIntent?: boolean;
  summaryText: string;
}

export const KNOWN_NORTHWEST_CITIES = [
  'Bellevue', 'Seattle', 'Redmond', 'Kirkland', 'Renton', 
  'Tacoma', 'Bothell', 'Issaquah', 'Woodinville', 'Lynnwood', 
  'Everett', 'Mercer Island', 'Sammamish', 'Edmonds', 'Kent'
];

export function parseFoodTruckVoiceCommand(
  transcript: string, 
  availableCities: string[] = KNOWN_NORTHWEST_CITIES,
  cravingPresets: { id: string; label: string; categoryKeyword?: string }[] = []
): ParsedVoiceCommand {
  const clean = transcript.trim().toLowerCase();
  
  // 1. Check for Reset / Clear Intent
  if (/^(clear|reset|show all|show everything|reset filters|clear all|start over)/i.test(clean)) {
    return {
      rawTranscript: transcript,
      isResetIntent: true,
      summaryText: 'Resetting all filters to default'
    };
  }

  // 2. Check for Proximity / GPS Intent
  const isProximity = /(near me|closest|nearby|around me|nearest|by distance|close to me|proximity)/i.test(clean);

  // 3. Check for Booked Only Intent
  const isBooked = /(booked only|only booked|who is booked|what is open|open now|active trucks|scheduled today)/i.test(clean);

  // 4. Check for Favorites Intent
  const isFavorites = /(my favorites|favorites only|saved trucks|bookmarked|favorite trucks)/i.test(clean);

  // 5. Detect City
  let detectedCity: string | undefined;
  const allCities = Array.from(new Set([...availableCities, ...KNOWN_NORTHWEST_CITIES]));
  
  for (const city of allCities) {
    const cityRegex = new RegExp(`\\b${city.toLowerCase()}\\b`, 'i');
    if (cityRegex.test(clean)) {
      detectedCity = city;
      break;
    }
  }

  // 6. Detect Craving / Cuisine
  let detectedCraving: string | undefined;
  const CRAVING_MAPPINGS: Record<string, string[]> = {
    'Tacos': ['taco', 'tacos', 'mexican', 'burrito', 'burritos', 'quesadilla', 'carnitas', 'birria'],
    'Burgers': ['burger', 'burgers', 'cheeseburger', 'hamburger', 'sliders', 'fries'],
    'BBQ': ['bbq', 'barbecue', 'barbeque', 'brisket', 'pulled pork', 'ribs', 'smoked'],
    'Asian': ['asian', 'noodle', 'noodles', 'dumpling', 'dumplings', 'bao', 'teriyaki', 'thai', 'ramen', 'vietnamese', 'sushi', 'curry'],
    'Sweet': ['sweet', 'dessert', 'ice cream', 'donut', 'donuts', 'waffle', 'waffles', 'churro', 'churros', 'crepe', 'cookies'],
    'Healthy': ['healthy', 'salad', 'salads', 'vegan', 'vegetarian', 'fresh', 'smoothie', 'bowl', 'gluten-free', 'gluten free'],
    'Pizza': ['pizza', 'slice', 'flatbread', 'calzone'],
    'Seafood': ['seafood', 'fish', 'poke', 'shrimp', 'crab', 'clam', 'chowder', 'lobster'],
  };

  for (const [presetName, keywords] of Object.entries(CRAVING_MAPPINGS)) {
    if (keywords.some(k => new RegExp(`\\b${k}\\b`, 'i').test(clean))) {
      detectedCraving = presetName;
      break;
    }
  }

  // Also check dynamic craving presets passed in
  if (!detectedCraving && cravingPresets.length > 0) {
    for (const preset of cravingPresets) {
      const match = clean.includes(preset.label.toLowerCase()) || 
        (preset.categoryKeyword && clean.includes(preset.categoryKeyword.toLowerCase()));
      if (match) {
        detectedCraving = preset.label;
        break;
      }
    }
  }

  // 7. Extract remaining keywords for search input
  // Strip conversational fillers
  let residual = clean
    .replace(/\b(show me|can you show me|find me|find|search for|look for|where are|where is|tell me about|i want|give me|are there any|any|please)\b/gi, '')
    .replace(/\b(food trucks|food truck|trucks|truck)\b/gi, '')
    .replace(/\b(in|near|at|around|for)\b/gi, '');

  if (detectedCity) {
    residual = residual.replace(new RegExp(`\\b${detectedCity.toLowerCase()}\\b`, 'gi'), '');
  }

  residual = residual.replace(/\s+/g, ' ').trim();

  // If residual has content, use that as keyword; otherwise use detected craving lowercase
  const detectedKeyword = residual || (detectedCraving ? detectedCraving.toLowerCase() : undefined);

  // Generate a friendly summary
  const summaryParts: string[] = [];
  if (detectedCraving) summaryParts.push(`"${detectedCraving}"`);
  else if (detectedKeyword) summaryParts.push(`"${detectedKeyword}"`);
  if (detectedCity) summaryParts.push(`in ${detectedCity}`);
  if (isProximity) summaryParts.push(`near your location`);
  if (isBooked) summaryParts.push(`(booked spots)`);
  if (isFavorites) summaryParts.push(`(favorites)`);

  const summaryText = summaryParts.length > 0 
    ? `Voice Command: ${summaryParts.join(' ')}`
    : `Searching for "${transcript}"`;

  return {
    rawTranscript: transcript,
    detectedCity,
    detectedCraving,
    detectedKeyword,
    isProximityIntent: isProximity,
    isResetIntent: false,
    isBookedOnlyIntent: isBooked,
    isFavoritesIntent: isFavorites,
    summaryText
  };
}

export function useSpeechRecognition() {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSupported, setIsSupported] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    const hasSpeech = 
      typeof window !== 'undefined' && 
      Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

    if (hasSpeech) {
      setIsSupported(true);
    }

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
      }
    };
  }, []);

  const startListening = useCallback(() => {
    setError(null);
    setTranscript('');
    setInterimTranscript('');

    const SpeechRecognition = 
      (window as any).SpeechRecognition || 
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError('Speech recognition is not supported in this browser. Please use Chrome, Safari, or Edge.');
      return;
    }

    try {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {
          // ignore
        }
      }

      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        setIsListening(true);
        setError(null);
      };

      recognition.onresult = (event: any) => {
        let interim = '';
        let final = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const item = event.results[i];
          if (item.isFinal) {
            final += item[0].transcript;
          } else {
            interim += item[0].transcript;
          }
        }

        if (interim) {
          setInterimTranscript(interim);
        }
        if (final) {
          setTranscript(final.trim());
          setInterimTranscript('');
        }
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setError('Microphone permission was denied. Please allow microphone access in your browser to speak commands.');
        } else if (event.error === 'no-speech') {
          setError('No speech detected. Please tap the microphone and speak your search.');
        } else if (event.error === 'network') {
          setError('Network issue with speech recognition service. Please check your connection.');
        } else {
          setError(`Speech recognition: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      console.warn('Failed to start speech recognition:', err);
      setIsListening(false);
      setError('Could not access microphone. Please check browser permissions.');
    }
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    isListening,
    isSupported,
    transcript,
    interimTranscript,
    error,
    startListening,
    stopListening,
    clearError,
    setTranscript
  };
}

import React from 'react';
import { LiveAddressLookup, AddressSuggestion } from './LiveAddressLookup';
import { normalizeAndSplitAddress } from '../../services/addressNormalizer';

export interface NormalizedAddressPayload {
  formatted_address: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  lat: number;
  lng: number;
}

interface ControlledAddressFieldProps {
  value?: string;
  onChange: (payload: NormalizedAddressPayload) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
}

export const ControlledAddressField: React.FC<ControlledAddressFieldProps> = ({
  value = '',
  onChange,
  placeholder = 'Search address (e.g. 350 Orondo Ave, Wenatchee)...',
  className = '',
  inputClassName = ''
}) => {
  const handleSelect = (suggestion: AddressSuggestion) => {
    onChange({
      formatted_address: suggestion.formatted_address || suggestion.formatted || suggestion.fullAddress || '',
      street: suggestion.street_line || suggestion.street || '',
      city: suggestion.city_line || suggestion.city || '',
      state: suggestion.state_line || suggestion.state || 'WA',
      zip: suggestion.zip_line || suggestion.zip || '',
      lat: suggestion.lat ?? 0,
      lng: suggestion.lon ?? suggestion.lng ?? 0,
    });
  };

  const handleRawChange = (typedVal: string) => {
    if (typedVal && typedVal.trim().length >= 3) {
      const parsed = normalizeAndSplitAddress(typedVal);
      onChange({
        formatted_address: typedVal,
        street: parsed.street || typedVal,
        city: parsed.city || '',
        state: parsed.state || 'WA',
        zip: parsed.zip || '',
        lat: 0,
        lng: 0,
      });
    }
  };

  return (
    <div className={`w-full ${className}`}>
      <LiveAddressLookup
        defaultValue={value}
        value={value}
        placeholder={placeholder}
        onAddressSelect={handleSelect}
        onChange={handleRawChange}
      />
    </div>
  );
};

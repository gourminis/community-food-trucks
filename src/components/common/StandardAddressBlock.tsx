import React from 'react';

export interface StructuredAddress {
  rawInputAddress?: string;
  formattedAddress?: string;
  streetLine?: string;
  cityLine?: string;
  stateLine?: string;
  zipLine?: string;
}

interface StandardAddressBlockProps {
  address: StructuredAddress | string;
  className?: string;
  compact?: boolean;
}

export const StandardAddressBlock: React.FC<StandardAddressBlockProps> = ({
  address,
  className = '',
  compact = false
}) => {
  if (!address) {
    return <span className="text-slate-400 italic">No address provided</span>;
  }

  // If passed as a legacy string
  if (typeof address === 'string') {
    return (
      <div className={`text-slate-200 ${className}`}>
        <p className="font-medium">{address}</p>
      </div>
    );
  }

  const formatted = address.formattedAddress || address.rawInputAddress;
  const street = address.streetLine;
  const cityStateZip = address.cityLine && address.stateLine && address.zipLine
    ? `${address.cityLine}, ${address.stateLine} ${address.zipLine}`
    : '';

  if (compact) {
    return (
      <span className={`text-slate-200 font-medium ${className}`}>
        {formatted || (street ? `${street}, ${cityStateZip}` : 'Location details pending')}
      </span>
    );
  }

  return (
    <div className={`bg-slate-900/60 border border-slate-700/60 rounded-xl p-3 text-sm ${className}`}>
      {address.formattedAddress ? (
        <>
          <p className="text-white font-semibold">{address.streetLine || address.formattedAddress}</p>
          {address.streetLine && address.cityLine && (
            <p className="text-slate-400 text-xs mt-0.5">
              {address.cityLine}, {address.stateLine} {address.zipLine}
            </p>
          )}
        </>
      ) : address.rawInputAddress ? (
        <p className="text-white font-medium">{address.rawInputAddress}</p>
      ) : (
        <p className="text-slate-400 italic">Address data incomplete</p>
      )}
    </div>
  );
};

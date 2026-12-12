import React from 'react';

interface PriceRangeBarProps {
  min: number;
  median: number;
  max: number;
  currentPrice: number;
  recommendedPrice: number;
  compact?: boolean;
}

export const PriceRangeBar: React.FC<PriceRangeBarProps> = ({
  min,
  median,
  max,
  currentPrice,
  recommendedPrice,
  compact = false,
}) => {
  const lowBound = Math.min(min, currentPrice, recommendedPrice);
  const highBound = Math.max(max, currentPrice, recommendedPrice);
  const span = Math.max(1, highBound - lowBound);

  const pct = (val: number) =>
    Math.max(2, Math.min(98, ((val - lowBound) / span) * 100));

  const marketLeft = pct(min);
  const marketRight = pct(max);
  const medianPos = pct(median);
  const currentPos = pct(currentPrice);
  const recPos = pct(recommendedPrice);

  return (
    <div className={compact ? 'w-28' : 'w-full'}>
      <div className="relative h-5 flex items-center">
        {/* Full baseline */}
        <div className="w-full h-1 bg-slate-200 rounded-full" />

        {/* Market min-to-max band */}
        <div
          className="absolute h-1.5 bg-slate-300 rounded-full"
          style={{
            left: `${marketLeft}%`,
            width: `${Math.max(4, marketRight - marketLeft)}%`,
          }}
        />

        {/* Market median tick */}
        <div
          title={`Market Median: ₹${median}`}
          className="absolute w-0.5 h-3 bg-slate-500 -translate-x-1/2"
          style={{ left: `${medianPos}%` }}
        />

        {/* Recommended price marker */}
        {recommendedPrice !== currentPrice && (
          <div
            title={`Recommended: ₹${recommendedPrice}`}
            className="absolute w-2 h-2 rounded-sm bg-teal-700 -translate-x-1/2 ring-2 ring-white"
            style={{ left: `${recPos}%` }}
          />
        )}

        {/* Current price marker */}
        <div
          title={`Your Price: ₹${currentPrice}`}
          className="absolute w-2.5 h-2.5 rounded-full bg-slate-900 -translate-x-1/2 ring-2 ring-white"
          style={{ left: `${currentPos}%` }}
        />
      </div>

      {!compact && (
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 mt-1">
          <span>Low ₹{min}</span>
          <span>Median ₹{median}</span>
          <span>High ₹{max}</span>
        </div>
      )}
    </div>
  );
};


import React from 'react';

interface WaveformBarsProps {
  bars: number[];
  active: boolean;
}

export const WaveformBars: React.FC<WaveformBarsProps> = ({ bars, active }) => {
  return (
    <div className="flex items-center justify-center gap-1 h-7" aria-hidden="true">
      {bars.map((val, idx) => (
        <span
          key={idx}
          className={`w-1 rounded-full transition-all duration-100 ${
            active ? 'bg-[var(--cinnabar)]' : 'bg-[var(--border-ink)]'
          }`}
          style={{
            height: `${Math.round(Math.max(18, Math.min(100, (active ? val : 0.2) * 100)))}%`,
          }}
        />
      ))}
    </div>
  );
};

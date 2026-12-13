import React from 'react';
import { Activity, Volume2 } from 'lucide-react';
import type { PitchContourAnalysis, SyllablePitchContour } from '../../types';
import { Badge } from '../ui';

interface ToneContourChartProps {
  analysis: PitchContourAnalysis;
  onSpeakWord: (text: string, rate?: number) => void;
}

const SVG_W = 84;
const SVG_H = 52;
const PAD_X = 6;
const PAD_Y = 6;

function chaoToY(chaoVal: number): number {
  const clamped = Math.max(1, Math.min(5, chaoVal));
  const norm = (clamped - 1) / 4; // 0 at bottom (1), 1 at top (5)
  return Number((SVG_H - PAD_Y - norm * (SVG_H - PAD_Y * 2)).toFixed(1));
}

function indexToX(idx: number, total: number): number {
  if (total <= 1) return SVG_W / 2;
  return Number((PAD_X + (idx / (total - 1)) * (SVG_W - PAD_X * 2)).toFixed(1));
}

function buildTargetPath(curve: number[]): string {
  return curve
    .map((val, idx) => `${idx === 0 ? 'M' : 'L'} ${indexToX(idx, curve.length)} ${chaoToY(val)}`)
    .join(' ');
}

function buildUserSegments(curve: Array<number | null>): {
  pathD: string;
  points: Array<{ x: number; y: number }>;
} {
  const pts: Array<{ x: number; y: number }> = [];
  let pathD = '';
  let drawing = false;

  curve.forEach((val, idx) => {
    if (val === null) {
      drawing = false;
      return;
    }
    const x = indexToX(idx, curve.length);
    const y = chaoToY(val);
    pts.push({ x, y });
    pathD += `${drawing ? ' L' : ' M'} ${x} ${y}`;
    drawing = true;
  });

  return { pathD: pathD.trim(), points: pts };
}

function getStrokeColor(score: number): string {
  if (score >= 78) return '#15803D'; // Jade green
  if (score >= 60) return '#D97706'; // Amber
  return '#DC2626'; // Cinnabar red
}

const TONE_LABEL: Record<number, string> = {
  1: 'T1 (55)',
  2: 'T2 (35)',
  3: 'T3 (214)',
  4: 'T4 (51)',
  5: 'Nhẹ',
};

const SyllableTile: React.FC<{
  syl: SyllablePitchContour;
  onSpeakWord: (text: string, rate?: number) => void;
}> = ({ syl, onSpeakWord }) => {
  const targetD = buildTargetPath(syl.targetCurve);
  const { pathD: userD, points } = buildUserSegments(syl.userCurve);
  const stroke = getStrokeColor(syl.contourScore);

  const cardBorder =
    syl.contourScore >= 78
      ? 'border-emerald-500/25 bg-[var(--bg-surface)]'
      : syl.contourScore >= 60
      ? 'border-amber-500/35 bg-amber-500/5'
      : 'border-red-500/40 bg-red-500/8';

  return (
    <button
      type="button"
      onClick={() => onSpeakWord(syl.char, 0.65)}
      title={
        syl.feedbackVi
          ? `${syl.char} (${syl.pinyin}): ${syl.feedbackVi} — Bấm để nghe chậm`
          : `${syl.char} (${syl.pinyin}): ${syl.contourScore}% — Bấm để nghe chậm`
      }
      className={`flex flex-col items-center p-2 rounded-xl border transition-all hover:border-[var(--cinnabar)] cursor-pointer text-left ${cardBorder}`}
    >
      <div className="w-full flex items-center justify-between gap-1 text-[10px]">
        <span className="font-hanzi text-sm font-bold text-[var(--text-ink)]">
          {syl.char}
        </span>
        <span
          className="font-extrabold"
          style={{ color: stroke }}
        >
          {syl.contourScore}%
        </span>
      </div>

      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="w-full h-12 my-0.5 overflow-visible"
        aria-label={`Đường cong thanh điệu chữ ${syl.char}`}
      >
        {/* Chao 5, 3, 1 guide lines */}
        <line x1={PAD_X} y1={chaoToY(5)} x2={SVG_W - PAD_X} y2={chaoToY(5)} stroke="currentColor" strokeOpacity="0.12" strokeWidth="0.8" />
        <line x1={PAD_X} y1={chaoToY(3)} x2={SVG_W - PAD_X} y2={chaoToY(3)} stroke="currentColor" strokeOpacity="0.1" strokeWidth="0.8" strokeDasharray="2 2" />
        <line x1={PAD_X} y1={chaoToY(1)} x2={SVG_W - PAD_X} y2={chaoToY(1)} stroke="currentColor" strokeOpacity="0.12" strokeWidth="0.8" />

        {/* Reference Mandarin curve (dashed) */}
        <path
          d={targetD}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.38"
          strokeWidth="1.8"
          strokeDasharray="3 2.5"
          strokeLinecap="round"
        />

        {/* User's real F0 pitch curve */}
        {userD && (
          <path
            d={userD}
            fill="none"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.length > 0 && (
          <>
            <circle cx={points[0].x} cy={points[0].y} r="2.1" fill={stroke} />
            <circle
              cx={points[points.length - 1].x}
              cy={points[points.length - 1].y}
              r="2.1"
              fill={stroke}
            />
          </>
        )}
      </svg>

      <div className="w-full flex items-center justify-between gap-1 text-[9px] text-[var(--text-muted)]">
        <span className="truncate font-semibold">{syl.pinyin}</span>
        <span className="shrink-0 flex items-center gap-0.5">
          {TONE_LABEL[syl.expectedTone] || `T${syl.expectedTone}`}
          <Volume2 className="w-2.5 h-2.5 text-[var(--cinnabar)]" />
        </span>
      </div>
    </button>
  );
};

export const ToneContourChart: React.FC<ToneContourChartProps> = ({
  analysis,
  onSpeakWord,
}) => {
  if (!analysis || analysis.syllables.length === 0) return null;

  const weakSyllables = analysis.syllables.filter((s) => s.feedbackVi);

  return (
    <div className="pt-2 border-t border-[var(--border-ink)] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-ink)]">
          <Activity className="w-4 h-4 text-[var(--cinnabar)]" />
          <span>Biểu đồ Đường Cong 4 Thanh Điệu (Local DSP)</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap text-[11px]">
          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
            <span className="w-3.5 border-t-2 border-dashed border-current opacity-50" />
            Chuẩn
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
            <span className="w-3.5 border-t-2 border-emerald-600" />
            Giọng bạn
          </span>
          <Badge tone={analysis.overallPitchScore >= 78 ? 'jade' : analysis.overallPitchScore >= 60 ? 'amber' : 'red'}>
            Thanh điệu: {analysis.overallPitchScore}%
          </Badge>
        </div>
      </div>

      {/* Responsive wrapping grid (zero horizontal overflow on mobile!) */}
      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2">
        {analysis.syllables.map((syl) => (
          <SyllableTile key={`${syl.index}-${syl.char}`} syl={syl} onSpeakWord={onSpeakWord} />
        ))}
      </div>

      {weakSyllables.length > 0 && (
        <div className="space-y-1 text-[11px] text-amber-800 dark:text-amber-300 bg-amber-500/10 p-2.5 rounded-xl">
          <div className="font-bold">Gợi ý chỉnh đường cong cao độ (bấm vào ô chữ ở trên để nghe chậm):</div>
          {weakSyllables.slice(0, 3).map((s) => (
            <div key={s.index}>
              • <strong className="font-hanzi">{s.char}</strong> ({s.pinyin}): {s.feedbackVi}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

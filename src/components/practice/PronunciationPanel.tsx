import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Volume2 } from 'lucide-react';
import type { PronunciationResult } from '../../types';
import { Badge, Card } from '../ui';
import { ToneContourChart } from './ToneContourChart';

interface PronunciationPanelProps {
  result: PronunciationResult | null;
  interimTranscript: string;
  isListening: boolean;
  isAssessing?: boolean;
  onSpeakWord: (text: string, rate?: number) => void;
}

export const PronunciationPanel: React.FC<PronunciationPanelProps> = ({
  result,
  interimTranscript,
  isListening,
  isAssessing = false,
  onSpeakWord,
}) => {
  const [showDetails, setShowDetails] = useState(true);
  if (isAssessing) {
    return (
      <Card padding="sm" className="bg-blue-500/8 border-blue-500/25">
        <div className="text-xs sm:text-sm text-center font-semibold text-blue-700 dark:text-blue-300 animate-pulse">
          Đang gửi âm thanh tới Gemini AI để nghe và chấm khắt khe từng thanh điệu...
        </div>
      </Card>
    );
  }

  if (isListening && !result) {
    return (
      <Card padding="sm" className="bg-[var(--bg-subtle)]/70">
        <div className="text-xs sm:text-sm text-center text-[var(--text-muted)]">
          {interimTranscript ? (
            <span>
              Đang nghe:{' '}
              <strong className="font-hanzi text-[var(--text-ink)]">{interimTranscript}</strong>
            </span>
          ) : (
            <span>Đang lắng nghe giọng đọc tiếng Trung (zh-CN)... Hãy đọc rõ câu trên.</span>
          )}
        </div>
      </Card>
    );
  }

  if (!result) return null;

  const scoreTone =
    result.nativeScore >= 85
      ? 'jade'
      : result.nativeScore >= 65
      ? 'amber'
      : 'red';

  const barColor =
    result.nativeScore >= 85
      ? 'bg-emerald-500'
      : result.nativeScore >= 65
      ? 'bg-amber-500'
      : 'bg-red-500';

  const hasExtraDetails =
    result.wrongWords.length > 0 ||
    Boolean(result.pitchContour && result.pitchContour.syllables.length > 0);

  return (
    <Card padding="sm" className="space-y-2.5 sm:space-y-3 border-[var(--border-ink)]">
      {/* Top Native % Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="text-2xl sm:text-3xl font-extrabold text-[var(--text-ink)]">
            {result.nativeScore}%
          </div>
          <div>
            <div className="text-xs font-bold text-[var(--text-ink)]">
              Độ giống người bản xứ
            </div>
            {result.transcript && (
              <div className="text-xs text-[var(--text-muted)]">
                Nhận diện: <span className="font-hanzi font-semibold">{result.transcript}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge tone={result.engineUsed === 'gemini' ? 'blue' : 'neutral'}>
            {result.engineUsed === 'gemini' ? 'Gemini AI Khắt Khe' : 'Web Speech Free'}
          </Badge>
          <Badge tone={scoreTone}>
            {result.nativeScore >= 85
              ? 'Chuẩn bản xứ'
              : result.nativeScore >= 65
              ? 'Khá tốt'
              : 'Cần sửa phát âm'}
          </Badge>
          {hasExtraDetails && (
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)] border border-[var(--border-ink)] cursor-pointer"
            >
              {showDetails ? (
                <>
                  Thu gọn <ChevronUp className="w-3 h-3" />
                </>
              ) : (
                <>
                  Chi tiết <ChevronDown className="w-3 h-3" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* 3 Sub-metrics */}
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="p-2 rounded-xl bg-[var(--bg-subtle)]">
          <div className="text-[var(--text-muted)] text-[11px]">Âm tiết</div>
          <div className="font-bold text-sm">{result.syllableScore}%</div>
          <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 mt-1 overflow-hidden">
            <div className={`h-full ${barColor}`} style={{ width: `${result.syllableScore}%` }} />
          </div>
        </div>
        <div className="p-2 rounded-xl bg-[var(--bg-subtle)]">
          <div className="text-[var(--text-muted)] text-[11px]">Thanh điệu</div>
          <div className="font-bold text-sm">{result.toneScore}%</div>
          <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 mt-1 overflow-hidden">
            <div className={`h-full ${barColor}`} style={{ width: `${result.toneScore}%` }} />
          </div>
        </div>
        <div className="p-2 rounded-xl bg-[var(--bg-subtle)]">
          <div className="text-[var(--text-muted)] text-[11px]">Nhịp & Độ trôi</div>
          <div className="font-bold text-sm">{result.fluencyScore}%</div>
          <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 mt-1 overflow-hidden">
            <div className={`h-full ${barColor}`} style={{ width: `${result.fluencyScore}%` }} />
          </div>
        </div>
      </div>

      <p className="text-xs text-[var(--text-muted)] flex items-start gap-1.5">
        {result.wrongWords.length === 0 ? (
          <CheckCircle2 className="w-4 h-4 text-[var(--jade)] shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
        )}
        <span>{result.summaryVi}</span>
      </p>

      {/* Specific Wrong Words List */}
      {showDetails && result.wrongWords.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-[var(--border-ink)]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Chi tiết từ đọc chưa chuẩn ({result.wrongWords.length} từ):
          </div>
          <div className="space-y-1.5">
            {result.wrongWords.map((w, i) => (
              <div
                key={`${w.token.text}-${i}`}
                className="flex items-center justify-between gap-2 p-2 rounded-xl bg-red-500/8 border border-red-500/20 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div>
                    <span className="font-hanzi text-base font-bold text-red-700 dark:text-red-300 mr-2">
                      {w.token.text}
                    </span>
                    <span className="text-[var(--text-ink)]">
                      {w.tipVi || `Cần đọc chuẩn: ${w.token.pinyin}`}
                    </span>
                  </div>
                  {w.phonemes && w.phonemes.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {w.phonemes.map((ph, pIdx) => (
                        <span
                          key={`${ph.phoneme}-${pIdx}`}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            ph.accuracyScore >= 85
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : ph.accuracyScore >= 70
                              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                              : 'bg-red-500/20 text-red-700 dark:text-red-300'
                          }`}
                        >
                          {ph.phoneme}: {ph.accuracyScore}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onSpeakWord(w.token.text, 0.65)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-ink)] font-semibold hover:bg-[var(--bg-subtle)] shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[var(--cinnabar)]" />
                  Nghe chậm
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4-Tone Pitch Contour Comparison Chart */}
      {showDetails && result.pitchContour && result.pitchContour.syllables.length > 0 && (
        <ToneContourChart analysis={result.pitchContour} onSpeakWord={onSpeakWord} />
      )}
    </Card>
  );
};

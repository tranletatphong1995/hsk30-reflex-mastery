import React, { useEffect, useMemo, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { CheckCircle2, PenTool, Play, RotateCcw } from 'lucide-react';
import { Button } from '../ui';

interface HanziStrokeCanvasProps {
  word: string;
  size?: number;
  initialMode?: 'view' | 'quiz';
  onQuizComplete?: (summary: { char: string; totalMistakes: number }) => void;
}

export const HanziStrokeCanvas: React.FC<HanziStrokeCanvasProps> = ({
  word,
  size = 196,
  initialMode = 'view',
  onQuizComplete,
}) => {
  const chars = useMemo(
    () => [...word].filter((c) => /[\u4e00-\u9fff]/.test(c)),
    [word]
  );

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [mode, setMode] = useState<'view' | 'quiz'>(initialMode);
  const [statusMsg, setStatusMsg] = useState<string>('Bấm "Xem nét" hoặc "Tập viết tay"');
  const [mistakes, setMistakes] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const writerRef = useRef<HanziWriter | null>(null);

  useEffect(() => {
    setSelectedIdx(0);
    setQuizDone(false);
    setMistakes(0);
  }, [word]);

  const activeChar = chars[selectedIdx] || chars[0] || '';

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !activeChar) return;

    el.innerHTML = '';
    setLoadFailed(false);
    setQuizDone(false);
    setMistakes(0);

    let cancelled = false;

    try {
      const writer = HanziWriter.create(el, activeChar, {
        width: size,
        height: size,
        padding: 12,
        showOutline: mode === 'view',
        showCharacter: mode === 'view',
        strokeAnimationSpeed: 1.1,
        delayBetweenStrokes: 160,
        strokeColor: '#1C1917',
        radicalColor: '#C83E2B',
        outlineColor: '#D6CFC2',
        drawingColor: '#C83E2B',
        drawingWidth: 16,
        highlightColor: '#D97706',
        onLoadCharDataError: () => {
          if (!cancelled) {
            setLoadFailed(true);
            setStatusMsg('Không tải được dữ liệu nét viết (kiểm tra mạng hoặc ký tự đặc biệt).');
          }
        },
      });

      writerRef.current = writer;

      if (mode === 'quiz') {
        setStatusMsg(`Hãy viết từng nét của chữ "${activeChar}" trên ô lưới`);
        writer.quiz({
          showHintAfterMisses: 2,
          onMistake: () => {
            if (!cancelled) {
              setMistakes((m) => m + 1);
            }
          },
          onComplete: (summary) => {
            if (!cancelled) {
              setQuizDone(true);
              setStatusMsg(
                `Hoàn thành chữ "${activeChar}"! (Nhầm ${summary.totalMistakes} nét)`
              );
              onQuizComplete?.({
                char: activeChar,
                totalMistakes: summary.totalMistakes,
              });
            }
          },
        });
      } else {
        setStatusMsg(`Thứ tự nét chữ "${activeChar}" — màu đỏ là bộ thủ chính`);
      }
    } catch {
      setLoadFailed(true);
    }

    return () => {
      cancelled = true;
      writerRef.current = null;
      if (el) el.innerHTML = '';
    };
  }, [activeChar, mode, size, onQuizComplete]);

  if (chars.length === 0) {
    return (
      <div className="p-4 rounded-xl bg-[var(--bg-subtle)] text-xs text-[var(--text-muted)] text-center">
        Ký tự này không có nét chữ Hán để tập viết.
      </div>
    );
  }

  const handleAnimate = () => {
    setMode('view');
    setTimeout(() => {
      writerRef.current?.animateCharacter();
    }, 80);
  };

  const handleStartQuiz = () => {
    setQuizDone(false);
    setMistakes(0);
    if (mode === 'quiz') {
      // Force restart by toggling briefly
      setMode('view');
      setTimeout(() => setMode('quiz'), 30);
    } else {
      setMode('quiz');
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Multi-character selector */}
      {chars.length > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {chars.map((ch, idx) => (
            <button
              key={`${ch}-${idx}`}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`w-10 h-10 rounded-xl font-hanzi text-xl font-bold border transition-all cursor-pointer ${
                idx === selectedIdx
                  ? 'bg-[var(--cinnabar)] text-white border-[var(--cinnabar)] shadow-sm'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-ink)] border-[var(--border-ink)] hover:border-[var(--cinnabar)]'
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      )}

      {/* Tian Zi Ge (田字格) Writing Grid */}
      <div
        className="relative rounded-2xl border-2 border-[var(--cinnabar)]/40 bg-[#FFFDF9] shadow-inner select-none touch-none overflow-hidden"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 100 100"
          className="absolute inset-0 pointer-events-none"
          aria-hidden="true"
        >
          <line x1="50" y1="0" x2="50" y2="100" stroke="#E5D9C5" strokeWidth="0.8" strokeDasharray="3 3" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="#E5D9C5" strokeWidth="0.8" strokeDasharray="3 3" />
          <line x1="0" y1="0" x2="100" y2="100" stroke="#EFE6D8" strokeWidth="0.6" strokeDasharray="2 3" />
          <line x1="100" y1="0" x2="0" y2="100" stroke="#EFE6D8" strokeWidth="0.6" strokeDasharray="2 3" />
        </svg>

        {loadFailed ? (
          <div className="absolute inset-0 flex items-center justify-center font-hanzi text-7xl text-[#1C1917]/80">
            {activeChar}
          </div>
        ) : (
          <div ref={containerRef} className="relative z-10" />
        )}
      </div>

      {/* Status + Controls */}
      <div className="text-center space-y-2 w-full">
        <div className="text-xs font-medium text-[var(--text-muted)] flex items-center justify-center gap-1.5">
          {quizDone && <CheckCircle2 className="w-4 h-4 text-[var(--jade)] shrink-0" />}
          <span>{statusMsg}</span>
          {mode === 'quiz' && mistakes > 0 && !quizDone && (
            <span className="text-amber-600 font-semibold">(Nhầm: {mistakes})</span>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 flex-wrap">
          <Button variant="secondary" size="sm" onClick={handleAnimate}>
            <Play className="w-3.5 h-3.5" />
            Xem nét viết
          </Button>
          <Button variant="primary" size="sm" onClick={handleStartQuiz}>
            {mode === 'quiz' ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                Viết lại chữ này
              </>
            ) : (
              <>
                <PenTool className="w-3.5 h-3.5" />
                Tập viết tay
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};

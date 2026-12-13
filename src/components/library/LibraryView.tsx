import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, PenTool, Search, Volume2 } from 'lucide-react';
import type { HskLevel, SentenceToken, VocabItem } from '../../types';
import { useLearningStore, useTts } from '../../hooks';
import { Badge, Button, Card } from '../ui';
import { WordInspectorModal } from '../writing';

export const LibraryView: React.FC = () => {
  const { state, allLoadedDatasets, ensureLevelLoaded } = useLearningStore();
  const { speak } = useTts(state.settings.ttsRate, state.settings.ttsVoiceName);

  const [selectedLevel, setSelectedLevel] = useState<HskLevel>(state.activeLevel);
  const [subTab, setSubTab] = useState<'vocab' | 'grammar'>('vocab');
  const [query, setQuery] = useState('');
  const [selectedVocab, setSelectedVocab] = useState<VocabItem | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    ensureLevelLoaded(selectedLevel);
    setPage(1);
  }, [selectedLevel, ensureLevelLoaded]);

  const dataset = allLoadedDatasets[selectedLevel];

  const filteredVocab = useMemo(() => {
    if (!dataset) return [];
    const q = query.trim().toLowerCase();
    if (!q) return dataset.vocab;
    return dataset.vocab.filter(
      (v) =>
        v.hanzi.includes(q) ||
        v.pinyin.toLowerCase().includes(q) ||
        v.meaningVi.toLowerCase().includes(q) ||
        v.hanViet.toLowerCase().includes(q)
    );
  }, [dataset, query]);

  const filteredGrammar = useMemo(() => {
    if (!dataset) return [];
    const q = query.trim().toLowerCase();
    if (!q) return dataset.grammar;
    return dataset.grammar.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.pattern.toLowerCase().includes(q) ||
        g.explanationVi.toLowerCase().includes(q)
    );
  }, [dataset, query]);

  const PAGE_SIZE = 40;
  const visibleVocab = filteredVocab.slice(0, page * PAGE_SIZE);

  const tokenForInspector: SentenceToken | null = selectedVocab
    ? {
        text: selectedVocab.hanzi,
        pinyin: selectedVocab.pinyin,
        toneNumbers: [],
        meaningVi: selectedVocab.meaningVi,
        vocabId: selectedVocab.vocabId,
        isPunctuation: false,
        isTargetWord: true,
      }
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Từ điển & Ngữ pháp HSK 3.0
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Tra cứu trọn bộ 2.000 từ vựng chuẩn HSK 3.0 (Cấp 1–4) & bấm vào bất kỳ từ nào để tập viết nét.
          </p>
        </div>

        <div className="flex gap-1.5">
          {([1, 2, 3, 4] as HskLevel[]).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                selectedLevel === lvl
                  ? 'bg-[var(--cinnabar)] text-white border-[var(--cinnabar)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-ink)] border-[var(--border-ink)]'
              }`}
            >
              HSK {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Subtabs + Search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] sm:w-64 shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('vocab')}
            className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'vocab'
                ? 'bg-[var(--bg-surface)] text-[var(--cinnabar)] shadow-sm'
                : 'text-[var(--text-muted)]'
            }`}
          >
            Từ vựng ({dataset?.vocab.length || '...'})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('grammar')}
            className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'grammar'
                ? 'bg-[var(--bg-surface)] text-[var(--cinnabar)] shadow-sm'
                : 'text-[var(--text-muted)]'
            }`}
          >
            Ngữ pháp ({dataset?.grammar.length || '...'})
          </button>
        </div>

        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm chữ Hán, Pinyin, nghĩa tiếng Việt hoặc âm Hán-Việt..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-ink)] text-sm focus:outline-none focus:border-[var(--cinnabar)]"
          />
        </div>
      </div>

      {!dataset ? (
        <Card padding="lg" className="text-center text-sm text-[var(--text-muted)]">
          Đang tải bộ dữ liệu HSK {selectedLevel}...
        </Card>
      ) : subTab === 'vocab' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleVocab.map((v) => (
              <Card
                key={v.vocabId}
                padding="sm"
                className="flex flex-col justify-between gap-2 hover:border-[var(--cinnabar)] transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-hanzi text-2xl font-bold">{v.hanzi}</span>
                      <span className="text-xs font-semibold text-[var(--cinnabar)]">
                        {v.pinyin}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-ink)] mt-1">
                      {v.meaningVi}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {v.posVi}
                      {v.hanViet ? ` • Hán-Việt: ${v.hanViet}` : ''}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => speak(v.hanzi, 0.9)}
                    aria-label={`Nghe ${v.hanzi}`}
                    className="p-2 rounded-lg bg-[var(--bg-subtle)] hover:bg-[#EAE1D0] dark:hover:bg-[#322C29] cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-4 h-4 text-[var(--cinnabar)]" />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-ink)]">
                  <Badge tone="neutral">HSK {v.level}</Badge>
                  <button
                    type="button"
                    onClick={() => setSelectedVocab(v)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--cinnabar)] hover:underline cursor-pointer"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    Xem nét viết & Mẹo nhớ
                  </button>
                </div>
              </Card>
            ))}
          </div>

          {visibleVocab.length < filteredVocab.length && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={() => setPage((p) => p + 1)}>
                Xem thêm ({filteredVocab.length - visibleVocab.length} từ nữa)
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGrammar.map((g) => (
            <Card key={g.id} padding="md" className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[var(--cinnabar)]" />
                  {g.title}
                </h3>
                <Badge tone="cinnabar">{g.pattern}</Badge>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-ink)] leading-relaxed">
                {g.explanationVi}
              </p>
              {g.commonMistakeVi && (
                <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 p-2.5 rounded-xl">
                  <strong>Lỗi thường gặp:</strong> {g.commonMistakeVi}
                </div>
              )}
              {g.exampleChinese && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-ink)] text-xs">
                  <div>
                    <span className="font-hanzi text-base font-bold mr-2">
                      {g.exampleChinese}
                    </span>
                    <span className="text-[var(--text-muted)]">({g.exampleVi})</span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => speak(g.exampleChinese!, 0.9)}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Nghe ví dụ
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <WordInspectorModal
        open={Boolean(selectedVocab)}
        onClose={() => setSelectedVocab(null)}
        token={tokenForInspector}
        vocabItem={selectedVocab || undefined}
        isNoPinyinStage={false}
        onSpeakWord={(txt, rate) => speak(txt, rate)}
      />
    </div>
  );
};

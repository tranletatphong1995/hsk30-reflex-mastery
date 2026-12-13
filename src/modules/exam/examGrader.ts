import type {
  ExamAnswerRecord,
  ExamAttempt,
  ExamResult,
  ExamSectionType,
  WeakSpotDiagnosis,
} from '../../types';
import { LEARNING_RULES } from '../../config/appConfig';

const SECTIONS: ExamSectionType[] = [
  'pronunciation_no_pinyin',
  'meaning_reflex',
  'grammar_reorder',
  'hanzi_writing',
];

function buildWeakReason(section: ExamSectionType, promptVi: string): string {
  switch (section) {
    case 'pronunciation_no_pinyin':
      return `Phát âm câu không Pinyin chưa đạt chuẩn. Cần quay lại đọc 30 lần không Pinyin để sửa thanh điệu & độ trôi chảy.`;
    case 'meaning_reflex':
      return `Phản xạ nối chữ Hán ↔ nghĩa tiếng Việt bị nhầm lẫn. Cần ôn lại câu gốc 30 lần.`;
    case 'grammar_reorder':
      return `Hổng cấu trúc ngữ pháp khi ghép câu (${promptVi.slice(0, 60)}...). Cần luyện lại câu mẫu 30 lần.`;
    case 'hanzi_writing':
      return `Chưa vững mặt chữ & bút thuận Hán tự. Cần luyện đọc 30 lần kèm tập viết lại chữ này.`;
  }
}

/**
 * Evaluates a completed exam attempt.
 * Passing criteria: overall >= 85% AND every section >= 75%.
 * Failing produces precise WeakSpotDiagnosis entries pointing back to the exact sentences/chars to repair.
 */
export function gradeExamAttempt(attempt: ExamAttempt): ExamResult {
  const sectionScores: Record<ExamSectionType, number> = {
    pronunciation_no_pinyin: 0,
    meaning_reflex: 0,
    grammar_reorder: 0,
    hanzi_writing: 0,
  };

  const weakSpots: WeakSpotDiagnosis[] = [];
  let totalScoreSum = 0;

  for (const sec of SECTIONS) {
    const qs = attempt.questions.filter((q) => q.section === sec);
    if (qs.length === 0) {
      sectionScores[sec] = 100;
      continue;
    }

    let secSum = 0;
    for (const q of qs) {
      const ans: ExamAnswerRecord | undefined = attempt.answers[q.id];
      const qScore = ans ? ans.score : 0;
      secSum += qScore;
      totalScoreSum += qScore;

      if (!ans || !ans.isCorrect || qScore < 75) {
        weakSpots.push({
          id: `rem-${attempt.seed}-${q.id}`,
          section: q.section,
          sentenceId: q.sourceSentenceId,
          grammarId: q.sourceGrammarId,
          vocabId: q.sourceVocabIds[0],
          targetChar: q.targetChar,
          reasonVi: buildWeakReason(q.section, q.promptVi),
          requiredRemediationReps: LEARNING_RULES.REMEDIATION_REPS,
          requiresWritingQuiz: q.section === 'hanzi_writing',
        });
      }
    }

    sectionScores[sec] = Math.round(secSum / qs.length);
  }

  const overallScore =
    attempt.questions.length > 0
      ? Math.round(totalScoreSum / attempt.questions.length)
      : 0;

  const allSectionsPass = SECTIONS.every(
    (sec) => sectionScores[sec] >= LEARNING_RULES.EXAM_MIN_SECTION_SCORE
  );
  const passed =
    overallScore >= LEARNING_RULES.EXAM_PASS_SCORE && allSectionsPass && weakSpots.length === 0;

  // Deduplicate weak spots on the same sentenceId (merge writing requirement if either requires it)
  const dedupedMap = new Map<string, WeakSpotDiagnosis>();
  for (const ws of weakSpots) {
    const existing = dedupedMap.get(ws.sentenceId);
    if (!existing) {
      dedupedMap.set(ws.sentenceId, ws);
    } else {
      dedupedMap.set(ws.sentenceId, {
        ...existing,
        requiresWritingQuiz: existing.requiresWritingQuiz || ws.requiresWritingQuiz,
        targetChar: existing.targetChar || ws.targetChar,
        reasonVi: `${existing.reasonVi} + ${ws.section === 'hanzi_writing' ? 'Viết lại chữ Hán' : 'Ôn thêm cấu trúc'}`,
      });
    }
  }

  return {
    seed: attempt.seed,
    level: attempt.level,
    completedAt: Date.now(),
    overallScore,
    passed,
    sectionScores,
    weakSpots: passed ? [] : Array.from(dedupedMap.values()),
  };
}

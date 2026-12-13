import type { SentenceToken } from './curriculum';

export type PhonemeStatus = 'correct' | 'tone_error' | 'near_phonetic' | 'wrong' | 'missing';

export type SpeechEngineMode = 'gemini' | 'free';

export type EnginePreference = 'auto' | 'free_only';

export type GeminiModelId = 'gemini-2.5-flash' | 'gemini-2.5-flash-lite';

export interface PhonemeDetail {
  phoneme: string;
  accuracyScore: number;
  isToneBearing: boolean;
  toneDigit?: number;
}

export interface CharacterPronunciationFeedback {
  index: number;
  targetChar: string;
  spokenChar: string;
  targetPinyin: string;
  spokenPinyin: string;
  targetTone: number;
  spokenTone: number;
  acceptedTones: number[];
  status: PhonemeStatus;
  score: number;
  tipVi?: string;
}

export interface WordPronunciationFeedback {
  tokenIndex: number;
  token: SentenceToken;
  status: PhonemeStatus;
  score: number;
  spokenPinyin: string;
  tipVi?: string;
  characters: CharacterPronunciationFeedback[];
  phonemes?: PhonemeDetail[];
}

export interface PitchFrameSample {
  timeMs: number;
  f0Hz: number | null;
  rms: number;
}

export interface SyllablePitchContour {
  index: number;
  char: string;
  pinyin: string;
  expectedTone: number;
  matchedTone: number;
  contourScore: number;
  userCurve: Array<number | null>;
  targetCurve: number[];
  feedbackVi?: string;
}

export interface PitchContourAnalysis {
  overallPitchScore: number;
  voicedFrameCount: number;
  pitchRangeSemitones: number;
  syllables: SyllablePitchContour[];
}

export interface AcousticMetrics {
  durationMs: number;
  averageVolume: number;
  peakVolume: number;
  voicedRatio: number;
  pitchVariance: number;
  pitchFrames?: PitchFrameSample[];
}

export interface AsrAlternative {
  transcript: string;
  confidence: number;
}

export interface PronunciationResult {
  nativeScore: number;
  syllableScore: number;
  toneScore: number;
  fluencyScore: number;
  asrConfidence: number;
  completenessScore?: number;
  engineUsed?: SpeechEngineMode;
  transcript: string;
  isPassable: boolean;
  summaryVi: string;
  wordFeedback: WordPronunciationFeedback[];
  characterFeedback: CharacterPronunciationFeedback[];
  wrongWords: WordPronunciationFeedback[];
  pitchContour?: PitchContourAnalysis;
  timestamp: number;
}

export interface SpeechCapability {
  speechRecognitionSupported: boolean;
  speechSynthesisSupported: boolean;
  mediaRecorderSupported: boolean;
  audioContextSupported: boolean;
  isSecureContext: boolean;
}

import type {
  PitchContourAnalysis,
  PitchFrameSample,
  SyllablePitchContour,
} from '../../types';
import { analyzeTargetSyllables } from './toneSandhi';

const MIN_F0_HZ = 75;
const MAX_F0_HZ = 480;
const MIN_RMS = 0.015;
const CURVE_POINTS = 8;

/**
 * YIN fundamental frequency (F0) detector on a time-domain Float32Array frame.
 * Returns { f0Hz: null, rms } on unvoiced/silent frames.
 */
export function detectYinPitchHz(
  frame: Float32Array,
  sampleRate: number,
  threshold = 0.16
): { f0Hz: number | null; rms: number } {
  if (!frame || frame.length < 64 || sampleRate <= 0) {
    return { f0Hz: null, rms: 0 };
  }

  let sumSq = 0;
  for (let i = 0; i < frame.length; i++) {
    sumSq += frame[i] * frame[i];
  }
  const rms = Math.sqrt(sumSq / frame.length);
  if (rms < MIN_RMS) {
    return { f0Hz: null, rms };
  }

  const minTau = Math.max(2, Math.floor(sampleRate / MAX_F0_HZ));
  const maxTau = Math.min(Math.floor(frame.length / 2) - 1, Math.ceil(sampleRate / MIN_F0_HZ));
  if (maxTau <= minTau) {
    return { f0Hz: null, rms };
  }

  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let acc = 0;
    const limit = frame.length - tau;
    for (let i = 0; i < limit; i++) {
      const delta = frame[i] - frame[i + tau];
      acc += delta * delta;
    }
    diff[tau] = acc;
  }

  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  let bestTau = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  if (bestTau === -1) {
    let minVal = 1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmndf[tau] < minVal) {
        minVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (minVal >= 0.28 || bestTau === -1) {
      return { f0Hz: null, rms };
    }
  }

  // Parabolic interpolation for sub-sample precision
  let refinedTau = bestTau;
  if (bestTau > minTau && bestTau < maxTau) {
    const s0 = cmndf[bestTau - 1];
    const s1 = cmndf[bestTau];
    const s2 = cmndf[bestTau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      const shift = (s2 - s0) / denom;
      refinedTau = bestTau + Math.max(-0.5, Math.min(0.5, shift));
    }
  }

  const f0Hz = sampleRate / refinedTau;
  if (!Number.isFinite(f0Hz) || f0Hz < MIN_F0_HZ || f0Hz > MAX_F0_HZ) {
    return { f0Hz: null, rms };
  }
  return { f0Hz: Number(f0Hz.toFixed(1)), rms };
}

/**
 * Canonical 8-point Chao 1..5 pitch curves for Mandarin 4 tones + neutral tone.
 */
export function buildTargetToneCurve(tone: number, points = CURVE_POINTS): number[] {
  const out: number[] = [];
  for (let i = 0; i < points; i++) {
    const t = points <= 1 ? 0 : i / (points - 1);
    switch (tone) {
      case 1: // 55 high flat
        out.push(4.4);
        break;
      case 2: // 35 rising
        out.push(Number((2.5 + 2.1 * t).toFixed(2)));
        break;
      case 3: // 214 dipping
        out.push(
          Number((t < 0.55 ? 2.5 - 2.2 * t : 1.3 + 2.4 * (t - 0.55)).toFixed(2))
        );
        break;
      case 4: // 51 sharp falling
        out.push(Number((4.6 - 3.2 * t).toFixed(2)));
        break;
      default: // 5 neutral mid
        out.push(2.8);
        break;
    }
  }
  return out;
}

function medianSmoothF0(frames: PitchFrameSample[]): Array<number | null> {
  return frames.map((f, idx) => {
    if (f.f0Hz === null) return null;
    const neighbors: number[] = [];
    for (let k = Math.max(0, idx - 1); k <= Math.min(frames.length - 1, idx + 1); k++) {
      const val = frames[k].f0Hz;
      if (val !== null) neighbors.push(val);
    }
    neighbors.sort((a, b) => a - b);
    return neighbors[Math.floor(neighbors.length / 2)];
  });
}

function hzToSemitones(hz: number): number {
  return 12 * Math.log2(hz / 100);
}

function resampleSegmentToChao(
  chaoSlice: Array<number | null>,
  points = CURVE_POINTS
): Array<number | null> {
  if (chaoSlice.length === 0) return new Array(points).fill(null);

  const valid = chaoSlice.filter((v): v is number => v !== null);
  if (valid.length === 0) return new Array(points).fill(null);

  const out: Array<number | null> = [];
  for (let i = 0; i < points; i++) {
    const start = Math.floor((i * chaoSlice.length) / points);
    const end = Math.max(start + 1, Math.floor(((i + 1) * chaoSlice.length) / points));
    const bucket = chaoSlice
      .slice(start, end)
      .filter((v): v is number => v !== null);
    if (bucket.length > 0) {
      const avg = bucket.reduce((a, b) => a + b, 0) / bucket.length;
      out.push(Number(avg.toFixed(2)));
    } else {
      out.push(null);
    }
  }
  return out;
}

function scoreContourAgainstTone(
  userCurve: Array<number | null>,
  tone: number
): { score: number; feedbackVi?: string } {
  const validPairs: Array<{ idx: number; val: number }> = [];
  userCurve.forEach((v, idx) => {
    if (v !== null) validPairs.push({ idx, val: v });
  });

  if (validPairs.length < 2) {
    return {
      score: 55,
      feedbackVi: 'Chưa thu đủ độ dài âm thanh có thanh điệu ở chữ này.',
    };
  }

  const targetCurve = buildTargetToneCurve(tone, userCurve.length);
  const first = validPairs[0].val;
  const last = validPairs[validPairs.length - 1].val;
  const vals = validPairs.map((p) => p.val);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const meanVal = vals.reduce((a, b) => a + b, 0) / vals.length;
  const span = maxVal - minVal;
  const netDelta = last - first;

  // Root-mean-square closeness to canonical Chao curve
  let sqErr = 0;
  for (const p of validPairs) {
    const d = p.val - targetCurve[p.idx];
    sqErr += d * d;
  }
  const rmse = Math.sqrt(sqErr / validPairs.length);
  const baseCloseness = Math.max(20, Math.min(100, 100 - rmse * 22));

  let shapeScore = 80;
  let feedbackVi: string | undefined;

  if (tone === 1) {
    // High flat: must stay reasonably high and steady (not plunging like tone 4)
    const steadyScore = span <= 1.2 ? 96 : Math.max(40, 96 - (span - 1.2) * 28);
    const heightScore = meanVal >= 3.2 ? 96 : Math.max(35, 96 - (3.2 - meanVal) * 35);
    shapeScore = (steadyScore + heightScore) / 2;
    if (netDelta < -1.0 || meanVal < 3.0) {
      feedbackVi = 'Thanh 1 cần giữ cao và đều, tránh bị tụt giọng xuống thấp.';
    }
  } else if (tone === 2) {
    // Rising: netDelta must go up noticeably
    if (netDelta >= 0.75) {
      shapeScore = Math.min(100, 82 + netDelta * 12);
    } else if (netDelta >= 0.25) {
      shapeScore = 68;
      feedbackVi = 'Thanh 2 hơi ngang — cần kéo giọng đi lên cao rõ hơn ở cuối.';
    } else {
      shapeScore = 42;
      feedbackVi = 'Thanh 2 chưa đi lên — giọng bị ngang hoặc rơi xuống.';
    }
  } else if (tone === 3) {
    // Dipping (or natural half-3rd low tone <= 2.45)
    if (minVal <= 2.45) {
      shapeScore = 92;
    } else if (minVal <= 3.0) {
      shapeScore = 66;
      feedbackVi = 'Thanh 3 cần hạ giọng trầm sâu xuống đáy rồi mới nhích lên.';
    } else {
      shapeScore = 40;
      feedbackVi = 'Thanh 3 đọc quá cao — phải hạ giọng xuống quãng trầm.';
    }
  } else if (tone === 4) {
    // Sharp falling: netDelta must drop sharply
    if (netDelta <= -0.95) {
      shapeScore = Math.min(100, 84 + Math.abs(netDelta) * 8);
    } else if (netDelta <= -0.35) {
      shapeScore = 66;
      feedbackVi = 'Thanh 4 rơi chưa đủ mạnh — cần bật cao rồi rơi dứt khoát xuống thấp.';
    } else {
      shapeScore = 36;
      feedbackVi = 'Thanh 4 bị đọc ngang hoặc đi lên — cần rơi dứt khoát từ cao xuống thấp.';
    }
  } else {
    shapeScore = span <= 1.8 ? 90 : 75;
  }

  const combined = Math.round(shapeScore * 0.65 + baseCloseness * 0.35);
  if (combined >= 72) feedbackVi = undefined;

  return {
    score: Math.max(0, Math.min(100, combined)),
    feedbackVi,
  };
}

/**
 * Analyzes pitch contour frames across the target Mandarin sentence,
 * returning per-syllable 8-point Chao (1-5) curves and strict contour scores.
 */
export function analyzePitchFromFrames(
  frames: PitchFrameSample[],
  targetChinese: string
): PitchContourAnalysis | null {
  const targetSyllables = analyzeTargetSyllables(targetChinese);
  if (targetSyllables.length === 0 || frames.length < 4) return null;

  const smoothed = medianSmoothF0(frames);
  const firstVoiced = smoothed.findIndex((v) => v !== null);
  let lastVoiced = -1;
  for (let i = smoothed.length - 1; i >= 0; i--) {
    if (smoothed[i] !== null) {
      lastVoiced = i;
      break;
    }
  }

  if (firstVoiced === -1 || lastVoiced <= firstVoiced) return null;

  const activeF0 = smoothed.slice(firstVoiced, lastVoiced + 1);
  const voicedHz = activeF0.filter((v): v is number => v !== null);
  if (voicedHz.length < 4) return null;

  const semis = voicedHz.map(hzToSemitones).sort((a, b) => a - b);
  const p05 = semis[Math.floor(semis.length * 0.05)];
  const p95 = semis[Math.min(semis.length - 1, Math.floor(semis.length * 0.95))];
  const pitchRangeSemitones = Number(Math.max(0, p95 - p05).toFixed(2));

  // Enforce a floor span of 5.5 semitones centered on speaker median so monotone voices stay flat!
  const medianSemi = semis[Math.floor(semis.length / 2)];
  const effectiveSpan = Math.max(5.5, pitchRangeSemitones);
  const lowAnchor = pitchRangeSemitones >= 5.5 ? p05 : medianSemi - effectiveSpan / 2;

  const chaoStream: Array<number | null> = activeF0.map((hz) => {
    if (hz === null) return null;
    const norm = (hzToSemitones(hz) - lowAnchor) / effectiveSpan;
    const chao = 1 + Math.max(0, Math.min(1, norm)) * 4;
    return Number(chao.toFixed(2));
  });

  // Partition active span cleanly across N target syllables
  const n = targetSyllables.length;
  const syllables: SyllablePitchContour[] = [];

  for (let i = 0; i < n; i++) {
    const startIdx = Math.floor((i * chaoStream.length) / n);
    const endIdx = Math.max(startIdx + 1, Math.floor(((i + 1) * chaoStream.length) / n));
    const slice = chaoStream.slice(startIdx, endIdx);
    const userCurve = resampleSegmentToChao(slice, CURVE_POINTS);

    const syl = targetSyllables[i];
    let bestTone = syl.tone;
    let bestEval = scoreContourAgainstTone(userCurve, syl.tone);

    for (const candidateTone of syl.acceptedTones) {
      const ev = scoreContourAgainstTone(userCurve, candidateTone);
      if (ev.score > bestEval.score) {
        bestEval = ev;
        bestTone = candidateTone;
      }
    }

    syllables.push({
      index: i,
      char: syl.char,
      pinyin: syl.pinyin,
      expectedTone: bestTone,
      matchedTone: bestTone,
      contourScore: bestEval.score,
      userCurve,
      targetCurve: buildTargetToneCurve(bestTone, CURVE_POINTS),
      feedbackVi: bestEval.feedbackVi,
    });
  }

  const overallPitchScore = Math.round(
    syllables.reduce((sum, s) => sum + s.contourScore, 0) / Math.max(1, syllables.length)
  );

  return {
    overallPitchScore,
    voicedFrameCount: voicedHz.length,
    pitchRangeSemitones,
    syllables,
  };
}

/**
 * Slides a ~40ms window over decoded mono PCM samples (used with WavSpeechRecorder)
 * to extract YIN pitch frames and analyze Mandarin tone contours.
 */
export function analyzePitchFromPcm(
  samples: Float32Array,
  sampleRate: number,
  targetChinese: string
): PitchContourAnalysis | null {
  if (!samples || samples.length < 512 || sampleRate <= 0) return null;

  const winSize = Math.min(2048, Math.max(512, Math.round(sampleRate * 0.042)));
  const hopSize = Math.max(160, Math.round(sampleRate * 0.016));
  const frames: PitchFrameSample[] = [];

  for (let start = 0; start + winSize <= samples.length; start += hopSize) {
    const frame = samples.subarray(start, start + winSize);
    const { f0Hz, rms } = detectYinPitchHz(frame, sampleRate);
    frames.push({
      timeMs: Math.round((start / sampleRate) * 1000),
      f0Hz,
      rms,
    });
  }

  return analyzePitchFromFrames(frames, targetChinese);
}

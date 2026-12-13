import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { BRAND } from '../../config/appConfig';
import {
  detectSpeechCapability,
  exportProgressToken,
  importProgressToken,
  resolveActiveSpeechEngine,
} from '../../modules';
import { useLearningStore, useTts } from '../../hooks';
import type { GeminiModelId } from '../../types';
import { Badge, Button, ModalSheet } from '../ui';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const GEMINI_MODELS: Array<{ value: GeminiModelId; label: string }> = [
  { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Nghe & chấm thanh điệu chuẩn nhất)' },
  { value: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (Siêu nhanh, hạn mức cao hơn)' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
}) => {
  const { state, dispatch, geminiServerConfigured } = useLearningStore();
  const { voices, speak } = useTts(state.settings.ttsRate, state.settings.ttsVoiceName);
  const capability = detectSpeechCapability();

  const [importText, setImportText] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const engineInfo = useMemo(
    () => resolveActiveSpeechEngine(state.geminiQuota, geminiServerConfigured),
    [state.geminiQuota, geminiServerConfigured]
  );

  const usedPct = Math.min(
    100,
    Math.round(
      (state.geminiQuota.usedRequestsToday /
        Math.max(1, state.geminiQuota.dailyRequestLimit)) *
        100
    )
  );

  const handleCopyToken = async () => {
    const token = exportProgressToken(state);
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setStatusMsg('Đã sao chép mã đồng bộ tiến độ! Dán mã này sang điện thoại hoặc máy tính khác.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setImportText(token);
      setStatusMsg('Đã xuất mã tiến độ vào ô bên dưới — hãy chọn tất cả và sao chép.');
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hsk30-reflex-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const imported = importProgressToken(importText);
    if (!imported) {
      setStatusMsg('Mã hoặc file JSON không hợp lệ. Vui lòng kiểm tra lại.');
      return;
    }
    dispatch({ type: 'IMPORT_STATE', state: imported });
    setImportText('');
    setStatusMsg('Khôi phục & đồng bộ tiến độ thành công!');
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Cài đặt & Đồng bộ Thiết bị"
      subtitle={`Tác giả: ${BRAND.author}`}
      maxWidthClass="sm:max-w-lg"
    >
      <div className="space-y-5 text-sm">
        {/* Gemini Audio Strict Engine + Auto-Failover Panel */}
        <div className="p-3.5 rounded-xl bg-blue-500/8 border border-blue-500/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold flex items-center gap-1.5 text-[var(--text-ink)]">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Chấm phát âm khắt khe Google Gemini (Không cần thẻ)
            </div>
            <Badge tone={engineInfo.engine === 'gemini' ? 'blue' : 'jade'}>
              {engineInfo.engine === 'gemini' ? 'Đang chạy Gemini' : 'Đang chạy Free'}
            </Badge>
          </div>

          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {engineInfo.reasonVi}
          </p>

          {/* Daily Free Quota Bar */}
          <div className="space-y-1.5 bg-[var(--bg-surface)] p-2.5 rounded-xl border border-[var(--border-ink)]">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>
                Đã dùng hôm nay: <strong>{state.geminiQuota.usedRequestsToday}</strong> /{' '}
                {state.geminiQuota.dailyRequestLimit} lượt ({usedPct}%)
              </span>
              <span className="text-blue-700 dark:text-blue-300">
                Còn: {engineInfo.remainingRequests} lượt
              </span>
            </div>
            <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  usedPct >= 100 ? 'bg-amber-500' : 'bg-blue-600'
                }`}
                style={{ width: `${usedPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <RefreshCw className="w-3 h-3" />
                Reset & tự về Gemini lúc: <strong>{engineInfo.resetTimeVi}</strong> (còn{' '}
                {engineInfo.resetCountdownVi})
              </span>
            </div>
          </div>

          {/* Engine Mode Preference */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                dispatch({
                  type: 'UPDATE_GEMINI_CONFIG',
                  patch: { enginePreference: 'auto' },
                })
              }
              className={`py-2 px-2.5 rounded-lg text-xs font-bold border cursor-pointer ${
                state.geminiQuota.enginePreference === 'auto'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-[var(--bg-surface)] border-[var(--border-ink)] text-[var(--text-muted)]'
              }`}
            >
              Tự động: Gemini → Free
            </button>
            <button
              type="button"
              onClick={() =>
                dispatch({
                  type: 'UPDATE_GEMINI_CONFIG',
                  patch: { enginePreference: 'free_only' },
                })
              }
              className={`py-2 px-2.5 rounded-lg text-xs font-bold border cursor-pointer ${
                state.geminiQuota.enginePreference === 'free_only'
                  ? 'bg-[var(--jade)] text-white border-[var(--jade)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-ink)] text-[var(--text-muted)]'
              }`}
            >
              Chỉ dùng Free trình duyệt
            </button>
          </div>

          {/* Model + Daily Cap + API Key */}
          <div className="space-y-2 pt-1">
            <select
              value={state.geminiQuota.model}
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_GEMINI_CONFIG',
                  patch: { model: e.target.value as GeminiModelId },
                })
              }
              className="w-full p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-ink)] text-xs"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.value} value={m.value}>
                  Model: {m.label}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="gemini-daily-cap" className="font-semibold">
                Giới hạn lượt Gemini/ngày:
              </label>
              <input
                id="gemini-daily-cap"
                type="number"
                min={10}
                max={1500}
                value={state.geminiQuota.dailyRequestLimit}
                onChange={(e) =>
                  dispatch({
                    type: 'UPDATE_GEMINI_CONFIG',
                    patch: { dailyRequestLimit: Math.max(10, Number(e.target.value) || 250) },
                  })
                }
                className="w-24 px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-ink)] text-xs text-right"
              />
            </div>

            {geminiServerConfigured ? (
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 p-2 rounded-lg">
                Server Vercel đã gắn sẵn Gemini API Key — dùng chung tự động trên cả Điện thoại và Máy tính.
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="password"
                  value={state.geminiQuota.customKey}
                  onChange={(e) =>
                    dispatch({
                      type: 'UPDATE_GEMINI_CONFIG',
                      patch: { customKey: e.target.value },
                    })
                  }
                  placeholder="Dán Gemini API Key (AIza...) — miễn phí, không cần thẻ..."
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-ink)] text-xs focus:outline-none focus:border-blue-500"
                />
                <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                  Cách lấy Key trong 30 giây (<strong>100% không cần thẻ ngân hàng</strong>): Mở{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-600 dark:text-blue-400 underline font-semibold"
                  >
                    aistudio.google.com/apikey
                  </a>{' '}
                  → đăng nhập Gmail → bấm <strong>Create API Key</strong> rồi dán vào đây (hoặc gắn vào
                  Vercel Env Var <code className="font-mono">GEMINI_API_KEY</code> để dùng chung cho mọi thiết bị).
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Theme & Auto-Loop */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-subtle)]">
            <div>
              <div className="font-bold">Giao diện tối (Dark Ink Mode)</div>
              <div className="text-xs text-[var(--text-muted)]">
                Bảo vệ mắt khi luyện đọc 100 lần vào buổi tối
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  patch: { darkMode: !state.settings.darkMode },
                })
              }
            >
              {state.settings.darkMode ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" /> Sáng
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4" /> Tối
                </>
              )}
            </Button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-subtle)]">
            <div>
              <div className="font-bold">Tự động lặp micro (Hands-Free 100x)</div>
              <div className="text-xs text-[var(--text-muted)]">
                Tự bật lại micro sau mỗi lượt đọc để luyện liên tục không cần bấm tay
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  patch: { autoLoopMic: !state.settings.autoLoopMic },
                })
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                state.settings.autoLoopMic
                  ? 'bg-[var(--cinnabar)] text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-ink)]'
              }`}
            >
              {state.settings.autoLoopMic ? 'Đang BẬT' : 'Đang TẮT'}
            </button>
          </div>
        </div>

        {/* TTS Voice & Speed */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold">Giọng đọc mẫu (zh-CN)</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => speak('你好，我是越南学生。', state.settings.ttsRate)}
            >
              <Volume2 className="w-3.5 h-3.5" />
              Nghe thử
            </Button>
          </div>

          <select
            value={state.settings.ttsVoiceName}
            onChange={(e) =>
              dispatch({
                type: 'UPDATE_SETTINGS',
                patch: { ttsVoiceName: e.target.value },
              })
            }
            className="w-full p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-ink)] text-xs"
          >
            <option value="">Tự động chọn giọng bản xứ tốt nhất ({voices.length} giọng)</option>
            {voices.map((v) => (
              <option key={v.name} value={v.name}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>

          <div className="space-y-1">
            <div className="flex justify-between text-xs font-semibold">
              <span>Tốc độ đọc mặc định</span>
              <span>{state.settings.ttsRate.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.25"
              step="0.05"
              value={state.settings.ttsRate}
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  patch: { ttsRate: Number(e.target.value) },
                })
              }
              className="w-full accent-[var(--cinnabar)]"
            />
          </div>
        </div>

        {/* Speech Engine Diagnostics */}
        <div className="p-3 rounded-xl border border-[var(--border-ink)] space-y-1.5 text-xs">
          <div className="font-bold">Trạng thái Micro & Giọng nói trên trình duyệt này</div>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={capability.speechRecognitionSupported ? 'jade' : 'amber'}>
              Free Web Speech:{' '}
              {capability.speechRecognitionSupported ? 'Sẵn sàng' : 'Chế độ tự đọc'}
            </Badge>
            <Badge tone={capability.mediaRecorderSupported ? 'jade' : 'amber'}>
              Ghi âm Gemini WAV: {capability.mediaRecorderSupported ? 'Sẵn sàng' : 'Hạn chế'}
            </Badge>
            <Badge tone={capability.speechSynthesisSupported ? 'jade' : 'amber'}>
              Đọc mẫu TTS: {capability.speechSynthesisSupported ? 'Sẵn sàng' : 'Hạn chế'}
            </Badge>
          </div>
        </div>

        {/* Cross-Device Progress Sync */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] space-y-2.5">
          <div className="font-bold">Đồng bộ tiến độ giữa Điện thoại & Máy tính</div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={handleCopyToken}>
              {copied ? <Check className="w-3.5 h-3.5 text-[var(--jade)]" /> : <Copy className="w-3.5 h-3.5" />}
              Sao chép mã đồng bộ
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadJson}>
              <Download className="w-3.5 h-3.5" />
              Tải file .json
            </Button>
          </div>

          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={2}
            placeholder="Dán mã đồng bộ hoặc nội dung JSON tiến độ từ thiết bị khác vào đây..."
            className="w-full p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-ink)] text-xs focus:outline-none focus:border-[var(--cinnabar)]"
          />
          <Button
            variant="primary"
            size="sm"
            disabled={!importText.trim()}
            onClick={handleImport}
          >
            <Upload className="w-3.5 h-3.5" />
            Khôi phục tiến độ
          </Button>
          {statusMsg && (
            <div className="text-xs font-semibold text-[var(--jade)]">{statusMsg}</div>
          )}
        </div>

        {/* Reset Progress */}
        <div className="pt-2 border-t border-[var(--border-ink)] flex items-center justify-between gap-2">
          {!confirmReset ? (
            <Button variant="ghost" size="sm" onClick={() => setConfirmReset(true)}>
              <Trash2 className="w-3.5 h-3.5 text-red-500" />
              Đặt lại toàn bộ tiến độ
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-red-600 font-bold">Xác nhận xóa tiến độ?</span>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  dispatch({ type: 'RESET_ALL' });
                  setConfirmReset(false);
                  setStatusMsg('Đã đặt lại tiến độ về ban đầu.');
                }}
              >
                Xóa ngay
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
                Hủy
              </Button>
            </div>
          )}
        </div>
      </div>
    </ModalSheet>
  );
};

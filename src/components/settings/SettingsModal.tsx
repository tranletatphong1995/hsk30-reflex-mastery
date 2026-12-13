import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { BRAND } from '../../config/appConfig';
import {
  detectSpeechCapability,
  exportProgressToken,
  formatRemainingTimeVi,
  importProgressToken,
  resolveActiveSpeechEngine,
} from '../../modules';
import { useLearningStore, useTts } from '../../hooks';
import { Badge, Button, ModalSheet } from '../ui';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const AZURE_REGIONS = [
  { value: 'southeastasia', label: 'Southeast Asia (Singapore - gần VN nhất)' },
  { value: 'eastasia', label: 'East Asia (Hong Kong)' },
  { value: 'japaneast', label: 'Japan East (Tokyo)' },
  { value: 'eastus', label: 'East US (Virginia)' },
  { value: 'westus2', label: 'West US 2 (Washington)' },
  { value: 'westeurope', label: 'West Europe (Netherlands)' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
}) => {
  const { state, dispatch, azureServerConfigured, azureServerRegion } = useLearningStore();
  const { voices, speak } = useTts(state.settings.ttsRate, state.settings.ttsVoiceName);
  const capability = detectSpeechCapability();

  const [importText, setImportText] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const engineInfo = useMemo(
    () => resolveActiveSpeechEngine(state.azureQuota, azureServerConfigured),
    [state.azureQuota, azureServerConfigured]
  );

  const usedPct = Math.min(
    100,
    Math.round(
      (state.azureQuota.usedSeconds / Math.max(1, state.azureQuota.monthlyLimitSeconds)) * 100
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
        {/* Azure Strict Engine + 5h Auto-Failover Panel */}
        <div className="p-3.5 rounded-xl bg-blue-500/8 border border-blue-500/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold flex items-center gap-1.5 text-[var(--text-ink)]">
              <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Chấm phát âm khắt khe Azure (5h/tháng)
            </div>
            <Badge tone={engineInfo.engine === 'azure' ? 'blue' : 'jade'}>
              {engineInfo.engine === 'azure' ? 'Đang chạy Azure' : 'Đang chạy Free'}
            </Badge>
          </div>

          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {engineInfo.reasonVi}
          </p>

          {/* 5h Monthly Quota Bar */}
          <div className="space-y-1.5 bg-[var(--bg-surface)] p-2.5 rounded-xl border border-[var(--border-ink)]">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>
                Đã dùng: <strong>{formatRemainingTimeVi(state.azureQuota.usedSeconds)}</strong> / 5g
                ({usedPct}%)
              </span>
              <span className="text-blue-700 dark:text-blue-300">
                Còn: {formatRemainingTimeVi(engineInfo.remainingSeconds)}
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
                Reset & tự về Azure: <strong>{engineInfo.resetDateVi}</strong> (còn{' '}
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
                  type: 'UPDATE_AZURE_CONFIG',
                  patch: { enginePreference: 'auto' },
                })
              }
              className={`py-2 px-2.5 rounded-lg text-xs font-bold border cursor-pointer ${
                state.azureQuota.enginePreference === 'auto'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-[var(--bg-surface)] border-[var(--border-ink)] text-[var(--text-muted)]'
              }`}
            >
              Tự động: Azure 5h → Free
            </button>
            <button
              type="button"
              onClick={() =>
                dispatch({
                  type: 'UPDATE_AZURE_CONFIG',
                  patch: { enginePreference: 'free_only' },
                })
              }
              className={`py-2 px-2.5 rounded-lg text-xs font-bold border cursor-pointer ${
                state.azureQuota.enginePreference === 'free_only'
                  ? 'bg-[var(--jade)] text-white border-[var(--jade)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-ink)] text-[var(--text-muted)]'
              }`}
            >
              Chỉ dùng Free trình duyệt
            </button>
          </div>

          {/* Anchor Date + Server/BYOK Credentials */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="azure-anchor-date" className="font-semibold">
                Ngày tạo Azure (Mốc reset 30 ngày):
              </label>
              <input
                id="azure-anchor-date"
                type="date"
                value={state.azureQuota.cycleAnchorDate}
                onChange={(e) =>
                  dispatch({
                    type: 'UPDATE_AZURE_CONFIG',
                    patch: { cycleAnchorDate: e.target.value },
                  })
                }
                className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-ink)] text-xs"
              />
            </div>

            {azureServerConfigured ? (
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 p-2 rounded-lg">
                Server Vercel đã gắn sẵn Azure Speech ({azureServerRegion}) — dùng chung tự động trên mọi máy.
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="password"
                  value={state.azureQuota.customKey}
                  onChange={(e) =>
                    dispatch({
                      type: 'UPDATE_AZURE_CONFIG',
                      patch: { customKey: e.target.value },
                    })
                  }
                  placeholder="Dán Azure Speech Key (gói F0 miễn phí 5h/tháng)..."
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-ink)] text-xs focus:outline-none focus:border-blue-500"
                />
                <select
                  value={state.azureQuota.customRegion}
                  onChange={(e) =>
                    dispatch({
                      type: 'UPDATE_AZURE_CONFIG',
                      patch: { customRegion: e.target.value },
                    })
                  }
                  className="w-full p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-ink)] text-xs"
                >
                  {AZURE_REGIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      Region: {r.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                  Cách lấy Key Free vĩnh viễn (5h/tháng): Vào <strong>portal.azure.com</strong> → tạo{' '}
                  <strong>Speech Service</strong> chọn gói <strong>Free F0</strong> → mục{' '}
                  <em>Keys and Endpoint</em> copy KEY 1 & Region dán vào đây (hoặc gắn vào Vercel Env
                  Vars <code className="font-mono">AZURE_SPEECH_KEY</code> /{' '}
                  <code className="font-mono">AZURE_SPEECH_REGION</code>).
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
              Ghi âm Azure WAV: {capability.mediaRecorderSupported ? 'Sẵn sàng' : 'Hạn chế'}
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

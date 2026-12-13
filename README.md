# HSK 3.0 Reflex Mastery (HSK 1 → HSK 4)

> **Xây dựng & Thiết kế bởi:** **Vibecoder Antigravity Trần Lê Tất Phong**

Ứng dụng web luyện phản xạ tiếng Trung theo **giáo trình HSK 3.0 mới nhất (HSK 1 – HSK 4)**, thiết kế tối ưu cho cả **điện thoại** và **máy tính**, biến việc học từ vựng, chữ Hán, phát âm và ngữ pháp thành phản xạ tự nhiên.

---

## 1. Quy mô giáo trình HSK 3.0 (100% bao phủ chuẩn mới nhất)

| Cấp độ | Từ vựng mới | Tích lũy | Số câu luyện tập | Điểm ngữ pháp | Độ phủ từ vựng |
| --- | :---: | :---: | :---: | :---: | :---: |
| **HSK 1 (A1)** | 300 | 300 | 274 câu | 32 | 100.0% (300/300) |
| **HSK 2 (A2)** | 200 | 500 | 211 câu | 30 | 100.0% (200/200) |
| **HSK 3 (B1)** | 500 | 1.000 | 320 câu | 35 | 100.0% (500/500) |
| **HSK 4 (B2)** | 1.000 | 2.000 | 580 câu | 40 | 100.0% (1.000/1.000) |
| **Tổng cộng** | **2.000 từ** | **2.000 từ** | **1.385 câu** | **137 điểm** | **100.0%** |

---

## 2. Phương pháp & Tính năng cốt lõi

1. **Đọc 100 lần / câu & Bỏ Pinyin từ lần thứ 30**:
   - **Lần 1–15**: Hiện đầy đủ Pinyin tô màu theo 4 thanh điệu + nghĩa tiếng Việt + nghĩa từng từ.
   - **Lần 16–29**: Pinyin mờ dần để mắt làm quen trực tiếp với mặt chữ Hán.
   - **Lần 30–100**: **Ẩn hoàn toàn Pinyin**, kèm mốc kiểm tra nhanh nghĩa câu mỗi 10 lượt đọc để kết nối âm thanh ↔ chữ Hán ↔ ngữ nghĩa, tránh học vẹt. Chỉ khi đủ 100 lượt đọc mới được mở khóa sang câu tiếp theo.
2. **Phân tích phát âm chuẩn bản xứ (`% Giống người bản xứ`)**:
   - Hỗ trợ biến điệu thanh (`一`, `不`, `3+3 → 2+3`).
   - Chấm điểm theo 3 trụ cột (Âm tiết, Thanh điệu, Nhịp & Độ trôi), chỉ rõ **từng từ đọc sai / sai thanh điệu / lệch phụ âm-vận mẫu** kèm nút **Nghe chậm 0.65x**.
   - Hỗ trợ chế độ **Đọc liên hoàn 100x (Hands-Free)** và chế độ dự phòng khi trình duyệt không có micro/ASR.
3. **Chạm bất kỳ từ nào → Xem nghĩa & Tập viết bút thuận (`hanzi-writer`)**:
   - Bấm trực tiếp vào bất kỳ chữ Hán nào trong câu hoặc trong Từ điển để xem nghĩa tiếng Việt, âm Hán-Việt, mẹo nhớ, nghe chậm và **tập viết từng nét trên lưới Điền Tự Cách (田字格)**.
4. **Dò bài Đa Sóng "Giảm → Tăng → Giảm" (`Wave Reflex Scheduler`)**:
   - Khi chuyển câu mới, hệ thống tự động gọi lại các câu cũ theo nhịp sóng quên lãng: `20 → 10 → 6 → 15↑ → 8 → 18↑ → 5 → 10↑ → 4` lượt đọc (ẩn hoàn toàn Pinyin), tự tăng cường `+35%` nếu điểm phát âm câu đó còn yếu `< 75%` và kết hợp kiểm tra thuộc lòng + viết từ khóa.
5. **Thi lên lớp tự động Reset & Vá lỗ hổng kiến thức**:
   - Đề thi 20 câu / 4 kỹ năng (*Phát âm không Pinyin, Phản xạ nghĩa, Ngữ pháp ghép câu 3.0, Bút thuận chữ Hán*), sinh đề ngẫu nhiên mới hoàn toàn mỗi lần thi.
   - Đạt tổng **≥ 85%** (mỗi phần **≥ 75%**) sẽ mở khóa HSK tiếp theo. Nếu trượt, đề thi khóa tạm thời và đưa người học **quay về đúng câu/chữ bị hổng để luyện lại 30 lần không Pinyin + viết lại chữ**, sau đó tự động reset đề thi mới hoàn toàn.

---

## 3. Kiến trúc Module hóa (`src/`)

```text
src/
├── config/appConfig.ts          # Hằng số luật học 100x, sóng dò bài, thông tin tác giả
├── types/                       # Contract TypeScript (curriculum, speech, learning, exam)
├── data/                        # Dữ liệu HSK 1-4 lazy-loaded + curriculumLoader.ts
├── modules/
│   ├── speech/                  # toneSandhi.ts, pronunciationAnalyzer.ts, webSpeechService.ts, audioAnalyzer.ts, ttsService.ts
│   ├── srs/                     # scaffoldingPolicy.ts (lần 30 ẩn Pinyin), waveScheduler.ts
│   ├── exam/                    # examGenerator.ts, examGrader.ts, remediationManager.ts
│   └── storage/                 # progressRepository.ts (LocalStorage + Export/Import), progressReducer.ts
├── hooks/                       # useLearningStore, usePronunciation, useTts, useKeyboardShortcuts
├── components/
│   ├── ui/                      # Button, Card, ProgressRing, Badge, ModalSheet, WaveformBars
│   ├── layout/                  # AppShell (Desktop sidebar + Mobile bottom nav), BrandBadge
│   ├── practice/                # PracticeStudio, InteractiveSentence, PronunciationPanel, RecallTestModal, WaveReviewBanner
│   ├── writing/                 # HanziStrokeCanvas, WordInspectorModal
│   ├── roadmap/                 # RoadmapView
│   ├── library/                 # LibraryView (Tra từ & Ngữ pháp HSK 1-4)
│   ├── exam/                    # ExamHub, ExamRunner, ExamResultView
│   └── settings/                # SettingsModal (Dark Ink Mode, TTS, Export/Import sync)
└── tests/                       # Bộ kiểm thử Vitest (logic + curriculum integrity)
```

---

## 4. Chạy local & Triển khai Vercel

```bash
npm install
npm run validate:curriculum   # Kiểm tra 100% độ phủ 2.000 từ HSK 3.0
npm test -- --run             # Chạy 21 bài test Vitest
npm run build                 # Build production
npm run dev                   # Chạy môi trường phát triển
```

**Deploy lên Vercel chỉ với 1 click từ GitHub:**
👉 [Import vào Vercel từ GitHub (`tranletatphong1995/hsk30-reflex-mastery`)](https://vercel.com/new/import?s=https://github.com/tranletatphong1995/hsk30-reflex-mastery)

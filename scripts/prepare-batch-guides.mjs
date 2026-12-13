import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = path.resolve('scripts/raw-hsk30');
const BATCH_DIR = path.join(RAW_DIR, 'batches');
fs.mkdirSync(path.resolve('scripts/authored'), { recursive: true });

const grammarRaw = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'hsk1-3-grammar.json'), 'utf8'));
const g1 = grammarRaw.patterns.filter((p) => p.level === 1);
const g2 = grammarRaw.patterns.filter((p) => p.level === 2);
const g3 = grammarRaw.patterns.filter((p) => p.level === 3);

// Supplemental grammar seeds for HSK 2 (+3 -> 30), HSK 3 (+4 -> 35), and HSK 4 (40)
const extraG2 = [
  { level: 2, name: '把 (bǎ) - Câu chữ 把 cơ bản', formula: 'S + 把 + O + V + Kết quả/Địa điểm' },
  { level: 2, name: '比 (bǐ) - Câu so sánh hơn', formula: 'A + 比 + B + Adj (+ 一点儿/得多)' },
  { level: 2, name: '正在 / 在 (zhèngzài) - Đang diễn ra', formula: 'S + (正)在 + V + (O) (+ 呢)' },
];

const extraG3 = [
  { level: 3, name: '不但……而且…… - Không những... mà còn...', formula: 'S + 不但 + A，而且 + B' },
  { level: 3, name: '虽然……但是…… - Tuy... nhưng...', formula: '虽然 + A，但是 + B' },
  { level: 3, name: '越来越…… - Càng ngày càng...', formula: 'S + 越来越 + Adj / Tâm lý V' },
  { level: 3, name: '又……又…… - Vừa... vừa...', formula: 'S + 又 + Adj1/V1 + 又 + Adj2/V2' },
];

const hsk4GrammarSeeds = [
  // Batch hsk4-p1 (10)
  { id: 'hsk4-g01', title: '不仅……而且…… (Không chỉ... mà còn...)', pattern: '不仅 + A，而且/还 + B' },
  { id: 'hsk4-g02', title: '即使……也…… (Cho dù... cũng...)', pattern: '即使 + Giả thiết，也 + Kết quả' },
  { id: 'hsk4-g03', title: '既然……就…… (Đã... thì...)', pattern: '既然 + Sự thật đã rõ，就 + Kết luận' },
  { id: 'hsk4-g04', title: '无论……都…… (Bất kể... đều...)', pattern: '无论 + Đại từ nghi vấn / A还是B，都 + V/Adj' },
  { id: 'hsk4-g05', title: '只要……就…… (Chỉ cần... là...)', pattern: '只要 + Điều kiện đủ，就 + Kết quả' },
  { id: 'hsk4-g06', title: '只有……才…… (Chỉ có... mới...)', pattern: '只有 + Điều kiện duy nhất，才 + Kết quả' },
  { id: 'hsk4-g07', title: '尽管……还是…… (Mặc dù... vẫn...)', pattern: '尽管 + A，还是/但是 + B' },
  { id: 'hsk4-g08', title: '由于……因此…… (Do... cho nên...)', pattern: '由于 + Nguyên nhân，因此/所以 + Kết quả' },
  { id: 'hsk4-g09', title: '难道……吗？ (Chẳng lẽ... sao?)', pattern: '难道 + Câu phản vấn + 吗？' },
  { id: 'hsk4-g10', title: '难道……不成？ / 何必 (Cần gì phải...)', pattern: 'S + 何必 + V (+ 呢)？' },
  // Batch hsk4-p2 (10)
  { id: 'hsk4-g11', title: '把……当成 / 看作 (Coi... như là...)', pattern: 'S + 把 + A + 当成/看作 + B' },
  { id: 'hsk4-g12', title: '被 / 让 / 叫……给…… (Bị động nhấn mạnh)', pattern: 'S + 被/让/叫 + Agent + 给 + V + Kết quả' },
  { id: 'hsk4-g13', title: '对……来说 (Đối với... mà nói)', pattern: '对 + Đối tượng + 来说，...' },
  { id: 'hsk4-g14', title: '关于 vs 对于 (Về mặt vs Đối với)', pattern: '关于/对于 + Chủ đề，...' },
  { id: 'hsk4-g15', title: '随着…… (Cùng với sự...)', pattern: '随着 + Danh từ/Cụm động từ (phát triển/thay đổi)，...' },
  { id: 'hsk4-g16', title: '按照 / 根据 (Căn cứ theo / Dựa theo)', pattern: '按照/根据 + Quy định/Tình hình，...' },
  { id: 'hsk4-g17', title: '通过…… (Thông qua...)', pattern: '通过 + Phương thức/Quá trình，S + V' },
  { id: 'hsk4-g18', title: '除了……以外，还/都…… (Ngoài... ra, còn/đều...)', pattern: '除了 + A + (以外)，S + 还/也/都 + B' },
  { id: 'hsk4-g19', title: '连……也/都…… (Ngay cả... cũng...)', pattern: 'S + 连 + Yếu tố cực đoan + 也/都 + V/Adj' },
  { id: 'hsk4-g20', title: '越……越…… (Càng... càng...)', pattern: 'S + 越 + A + 越 + B' },
  // Batch hsk4-p3 (10)
  { id: 'hsk4-g21', title: '一方面……另一方面…… (Một mặt... mặt khác...)', pattern: '一方面 + A，另一方面 + B' },
  { id: 'hsk4-g22', title: '并不是……而是…… (Không phải là... mà là...)', pattern: 'S + 并不是 + A，而是 + B' },
  { id: 'hsk4-g23', title: '与其……不如…… (Thà... còn hơn là...)', pattern: '与其 + A，不如 + B' },
  { id: 'hsk4-g24', title: '宁可……也不…… (Thà... chứ không...)', pattern: 'S + 宁可 + A，也不 + B' },
  { id: 'hsk4-g25', title: 'V + 起来 (Bắt đầu / Xem xét về mặt...)', pattern: 'S + V + 起来 + Adj/Đánh giá' },
  { id: 'hsk4-g26', title: 'V + 下去 (Tiếp tục làm...)', pattern: 'S + V + 下去' },
  { id: 'hsk4-g27', title: 'V + 出来 (Nhận ra / Làm lộ ra / Sáng tạo ra)', pattern: 'S + V + 出来 + O' },
  { id: 'hsk4-g28', title: 'V + 得/不 + 起 (Đủ/Không đủ khả năng chi trả/chịu)', pattern: 'S + V + 得起/不起 + O' },
  { id: 'hsk4-g29', title: 'V + 得/不 + 了 (liǎo) (Có/Không thể hoàn thành)', pattern: 'S + V + 得了/不了 (+ O)' },
  { id: 'hsk4-g30', title: '差点儿 (Suýt chút nữa)', pattern: 'S + 差点儿 + (没) + V' },
  // Batch hsk4-p4 (10)
  { id: 'hsk4-g31', title: '大约 / 左右 (Khoảng chừng)', pattern: 'Số từ + Lượng từ + 左右 / 大约 + Số lượng' },
  { id: 'hsk4-g32', title: '原来 vs 本来 (Hóa ra vs Vốn dĩ)', pattern: '原来 + Sự thật mới phát hiện / 本来 + Kế hoạch vốn có' },
  { id: 'hsk4-g33', title: '到底 / 究竟 (Rốt cuộc là...)', pattern: 'S + 到底/究竟 + Câu hỏi?' },
  { id: 'hsk4-g34', title: '毕竟 (Dù sao thì / Xét cho cùng)', pattern: '毕竟 + Lý do cốt lõi，...' },
  { id: 'hsk4-g35', title: '恐怕 / 难免 (E rằng / Khó tránh khỏi)', pattern: '恐怕/难免 + Kết quả không mong muốn' },
  { id: 'hsk4-g36', title: '值得 (Đáng để...)', pattern: 'S/O + 值得 + V/Cụm từ' },
  { id: 'hsk4-g37', title: '由……负责/决定 (Do... phụ trách/quyết định)', pattern: 'Sự việc + 由 + Đối tượng + V' },
  { id: 'hsk4-g38', title: '以……为…… (Lấy... làm...)', pattern: 'S + 以 + A + 为 + B' },
  { id: 'hsk4-g39', title: '不仅如此 / 甚至 (Không chỉ vậy / Thậm chí)', pattern: 'Mệnh đề 1。甚至/不仅如此 + Mệnh đề 2' },
  { id: 'hsk4-g40', title: '……之一 (Một trong những...)', pattern: 'S + 是 + Phạm vi + 之一' },
];

const mapG = (arr, level, offset = 0) =>
  arr.map((p, idx) => ({
    id: p.id || `hsk${level}-g${String(offset + idx + 1).padStart(2, '0')}`,
    level,
    title: p.title || p.name,
    pattern: p.pattern || p.formula,
    refExplanationEn: p.explanation || '',
    refMistakeEn: p.common_mistakes || '',
  }));

const allG1 = mapG(g1, 1);
const allG2 = mapG([...g2, ...extraG2], 2);
const allG3 = mapG([...g3, ...extraG3], 3);
const allG4 = mapG(hsk4GrammarSeeds, 4);

const batchGrammarMap = {
  'hsk1-p1': { grammar: allG1.slice(0, 16), unitStart: 1, unitCount: 6, minSentences: 110 },
  'hsk1-p2': { grammar: allG1.slice(16, 32), unitStart: 7, unitCount: 6, minSentences: 110 },
  'hsk2-all': { grammar: allG2, unitStart: 1, unitCount: 10, minSentences: 200 },
  'hsk3-p1': { grammar: allG3.slice(0, 18), unitStart: 1, unitCount: 8, minSentences: 135 },
  'hsk3-p2': { grammar: allG3.slice(18, 35), unitStart: 9, unitCount: 8, minSentences: 135 },
  'hsk4-p1': { grammar: allG4.slice(0, 10), unitStart: 1, unitCount: 5, minSentences: 95 },
  'hsk4-p2': { grammar: allG4.slice(10, 20), unitStart: 6, unitCount: 5, minSentences: 95 },
  'hsk4-p3': { grammar: allG4.slice(20, 30), unitStart: 11, unitCount: 5, minSentences: 95 },
  'hsk4-p4': { grammar: allG4.slice(30, 40), unitStart: 16, unitCount: 5, minSentences: 95 },
};

for (const [batchName, cfg] of Object.entries(batchGrammarMap)) {
  const batchPath = path.join(BATCH_DIR, `${batchName}.json`);
  const data = JSON.parse(fs.readFileSync(batchPath, 'utf8'));
  data.grammarTargets = cfg.grammar;
  data.unitStart = cfg.unitStart;
  data.unitCount = cfg.unitCount;
  data.minSentences = cfg.minSentences;
  fs.writeFileSync(batchPath, JSON.stringify(data, null, 2), 'utf8');
  console.log(
    `Updated ${batchName}: words=${data.words.length}, grammarTargets=${cfg.grammar.length}, units=${cfg.unitStart}..${cfg.unitStart + cfg.unitCount - 1}, minSentences=${cfg.minSentences}`
  );
}

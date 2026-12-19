import JSZip from 'jszip';
import { ClassGroup, Subject, Teacher, Assignment, TimetableSlot } from '../types';
import {
  FocusedExamSubjectItem,
  YearExamProposalMap,
  ExamPeriodKey,
  EXAM_PERIOD_CONFIGS,
} from './examProposerHelper';
import { AdministrativeExportOptions } from './examAdministrativeExportHelper';

export interface DecisionDocxExportOptions {
  includeLocalEducation?: boolean; // Giáo dục địa phương (GDĐP) - mặc định: bật
  includeExperientialActivities?: boolean; // Hoạt động trải nghiệm, hướng nghiệp (HĐTNHN) - mặc định: tắt
  adminOptions?: AdministrativeExportOptions;
}

export interface DecisionMemberRow {
  stt: number;
  fullName: string;
  roleOrSubject: string;
  task: string;
  note: string;
  isLeadership?: boolean;
  isNonFocused?: boolean;
}

export interface DecisionMemberSummary {
  rows: DecisionMemberRow[];
  leadershipCount: number;
  focusedCount: number;
  nonFocusedCount: number;
  nonFocusedSubjectCounts: Array<{ subjectName: string; count: number }>;
  totalCount: number;
}

const TEMPLATE_URL = '/templates/quyet_dinh_ra_de_template.docx';

// Các môn kiểm tra tập trung theo từng cấp học (đã nằm trong danh sách 55 môn-khối chọn tay).
// Lưu ý: Ở THCS, Vật lí/Hóa học/Sinh học thuộc KHTN; Lịch sử/Địa lí thuộc Lịch sử và Địa lí.
const FOCUSED_THCS_SUBJECT_IDS = new Set([
  'sub-van',
  'sub-toan',
  'sub-khtn-cs',
  'sub-li',
  'sub-hoa',
  'sub-sinh',
  'sub-anh',
  'sub-lsdl-cs',
  'sub-su',
  'sub-dia',
  'sub-gdcd',
]);

const FOCUSED_THPT_SUBJECT_IDS = new Set([
  'sub-van',
  'sub-toan',
  'sub-anh',
  'sub-li',
  'sub-hoa',
  'sub-sinh',
  'sub-su',
  'sub-dia',
  'sub-gdktpl',
  'sub-ktpl',
  'sub-tin',
]);

// Các tiết sinh hoạt hành chính không phải môn học kiểm tra định kỳ
const IGNORED_SUBJECT_IDS = new Set([
  'sub-shl',
  'sub-hdtn-shl',
  'sub-chao-co',
]);

const GDDP_SUBJECT_IDS = new Set(['sub-gddp']);
const HDTN_SUBJECT_IDS = new Set(['sub-hdtn', 'sub-hdtn-cd', 'sub-hdtn-qml']);

const PERIOD_DECISION_LABELS: Record<
  ExamPeriodKey,
  { lower: string; upper: string; defaultDateSlash: string; defaultDateWords: string }
> = {
  gk1: {
    lower: 'giữa kỳ 1',
    upper: 'GIỮA KỲ 1',
    defaultDateSlash: '16/10/2026',
    defaultDateWords: 'Đồng Tháp, ngày 16 tháng 10 năm 2026',
  },
  ck1: {
    lower: 'cuối kỳ 1',
    upper: 'CUỐI KỲ 1',
    defaultDateSlash: '19/12/2026',
    defaultDateWords: 'Đồng Tháp, ngày 19 tháng 12 năm 2026',
  },
  gk2: {
    lower: 'giữa kỳ 2',
    upper: 'GIỮA KỲ 2',
    defaultDateSlash: '...../03/2027',
    defaultDateWords: 'Đồng Tháp, ngày ..... tháng 03 năm 2027',
  },
  ck2: {
    lower: 'cuối kỳ 2',
    upper: 'CUỐI KỲ 2',
    defaultDateSlash: '...../05/2027',
    defaultDateWords: 'Đồng Tháp, ngày ..... tháng 05 năm 2027',
  },
};

const NON_FOCUSED_SUBJECT_ORDER: Record<string, { order: number; label: string }> = {
  tin_thcs: { order: 1, label: 'Tin học' },
  cn_thcs: { order: 2, label: 'Công nghệ' },
  gdtc: { order: 3, label: 'Giáo dục thể chất' },
  qpan: { order: 4, label: 'Giáo dục quốc phòng và an ninh' },
  am_nhac: { order: 5, label: 'Âm nhạc' },
  my_thuat: { order: 6, label: 'Mỹ thuật' },
  gddp: { order: 7, label: 'Giáo dục địa phương' },
  hdtn: { order: 8, label: 'Hoạt động trải nghiệm, hướng nghiệp' },
};

function normalizeNonFocusedSubject(
  subject: Subject,
  level: 'THCS' | 'THPT'
): { groupKey: string; label: string; order: number } {
  if (subject.id === 'sub-tin' && level === 'THCS') {
    return { groupKey: 'tin_thcs', ...NON_FOCUSED_SUBJECT_ORDER.tin_thcs };
  }
  if (subject.id === 'sub-cn') {
    return { groupKey: 'cn_thcs', ...NON_FOCUSED_SUBJECT_ORDER.cn_thcs };
  }
  if (subject.id === 'sub-gdtc') {
    return { groupKey: 'gdtc', ...NON_FOCUSED_SUBJECT_ORDER.gdtc };
  }
  if (subject.id === 'sub-gdqp' || subject.id === 'sub-qpan') {
    return { groupKey: 'qpan', ...NON_FOCUSED_SUBJECT_ORDER.qpan };
  }
  if (subject.id === 'sub-am-nhac') {
    return { groupKey: 'am_nhac', ...NON_FOCUSED_SUBJECT_ORDER.am_nhac };
  }
  if (subject.id === 'sub-my-thuat') {
    return { groupKey: 'my_thuat', ...NON_FOCUSED_SUBJECT_ORDER.my_thuat };
  }
  if (GDDP_SUBJECT_IDS.has(subject.id)) {
    return { groupKey: 'gddp', ...NON_FOCUSED_SUBJECT_ORDER.gddp };
  }
  if (HDTN_SUBJECT_IDS.has(subject.id)) {
    return { groupKey: 'hdtn', ...NON_FOCUSED_SUBJECT_ORDER.hdtn };
  }
  return { groupKey: `other_${subject.id}`, label: subject.name, order: 99 };
}

function getVietnameseSortKey(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[parts.length - 1] || '';
  const rest = parts.slice(0, -1).join(' ');
  return `${firstName} ${rest}`.toLowerCase();
}

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatGradesNote(grades: Array<number | string>): string {
  const sorted = Array.from(new Set(grades.map(g => Number(g)))).sort((a, b) => a - b);
  return `Khối ${sorted.join(', ')}`;
}

// 4 thành viên lãnh đạo / văn phòng mặc định theo đúng mẫu Quyết định gốc của trường
const TEMPLATE_LEADERSHIP_ROWS: Omit<DecisionMemberRow, 'stt'>[] = [
  {
    fullName: 'Lê Thanh Cường',
    roleOrSubject: 'Hiệu trưởng',
    task: 'Trưởng ban',
    note: 'Phụ trách chung.',
    isLeadership: true,
  },
  {
    fullName: 'Nguyễn Minh Trí',
    roleOrSubject: 'Phó Hiệu trưởng',
    task: 'Phó ban',
    note: '',
    isLeadership: true,
  },
  {
    fullName: 'Trần Văn Út',
    roleOrSubject: 'Tổ trưởng tổ Văn phòng',
    task: 'Ủy viên',
    note: 'Chịu trách nhiệm về hồ sơ',
    isLeadership: true,
  },
  {
    fullName: 'Nguyễn Thị Kim Ngọc',
    roleOrSubject: 'Tổ văn phòng',
    task: 'Ủy viên',
    note: '',
    isLeadership: true,
  },
];

/**
 * Xây dựng danh sách đầy đủ thành viên Ban ra đề cho Quyết định Word A4:
 * 1) 4 thành viên BGH / Tổ văn phòng theo mẫu gốc.
 * 2) Danh sách giáo viên ra đề các môn kiểm tra tập trung (đúng theo đợt đang chọn).
 * 3) Toàn bộ giáo viên dạy các môn KHÔNG kiểm tra tập trung (tự động lọc từ TKB đang dùng).
 */
export function buildDecisionMemberSummary(
  examItems: FocusedExamSubjectItem[],
  proposals: YearExamProposalMap,
  periodKey: ExamPeriodKey,
  classes: ClassGroup[],
  subjects: Subject[],
  teachers: Teacher[],
  assignments: Assignment[],
  activeSlots: TimetableSlot[],
  options: DecisionDocxExportOptions = {}
): DecisionMemberSummary {
  const includeLocalEducation = options.includeLocalEducation ?? true;
  const includeExperientialActivities = options.includeExperientialActivities ?? false;

  const rows: DecisionMemberRow[] = [];
  let stt = 1;

  // 1. Khối lãnh đạo & văn phòng (giữ đúng 100% theo mẫu Quyết định)
  for (const leader of TEMPLATE_LEADERSHIP_ROWS) {
    rows.push({
      stt: stt++,
      ...leader,
    });
  }

  // 2. Các môn kiểm tra tập trung: giữ đúng thứ tự mẫu (THCS 6→9, THPT 10→12)
  //    CHỈ lấy những giáo viên được chọn ra đề trong bảng phân công của đợt đang chọn
  const focusedRows: DecisionMemberRow[] = [];
  for (const item of examItems) {
    const prop = proposals[item.id];
    const teacherName = prop?.[`${periodKey}TeacherName`]?.trim() || '';
    focusedRows.push({
      stt: stt++,
      fullName: teacherName,
      roleOrSubject: item.subjectName,
      task: 'Ủy viên',
      note: item.gradeLabel,
    });
  }
  rows.push(...focusedRows);

  // 3. Tất cả giáo viên dạy các môn KHÔNG kiểm tra tập trung (ra đề kiểm tra tại lớp)
  const classMap = new Map(classes.map(c => [c.id, c]));
  const subjectMap = new Map(subjects.map(s => [s.id, s]));
  const teacherMap = new Map(teachers.map(t => [t.id, t]));

  // Ưu tiên dữ liệu phân công từ TKB thực tế đang áp dụng; dự phòng bằng assignments nếu TKB trống
  const teachingSource: Array<{ teacherId?: string; classId: string; subjectId?: string }> =
    activeSlots && activeSlots.length > 0 ? activeSlots : assignments;

  const nonFocusedAgg = new Map<
    string,
    {
      teacherId: string;
      teacherName: string;
      groupKey: string;
      subjectLabel: string;
      order: number;
      grades: Set<number>;
    }
  >();

  for (const entry of teachingSource) {
    if (!entry.teacherId || !entry.subjectId) continue;
    const cls = classMap.get(entry.classId);
    const subj = subjectMap.get(entry.subjectId);
    const tch = teacherMap.get(entry.teacherId);
    if (!cls || !subj || !tch) continue;

    if (IGNORED_SUBJECT_IDS.has(subj.id)) continue;
    if (GDDP_SUBJECT_IDS.has(subj.id) && !includeLocalEducation) continue;
    if (HDTN_SUBJECT_IDS.has(subj.id) && !includeExperientialActivities) continue;

    const gradeNum = Number(cls.grade);
    const isFocused =
      (cls.level === 'THCS' && FOCUSED_THCS_SUBJECT_IDS.has(subj.id)) ||
      (cls.level === 'THPT' &&
        (FOCUSED_THPT_SUBJECT_IDS.has(subj.id) || (subj.id === 'sub-cn' && gradeNum === 12)));

    if (isFocused) continue;

    const normalized = normalizeNonFocusedSubject(subj, cls.level);
    const aggKey = `${tch.id}__${normalized.groupKey}`;
    const existing = nonFocusedAgg.get(aggKey);
    if (existing) {
      existing.grades.add(gradeNum);
    } else {
      nonFocusedAgg.set(aggKey, {
        teacherId: tch.id,
        teacherName: tch.name,
        groupKey: normalized.groupKey,
        subjectLabel: normalized.label,
        order: normalized.order,
        grades: new Set([gradeNum]),
      });
    }
  }

  const sortedNonFocused = Array.from(nonFocusedAgg.values()).sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    const subjCmp = a.subjectLabel.localeCompare(b.subjectLabel, 'vi');
    if (subjCmp !== 0) return subjCmp;
    return getVietnameseSortKey(a.teacherName).localeCompare(getVietnameseSortKey(b.teacherName), 'vi');
  });

  const subjectCountMap = new Map<string, number>();
  for (const entry of sortedNonFocused) {
    rows.push({
      stt: stt++,
      fullName: entry.teacherName,
      roleOrSubject: entry.subjectLabel,
      task: 'Ủy viên',
      note: formatGradesNote(Array.from(entry.grades)),
      isNonFocused: true,
    });
    subjectCountMap.set(entry.subjectLabel, (subjectCountMap.get(entry.subjectLabel) || 0) + 1);
  }

  const nonFocusedSubjectCounts = Array.from(subjectCountMap.entries()).map(([subjectName, count]) => ({
    subjectName,
    count,
  }));

  return {
    rows,
    leadershipCount: TEMPLATE_LEADERSHIP_ROWS.length,
    focusedCount: focusedRows.length,
    nonFocusedCount: sortedNonFocused.length,
    nonFocusedSubjectCounts,
    totalCount: rows.length,
  };
}

/**
 * Tạo chuỗi XML cho một dòng dữ liệu bảng danh sách, sao chép chính xác 100%
 * cấu trúc, độ rộng cột, font Times New Roman 13pt, canh giữa ngang/dọc của mẫu gốc.
 */
function buildMemberTableRowXml(row: DecisionMemberRow): string {
  const widths = [607, 2682, 2552, 1710, 2246];
  const values = [String(row.stt), row.fullName, row.roleOrSubject, row.task, row.note];

  const cellsXml = widths
    .map((w, idx) => {
      const val = values[idx] || '';
      const textXml = val ? `<w:t xml:space="preserve">${xmlEscape(val)}</w:t>` : '';
      return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:pPr>${
        textXml
          ? `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr>${textXml}</w:r>`
          : ''
      }</w:p></w:tc>`;
    })
    .join('');

  return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cellsXml}</w:tr>`;
}

/**
 * Trích xuất chuỗi ngày/tháng/năm dạng dd/mm/yyyy từ chuỗi địa danh hành chính (nếu có).
 */
function extractSlashDate(locationDateText?: string): string | null {
  if (!locationDateText) return null;
  const m = locationDateText.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i);
  if (!m) return null;
  const dd = m[1].padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  const yyyy = m[3];
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Thay thế an toàn các đoạn chữ động bên trong XML của đoạn văn mẫu mà không làm mất định dạng.
 */
function replaceParagraphByMarker(
  xml: string,
  marker: string,
  buildReplacement: (originalPXml: string) => string
): string {
  const regex = new RegExp(`<w:p\\b[^>]*>(?:(?!<w:p\\b).)*?${marker}.*?</w:p>`, 's');
  return xml.replace(regex, match => buildReplacement(match));
}

function resolveDecisionHeaderDate(
  periodKey: ExamPeriodKey,
  adminOptions?: AdministrativeExportOptions
): { words: string; slash: string } {
  const periodDefaults = PERIOD_DECISION_LABELS[periodKey];
  const candidate = adminOptions?.locationDateText?.trim() || '';
  const hasRealDate = Boolean(candidate && !candidate.includes('...'));
  if (hasRealDate) {
    return {
      words: candidate,
      slash: extractSlashDate(candidate) || periodDefaults.defaultDateSlash,
    };
  }
  return {
    words: periodDefaults.defaultDateWords,
    slash: periodDefaults.defaultDateSlash,
  };
}

function resolveDecisionNumberText(adminOptions?: AdministrativeExportOptions): string {
  const raw = adminOptions?.decisionNumber?.trim() || '';
  // Chỉ ghi đè số quyết định nếu người dùng đã nhập số QĐ cụ thể (có /QĐ và không phải placeholder "...")
  if (raw && raw.includes('/QĐ') && !raw.includes('...')) {
    return `Số: ${raw}`;
  }
  return 'Số:     /QĐ-THCS&THPTĐBK';
}

function resolveRefDecisionNumber(adminOptions?: AdministrativeExportOptions): string {
  const raw = adminOptions?.decisionNumber?.trim() || '';
  if (raw && raw.includes('/QĐ') && !raw.includes('...')) {
    return raw;
  }
  return '        /QĐ-THCS&THPTĐBK';
}

/**
 * Sửa trực tiếp trên file mẫu .docx gốc bằng JSZip để đảm bảo giống 100% về lề giấy A4,
 * font chữ Times New Roman, đường kẻ, khoảng cách dòng, căn chỉnh, bố cục chữ ký và kẻ bảng.
 */
export async function patchDecisionDocxTemplate(
  templateData: ArrayBuffer | Uint8Array,
  summary: DecisionMemberSummary,
  academicYear: string,
  periodKey: ExamPeriodKey,
  adminOptions?: AdministrativeExportOptions
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(templateData);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Không tìm thấy word/document.xml trong file mẫu Quyết định.');
  }

  let docXml = await docFile.async('string');
  const periodMeta = PERIOD_DECISION_LABELS[periodKey];
  const { words: dateWords, slash: dateSlash } = resolveDecisionHeaderDate(periodKey, adminOptions);
  const decisionNumLine = resolveDecisionNumberText(adminOptions);
  const refDecisionNum = resolveRefDecisionNumber(adminOptions);
  const normalizedYear = academicYear.trim() || '2026 - 2027';

  // 1) Cập nhật ngày ban hành và số QĐ ở bảng quốc hiệu đầu trang (TBL01)
  const firstTblEnd = docXml.indexOf('</w:tbl>');
  if (firstTblEnd !== -1) {
    let tbl01 = docXml.slice(0, firstTblEnd + '</w:tbl>'.length);
    if (decisionNumLine !== 'Số:     /QĐ-THCS&THPTĐBK') {
      tbl01 = replaceParagraphByMarker(tbl01, 'QĐ-THCS&amp;THPTĐBK', original => {
        const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
        const pPr = pPrMatch ? pPrMatch[0] : '';
        return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">${xmlEscape(
          decisionNumLine
        )}</w:t></w:r></w:p>`;
      });
    }
    tbl01 = replaceParagraphByMarker(tbl01, 'Đồng Tháp', original => {
      const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
      const pPr = pPrMatch ? pPrMatch[0] : '';
      return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:iCs/><w:sz w:val="27"/><w:szCs w:val="27"/></w:rPr><w:t>${xmlEscape(
        dateWords
      )}</w:t></w:r></w:p>`;
    });
    docXml = tbl01 + docXml.slice(firstTblEnd + '</w:tbl>'.length);
  }

  // 2) Cập nhật tiêu đề phụ P05 ("Thành lập ban ra đề kiểm tra ... năm học ...")
  docXml = replaceParagraphByMarker(docXml, 'Thành lập ban ra đề kiểm tra', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:szCs w:val="28"/><w:lang w:val="nl-NL"/></w:rPr><w:t>${xmlEscape(
      `Thành lập ban ra đề kiểm tra ${periodMeta.lower} năm học ${normalizedYear}`
    )}</w:t></w:r></w:p>`;
  });

  // 3) Cập nhật căn cứ Kế hoạch P10 theo đợt kiểm tra & năm học (nếu khác CK1)
  if (periodKey !== 'ck1' || normalizedYear !== '2026 - 2027') {
    const cfg = EXAM_PERIOD_CONFIGS[periodKey];
    const khNum = cfg.defaultOptions.decisionNumber;
    const khDate = cfg.defaultOptions.decisionDateText;
    const planText = `Căn cứ Kế hoạch số ${khNum} ${khDate} của Trường THCS và THPT Đốc Binh Kiều về việc tổ chức thực hiện kiểm tra, đánh giá ${periodMeta.lower} năm học ${normalizedYear.replace(
      '-',
      '–'
    )};`;
    docXml = replaceParagraphByMarker(docXml, 'Căn cứ Kế hoạch số', original => {
      const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
      const pPr = pPrMatch ? pPrMatch[0] : '';
      return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:bCs/><w:i/><w:szCs w:val="28"/><w:lang w:val="it-IT"/></w:rPr><w:t>${xmlEscape(
        planText
      )}</w:t></w:r></w:p>`;
    });
  }

  // 4) Cập nhật Điều 1 (P13) theo đúng đợt kiểm tra
  docXml = replaceParagraphByMarker(docXml, 'Nay thành lập Ban ra đề kiểm tra', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">      </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:szCs w:val="28"/></w:rPr><w:t>Điều 1</w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:szCs w:val="28"/></w:rPr><w:t xml:space="preserve">. Nay thành lập Ban ra đề kiểm tra ${xmlEscape(
      periodMeta.lower
    )} gồm các ông, bà có tên sau đây: </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:szCs w:val="28"/></w:rPr><w:t>(có danh sách kèm theo).</w:t></w:r></w:p>`;
  });

  // 5) Cập nhật Điều 2 (P14) - đồng thời sửa luôn lỗi đánh máy "giữa kỳ I" trong file mẫu gốc
  docXml = replaceParagraphByMarker(docXml, 'có nhiệm vụ', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:szCs w:val="28"/></w:rPr><w:t xml:space="preserve">      </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:szCs w:val="28"/></w:rPr><w:t>Điều 2</w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:szCs w:val="28"/></w:rPr><w:t xml:space="preserve">. Ban ra đề kiểm tra ${xmlEscape(
      periodMeta.lower
    )} có nhiệm vụ tổ chức ra đề kiểm tra ${xmlEscape(
      periodMeta.lower
    )} đảm bảo an toàn nghiêm túc, bảo mật, chính xác, đúng quy chế.</w:t></w:r></w:p>`;
  });

  // 6) Cập nhật tiêu đề phụ lục trang 2 (P32 & P33)
  docXml = replaceParagraphByMarker(docXml, 'DANH SÁCH BAN RA ĐỀ KIỂM TRA', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:szCs w:val="28"/></w:rPr><w:lastRenderedPageBreak/><w:t>${xmlEscape(
      `DANH SÁCH BAN RA ĐỀ KIỂM TRA ${periodMeta.upper}`
    )}</w:t></w:r></w:p>`;
  });

  docXml = replaceParagraphByMarker(docXml, 'Kèm theo', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>${xmlEscape(
      ` (Kèm theo Quyết định số ${refDecisionNum}, ngày ${dateSlash})`
    )}</w:t></w:r></w:p>`;
  });

  // 7) Thay thế toàn bộ dòng dữ liệu trong bảng danh sách cuối cùng (TBL35)
  const tblStart = Math.max(docXml.lastIndexOf('<w:tbl>'), docXml.lastIndexOf('<w:tbl '));
  if (tblStart === -1) {
    throw new Error('Không tìm thấy bảng danh sách thành viên trong file mẫu.');
  }
  const tblEnd = docXml.indexOf('</w:tbl>', tblStart);
  if (tblEnd === -1) {
    throw new Error('Cấu trúc bảng danh sách thành viên trong file mẫu không hợp lệ.');
  }

  const originalTableXml = docXml.slice(tblStart, tblEnd + '</w:tbl>'.length);
  const tblHeaderMatch = originalTableXml.match(/^(<w:tbl\b.*?<w:tblGrid>.*?<\/w:tblGrid>)/s);
  if (!tblHeaderMatch) {
    throw new Error('Không đọc được phần đầu bảng danh sách thành viên trong file mẫu.');
  }

  const rowMatches = originalTableXml.match(/<w:tr\b.*?<\/w:tr>/gs);
  if (!rowMatches || rowMatches.length < 5) {
    throw new Error('Bảng danh sách trong file mẫu không đủ cấu trúc hàng tiêu đề và BGH.');
  }

  // Giữ nguyên hoàn toàn hàng tiêu đề (R0) và tự động lặp lại tiêu đề khi in sang trang mới
  let headerRowXml = rowMatches[0];
  if (!headerRowXml.includes('<w:tblHeader')) {
    if (headerRowXml.includes('<w:trPr>')) {
      headerRowXml = headerRowXml.replace('<w:trPr>', '<w:trPr><w:tblHeader/><w:cantSplit/>');
    } else {
      headerRowXml = headerRowXml.replace(
        /<w:tr\b[^>]*>/,
        m => `${m}<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>`
      );
    }
  }

  // Giữ nguyên XML của 4 dòng lãnh đạo & văn phòng (R1..R4) từ mẫu gốc
  const leadershipRowsXml = rowMatches.slice(1, 5).map(tr => {
    if (!tr.includes('<w:cantSplit')) {
      if (tr.includes('<w:trPr>')) {
        return tr.replace('<w:trPr>', '<w:trPr><w:cantSplit/>');
      }
      return tr.replace(/<w:tr\b[^>]*>/, m => `${m}<w:trPr><w:cantSplit/></w:trPr>`);
    }
    return tr;
  });

  // Sinh các dòng động cho giáo viên ra đề tập trung + giáo viên các môn không kiểm tra tập trung
  const dynamicRowsXml = summary.rows
    .slice(TEMPLATE_LEADERSHIP_ROWS.length)
    .map(row => buildMemberTableRowXml(row));

  const newTableXml = `${tblHeaderMatch[1]}${headerRowXml}${leadershipRowsXml.join('')}${dynamicRowsXml.join('')}</w:tbl>`;
  docXml = docXml.slice(0, tblStart) + newTableXml + docXml.slice(tblEnd + '</w:tbl>'.length);

  // 8) Cập nhật dòng chốt tổng số thành viên ("Danh sách này có XX thành viên.")
  docXml = replaceParagraphByMarker(docXml, 'Danh sách này có', original => {
    return original.replace(
      /Danh sách này có\s+\d+\s+thành viên\./,
      `Danh sách này có ${summary.totalCount} thành viên.`
    );
  });

  zip.file('word/document.xml', docXml);
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

/**
 * Tải xuống file Word (.docx) Quyết định thành lập Ban ra đề kiểm tra khổ A4 chuẩn theo mẫu gốc.
 */
export async function exportExamDecisionDocxByPeriod(
  examItems: FocusedExamSubjectItem[],
  proposals: YearExamProposalMap,
  periodKey: ExamPeriodKey,
  academicYear: string,
  classes: ClassGroup[],
  subjects: Subject[],
  teachers: Teacher[],
  assignments: Assignment[],
  activeSlots: TimetableSlot[],
  options: DecisionDocxExportOptions = {}
): Promise<DecisionMemberSummary> {
  const response = await fetch(TEMPLATE_URL);
  if (!response.ok) {
    throw new Error(`Không tải được file mẫu Quyết định Word (HTTP ${response.status}).`);
  }
  const templateBuffer = await response.arrayBuffer();

  const summary = buildDecisionMemberSummary(
    examItems,
    proposals,
    periodKey,
    classes,
    subjects,
    teachers,
    assignments,
    activeSlots,
    options
  );

  const outputBytes = await patchDecisionDocxTemplate(
    templateBuffer,
    summary,
    academicYear,
    periodKey,
    options.adminOptions
  );

  const periodCfg = EXAM_PERIOD_CONFIGS[periodKey];
  const yearSlug = (academicYear || '2026-2027').replace(/\s+/g, '');
  const fileName = `Quyet_Dinh_Ban_Ra_De_${periodCfg.fileSlug}_${yearSlug}.docx`;

  const blobBuffer = outputBytes.buffer.slice(
    outputBytes.byteOffset,
    outputBytes.byteOffset + outputBytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([blobBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return summary;
}

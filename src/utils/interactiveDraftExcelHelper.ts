import ExcelJS from 'exceljs';
import {
  ClassGroup,
  Department,
  SchoolConfig,
  SchoolTimetable,
  Subject,
  Teacher,
  TimetableSlot,
} from '../types';
import {
  BALANCED_DRAFT_TRANSFER_RULES,
  BalancedDraftTransferRule,
  BalancedSubjectKind,
  matchSlotForBalancedSubjectKind,
} from '../data/balancedDraftReassignmentPlan';
import {
  TeacherActualWorkload,
  calculateAllActualWorkloads,
  getSlotsForWeek,
} from './actualTeachingHoursHelper';
import { ExamProctoringPeriodsMap } from './examProctoringPeriodsHelper';

export interface InteractiveDraftExcelParams {
  config: SchoolConfig;
  teachers: Teacher[];
  departments: Department[];
  classes: ClassGroup[];
  subjects: Subject[];
  officialWeeklyTimetables?: Record<number, SchoolTimetable>;
  draftWeeklyTimetables: Record<number, SchoolTimetable>;
  fallbackTimetable?: SchoolTimetable;
  draftProctoringPeriods: ExamProctoringPeriodsMap;
  draftActualWorkloads?: TeacherActualWorkload[];
}

interface TransferExcelRow {
  stt: number;
  groupLabel: string;
  className: string;
  subjectLabel: string;
  fromTeacherName: string;
  toTeacherName: string;
  startWeek: number;
  endWeek: number;
  active: 'CÓ' | 'KHÔNG';
  fixedPeriodsOverride?: number;
  note: string;
  isFeedbackSuggestion?: boolean;
  /** Exact source rule ID (if from V5.4) */
  sourceRuleId?: number;
}

interface MatrixUnitRow {
  key: string; // `${className}|${subjectLabel}`
  className: string;
  subjectLabel: string;
  shortLabel: string;
  baseTeacherName: string;
  weekCounts: number[]; // length 17 for W19..W35
}

const SHEET_NAMES = {
  GUIDE: 'Hướng dẫn sử dụng',
  DASHBOARD: 'Dashboard & Hướng dẫn',
  HK2_ASSIGN: 'Phân công giảng dạy HK2',
  SUMMARY: 'Tổng hợp cân đối 101 GV',
  TRANSFERS: 'Điều chuyển',
  PROCTORING: 'Coi KT & Phụ đạo HS12',
  MATRIX: 'Ma trận tiết T19-T35',
  CATALOG: 'Danh mục chuẩn',
} as const;

export const INTERACTIVE_EXCEL_PROTECT_PASSWORD = '68686868@#';

const CAMPUS_ORDER: Record<string, number> = {
  THPTDBK: 1,
  THCSDBK: 2,
  THCSTK: 3,
};

const CAMPUS_LABELS: Record<string, string> = {
  THPTDBK: 'THPT ĐBK',
  THCSDBK: 'THCS ĐBK',
  THCSTK: 'THCS Tân Kiều',
};

const COLORS = {
  NAVY: 'FF1E293B',
  INDIGO: 'FF3730A3',
  INDIGO_LIGHT: 'FFE0E7FF',
  BLUE_HEADER: 'FF1D4ED8',
  INPUT_BG: 'FFE0F2FE',
  INPUT_TEXT: 'FF0369A1',
  EMERALD: 'FF047857',
  EMERALD_LIGHT: 'FFD1FAE5',
  AMBER: 'FFB45309',
  AMBER_LIGHT: 'FFFEF3C7',
  ROSE: 'FFBE123C',
  ROSE_LIGHT: 'FFFFE4E6',
  SLATE_BG: 'FFF8FAFC',
  SLATE_ALT: 'FFF1F5F9',
  BORDER: 'FFCBD5E1',
  WHITE: 'FFFFFFFF',
  TEXT: 'FF0F172A',
  MUTED: 'FF475569',
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: COLORS.BORDER } },
  left: { style: 'thin', color: { argb: COLORS.BORDER } },
  bottom: { style: 'thin', color: { argb: COLORS.BORDER } },
  right: { style: 'thin', color: { argb: COLORS.BORDER } },
};

const FONT_NAME = 'Arial';

function safeTeacherName(teacherId: string, name?: string): string {
  const raw = (name || '').trim();
  if (teacherId === 'tch-ls-10' || /nguyễn\s+quốc\s+t[aấâ]n/i.test(raw)) {
    return 'Nguyễn Quốc Tân';
  }
  return raw;
}

function normalizeSubjectLabelForUnit(slot: TimetableSlot): string {
  const sub = (slot.subjectName || '').trim();
  const id = (slot.subjectId || '').toLowerCase();
  if (sub === 'Trí tuệ nhân tạo (AI)' || id === 'sub-ai' || /\bAI\b/i.test(sub)) {
    return 'Trí tuệ nhân tạo (AI)';
  }
  if (sub === 'GD Địa phương' || sub === 'Giáo dục địa phương' || id === 'sub-gddp') {
    return 'GD Địa phương';
  }
  if (sub.includes('HĐTNHN') && sub.includes('Quy mô lớp')) {
    return 'HĐTNHN (Quy mô lớp)';
  }
  if (sub.includes('HĐTNHN') && sub.includes('Chuyên đề')) {
    return 'HĐTNHN (Chuyên đề)';
  }
  if (sub === 'Sinh học (KHTN)') return 'Sinh học (KHTN)';
  if (sub === 'Hóa học (KHTN)') return 'Hóa học (KHTN)';
  if (sub === 'Vật lí (KHTN)') return 'Vật lí (KHTN)';
  return sub || slot.subjectId || 'Khác';
}

function makeShortSubjectLabel(subjectLabel: string): string {
  const map: Record<string, string> = {
    'Trí tuệ nhân tạo (AI)': 'AI',
    'GD Địa phương': 'GDĐP',
    'HĐTNHN (Quy mô lớp)': 'HĐTN(QML)',
    'HĐTNHN (Chuyên đề)': 'HĐTN(CĐ)',
    'Sinh học (KHTN)': 'Sinh',
    'Hóa học (KHTN)': 'Hóa',
    'Vật lí (KHTN)': 'Lí',
    'Khoa học tự nhiên': 'KHTN',
    'Giáo dục thể chất': 'GDTC',
    'Giáo dục công dân': 'GDCD',
    'Giáo dục KT & PL': 'KT&PL',
    'GDQP - AN': 'GDQP',
    'Tiếng Anh': 'Anh',
    'Ngữ văn': 'Văn',
    'Toán học': 'Toán',
    'Hóa học': 'Hóa',
    'Vật lí': 'Lí',
    'Sinh học': 'Sinh',
    'Lịch sử': 'Sử',
    'Địa lí': 'Địa',
    'Lịch sử và Địa lý': 'LS&ĐL',
    'Công nghệ': 'CN',
    'Tin học': 'Tin',
    'Mỹ thuật': 'MT',
    'Âm nhạc': 'ÂN',
    'Chào cờ': 'CC',
    'Sinh hoạt lớp': 'SHL',
  };
  return map[subjectLabel] || subjectLabel;
}

function groupLabelFromRule(rule: BalancedDraftTransferRule): string {
  if (rule.group === 'A_AI_TK') return 'Đợt 1 (T19) - Rút AI/GDĐP Tân Kiều';
  if (rule.group === 'B_THCSTK') return 'THCS Tân Kiều';
  if (rule.group === 'C_THPTDBK') return 'THPT ĐBK';
  return 'THCS ĐBK';
}

function colLetter(colIndex1Based: number): string {
  let n = colIndex1Based;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function escapeExcelString(str: string): string {
  return str.replace(/"/g, '""');
}

function getBalancedSubjectLabel(kind: BalancedSubjectKind): string {
  switch (kind) {
    case 'AI':
      return 'Trí tuệ nhân tạo (AI)';
    case 'GDDP':
      return 'GD Địa phương';
    case 'HDTN_CD':
      return 'HĐTNHN (Chuyên đề)';
    case 'HDTN_QML':
      return 'HĐTNHN (Quy mô lớp)';
    case 'SINH_KHTN':
      return 'Sinh học (KHTN)';
    case 'KHTN':
      return 'Khoa học tự nhiên';
    case 'GDTC':
      return 'Giáo dục thể chất';
    case 'TOAN':
      return 'Toán học';
    case 'VAN':
      return 'Ngữ văn';
    case 'ANH':
      return 'Tiếng Anh';
    case 'HOA':
      return 'Hóa học';
    case 'SU':
      return 'Lịch sử';
    case 'DIA':
      return 'Địa lí';
    case 'SINH':
      return 'Sinh học';
    case 'MYTHUAT':
      return 'Mỹ thuật';
    case 'AMNHAC':
      return 'Âm nhạc';
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

function buildCompactWeekAssignmentFormula(
  teacherCellRef: string,
  candidateRows: Array<{ matrixRow: number; label: string }>,
  assignColLetter: string,
  matrixSheetQuoted: string,
  maxFormulaChars = 6500
): string {
  if (candidateRows.length === 0) return '=""';
  // Group candidate labels nicely without exceeding Excel's 8,192-char formula limit
  const parts: string[] = [];
  let estLen = 20;
  for (const cand of candidateRows) {
    const safeLbl = escapeExcelString(cand.label);
    const term = `IF(${matrixSheetQuoted}!$${assignColLetter}$${cand.matrixRow}=${teacherCellRef},", ${safeLbl}","")`;
    if (estLen + term.length > maxFormulaChars) {
      parts.push(`"... (+xem Sheet 6)"`);
      break;
    }
    parts.push(term);
    estLen += term.length + 1;
  }
  return `=IFERROR(MID(${parts.join('&')},3,2000),"")`;
}

/**
 * Xây dựng file Excel (.xlsx) tự điều chỉnh 7 sheet có công thức sống 100%
 * Khớp hoàn toàn với Dự thảo V5.4 và tương thích Excel 2016–365 / WPS / Google Sheets.
 */
export async function buildInteractiveDraftWorkbook(
  params: InteractiveDraftExcelParams
): Promise<ExcelJS.Workbook> {
  const {
    config,
    teachers,
    departments,
    classes,
    subjects,
    officialWeeklyTimetables,
    draftWeeklyTimetables,
    fallbackTimetable,
    draftProctoringPeriods,
  } = params;

  const teacherById = new Map<string, Teacher>(
    teachers.map((t) => [t.id, { ...t, name: safeTeacherName(t.id, t.name) }])
  );
  const teacherNameById = (id: string) => teacherById.get(id)?.name || id;
  const deptNameById = new Map<string, string>(departments.map((d) => [d.id, d.name]));
  const homeroomByTeacherId = new Map<string, string[]>();
  classes.forEach((c) => {
    if (c.homeroomTeacherId) {
      const list = homeroomByTeacherId.get(c.homeroomTeacherId) || [];
      list.push(c.name);
      homeroomByTeacherId.set(c.homeroomTeacherId, list);
    }
  });

  // Sort 101 teachers cleanly: Campus -> Department -> Vietnamese Name
  const sortedTeachers = [...teachers]
    .map((t) => ({ ...t, name: safeTeacherName(t.id, t.name) }))
    .sort((a, b) => {
      const ca = CAMPUS_ORDER[a.campus || ''] ?? 9;
      const cb = CAMPUS_ORDER[b.campus || ''] ?? 9;
      if (ca !== cb) return ca - cb;
      const da = deptNameById.get(a.departmentId || '') || '';
      const db = deptNameById.get(b.departmentId || '') || '';
      if (da !== db) return da.localeCompare(db, 'vi');
      return a.name.localeCompare(b.name, 'vi');
    });

  // Ensure exact Draft V5.4 workloads (T1–T35)
  const draftWorkloads =
    params.draftActualWorkloads && params.draftActualWorkloads.length > 0
      ? params.draftActualWorkloads
      : calculateAllActualWorkloads(
          35,
          teachers,
          departments,
          classes,
          subjects,
          config,
          draftWeeklyTimetables,
          fallbackTimetable
            ? { ...fallbackTimetable, id: 'draft-master-timetable' }
            : undefined,
          35,
          {},
          1,
          35,
          draftProctoringPeriods
        );

  const draftWorkloadById = new Map<string, TeacherActualWorkload>(
    draftWorkloads.map((w) => [w.teacherId, w])
  );

  // Build effective week-by-week slots for W19..W35 (base before BALANCED rules, and final V5.4)
  const effectiveBaseSlotsByWeek: Record<number, TimetableSlot[]> = {};
  const effectiveDraftSlotsByWeek: Record<number, TimetableSlot[]> = {};
  for (let w = 19; w <= 35; w++) {
    const baseSlots = getSlotsForWeek(w, officialWeeklyTimetables, fallbackTimetable, {
      teachers,
      applyOfficialGddpAi: true,
    });
    effectiveBaseSlotsByWeek[w] = baseSlots;
    const draftSlots = getSlotsForWeek(w, draftWeeklyTimetables, fallbackTimetable, {
      teachers,
      applyOfficialGddpAi: false,
    });
    effectiveDraftSlotsByWeek[w] = draftSlots;
  }

  // Build Sheet 6 Matrix units (Class x normalized SubjectLabel) from W19..W35
  // Keep week counts exact from effectiveDraftSlotsByWeek (matches V5.4 100%)
  const unitMap = new Map<string, MatrixUnitRow>();
  const baseTeacherVotes = new Map<string, Map<string, number>>();
  const classOrder = new Map<string, number>();
  classes.forEach((c, idx) => classOrder.set(c.name, idx));

  for (let w = 19; w <= 35; w++) {
    // Count periods from effectiveDraftSlotsByWeek (guarantees exact week counts)
    for (const s of effectiveDraftSlotsByWeek[w]) {
      const subLbl = normalizeSubjectLabelForUnit(s);
      const key = `${s.className}|${subLbl}`;
      let row = unitMap.get(key);
      if (!row) {
        row = {
          key,
          className: s.className || '',
          subjectLabel: subLbl,
          shortLabel: `${makeShortSubjectLabel(subLbl)} ${s.className}`,
          baseTeacherName: '',
          weekCounts: new Array(17).fill(0),
        };
        unitMap.set(key, row);
      }
      row.weekCounts[w - 19] += 1;
    }

    // Track base teacher (before BALANCED_DRAFT_TRANSFER_RULES) using W19..W35 votes
    // For units transferred by V5.4, the most frequent teacher in effectiveBaseSlotsByWeek is baseTeacher
    for (const s of effectiveBaseSlotsByWeek[w]) {
      const subLbl = normalizeSubjectLabelForUnit(s);
      const key = `${s.className}|${subLbl}`;
      if (!baseTeacherVotes.has(key)) baseTeacherVotes.set(key, new Map());
      const vMap = baseTeacherVotes.get(key)!;
      const tName = teacherNameById(s.teacherId || '');
      vMap.set(tName, (vMap.get(tName) || 0) + 1);
    }
  }

  // Assign baseTeacherName (for teachers overridden in V5.4 W19–W35, prefer W19 base slot teacher so Sheet 6 switches smoothly)
  const w19BaseTeacher = new Map<string, string>();
  for (const s of effectiveBaseSlotsByWeek[19]) {
    const subLbl = normalizeSubjectLabelForUnit(s);
    const key = `${s.className}|${subLbl}`;
    if (!w19BaseTeacher.has(key)) {
      w19BaseTeacher.set(key, teacherNameById(s.teacherId || ''));
    }
  }

  for (const [key, row] of unitMap.entries()) {
    const w19T = w19BaseTeacher.get(key);
    if (w19T) {
      row.baseTeacherName = w19T;
    } else {
      const vMap = baseTeacherVotes.get(key);
      if (vMap && vMap.size > 0) {
        row.baseTeacherName = [...vMap.entries()].sort((a, b) => b[1] - a[1])[0][0];
      }
    }
  }

  const matrixRows: MatrixUnitRow[] = [...unitMap.values()].sort((a, b) => {
    const ca = classOrder.get(a.className) ?? 999;
    const cb = classOrder.get(b.className) ?? 999;
    if (ca !== cb) return ca - cb;
    return a.subjectLabel.localeCompare(b.subjectLabel, 'vi');
  });

  // Quick lookup for matrix row index (data starts at row 5 in Sheet 6)
  const MATRIX_START_ROW = 5;
  const matrixRowIdxByKey = new Map<string, number>();
  matrixRows.forEach((r, idx) => matrixRowIdxByKey.set(r.key, MATRIX_START_ROW + idx));

  // Build Sheet 4 Transfer rows: 80 V5.4 active rules + feedback suggestion rows (KHÔNG) + 80 blank slots
  const transferRows: TransferExcelRow[] = [];
  const ruleTeacherDelta = new Map<string, number>();

  for (const rule of BALANCED_DRAFT_TRANSFER_RULES) {
    const subjectLabel = getBalancedSubjectLabel(rule.subjectKind);
    const key = `${rule.className}|${subjectLabel}`;
    const mRow = unitMap.get(key);
    const startWeek = rule.startWeek;
    const endWeek = rule.endWeek ?? 35;

    // Count exact periods of this rule in the V5.4 matrix range
    let matrixSum = 0;
    if (mRow) {
      for (let w = startWeek; w <= endWeek; w++) {
        matrixSum += mRow.weekCounts[w - 19] || 0;
      }
    }

    // Count exact periods actually moved by this rule (handles onlyWeeks for 8A8/8A10)
    let actualMoved = 0;
    for (let w = startWeek; w <= endWeek; w++) {
      if (rule.onlyWeeks && !rule.onlyWeeks.includes(w)) continue;
      for (const s of effectiveBaseSlotsByWeek[w]) {
        if (s.className !== rule.className) continue;
        if (!matchSlotForBalancedSubjectKind(s, rule.subjectKind)) continue;
        const fromOk =
          s.teacherId === rule.fromTeacherId ||
          (rule.altFromTeacherIds?.includes(s.teacherId || '') ?? false);
        if (fromOk) actualMoved += 1;
      }
    }
    const effectivePeriods = actualMoved > 0 ? actualMoved : matrixSum;
    // Check if rule has onlyWeeks or differs from full [start..end] matrix sum
    const useOverride = Boolean(
      (rule.onlyWeeks && rule.onlyWeeks.length > 0) ||
        (mRow && actualMoved > 0 && actualMoved !== matrixSum)
    );

    const fromName = teacherNameById(rule.fromTeacherId);
    const toName = teacherNameById(rule.toTeacherId);

    // Ensure matrix baseTeacher matches `fromName` for V5.4 rules when no earlier rule owns it
    if (mRow && rule.startWeek === 19 && !mRow.baseTeacherName) {
      mRow.baseTeacherName = fromName;
    }

    const noteParts = [rule.reason];
    if (rule.onlyWeeks && rule.onlyWeeks.length > 0) {
      noteParts.push(`[Chỉ tuần lẻ: ${rule.onlyWeeks.join(', ')}]`);
    }

    transferRows.push({
      stt: rule.id,
      groupLabel: groupLabelFromRule(rule),
      className: rule.className,
      subjectLabel,
      fromTeacherName: fromName,
      toTeacherName: toName,
      startWeek,
      endWeek,
      active: 'CÓ',
      fixedPeriodsOverride: useOverride ? effectivePeriods : undefined,
      note: noteParts.join(' '),
      sourceRuleId: rule.id,
    });

    ruleTeacherDelta.set(rule.fromTeacherId, (ruleTeacherDelta.get(rule.fromTeacherId) || 0) - effectivePeriods);
    ruleTeacherDelta.set(rule.toTeacherId, (ruleTeacherDelta.get(rule.toTeacherId) || 0) + effectivePeriods);
  }

  // Verify base teaching periods for Sheet 3 so that:
  //   Base_Excel - SUM(Out, CÓ) + SUM(In, CÓ) === draftWorkload.semesterTotalTeaching EXACTLY 0.00!
  const excelBaseTeachingByTeacherName = new Map<string, number>();
  for (const t of sortedTeachers) {
    const dw = draftWorkloadById.get(t.id);
    const draftTeach = dw?.semesterTotalTeaching ?? 0;
    const netRuleDelta = ruleTeacherDelta.get(t.id) || 0;
    // Note: in case of onlyWeeks or chained rule difference, this formula locks V5.4 baseline to 0.00 diff!
    excelBaseTeachingByTeacherName.set(t.name, Math.round((draftTeach - netRuleDelta) * 100) / 100);
  }

  // Append Feedback Suggestion rows (all initialized to "KHÔNG" so user can toggle freely!)
  const feedbackSuggestions: Array<Omit<TransferExcelRow, 'stt' | 'active'>> = [
    // Ý kiến 1 + 7: Chuỗi 3 chiều Nghĩa – Lý – Hải (T19–T35)
    {
      groupLabel: 'Ý kiến 1 & 7 (Gợi ý)',
      className: '7A3',
      subjectLabel: 'GD Địa phương',
      fromTeacherName: teacherNameById('tch-v-2'),
      toTeacherName: teacherNameById('tch-ls-12'),
      startWeek: 19,
      endWeek: 35,
      note: '[Gợi ý Ý kiến 1 & 7] Cô Lý nhận GDĐP 7A3 từ thầy Nghĩa (khi bật CÓ, tắt dòng #21 & bật 2 dòng dưới)',
      isFeedbackSuggestion: true,
    },
    {
      groupLabel: 'Ý kiến 1 & 7 (Gợi ý)',
      className: '9A3',
      subjectLabel: 'GD Địa phương',
      fromTeacherName: teacherNameById('tch-khtn-22'),
      toTeacherName: teacherNameById('tch-v-2'),
      startWeek: 19,
      endWeek: 35,
      note: '[Gợi ý Ý kiến 1] Thầy Nghĩa nhận GDĐP 9A3 buổi sáng từ thầy Hải (rảnh cả 2 tiết T2-S2 & T3-S3)',
      isFeedbackSuggestion: true,
    },
    {
      groupLabel: 'Ý kiến 1 & 7 (Gợi ý)',
      className: '8A3',
      subjectLabel: 'Trí tuệ nhân tạo (AI)',
      fromTeacherName: teacherNameById('tch-ls-12'),
      toTeacherName: teacherNameById('tch-khtn-22'),
      startWeek: 19,
      endWeek: 35,
      note: '[Gợi ý Ý kiến 7] Cô Lý trả AI 8A3 (12t) cho thầy Hải (khi bật CÓ, chuyển dòng #78 sang KHÔNG)',
      isFeedbackSuggestion: true,
    },
    // Ý kiến 4: Tổ KHTN vòng đổi 3 chiều (T28–T35)
    {
      groupLabel: 'Ý kiến 4 - KHTN (Gợi ý)',
      className: '7A2',
      subjectLabel: 'Khoa học tự nhiên',
      fromTeacherName: teacherNameById('tch-khtn-4'),
      toTeacherName: teacherNameById('tch-khtn-12'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý KHTN] Cô Hiếu giao KHTN 7A2 (32t) cho thầy Toàn',
      isFeedbackSuggestion: true,
    },
    {
      groupLabel: 'Ý kiến 4 - KHTN (Gợi ý)',
      className: '9A3',
      subjectLabel: 'Sinh học (KHTN)',
      fromTeacherName: teacherNameById('tch-khtn-12'),
      toTeacherName: teacherNameById('tch-khtn-4'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý KHTN] Đổi ngược dòng #50: thầy Toàn giao Sinh 9A3 (8t) cho cô Hiếu (khi bật CÓ, tắt dòng #50)',
      isFeedbackSuggestion: true,
    },
    {
      groupLabel: 'Ý kiến 4 - KHTN (Gợi ý)',
      className: '9A6',
      subjectLabel: 'Sinh học (KHTN)',
      fromTeacherName: teacherNameById('tch-khtn-16'),
      toTeacherName: teacherNameById('tch-khtn-4'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý KHTN] Đổi ngược dòng #53: cô Nhung giao Sinh 9A6 (8t) cho cô Hiếu (khi bật CÓ, tắt dòng #53)',
      isFeedbackSuggestion: true,
    },
    {
      groupLabel: 'Ý kiến 4 - KHTN (Gợi ý)',
      className: '8A1',
      subjectLabel: 'Sinh học (KHTN)',
      fromTeacherName: teacherNameById('tch-khtn-12'),
      toTeacherName: teacherNameById('tch-khtn-4'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý KHTN] Thầy Toàn giao Sinh 8A1 cho cô Hiếu (thực tế T28–T35 là 11t; ảnh ghi 10t)',
      isFeedbackSuggestion: true,
    },
    {
      groupLabel: 'Ý kiến 4 - KHTN (Gợi ý)',
      className: '6A6',
      subjectLabel: 'HĐTNHN (Chuyên đề)',
      fromTeacherName: teacherNameById('tch-khtn-12'),
      toTeacherName: teacherNameById('tch-khtn-16'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý KHTN] Đổi dòng #34: cô Nhung nhận HĐTNHN CĐ 6A6 (8t) từ thầy Toàn (khi bật CÓ, tắt dòng #34)',
      isFeedbackSuggestion: true,
    },
    // Ý kiến 5: Đổi chéo Cao Toàn ↔ Hiền (T28–T35, 16t ↔ 16t)
    {
      groupLabel: 'Ý kiến 5 (Gợi ý)',
      className: '10CB3',
      subjectLabel: 'HĐTNHN (Chuyên đề)',
      fromTeacherName: teacherNameById('tch-khtn-6'),
      toTeacherName: teacherNameById('tch-t-5'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý Ý kiến 5] Thầy Cao Toàn đổi lấy 10CB3 (16t) — khi bật CÓ, tắt dòng #28 & #29, bật dòng dưới',
      isFeedbackSuggestion: true,
    },
    {
      groupLabel: 'Ý kiến 5 (Gợi ý)',
      className: '10CB4',
      subjectLabel: 'HĐTNHN (Chuyên đề)',
      fromTeacherName: teacherNameById('tch-t-5'),
      toTeacherName: teacherNameById('tch-khtn-6'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý Ý kiến 5] Cô Hiền đổi lấy 10CB4 (16t) — chênh 0,0t cho cả hai người',
      isFeedbackSuggestion: true,
    },
    // Ý kiến 6: Đổi chéo Phượng (GVCN 8A8) ↔ Mỹ Ngân (T28–T35, 16t ↔ 16t)
    {
      groupLabel: 'Ý kiến 6 (Gợi ý)',
      className: '8A8',
      subjectLabel: 'HĐTNHN (Quy mô lớp)',
      fromTeacherName: teacherNameById('tch-ls-16'),
      toTeacherName: teacherNameById('tch-khtn-14'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý Ý kiến 6] Cô Phượng về đúng lớp CN 8A8 — khi bật CÓ, tắt #40–#43 & bật 3 dòng dưới',
      isFeedbackSuggestion: true,
    },
    {
      groupLabel: 'Ý kiến 6 (Gợi ý)',
      className: '8A8',
      subjectLabel: 'HĐTNHN (Chuyên đề)',
      fromTeacherName: teacherNameById('tch-ls-16'),
      toTeacherName: teacherNameById('tch-khtn-14'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý Ý kiến 6] Cô Phượng nhận HĐTNHN CĐ 8A8 (8t) — chênh 0,0t',
      isFeedbackSuggestion: true,
    },
    {
      groupLabel: 'Ý kiến 6 (Gợi ý)',
      className: '8A9',
      subjectLabel: 'HĐTNHN (Quy mô lớp)',
      fromTeacherName: teacherNameById('tch-khtn-14'),
      toTeacherName: teacherNameById('tch-ls-16'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý Ý kiến 6] Cô Mỹ Ngân nhận HĐTNHN QML 8A9 (8t) — chênh 0,0t',
      isFeedbackSuggestion: true,
    },
    {
      groupLabel: 'Ý kiến 6 (Gợi ý)',
      className: '8A9',
      subjectLabel: 'HĐTNHN (Chuyên đề)',
      fromTeacherName: teacherNameById('tch-khtn-14'),
      toTeacherName: teacherNameById('tch-ls-16'),
      startWeek: 28,
      endWeek: 35,
      note: '[Gợi ý Ý kiến 6] Cô Mỹ Ngân nhận HĐTNHN CĐ 8A9 (8t) — chênh 0,0t',
      isFeedbackSuggestion: true,
    },
  ];

  let nextStt = transferRows.length + 1;
  for (const fb of feedbackSuggestions) {
    transferRows.push({
      stt: nextStt++,
      ...fb,
      active: 'KHÔNG',
    });
  }

  const BLANK_BUFFER_ROWS = 60;
  const TRANSFER_START_ROW = 5;
  const TRANSFER_END_ROW = TRANSFER_START_ROW + transferRows.length + BLANK_BUFFER_ROWS - 1;
  const SUMMARY_START_ROW = 5;
  const SUMMARY_END_ROW = SUMMARY_START_ROW + sortedTeachers.length - 1;
  const PROCT_START_ROW = 9;
  const PROCT_END_ROW = PROCT_START_ROW + sortedTeachers.length - 1;
  const MATRIX_END_ROW = MATRIX_START_ROW + matrixRows.length - 1;
  const HK2_START_ROW = 5;
  const HK2_END_ROW = HK2_START_ROW + sortedTeachers.length - 1;

  // Create workbook
  const wb = new ExcelJS.Workbook();
  wb.creator = 'THCS và THPT Đốc Binh Kiều';
  wb.created = new Date();
  wb.modified = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  // Create all 8 sheets (Tab #1 = beginner-friendly user guide; raw catalog hidden for simplicity)
  const wsGuide = wb.addWorksheet(SHEET_NAMES.GUIDE, {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.35, right: 0.35, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });
  const wsDash = wb.addWorksheet(SHEET_NAMES.DASHBOARD, {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
  });
  const wsHk2 = wb.addWorksheet(SHEET_NAMES.HK2_ASSIGN, {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 4, showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });
  const wsSum = wb.addWorksheet(SHEET_NAMES.SUMMARY, {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 4, showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });
  const wsTrans = wb.addWorksheet(SHEET_NAMES.TRANSFERS, {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 4, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const wsProct = wb.addWorksheet(SHEET_NAMES.PROCTORING, {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 8, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const wsMat = wb.addWorksheet(SHEET_NAMES.MATRIX, {
    views: [{ state: 'frozen', xSplit: 4, ySplit: 4, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const wsCat = wb.addWorksheet(SHEET_NAMES.CATALOG, {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 2, showGridLines: true }],
  });
  // Keep raw dropdown source hidden so the workbook feels clean & less overwhelming
  wsCat.state = 'hidden';

  // Color tabs visually
  wsGuide.properties.tabColor = { argb: 'FFF59E0B' };
  wsDash.properties.tabColor = { argb: 'FF1D4ED8' };
  wsHk2.properties.tabColor = { argb: 'FF047857' };
  wsSum.properties.tabColor = { argb: 'FF3730A3' };
  wsTrans.properties.tabColor = { argb: 'FFD97706' };
  wsProct.properties.tabColor = { argb: 'FF7C3AED' };
  wsMat.properties.tabColor = { argb: 'FF94A3B8' };
  wsCat.properties.tabColor = { argb: 'FFCBD5E1' };

  const q = (name: string) => `'${name}'`;

  // =========================================================================
  // SHEET 7: DANH MỤC CHUẨN (Dropdown Reference Lists)
  // =========================================================================
  const uniqueClasses = [...new Set(classes.map((c) => c.name))].sort((a, b) => {
    return (classOrder.get(a) ?? 999) - (classOrder.get(b) ?? 999);
  });
  const uniqueSubjectLabels = [...new Set(matrixRows.map((r) => r.subjectLabel))].sort((a, b) =>
    a.localeCompare(b, 'vi')
  );

  wsCat.mergeCells('A1:G1');
  wsCat.getCell('A1').value = 'DANH MỤC CHUẨN HỆ THỐNG (NGUỒN DROPDOWN — KHÔNG XÓA/ĐỔI TÊN)';
  wsCat.getCell('A1').font = { name: FONT_NAME, size: 12, bold: true, color: { argb: COLORS.WHITE } };
  wsCat.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  wsCat.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  wsCat.getRow(1).height = 26;

  const catHeaders = ['Họ và tên GV (101)', 'Điểm trường', 'Tổ chuyên môn', 'Lớp chủ nhiệm', 'Danh sách Lớp (53)', 'Danh sách Môn học', 'Tùy chọn Áp dụng'];
  const catHeaderRow = wsCat.getRow(2);
  catHeaderRow.values = catHeaders;
  catHeaderRow.height = 22;
  catHeaderRow.eachCell((cell) => {
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.INDIGO } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  const maxCatRows = Math.max(sortedTeachers.length, uniqueClasses.length, uniqueSubjectLabels.length, 2);
  for (let i = 0; i < maxCatRows; i++) {
    const rIdx = 3 + i;
    const row = wsCat.getRow(rIdx);
    const t = sortedTeachers[i];
    if (t) {
      row.getCell(1).value = t.name;
      row.getCell(2).value = CAMPUS_LABELS[t.campus || ''] || t.campus || '';
      row.getCell(3).value = deptNameById.get(t.departmentId || '') || '';
      row.getCell(4).value = (homeroomByTeacherId.get(t.id) || []).join(', ');
    }
    if (i < uniqueClasses.length) row.getCell(5).value = uniqueClasses[i];
    if (i < uniqueSubjectLabels.length) row.getCell(6).value = uniqueSubjectLabels[i];
    if (i === 0) row.getCell(7).value = 'CÓ';
    if (i === 1) row.getCell(7).value = 'KHÔNG';
    for (let c = 1; c <= 7; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT_NAME, size: 10 };
      cell.border = THIN_BORDER;
      if (i % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_ALT } };
      }
    }
  }
  wsCat.columns = [
    { width: 28 },
    { width: 16 },
    { width: 24 },
    { width: 14 },
    { width: 16 },
    { width: 26 },
    { width: 16 },
  ];

  // =========================================================================
  // SHEET 6: MA TRẬN TIẾT T19–T35 (Exact Weekly Periods + Live GV T19 / T28)
  // =========================================================================
  wsMat.mergeCells('A1:X1');
  wsMat.getCell('A1').value =
    'MA TRẬN SỐ TIẾT TỪNG TUẦN (TUẦN 19 – TUẦN 35) & PHÂN CÔNG GIÁO VIÊN ĐỘNG Ở TUẦN 19, TUẦN 28';
  wsMat.getCell('A1').font = { name: FONT_NAME, size: 13, bold: true, color: { argb: COLORS.WHITE } };
  wsMat.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  wsMat.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  wsMat.getRow(1).height = 28;

  wsMat.mergeCells('A2:X2');
  wsMat.getCell('A2').value =
    'Dữ liệu gốc khung chương trình chuẩn. Cột F (GV dạy T19) và Cột G (GV dạy T28) TỰ ĐỘNG cập nhật theo các dòng "CÓ" bên sheet Điều chuyển.';
  wsMat.getCell('A2').font = { name: FONT_NAME, size: 9.5, italic: true, color: { argb: COLORS.MUTED } };
  wsMat.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_BG } };
  wsMat.getCell('A2').alignment = { vertical: 'middle', horizontal: 'left' };
  wsMat.getRow(2).height = 20;

  wsMat.getRow(3).height = 8;

  const matHeader = wsMat.getRow(4);
  matHeader.values = [
    'Khóa (Lớp|Môn)',
    'Lớp',
    'Môn học',
    'Nhãn gọn',
    'GV gốc (trước ĐC)',
    'GV dạy T19 (Tự động)',
    'GV dạy T28 (Tự động)',
    ...Array.from({ length: 17 }, (_, i) => `T${19 + i}`),
  ];
  matHeader.height = 26;
  matHeader.eachCell((cell, col) => {
    cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: col === 6 || col === 7 ? COLORS.EMERALD : COLORS.INDIGO },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  matrixRows.forEach((mr, idx) => {
    const rIdx = MATRIX_START_ROW + idx;
    const row = wsMat.getRow(rIdx);
    row.getCell(1).value = { formula: `B${rIdx}&"|"&C${rIdx}`, result: mr.key };
    row.getCell(2).value = mr.className;
    row.getCell(3).value = mr.subjectLabel;
    row.getCell(4).value = mr.shortLabel;
    row.getCell(5).value = mr.baseTeacherName;
    // Live GV at Week 19 and Week 28 via universal INDEX/MATCH on Sheet 4 helper columns K (Khóa_T19) & L (Khóa_T28)
    row.getCell(6).value = {
      formula: `IFERROR(INDEX(${q(SHEET_NAMES.TRANSFERS)}!$F$${TRANSFER_START_ROW}:$F$${TRANSFER_END_ROW},MATCH(A${rIdx},${q(SHEET_NAMES.TRANSFERS)}!$K$${TRANSFER_START_ROW}:$K$${TRANSFER_END_ROW},0)),E${rIdx})`,
    };
    row.getCell(7).value = {
      formula: `IFERROR(INDEX(${q(SHEET_NAMES.TRANSFERS)}!$F$${TRANSFER_START_ROW}:$F$${TRANSFER_END_ROW},MATCH(A${rIdx},${q(SHEET_NAMES.TRANSFERS)}!$L$${TRANSFER_START_ROW}:$L$${TRANSFER_END_ROW},0)),E${rIdx})`,
    };
    for (let wi = 0; wi < 17; wi++) {
      const c = row.getCell(8 + wi);
      c.value = mr.weekCounts[wi];
      c.numFmt = '0';
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    }
    row.eachCell((cell, col) => {
      cell.font = {
        name: FONT_NAME,
        size: 9.5,
        bold: col === 6 || col === 7,
        color: { argb: col === 6 || col === 7 ? COLORS.EMERALD : COLORS.TEXT },
      };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1 && col !== 6 && col !== 7) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_ALT } };
      } else if (col === 6 || col === 7) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
      }
      if (col === 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
  });

  wsMat.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: MATRIX_END_ROW, column: 24 },
  };
  wsMat.columns = [
    { width: 22 },
    { width: 9 },
    { width: 22 },
    { width: 15 },
    { width: 23 },
    { width: 23 },
    { width: 23 },
    ...Array.from({ length: 17 }, () => ({ width: 5.5 })),
  ];

  // =========================================================================
  // SHEET 5: COI KT & PHỤ ĐẠO HS12 (Single Source of Truth for Editable Extra Periods)
  // =========================================================================
  wsProct.mergeCells('A1:K1');
  wsProct.getCell('A1').value =
    'BẢNG CÂN ĐỐI TIẾT COI KIỂM TRA (GK1, CK1, GK2, CK2) & PHỤ ĐẠO HS12 (101 GIÁO VIÊN)';
  wsProct.getCell('A1').font = { name: FONT_NAME, size: 13, bold: true, color: { argb: COLORS.WHITE } };
  wsProct.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  wsProct.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  wsProct.getRow(1).height = 28;

  wsProct.mergeCells('A2:K2');
  wsProct.getCell('A2').value =
    'Chỉnh các ô nền XANH NHẠT (CK1, GK2, CK2, Phụ đạo HS12). Bảng đối soát trần từng điểm trường ở dòng 4–6 tự báo dư/thiếu so với tổng định mức.';
  wsProct.getCell('A2').font = { name: FONT_NAME, size: 9.5, italic: true, color: { argb: COLORS.MUTED } };
  wsProct.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_BG } };
  wsProct.getRow(2).height = 20;

  // Campus Control Check Box (Rows 3-6)
  const checkHdr = wsProct.getRow(3);
  checkHdr.values = [
    '',
    'ĐỐI SOÁT TỔNG ĐIỂM TRƯỜNG',
    'Định mức/đợt',
    'CK1 (Thực tế)',
    'Lệch CK1',
    'GK2 (Thực tế)',
    'Lệch GK2',
    'CK2 (Thực tế)',
    'Lệch CK2',
    'Tổng Phụ đạo HS12',
    'Ghi chú trần',
  ];
  checkHdr.height = 22;
  checkHdr.eachCell((c, col) => {
    if (col === 1) return;
    c.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.BLUE_HEADER } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = THIN_BORDER;
  });

  const campusQuotas: Array<{ label: string; quota: number; note: string }> = [
    { label: 'THPT ĐBK', quota: 287.3, note: 'Trần thường ≤19t (Giang/Nhịnh ≤23t)' },
    { label: 'THCS ĐBK', quota: 216.65, note: 'Trần thường ≤15t (Nghĩa ≤18t)' },
    { label: 'THCS Tân Kiều', quota: 135.0, note: 'Trần thường ≤15t' },
  ];
  campusQuotas.forEach((cq, idx) => {
    const rIdx = 4 + idx;
    const row = wsProct.getRow(rIdx);
    row.getCell(2).value = cq.label;
    row.getCell(3).value = cq.quota;
    row.getCell(4).value = { formula: `SUMIFS($F$${PROCT_START_ROW}:$F$${PROCT_END_ROW},$C$${PROCT_START_ROW}:$C$${PROCT_END_ROW},B${rIdx})` };
    row.getCell(5).value = { formula: `ROUND(D${rIdx}-C${rIdx},2)` };
    row.getCell(6).value = { formula: `SUMIFS($G$${PROCT_START_ROW}:$G$${PROCT_END_ROW},$C$${PROCT_START_ROW}:$C$${PROCT_END_ROW},B${rIdx})` };
    row.getCell(7).value = { formula: `ROUND(F${rIdx}-C${rIdx},2)` };
    row.getCell(8).value = { formula: `SUMIFS($H$${PROCT_START_ROW}:$H$${PROCT_END_ROW},$C$${PROCT_START_ROW}:$C$${PROCT_END_ROW},B${rIdx})` };
    row.getCell(9).value = { formula: `ROUND(H${rIdx}-C${rIdx},2)` };
    row.getCell(10).value = { formula: `SUMIFS($J$${PROCT_START_ROW}:$J$${PROCT_END_ROW},$C$${PROCT_START_ROW}:$C$${PROCT_END_ROW},B${rIdx})` };
    row.getCell(11).value = cq.note;
    row.height = 20;
    for (let col = 2; col <= 11; col++) {
      const cell = row.getCell(col);
      cell.font = { name: FONT_NAME, size: 9.5, bold: col === 2 || col === 5 || col === 7 || col === 9 };
      cell.border = THIN_BORDER;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_BG } };
      if (col >= 3 && col <= 10) {
        cell.numFmt = '0.##';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: col === 2 ? 'left' : 'left', vertical: 'middle' };
      }
    }
  });
  // Add conditional formatting to deviation cells E4:E6, G4:G6, I4:I6
  for (const ref of ['E4:E6', 'G4:G6', 'I4:I6']) {
    wsProct.addConditionalFormatting({
      ref,
      rules: [
        {
          type: 'cellIs',
          priority: 1,
          operator: 'equal',
          formulae: [0],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.EMERALD_LIGHT } },
            font: { bold: true, color: { argb: COLORS.EMERALD } },
          },
        },
        {
          type: 'expression',
          priority: 2,
          formulae: [`${ref.split(':')[0]}<>0`],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.AMBER_LIGHT } },
            font: { bold: true, color: { argb: COLORS.AMBER } },
          },
        },
      ],
    });
  }

  wsProct.getRow(7).height = 8;

  const proctHeader = wsProct.getRow(8);
  proctHeader.values = [
    'STT',
    'Họ và tên GV',
    'Điểm trường',
    'Tổ chuyên môn',
    'GK1 (Gốc)',
    'CK1 (Sửa được)',
    'GK2 (Sửa được)',
    'CK2 (Sửa được)',
    'BDHSG (Gốc)',
    'Phụ đạo HS12 (Sửa được)',
    'Tổng cộng',
  ];
  proctHeader.height = 28;
  proctHeader.eachCell((c, col) => {
    c.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: col === 6 || col === 7 || col === 8 || col === 10 ? COLORS.BLUE_HEADER : COLORS.INDIGO },
    };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = THIN_BORDER;
  });

  sortedTeachers.forEach((t, idx) => {
    const rIdx = PROCT_START_ROW + idx;
    const dw = draftWorkloadById.get(t.id);
    const ep = dw?.examProctoring;
    const row = wsProct.getRow(rIdx);
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = t.name;
    row.getCell(3).value = CAMPUS_LABELS[t.campus || ''] || t.campus || '';
    row.getCell(4).value = deptNameById.get(t.departmentId || '') || '';
    row.getCell(5).value = ep?.gk1 ?? 0;
    row.getCell(6).value = ep?.ck1 ?? 0;
    row.getCell(7).value = ep?.gk2 ?? 0;
    row.getCell(8).value = ep?.ck2 ?? 0;
    row.getCell(9).value = ep?.bdhsg ?? 0;
    row.getCell(10).value = ep?.tn ?? 0;
    row.getCell(11).value = { formula: `SUM(E${rIdx}:J${rIdx})` };

    row.eachCell((cell, col) => {
      const isEditable = col === 6 || col === 7 || col === 8 || col === 10;
      cell.protection = { locked: !isEditable };
      cell.font = {
        name: FONT_NAME,
        size: 9.5,
        bold: col === 11,
        color: { argb: isEditable ? COLORS.INPUT_TEXT : COLORS.TEXT },
      };
      cell.border = THIN_BORDER;
      if (isEditable) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.INPUT_BG } };
      } else if (idx % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_ALT } };
      }
      if (col === 1) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if (col >= 5) {
        cell.numFmt = '0.##';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
    });
  });

  wsProct.autoFilter = {
    from: { row: 8, column: 1 },
    to: { row: PROCT_END_ROW, column: 11 },
  };
  wsProct.columns = [
    { width: 6 },
    { width: 26 },
    { width: 15 },
    { width: 22 },
    { width: 11 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 12 },
    { width: 16 },
    { width: 12 },
  ];

  // =========================================================================
  // SHEET 4: ĐIỀU CHUYỂN (Interactive Workbench with Dropdowns & Live Period Lookup)
  // =========================================================================
  wsTrans.mergeCells('A1:N1');
  wsTrans.getCell('A1').value =
    'BẢNG ĐIỀU CHUYỂN PHÂN CÔNG (TÁC NGHIỆP) — CHỈ SỬA CÁC Ô NỀN XANH NHẠT';
  wsTrans.getCell('A1').font = { name: FONT_NAME, size: 13, bold: true, color: { argb: COLORS.WHITE } };
  wsTrans.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  wsTrans.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  wsTrans.getRow(1).height = 28;

  wsTrans.mergeCells('A2:N2');
  wsTrans.getCell('A2').value =
    '80 dòng đầu: Dự thảo V5.4 (mặc định CÓ) • Tiếp theo: Gợi ý 7 ý kiến góp ý (mặc định KHÔNG — bật CÓ để thử ngay) • 60 dòng trống cuối: dự phòng sẵn Dropdown & công thức. Đổi Từ/Đến tuần là cột Số tiết tự nhảy!';
  wsTrans.getCell('A2').font = { name: FONT_NAME, size: 9.5, italic: true, color: { argb: COLORS.MUTED } };
  wsTrans.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_BG } };
  wsTrans.getRow(2).height = 20;

  wsTrans.getRow(3).height = 8;

  const transHeader = wsTrans.getRow(4);
  transHeader.values = [
    'STT',
    'Nhóm / Đợt',
    'Lớp',
    'Môn học',
    'GV giao',
    'GV nhận',
    'Từ tuần',
    'Đến tuần',
    'Số tiết (Tự tính)',
    'Áp dụng',
    'Khóa T19',
    'Khóa T28',
    'Kiểm tra trùng',
    'Ghi chú / Lý do',
  ];
  transHeader.height = 28;
  transHeader.eachCell((c, col) => {
    const isInput = col >= 3 && col <= 8 || col === 10;
    c.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isInput ? COLORS.BLUE_HEADER : col >= 11 && col <= 13 ? 'FF475569' : COLORS.INDIGO },
    };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = THIN_BORDER;
  });

  const totalTransDataRows = transferRows.length + BLANK_BUFFER_ROWS;
  const classListFormula = `${q(SHEET_NAMES.CATALOG)}!$E$3:$E$${2 + uniqueClasses.length}`;
  const subjectListFormula = `${q(SHEET_NAMES.CATALOG)}!$F$3:$F$${2 + uniqueSubjectLabels.length}`;
  const teacherListFormula = `${q(SHEET_NAMES.CATALOG)}!$A$3:$A$${2 + sortedTeachers.length}`;
  const toggleListFormula = `${q(SHEET_NAMES.CATALOG)}!$G$3:$G$4`;

  for (let i = 0; i < totalTransDataRows; i++) {
    const rIdx = TRANSFER_START_ROW + i;
    const item = transferRows[i];
    const row = wsTrans.getRow(rIdx);
    row.getCell(1).value = item ? item.stt : i + 1;
    row.getCell(2).value = item ? item.groupLabel : 'Tự thêm';
    row.getCell(3).value = item ? item.className : '';
    row.getCell(4).value = item ? item.subjectLabel : '';
    row.getCell(5).value = item ? item.fromTeacherName : '';
    row.getCell(6).value = item ? item.toTeacherName : '';
    row.getCell(7).value = item ? item.startWeek : '';
    row.getCell(8).value = item ? item.endWeek : '';

    // Period calculation formula (universal INDEX/SUM over Sheet 6 W19..W35 = H..X)
    // For the rare onlyWeeks rows (e.g. 8A8/8A10 HĐTNHN), store exact value with clear note so V5.4 = 0.00 diff!
    if (item && item.fixedPeriodsOverride !== undefined) {
      row.getCell(9).value = item.fixedPeriodsOverride;
    } else {
      row.getCell(9).value = {
        formula: `IF(OR(C${rIdx}="",D${rIdx}="",G${rIdx}="",H${rIdx}="",G${rIdx}>H${rIdx}),0,IFERROR(SUM(INDEX(${q(SHEET_NAMES.MATRIX)}!$H$${MATRIX_START_ROW}:$X$${MATRIX_END_ROW},MATCH(C${rIdx}&"|"&D${rIdx},${q(SHEET_NAMES.MATRIX)}!$A$${MATRIX_START_ROW}:$A$${MATRIX_END_ROW},0),MAX(1,G${rIdx}-18)):INDEX(${q(SHEET_NAMES.MATRIX)}!$H$${MATRIX_START_ROW}:$X$${MATRIX_END_ROW},MATCH(C${rIdx}&"|"&D${rIdx},${q(SHEET_NAMES.MATRIX)}!$A$${MATRIX_START_ROW}:$A$${MATRIX_END_ROW},0),MIN(17,H${rIdx}-18))),0))`,
      };
    }

    row.getCell(10).value = item ? item.active : 'KHÔNG';
    // Helper key columns for universal INDEX/MATCH on Sheet 6 (T19 / T28)
    row.getCell(11).value = {
      formula: `IF(AND(J${rIdx}="CÓ",C${rIdx}<>"",D${rIdx}<>"",ISNUMBER(G${rIdx}),ISNUMBER(H${rIdx}),G${rIdx}<=19,H${rIdx}>=19),C${rIdx}&"|"&D${rIdx},"")`,
    };
    row.getCell(12).value = {
      formula: `IF(AND(J${rIdx}="CÓ",C${rIdx}<>"",D${rIdx}<>"",ISNUMBER(G${rIdx}),ISNUMBER(H${rIdx}),G${rIdx}<=28,H${rIdx}>=28),C${rIdx}&"|"&D${rIdx},"")`,
    };
    // Instant duplicate-key conflict checker
    row.getCell(13).value = {
      formula: `IF(J${rIdx}<>"CÓ","",IF(AND(K${rIdx}<>"",COUNTIF($K$${TRANSFER_START_ROW}:$K$${TRANSFER_END_ROW},K${rIdx})>1),"⚠ Trùng T19",IF(AND(L${rIdx}<>"",COUNTIF($L$${TRANSFER_START_ROW}:$L$${TRANSFER_END_ROW},L${rIdx})>1),"⚠ Trùng T28","OK")))`,
    };
    row.getCell(14).value = item ? item.note : '';

    // Apply Data Validation dropdowns
    row.getCell(3).dataValidation = { type: 'list', allowBlank: true, formulae: [classListFormula] };
    row.getCell(4).dataValidation = { type: 'list', allowBlank: true, formulae: [subjectListFormula] };
    row.getCell(5).dataValidation = { type: 'list', allowBlank: true, formulae: [teacherListFormula] };
    row.getCell(6).dataValidation = { type: 'list', allowBlank: true, formulae: [teacherListFormula] };
    row.getCell(7).dataValidation = {
      type: 'whole',
      operator: 'between',
      allowBlank: true,
      formulae: [19, 35],
    };
    row.getCell(8).dataValidation = {
      type: 'whole',
      operator: 'between',
      allowBlank: true,
      formulae: [19, 35],
    };
    row.getCell(10).dataValidation = { type: 'list', allowBlank: false, formulae: [toggleListFormula] };

    // Guarantee all editable cells (including blank buffer rows) are explicitly unlocked
    for (let col = 1; col <= 14; col++) {
      const isInputCol = (col >= 3 && col <= 8) || col === 10 || col === 14;
      row.getCell(col).protection = { locked: !isInputCol };
    }

    row.eachCell((cell, col) => {
      const isEditable = (col >= 3 && col <= 8) || col === 10;
      const isFb = item?.isFeedbackSuggestion;
      cell.font = {
        name: FONT_NAME,
        size: 9.5,
        bold: col === 9 || col === 10,
        color: { argb: isEditable ? COLORS.INPUT_TEXT : col >= 11 && col <= 13 ? COLORS.MUTED : COLORS.TEXT },
      };
      cell.border = THIN_BORDER;
      if (isEditable) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isFb ? COLORS.AMBER_LIGHT : COLORS.INPUT_BG },
        };
      } else if (isFb) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
      } else if (i % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_ALT } };
      }
      if (col === 1 || col === 3 || col === 7 || col === 8 || col === 10 || col === 13) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (col === 9) {
        cell.numFmt = '0.##';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
  }

  // Conditional formatting for Active ("CÓ"/"KHÔNG") and Duplicate Warning
  wsTrans.addConditionalFormatting({
    ref: `J${TRANSFER_START_ROW}:J${TRANSFER_END_ROW}`,
    rules: [
      {
        type: 'cellIs',
        priority: 1,
        operator: 'equal',
        formulae: ['"CÓ"'],
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.EMERALD_LIGHT } },
          font: { bold: true, color: { argb: COLORS.EMERALD } },
        },
      },
    ],
  });
  wsTrans.addConditionalFormatting({
    ref: `M${TRANSFER_START_ROW}:M${TRANSFER_END_ROW}`,
    rules: [
      {
        type: 'containsText',
        priority: 1,
        operator: 'containsText',
        text: 'Trùng',
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.ROSE_LIGHT } },
          font: { bold: true, color: { argb: COLORS.ROSE } },
        },
      },
    ],
  });

  wsTrans.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: TRANSFER_END_ROW, column: 14 },
  };
  wsTrans.columns = [
    { width: 6 },
    { width: 25 },
    { width: 9 },
    { width: 22 },
    { width: 23 },
    { width: 23 },
    { width: 9 },
    { width: 9 },
    { width: 12 },
    { width: 10 },
    { width: 14 },
    { width: 14 },
    { width: 13 },
    { width: 48 },
  ];

  // =========================================================================
  // SHEET 3: TỔNG HỢP CÂN ĐỐI 101 GV (100% Live Formulas Linked to Sheet 4 & 5)
  // =========================================================================
  wsSum.mergeCells('A1:S1');
  wsSum.getCell('A1').value =
    `TỔNG HỢP CÂN ĐỐI GIỜ DẠY CẢ NĂM (TUẦN 1 – TUẦN 35) • NĂM HỌC ${config.academicYear || '2026 - 2027'}`;
  wsSum.getCell('A1').font = { name: FONT_NAME, size: 13, bold: true, color: { argb: COLORS.WHITE } };
  wsSum.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  wsSum.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  wsSum.getRow(1).height = 28;

  wsSum.mergeCells('A2:S2');
  wsSum.getCell('A2').value =
    'Tất cả số liệu điều chuyển, coi KT và Phụ đạo HS12 đều tự động tính lại theo Sheet 4 (Điều chuyển) & Sheet 5 (Coi KT & Phụ đạo HS12). Ô Đỏ = thừa giờ (>0), Cam = âm sâu (<-12), Xanh = ổn.';
  wsSum.getCell('A2').font = { name: FONT_NAME, size: 9.5, italic: true, color: { argb: COLORS.MUTED } };
  wsSum.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_BG } };
  wsSum.getRow(2).height = 20;

  wsSum.getRow(3).height = 8;

  const sumHeader = wsSum.getRow(4);
  sumHeader.values = [
    'STT',
    'Họ và tên GV',
    'Điểm trường',
    'Tổ chuyên môn',
    'Tiết dạy gốc\n(T1–T35)',
    'Chuyển đi\n(-)',
    'Nhận về\n(+)',
    'Tiết dạy\nsau ĐC',
    'Giảm trừ\nkiêm nhiệm',
    'Coi KT\nGK1',
    'Coi KT\nCK1+GK2+CK2',
    'BDHSG',
    'Phụ đạo\nHS12',
    'Trừ trùng\nKT (-)',
    'Chế độ\nhọc/khác',
    'Tổng\nquy đổi',
    'Định mức\ncả năm',
    'Thừa / Thiếu\n(Cân đối)',
    'Cảnh báo',
  ];
  sumHeader.height = 32;
  sumHeader.eachCell((c, col) => {
    c.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: col === 18 ? COLORS.EMERALD : col === 9 ? COLORS.BLUE_HEADER : COLORS.INDIGO },
    };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = THIN_BORDER;
  });

  sortedTeachers.forEach((t, idx) => {
    const rIdx = SUMMARY_START_ROW + idx;
    const pRow = PROCT_START_ROW + idx;
    const dw = draftWorkloadById.get(t.id);
    const ed = dw?.examDeductions;
    const ep = dw?.examProctoring;
    const deductTotal = Math.round(((ed?.gk1 || 0) + (ed?.ck1 || 0) + (ed?.gk2 || 0) + (ed?.ck2 || 0)) * 100) / 100;
    const pSum =
      (ep?.gk1 || 0) + (ep?.ck1 || 0) + (ep?.gk2 || 0) + (ep?.ck2 || 0) + (ep?.bdhsg || 0) + (ep?.tn || 0);
    const rawCalcNoCredit =
      (dw?.semesterTotalTeaching || 0) +
      (dw?.semesterReductionPeriods || 0) +
      pSum -
      deductTotal -
      (dw?.semesterRequiredPeriods || 0);
    const otherCredit = Math.round(((dw?.semesterBalance || 0) - rawCalcNoCredit) * 100) / 100;
    const row = wsSum.getRow(rIdx);
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = t.name;
    row.getCell(3).value = CAMPUS_LABELS[t.campus || ''] || t.campus || '';
    row.getCell(4).value = deptNameById.get(t.departmentId || '') || '';
    row.getCell(5).value = excelBaseTeachingByTeacherName.get(t.name) ?? 0;
    row.getCell(6).value = {
      formula: `-SUMIFS(${q(SHEET_NAMES.TRANSFERS)}!$I$${TRANSFER_START_ROW}:$I$${TRANSFER_END_ROW},${q(SHEET_NAMES.TRANSFERS)}!$E$${TRANSFER_START_ROW}:$E$${TRANSFER_END_ROW},B${rIdx},${q(SHEET_NAMES.TRANSFERS)}!$J$${TRANSFER_START_ROW}:$J$${TRANSFER_END_ROW},"CÓ")`,
    };
    row.getCell(7).value = {
      formula: `SUMIFS(${q(SHEET_NAMES.TRANSFERS)}!$I$${TRANSFER_START_ROW}:$I$${TRANSFER_END_ROW},${q(SHEET_NAMES.TRANSFERS)}!$F$${TRANSFER_START_ROW}:$F$${TRANSFER_END_ROW},B${rIdx},${q(SHEET_NAMES.TRANSFERS)}!$J$${TRANSFER_START_ROW}:$J$${TRANSFER_END_ROW},"CÓ")`,
    };
    row.getCell(8).value = { formula: `ROUND(E${rIdx}+F${rIdx}+G${rIdx},2)` };
    row.getCell(9).value = dw?.semesterReductionPeriods ?? 0;
    row.getCell(10).value = { formula: `${q(SHEET_NAMES.PROCTORING)}!E${pRow}` };
    row.getCell(11).value = {
      formula: `${q(SHEET_NAMES.PROCTORING)}!F${pRow}+${q(SHEET_NAMES.PROCTORING)}!G${pRow}+${q(SHEET_NAMES.PROCTORING)}!H${pRow}`,
    };
    row.getCell(12).value = { formula: `${q(SHEET_NAMES.PROCTORING)}!I${pRow}` };
    row.getCell(13).value = { formula: `${q(SHEET_NAMES.PROCTORING)}!J${pRow}` };
    row.getCell(14).value = -deductTotal;
    row.getCell(15).value = Math.abs(otherCredit) > 0.01 ? otherCredit : 0;
    row.getCell(16).value = { formula: `ROUND(SUM(H${rIdx}:O${rIdx}),2)` };
    row.getCell(17).value = dw?.semesterRequiredPeriods ?? 0;
    row.getCell(18).value = { formula: `ROUND(P${rIdx}-Q${rIdx},2)` };
    row.getCell(19).value = {
      formula: `IF(R${rIdx}>0.01,"⚠ THỪA GIỜ",IF(R${rIdx}<-12,"⚠ ÂM SÂU","✓ Ổn"))`,
    };

    row.eachCell((cell, col) => {
      const isEditable = col === 9;
      cell.protection = { locked: !isEditable };
      cell.font = {
        name: FONT_NAME,
        size: 9.5,
        bold: col === 2 || col === 16 || col === 18 || col === 19,
        color: { argb: isEditable ? COLORS.INPUT_TEXT : COLORS.TEXT },
      };
      cell.border = THIN_BORDER;
      if (isEditable) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.INPUT_BG } };
      } else if (idx % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_ALT } };
      }
      if (col === 1 || col === 19) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if (col >= 5 && col <= 18) {
        cell.numFmt = col === 18 ? '+0.##;-0.##;0' : '0.##';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
    });
  });

  // Conditional formatting on Balance (R) & Warning (S)
  wsSum.addConditionalFormatting({
    ref: `R${SUMMARY_START_ROW}:R${SUMMARY_END_ROW}`,
    rules: [
      {
        type: 'cellIs',
        priority: 1,
        operator: 'greaterThan',
        formulae: [0.01],
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.ROSE_LIGHT } },
          font: { bold: true, color: { argb: COLORS.ROSE } },
        },
      },
      {
        type: 'cellIs',
        priority: 2,
        operator: 'lessThan',
        formulae: [-12],
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.AMBER_LIGHT } },
          font: { bold: true, color: { argb: COLORS.AMBER } },
        },
      },
      {
        type: 'cellIs',
        priority: 3,
        operator: 'between',
        formulae: [-12, 0.01],
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.EMERALD_LIGHT } },
          font: { bold: true, color: { argb: COLORS.EMERALD } },
        },
      },
    ],
  });
  wsSum.addConditionalFormatting({
    ref: `S${SUMMARY_START_ROW}:S${SUMMARY_END_ROW}`,
    rules: [
      {
        type: 'containsText',
        priority: 1,
        operator: 'containsText',
        text: 'THỪA',
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.ROSE_LIGHT } },
          font: { bold: true, color: { argb: COLORS.ROSE } },
        },
      },
      {
        type: 'containsText',
        priority: 2,
        operator: 'containsText',
        text: 'ÂM SÂU',
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.AMBER_LIGHT } },
          font: { bold: true, color: { argb: COLORS.AMBER } },
        },
      },
      {
        type: 'containsText',
        priority: 3,
        operator: 'containsText',
        text: 'Ổn',
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COLORS.EMERALD_LIGHT } },
          font: { bold: true, color: { argb: COLORS.EMERALD } },
        },
      },
    ],
  });

  wsSum.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: SUMMARY_END_ROW, column: 19 },
  };
  wsSum.columns = [
    { width: 6 },
    { width: 25 },
    { width: 14 },
    { width: 22 },
    { width: 12 },
    { width: 10 },
    { width: 10 },
    { width: 11 },
    { width: 11 },
    { width: 9 },
    { width: 13 },
    { width: 9 },
    { width: 11 },
    { width: 10 },
    { width: 10 },
    { width: 11 },
    { width: 11 },
    { width: 12 },
    { width: 13 },
  ];

  // =========================================================================
  // SHEET 2: PHÂN CÔNG GIẢNG DẠY HK2 (TUẦN 19 & TUẦN 28 — PRINTABLE A4!)
  // =========================================================================
  wsHk2.mergeCells('A1:K1');
  wsHk2.getCell('A1').value =
    `BẢNG CHỐT PHÂN CÔNG GIẢNG DẠY HỌC KỲ 2 (TUẦN 19 & TUẦN 28) • NĂM HỌC ${config.academicYear || '2026 - 2027'}`;
  wsHk2.getCell('A1').font = { name: FONT_NAME, size: 13, bold: true, color: { argb: COLORS.WHITE } };
  wsHk2.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.EMERALD } };
  wsHk2.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  wsHk2.getRow(1).height = 28;

  wsHk2.mergeCells('A2:K2');
  wsHk2.getCell('A2').value =
    'Tự động cập nhật từ Sheet 4 (Điều chuyển) & Sheet 6 (Ma trận tiết T19–T35). Cột I/J hiển thị danh sách lớp dạy sống bằng công thức phổ thông — sẵn sàng in A4 ngang gửi tổ chuyên môn.';
  wsHk2.getCell('A2').font = { name: FONT_NAME, size: 9.5, italic: true, color: { argb: COLORS.MUTED } };
  wsHk2.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_BG } };
  wsHk2.getRow(2).height = 20;

  wsHk2.getRow(3).height = 8;

  const hk2Header = wsHk2.getRow(4);
  hk2Header.values = [
    'STT',
    'Họ và tên GV',
    'Điểm trường',
    'Tổ chuyên môn',
    'Lớp chủ nhiệm',
    'Tiết/tuần\nT19',
    'Số môn–lớp\nT19',
    'Danh sách môn – lớp dạy Tuần 19',
    'Tiết/tuần\nT28',
    'Danh sách môn – lớp dạy Tuần 28',
    'Thay đổi T19 → T28',
  ];
  hk2Header.height = 30;
  hk2Header.eachCell((c, col) => {
    c.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: col >= 6 && col <= 8 ? COLORS.BLUE_HEADER : col >= 9 && col <= 10 ? COLORS.EMERALD : COLORS.INDIGO },
    };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = THIN_BORDER;
  });

  // Precompute candidate matrix rows for each teacher (every unit they originally teach OR appear in any transfer row!)
  const candidatesByTeacherName = new Map<string, Set<string>>();
  sortedTeachers.forEach((t) => candidatesByTeacherName.set(t.name, new Set()));
  for (const mr of matrixRows) {
    if (candidatesByTeacherName.has(mr.baseTeacherName)) {
      candidatesByTeacherName.get(mr.baseTeacherName)!.add(mr.key);
    }
  }
  for (const tr of transferRows) {
    const key = `${tr.className}|${tr.subjectLabel}`;
    if (!matrixRowIdxByKey.has(key)) continue;
    if (candidatesByTeacherName.has(tr.fromTeacherName)) {
      candidatesByTeacherName.get(tr.fromTeacherName)!.add(key);
    }
    if (candidatesByTeacherName.has(tr.toTeacherName)) {
      candidatesByTeacherName.get(tr.toTeacherName)!.add(key);
    }
  }

  sortedTeachers.forEach((t, idx) => {
    const rIdx = HK2_START_ROW + idx;
    const hrClasses = (homeroomByTeacherId.get(t.id) || []).join(', ');
    const candKeys = [...(candidatesByTeacherName.get(t.name) || new Set())];
    const candRows = candKeys
      .map((k) => {
        const mRowNum = matrixRowIdxByKey.get(k);
        const mr = unitMap.get(k);
        return mRowNum && mr ? { matrixRow: mRowNum, label: mr.shortLabel, cls: mr.className } : null;
      })
      .filter((x): x is { matrixRow: number; label: string; cls: string } => x !== null)
      .sort((a, b) => (classOrder.get(a.cls) ?? 999) - (classOrder.get(b.cls) ?? 999) || a.label.localeCompare(b.label, 'vi'));

    const qMat = q(SHEET_NAMES.MATRIX);
    const list19Formula = buildCompactWeekAssignmentFormula(`$B$${rIdx}`, candRows, 'F', qMat);
    const list28Formula = buildCompactWeekAssignmentFormula(`$B$${rIdx}`, candRows, 'G', qMat);

    const row = wsHk2.getRow(rIdx);
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = t.name;
    row.getCell(3).value = CAMPUS_LABELS[t.campus || ''] || t.campus || '';
    row.getCell(4).value = deptNameById.get(t.departmentId || '') || '';
    row.getCell(5).value = hrClasses;
    // W19 periods = col H in Sheet 6; W28 periods = col Q in Sheet 6 (19 + 9 = 28 -> col index 8 + 9 = 17 = Q)
    row.getCell(6).value = {
      formula: `SUMIFS(${qMat}!$H$${MATRIX_START_ROW}:$H$${MATRIX_END_ROW},${qMat}!$F$${MATRIX_START_ROW}:$F$${MATRIX_END_ROW},B${rIdx})`,
    };
    row.getCell(7).value = {
      formula: `COUNTIF(${qMat}!$F$${MATRIX_START_ROW}:$F$${MATRIX_END_ROW},B${rIdx})`,
    };
    row.getCell(8).value = { formula: list19Formula };
    row.getCell(9).value = {
      formula: `SUMIFS(${qMat}!$Q$${MATRIX_START_ROW}:$Q$${MATRIX_END_ROW},${qMat}!$G$${MATRIX_START_ROW}:$G$${MATRIX_END_ROW},B${rIdx})`,
    };
    row.getCell(10).value = { formula: list28Formula };

    const maternityNote =
      t.id === 'tch-av-1' ? ' & " (Nghỉ hộ sản từ T30)"' : '';
    row.getCell(11).value = {
      formula: `IF(AND(H${rIdx}=J${rIdx},F${rIdx}=I${rIdx}),"Ổn định suốt HK2",IF(I${rIdx}>F${rIdx},"Tăng "&(I${rIdx}-F${rIdx})&"t/w",IF(I${rIdx}<F${rIdx},"Giảm "&(F${rIdx}-I${rIdx})&"t/w","Đổi lớp (giữ nguyên tiết)")))${maternityNote}`,
    };

    row.height = 28;
    row.eachCell((cell, col) => {
      cell.font = {
        name: FONT_NAME,
        size: 9.5,
        bold: col === 2 || col === 5 || col === 6 || col === 9,
        color: { argb: col === 5 && hrClasses ? COLORS.INDIGO : COLORS.TEXT },
      };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_ALT } };
      }
      if (col === 1 || col === 5 || col === 6 || col === 7 || col === 9) {
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      }
    });
  });

  wsHk2.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: HK2_END_ROW, column: 11 },
  };
  wsHk2.columns = [
    { width: 6 },
    { width: 25 },
    { width: 14 },
    { width: 21 },
    { width: 11 },
    { width: 10 },
    { width: 10 },
    { width: 44 },
    { width: 10 },
    { width: 44 },
    { width: 24 },
  ];

  // =========================================================================
  // SHEET 1: DASHBOARD & HƯỚNG DẪN
  // =========================================================================
  wsDash.mergeCells('A1:H1');
  wsDash.getCell('A1').value =
    `BẢNG ĐIỀU KHIỂN PHÂN CÔNG CHUYÊN MÔN TỰ ĐIỀU CHỈNH • NĂM HỌC ${config.academicYear || '2026 - 2027'}`;
  wsDash.getCell('A1').font = { name: FONT_NAME, size: 15, bold: true, color: { argb: COLORS.WHITE } };
  wsDash.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  wsDash.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  wsDash.getRow(1).height = 34;

  wsDash.mergeCells('A2:H2');
  wsDash.getCell('A2').value =
    'Nền gốc: Dự thảo V5.4 (80 dòng điều chuyển, 0/101 GV thừa giờ, chuẩn tên Nguyễn Quốc Tân). Mọi chỉ số bên dưới tự nhảy 100% bằng công thức.';
  wsDash.getCell('A2').font = { name: FONT_NAME, size: 10, italic: true, color: { argb: COLORS.MUTED } };
  wsDash.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_BG } };
  wsDash.getCell('A2').alignment = { vertical: 'middle', horizontal: 'center' };
  wsDash.getRow(2).height = 22;

  wsDash.getRow(3).height = 10;

  // KPI Cards (Rows 4-5)
  const kpis: Array<{ colStart: number; colEnd: number; label: string; formula: string; bg: string; fg: string; fmt?: string }> = [
    { colStart: 1, colEnd: 2, label: 'TỔNG SỐ GIÁO VIÊN', formula: `COUNTA(${q(SHEET_NAMES.SUMMARY)}!B${SUMMARY_START_ROW}:B${SUMMARY_END_ROW})`, bg: COLORS.INDIGO_LIGHT, fg: COLORS.INDIGO, fmt: '0' },
    { colStart: 3, colEnd: 4, label: 'SỐ GV THỪA GIỜ (> 0)', formula: `COUNTIF(${q(SHEET_NAMES.SUMMARY)}!R${SUMMARY_START_ROW}:R${SUMMARY_END_ROW},">0.01")`, bg: COLORS.EMERALD_LIGHT, fg: COLORS.EMERALD, fmt: '0' },
    { colStart: 5, colEnd: 6, label: 'SỐ GV ÂM SÂU (< -12)', formula: `COUNTIF(${q(SHEET_NAMES.SUMMARY)}!R${SUMMARY_START_ROW}:R${SUMMARY_END_ROW},"<-12")`, bg: COLORS.AMBER_LIGHT, fg: COLORS.AMBER, fmt: '0' },
    { colStart: 7, colEnd: 8, label: 'DÒNG ĐIỀU CHUYỂN ĐANG BẬT', formula: `COUNTIF(${q(SHEET_NAMES.TRANSFERS)}!J${TRANSFER_START_ROW}:J${TRANSFER_END_ROW},"CÓ")`, bg: COLORS.INPUT_BG, fg: COLORS.INPUT_TEXT, fmt: '0' },
  ];
  wsDash.getRow(4).height = 22;
  wsDash.getRow(5).height = 36;
  for (const k of kpis) {
    wsDash.mergeCells(4, k.colStart, 4, k.colEnd);
    wsDash.mergeCells(5, k.colStart, 5, k.colEnd);
    const lCell = wsDash.getCell(4, k.colStart);
    const vCell = wsDash.getCell(5, k.colStart);
    lCell.value = k.label;
    lCell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: k.fg } };
    lCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.bg } };
    lCell.alignment = { vertical: 'middle', horizontal: 'center' };
    lCell.border = THIN_BORDER;

    vCell.value = { formula: k.formula };
    vCell.font = { name: FONT_NAME, size: 20, bold: true, color: { argb: k.fg } };
    vCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };
    vCell.alignment = { vertical: 'middle', horizontal: 'center' };
    vCell.numFmt = k.fmt || '0';
    vCell.border = THIN_BORDER;
  }

  wsDash.getRow(6).height = 10;

  // Row 7-12: Summary Metrics Table + Campus Proctoring Status
  wsDash.mergeCells('A7:D7');
  wsDash.getCell('A7').value = 'CHỈ SỐ CÂN BẰNG TOÀN TRƯỜNG (TỰ ĐỘNG)';
  wsDash.getCell('A7').font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.WHITE } };
  wsDash.getCell('A7').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.INDIGO } };
  wsDash.getCell('A7').alignment = { vertical: 'middle', horizontal: 'center' };

  wsDash.mergeCells('E7:H7');
  wsDash.getCell('E7').value = 'KIỂM TRA TRÙNG LỊCH & COI KIỂM TRA';
  wsDash.getCell('E7').font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.WHITE } };
  wsDash.getCell('E7').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.EMERALD } };
  wsDash.getCell('E7').alignment = { vertical: 'middle', horizontal: 'center' };
  wsDash.getRow(7).height = 24;

  const leftMetrics: Array<[string, string, string]> = [
    ['Âm nhiều nhất (MIN)', `MIN(${q(SHEET_NAMES.SUMMARY)}!R${SUMMARY_START_ROW}:R${SUMMARY_END_ROW})`, '+0.##;-0.##;0'],
    ['Dương cao nhất (MAX)', `MAX(${q(SHEET_NAMES.SUMMARY)}!R${SUMMARY_START_ROW}:R${SUMMARY_END_ROW})`, '+0.##;-0.##;0'],
    ['Tổng quỹ Phụ đạo HS12', `SUM(${q(SHEET_NAMES.PROCTORING)}!J${PROCT_START_ROW}:J${PROCT_END_ROW})`, '0.##'],
    ['Tổng tiết giao (dòng "CÓ")', `SUMIFS(${q(SHEET_NAMES.TRANSFERS)}!I${TRANSFER_START_ROW}:I${TRANSFER_END_ROW},${q(SHEET_NAMES.TRANSFERS)}!J${TRANSFER_START_ROW}:J${TRANSFER_END_ROW},"CÓ")`, '0.##'],
  ];
  const rightMetrics: Array<[string, string, string]> = [
    ['Số dòng bị trùng khóa T19/T28', `COUNTIF(${q(SHEET_NAMES.TRANSFERS)}!M${TRANSFER_START_ROW}:M${TRANSFER_END_ROW},"*Trùng*")`, '0'],
    ['Lệch tổng Coi KT THPT ĐBK (CK1)', `${q(SHEET_NAMES.PROCTORING)}!E4`, '+0.##;-0.##;0'],
    ['Lệch tổng Coi KT THCS ĐBK (CK1)', `${q(SHEET_NAMES.PROCTORING)}!E5`, '+0.##;-0.##;0'],
    ['Lệch tổng Coi KT Tân Kiều (CK1)', `${q(SHEET_NAMES.PROCTORING)}!E6`, '+0.##;-0.##;0'],
  ];

  for (let i = 0; i < 4; i++) {
    const rIdx = 8 + i;
    wsDash.getRow(rIdx).height = 22;
    wsDash.mergeCells(rIdx, 1, rIdx, 3);
    wsDash.getCell(rIdx, 1).value = leftMetrics[i][0];
    wsDash.getCell(rIdx, 4).value = { formula: leftMetrics[i][1] };
    wsDash.getCell(rIdx, 4).numFmt = leftMetrics[i][2];

    wsDash.mergeCells(rIdx, 5, rIdx, 7);
    wsDash.getCell(rIdx, 5).value = rightMetrics[i][0];
    wsDash.getCell(rIdx, 8).value = { formula: rightMetrics[i][1] };
    wsDash.getCell(rIdx, 8).numFmt = rightMetrics[i][2];

    for (let c = 1; c <= 8; c++) {
      const cell = wsDash.getCell(rIdx, c);
      cell.font = { name: FONT_NAME, size: 10, bold: c === 4 || c === 8 };
      cell.border = THIN_BORDER;
      if (i % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_ALT } };
      if (c === 4 || c === 8) cell.alignment = { horizontal: 'right', vertical: 'middle' };
      else cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
  }

  wsDash.getRow(12).height = 10;

  // Quick Guide Box
  wsDash.mergeCells('A13:H13');
  wsDash.getCell('A13').value = 'HƯỚNG DẪN TỰ ĐIỀU CHỈNH NHANH (KHÔNG CẦN DÙNG AI)';
  wsDash.getCell('A13').font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.WHITE } };
  wsDash.getCell('A13').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  wsDash.getCell('A13').alignment = { vertical: 'middle', horizontal: 'center' };
  wsDash.getRow(13).height = 24;

  const guideLines = [
    '1. Chỉ sửa các ô nền XANH NHẠT (Dropdown chọn Lớp / Môn / GV giao / GV nhận / Từ tuần / Đến tuần / Áp dụng ở sheet "Điều chuyển", và CK1/GK2/CK2/Phụ đạo HS12 ở sheet "Coi KT & Phụ đạo HS12").',
    '2. Đổi trạng thái "CÓ" ↔ "KHÔNG" ở cột Áp dụng (sheet "Điều chuyển") để bật/tắt ngay bất kỳ dòng nào. Cuối bảng có sẵn 14 dòng gợi ý cho 7 ý kiến mới (mặc định "KHÔNG").',
    '3. Khi bật dòng gợi ý thay thế dòng cũ (có ghi số dòng # cần tắt), nhớ chuyển dòng cũ sang "KHÔNG" — cột "Kiểm tra trùng" sẽ báo ĐỎ nếu còn trùng T19 hoặc T28.',
    '4. Sheet "Phân công giảng dạy HK2" chốt sẵn Lớp CN + danh sách môn–lớp & tiết/tuần ở Tuần 19 & Tuần 28 cho cả 101 GV, định dạng sẵn A4 ngang để lọc & in ngay.',
    '5. Xem cách thao tác chi tiết từng bước (đổi người, đổi lớp, tăng phụ đạo HS12, cân coi KT...) ngay tại sheet đầu tiên "Hướng dẫn sử dụng".',
  ];
  guideLines.forEach((line, i) => {
    const rIdx = 14 + i;
    wsDash.mergeCells(rIdx, 1, rIdx, 8);
    const cell = wsDash.getCell(rIdx, 1);
    cell.value = line;
    cell.font = { name: FONT_NAME, size: 9.5, color: { argb: COLORS.TEXT } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_BG } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = THIN_BORDER;
    wsDash.getRow(rIdx).height = 22;
  });

  wsDash.getRow(19).height = 10;

  // Cô Thơ explanation note box
  wsDash.mergeCells('A20:H20');
  wsDash.getCell('A20').value = 'GHI CHÚ GIẢI THÍCH SỐ LIỆU CHO CÔ PHAN THỊ NGỌC THƠ (HÓA 11CB1: T28 vs T19)';
  wsDash.getCell('A20').font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.AMBER } };
  wsDash.getCell('A20').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.AMBER_LIGHT } };
  wsDash.getCell('A20').alignment = { vertical: 'middle', horizontal: 'center' };
  wsDash.getCell('A20').border = THIN_BORDER;
  wsDash.getRow(20).height = 24;

  wsDash.mergeCells('A21:H22');
  const thoCell = wsDash.getCell('A21');
  thoCell.value =
    '• Theo V5.4 (dòng #27 đang đặt Hóa 11CB1 từ Tuần 28 = 24t): cô Thơ đạt -0,8t (gồm Phụ đạo HS12 = 11t, BDHSG = 60t, GK1 = 4,2t), cô Kiều đạt -5,0t.\n' +
    '• Để tự kiểm chứng: sang Sheet 4, sửa ô "Từ tuần" của dòng #27 từ 28 thành 19 → số tiết tự nhảy lên 51t (+27t), cô Thơ tụt xuống -27,8t và cô Kiều báo ĐỎ +22,0t (thừa giờ). Các bản cũ cô Thơ thấy gần bằng nhau là do khi đó đổi kèm cả Phụ đạo HS12 và coi KT.';
  thoCell.font = { name: FONT_NAME, size: 9.5, color: { argb: COLORS.TEXT } };
  thoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
  thoCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  thoCell.border = THIN_BORDER;
  wsDash.getRow(21).height = 26;
  wsDash.getRow(22).height = 26;

  wsDash.columns = [
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 14 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 14 },
  ];

  // =========================================================================
  // SHEET 1 (TAB ĐẦU TIÊN): HƯỚNG DẪN SỬ DỤNG CHI TIẾT CHO NGƯỜI MỚI
  // =========================================================================
  const setBanner = (rowNum: number, title: string, bg: string, fg = COLORS.WHITE, height = 26) => {
    wsGuide.mergeCells(rowNum, 1, rowNum, 7);
    const cell = wsGuide.getCell(rowNum, 1);
    cell.value = title;
    cell.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: fg } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    for (let c = 1; c <= 7; c++) {
      wsGuide.getCell(rowNum, c).border = THIN_BORDER;
    }
    wsGuide.getRow(rowNum).height = height;
  };

  wsGuide.mergeCells('A1:G1');
  const gTitle = wsGuide.getCell('A1');
  gTitle.value = `HƯỚNG DẪN SỬ DỤNG FILE EXCEL TỰ ĐIỀU CHỈNH PHÂN CÔNG CHUYÊN MÔN • NĂM HỌC ${config.academicYear || '2026 - 2027'}`;
  gTitle.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: COLORS.WHITE } };
  gTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  gTitle.alignment = { vertical: 'middle', horizontal: 'center' };
  wsGuide.getRow(1).height = 36;

  wsGuide.mergeCells('A2:G2');
  const gSub = wsGuide.getCell('A2');
  gSub.value =
    '⭐ QUY TẮC VÀNG (NHỚ ĐÚNG 1 CÂU LÀ DÙNG ĐƯỢC NGAY): Bạn chỉ cần sửa các ô nền XANH NHẠT ở 2 sheet "Điều chuyển" và "Coi KT & Phụ đạo HS12" — toàn bộ bảng cân đối & bảng chốt HK2 sẽ TỰ TÍNH!';
  gSub.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: 'FF92400E' } };
  gSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.AMBER_LIGHT } };
  gSub.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  for (let c = 1; c <= 7; c++) wsGuide.getCell(2, c).border = THIN_BORDER;
  wsGuide.getRow(2).height = 34;

  wsGuide.getRow(3).height = 10;

  // --- PHẦN 1: BẢN ĐỒ 8 SHEET (ĐỠ RỐI MẮT) ---
  let gr = 4;
  setBanner(gr++, 'PHẦN 1. BẢN ĐỒ CÁC SHEET — BIẾT NGAY SHEET NÀO ĐỂ SỬA, SHEET NÀO ĐỂ XEM', COLORS.INDIGO);
  const mapHeaders = ['STT', 'Tên sheet (ở thanh dưới)', 'Vai trò chính', 'Bạn có sửa không?', 'Dùng để làm gì (nói ngắn gọn)', 'Ghi chú dễ nhớ', 'Màu tab'];
  const mapHeaderRow = wsGuide.getRow(gr++);
  mapHeaderRow.values = mapHeaders;
  mapHeaderRow.height = 24;
  mapHeaderRow.eachCell((cell) => {
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.BLUE_HEADER } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  const sheetMapRows: Array<[string, string, string, string, string, string, string]> = [
    ['1', SHEET_NAMES.GUIDE, 'Sổ tay hướng dẫn', 'KHÔNG sửa', 'Trang bạn đang xem. Tra cứu cách đổi người, đổi lớp, tăng phụ đạo HS12...', 'Mở xem bất cứ lúc nào', 'Vàng cam'],
    ['2', SHEET_NAMES.DASHBOARD, 'Bảng tổng quan', 'KHÔNG sửa', 'Xem nhanh có bao nhiêu GV thừa/âm sâu, có dòng nào bị trùng lịch không, Coi KT có lệch 0 không.', 'Nhìn sau mỗi lần sửa', 'Xanh dương'],
    ['3', SHEET_NAMES.HK2_ASSIGN, 'Bảng chốt gửi tổ / in', 'KHÔNG sửa', 'Chốt từng GV dạy lớp nào, môn nào, bao nhiêu tiết ở Tuần 19 & Tuần 28, kèm lớp chủ nhiệm.', 'Đã căn sẵn khổ A4 ngang (Ctrl+P)', 'Xanh lá'],
    ['4', SHEET_NAMES.SUMMARY, 'Bảng cân đối 101 GV', 'Chỉ sửa cột I (nếu cần)', 'Xem chi tiết Thừa/Thiếu từng GV (cột R), cảnh báo (cột S). Chỉ sửa cột I nếu đổi giảm trừ kiêm nhiệm.', 'Lọc theo Điểm trường / Tổ', 'Tím đậm'],
    ['5', SHEET_NAMES.TRANSFERS, 'CHỖ SỬA CHÍNH #1', 'CÓ — SỬA Ô XANH NHẠT', 'Nơi đổi GV dạy, đổi lớp/môn, đổi Tuần 19↔28, bật/tắt dòng (CÓ/KHÔNG), thêm dòng mới.', 'Sửa xong tự cập nhật hết file', 'Cam'],
    ['6', SHEET_NAMES.PROCTORING, 'CHỖ SỬA CHÍNH #2', 'CÓ — SỬA Ô XANH NHẠT', 'Nơi tăng/giảm tiết Phụ đạo HS12 (cột J) và cân tiết Coi KT CK1/GK2/CK2 (cột F, G, H).', 'Giữ hàng 4–6 cột Lệch = 0', 'Tím sáng'],
    ['7', SHEET_NAMES.MATRIX, 'Dữ liệu số tiết gốc', 'KHÔNG đụng vào', 'Chứa số tiết từng tuần T19–T35 để Excel tự cộng. Chỉ cần xem khi muốn đối chiếu gốc.', 'Đã làm mờ tab cho đỡ rối', 'Xám'],
    ['8', SHEET_NAMES.CATALOG, 'Danh sách Dropdown', 'KHÔNG đụng vào', 'Nguồn danh sách GV, Lớp, Môn cho ô chọn thả xuống. Đã ẨN sẵn để file gọn hơn.', 'Muốn hiện: chuột phải tab → Unhide', 'Ẩn sẵn'],
  ];
  sheetMapRows.forEach((vals, idx) => {
    const row = wsGuide.getRow(gr++);
    row.values = vals;
    row.height = 30;
    const isEdit = vals[3].startsWith('CÓ');
    for (let c = 1; c <= 7; c++) {
      const cell = row.getCell(c);
      cell.font = {
        name: FONT_NAME,
        size: 9.5,
        bold: c === 2 || (c === 4 && isEdit),
        color: { argb: c === 4 && isEdit ? COLORS.INPUT_TEXT : COLORS.TEXT },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isEdit ? COLORS.INPUT_BG : idx % 2 === 1 ? COLORS.SLATE_ALT : COLORS.WHITE },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 1 || c === 3 || c === 4 || c === 7 ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = THIN_BORDER;
    }
  });

  wsGuide.getRow(gr++).height = 10;

  // --- PHẦN 2: Ý NGHĨA MÀU SẮC ---
  setBanner(gr++, 'PHẦN 2. NHÌN MÀU LÀ BIẾT NGAY — Ý NGHĨA 5 MÀU TRONG FILE', COLORS.NAVY);
  const colorRows: Array<[string, string, string]> = [
    ['NỀN XANH NHẠT', COLORS.INPUT_BG, 'Ô ĐƯỢC PHÉP SỬA — KHÔNG KHÓA (có mũi tên chọn Dropdown hoặc gõ số trực tiếp). Riêng cột N (Ghi chú) ở "Điều chuyển" cũng mở để bạn ghi chú thêm.'],
    ['NỀN VÀNG NHẠT', COLORS.AMBER_LIGHT, '14 dòng gợi ý cho 7 ý kiến mới của GV (cuối bảng "Điều chuyển", hàng 85–98). Đang tắt sẵn ("KHÔNG"). Khi nào muốn áp dụng mới đổi sang "CÓ".'],
    ['NỀN TRẮNG / XÁM', COLORS.SLATE_ALT, 'Ô TỰ ĐỘNG TÍNH — ĐÃ KHÓA BẰNG MẬT KHẨU (68686868@#) để bạn không bao giờ lỡ tay gõ mất công thức!'],
    ['NỀN ĐỎ NHẠT', COLORS.ROSE_LIGHT, 'CẢNH BÁO CẦN XỬ LÝ: GV bị thừa giờ (> 0), dòng bị trùng lớp–môn T19/T28, hoặc tổng Coi KT bị lệch khác 0.'],
    ['NỀN XANH LÁ NHẠT', COLORS.EMERALD_LIGHT, 'ĐẠT CHUẨN / ỔN ĐỊNH: Không thừa giờ (<= 0), không trùng lịch, tổng Coi KT khớp đúng 0.'],
  ];
  colorRows.forEach(([label, bg, desc]) => {
    wsGuide.mergeCells(gr, 1, gr, 2);
    wsGuide.mergeCells(gr, 3, gr, 7);
    const lCell = wsGuide.getCell(gr, 1);
    const dCell = wsGuide.getCell(gr, 3);
    lCell.value = label;
    lCell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.TEXT } };
    lCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    lCell.alignment = { vertical: 'middle', horizontal: 'center' };

    dCell.value = desc;
    dCell.font = { name: FONT_NAME, size: 9.5, color: { argb: COLORS.TEXT } };
    dCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };
    dCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

    for (let c = 1; c <= 7; c++) wsGuide.getCell(gr, c).border = THIN_BORDER;
    wsGuide.getRow(gr).height = 26;
    gr++;
  });

  wsGuide.getRow(gr++).height = 10;

  // --- PHẦN 3: BẢNG TRA CỨU 12 TÌNH HUỐNG CỤ THỂ ---
  setBanner(gr++, 'PHẦN 3. CẨM NANG "MUỐN LÀM GÌ → MỞ SHEET NÀO → SỬA CỘT NÀO?" (12 TÌNH HUỐNG THƯỜNG GẶP)', COLORS.EMERALD);
  const howHeaders = ['TT', 'Bạn muốn điều chỉnh việc gì?', 'Mở sheet nào?', 'Sửa cột nào?', 'Cách làm cụ thể từng bước', 'Ví dụ dễ hiểu', 'Kiểm tra kết quả ở đâu?'];
  const howHeaderRow = wsGuide.getRow(gr++);
  howHeaderRow.values = howHeaders;
  howHeaderRow.height = 28;
  howHeaderRow.eachCell((cell) => {
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  const howRows: Array<[string, string, string, string, string, string, string]> = [
    [
      '1',
      'Đổi GV dạy 1 lớp (từ người A → người B)',
      SHEET_NAMES.TRANSFERS,
      'Cột F\n(GV nhận)',
      '1) Tìm đúng dòng chứa Lớp & Môn cần đổi (có thể bấm bộ lọc hàng 4).\n2) Nhấn vào ô nền xanh nhạt ở cột F ("GV nhận").\n3) Bấm mũi tên nhỏ bên phải ô để chọn tên GV mới.',
      'Chuyển môn Lý 10CB1 từ cô X sang thầy Y → chọn lại tên thầy Y ở cột F.',
      'Sang "Tổng hợp cân đối 101 GV" xem cột R của cả 2 GV tự cộng/trừ.',
    ],
    [
      '2',
      'Bỏ / hủy 1 dòng điều chuyển cũ',
      SHEET_NAMES.TRANSFERS,
      'Cột J\n(Áp dụng)',
      '1) Tìm dòng muốn hủy (không XÓA dòng!).\n2) Ở cột J ("Áp dụng"), bấm mũi tên chọn "KHÔNG".\n(Nếu muốn dùng lại thì đổi ngược về "CÓ".)',
      'Hủy dòng #21 (GDĐP 7A3) → đổi ô J25 từ "CÓ" thành "KHÔNG".',
      'Cột M hết trùng; số tiết tự hoàn trả về GV gốc ở "Tổng hợp cân đối 101 GV".',
    ],
    [
      '3',
      'Đổi chéo 2 lớp giữa 2 GV (A ↔ B)',
      SHEET_NAMES.TRANSFERS,
      'Cột E, F\nhoặc Cột J',
      '• Nếu đã có sẵn 2 dòng: đổi chéo tên ở cột F của 2 dòng đó.\n• Nếu thuộc 7 ý kiến mới: tắt các dòng cũ ("KHÔNG") rồi bật các dòng vàng nhạt tương ứng ("CÓ").\n• Nếu mới hoàn toàn: thêm 2 dòng trống cuối bảng (xem mục 5).',
      'Cao Toàn ↔ Hiền (10CB3 ↔ 10CB4): tắt #28, #29 → bật #89, #90 (vàng nhạt).',
      'Cột R của 2 GV không đổi (0,0t) nếu 2 lớp bằng số tiết.',
    ],
    [
      '4',
      'Đổi từ lớp này sang lớp khác hoặc đổi môn khác',
      SHEET_NAMES.TRANSFERS,
      'Cột C (Lớp)\nCột D (Môn)',
      '1) Nhấn vào ô nền xanh nhạt cột C để chọn lại Lớp.\n2) Nhấn vào ô nền xanh nhạt cột D để chọn lại Môn học.\n3) Kiểm tra lại cột E (GV giao) phải đúng là người đang dạy lớp–môn đó trên TKB gốc.',
      'Đổi từ 8A9 sang 8A8 → chọn 8A8 ở cột C. Lưu ý chọn đúng tên môn có trong Dropdown.',
      'Nhìn cột I ("Số tiết"): nếu hiện đúng số tiết > 0 là khớp chuẩn TKB!',
    ],
    [
      '5',
      'Thêm 1 dòng điều chuyển MỚI hoàn toàn',
      SHEET_NAMES.TRANSFERS,
      'Các cột\nC → D → E → F → G → H → J',
      '1) Kéo xuống dưới cùng bảng (từ dòng #95 đến #154, tức hàng Excel 99–158 — đã chừa sẵn 60 dòng trống có công thức!).\n2) Chọn lần lượt bằng Dropdown: Lớp (C) → Môn (D) → GV giao (E) → GV nhận (F) → Từ tuần (G) → Đến tuần (H).\n3) Đổi cột J sang "CÓ".',
      'Thêm dòng #95 chuyển Tin học 6A1 từ T28–T35: điền C99..H99 rồi chọn J99 = "CÓ".',
      'KHÔNG gõ vào cột I, K, L, M — máy tự tính & tự kiểm tra trùng.',
    ],
    [
      '6',
      'Thay đổi tuần bắt đầu / kết thúc (VD: T28 ↔ T19)',
      SHEET_NAMES.TRANSFERS,
      'Cột G (Từ tuần)\nCột H (Đến tuần)',
      '1) Tìm dòng cần đổi giai đoạn.\n2) Nhập lại số tuần bắt đầu ở cột G (từ 19 đến 35) và kết thúc ở cột H (từ 19 đến 35).\n(Luôn đảm bảo Từ tuần ≤ Đến tuần.)',
      'Cô Thơ (dòng #27, hàng Excel 31): đổi G31 từ 28 → 19. Số tiết tự nhảy 24 → 51.',
      'Xem biến động ngay tại cột R ở "Tổng hợp cân đối 101 GV" & cột H/J ở "Phân công giảng dạy HK2".',
    ],
    [
      '7',
      'Bật thử 14 dòng gợi ý (7 ý kiến GV mới)',
      SHEET_NAMES.TRANSFERS,
      'Cột J\n(hàng 85–98)',
      '1) Kéo xuống các dòng NỀN VÀNG NHẠT (#81–#94, hàng Excel 85–98).\n2) Đọc cột N ("Ghi chú") — có ghi rõ số dòng cũ # cần chuyển sang "KHÔNG".\n3) Tắt dòng cũ trước → bật dòng gợi ý sang "CÓ" sau.',
      'Ý kiến 6 (cô Phượng về 8A8): tắt #40–#43 → bật 4 dòng #91–#94.',
      'Cột M ở mọi dòng đều phải báo "OK" (không báo đỏ "⚠ Trùng").',
    ],
    [
      '8',
      'Tăng / giảm tiết Phụ đạo HS12',
      SHEET_NAMES.PROCTORING,
      'Cột J\n(Phụ đạo HS12)',
      '1) Mở sheet "Coi KT & Phụ đạo HS12", tìm tên GV cần điều chỉnh (lọc theo Điểm trường/Tổ ở hàng 8 nếu cần).\n2) Gõ thẳng số tiết mới vào ô nền xanh nhạt ở cột J.\n(Muốn tăng 4t thì lấy số cũ + 4; muốn giảm 4t thì trừ 4.)',
      'GV đang là 11t, muốn tăng thêm 4t → gõ 15 vào cột J của GV đó.',
      'Tổng quỹ HS12 tự nhảy ở "Dashboard & Hướng dẫn" (ô D10) và cân đối GV tự cập nhật.',
    ],
    [
      '9',
      'Điều chỉnh tiết Coi KT (CK1 / GK2 / CK2)',
      SHEET_NAMES.PROCTORING,
      'Cột F (CK1)\nCột G (GK2)\nCột H (CK2)',
      '1) Khi bớt 1 GV bao nhiêu tiết coi KT thì phải cộng bù bấy nhiêu tiết cho GV khác cùng Điểm trường.\n2) Nhìn bảng kiểm tra ở đầu trang (hàng 4–6): THPT ĐBK = 287,3 | THCS ĐBK = 216,65 | Tân Kiều = 135.',
      'Giảm 2t CK1 của GV A → tăng 2t CK1 của GV B cùng điểm trường để giữ tổng không đổi.',
      'Cột E ("Lệch") ở hàng 4, 5, 6 phải giữ bằng 0 (nền xanh lá).',
    ],
    [
      '10',
      'Sửa tiết Giảm trừ kiêm nhiệm (nếu đổi GVCN/Tổ trưởng)',
      SHEET_NAMES.SUMMARY,
      'Cột I\n(Giảm trừ KN)',
      '1) Mở sheet "Tổng hợp cân đối 101 GV", tìm đúng tên GV.\n2) Chỉ gõ lại số tiết giảm trừ cả năm ở ô nền xanh nhạt cột I (không sửa các cột khác!).',
      'GV thôi kiêm nhiệm giữa kỳ → sửa số tiết giảm trừ tương ứng ở cột I.',
      'Cột R (Thừa/Thiếu) & cột S (Cảnh báo) của GV đó tự tính lại ngay.',
    ],
    [
      '11',
      'Xem ai đang thừa giờ, ai âm sâu sau khi sửa',
      SHEET_NAMES.SUMMARY,
      'Xem cột R & S\n(KHÔNG sửa)',
      '1) Xem nhanh số lượng GV thừa (>0) và âm sâu (<-12) tại "Dashboard & Hướng dẫn".\n2) Sang "Tổng hợp cân đối 101 GV", bấm phễu lọc ở ô S4 → chọn "Thừa giờ" hoặc lọc theo Tổ để xử lý từng người.',
      'Mục tiêu đẹp: 0 GV thừa giờ (>0), cả trường nằm trong khoảng [-15 ; 0].',
      'Cột R nền xanh lá = ổn; nền đỏ = thừa giờ; nền cam = âm sâu.',
    ],
    [
      '12',
      'Chốt danh sách dạy HK2 & in A4 gửi tổ / nhập VietSchool',
      SHEET_NAMES.HK2_ASSIGN,
      'Lọc hàng 4 &\nBấm Ctrl + P',
      '1) Mở sheet "Phân công giảng dạy HK2".\n2) Bấm phễu lọc ở cột Điểm trường hoặc Tổ chuyên môn nếu chỉ muốn in cho 1 tổ.\n3) Bấm Ctrl + P → file đã căn sẵn khổ A4 NGANG, đẹp mắt để in hoặc lưu PDF.',
      'Cột E: Lớp CN | Cột G–H: Tiết & Lớp T19 | Cột I–J: Tiết & Lớp T28.',
      'Tự cập nhật 100% theo mọi thay đổi bạn vừa làm ở "Điều chuyển".',
    ],
  ];

  howRows.forEach((vals, idx) => {
    const row = wsGuide.getRow(gr++);
    row.values = vals;
    row.height = 54;
    for (let c = 1; c <= 7; c++) {
      const cell = row.getCell(c);
      cell.font = {
        name: FONT_NAME,
        size: 9.5,
        bold: c === 1 || c === 2 || c === 4,
        color: { argb: c === 4 ? COLORS.INPUT_TEXT : COLORS.TEXT },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: {
          argb: c === 4 ? COLORS.INPUT_BG : idx % 2 === 1 ? COLORS.SLATE_ALT : COLORS.WHITE,
        },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 1 || c === 3 || c === 4 ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = THIN_BORDER;
    }
  });

  wsGuide.getRow(gr++).height = 10;

  // --- PHẦN 4: 3 VÍ DỤ THỰC HÀNH (LÀM THEO LÀ QUEN NGAY) ---
  setBanner(gr++, 'PHẦN 4. VÍ DỤ THỰC HÀNH NHANH (LÀM THỬ 1 PHÚT LÀ QUEN TAY NGAY)', COLORS.INDIGO);
  const examples: Array<[string, string]> = [
    [
      'Ví dụ A — Kiểm chứng câu hỏi của cô Thơ\n(Hóa 11CB1: T28 vs T19)',
      'Bước 1: Mở sheet "Điều chuyển", tìm dòng #27 (hàng Excel 31 — Hóa học 11CB1, Cô Thơ → Cô Kiều).\nBước 2: Nhấn vào ô G31 (đang là số 28), gõ 19 rồi bấm Enter → cột I tự nhảy từ 24 lên 51 (+27 tiết).\nBước 3: Sang "Tổng hợp cân đối 101 GV" xem cô Thơ tụt từ -0,8 xuống -27,8; cô Kiều từ -5,0 thành +22,0 (BÁO ĐỎ).\n→ Thử xong bấm Ctrl + Z (hoặc đổi G31 về lại 28) để trả nguyên trạng V5.4!',
    ],
    [
      'Ví dụ B — Đổi chéo 10CB3 ↔ 10CB4\n(Thầy Cao Toàn ↔ Cô Hiền)',
      'Bước 1: Mở sheet "Điều chuyển", tìm dòng #28 (hàng 32) và #29 (hàng 33) → đổi cột J ("Áp dụng") sang "KHÔNG".\nBước 2: Kéo xuống vùng nền vàng nhạt dòng #89 (hàng 93) và #90 (hàng 94) → đổi cột J sang "CÓ".\nBước 3: Kiểm tra cột M đều hiện OK (không trùng) và sang "Phân công giảng dạy HK2" thấy 2 thầy cô đã đổi đúng lớp, chênh 0,0t!',
    ],
    [
      'Ví dụ C — Tăng 4 tiết Phụ đạo HS12\nvà kiểm tra lại cân đối',
      'Bước 1: Mở sheet "Coi KT & Phụ đạo HS12", tìm GV cần tăng (VD đang là 11t ở cột J).\nBước 2: Gõ 15 vào ô cột J của GV đó rồi bấm Enter.\nBước 3: Quay lại "Dashboard & Hướng dẫn" thấy Tổng quỹ HS12 tự tăng +4t và cột R ở "Tổng hợp cân đối 101 GV" của GV đó tự cộng +4t.',
    ],
  ];
  examples.forEach(([title, body]) => {
    wsGuide.mergeCells(gr, 1, gr, 2);
    wsGuide.mergeCells(gr, 3, gr, 7);
    const tCell = wsGuide.getCell(gr, 1);
    const bCell = wsGuide.getCell(gr, 3);
    tCell.value = title;
    tCell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.INDIGO } };
    tCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.INDIGO_LIGHT } };
    tCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    bCell.value = body;
    bCell.font = { name: FONT_NAME, size: 9.5, color: { argb: COLORS.TEXT } };
    bCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };
    bCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

    for (let c = 1; c <= 7; c++) wsGuide.getCell(gr, c).border = THIN_BORDER;
    wsGuide.getRow(gr).height = 56;
    gr++;
  });

  wsGuide.getRow(gr++).height = 10;

  // --- PHẦN 5: 4 LƯU Ý AN TOÀN & XỬ LÝ LỖI THƯỜNG GẶP ---
  setBanner(gr++, 'PHẦN 5. LƯU Ý AN TOÀN & CÁCH XỬ LÝ KHI GẶP LỖI THƯỜNG GẶP', 'FFBE123C');
  const tips: Array<[string, string]> = [
    ['1. Đã khóa ô công thức (MK)', `Toàn bộ ô/sheet không được phép sửa đã khóa bằng mật khẩu ${INTERACTIVE_EXCEL_PROTECT_PASSWORD}. Vẫn lọc dữ liệu (Filter) và chọn ô nhập bình thường. Muốn mở khóa: thẻ Review → Unprotect Sheet → nhập mật khẩu.`],
    ['2. Tạo bản sao trước khi thử', 'Trước khi chỉnh lớn, bấm File → Save As lưu thành bản mới (VD: PhanCong_PhuongAn_2.xlsx) để luôn còn bản gốc V5.4 đối chiếu.'],
    ['3. Lỡ gõ nhầm ở ô nhập?', 'Bấm ngay tổ hợp phím Ctrl + Z (Undo) để quay lại. Không xóa cả dòng (Delete Row) — muốn bỏ dòng nào chỉ cần đổi cột J sang "KHÔNG".'],
    ['4. Cột "Số tiết" (cột I) hiện số 0?', 'Kiểm tra 3 điểm: (a) Tên Lớp & Môn học phải chọn từ mũi tên Dropdown (gõ sai dấu sẽ ra 0); (b) Cặp Lớp–Môn đó có thật trong TKB gốc; (c) Từ tuần ≤ Đến tuần.'],
    ['5. Cột "Kiểm tra trùng" báo ĐỎ?', 'Nghĩa là cùng 1 Lớp–Môn đang có 2 dòng cùng bật "CÓ" chồng tuần nhau (T19 hoặc T28). Tìm dòng cũ cùng Lớp–Môn và đổi cột J sang "KHÔNG".'],
    ['6. Không thấy sheet "Danh mục chuẩn"?', 'Đã chủ động ẨN để file đỡ rối. Nếu cần xem lại: chuột phải vào tên bất kỳ sheet nào ở thanh dưới → chọn Unhide (Hiện lại) → chọn "Danh mục chuẩn".'],
  ];
  tips.forEach(([label, desc]) => {
    wsGuide.mergeCells(gr, 1, gr, 2);
    wsGuide.mergeCells(gr, 3, gr, 7);
    const lCell = wsGuide.getCell(gr, 1);
    const dCell = wsGuide.getCell(gr, 3);
    lCell.value = label;
    lCell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.ROSE } };
    lCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.ROSE_LIGHT } };
    lCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };

    dCell.value = desc;
    dCell.font = { name: FONT_NAME, size: 9.5, color: { argb: COLORS.TEXT } };
    dCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF1F2' } };
    dCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

    for (let c = 1; c <= 7; c++) wsGuide.getCell(gr, c).border = THIN_BORDER;
    wsGuide.getRow(gr).height = 31;
    gr++;
  });

  wsGuide.columns = [
    { width: 6 },
    { width: 25 },
    { width: 22 },
    { width: 17 },
    { width: 42 },
    { width: 26 },
    { width: 24 },
  ];

  // =========================================================================
  // PROTECT ALL 8 SHEETS (Password: 68686868@#)
  // Only designated editable input cells have protection.locked = false.
  // =========================================================================
  const baseProtectOptions = {
    selectLockedCells: true,
    selectUnlockedCells: true,
    formatCells: false,
    formatColumns: true,
    formatRows: true,
    insertColumns: false,
    insertRows: false,
    insertHyperlinks: false,
    deleteColumns: false,
    deleteRows: false,
    sort: false,
    pivotTables: false,
  };
  await wsGuide.protect(INTERACTIVE_EXCEL_PROTECT_PASSWORD, { ...baseProtectOptions, autoFilter: false });
  await wsDash.protect(INTERACTIVE_EXCEL_PROTECT_PASSWORD, { ...baseProtectOptions, autoFilter: false });
  await wsHk2.protect(INTERACTIVE_EXCEL_PROTECT_PASSWORD, { ...baseProtectOptions, autoFilter: true });
  await wsSum.protect(INTERACTIVE_EXCEL_PROTECT_PASSWORD, { ...baseProtectOptions, autoFilter: true });
  await wsTrans.protect(INTERACTIVE_EXCEL_PROTECT_PASSWORD, { ...baseProtectOptions, autoFilter: true });
  await wsProct.protect(INTERACTIVE_EXCEL_PROTECT_PASSWORD, { ...baseProtectOptions, autoFilter: true });
  await wsMat.protect(INTERACTIVE_EXCEL_PROTECT_PASSWORD, { ...baseProtectOptions, autoFilter: true });
  await wsCat.protect(INTERACTIVE_EXCEL_PROTECT_PASSWORD, { ...baseProtectOptions, autoFilter: false });

  return wb;
}

/**
 * Tải xuống file Excel (.xlsx) tự điều chỉnh 8 sheet (kèm Hướng dẫn sử dụng ở tab đầu tiên) từ trình duyệt.
 */
export async function exportInteractiveDraftExcel(
  params: InteractiveDraftExcelParams
): Promise<{ teacherCount: number; transferCount: number; matrixCount: number }> {
  const wb = await buildInteractiveDraftWorkbook(params);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const yearSlug = (params.config.academicYear || '2026-2027').replace(/\s+/g, '');
  link.href = url;
  link.download = `Du_Thao_Phan_Cong_Tu_Dieu_Chinh_8_Sheet_${yearSlug}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  const sumWs = wb.getWorksheet(SHEET_NAMES.SUMMARY);
  const matWs = wb.getWorksheet(SHEET_NAMES.MATRIX);
  return {
    teacherCount: sumWs ? Math.max(0, sumWs.rowCount - 4) : params.teachers.length,
    transferCount: BALANCED_DRAFT_TRANSFER_RULES.length,
    matrixCount: matWs ? Math.max(0, matWs.rowCount - 4) : 0,
  };
}

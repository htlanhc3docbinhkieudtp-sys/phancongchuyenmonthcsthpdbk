import ExcelJS from 'exceljs';
import { ClassGroup, SchoolTimetable, Teacher, TimetableSlot } from '../types';
import {
  TeacherActualWorkload,
  getSlotsForWeek,
} from './actualTeachingHoursHelper';
import {
  BALANCED_DRAFT_TRANSFER_RULES,
} from '../data/balancedDraftReassignmentPlan';
import {
  formatPeriodNumber,
  roundPeriods,
} from './examProctoringPeriodsHelper';

export type CampusGroupKey = 'THPTDBK' | 'THCSDBK' | 'THCSTK';

export interface ClassTransferDetail {
  className: string;
  classCampus: CampusGroupKey;
  subjectKey: string;
  subjectLabel: string;
  fromTeacherId: string;
  fromTeacherName: string;
  toTeacherId: string;
  toTeacherName: string;
  startWeek: number;
  endWeek: number;
  slotPeriods: number;
  reason: string;
}

export interface TeacherSideChangeItem {
  className: string;
  subjectLabel: string;
  startWeek: number;
  endWeek: number;
  counterpartyName: string;
  slotPeriods: number;
  reason: string;
}

export interface TeacherDetailedComparisonRow {
  teacherId: string;
  teacherName: string;
  teacherCode: string;
  departmentName: string;
  campusKey: CampusGroupKey;
  campusLabel: string;
  standardPeriods: number;
  reductionPeriods: number;
  duties: string;
  handedOff: TeacherSideChangeItem[];
  received: TeacherSideChangeItem[];
  oldTeaching: number;
  newTeaching: number;
  teachingDelta: number;
  oldBdhsg: number;
  newBdhsg: number;
  oldTn: number;
  newTn: number;
  tnDelta: number;
  oldProctoring4Rounds: number;
  newProctoring4Rounds: number;
  newProctoring3Rounds: number;
  preProctoringBalance: number;
  oldYearBalance: number;
  newYearBalance: number;
  yearDelta: number;
  hasScheduleOrTnChange: boolean;
  isMaternityReserve: boolean;
  statusNote: string;
}

export interface CampusComparisonSummary {
  campusKey: CampusGroupKey;
  campusLabel: string;
  teacherCount: number;
  changedCount: number;
  oldSumBalance: number;
  newSumBalance: number;
  positiveOldCount: number;
  positiveNewCount: number;
  newProctoring3Rounds: number;
  newTnTotal: number;
}

export interface TeacherHk2AssignmentRow {
  teacherId: string;
  teacherName: string;
  teacherCode: string;
  departmentName: string;
  campusKey: CampusGroupKey;
  campusLabel: string;
  homeroomClasses: string;
  w19GroupedText: string;
  w19WeeklyPeriods: number;
  w28GroupedText: string;
  w28WeeklyPeriods: number;
  changesFromW28Text: string;
  hasChangeFromW28: boolean;
  changeStatusLabel: string;
  isMaternityReserve: boolean;
}

export interface SchoolWideComparisonReport {
  generatedAt: number;
  academicYear: string;
  transfers: ClassTransferDetail[];
  allTeachers: TeacherDetailedComparisonRow[];
  changedTeachers: TeacherDetailedComparisonRow[];
  tnTeachers: TeacherDetailedComparisonRow[];
  maternityReserveTeachers: TeacherDetailedComparisonRow[];
  campusSummaries: CampusComparisonSummary[];
  hk2Assignments: TeacherHk2AssignmentRow[];
}

const MATERNITY_RESERVE_TEACHER_IDS = new Set([
  'tch-bgh-1', // Lê Thanh Cường (6A8, 6A9, 8A9 Tiếng Anh = 54t)
  'tch-av-5',  // Ngô Bảo Quốc (6A10 Tiếng Anh = 18t)
  'tch-av-7',  // Nguyễn Thị Vân Anh (8A7 Tiếng Anh = 18t)
]);

function resolveCampusKey(rawCampus: string | undefined, teacherId: string): CampusGroupKey {
  const raw = (rawCampus || '').toUpperCase();
  if (raw.includes('TÂN KIỀU') || raw.includes('TK') || raw === 'THCSTK') return 'THCSTK';
  if (
    raw.includes('THPT') ||
    raw.includes('CHÍNH') ||
    raw === 'THPTDBK' ||
    teacherId === 'tch-bgh-1' ||
    teacherId === 'tch-bgh-2'
  ) {
    return 'THPTDBK';
  }
  return 'THCSDBK';
}

function getCampusDisplayLabel(key: CampusGroupKey): string {
  if (key === 'THPTDBK') return 'Điểm chính (THPT ĐBK)';
  if (key === 'THCSDBK') return 'THCS Đốc Binh Kiều';
  return 'THCS Tân Kiều';
}

function resolveClassCampusKey(className: string): CampusGroupKey {
  const up = (className || '').toUpperCase().trim();
  if (up.startsWith('10') || up.startsWith('11') || up.startsWith('12')) return 'THPTDBK';
  if (/^(6A[7-9]|6A10|7A[7-9]|8A[7-9]|8A10|9A[7-9]|9A10)$/.test(up)) return 'THCSTK';
  return 'THCSDBK';
}

function normalizeSubjectForDiff(slot: TimetableSlot): {
  subjectKey: string;
  subjectLabel: string;
} {
  const sId = (slot.subjectId || '').toLowerCase();
  const sName = (slot.subjectName || '').toLowerCase().trim();

  if (sId === 'sub-ai' || sName.includes('trí tuệ')) {
    return { subjectKey: 'AI', subjectLabel: 'Trí tuệ nhân tạo (AI)' };
  }
  if (sId === 'sub-gddp' || sName.includes('địa phương') || sName.includes('gdđp')) {
    return { subjectKey: 'GDDP', subjectLabel: 'GD Địa phương' };
  }
  if (sId.includes('hdtn') || sName.includes('hđtn') || sName.includes('trải nghiệm')) {
    if (sName.includes('chào cờ')) {
      return { subjectKey: 'HDTN_CC', subjectLabel: 'HĐTNHN (Chào cờ)' };
    }
    if (/^(10|11|12)CB/i.test((slot.className || '').trim())) {
      return { subjectKey: 'HDTN', subjectLabel: 'HĐTNHN' };
    }
    if (sName.includes('quy mô lớp')) {
      return { subjectKey: 'HDTN_QML', subjectLabel: 'HĐTNHN (Quy mô lớp)' };
    }
    if (sName.includes('chuyên đề')) {
      return { subjectKey: 'HDTN_CD', subjectLabel: 'HĐTNHN (Chuyên đề)' };
    }
    return { subjectKey: 'HDTN', subjectLabel: slot.subjectName || 'HĐTNHN' };
  }
  if (
    sId === 'sub-dia' ||
    ((sName === 'địa lí' || sName === 'địa lý') && !sName.includes('lịch sử'))
  ) {
    return { subjectKey: 'DIA', subjectLabel: 'Địa lí' };
  }
  if (sId === 'sub-su' || sName === 'lịch sử') {
    return { subjectKey: 'SU', subjectLabel: 'Lịch sử' };
  }
  if (sId === 'sub-sinh' || sName === 'sinh học') {
    return { subjectKey: 'SINH', subjectLabel: 'Sinh học' };
  }
  if (sId === 'sub-hoa' || sName === 'hóa học') {
    return { subjectKey: 'HOA', subjectLabel: 'Hóa học' };
  }
  if (sId === 'sub-van' || sName === 'ngữ văn') {
    return { subjectKey: 'VAN', subjectLabel: 'Ngữ văn' };
  }
  if (sId === 'sub-toan' || sName === 'toán học' || sName === 'toán') {
    return { subjectKey: 'TOAN', subjectLabel: 'Toán học' };
  }
  if (sId === 'sub-anh' || sName === 'tiếng anh') {
    return { subjectKey: 'ANH', subjectLabel: 'Tiếng Anh' };
  }
  if (sId === 'sub-khtn-cs' || sName === 'khoa học tự nhiên') {
    return { subjectKey: 'KHTN', subjectLabel: 'Khoa học tự nhiên' };
  }
  if (sId === 'sub-gdtc' || sName === 'giáo dục thể chất' || sName === 'gdtc') {
    return { subjectKey: 'GDTC', subjectLabel: 'Giáo dục thể chất' };
  }
  return {
    subjectKey: sId || sName || 'OTHER',
    subjectLabel: slot.subjectName || slot.subjectId || 'Môn khác',
  };
}

function buildTeacherStatusNote(
  teacherId: string,
  row: {
    handedOff: TeacherSideChangeItem[];
    received: TeacherSideChangeItem[];
    oldTn: number;
    newTn: number;
    newYearBalance: number;
  }
): string {
  const notes: string[] = [];
  if (teacherId === 'tch-bgh-1') {
    notes.push('Dạy thay nghỉ hộ sản Cô Lê Thị Ngọc Tuyền từ Tuần 30 (6A8, 6A9, 8A9 Tiếng Anh = 54t)');
  } else if (teacherId === 'tch-av-5') {
    notes.push('Dạy thay nghỉ hộ sản Cô Lê Thị Ngọc Tuyền từ Tuần 30 (6A10 Tiếng Anh = 18t)');
  } else if (teacherId === 'tch-av-7') {
    notes.push('Dạy thay nghỉ hộ sản Cô Lê Thị Ngọc Tuyền từ Tuần 30 (8A7 Tiếng Anh = 18t)');
  } else if (teacherId === 'tch-av-16') {
    notes.push('Dạy thay nghỉ hộ sản Cô Lê Thị Ngọc Tuyền tuần 30 (6A9 AI = 1t)');
  }
  if (teacherId === 'tch-khtn-5' && row.newTn === 0) {
    notes.push('Rút khỏi Phụ đạo HS12 (24t -> 0t), nhận 11CB1 Sinh từ T28');
  }
  if (teacherId === 'tch-av-2') {
    notes.push('Thôi kiêm nhiệm CNTT từ Tuần 19; nhận 4 lớp AI tại THPT ĐBK (12CB5, 12CB4, 11CB4, 10CB5)');
  }
  if (teacherId === 'tch-bgh-1') {
    notes.push('10 tiết HĐTNHN dưới cờ (Tuần 1, 4, 7, 10, 13, 16, 19, 22, 25, 28)');
  }
  if (teacherId === 'tch-bgh-2') {
    notes.push('23 tiết HĐTNHN dưới cờ (các tuần còn lại T1–T33)');
  }
  if (teacherId === 'tch-td-2') {
    notes.push('1 tiết HĐTNHN dưới cờ (Tuần 34)');
  }
  if (teacherId === 'tch-ls-8') {
    notes.push('1 tiết HĐTNHN dưới cờ (Tuần 35)');
  }
  if (teacherId === 'tch-t-5' && row.received.some((r) => r.className === '12CB3')) {
    notes.push('Nhận phụ tiết 12CB3 HĐTNHN (T19) giúp Thầy Rỡ tập trung Phụ đạo HS12');
  }
  if (['tch-ls-12', 'tch-ls-11', 'tch-ls-10', 'tch-ls-9', 'tch-ls-1', 'tch-ls-13'].includes(teacherId)) {
    notes.push('Bảo đảm đúng chuyên môn Sử–Địa–GDCD tại THCS ĐBK');
  }
  if (row.newTn > row.oldTn) {
    notes.push(`Tăng Phụ đạo HS12 (+${formatPeriodNumber(row.newTn - row.oldTn)}t)`);
  }
  if (notes.length === 0) {
    if (row.newYearBalance === 0) notes.push('Cân bằng chuẩn 0,0t');
    else if (row.newYearBalance < 0 && row.newYearBalance >= -2) notes.push('Sát chuẩn định mức');
    else if (row.newYearBalance > 0) notes.push(`Còn dương +${formatPeriodNumber(row.newYearBalance)}t`);
  }
  return notes.join('; ');
}

function getConciseSubjectLabel(slot: TimetableSlot): string {
  const sId = (slot.subjectId || '').toLowerCase();
  const sName = (slot.subjectName || '').trim();
  const low = sName.toLowerCase();
  const isThpt = /^(10|11|12)CB/i.test((slot.className || '').trim());

  if (sId === 'sub-ai' || low.includes('trí tuệ') || /\bai\b/i.test(sName)) return 'AI';
  if (sId === 'sub-gddp' || low.includes('địa phương') || low.includes('gdđp')) return 'GDĐP';
  if (sId.includes('hdtn') || low.includes('hđtn') || low.includes('trải nghiệm')) {
    if (isThpt) return 'HĐTNHN';
    if (low.includes('quy mô lớp')) return 'HĐTNHN-QML';
    if (low.includes('chuyên đề')) return 'HĐTNHN-CĐ';
    return 'HĐTNHN';
  }
  if (sId === 'sub-gdtc' || low.includes('thể chất') || low === 'gdtc') return 'GDTC';
  if (low.includes('quốc phòng') || low.includes('gdqp')) return 'GDQP';
  if (low.includes('công dân') || low === 'gdcd') return 'GDCD';
  if (low.includes('kt & pl') || low.includes('kt&pl') || low.includes('kinh tế')) return 'KT&PL';
  if (sId === 'sub-khtn-cs' || low === 'khoa học tự nhiên') return 'KHTN';
  if (low.includes('sinh học') && low.includes('khtn')) return 'Sinh (KHTN)';
  if (low.includes('hóa học') && low.includes('khtn')) return 'Hóa (KHTN)';
  if ((low.includes('vật lí') || low.includes('vật lý')) && low.includes('khtn')) return 'Lí (KHTN)';
  if (low.includes('lịch sử và địa')) return 'LS&ĐL';
  if (sId === 'sub-toan' || low === 'toán học' || low === 'toán') return 'Toán';
  if (sId === 'sub-van' || low === 'ngữ văn') return 'Văn';
  if (sId === 'sub-anh' || low === 'tiếng anh') return 'Anh';
  if (sId === 'sub-su' || low === 'lịch sử') return 'Sử';
  if (sId === 'sub-dia' || low === 'địa lí' || low === 'địa lý') return 'Địa';
  if (sId === 'sub-sinh' || low === 'sinh học') return 'Sinh';
  if (sId === 'sub-hoa' || low === 'hóa học') return 'Hóa';
  if (low === 'vật lí' || low === 'vật lý') return 'Lí';
  if (low === 'công nghệ') return 'CN';
  if (low === 'tin học') return 'Tin';
  if (low.includes('mỹ thuật') || low.includes('mĩ thuật')) return 'Mỹ thuật';
  if (low.includes('âm nhạc')) return 'Âm nhạc';
  return sName || slot.subjectId || 'Khác';
}

function isRoutineHomeroomOrFlagSlot(slot: TimetableSlot): boolean {
  const low = (slot.subjectName || '').toLowerCase();
  const id = (slot.subjectId || '').toLowerCase();
  return (
    low.includes('chào cờ') ||
    low.includes('sinh hoạt lớp') ||
    id === 'sub-cc' ||
    id === 'sub-shl' ||
    id === 'sub-hdtn-cc'
  );
}

function groupClassListBySubject(items: Array<{ subject: string; className: string }>): string {
  if (items.length === 0) return '—';
  const bySub = new Map<string, Set<string>>();
  for (const it of items) {
    if (!bySub.has(it.subject)) bySub.set(it.subject, new Set());
    bySub.get(it.subject)!.add(it.className);
  }
  const lines = Array.from(bySub.entries())
    .sort((a, b) => a[0].localeCompare(b[0], 'vi'))
    .map(([sub, clsSet]) => {
      const sorted = Array.from(clsSet).sort((a, b) =>
        a.localeCompare(b, 'vi', { numeric: true })
      );
      return `${sub}: ${sorted.join(', ')}`;
    });
  return lines.join('\n');
}

function shortenSubjectLabelText(subjectLabel: string, className: string): string {
  const s = (subjectLabel || '').trim();
  const isThpt = /^(10|11|12)CB/i.test((className || '').trim());
  if (s === 'Trí tuệ nhân tạo (AI)') return 'AI';
  if (s === 'GD Địa phương' || s === 'Giáo dục địa phương') return 'GDĐP';
  if (s.includes('HĐTNHN')) {
    if (isThpt) return 'HĐTNHN';
    if (s.includes('Quy mô lớp')) return 'HĐTNHN-QML';
    if (s.includes('Chuyên đề')) return 'HĐTNHN-CĐ';
    return 'HĐTNHN';
  }
  if (s === 'Giáo dục thể chất') return 'GDTC';
  if (s === 'Khoa học tự nhiên') return 'KHTN';
  if (s === 'Sinh học (KHTN)') return 'Sinh (KHTN)';
  if (s === 'Hóa học (KHTN)') return 'Hóa (KHTN)';
  if (s === 'Vật lí (KHTN)') return 'Lí (KHTN)';
  if (s === 'Toán học') return 'Toán';
  if (s === 'Ngữ văn') return 'Văn';
  if (s === 'Tiếng Anh') return 'Anh';
  if (s === 'Lịch sử') return 'Sử';
  if (s === 'Địa lí') return 'Địa';
  if (s === 'Sinh học') return 'Sinh';
  if (s === 'Hóa học') return 'Hóa';
  return s;
}

function formatTransferChangeLines(
  items: TeacherSideChangeItem[],
  mode: 'HANDOFF' | 'RECEIVE'
): Map<number, string[]> {
  const byWeek = new Map<number, Map<string, string[]>>();
  for (const it of items) {
    if (it.startWeek < 28) continue;
    const wk = it.startWeek;
    if (!byWeek.has(wk)) byWeek.set(wk, new Map());
    const shortSub = shortenSubjectLabelText(it.subjectLabel, it.className);
    const cpKey = `${shortSub}|${it.counterpartyName}`;
    const m = byWeek.get(wk)!;
    const arr = m.get(cpKey) || [];
    if (!arr.includes(it.className)) arr.push(it.className);
    m.set(cpKey, arr);
  }
  const out = new Map<number, string[]>();
  const prefix = mode === 'HANDOFF' ? '− Giao' : '+ Nhận';
  const prep = mode === 'HANDOFF' ? 'cho' : 'từ';
  byWeek.forEach((m, wk) => {
    const parts: string[] = [];
    Array.from(m.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'vi'))
      .forEach(([cpKey, clsList]) => {
        const [shortSub, cpName] = cpKey.split('|');
        const sortedCls = [...clsList].sort((a, b) =>
          a.localeCompare(b, 'vi', { numeric: true })
        );
        parts.push(`[T${wk}] ${prefix}: ${shortSub} ${sortedCls.join(', ')} (${prep} ${cpName})`);
      });
    out.set(wk, parts);
  });
  return out;
}

export function computeSchoolWideComparisonReport(params: {
  academicYear: string;
  teachers: Teacher[];
  classes?: ClassGroup[];
  baseActualWorkloads: TeacherActualWorkload[];
  draftActualWorkloads: TeacherActualWorkload[];
  weeklyTimetables?: Record<number, SchoolTimetable>;
  fallbackTimetable?: SchoolTimetable;
  draftWeeklyTimetables: Record<number, SchoolTimetable>;
}): SchoolWideComparisonReport {
  const {
    academicYear,
    teachers,
    classes,
    baseActualWorkloads,
    draftActualWorkloads,
    weeklyTimetables,
    fallbackTimetable,
    draftWeeklyTimetables,
  } = params;

  const teacherById = new Map<string, Teacher>(teachers.map((t) => [t.id, t]));
  const baseWMap = new Map<string, TeacherActualWorkload>(
    baseActualWorkloads.map((w) => [w.teacherId, w])
  );
  const draftWMap = new Map<string, TeacherActualWorkload>(
    draftActualWorkloads.map((w) => [w.teacherId, w])
  );

  // Pair slot-level differences across all 35 weeks cleanly per (className, subjectKey)
  interface AggTransferAcc {
    className: string;
    classCampus: CampusGroupKey;
    subjectKey: string;
    subjectLabel: string;
    fromTeacherId: string;
    toTeacherId: string;
    weeks: number[];
    slotPeriods: number;
  }

  const transferMap = new Map<string, AggTransferAcc>();

  for (let w = 1; w <= 35; w++) {
    const officialSlots = getSlotsForWeek(w, weeklyTimetables, fallbackTimetable, {
      teachers,
    });
    const draftSlots = getSlotsForWeek(
      w,
      draftWeeklyTimetables,
      draftWeeklyTimetables[13] || fallbackTimetable,
      { teachers }
    );

    const offBuckets = new Map<string, TimetableSlot[]>();
    const drfBuckets = new Map<string, TimetableSlot[]>();
    const bucketMeta = new Map<
      string,
      { className: string; subjectKey: string; subjectLabel: string }
    >();

    officialSlots.forEach((s) => {
      const cls = (s.className || '').trim();
      const { subjectKey, subjectLabel } = normalizeSubjectForDiff(s);
      const bKey = `${cls}__${subjectKey}`;
      if (!offBuckets.has(bKey)) offBuckets.set(bKey, []);
      offBuckets.get(bKey)!.push(s);
      if (!bucketMeta.has(bKey)) {
        bucketMeta.set(bKey, { className: cls, subjectKey, subjectLabel });
      }
    });

    draftSlots.forEach((s) => {
      const cls = (s.className || '').trim();
      const { subjectKey, subjectLabel } = normalizeSubjectForDiff(s);
      const bKey = `${cls}__${subjectKey}`;
      if (!drfBuckets.has(bKey)) drfBuckets.set(bKey, []);
      drfBuckets.get(bKey)!.push(s);
      if (!bucketMeta.has(bKey)) {
        bucketMeta.set(bKey, { className: cls, subjectKey, subjectLabel });
      }
    });

    const allBucketKeys = new Set([...offBuckets.keys(), ...drfBuckets.keys()]);

    allBucketKeys.forEach((bKey) => {
      const offList = [...(offBuckets.get(bKey) || [])];
      const drfList = [...(drfBuckets.get(bKey) || [])];
      const meta = bucketMeta.get(bKey)!;

      // 1. Cancel out slots with identical teacherId first
      const unmatchedOff: TimetableSlot[] = [];
      const drfMatchedIdx = new Set<number>();

      offList.forEach((oSlot) => {
        const matchIdx = drfList.findIndex(
          (dSlot, idx) => !drfMatchedIdx.has(idx) && dSlot.teacherId === oSlot.teacherId
        );
        if (matchIdx >= 0) {
          drfMatchedIdx.add(matchIdx);
        } else {
          unmatchedOff.push(oSlot);
        }
      });

      const unmatchedDrf = drfList.filter((_, idx) => !drfMatchedIdx.has(idx));
      if (unmatchedOff.length === 0 && unmatchedDrf.length === 0) return;

      const pairCount = Math.max(unmatchedOff.length, unmatchedDrf.length);
      for (let i = 0; i < pairCount; i++) {
        const oSlot = unmatchedOff[i];
        const dSlot = unmatchedDrf[i];
        const fromId = oSlot?.teacherId || '__NEW__';
        const toId = dSlot?.teacherId || '__REMOVED__';
        if (fromId === toId) continue;

        const tKey = `${meta.className}__${meta.subjectKey}__${fromId}__${toId}`;
        let acc = transferMap.get(tKey);
        if (!acc) {
          acc = {
            className: meta.className,
            classCampus: resolveClassCampusKey(meta.className),
            subjectKey: meta.subjectKey,
            subjectLabel: meta.subjectLabel,
            fromTeacherId: fromId,
            toTeacherId: toId,
            weeks: [],
            slotPeriods: 0,
          };
          transferMap.set(tKey, acc);
        }
        acc.weeks.push(w);
        acc.slotPeriods += 1;
      }
    });
  }

  const transfers: ClassTransferDetail[] = Array.from(transferMap.values()).map((acc) => {
    const startWeek = Math.min(...acc.weeks);
    const endWeek = Math.max(...acc.weeks);
    const fromTeacherName =
      acc.fromTeacherId === '__NEW__'
        ? '— (Môn mới thêm)'
        : teacherById.get(acc.fromTeacherId)?.name || acc.fromTeacherId;
    const toTeacherName =
      acc.toTeacherId === '__REMOVED__'
        ? '— (Ngưng giảng dạy)'
        : teacherById.get(acc.toTeacherId)?.name || acc.toTeacherId;

    const matchedRule = BALANCED_DRAFT_TRANSFER_RULES.find(
      (r) =>
        r.className === acc.className &&
        (r.subjectKind === acc.subjectKey ||
          (acc.subjectKey === 'HDTN' &&
            (r.subjectKind === 'HDTN_CD' || r.subjectKind === 'HDTN_QML'))) &&
        (r.fromTeacherId === acc.fromTeacherId ||
          (r.altFromTeacherIds?.includes(acc.fromTeacherId) ?? false)) &&
        r.toTeacherId === acc.toTeacherId
    );

    const reason =
      matchedRule?.reason ||
      (acc.subjectKey === 'AI'
        ? `Chuyển phân công môn AI (T19–T30: ${acc.slotPeriods}t)`
        : `Điều chỉnh từ Tuần ${startWeek} (${fromTeacherName} -> ${toTeacherName})`);

    return {
      className: acc.className,
      classCampus: acc.classCampus,
      subjectKey: acc.subjectKey,
      subjectLabel: acc.subjectLabel,
      fromTeacherId: acc.fromTeacherId,
      fromTeacherName,
      toTeacherId: acc.toTeacherId,
      toTeacherName,
      startWeek: matchedRule?.startWeek ?? startWeek,
      endWeek,
      slotPeriods: acc.slotPeriods,
      reason,
    };
  });

  // Sort transfers chronologically by milestone week, then campus, class, subject
  const campusOrder: Record<CampusGroupKey, number> = {
    THPTDBK: 1,
    THCSDBK: 2,
    THCSTK: 3,
  };
  transfers.sort(
    (a, b) =>
      a.startWeek - b.startWeek ||
      campusOrder[a.classCampus] - campusOrder[b.classCampus] ||
      a.className.localeCompare(b.className, 'vi') ||
      a.subjectLabel.localeCompare(b.subjectLabel, 'vi')
  );

  // Build per-teacher maps
  const handedOffByTeacher = new Map<string, TeacherSideChangeItem[]>();
  const receivedByTeacher = new Map<string, TeacherSideChangeItem[]>();

  transfers.forEach((tr) => {
    if (tr.fromTeacherId !== '__NEW__') {
      if (!handedOffByTeacher.has(tr.fromTeacherId)) {
        handedOffByTeacher.set(tr.fromTeacherId, []);
      }
      handedOffByTeacher.get(tr.fromTeacherId)!.push({
        className: tr.className,
        subjectLabel: tr.subjectLabel,
        startWeek: tr.startWeek,
        endWeek: tr.endWeek,
        counterpartyName: tr.toTeacherName,
        slotPeriods: tr.slotPeriods,
        reason: tr.reason,
      });
    }
    if (tr.toTeacherId !== '__REMOVED__') {
      if (!receivedByTeacher.has(tr.toTeacherId)) {
        receivedByTeacher.set(tr.toTeacherId, []);
      }
      receivedByTeacher.get(tr.toTeacherId)!.push({
        className: tr.className,
        subjectLabel: tr.subjectLabel,
        startWeek: tr.startWeek,
        endWeek: tr.endWeek,
        counterpartyName: tr.fromTeacherName,
        slotPeriods: tr.slotPeriods,
        reason: tr.reason,
      });
    }
  });

  const allTeachers: TeacherDetailedComparisonRow[] = teachers.map((t) => {
    const bW = baseWMap.get(t.id);
    const dW = draftWMap.get(t.id);
    const campusKey = resolveCampusKey(t.campus, t.id);

    const oldTeaching = roundPeriods(bW?.semesterTotalTeaching ?? 0);
    const newTeaching = roundPeriods(dW?.semesterTotalTeaching ?? 0);
    const teachingDelta = roundPeriods(newTeaching - oldTeaching);

    const oldBdhsg = roundPeriods(bW?.examProctoring.bdhsg ?? 0);
    const newBdhsg = roundPeriods(dW?.examProctoring.bdhsg ?? 0);
    const oldTn = roundPeriods(bW?.examProctoring.tn ?? 0);
    const newTn = roundPeriods(dW?.examProctoring.tn ?? 0);
    const tnDelta = roundPeriods(newTn - oldTn);

    const oldProctoring4Rounds = roundPeriods(
      (bW?.examProctoring.gk1 ?? 0) +
        (bW?.examProctoring.ck1 ?? 0) +
        (bW?.examProctoring.gk2 ?? 0) +
        (bW?.examProctoring.ck2 ?? 0)
    );
    const newProctoring3Rounds = roundPeriods(
      (dW?.examProctoring.ck1 ?? 0) +
        (dW?.examProctoring.gk2 ?? 0) +
        (dW?.examProctoring.ck2 ?? 0)
    );
    const newProctoring4Rounds = roundPeriods(
      (dW?.examProctoring.gk1 ?? 0) + newProctoring3Rounds
    );

    const oldYearBalance = roundPeriods(bW?.semesterBalance ?? 0);
    const newYearBalance = roundPeriods(dW?.semesterBalance ?? 0);
    const preProctoringBalance = roundPeriods(newYearBalance - newProctoring3Rounds);
    const yearDelta = roundPeriods(newYearBalance - oldYearBalance);

    const handedOff = handedOffByTeacher.get(t.id) || [];
    const received = receivedByTeacher.get(t.id) || [];
    const isMaternityReserve = MATERNITY_RESERVE_TEACHER_IDS.has(t.id);

    const hasScheduleOrTnChange =
      handedOff.length > 0 ||
      received.length > 0 ||
      Math.abs(teachingDelta) > 0.01 ||
      Math.abs(tnDelta) > 0.01 ||
      isMaternityReserve;

    const statusNote = buildTeacherStatusNote(t.id, {
      handedOff,
      received,
      oldTn,
      newTn,
      newYearBalance,
    });

    return {
      teacherId: t.id,
      teacherName: t.name,
      teacherCode: t.code,
      departmentName: dW?.departmentName || bW?.departmentName || '',
      campusKey,
      campusLabel: getCampusDisplayLabel(campusKey),
      standardPeriods: roundPeriods(dW?.semesterRequiredPeriods ?? 0),
      reductionPeriods: roundPeriods(dW?.semesterReductionPeriods ?? 0),
      duties: dW?.duties || bW?.duties || '',
      handedOff,
      received,
      oldTeaching,
      newTeaching,
      teachingDelta,
      oldBdhsg,
      newBdhsg,
      oldTn,
      newTn,
      tnDelta,
      oldProctoring4Rounds,
      newProctoring4Rounds,
      newProctoring3Rounds,
      preProctoringBalance,
      oldYearBalance,
      newYearBalance,
      yearDelta,
      hasScheduleOrTnChange,
      isMaternityReserve,
      statusNote,
    };
  });

  // Sort teachers cleanly by campus order then name
  allTeachers.sort(
    (a, b) =>
      campusOrder[a.campusKey] - campusOrder[b.campusKey] ||
      a.departmentName.localeCompare(b.departmentName, 'vi') ||
      a.teacherName.localeCompare(b.teacherName, 'vi')
  );

  const changedTeachers = allTeachers.filter((t) => t.hasScheduleOrTnChange);
  const tnTeachers = allTeachers
    .filter((t) => t.oldTn > 0 || t.newTn > 0)
    .sort((a, b) => b.newTn - a.newTn || a.teacherName.localeCompare(b.teacherName, 'vi'));
  const maternityReserveTeachers = allTeachers.filter((t) => t.isMaternityReserve);

  const campusSummaries: CampusComparisonSummary[] = (
    ['THPTDBK', 'THCSDBK', 'THCSTK'] as CampusGroupKey[]
  ).map((cKey) => {
    const list = allTeachers.filter((t) => t.campusKey === cKey);
    return {
      campusKey: cKey,
      campusLabel: getCampusDisplayLabel(cKey),
      teacherCount: list.length,
      changedCount: list.filter((t) => t.hasScheduleOrTnChange).length,
      oldSumBalance: roundPeriods(list.reduce((s, t) => s + t.oldYearBalance, 0)),
      newSumBalance: roundPeriods(list.reduce((s, t) => s + t.newYearBalance, 0)),
      positiveOldCount: list.filter((t) => t.oldYearBalance > 0).length,
      positiveNewCount: list.filter((t) => t.newYearBalance > 0).length,
      newProctoring3Rounds: roundPeriods(list.reduce((s, t) => s + t.newProctoring3Rounds, 0)),
      newTnTotal: roundPeriods(list.reduce((s, t) => s + t.newTn, 0)),
    };
  });

  // Build HK2 teaching & homeroom summary rows (T19 vs T28, using real transfers >= T28)
  const draftSlotsByWeek: Record<number, TimetableSlot[]> = {};
  for (const w of [19, 28, 30]) {
    draftSlotsByWeek[w] = getSlotsForWeek(
      w,
      draftWeeklyTimetables,
      draftWeeklyTimetables[13] || fallbackTimetable,
      { teachers }
    );
  }

  const homeroomByTeacher = new Map<string, Set<string>>();
  if (classes && classes.length > 0) {
    classes.forEach((c) => {
      if (c.homeroomTeacherId) {
        if (!homeroomByTeacher.has(c.homeroomTeacherId)) {
          homeroomByTeacher.set(c.homeroomTeacherId, new Set());
        }
        homeroomByTeacher.get(c.homeroomTeacherId)!.add(c.name);
      }
    });
  }
  if (homeroomByTeacher.size === 0) {
    draftSlotsByWeek[19].forEach((s) => {
      if ((s.subjectName || '').toLowerCase().includes('sinh hoạt lớp') && s.teacherId) {
        if (!homeroomByTeacher.has(s.teacherId)) {
          homeroomByTeacher.set(s.teacherId, new Set());
        }
        homeroomByTeacher.get(s.teacherId)!.add((s.className || '').trim());
      }
    });
  }

  const buildTeacherWeekInfo = (weekNum: number, teacherId: string) => {
    const slots = draftSlotsByWeek[weekNum].filter((s) => s.teacherId === teacherId);
    const map = new Map<string, { subject: string; className: string }>();
    slots.forEach((s) => {
      if (isRoutineHomeroomOrFlagSlot(s)) return;
      const cls = (s.className || '').trim();
      if (!cls) return;
      const subject = getConciseSubjectLabel(s);
      map.set(`${subject}|${cls}`, { subject, className: cls });
    });
    return { totalPeriods: slots.length, map };
  };

  const hk2Assignments: TeacherHk2AssignmentRow[] = allTeachers.map((t) => {
    const info19 = buildTeacherWeekInfo(19, t.teacherId);
    const info28 = buildTeacherWeekInfo(28, t.teacherId);
    const info30 = buildTeacherWeekInfo(30, t.teacherId);

    const handedMap = formatTransferChangeLines(t.handedOff, 'HANDOFF');
    const receivedMap = formatTransferChangeLines(t.received, 'RECEIVE');
    const milestoneWeeks = Array.from(
      new Set([...handedMap.keys(), ...receivedMap.keys()])
    ).sort((a, b) => a - b);

    const changeLines: string[] = [];
    const changedMilestones: string[] = [];
    const isTuyenLeave = t.teacherId === 'tch-av-1' && info30.totalPeriods === 0;

    if (isTuyenLeave) {
      for (const wk of milestoneWeeks) {
        if (wk === 30) continue;
        changedMilestones.push(`T${wk}`);
        changeLines.push(...(handedMap.get(wk) || []), ...(receivedMap.get(wk) || []));
      }
      changedMilestones.push('T30');
      const leaveItems = handedMap.get(30) || [];
      changeLines.push('[T30] Nghỉ hộ sản (T30–T35)');
      if (leaveItems.length > 0) changeLines.push(...leaveItems);
    } else {
      for (const wk of milestoneWeeks) {
        changedMilestones.push(`T${wk}`);
        changeLines.push(...(handedMap.get(wk) || []), ...(receivedMap.get(wk) || []));
      }
    }

    const hrSet = homeroomByTeacher.get(t.teacherId);
    const homeroomClasses = hrSet
      ? Array.from(hrSet)
          .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))
          .join(', ')
      : '—';

    let changeStatusLabel = 'Giữ nguyên';
    if (isTuyenLeave) {
      changeStatusLabel = changedMilestones.includes('T28')
        ? 'Đổi T28 & Hộ sản T30'
        : 'Nghỉ hộ sản T30';
    } else if (changedMilestones.length > 0) {
      changeStatusLabel = `Đổi từ ${changedMilestones.join(' & ')}`;
    }

    return {
      teacherId: t.teacherId,
      teacherName: t.teacherName,
      teacherCode: t.teacherCode,
      departmentName: t.departmentName,
      campusKey: t.campusKey,
      campusLabel: t.campusLabel,
      homeroomClasses,
      w19GroupedText: groupClassListBySubject(Array.from(info19.map.values())),
      w19WeeklyPeriods: info19.totalPeriods,
      w28GroupedText: groupClassListBySubject(Array.from(info28.map.values())),
      w28WeeklyPeriods: info28.totalPeriods,
      changesFromW28Text: changeLines.length > 0 ? changeLines.join('\n') : 'Không đổi',
      hasChangeFromW28: changeLines.length > 0,
      changeStatusLabel,
      isMaternityReserve: t.isMaternityReserve,
    };
  });

  return {
    generatedAt: Date.now(),
    academicYear,
    transfers,
    allTeachers,
    changedTeachers,
    tnTeachers,
    maternityReserveTeachers,
    campusSummaries,
    hk2Assignments,
  };
}

function formatSigned(val: number): string {
  const r = roundPeriods(val);
  if (r > 0) return `+${formatPeriodNumber(r)}`;
  return formatPeriodNumber(r);
}

function formatSideItems(items: TeacherSideChangeItem[], mode: 'HANDOFF' | 'RECEIVE'): string {
  if (items.length === 0) return '—';
  const arrow = mode === 'HANDOFF' ? '-> giao' : '<- nhận từ';
  return items
    .map(
      (it) =>
        `• [T${it.startWeek}] ${it.className} (${it.subjectLabel}): ${arrow} ${it.counterpartyName} (${it.slotPeriods}t TKB)`
    )
    .join('\n');
}

export function generateZaloWholeSchoolSummaryText(
  report: SchoolWideComparisonReport,
  campusFilter: 'ALL' | CampusGroupKey = 'ALL'
): string {
  const lines: string[] = [];
  const totalT19 = report.transfers.filter((t) => t.startWeek <= 19).length;
  const totalT28 = report.transfers.filter((t) => t.startWeek > 19).length;

  lines.push('THÔNG BÁO CHI TIẾT ĐIỀU CHỈNH PHÂN CÔNG CHUYÊN MÔN HỌC KỲ II');
  lines.push(`Trường THCS và THPT Đốc Binh Kiều • Năm học ${report.academicYear}`);
  lines.push('════════════════════════════════════════');
  lines.push('I. NGUYÊN TẮC & MỐC ÁP DỤNG TOÀN TRƯỜNG:');
  lines.push(`1) Gom gọn đúng 02 ĐỢT: Đợt 1 từ Tuần 19 (${totalT19} mục) và Đợt 2 từ Tuần 28 (${totalT28} mục), không đổi lẻ tẻ giữa các tuần.`);
  lines.push('2) Môn Trí tuệ nhân tạo (AI): Dời lịch giảng dạy sang Tuần 19 – Tuần 30 (12 tuần x 1 tiết/tuần = 12 tiết/lớp; Tuần 15–18 chưa dạy).');
  lines.push('3) Giữ nguyên 35t HĐTNHN (Chào cờ) Điểm chính (Thầy Cường 10t, Thầy Trí 23t, Cô Rạng 1t, Thầy Trường 1t).');
  lines.push('4) Chi tiết thay đổi từng Giáo viên (Lớp bàn giao / Lớp nhận mới / Phụ đạo HS12 / Sau coi KT):');

  const campusesToShow: CampusGroupKey[] =
    campusFilter === 'ALL' ? ['THPTDBK', 'THCSDBK', 'THCSTK'] : [campusFilter];

  campusesToShow.forEach((cKey, idx) => {
    const summary = report.campusSummaries.find((s) => s.campusKey === cKey);
    const list = report.changedTeachers.filter((t) => t.campusKey === cKey);
    lines.push('');
    lines.push(
      `────────────────────────────────────────`
    );
    lines.push(
      `${idx + 1}. ${summary?.campusLabel.toUpperCase()} (${list.length} thầy/cô có điều chỉnh hoặc giữ quỹ dự phòng)`
    );
    lines.push(
      `────────────────────────────────────────`
    );

    list.forEach((t, tIdx) => {
      const parts: string[] = [];
      parts.push(
        `${tIdx + 1}) ${t.teacherName} (${t.departmentName}) — Dạy lớp: ${formatPeriodNumber(t.oldTeaching)}t -> ${formatPeriodNumber(t.newTeaching)}t (${formatSigned(t.teachingDelta)}t)`
      );
      if (t.handedOff.length > 0) {
        t.handedOff.forEach((h) => {
          parts.push(
            `   [-] BÀN GIAO [Tuần ${h.startWeek}]: ${h.className} - ${h.subjectLabel} (${h.slotPeriods}t) -> cho ${h.counterpartyName}`
          );
        });
      }
      if (t.received.length > 0) {
        t.received.forEach((r) => {
          parts.push(
            `   [+] TIẾP NHẬN [Tuần ${r.startWeek}]: ${r.className} - ${r.subjectLabel} (${r.slotPeriods}t) <- từ ${r.counterpartyName}`
          );
        });
      }
      if (t.oldTn !== t.newTn || t.newTn > 0) {
        parts.push(
          `   [PĐ12] Phụ đạo HS12: ${formatPeriodNumber(t.oldTn)}t -> ${formatPeriodNumber(t.newTn)}t (${formatSigned(t.tnDelta)}t)`
        );
      }
      parts.push(
        `   [Chốt năm] Coi KT 3 đợt sau: ${formatPeriodNumber(t.newProctoring3Rounds)}t | Chung cuộc: ${formatSigned(t.newYearBalance)}t${t.statusNote ? ` (${t.statusNote})` : ''}`
      );
      lines.push(parts.join('\n'));
    });
  });

  if (campusFilter === 'ALL' || campusFilter === 'THPTDBK') {
    lines.push('');
    lines.push('════════════════════════════════════════');
    lines.push('II. PHỤ ĐẠO HS12 & DẠY THAY HỘ SẢN TIẾNG ANH:');
    const activeTn = report.tnTeachers.filter((t) => t.newTn > 0);
    const totalNewTn = activeTn.reduce((s, t) => s + t.newTn, 0);
    lines.push(
      `• Tổng quỹ Phụ đạo HS12 mới: ${formatPeriodNumber(totalNewTn)} tiết / ${activeTn.length} GV (khống chế đúng trần 24t/suất, không ai vượt 48t; 0/33 GV THPT thừa giờ).`
    );
    activeTn.forEach((t) => {
      lines.push(
        `  - ${t.teacherName}: ${formatPeriodNumber(t.oldTn)}t -> ${formatPeriodNumber(t.newTn)}t (${formatSigned(t.tnDelta)}t) | Chốt: ${formatSigned(t.newYearBalance)}t`
      );
    });
    if (report.maternityReserveTeachers.length > 0) {
      const reserveTotal = roundPeriods(
        report.maternityReserveTeachers.reduce((s, t) => s + Math.abs(t.newYearBalance), 0)
      );
      lines.push(
        `• Quỹ âm dự phòng GV Tiếng Anh THPT nghỉ hộ sản tháng 4–5/2027 (Tổng ${formatPeriodNumber(reserveTotal)}t):`
      );
      report.maternityReserveTeachers.forEach((t) => {
        lines.push(
          `  - ${t.teacherName}: còn ${formatSigned(t.newYearBalance)}t (sau khi nhận ${formatPeriodNumber(t.newProctoring3Rounds)}t coi KT 3 đợt)`
        );
      });
    }
  }

  lines.push('');
  lines.push('Đề nghị quý Thầy/Cô đối chiếu danh sách trên và file Excel đính kèm; mọi ý kiến phản hồi xin gửi trực tiếp về Ban Giám Hiệu trước khi xếp TKB Tuần 19.');
  return lines.join('\n');
}

const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const headerBorder: Partial<ExcelJS.Borders> = {
  top: { style: 'medium', color: { argb: 'FF1E293B' } },
  left: { style: 'thin', color: { argb: 'FF475569' } },
  bottom: { style: 'medium', color: { argb: 'FF1E293B' } },
  right: { style: 'thin', color: { argb: 'FF475569' } },
};

function estimateWrappedLineCount(text: string, approxCharsPerLine: number): number {
  if (!text || text === '—') return 1;
  return text.split('\n').reduce((acc, line) => {
    return acc + Math.max(1, Math.ceil(line.length / approxCharsPerLine));
  }, 0);
}

async function triggerExcelDownload(wb: ExcelJS.Workbook, fileName: string): Promise<void> {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}

export async function exportSchoolWideComparisonExcel(
  report: SchoolWideComparisonReport
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Trường THCS và THPT Đốc Binh Kiều';
  wb.created = new Date();

  // =========================================================================
  // SHEET 1: THEO TỪNG GIÁO VIÊN (CHÍNH)
  // =========================================================================
  const ws1 = wb.addWorksheet('Theo Từng Giáo Viên', {
    views: [{ state: 'frozen', ySplit: 5 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  ws1.columns = [
    { key: 'stt', width: 6 },
    { key: 'name', width: 24 },
    { key: 'dept', width: 16 },
    { key: 'campus', width: 20 },
    { key: 'handedOff', width: 44 },
    { key: 'received', width: 44 },
    { key: 'oldTeach', width: 11 },
    { key: 'newTeach', width: 11 },
    { key: 'teachDelta', width: 11 },
    { key: 'tnChange', width: 18 },
    { key: 'preProc', width: 12 },
    { key: 'proc3', width: 12 },
    { key: 'oldBal', width: 12 },
    { key: 'newBal', width: 12 },
    { key: 'note', width: 32 },
  ];

  ws1.mergeCells('A1:O1');
  ws1.getCell('A1').value = 'TRƯỜNG THCS VÀ THPT ĐỐC BINH KIỀU — BẢNG ĐỐI CHIẾU PHÂN CÔNG CHUYÊN MÔN TOÀN TRƯỜNG (THEO TỪNG GIÁO VIÊN)';
  ws1.getCell('A1').font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  ws1.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  ws1.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  ws1.getRow(1).height = 28;

  ws1.mergeCells('A2:O2');
  const totalNewTnS1 = roundPeriods(report.tnTeachers.reduce((s, x) => s + x.newTn, 0));
  const activeTnCountS1 = report.tnTeachers.filter((x) => x.newTn > 0).length;
  const surplusCountS1 = report.allTeachers.filter((x) => x.newYearBalance > 0).length;
  ws1.getCell('A2').value = `Năm học ${report.academicYear} • ${report.transfers.length} dòng chuyển giao thực tế | Phụ đạo HS12: ${formatPeriodNumber(totalNewTnS1)}t (${activeTnCountS1} GV) | Thừa giờ: ${surplusCountS1}/${report.allTeachers.length} GV | Xem tab "Phân công HK2 (T19 & T28)" để biết lớp dạy & chủ nhiệm từng GV`;
  ws1.getCell('A2').font = { name: 'Times New Roman', size: 10.5, italic: true, color: { argb: 'FF1E293B' } };
  ws1.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E7FF' } };
  ws1.getCell('A2').alignment = { vertical: 'middle', horizontal: 'center' };
  ws1.getRow(2).height = 22;

  ws1.getRow(3).height = 8;

  const s1Headers = [
    'STT',
    'Họ và Tên Giáo Viên',
    'Tổ CM',
    'Điểm Trường',
    'Các Lớp BÀN GIAO\n(Ngưng dạy -> Ai thay)',
    'Các Lớp TIẾP NHẬN\n(Dạy thêm <- Từ ai)',
    'Dạy lớp\nHiện nay',
    'Dạy lớp\nMới',
    'Chênh\nlệch lớp',
    'Phụ đạo HS12\n(Cũ -> Mới)',
    'Trước coi\nKT 3 đợt',
    'Coi KT\n3 đợt sau',
    'Chung cuộc\nHiện nay',
    'Chung cuộc\nMới',
    'Ghi Chú Chuyên Môn',
  ];
  const s1HeaderRow = ws1.getRow(5);
  s1HeaderRow.height = 34;
  s1Headers.forEach((h, idx) => {
    const cell = s1HeaderRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = headerBorder;
  });

  let rowCursor = 6;
  (['THPTDBK', 'THCSDBK', 'THCSTK'] as CampusGroupKey[]).forEach((cKey) => {
    const campusList = report.changedTeachers.filter((t) => t.campusKey === cKey);
    if (campusList.length === 0) return;
    const summary = report.campusSummaries.find((s) => s.campusKey === cKey)!;

    ws1.mergeCells(`A${rowCursor}:O${rowCursor}`);
    const secCell = ws1.getCell(`A${rowCursor}`);
    secCell.value = `ĐƠN VỊ: ${summary.campusLabel.toUpperCase()} (${campusList.length} GV có thay đổi / giữ quỹ dự phòng • Chung cuộc mới toàn đơn vị: ${formatSigned(summary.newSumBalance)}t • GV dương giờ: ${summary.positiveNewCount}/${summary.teacherCount})`;
    secCell.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FF1E3A8A' } };
    secCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
    secCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws1.getRow(rowCursor).height = 24;
    rowCursor++;

    campusList.forEach((t, idx) => {
      const handedStr = formatSideItems(t.handedOff, 'HANDOFF');
      const receivedStr = formatSideItems(t.received, 'RECEIVE');
      const tnStr =
        t.oldTn === 0 && t.newTn === 0
          ? '—'
          : `${formatPeriodNumber(t.oldTn)} -> ${formatPeriodNumber(t.newTn)} (${formatSigned(t.tnDelta)}t)`;

      const r = ws1.getRow(rowCursor);
      const values = [
        idx + 1,
        t.teacherName,
        t.departmentName,
        t.campusLabel,
        handedStr,
        receivedStr,
        t.oldTeaching,
        t.newTeaching,
        t.teachingDelta,
        tnStr,
        t.preProctoringBalance,
        t.newProctoring3Rounds,
        t.oldYearBalance,
        t.newYearBalance,
        t.statusNote,
      ];

      values.forEach((val, colIdx) => {
        const cell = r.getCell(colIdx + 1);
        cell.value = val;
        cell.font = {
          name: 'Times New Roman',
          size: 10,
          bold: colIdx === 1 || colIdx === 13,
          color: {
            argb:
              colIdx === 4 && t.handedOff.length > 0
                ? 'FF9F1239'
                : colIdx === 5 && t.received.length > 0
                ? 'FF065F46'
                : colIdx === 13 && t.newYearBalance > 0
                ? 'FFBE123C'
                : colIdx === 13 && t.newYearBalance === 0
                ? 'FF047857'
                : 'FF0F172A',
          },
        };
        cell.border = thinBorder;
        cell.alignment = {
          vertical: 'middle',
          horizontal:
            colIdx === 0 || (colIdx >= 6 && colIdx <= 13)
              ? 'center'
              : 'left',
          wrapText: true,
        };
        if (idx % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }
        if (t.isMaternityReserve) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        }
      });

      const linesH = estimateWrappedLineCount(handedStr, 40);
      const linesR = estimateWrappedLineCount(receivedStr, 40);
      const linesN = estimateWrappedLineCount(t.statusNote, 28);
      const maxLines = Math.max(linesH, linesR, linesN, 1);
      r.height = Math.max(22, maxLines * 15 + 6);
      rowCursor++;
    });
  });

  // =========================================================================
  // SHEET 2: PHÂN CÔNG HK2 (LỚP GIẢNG DẠY, CHỦ NHIỆM & THAY ĐỔI TỪ TUẦN 28)
  // =========================================================================
  const wsHk2 = wb.addWorksheet('Phân công HK2 (T19 & T28)', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsHk2.columns = [
    { key: 'stt', width: 6 },
    { key: 'name', width: 24 },
    { key: 'dept', width: 18 },
    { key: 'campus', width: 20 },
    { key: 'homeroom', width: 12 },
    { key: 'w19List', width: 42 },
    { key: 'w19Periods', width: 10 },
    { key: 'w28Diff', width: 42 },
    { key: 'w28List', width: 42 },
    { key: 'w28Periods', width: 10 },
    { key: 'status', width: 18 },
  ];

  wsHk2.mergeCells('A1:K1');
  wsHk2.getCell('A1').value = 'BẢNG PHÂN CÔNG GIẢNG DẠY & CHỦ NHIỆM HỌC KỲ II (TUẦN 19 – TUẦN 35, GHI RÕ THAY ĐỔI TỪ TUẦN 28)';
  wsHk2.getCell('A1').font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  wsHk2.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  wsHk2.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  wsHk2.getRow(1).height = 28;

  wsHk2.mergeCells('A2:K2');
  const changedW28Count = report.hk2Assignments.filter((x) => x.hasChangeFromW28).length;
  wsHk2.getCell('A2').value = `Năm học ${report.academicYear} • Tổng ${report.hk2Assignments.length} GV (${changedW28Count} GV có thay đổi lớp từ T28/T29/T30) • HĐTNHN cấp THPT tính chung 2t/tuần; THCS tách HĐTNHN-CĐ & HĐTNHN-QML • Cột "Tiết/tuần" gồm cả Chào cờ/SHL`;
  wsHk2.getCell('A2').font = { name: 'Times New Roman', size: 10, italic: true, color: { argb: 'FF0C4A6E' } };
  wsHk2.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
  wsHk2.getCell('A2').alignment = { vertical: 'middle', horizontal: 'center' };
  wsHk2.getRow(2).height = 22;

  wsHk2.getRow(3).height = 8;

  const hk2Headers = [
    'STT',
    'Họ và Tên Giáo Viên',
    'Tổ CM',
    'Điểm Trường',
    'Chủ nhiệm\n(HK2)',
    'Lớp & Môn giảng dạy\nGiai đoạn 1 (Tuần 19–27)',
    'Tiết/tuần\n(T19)',
    'Thay đổi từ Tuần 28\n(và các tuần sau nếu có)',
    'Lớp & Môn giảng dạy\nGiai đoạn 2 (từ Tuần 28)',
    'Tiết/tuần\n(T28)',
    'Trạng thái',
  ];
  const hk2HeadRow = wsHk2.getRow(4);
  hk2HeadRow.height = 34;
  hk2Headers.forEach((h, idx) => {
    const cell = hk2HeadRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = headerBorder;
  });

  report.hk2Assignments.forEach((row, idx) => {
    const r = wsHk2.getRow(5 + idx);
    const vals = [
      idx + 1,
      row.teacherName,
      row.departmentName,
      row.campusLabel,
      row.homeroomClasses,
      row.w19GroupedText,
      row.w19WeeklyPeriods,
      row.changesFromW28Text,
      row.w28GroupedText,
      row.w28WeeklyPeriods,
      row.changeStatusLabel,
    ];
    vals.forEach((val, colIdx) => {
      const c = r.getCell(colIdx + 1);
      c.value = val;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold:
          colIdx === 1 ||
          (colIdx === 4 && row.homeroomClasses !== '—') ||
          (colIdx === 10 && row.hasChangeFromW28),
        italic: colIdx === 7 && !row.hasChangeFromW28,
        color: {
          argb:
            colIdx === 4 && row.homeroomClasses !== '—'
              ? 'FF1D4ED8'
              : colIdx === 7 && row.hasChangeFromW28
              ? 'FF9A3412'
              : colIdx === 7 && !row.hasChangeFromW28
              ? 'FF64748B'
              : colIdx === 10 && row.hasChangeFromW28
              ? 'FFB45309'
              : colIdx === 10
              ? 'FF047857'
              : 'FF0F172A',
        },
      };
      c.border = thinBorder;
      c.alignment = {
        vertical: 'middle',
        horizontal:
          colIdx === 0 || colIdx === 4 || colIdx === 6 || colIdx === 9 || colIdx === 10
            ? 'center'
            : 'left',
        wrapText: true,
      };
      if (row.hasChangeFromW28) {
        c.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: colIdx === 7 ? 'FFFEF3C7' : 'FFFFFBEB' },
        };
      } else if (idx % 2 === 1) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
    });

    const lines19 = estimateWrappedLineCount(row.w19GroupedText, 38);
    const linesDiff = estimateWrappedLineCount(row.changesFromW28Text, 38);
    const lines28 = estimateWrappedLineCount(row.w28GroupedText, 38);
    const maxLines = Math.max(lines19, linesDiff, lines28, 1);
    r.height = Math.max(22, maxLines * 14.5 + 6);
  });

  wsHk2.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4 + report.hk2Assignments.length, column: 11 },
  };

  // =========================================================================
  // SHEET 3: CHI TIẾT 2 ĐỢT (TUẦN 19 & TUẦN 28)
  // =========================================================================
  const ws2 = wb.addWorksheet('Chi Tiết 2 Đợt (T19 & T28)', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws2.columns = [
    { key: 'stt', width: 6 },
    { key: 'wave', width: 16 },
    { key: 'campus', width: 22 },
    { key: 'cls', width: 10 },
    { key: 'subj', width: 24 },
    { key: 'from', width: 24 },
    { key: 'to', width: 24 },
    { key: 'periods', width: 13 },
    { key: 'reason', width: 46 },
  ];

  ws2.mergeCells('A1:I1');
  ws2.getCell('A1').value = 'PHỤ LỤC CHI TIẾT TỪNG LỚP CHUYỂN GIAO THEO 02 ĐỢT (TUẦN 19 & TUẦN 28)';
  ws2.getCell('A1').font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  ws2.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  ws2.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  ws2.getRow(1).height = 28;

  ws2.mergeCells('A2:I2');
  ws2.getCell('A2').value = 'Lưu ý: Môn Trí tuệ nhân tạo (AI) dạy 12 tuần (1t/tuần từ Tuần 19 đến Tuần 30). Toàn bộ thay đổi chỉ diễn ra ở Tuần 19 và Tuần 28.';
  ws2.getCell('A2').font = { name: 'Times New Roman', size: 10.5, italic: true, color: { argb: 'FF134E4A' } };
  ws2.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCCFBF1' } };
  ws2.getCell('A2').alignment = { vertical: 'middle', horizontal: 'center' };
  ws2.getRow(2).height = 22;

  const s2Headers = [
    'STT',
    'Đợt áp dụng',
    'Điểm trường',
    'Lớp',
    'Môn học',
    'GV hiện nay (Bàn giao)',
    'GV mới (Tiếp nhận)',
    'Số tiết TKB',
    'Lý do & Ghi chú chuyên môn',
  ];
  const s2HeadRow = ws2.getRow(4);
  s2HeadRow.height = 28;
  s2Headers.forEach((h, idx) => {
    const cell = s2HeadRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = headerBorder;
  });

  let s2Cursor = 5;
  report.transfers.forEach((tr, idx) => {
    const r = ws2.getRow(s2Cursor);
    const waveLabel = tr.startWeek <= 19 ? `Đợt 1 (Tuần ${tr.startWeek})` : `Đợt 2 (Tuần ${tr.startWeek})`;
    const vals = [
      idx + 1,
      waveLabel,
      getCampusDisplayLabel(tr.classCampus),
      tr.className,
      tr.subjectLabel,
      tr.fromTeacherName,
      tr.toTeacherName,
      tr.slotPeriods,
      tr.reason,
    ];
    vals.forEach((val, colIdx) => {
      const c = r.getCell(colIdx + 1);
      c.value = val;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: colIdx === 3 || colIdx === 6,
        color: { argb: colIdx === 1 ? (tr.startWeek <= 19 ? 'FF1D4ED8' : 'FF7E22CE') : 'FF0F172A' },
      };
      c.border = thinBorder;
      c.alignment = {
        vertical: 'middle',
        horizontal: colIdx === 0 || colIdx === 1 || colIdx === 3 || colIdx === 7 ? 'center' : 'left',
        wrapText: true,
      };
      if (idx % 2 === 1) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
    });
    r.height = 22;
    s2Cursor++;
  });

  // =========================================================================
  // SHEET 3: PHỤ ĐẠO HS12 & DẠY THAY HỘ SẢN TIẾNG ANH
  // =========================================================================
  const ws3 = wb.addWorksheet('Phụ Đạo HS12 & Hộ Sản', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws3.columns = [
    { key: 'stt', width: 6 },
    { key: 'name', width: 26 },
    { key: 'dept', width: 20 },
    { key: 'tnOld', width: 12 },
    { key: 'tnNew', width: 12 },
    { key: 'tnDelta', width: 12 },
    { key: 'preProc', width: 14 },
    { key: 'proc3', width: 14 },
    { key: 'finalBal', width: 14 },
    { key: 'note', width: 42 },
  ];

  ws3.mergeCells('A1:J1');
  ws3.getCell('A1').value = 'CHI TIẾT PHỤ ĐẠO HS12 & DẠY THAY HỘ SẢN TỔ TIẾNG ANH';
  ws3.getCell('A1').font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  ws3.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6D28D9' } };
  ws3.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  ws3.getRow(1).height = 28;

  ws3.mergeCells('A3:J3');
  const activeTnS3 = report.tnTeachers.filter((x) => x.newTn > 0).length;
  const totalNewTnS3 = roundPeriods(report.tnTeachers.reduce((s, x) => s + x.newTn, 0));
  ws3.getCell('A3').value = `I. DANH SÁCH ĐỊNH MỨC PHỤ ĐẠO HS12 (${activeTnS3} GV = ${formatPeriodNumber(totalNewTnS3)} TIẾT, CÔNG NGHỆ 12 KHÔNG THI TN THPT)`;
  ws3.getCell('A3').font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FF4C1D95' } };
  ws3.getRow(3).height = 22;

  const tnHeaders = ['STT', 'Họ và Tên GV', 'Tổ CM', 'TN Hiện nay', 'TN Mới', 'Tăng/Giảm', 'Trước coi KT', 'Coi KT 3 đợt', 'Chung cuộc', 'Ghi chú'];
  const tnHeadRow = ws3.getRow(4);
  tnHeadRow.height = 26;
  tnHeaders.forEach((h, i) => {
    const c = tnHeadRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = headerBorder;
  });

  let s3Cursor = 5;
  report.tnTeachers.forEach((t, idx) => {
    const r = ws3.getRow(s3Cursor);
    const vals = [
      idx + 1,
      t.teacherName,
      t.departmentName,
      t.oldTn,
      t.newTn,
      t.tnDelta,
      t.preProctoringBalance,
      t.newProctoring3Rounds,
      t.newYearBalance,
      t.statusNote,
    ];
    vals.forEach((v, colIdx) => {
      const c = r.getCell(colIdx + 1);
      c.value = v;
      c.font = { name: 'Times New Roman', size: 10, bold: colIdx === 1 || colIdx === 4 };
      c.border = thinBorder;
      c.alignment = { vertical: 'middle', horizontal: colIdx === 0 || (colIdx >= 3 && colIdx <= 8) ? 'center' : 'left', wrapText: true };
      if (t.teacherId === 'tch-khtn-5') {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      }
    });
    r.height = 21;
    s3Cursor++;
  });

  // Total row for TN
  const tnTotalRow = ws3.getRow(s3Cursor);
  tnTotalRow.height = 24;
  [
    '',
    'TỔNG CỘNG PHỤ ĐẠO HS12',
    `${report.tnTeachers.filter((x) => x.newTn > 0).length} GV phụ đạo`,
    roundPeriods(report.tnTeachers.reduce((s, x) => s + x.oldTn, 0)),
    roundPeriods(report.tnTeachers.reduce((s, x) => s + x.newTn, 0)),
    roundPeriods(report.tnTeachers.reduce((s, x) => s + x.tnDelta, 0)),
    roundPeriods(report.tnTeachers.reduce((s, x) => s + x.preProctoringBalance, 0)),
    roundPeriods(report.tnTeachers.reduce((s, x) => s + x.newProctoring3Rounds, 0)),
    roundPeriods(report.tnTeachers.reduce((s, x) => s + x.newYearBalance, 0)),
    '0/33 GV THPT thừa giờ',
  ].forEach((v, colIdx) => {
    const c = tnTotalRow.getCell(colIdx + 1);
    c.value = v;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
    c.border = headerBorder;
    c.alignment = { vertical: 'middle', horizontal: colIdx >= 3 && colIdx <= 8 ? 'center' : 'left' };
  });

  s3Cursor += 2;
  ws3.mergeCells(`A${s3Cursor}:J${s3Cursor}`);
  ws3.getCell(`A${s3Cursor}`).value = 'II. NHÓM GIÁO VIÊN DẠY THAY NGHỈ HỘ SẢN CÔ LÊ THỊ NGỌC TUYỀN (TUẦN 30–35, THÁNG 4–5/2027)';
  ws3.getCell(`A${s3Cursor}`).font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FF92400E' } };
  ws3.getRow(s3Cursor).height = 22;
  s3Cursor++;

  report.maternityReserveTeachers.forEach((t, idx) => {
    const r = ws3.getRow(s3Cursor);
    [
      idx + 1,
      t.teacherName,
      t.departmentName,
      t.oldTn,
      t.newTn,
      0,
      t.preProctoringBalance,
      t.newProctoring3Rounds,
      t.newYearBalance,
      t.statusNote,
    ].forEach((v, colIdx) => {
      const c = r.getCell(colIdx + 1);
      c.value = v;
      c.font = { name: 'Times New Roman', size: 10, bold: colIdx === 1 || colIdx === 8 };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      c.border = thinBorder;
      c.alignment = { vertical: 'middle', horizontal: colIdx === 0 || (colIdx >= 3 && colIdx <= 8) ? 'center' : 'left', wrapText: true };
    });
    r.height = 36;
    s3Cursor++;
  });

  // =========================================================================
  // SHEET 4: TỔNG HỢP 101 GV TOÀN TRƯỜNG
  // =========================================================================
  const ws4 = wb.addWorksheet('Tổng Hợp 101 GV Toàn Trường', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws4.columns = [
    { key: 'stt', width: 6 },
    { key: 'name', width: 24 },
    { key: 'dept', width: 16 },
    { key: 'campus', width: 20 },
    { key: 'std', width: 12 },
    { key: 'oldTeach', width: 12 },
    { key: 'newTeach', width: 12 },
    { key: 'teachDelta', width: 12 },
    { key: 'bdhsg', width: 10 },
    { key: 'tnNew', width: 10 },
    { key: 'proc4', width: 12 },
    { key: 'oldBal', width: 12 },
    { key: 'newBal', width: 12 },
    { key: 'note', width: 32 },
  ];

  ws4.mergeCells('A1:N1');
  ws4.getCell('A1').value = `BẢNG TỔNG HỢP CÂN ĐỐI GIỜ DẠY TOÀN TRƯỜNG (${report.allTeachers.length} GIÁO VIÊN)`;
  ws4.getCell('A1').font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  ws4.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  ws4.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  ws4.getRow(1).height = 28;

  const s4Headers = [
    'STT',
    'Họ và Tên GV',
    'Tổ CM',
    'Điểm Trường',
    'Định mức\ncả năm',
    'Dạy lớp\nHiện nay',
    'Dạy lớp\nMới',
    'Chênh\nlệch lớp',
    'BDHSG',
    'Phụ đạo HS12\nMới',
    'Coi KT\n4 đợt',
    'Chung cuộc\nHiện nay',
    'Chung cuộc\nMới',
    'Trạng thái / Ghi chú',
  ];
  const s4HeadRow = ws4.getRow(4);
  s4HeadRow.height = 30;
  s4Headers.forEach((h, i) => {
    const c = s4HeadRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = headerBorder;
  });

  report.allTeachers.forEach((t, idx) => {
    const r = ws4.getRow(5 + idx);
    [
      idx + 1,
      t.teacherName,
      t.departmentName,
      t.campusLabel,
      t.standardPeriods,
      t.oldTeaching,
      t.newTeaching,
      t.teachingDelta,
      t.newBdhsg,
      t.newTn,
      t.newProctoring4Rounds,
      t.oldYearBalance,
      t.newYearBalance,
      t.hasScheduleOrTnChange ? t.statusNote || 'Có điều chỉnh' : 'Giữ nguyên ổn định',
    ].forEach((v, colIdx) => {
      const c = r.getCell(colIdx + 1);
      c.value = v;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: colIdx === 1 || colIdx === 12,
        color: {
          argb:
            colIdx === 12 && t.newYearBalance > 0
              ? 'FFBE123C'
              : colIdx === 12 && t.newYearBalance === 0
              ? 'FF047857'
              : 'FF0F172A',
        },
      };
      c.border = thinBorder;
      c.alignment = {
        vertical: 'middle',
        horizontal: colIdx === 0 || (colIdx >= 4 && colIdx <= 12) ? 'center' : 'left',
        wrapText: true,
      };
      if (t.hasScheduleOrTnChange) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDF4' } };
      }
    });
    r.height = 20;
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  await triggerExcelDownload(
    wb,
    `DoiChieu_PhanCong_ToanTruong_2Moc_T19_T28_${dateStamp}.xlsx`
  );
}

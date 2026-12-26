import {
  SchoolConfig,
  Teacher,
  Department,
  ClassGroup,
  Subject,
  TimetableSlot,
  SchoolTimetable,
} from '../types';
import { OFFICIAL_WEEK_2_SLOTS } from '../data/officialWeek2Timetable';
import { OFFICIAL_WEEK_3_SLOTS } from '../data/officialWeek3Timetable';
import { OFFICIAL_WEEK_4_SLOTS } from '../data/officialWeek4Timetable';
import { OFFICIAL_WEEK_5_SLOTS } from '../data/officialWeek5Timetable';
import { OFFICIAL_WEEK_6_SLOTS } from '../data/officialWeek6Timetable';
import { OFFICIAL_WEEK_7_SLOTS } from '../data/officialWeek7Timetable';
import { OFFICIAL_WEEK_8_SLOTS } from '../data/officialWeek8Timetable';
import { OFFICIAL_WEEK_9_SLOTS } from '../data/officialWeek9Timetable';
import { OFFICIAL_WEEK_10_SLOTS } from '../data/officialWeek10Timetable';
import { OFFICIAL_WEEK_11_SLOTS } from '../data/officialWeek11Timetable';
import { OFFICIAL_WEEK_12_SLOTS } from '../data/officialWeek12Timetable';
import { OFFICIAL_WEEK_13_SLOTS } from '../data/officialWeek13Timetable';
import { OFFICIAL_WEEK_14_SLOTS } from '../data/officialWeek14Timetable';
import { OFFICIAL_WEEK_15_SLOTS } from '../data/officialWeek15Timetable';
import { OFFICIAL_WEEK_16_SLOTS } from '../data/officialWeek16Timetable';
import { OFFICIAL_WEEK_17_SLOTS } from '../data/officialWeek17Timetable';
import {
  KHTN_8_WEEKS,
  KHTN_9_WEEKS,
  KHTN_8_CLASS_ASSIGNMENTS,
  KHTN_9_CLASS_ASSIGNMENTS,
  THAY_TIEN_AT_HOME_WEEKS,
} from '../data/khtnCurriculumSchedule';
import {
  CONG_NGHE_8_WEEKS,
  CONG_NGHE_9_WEEKS,
  CONG_NGHE_8_CLASS_ASSIGNMENTS,
  CONG_NGHE_9_CLASS_ASSIGNMENTS,
} from '../data/congNgheCurriculumSchedule';
import {
  SU_6_WEEKS,
  DIA_6_WEEKS,
  SU_7_WEEKS,
  DIA_7_WEEKS,
  SU_8_WEEKS,
  DIA_8_WEEKS,
  SU_9_WEEKS,
  DIA_9_WEEKS,
  LSDL_ALL_CLASS_ASSIGNMENTS,
} from '../data/lsdlCurriculumSchedule';
import {
  exportExecutiveMultiWeekExcel,
  exportExecutiveWeeklyExcel,
} from './executiveExcelExportHelper';
import { officialStaffList } from '../data/schoolStaffData';
import {
  OFFICIAL_53_CLASS_META,
  OFFICIAL_GDDP_CLASS_ASSIGNMENTS,
  OFFICIAL_AI_CLASS_ASSIGNMENTS,
  getDefaultOfficialGddpMap,
  getDefaultOfficialAiMap,
  getDefaultOfficialDiaWeek11Map,
  loadOfficialGddpAiLocalOverride,
} from '../data/officialGddpAiAssignments';
import {
  DEDUCTION_FIELD_BY_ROUND,
  ExamDeductionRoundKey,
  ExamProctoringPeriodsMap,
  loadExamProctoringPeriods,
  roundPeriods,
} from './examProctoringPeriodsHelper';
import { applyDraftPostAdjustmentRulesForWeek } from '../data/balancedDraftReassignmentPlan';

const STAFF_BY_ID_MAP = new Map<string, Teacher>(
  officialStaffList.map((t) => [t.id, t])
);

export interface GetSlotsOptions {
  applyOfficialGddpAi?: boolean;
  teachers?: Teacher[];
}

export interface TeacherSubjectRow {
  classes: string;
  classList: string[];
  subject: string;
  periods: number;
}

export interface TeacherActualWorkload {
  teacherId: string;
  teacherName: string;
  callingName: string;
  teacherCode: string;
  departmentId: string;
  departmentName: string;
  campus: string;
  level: 'THPT' | 'THCS';
  role: string;

  // Detail rows for the selected week
  rows: TeacherSubjectRow[];

  // Kiêm nhiệm info
  duties: string;
  dutyList: string[];
  reductionPeriods: number;

  // Calculations for selected week
  teachingPeriods: number;
  totalPeriods: number;
  standardPeriods: number;
  weeklyBalance: number;

  // Cumulative to selected week
  cumulativeBalance: number;

  // Multi-week breakdown
  weeklyTotals: Record<number, number>;
  weeklyTeaching: Record<number, number>;
  weeklyBalances: Record<number, number>;
  semesterTotalTeaching: number;
  semesterReductionPeriods?: number;
  semesterTotalPeriods: number;
  semesterRequiredPeriods: number;
  semesterBalance: number;

  // Exam proctoring, BDHSG & TN periods breakdown (GK1, CK1, GK2, CK2, BDHSG, TN)
  examProctoring: {
    gk1: number;
    ck1: number;
    gk2: number;
    ck2: number;
    bdhsg: number;
    tn: number;
    total: number;
    inRange: number;
  };

  // Periodic exam class deductions (Trừ tiết kiểm tra định kỳ: GK1, CK1, GK2, CK2)
  examDeductions: {
    gk1: number;
    ck1: number;
    gk2: number;
    ck2: number;
    total: number;
    inRange: number;
    auto: Record<ExamDeductionRoundKey, number>;
    details: Record<ExamDeductionRoundKey, string>;
    isManual: Record<ExamDeductionRoundKey, boolean>;
  };
}

const WHOLE_SCHOOL_ASSEMBLY_PERIODS_PER_WEEK: Record<string, number> = {
  'tch-khtn-12': 1,
  'tch-khtn-18': 1,
  'tch-khtn-15': 2,
};

// Điểm chính (THPT): Tổng 35 tiết HĐTNHN (Chào cờ) cả năm, rải đều 1 tiết/tuần từ Tuần 1 đến Tuần 35:
// - Thầy Lê Thanh Cường (HT): 10 tuần (1, 4, 7, 10, 13, 16, 19, 22, 25, 28) -> 10t
// - Cô Nguyễn Kim Rạng: Tuần 34 -> 1t
// - Thầy Phạm Nguyễn Văn Trường: Tuần 35 -> 1t
// - Thầy Nguyễn Minh Trí (PHT): 23 tuần còn lại -> 23t
const DIEM_CHINH_CUONG_ASSEMBLY_WEEKS = new Set<number>([1, 4, 7, 10, 13, 16, 19, 22, 25, 28]);

export function getWholeSchoolAssemblyPeriodsForWeek(
  teacherId: string,
  weekNumber: number
): number {
  if (WHOLE_SCHOOL_ASSEMBLY_PERIODS_PER_WEEK[teacherId]) {
    return WHOLE_SCHOOL_ASSEMBLY_PERIODS_PER_WEEK[teacherId];
  }
  if (weekNumber >= 1 && weekNumber <= 35) {
    if (teacherId === 'tch-bgh-1') {
      return DIEM_CHINH_CUONG_ASSEMBLY_WEEKS.has(weekNumber) ? 1 : 0;
    }
    if (teacherId === 'tch-td-2') {
      return weekNumber === 34 ? 1 : 0;
    }
    if (teacherId === 'tch-ls-8') {
      return weekNumber === 35 ? 1 : 0;
    }
    if (teacherId === 'tch-bgh-2') {
      return !DIEM_CHINH_CUONG_ASSEMBLY_WEEKS.has(weekNumber) &&
        weekNumber !== 34 &&
        weekNumber !== 35
        ? 1
        : 0;
    }
  }
  return 0;
}

const WEEKLY_TEACHING_ADDITIONS: Record<string, Record<number, number>> = {
  'tch-v-3': { 1: 1 },
  'tch-t-2': { 1: 1 }, // Thầy Trần Quốc Huy: Bù +1 tiết Toán 9A7 tuần 1 bị thiếu do lỗi TKB
};

/**
 * Format subject display name cleanly
 */
/**
 * Format subject display name cleanly according to educational level
 * - Cấp THPT: Môn Hoạt động trải nghiệm, hướng nghiệp tính 2 tiết/lớp/tuần
 * - Cấp THCS: Phân tách rõ ràng:
 *   + HĐTNHN (Chuyên đề) - 1 tiết/lớp/tuần
 *   + HĐTNHN (Quy mô lớp) - 1 tiết/lớp/tuần
 */
export function formatActualSubjectName(
  subName: string,
  level?: 'THPT' | 'THCS'
): string {
  if (!subName) return 'Khác';
  const s = subName.trim();
  const isHdtn =
    s.includes('HĐTN') ||
    s.includes('HĐ TN') ||
    s.includes('Hoạt động trải nghiệm') ||
    s.includes('HDTN') ||
    s.includes('HĐ CĐ') ||
    s.includes('HĐ QML');

  if (isHdtn) {
    if (level === 'THPT') {
      return 'Hoạt động trải nghiệm, hướng nghiệp';
    } else {
      // Cấp THCS: phân biệt rõ giữa Chuyên đề (1 tiết/lớp/tuần) và Quy mô lớp (1 tiết/lớp/tuần)
      if (
        s.includes('Quy mô lớp') ||
        s.includes('QML') ||
        s.includes('quy mô lớp') ||
        s.includes('Lớp') ||
        s.includes('lớp')
      ) {
        return 'HĐTNHN (Quy mô lớp)';
      }
      if (
        s.includes('Chuyên đề') ||
        s.includes('CĐ') ||
        s.includes('chuyên đề') ||
        s.includes('Chủ đề')
      ) {
        return 'HĐTNHN (Chuyên đề)';
      }
      return 'HĐTNHN (Chuyên đề)';
    }
  }

  const sLower = s.toLowerCase();
  if (
    s === 'ND GDĐP' ||
    s === 'GDĐP' ||
    sLower.includes('địa phương') ||
    sLower.includes('gdđp')
  ) {
    return 'GD Địa phương';
  }
  if (s === 'Toán học') return 'Toán';
  if (s.includes('GD QP') || s.includes('GDQP')) {
    return 'GD Quốc phòng & An ninh';
  }
  if (s.includes('GD KTPL') || s.includes('GDKT&PL') || s.includes('GDKT & PL')) {
    return 'Giáo dục kinh tế & Pháp luật';
  }
  return s;
}

/**
 * Adjust KHTN slots for Grade 8 and Grade 9 according to the weekly curriculum distribution
 */
export function adjustKhtnSlotsForWeek(
  baseSlots: TimetableSlot[],
  weekNumber: number
): TimetableSlot[] {
  const dist8 = KHTN_8_WEEKS[weekNumber] || { ly: 1, sinh: 1, hoa: 2 };
  const dist9 = KHTN_9_WEEKS[weekNumber] || { ly: 1, sinh: 1, hoa: 2 };

  const k89ClassIds = new Set([
    ...KHTN_8_CLASS_ASSIGNMENTS.map((c) => c.classId),
    ...KHTN_9_CLASS_ASSIGNMENTS.map((c) => c.classId),
  ]);

  // Keep non-KHTN slots for Grade 8 and 9, and keep all slots for other classes
  const nonKhtnSlots = baseSlots.filter((s) => {
    if (!k89ClassIds.has(s.classId)) return true;
    const sub = (s.subjectId || '').toLowerCase();
    const name = (s.subjectName || '').toLowerCase();
    const isKhtn =
      sub.includes('khtn') ||
      sub.includes('li') ||
      sub.includes('hoa') ||
      sub.includes('sinh') ||
      name.includes('khoa học tự nhiên') ||
      name.includes('vật lí') ||
      name.includes('hóa học') ||
      name.includes('sinh học') ||
      name.includes('khtn');
    return !isKhtn;
  });

  const adaptedSlots: TimetableSlot[] = [...nonKhtnSlots];

  // Add precise slots for Grade 8
  for (const c of KHTN_8_CLASS_ASSIGNMENTS) {
    for (let i = 0; i < dist8.ly; i++) {
      adaptedSlots.push({
        id: `slot-khtn8-ly-${c.classId}-w${weekNumber}-${i}`,
        classId: c.classId,
        className: c.className,
        teacherId: c.lyTeacherId,
        subjectId: 'sub-li',
        subjectName: 'Vật lí (KHTN)',
        dayOfWeek: 2 + i,
        session: 'SANG',
        period: 1,
      });
    }
    for (let i = 0; i < dist8.hoa; i++) {
      adaptedSlots.push({
        id: `slot-khtn8-hoa-${c.classId}-w${weekNumber}-${i}`,
        classId: c.classId,
        className: c.className,
        teacherId: c.hoaTeacherId,
        subjectId: 'sub-hoa',
        subjectName: 'Hóa học (KHTN)',
        dayOfWeek: 2 + i,
        session: 'SANG',
        period: 2,
      });
    }
    for (let i = 0; i < dist8.sinh; i++) {
      adaptedSlots.push({
        id: `slot-khtn8-sinh-${c.classId}-w${weekNumber}-${i}`,
        classId: c.classId,
        className: c.className,
        teacherId: c.sinhTeacherId,
        subjectId: 'sub-sinh',
        subjectName: 'Sinh học (KHTN)',
        dayOfWeek: 3 + i,
        session: 'SANG',
        period: 3,
      });
    }
  }

  // Add precise slots for Grade 9
  for (const c of KHTN_9_CLASS_ASSIGNMENTS) {
    for (let i = 0; i < dist9.ly; i++) {
      adaptedSlots.push({
        id: `slot-khtn9-ly-${c.classId}-w${weekNumber}-${i}`,
        classId: c.classId,
        className: c.className,
        teacherId: c.lyTeacherId,
        subjectId: 'sub-li',
        subjectName: 'Vật lí (KHTN)',
        dayOfWeek: 2 + i,
        session: 'SANG',
        period: 1,
      });
    }
    for (let i = 0; i < dist9.hoa; i++) {
      adaptedSlots.push({
        id: `slot-khtn9-hoa-${c.classId}-w${weekNumber}-${i}`,
        classId: c.classId,
        className: c.className,
        teacherId: c.hoaTeacherId,
        subjectId: 'sub-hoa',
        subjectName: 'Hóa học (KHTN)',
        dayOfWeek: 2 + i,
        session: 'SANG',
        period: 2,
      });
    }
    for (let i = 0; i < dist9.sinh; i++) {
      adaptedSlots.push({
        id: `slot-khtn9-sinh-${c.classId}-w${weekNumber}-${i}`,
        classId: c.classId,
        className: c.className,
        teacherId: c.sinhTeacherId,
        subjectId: 'sub-sinh',
        subjectName: 'Sinh học (KHTN)',
        dayOfWeek: 3 + i,
        session: 'SANG',
        period: 3,
      });
    }
  }

  return adaptedSlots;
}

/**
 * Adjust Công nghệ slots for Grade 8 and Grade 9 according to the 52-period annual curriculum:
 * - Khối 8 (52t/năm): HK1 = 26t (T1-8 dạy 2t/w, T9-18 dạy 1t/w); HK2 = 26t (T19-27 dạy 2t/w, T28-35 dạy 1t/w)
 * - Khối 9 (52t/năm): HK1 = 18t (T1-18 dạy 1t/w); HK2 = 34t (T19-35 dạy 2t/w)
 */
export function adjustCongNgheSlotsForWeek(
  baseSlots: TimetableSlot[],
  weekNumber: number
): TimetableSlot[] {
  const p8 = CONG_NGHE_8_WEEKS[weekNumber] ?? (weekNumber <= 8 ? 2 : 1);
  const p9 = CONG_NGHE_9_WEEKS[weekNumber] ?? (weekNumber <= 18 ? 1 : 2);

  const k89ClassIds = new Set([
    ...CONG_NGHE_8_CLASS_ASSIGNMENTS.map((c) => c.classId),
    ...CONG_NGHE_9_CLASS_ASSIGNMENTS.map((c) => c.classId),
  ]);

  // Filter out existing Công nghệ slots for Grade 8 and 9, keep other slots
  const nonCnSlots = baseSlots.filter((s) => {
    if (!k89ClassIds.has(s.classId)) return true;
    const sub = (s.subjectId || '').toLowerCase();
    const name = (s.subjectName || '').toLowerCase();
    const isCn = sub === 'sub-cn' || name.includes('công nghệ') || name.includes('c.nghệ');
    return !isCn;
  });

  const adaptedSlots: TimetableSlot[] = [...nonCnSlots];

  // Add precise slots for Grade 8
  for (const c of CONG_NGHE_8_CLASS_ASSIGNMENTS) {
    for (let i = 0; i < p8; i++) {
      adaptedSlots.push({
        id: `slot-cn8-${c.classId}-w${weekNumber}-${i}`,
        classId: c.classId,
        className: c.className,
        teacherId: c.teacherId,
        subjectId: 'sub-cn',
        subjectName: 'Công nghệ',
        dayOfWeek: 2 + i * 2,
        session: 'SANG',
        period: 4,
      });
    }
  }

  // Add precise slots for Grade 9
  for (const c of CONG_NGHE_9_CLASS_ASSIGNMENTS) {
    for (let i = 0; i < p9; i++) {
      adaptedSlots.push({
        id: `slot-cn9-${c.classId}-w${weekNumber}-${i}`,
        classId: c.classId,
        className: c.className,
        teacherId: c.teacherId,
        subjectId: 'sub-cn',
        subjectName: 'Công nghệ',
        dayOfWeek: 3 + i * 2,
        session: 'SANG',
        period: 4,
      });
    }
  }

  return adaptedSlots;
}

/**
 * Adjust Lịch sử - Địa lí slots for Grade 8 and Grade 9 according to the weekly curriculum distribution:
 * - Khối 6 & Khối 7 (105t/năm: Sử 50t, Địa 55t cho các lớp phân công tách 2 GV):
 *   + HK1 (54t = Sử 26t + Địa 28t): T1-4 (Sử 2, Địa 1), T5-9 (Sử 1, Địa 2), T10-13 (Sử 2, Địa 1), T14-18 (Sử 1, Địa 2)
 *   + HK2 (51t = Sử 24t + Địa 27t): T19-22 (Sử 2, Địa 1), T23-27 (Sử 1, Địa 2), T28-30 (Sử 2, Địa 1), T31-35 (Sử 1, Địa 2)
 * - Khối 8 (105t/năm: Sử 50t, Địa 55t):
 *   + HK1 (54t = Sử 26t + Địa 28t): T1-4 (Sử 2, Địa 1), T5-9 (Sử 1, Địa 2), T10-13 (Sử 2, Địa 1), T14-18 (Sử 1, Địa 2)
 *   + HK2 (51t = Sử 24t + Địa 27t): T19-22 (Sử 2, Địa 1), T23-27 (Sử 1, Địa 2), T28-30 (Sử 2, Địa 1), T31-35 (Sử 1, Địa 2)
 * - Khối 9 (105t/năm: Sử 52t, Địa 53t):
 *   + HK1 (54t = Sử 26t + Địa 28t): T1-4 (Sử 2, Địa 1), T5-9 (Sử 1, Địa 2), T10-13 (Sử 2, Địa 1), T14-18 (Sử 1, Địa 2)
 *   + HK2 (51t = Sử 26t + Địa 25t): T19-22 (Sử 2, Địa 1), T23-27 (Sử 1, Địa 2), T28-30 (Sử 2, Địa 1), T31-33 (Sử 1, Địa 2), T34 (Sử 3, Địa 0), T35 (Sử 1, Địa 2)
 */
export function adjustLsdlSlotsForWeek(
  baseSlots: TimetableSlot[],
  weekNumber: number
): TimetableSlot[] {
  const isHk1 = weekNumber >= 1 && weekNumber <= 18;
  const pSu6 = SU_6_WEEKS[weekNumber] ?? (isHk1 ? (weekNumber <= 4 ? 2 : 1) : 1);
  const pDia6 = DIA_6_WEEKS[weekNumber] ?? (isHk1 ? (weekNumber <= 4 ? 1 : 2) : 2);

  const pSu7 = SU_7_WEEKS[weekNumber] ?? (isHk1 ? (weekNumber <= 4 ? 2 : 1) : 1);
  const pDia7 = DIA_7_WEEKS[weekNumber] ?? (isHk1 ? (weekNumber <= 4 ? 1 : 2) : 2);

  const pSu8 = SU_8_WEEKS[weekNumber] ?? (isHk1 ? (weekNumber <= 4 ? 2 : 1) : 1);
  const pDia8 = DIA_8_WEEKS[weekNumber] ?? (isHk1 ? (weekNumber <= 4 ? 1 : 2) : 2);

  const pSu9 = SU_9_WEEKS[weekNumber] ?? (isHk1 ? (weekNumber <= 4 ? 2 : 1) : 1);
  const pDia9 = DIA_9_WEEKS[weekNumber] ?? (isHk1 ? (weekNumber <= 4 ? 1 : 2) : 2);

  // Danh sách các lớp phân công tách 2 GV (Sử riêng, Địa riêng)
  const lsdl6SplitClasses = LSDL_ALL_CLASS_ASSIGNMENTS.filter((c) => c.grade === '6' && c.type === 'SPLIT');
  const lsdl7SplitClasses = LSDL_ALL_CLASS_ASSIGNMENTS.filter((c) => c.grade === '7' && c.type === 'SPLIT');
  const lsdl8Classes = LSDL_ALL_CLASS_ASSIGNMENTS.filter((c) => c.grade === '8');
  const lsdl9Classes = LSDL_ALL_CLASS_ASSIGNMENTS.filter((c) => c.grade === '9');

  const splitClassIds = new Set([
    ...lsdl6SplitClasses.map((c) => c.classId),
    ...lsdl7SplitClasses.map((c) => c.classId),
    ...lsdl8Classes.map((c) => c.classId),
    ...lsdl9Classes.map((c) => c.classId),
  ]);

  // Lọc bỏ các slot LSDL của các lớp tách GV để tạo lại đúng số tiết theo phân phối tuần
  const nonLsdlSlots = baseSlots.filter((s) => {
    if (!splitClassIds.has(s.classId)) return true;
    const sub = (s.subjectId || '').toLowerCase();
    const name = (s.subjectName || '').toLowerCase();
    const isLsdl =
      sub === 'sub-su' ||
      sub === 'sub-dia' ||
      sub === 'sub-lsdl' ||
      sub === 'sub-lsdl-cs' ||
      name.includes('lịch sử') ||
      name.includes('địa lí') ||
      name.includes('địa lý') ||
      name.includes('ls-đl') ||
      name.includes('ls&đl');
    return !isLsdl;
  });

  const adaptedSlots: TimetableSlot[] = [...nonLsdlSlots];

  // Hàm sinh slot cho từng nhóm lớp, kế thừa giáo viên hiện hành từ baseSlots (đáp ứng hoán đổi/đổi GV trong dự thảo)
  const addSplitGradeSlots = (
    classList: typeof LSDL_ALL_CLASS_ASSIGNMENTS,
    pSu: number,
    pDia: number,
    grade: string,
    session: 'SANG' | 'CHIEU'
  ) => {
    for (const c of classList) {
      // Tìm giáo viên Sử và Địa đang phụ trách lớp trong baseSlots (nếu đã phân công mới/hoán đổi)
      const existingSu = baseSlots.find(
        (s) =>
          s.classId === c.classId &&
          (s.subjectId === 'sub-su' || s.subjectName?.toLowerCase().includes('lịch sử') || s.subjectName?.toLowerCase().includes('sử'))
      );
      const suTeacherId = existingSu?.teacherId || c.historyTeacherId!;
      const suTeacherName = existingSu?.teacherName || c.historyTeacherName;
      const suTeacherCode = existingSu?.teacherCode || suTeacherName;

      const existingDia = baseSlots.find(
        (s) =>
          s.classId === c.classId &&
          (s.subjectId === 'sub-dia' || s.subjectName?.toLowerCase().includes('địa lí') || s.subjectName?.toLowerCase().includes('địa lý'))
      );
      const diaTeacherId = existingDia?.teacherId || c.geographyTeacherId!;
      const diaTeacherName = existingDia?.teacherName || c.geographyTeacherName;
      const diaTeacherCode = existingDia?.teacherCode || diaTeacherName;

      // Sinh slot Lịch sử
      for (let i = 0; i < pSu; i++) {
        adaptedSlots.push({
          id: `slot-ls${grade}-su-${c.classId}-w${weekNumber}-${i}`,
          classId: c.classId,
          className: c.className,
          teacherId: suTeacherId,
          teacherName: suTeacherName,
          teacherCode: suTeacherCode,
          subjectId: 'sub-su',
          subjectName: 'Lịch sử',
          dayOfWeek: 2 + i * 2,
          session,
          period: 3,
        });
      }

      // Sinh slot Địa lí
      for (let i = 0; i < pDia; i++) {
        adaptedSlots.push({
          id: `slot-ls${grade}-dia-${c.classId}-w${weekNumber}-${i}`,
          classId: c.classId,
          className: c.className,
          teacherId: diaTeacherId,
          teacherName: diaTeacherName,
          teacherCode: diaTeacherCode,
          subjectId: 'sub-dia',
          subjectName: 'Địa lí',
          dayOfWeek: 3 + i * 2,
          session,
          period: 4,
        });
      }
    }
  };

  // Áp dụng cho từng khối lớp
  addSplitGradeSlots(lsdl6SplitClasses, pSu6, pDia6, '6', 'CHIEU');
  addSplitGradeSlots(lsdl7SplitClasses, pSu7, pDia7, '7', 'CHIEU');
  addSplitGradeSlots(lsdl8Classes, pSu8, pDia8, '8', 'SANG');
  addSplitGradeSlots(lsdl9Classes, pSu9, pDia9, '9', 'SANG');

  return adaptedSlots;
}

/**
 * Danh sách phân công môn Lịch sử cấp THPT (14 lớp) và thời khóa biểu chuẩn GDPT 2018:
 * - Khối 10 (5 lớp): 10CB1, 10CB4, 10CB5 (Cô Trang); 10CB2, 10CB3 (Thầy Sơn)
 * - Khối 11 (4 lớp): 11CB1, 11CB2, 11CB3, 11CB4 (Thầy Rỡ)
 * - Khối 12 (5 lớp): 12CB1, 12CB5 (Thầy Sơn); 12CB2, 12CB4 (Cô Trang); 12CB3 (Thầy Rỡ)
 *
 * Quy tắc phân phối chương trình GDPT 2018 môn Lịch sử THPT (52 tiết/năm):
 * - Khối 10 & 11:
 *   + HK1 (Tuần 1-18): 1 tiết/tuần (18 tuần x 1 = 18 tiết/lớp)
 *   + HK2 (Tuần 19-35): 2 tiết/tuần (17 tuần x 2 = 34 tiết/lớp)
 *   + Cả năm: 18 + 34 = 52 tiết/lớp.
 * - Khối 12 (bố trí ngược lại):
 *   + HK1 (Tuần 1-18): 2 tiết/tuần môn bắt buộc (18 tuần x 2 = 36 tiết) + 1 tiết CĐ3 Lịch sử (18 tuần = 18 tiết) -> 3 tiết/tuần
 *   + HK2 (Tuần 19-35): 1 tiết/tuần môn bắt buộc (16 tuần thực học T19-T34 = 16 tiết; tuần 35 hoàn tất ôn thi) + 1 tiết CĐ3 Lịch sử (17 tuần = 17 tiết) -> 2 tiết/tuần
 *   + Cả năm môn bắt buộc: 36 + 16 = 52 tiết/lớp! Cả năm chuyên đề CĐ3: 18 + 17 = 35 tiết/lớp!
 */
export const THPT_HISTORY_CLASSES = [
  { classId: 'cls-10cb1', className: '10CB1', grade: '10', teacherId: 'tch-ls-4', teacherName: 'Nguyễn Thị Bé Trang', teacherCode: 'Trang.NTB' },
  { classId: 'cls-10cb2', className: '10CB2', grade: '10', teacherId: 'tch-ls-2', teacherName: 'Trịnh Văn Sơn', teacherCode: 'Sơn.TV' },
  { classId: 'cls-10cb3', className: '10CB3', grade: '10', teacherId: 'tch-ls-2', teacherName: 'Trịnh Văn Sơn', teacherCode: 'Sơn.TV' },
  { classId: 'cls-10cb4', className: '10CB4', grade: '10', teacherId: 'tch-ls-4', teacherName: 'Nguyễn Thị Bé Trang', teacherCode: 'Trang.NTB' },
  { classId: 'cls-10cb5', className: '10CB5', grade: '10', teacherId: 'tch-ls-4', teacherName: 'Nguyễn Thị Bé Trang', teacherCode: 'Trang.NTB' },
  { classId: 'cls-11cb1', className: '11CB1', grade: '11', teacherId: 'tch-ls-5', teacherName: 'Trần Văn Rỡ', teacherCode: 'Rỡ.TV' },
  { classId: 'cls-11cb2', className: '11CB2', grade: '11', teacherId: 'tch-ls-5', teacherName: 'Trần Văn Rỡ', teacherCode: 'Rỡ.TV' },
  { classId: 'cls-11cb3', className: '11CB3', grade: '11', teacherId: 'tch-ls-5', teacherName: 'Trần Văn Rỡ', teacherCode: 'Rỡ.TV' },
  { classId: 'cls-11cb4', className: '11CB4', grade: '11', teacherId: 'tch-ls-5', teacherName: 'Trần Văn Rỡ', teacherCode: 'Rỡ.TV' },
  { classId: 'cls-12cb1', className: '12CB1', grade: '12', teacherId: 'tch-ls-2', teacherName: 'Trịnh Văn Sơn', teacherCode: 'Sơn.TV' },
  { classId: 'cls-12cb2', className: '12CB2', grade: '12', teacherId: 'tch-ls-4', teacherName: 'Nguyễn Thị Bé Trang', teacherCode: 'Trang.NTB' },
  { classId: 'cls-12cb3', className: '12CB3', grade: '12', teacherId: 'tch-ls-5', teacherName: 'Trần Văn Rỡ', teacherCode: 'Rỡ.TV' },
  { classId: 'cls-12cb4', className: '12CB4', grade: '12', teacherId: 'tch-ls-4', teacherName: 'Nguyễn Thị Bé Trang', teacherCode: 'Trang.NTB' },
  { classId: 'cls-12cb5', className: '12CB5', grade: '12', teacherId: 'tch-ls-2', teacherName: 'Trịnh Văn Sơn', teacherCode: 'Sơn.TV' },
];

export function adjustThptHistorySlotsForWeek(
  baseSlots: TimetableSlot[],
  weekNumber: number
): TimetableSlot[] {
  // Ở Học kỳ 1 (Tuần 1 - 18): Thời khóa biểu cơ sở đã có đầy đủ chuẩn xác 1t/w cho Khối 10, 11 và 3t/w (2 bắt buộc + 1 CĐ) cho Khối 12.
  if (weekNumber <= 18) {
    return baseSlots;
  }

  // Ở Học kỳ 2 (Tuần 19 - 35):
  // Điều chỉnh phân phối số tiết:
  // - Khối 10, 11: Học 2 tiết/tuần (tăng từ 1 lên 2 tiết/tuần)
  // - Khối 12: Học 1 tiết/tuần môn bắt buộc + 1 tiết CĐ3 Lịch sử = 2 tiết/tuần (giảm môn bắt buộc từ 2 xuống 1 tiết/tuần)
  const thptClassIds = new Set(THPT_HISTORY_CLASSES.map((c) => c.classId));
  const thptClassNames = new Set(THPT_HISTORY_CLASSES.map((c) => c.className));

  // Loại bỏ các slot Lịch sử THPT cũ từ baseSlots để tránh trùng lặp
  const nonThptSuSlots = baseSlots.filter((s) => {
    const isTarget = thptClassIds.has(s.classId) || thptClassNames.has(s.className);
    if (!isTarget) return true;
    const sub = (s.subjectId || '').toLowerCase();
    const name = (s.subjectName || '').toLowerCase();
    const isSu = sub === 'sub-su' || name.includes('lịch sử') || name.includes('sử');
    return !isSu;
  });

  const adaptedSlots: TimetableSlot[] = [...nonThptSuSlots];

  for (const c of THPT_HISTORY_CLASSES) {
    if (c.grade === '10' || c.grade === '11') {
      // Khối 10 & 11: 2 tiết/tuần trong suốt 17 tuần HK2 (Tuần 19 - 35) -> 34 tiết
      for (let i = 0; i < 2; i++) {
        adaptedSlots.push({
          id: `slot-su-${c.classId}-w${weekNumber}-${i}`,
          classId: c.classId,
          className: c.className,
          teacherId: c.teacherId,
          teacherName: c.teacherName,
          teacherCode: c.teacherCode,
          subjectId: 'sub-su',
          subjectName: 'Lịch sử',
          dayOfWeek: 2 + i * 2,
          session: 'SANG',
          period: 3 + i,
        });
      }
    } else if (c.grade === '12') {
      // Khối 12: 1 tiết môn bắt buộc + 1 tiết CĐ3 Lịch sử = 2 tiết/tuần
      // Tuần 19 đến 34: 1 tiết bắt buộc (16 tiết) + 1 tiết chuyên đề (16 tiết)
      // Tuần 35: 1 tiết bắt buộc (ôn thi) + 1 tiết chuyên đề (tính đủ 17 tuần thực dạy theo TKB tuần)
      for (let i = 0; i < 2; i++) {
        adaptedSlots.push({
          id: `slot-su12-${c.classId}-w${weekNumber}-${i}`,
          classId: c.classId,
          className: c.className,
          teacherId: c.teacherId,
          teacherName: c.teacherName,
          teacherCode: c.teacherCode,
          subjectId: 'sub-su',
          subjectName: 'Lịch sử',
          dayOfWeek: 3 + i * 2,
          session: 'SANG',
          period: 4,
        });
      }
    }
  }

  return adaptedSlots;
}

/**
 * Adjust teacher assignments for specific weeks based on official school reassignments & study schedule:
 * 1. Phân công chuyên môn chính thức từ Tuần 4 của Thầy Thái Văn Tiến:
 *    - 4 lớp Sinh học Khối 8: 8A7, 8A8, 8A9, 8A10
 *    - 4 lớp HĐTNHN Khối 8: 8A7, 8A8, 8A9, 8A10 (nhận thêm 8A9, 8A10 từ Thầy Phan Văn Tặt)
 * 2. Lịch học Trung cấp chính trị của Thầy Thái Văn Tiến:
 *    - Khi Thầy Tiến Ở NHÀ (15 tuần: 3, 4, 7, 8, 11, 12, 15, 16 ở HK1; 20, 22, 26, 27, 30, 31, 34 ở HK2):
 *      Thầy Tiến dạy đủ các lớp theo phân công chuyên môn từ Tuần 4 (Sinh 8: 8A7-8A10, HĐTNHN: 8A7-8A10).
 *    - Khi Thầy Tiến ĐI HỌC (các tuần còn lại):
 *      + Cô Đinh Thị Giàu (tch-khtn-20) dạy thay 4 lớp Sinh 8 (8A7, 8A8, 8A9, 8A10).
 *      + Thầy Phan Văn Tặt (tch-khtn-26) dạy thay 4 lớp HĐTNHN (8A7, 8A8, 8A9, 8A10).
 *      + Thầy Tiến được tính đủ 19 tiết định mức theo quy định Thông tư 05 dù thực tế không đi dạy.
 */
export function adjustTeacherAssignmentsForWeek(
  slots: TimetableSlot[],
  weekNumber: number,
  isDraftContext = false
): TimetableSlot[] {
  const isTienAtHome = THAY_TIEN_AT_HOME_WEEKS.has(weekNumber);

  return slots.map((slot) => {
    const isTargetClass =
      slot.className === '8A7' ||
      slot.classId === 'cls-8a7' ||
      slot.className === '8A8' ||
      slot.classId === 'cls-8a8' ||
      slot.className === '8A9' ||
      slot.classId === 'cls-8a9' ||
      slot.className === '8A10' ||
      slot.classId === 'cls-8a10';

    if (!isTargetClass) return slot;

    // 1. Phân môn Sinh học Khối 8 cho 4 lớp 8A7, 8A8, 8A9, 8A10
    const isSinh =
      slot.subjectId === 'sub-sinh' ||
      slot.subjectName?.includes('Sinh học');

    if (isSinh) {
      if (isTienAtHome) {
        // Thầy Tiến ở nhà dạy Sinh 8
        return {
          ...slot,
          teacherId: 'tch-khtn-2',
          teacherName: 'Thái Văn Tiến',
          teacherCode: 'Tiến.TV (TP-8A7)',
        };
      } else {
        // Thầy Tiến đi học -> Cô Đinh Thị Giàu dạy thay Sinh 8
        return {
          ...slot,
          teacherId: 'tch-khtn-20',
          teacherName: 'Đinh Thị Giàu',
          teacherCode: 'Giàu.ĐT (9A8)',
        };
      }
    }

    // 2. Môn HĐTNHN Khối 8 cho 4 lớp 8A7, 8A8, 8A9, 8A10
    const isHdtn =
      slot.subjectId?.includes('hdtn') ||
      slot.subjectName?.includes('HĐTNHN') ||
      slot.subjectName?.includes('Hoạt động trải nghiệm');

    if (isHdtn) {
      // Trong Dự thảo (từ Tuần 28+), bảo toàn phân công HĐTNHN của 8A8 (Cô Phượng) & 8A10 (Thầy Nhuận)
      const is8A8Or8A10 =
        slot.className === '8A8' ||
        slot.classId === 'cls-8a8' ||
        slot.className === '8A10' ||
        slot.classId === 'cls-8a10';
      if (isDraftContext && is8A8Or8A10 && weekNumber >= 28) {
        return slot;
      }

      // Từ tuần 4 trở đi, Thầy Tiến chính thức nhận 4 lớp HĐTNHN (8A7, 8A8, 8A9, 8A10)
      if (weekNumber >= 4) {
        if (isTienAtHome) {
          // Thầy Tiến ở nhà dạy 4 lớp HĐTNHN
          return {
            ...slot,
            teacherId: 'tch-khtn-2',
            teacherName: 'Thái Văn Tiến',
            teacherCode: 'Tiến.TV (TP-8A7)',
          };
        } else {
          // Thầy Tiến đi học -> Thầy Phan Văn Tặt dạy thay 4 lớp HĐTNHN
          return {
            ...slot,
            teacherId: 'tch-khtn-26',
            teacherName: 'Phan Văn Tặt',
            teacherCode: 'Tặt.PV',
          };
        }
      }
    }

    // 3. Phân công môn GDTC Khối 8 từ Tuần 3 đến hết năm học:
    // Lớp 8A3 GDTC được phân công cho Thầy Lê Văn Nguyên (Tổ trưởng)
    if (weekNumber >= 3) {
      const is8A3Gdtc =
        (slot.className === '8A3' || slot.classId === 'cls-8a3') &&
        (slot.subjectId === 'sub-gdtc' ||
          slot.subjectName?.includes('thể chất') ||
          slot.subjectName?.includes('Thể dục'));

      if (is8A3Gdtc) {
        return {
          ...slot,
          teacherId: 'tch-td-1',
          teacherName: 'Lê Văn Nguyên',
          teacherCode: 'Nguyên.LV (TT)',
        };
      }
    }

    return slot;
  });
}

function trimProjectedGddpSlotsForWeek(
  slots: TimetableSlot[],
  weekNumber: number
): TimetableSlot[] {
  if (weekNumber >= 11 && weekNumber <= 27) return slots;
  const isGddpSlot = (s: TimetableSlot) => {
    const subId = (s.subjectId || '').toLowerCase();
    const subName = (s.subjectName || '').toLowerCase();
    return subId === 'sub-gddp' || subName.includes('địa phương') || subName.includes('gdđp');
  };
  if (weekNumber < 11 || weekNumber >= 29) {
    // Trước Tuần 11 (chưa dạy GDĐP) hoặc từ Tuần 29 trở đi (đã đủ 35 tiết: W11-W27 = 34t, W28 = 1t) -> ngưng
    return slots.filter((s) => !isGddpSlot(s));
  }
  // Tuần 28: giữ tối đa 1 tiết GDĐP/lớp để đạt đúng 35 tiết/năm
  const seenClass = new Set<string>();
  return slots.filter((s) => {
    if (!isGddpSlot(s)) return true;
    const cKey = s.classId || s.className || '';
    if (seenClass.has(cKey)) return false;
    seenClass.add(cKey);
    return true;
  });
}

function buildTeacherLookup(extraTeachers?: Teacher[]): Map<string, Teacher> {
  if (!extraTeachers || extraTeachers.length === 0) return STAFF_BY_ID_MAP;
  const merged = new Map<string, Teacher>(STAFF_BY_ID_MAP);
  extraTeachers.forEach((t) => merged.set(t.id, t));
  return merged;
}

export function adjustOfficialGddpSlotsForWeek(
  baseSlots: TimetableSlot[],
  weekNumber: number,
  teacherLookup: Map<string, Teacher>,
  gddpMap: Record<string, string>,
  gddpScope: 'FROM_WEEK_11_2T' | 'FULL_YEAR' | 'FROM_WEEK_10' = 'FROM_WEEK_11_2T'
): TimetableSlot[] {
  let periodsForClass = 0;
  if (gddpScope === 'FULL_YEAR') {
    periodsForClass = 1;
  } else if (gddpScope === 'FROM_WEEK_10') {
    if (weekNumber >= 10 && weekNumber <= 26) periodsForClass = 2;
    else if (weekNumber === 27) periodsForClass = 1;
  } else {
    // Mặc định FROM_WEEK_11_2T: Tuần 11-27 dạy 2t/tuần (34t) + Tuần 28 dạy 1t (= đủ 35t/năm)
    if (weekNumber >= 11 && weekNumber <= 27) periodsForClass = 2;
    else if (weekNumber === 28) periodsForClass = 1;
  }

  const isGddpSlot = (s: TimetableSlot) => {
    const subId = (s.subjectId || '').toLowerCase();
    const subName = (s.subjectName || '').toLowerCase();
    return subId === 'sub-gddp' || subName.includes('địa phương') || subName.includes('gdđp');
  };

  const nonGddpSlots = baseSlots.filter((s) => !isGddpSlot(s));
  if (periodsForClass === 0) {
    return nonGddpSlots;
  }

  const existingByClass = new Map<string, TimetableSlot[]>();
  baseSlots.forEach((s) => {
    if (!isGddpSlot(s)) return;
    const key = s.className || '';
    if (!key) return;
    const list = existingByClass.get(key) || [];
    list.push(s);
    existingByClass.set(key, list);
  });

  const result: TimetableSlot[] = [...nonGddpSlots];

  OFFICIAL_53_CLASS_META.forEach((clsMeta, cIdx) => {
    const targetTeacherId = gddpMap[clsMeta.className];
    if (!targetTeacherId) return;

    const teacherObj = teacherLookup.get(targetTeacherId);
    const defaultMeta = OFFICIAL_GDDP_CLASS_ASSIGNMENTS[clsMeta.className];
    const teacherName = teacherObj?.name || defaultMeta?.teacherName || targetTeacherId;
    const teacherCode = teacherObj?.code || defaultMeta?.teacherCode || teacherName;

    const existingList = existingByClass.get(clsMeta.className) || [];
    const keptExisting = existingList.slice(0, periodsForClass);

    keptExisting.forEach((slot) => {
      result.push({
        ...slot,
        classId: slot.classId || clsMeta.classId,
        className: clsMeta.className,
        teacherId: targetTeacherId,
        teacherName,
        teacherCode,
        subjectId: 'sub-gddp',
        subjectName: 'GD Địa phương',
      });
    });

    for (let pIdx = keptExisting.length; pIdx < periodsForClass; pIdx++) {
      result.push({
        id: `slot-official-gddp-${clsMeta.classId}-w${weekNumber}-${pIdx + 1}`,
        classId: clsMeta.classId,
        className: clsMeta.className,
        teacherId: targetTeacherId,
        teacherName,
        teacherCode,
        subjectId: 'sub-gddp',
        subjectName: 'GD Địa phương',
        dayOfWeek: ((cIdx + pIdx * 2) % 5) + 2,
        session: clsMeta.session,
        period: pIdx === 0 ? 4 : 5,
      });
    }
  });

  return result;
}

export function adjustOfficialAiSlotsForWeek(
  baseSlots: TimetableSlot[],
  weekNumber: number,
  teacherLookup: Map<string, Teacher>,
  aiMap: Record<string, string>
): TimetableSlot[] {
  const isAiSlot = (s: TimetableSlot) => {
    const subId = (s.subjectId || '').toLowerCase();
    const subName = (s.subjectName || '').toLowerCase();
    return subId === 'sub-ai' || subName.includes('trí tuệ');
  };

  const nonAiSlots = baseSlots.filter((s) => !isAiSlot(s));
  // Môn Trí tuệ nhân tạo (AI): 12 tiết/năm/lớp, dạy 1 tiết/tuần từ Tuần 19 đến Tuần 30 (Tuần 13-18 chưa dạy)
  if (weekNumber < 19 || weekNumber > 30) {
    return nonAiSlots;
  }

  const result: TimetableSlot[] = [...nonAiSlots];
  OFFICIAL_53_CLASS_META.forEach((clsMeta, cIdx) => {
    const targetTeacherId = aiMap[clsMeta.className];
    if (!targetTeacherId) return;

    const teacherObj = teacherLookup.get(targetTeacherId);
    const defaultMeta = OFFICIAL_AI_CLASS_ASSIGNMENTS[clsMeta.className];
    const teacherName = teacherObj?.name || defaultMeta?.teacherName || targetTeacherId;
    const teacherCode = teacherObj?.code || defaultMeta?.teacherCode || teacherName;

    result.push({
      id: `slot-official-ai-${clsMeta.classId}-w${weekNumber}-1`,
      classId: clsMeta.classId,
      className: clsMeta.className,
      teacherId: targetTeacherId,
      teacherName,
      teacherCode,
      subjectId: 'sub-ai',
      subjectName: 'Trí tuệ nhân tạo (AI)',
      dayOfWeek: (cIdx % 5) + 2,
      session: clsMeta.session,
      period: 5,
    });
  });

  return result;
}

export function adjustOfficialDiaSlotsForWeek(
  baseSlots: TimetableSlot[],
  weekNumber: number,
  teacherLookup: Map<string, Teacher>,
  diaMap: Record<string, string>
): TimetableSlot[] {
  // Tuần 1..10 giữ nguyên gốc; Tuần 11..12 TKB thực tế chưa đổi nên vẫn giữ phân công gốc (7A2-7A4: Cô Đỉnh, 9A2-9A4: Cô Lý).
  if (weekNumber < 11) return baseSlots;

  if (weekNumber < 13) {
    const dinh = teacherLookup.get('tch-ls-11');
    const ly = teacherLookup.get('tch-ls-12');
    return baseSlots.map((slot) => {
      const subId = (slot.subjectId || '').toLowerCase();
      const subName = (slot.subjectName || '').toLowerCase().trim();
      if (
        subName === 'lịch sử và địa lí' ||
        subId === 'sub-lsdl' ||
        subId === 'sub-lsdl-cs'
      ) {
        return slot;
      }
      const isDia =
        subId === 'sub-dia' ||
        subName === 'địa lí' ||
        subName === 'địa lý';
      if (!isDia) return slot;

      const clsName = slot.className || '';
      if (['7A2', '7A3', '7A4'].includes(clsName) && dinh && slot.teacherId !== dinh.id) {
        return {
          ...slot,
          teacherId: dinh.id,
          teacherName: dinh.name,
          teacherCode: dinh.code || dinh.name,
        };
      }
      if (['9A2', '9A3', '9A4'].includes(clsName) && ly && slot.teacherId !== ly.id) {
        return {
          ...slot,
          teacherId: ly.id,
          teacherName: ly.name,
          teacherCode: ly.code || ly.name,
        };
      }
      return slot;
    });
  }

  // Đổi Địa lí (Thầy Tuấn / Cô Đỉnh / Cô Lý) chính thức áp dụng từ Tuần 13 trở đi (Tuần 13..35)
  if (!diaMap || Object.keys(diaMap).length === 0) return baseSlots;

  return baseSlots.map((slot) => {
    const subId = (slot.subjectId || '').toLowerCase();
    const subName = (slot.subjectName || '').toLowerCase().trim();
    if (
      subName === 'lịch sử và địa lí' ||
      subId === 'sub-lsdl' ||
      subId === 'sub-lsdl-cs'
    ) {
      return slot;
    }
    const isDia =
      subId === 'sub-dia' ||
      subName === 'địa lí' ||
      subName === 'địa lý';
    if (!isDia) return slot;

    const clsName = slot.className || '';
    const targetTeacherId = diaMap[clsName];
    if (!targetTeacherId || slot.teacherId === targetTeacherId) return slot;

    const teacherObj = teacherLookup.get(targetTeacherId);
    if (!teacherObj) return slot;

    return {
      ...slot,
      teacherId: teacherObj.id,
      teacherName: teacherObj.name,
      teacherCode: teacherObj.code || teacherObj.name,
    };
  });
}

/**
 * Get timetable slots for a specific week
 */
export function getSlotsForWeek(
  weekNumber: number,
  weeklyTimetables?: Record<number, SchoolTimetable>,
  fallbackTimetable?: SchoolTimetable,
  options?: GetSlotsOptions
): TimetableSlot[] {
  let baseSlots: TimetableSlot[] = [];
  let usedFallback = false;
  if (weeklyTimetables && weeklyTimetables[weekNumber]?.slots?.length > 0) {
    baseSlots = weeklyTimetables[weekNumber].slots;
  } else if (weekNumber === 17 && OFFICIAL_WEEK_17_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_17_SLOTS;
  } else if (weekNumber === 16 && OFFICIAL_WEEK_16_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_16_SLOTS;
  } else if (weekNumber === 15 && OFFICIAL_WEEK_15_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_15_SLOTS;
  } else if (weekNumber === 14 && OFFICIAL_WEEK_14_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_14_SLOTS;
  } else if (weekNumber === 13 && OFFICIAL_WEEK_13_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_13_SLOTS;
  } else if (weekNumber === 12 && OFFICIAL_WEEK_12_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_12_SLOTS;
  } else if (weekNumber === 11 && OFFICIAL_WEEK_11_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_11_SLOTS;
  } else if (weekNumber === 10 && OFFICIAL_WEEK_10_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_10_SLOTS;
  } else if (weekNumber === 9 && OFFICIAL_WEEK_9_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_9_SLOTS;
  } else if (weekNumber === 8 && OFFICIAL_WEEK_8_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_8_SLOTS;
  } else if (weekNumber >= 16 && OFFICIAL_WEEK_16_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_16_SLOTS;
    usedFallback = true;
  } else if (weekNumber >= 15 && OFFICIAL_WEEK_15_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_15_SLOTS;
    usedFallback = true;
  } else if (weekNumber >= 14 && OFFICIAL_WEEK_14_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_14_SLOTS;
    usedFallback = true;
  } else if (weekNumber >= 13 && OFFICIAL_WEEK_13_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_13_SLOTS;
    usedFallback = true;
  } else if (weekNumber >= 12 && OFFICIAL_WEEK_12_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_12_SLOTS;
    usedFallback = true;
  } else if (weekNumber >= 11 && OFFICIAL_WEEK_11_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_11_SLOTS;
    usedFallback = true;
  } else if (weekNumber >= 10 && OFFICIAL_WEEK_10_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_10_SLOTS;
    usedFallback = true;
  } else if (weekNumber >= 9 && OFFICIAL_WEEK_9_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_9_SLOTS;
    usedFallback = true;
  } else if (weekNumber >= 7 && weeklyTimetables && weeklyTimetables[7]?.slots?.length > 0) {
    baseSlots = weeklyTimetables[7].slots;
    usedFallback = true;
  } else if (weekNumber >= 7 && OFFICIAL_WEEK_7_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_7_SLOTS;
    usedFallback = true;
  } else if (weekNumber === 6 && weeklyTimetables && weeklyTimetables[6]?.slots?.length > 0) {
    baseSlots = weeklyTimetables[6].slots;
  } else if (weekNumber === 6 && OFFICIAL_WEEK_6_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_6_SLOTS;
  } else if (weekNumber === 5 && weeklyTimetables && weeklyTimetables[5]?.slots?.length > 0) {
    baseSlots = weeklyTimetables[5].slots;
  } else if (weekNumber === 5 && OFFICIAL_WEEK_5_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_5_SLOTS;
  } else if (weekNumber === 4 && weeklyTimetables && weeklyTimetables[4]?.slots?.length > 0) {
    baseSlots = weeklyTimetables[4].slots;
  } else if (weekNumber === 4 && OFFICIAL_WEEK_4_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_4_SLOTS;
  } else if (weekNumber >= 3 && weeklyTimetables && weeklyTimetables[3]?.slots?.length > 0) {
    baseSlots = weeklyTimetables[3].slots;
    usedFallback = true;
  } else if (weekNumber >= 3 && OFFICIAL_WEEK_3_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_3_SLOTS;
    usedFallback = true;
  } else if (weekNumber === 2 && OFFICIAL_WEEK_2_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_2_SLOTS;
  } else if (weeklyTimetables && weeklyTimetables[1]?.slots?.length > 0) {
    baseSlots = weeklyTimetables[1].slots;
    usedFallback = true;
  } else if (fallbackTimetable?.slots?.length > 0) {
    baseSlots = fallbackTimetable.slots;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_16_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_16_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_15_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_15_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_14_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_14_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_13_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_13_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_12_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_12_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_11_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_11_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_10_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_10_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_9_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_9_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_8_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_8_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_7_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_7_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_6_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_6_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_5_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_5_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_4_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_4_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_3_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_3_SLOTS;
    usedFallback = true;
  } else if (OFFICIAL_WEEK_2_SLOTS?.length > 0) {
    baseSlots = OFFICIAL_WEEK_2_SLOTS;
    usedFallback = true;
  }

  if (baseSlots.length === 0) return [];

  // Preserve sandbox-only GDĐP & AI assignments inside DraftAssignmentView without overriding
  const isDraftContext =
    options?.applyOfficialGddpAi === false ||
    fallbackTimetable?.id === 'draft-master-timetable' ||
    Boolean(
      weeklyTimetables &&
        Object.values(weeklyTimetables).some((t) => t?.id?.startsWith('draft-'))
    );

  let gddpAndAiAdjusted: TimetableSlot[];
  if (isDraftContext) {
    gddpAndAiAdjusted = usedFallback
      ? trimProjectedGddpSlotsForWeek(baseSlots, weekNumber)
      : baseSlots;
  } else {
    const teacherLookup = buildTeacherLookup(options?.teachers);
    const activeOverride = loadOfficialGddpAiLocalOverride();
    const gddpMap = activeOverride ? activeOverride.gddpClassTeacherMap : getDefaultOfficialGddpMap();
    const aiMap = activeOverride ? activeOverride.aiClassTeacherMap : getDefaultOfficialAiMap();
    const gddpScope = activeOverride?.gddpScope || 'FROM_WEEK_11_2T';
    const diaWeek11Map =
      activeOverride?.diaWeek11ClassTeacherMap !== undefined
        ? activeOverride.diaWeek11ClassTeacherMap
        : getDefaultOfficialDiaWeek11Map();

    const afterGddp = adjustOfficialGddpSlotsForWeek(
      baseSlots,
      weekNumber,
      teacherLookup,
      gddpMap,
      gddpScope
    );
    const afterAi = adjustOfficialAiSlotsForWeek(
      afterGddp,
      weekNumber,
      teacherLookup,
      aiMap
    );
    gddpAndAiAdjusted = adjustOfficialDiaSlotsForWeek(
      afterAi,
      weekNumber,
      teacherLookup,
      diaWeek11Map
    );
  }

  const khtnAdjusted = adjustKhtnSlotsForWeek(gddpAndAiAdjusted, weekNumber);
  const cnAdjusted = adjustCongNgheSlotsForWeek(khtnAdjusted, weekNumber);
  const lsdlAdjusted = adjustLsdlSlotsForWeek(cnAdjusted, weekNumber);
  const suThptAdjusted = adjustThptHistorySlotsForWeek(lsdlAdjusted, weekNumber);
  const adjusted = adjustTeacherAssignmentsForWeek(suThptAdjusted, weekNumber, isDraftContext);
  return isDraftContext
    ? applyDraftPostAdjustmentRulesForWeek(adjusted, weekNumber, options?.teachers)
    : adjusted;
}

/**
 * Extract actual teaching assignments & duty reductions for a single teacher in a specific week
 */
export function calculateTeacherSingleWeek(
  teacher: Teacher,
  weekNumber: number,
  slots: TimetableSlot[],
  classes: ClassGroup[],
  departments: Department[],
  config: SchoolConfig,
  classMap: Map<string, ClassGroup>,
  homeroomMap: Map<string, ClassGroup>,
  isDraftContext: boolean = false
): {
  rows: TeacherSubjectRow[];
  duties: string;
  dutyList: string[];
  reductionPeriods: number;
  teachingPeriods: number;
  totalPeriods: number;
  standardPeriods: number;
  weeklyBalance: number;
  level: 'THPT' | 'THCS';
} {
  // Determine if teacher belongs to THCS or THPT:
  // Thầy Lê Ngọc Ẩn: giáo viên THCS Điểm Đốc Binh Kiều (định mức 19t T1-12 / 20t T13+), dù có dạy tăng cường một số lớp 10
  const isTHCS =
    teacher.campus === 'THCSDBK' ||
    teacher.campus === 'THCSTK' ||
    teacher.baseStandardPeriods === 19 ||
    teacher.baseStandardPeriods === 20 ||
    teacher.baseStandardPeriods === 12 ||
    teacher.id === 'tch-td-6' ||
    teacher.name === 'Lê Ngọc Ẩn';

  const isTHPT =
    !isTHCS &&
    (teacher.campus === 'THPTDBK' ||
      teacher.baseStandardPeriods === 17 ||
      teacher.baseStandardPeriods === 18 ||
      slots.some(
        (s) =>
          s.teacherId === teacher.id &&
          s.className &&
          (s.className.startsWith('10') ||
            s.className.startsWith('11') ||
            s.className.startsWith('12'))
      ));
  const level: 'THPT' | 'THCS' = isTHCS ? 'THCS' : isTHPT ? 'THPT' : 'THCS';

  // Thông tư 99/2026/TT-BGDĐT chính thức áp dụng từ 30/11 (Tuần 13 trở đi):
  // - Tuần 1..12 (TT 05/2025): THPT 17t, THCS 19t, PHT 4t, Cô Lý (TPT) 2t, Thầy Đình Văn 19t (+8t Hỗ trợ TPT Đội)
  // - Từ Tuần 13..35 (TT 99/2026): THPT 18t, THCS 20t, PHT 3t, Cô Lý (TPT) 6t, Thầy Đình Văn 12t (Phụ trách công tác Đội, bỏ +8t)
  const isTT99 = weekNumber >= 13;

  const isHT =
    teacher.id === 'tch-bgh-1' ||
    teacher.name === 'Lê Thanh Cường' ||
    teacher.code === 'Cường.LT (HT)' ||
    (teacher.role === 'HieuTruong' && teacher.name === 'Lê Thanh Cường');

  const isPHT =
    !isHT &&
    (teacher.id === 'tch-bgh-2' ||
      teacher.id === 'tch-bgh-3' ||
      teacher.id === 'tch-bgh-4' ||
      teacher.name === 'Nguyễn Minh Trí' ||
      teacher.name === 'Phan Thanh Thảo' ||
      teacher.name === 'Nguyễn Thanh Tòng' ||
      teacher.code === 'Trí.NM (PHT)' ||
      teacher.code === 'Thảo.PT (PHT)' ||
      teacher.code === 'Tòng.NT (PHT)');

  const isLeader = isHT || isPHT;

  const isTPT =
    (teacher.role === 'TongPhuTrachDoi' ||
      teacher.code?.includes('(TPT') ||
      teacher.notes?.toLowerCase().includes('tổng phụ trách') ||
      teacher.duties?.some((d) => d.type === 'TongPhuTrachDoi') ||
      teacher.baseStandardPeriods === 2 ||
      teacher.baseStandardPeriods === 6 ||
      teacher.id === 'tch-ls-12' ||
      teacher.name === 'Nguyễn Thị Lý') &&
    teacher.id !== 'tch-td-5' &&
    teacher.name !== 'Lê Minh Đạt';

  let standardPeriods = isTT99
    ? (isTHPT ? 18 : 20)
    : (isTHPT ? 17 : 19);

  if (isHT) {
    standardPeriods = 2;
  } else if (isPHT) {
    standardPeriods = isTT99 ? 3 : 4;
  } else if (teacher.id === 'tch-ls-12' || teacher.name === 'Nguyễn Thị Lý') {
    standardPeriods = isTT99 ? 6 : 2;
  } else if (teacher.id === 'tch-khtn-15' || teacher.name === 'Võ Ngọc Đình Văn') {
    standardPeriods = isTT99 ? 12 : 19;
  } else if (teacher.id === 'tch-td-6' || teacher.name === 'Lê Ngọc Ẩn') {
    standardPeriods = isTT99 ? 20 : 19;
  } else if (isTPT) {
    standardPeriods = isTT99 ? 6 : 2;
  }

  const isHomeroom = homeroomMap.has(teacher.id);
  const hrClass = homeroomMap.get(teacher.id);

  // Filter slots for this teacher in this week
  const tSlots = slots.filter((s) => {
    if (s.teacherId === teacher.id) return true;
    if (teacher.id === 'tch-v-tk-vi') {
      const sName = (s.teacherName || '').toLowerCase().trim();
      const sCode = (s.teacherCode || '').toLowerCase().trim();
      return (
        sName === 'nguyễn hiền vi' ||
        sName === 'hiền vi' ||
        sCode === 'vi.nh' ||
        sCode === 'hiền vi'
      );
    }
    if (s.teacherName && teacher.name && s.teacherName.toLowerCase().trim() === teacher.name.toLowerCase().trim()) {
      return true;
    }
    return false;
  });

  // Exclude homeroom non-teaching slots if teacher is homeroom teacher
  const teachingSlots = tSlots.filter((s) => {
    if (isHomeroom) {
      if (s.subjectId === 'sub-chao-co' || s.subjectName === 'Chào cờ') return false;
      if (s.subjectId === 'sub-shl' || s.subjectName === 'Sinh hoạt lớp') return false;
    }
    return true;
  });

  // Count occurrences by class & raw subject
  const classSubCount = new Map<
    string,
    { classId: string; className: string; subjectName: string; count: number }
  >();

  teachingSlots.forEach((s) => {
    const clsName = s.className || classMap.get(s.classId)?.name || 'Lớp';
    const subName = s.subjectName || 'Môn';
    const key = `${s.classId || clsName}_${subName}`;
    if (!classSubCount.has(key)) {
      classSubCount.set(key, {
        classId: s.classId,
        className: clsName,
        subjectName: subName,
        count: 0,
      });
    }
    classSubCount.get(key)!.count++;
  });

  // Group into display subjects (handling Chuyên đề vs Core)
  const groups = new Map<string, { classes: Set<string>; periods: number }>();

  function addGroup(displayName: string, className: string, count: number) {
    if (!groups.has(displayName)) {
      groups.set(displayName, { classes: new Set(), periods: 0 });
    }
    groups.get(displayName)!.classes.add(className);
    groups.get(displayName)!.periods += count;
  }

  const wholeSchoolAssemblyPeriods = getWholeSchoolAssemblyPeriodsForWeek(teacher.id, weekNumber);
  if (wholeSchoolAssemblyPeriods > 0) {
    addGroup('HĐTNHN (Chào cờ)', 'Toàn trường', wholeSchoolAssemblyPeriods);
  }

  for (const item of classSubCount.values()) {
    const cls = classMap.get(item.classId);
    const isThptClass =
      cls?.level === 'THPT' ||
      cls?.grade === '10' ||
      cls?.grade === '11' ||
      cls?.grade === '12' ||
      item.className.startsWith('10') ||
      item.className.startsWith('11') ||
      item.className.startsWith('12');
    const classLevel: 'THPT' | 'THCS' = isThptClass ? 'THPT' : 'THCS';
    const subFormatted = formatActualSubjectName(item.subjectName, classLevel);

    // Check if this class has a special topic (Chuyên đề học tập) taught by this teacher
    let hasSpecialTopic = false;
    if (cls && (cls.level === 'THPT' || cls.grade === '10' || cls.grade === '11' || cls.grade === '12') && cls.specialTopics) {
      for (const cd of Object.values(cls.specialTopics)) {
        if (cd && cd.teacherId === teacher.id) {
          const matchVan =
            (cd.title === 'Văn' || cd.title === 'Ngữ văn') &&
            subFormatted === 'Ngữ văn';
          const matchToan =
            (cd.title === 'Toán' || cd.title === 'Toán học') &&
            subFormatted === 'Toán';
          const matchSu =
            (cd.title === 'Lịch sử' || cd.title === 'Sử') &&
            subFormatted === 'Lịch sử';
          const matchLy =
            (cd.title === 'Vật lí' || cd.title === 'Vật lý') &&
            subFormatted.includes('Vật lí');
          const matchHoa =
            cd.title === 'Hóa học' && subFormatted.includes('Hóa học');
          const matchSinh =
            cd.title === 'Sinh học' && subFormatted.includes('Sinh học');
          const matchTin =
            cd.title === 'Tin học' && subFormatted.includes('Tin học');

          if (
            matchVan ||
            matchToan ||
            matchSu ||
            matchLy ||
            matchHoa ||
            matchSinh ||
            matchTin
          ) {
            hasSpecialTopic = true;
            break;
          }
        }
      }
    }

    if (hasSpecialTopic && item.count > 1) {
      const cdSubjectName = `Chuyên đề học tập môn ${subFormatted}`;
      addGroup(cdSubjectName, item.className, 1);
      addGroup(subFormatted, item.className, item.count - 1);
    } else {
      addGroup(subFormatted, item.className, item.count);
    }
  }

  // Calculate duty reductions (Kiêm nhiệm) per official rules:
  // - Tổ trưởng: +3 tiết/tuần
  // - Tổ phó: +1 tiết/tuần
  // - Phổ cập: +4 tiết/tuần
  // - Con nhỏ: +3 tiết/tuần
  // - Phó Bí thư đoàn trường: +6 tiết/tuần
  // - Bí thư đoàn trường: +12 tiết/tuần
  // - Giáo viên chủ nhiệm (GVCN): +4 tiết/tuần
  const dutyList: string[] = [];
  let reductionPeriods = 0;

  // Lãnh đạo (Hiệu trưởng 2t, Phó Hiệu trưởng 4t) KHÔNG tính tiết kiêm nhiệm vì định mức đã rất thấp.
  // Xóa bỏ phần kiêm nhiệm và + tiết của lãnh đạo theo đúng chỉ đạo.
  if (!isLeader) {
    if (isTPT) {
      if (!dutyList.includes('TPT Đội')) dutyList.push('TPT Đội');
    }

    // 2. Kiểm tra danh sách kiêm nhiệm chính thức (teacher.duties)
    if (teacher.duties && teacher.duties.length > 0) {
      teacher.duties.forEach((d) => {
        // Loại bỏ nếu có nhầm lẫn loại HieuTruong / PhoHieuTruong trong duties
        if (d.type === 'HieuTruong' || d.type === 'PhoHieuTruong') return;
        // Thầy Cao Văn Tùng không quy đổi tiết cho phổ cập; chỉ tính Phổ cập theo phân công thực tế (1t/tuần cho Thầy Tiến & Thầy Phi Hải)
        if (d.type === 'PhoCap' && (teacher.id === 'tch-khtn-5' || teacher.name === 'Cao Văn Tùng')) return;
        if ((teacher.id === 'tch-khtn-9' || teacher.name === 'Trần Thị Kiều') && d.type === 'ConNho') return;
        if ((teacher.id === 'tch-td-5' || teacher.name === 'Lê Minh Đạt') && (d.type === 'TongPhuTrachDoi' || d.name?.includes('Tổng phụ trách'))) return;
        // TPT Đội đã được add nhãn TPT Đội ở trên và định mức tính riêng (2t T1-12 / 6t T13+)
        if (d.type === 'TongPhuTrachDoi' || d.name?.includes('Tổng phụ trách')) return;
        // Chế độ Đội của Thầy Võ Ngọc Đình Văn được tính tự động theo tuần (T1-12: +8t Hỗ trợ TPT Đội; T13+: 12t/tuần Phụ trách công tác Đội, không +8t)
        if (d.id === 'duty-van-ht-tpt' || d.name?.includes('Hỗ trợ TPT Đội') || d.name?.includes('Phụ trách công tác Đội')) return;

        // Cô Phan Thị Ngọc Thơ: Phó Bí thư đoàn trường chỉ bắt đầu tính từ Tuần 10
        if (
          (teacher.id === 'tch-khtn-7' || teacher.name === 'Phan Thị Ngọc Thơ') &&
          (d.type === 'PhoBiThuDoan' || d.name?.includes('Phó Bí thư đoàn') || d.name?.includes('Bí thư đoàn'))
        ) {
          if (weekNumber < 10) return;
        }

        // Thầy Nguyễn Trung Hiếu: Phụ trách CNTT (3 tiết/tuần) chỉ tính từ Tuần 10; riêng trong Dự thảo HK2 thôi tính từ Tuần 19 (có NV hợp đồng mới)
        if (
          (teacher.id === 'tch-av-2' || teacher.name === 'Nguyễn Trung Hiếu') &&
          (d.type === 'PhuTrachCNTT' || (d.type as string) === 'CNTT' || d.name?.includes('CNTT') || d.name?.includes('Công nghệ thông tin'))
        ) {
          if (weekNumber < 10) return;
          if (isDraftContext && weekNumber >= 19) return;
        }

        // Cô Nguyễn Thị Vân Anh (tch-av-7): Con nhỏ đến hết tháng 12/2026 (Tuần 17). Từ tháng 1/2027 (Tuần 18) hết chế độ con nhỏ
        if (
          (teacher.id === 'tch-av-7' || teacher.name === 'Nguyễn Thị Vân Anh') &&
          (d.type === 'ConNho' || d.name?.includes('Con nhỏ') || d.name?.includes('con nhỏ'))
        ) {
          if (weekNumber >= 18) return;
        }

        // Cô Lê Kim Ngân (tch-khtn-24): Con nhỏ đến hết 14/03/2027 (hết Tuần 26). Từ 2 tuần cuối tháng 3 (Tuần 27) đến hết năm học hết chế độ con nhỏ
        if (
          (teacher.id === 'tch-khtn-24' || teacher.name === 'Lê Kim Ngân') &&
          (d.type === 'ConNho' || d.name?.includes('Con nhỏ') || d.name?.includes('con nhỏ'))
        ) {
          if (weekNumber >= 27) return;
        }

        let red = d.reductionPeriods;
        const dType = d.type as string;
        if (dType === 'PhuTrachCNTT' || dType === 'CNTT' || d.name?.includes('CNTT') || d.name?.includes('Công nghệ thông tin')) {
          red = 3;
        } else if (red === undefined || red === null) {
          if (dType === 'ToTruong') red = 3;
          else if (dType === 'ToPho') red = 1;
          else if (dType === 'PhoCap') red = (teacher.id === 'tch-khtn-2' || teacher.name === 'Thái Văn Tiến' || teacher.id === 'tch-khtn-22' || teacher.name === 'Trần Phi Hải') ? 1 : 0;
          else if (dType === 'ThuKyHoiDong' || dType === 'ThuKyHDSP' || d.name?.includes('Thư ký')) red = 2;
          else if (dType === 'ConNho') red = 3;
          else if (dType === 'PhoBiThuDoan') red = 6;
          else if (dType === 'BiThuDoan') red = 12;
          else red = 0;
        }
        reductionPeriods += red;
        const label = dType === 'ToTruong' ? 'Tổ trưởng' :
                      dType === 'ToPho' ? 'Tổ phó' :
                      (dType === 'ThuKyHoiDong' || dType === 'ThuKyHDSP' || d.name?.includes('Thư ký')) ? 'Thư ký HĐSP' :
                      dType === 'PhoCap' ? 'Phổ cập' :
                      dType === 'ConNho' ? 'Con nhỏ' :
                      dType === 'PhoBiThuDoan' ? 'Phó Bí thư đoàn' :
                      dType === 'BiThuDoan' ? 'Bí thư đoàn' :
                      (dType === 'PhuTrachCNTT' || dType === 'CNTT' || d.name?.includes('CNTT') || d.name?.includes('Công nghệ thông tin')) ? 'Phụ trách CNTT' : d.name;
        if (!dutyList.includes(label)) {
          dutyList.push(label);
        }
      });
    } else {
      // Dự phòng khi chưa có mảng duties
      if (teacher.role === 'ToTruong' || teacher.code?.includes('(TT')) {
        if (!dutyList.includes('Tổ trưởng')) dutyList.push('Tổ trưởng');
        reductionPeriods += 3;
      } else if (teacher.role === 'ToPho' || teacher.code?.includes('(TP')) {
        if (!dutyList.includes('Tổ phó')) dutyList.push('Tổ phó');
        reductionPeriods += 1;
      }

      if (teacher.role === 'PhoBiThuDoan' || teacher.code?.includes('(PBT')) {
        if (teacher.id === 'tch-khtn-7' || teacher.name === 'Phan Thị Ngọc Thơ') {
          if (weekNumber >= 10) {
            if (!dutyList.includes('Phó Bí thư đoàn')) dutyList.push('Phó Bí thư đoàn');
            reductionPeriods += 6;
          }
        } else {
          if (!dutyList.includes('Phó Bí thư đoàn')) dutyList.push('Phó Bí thư đoàn');
          reductionPeriods += 6;
        }
      } else if (teacher.role === 'BiThuDoan' || teacher.code?.includes('(BT')) {
        if (!dutyList.includes('Bí thư đoàn')) dutyList.push('Bí thư đoàn');
        reductionPeriods += 12;
      }

      // Thầy Cao Văn Tùng: Sở GD&ĐT không cho phép quy đổi tiết cho phổ cập nên không tính giảm trừ

      if ((teacher.role === 'ConNho' || teacher.code?.toLowerCase().includes('con nhỏ')) && teacher.id !== 'tch-khtn-9' && teacher.name !== 'Trần Thị Kiều') {
        let validConNho = true;
        if ((teacher.id === 'tch-av-7' || teacher.name === 'Nguyễn Thị Vân Anh') && weekNumber >= 18) {
          validConNho = false;
        }
        if ((teacher.id === 'tch-khtn-24' || teacher.name === 'Lê Kim Ngân') && weekNumber >= 27) {
          validConNho = false;
        }
        if (validConNho) {
          if (!dutyList.includes('Con nhỏ')) dutyList.push('Con nhỏ');
          reductionPeriods += 3;
        }
      }
    }

    // 3. Giảm trừ tùy biến khác (nếu có)
    if (teacher.customReductionPeriods) {
      reductionPeriods += teacher.customReductionPeriods;
    }

    // Cô Lê Kim Ngân (tch-khtn-24): Thực hiện con nhỏ đến hết 14/03/2027 (hết Tuần 26). Từ 2 tuần cuối tháng 3 (Tuần 27) đến hết năm học hết chế độ con nhỏ
    if (teacher.id === 'tch-khtn-24' || teacher.name === 'Lê Kim Ngân') {
      if (weekNumber <= 26) {
        if (!dutyList.includes('Con nhỏ')) {
          dutyList.push('Con nhỏ');
          reductionPeriods += 3;
        }
      } else {
        const idx = dutyList.indexOf('Con nhỏ');
        if (idx !== -1) {
          dutyList.splice(idx, 1);
          reductionPeriods -= 3;
        }
      }
    }

    // Cô Nguyễn Thị Vân Anh (tch-av-7): Con nhỏ đến hết tháng 12/2026 (Tuần 17). Từ tháng 1/2027 (Tuần 18) đến hết năm học hết chế độ con nhỏ
    if (teacher.id === 'tch-av-7' || teacher.name === 'Nguyễn Thị Vân Anh') {
      if (weekNumber <= 17) {
        if (!dutyList.includes('Con nhỏ')) {
          dutyList.push('Con nhỏ');
          reductionPeriods += 3;
        }
      } else {
        const idx = dutyList.indexOf('Con nhỏ');
        if (idx !== -1) {
          dutyList.splice(idx, 1);
          reductionPeriods -= 3;
        }
      }
    }

    // 1/ Cô Phan Thị Ngọc Thơ (tch-khtn-7): Giữ nhiệm vụ Phó Bí thư đoàn trường, cộng 06 tiết kiêm nhiệm/tuần bắt đầu từ Tuần 10
    if (teacher.id === 'tch-khtn-7' || teacher.name === 'Phan Thị Ngọc Thơ') {
      if (weekNumber >= 10) {
        if (!dutyList.includes('Phó Bí thư đoàn')) {
          dutyList.push('Phó Bí thư đoàn');
          reductionPeriods += 6;
        }
      } else {
        const idx = dutyList.indexOf('Phó Bí thư đoàn');
        if (idx !== -1) {
          dutyList.splice(idx, 1);
          reductionPeriods -= 6;
        }
      }
    }

    // 2/ Thầy Võ Ngọc Đình Văn (tch-khtn-15):
    //    - Tuần 1..12 (TT 05): Cộng 08 tiết kiêm nhiệm/tuần (Hỗ trợ TPT Đội, ĐM 19t)
    //    - Từ Tuần 13 (TT 99): Chuyển sang chức danh "Phụ trách công tác Đội" với định mức 12 tiết/tuần, bỏ kiêm nhiệm (+0t)
    if (teacher.id === 'tch-khtn-15' || teacher.name === 'Võ Ngọc Đình Văn') {
      if (!isTT99) {
        if (!dutyList.includes('Hỗ trợ TPT Đội')) {
          dutyList.push('Hỗ trợ TPT Đội');
          reductionPeriods += 8;
        }
      } else {
        if (!dutyList.includes('Phụ trách công tác Đội')) {
          dutyList.push('Phụ trách công tác Đội');
        }
      }
    }

    // 3/ Thầy Trần Phước Hòa (tch-ls-6): Thư ký HĐSP tính kiêm nhiệm 02 tiết/tuần từ Tuần 01
    if (teacher.id === 'tch-ls-6' || teacher.name === 'Trần Phước Hòa') {
      if (!dutyList.includes('Thư ký HĐSP')) {
        dutyList.push('Thư ký HĐSP');
        reductionPeriods += 2;
      }
    }

    // Đảm bảo Thầy Cao Văn Tùng (tch-khtn-5): Sở không cho quy đổi tiết cho phổ cập
    if (teacher.id === 'tch-khtn-5' || teacher.name === 'Cao Văn Tùng') {
      const pcIdx = dutyList.indexOf('Phổ cập');
      if (pcIdx !== -1) {
        dutyList.splice(pcIdx, 1);
        reductionPeriods -= 4;
      }
    }

    // 3b/ Thầy Thái Văn Tiến (tch-khtn-2) & Thầy Trần Phi Hải (tch-khtn-22): Kiêm nhiệm Phổ cập 1 tiết/tuần đủ 35 tuần
    if (
      teacher.id === 'tch-khtn-2' ||
      teacher.name === 'Thái Văn Tiến' ||
      teacher.id === 'tch-khtn-22' ||
      teacher.name === 'Trần Phi Hải'
    ) {
      if (!dutyList.includes('Phổ cập')) {
        dutyList.push('Phổ cập');
        reductionPeriods += 1;
      }
    }

    // 4/ Thầy Nguyễn Trung Hiếu (tch-av-2): Nhận nhiệm vụ phụ trách CNTT được tính 3 tiết/tuần từ Tuần 10
    //    Riêng trong Dự thảo HK2 (isDraftContext): thôi kiêm nhiệm CNTT từ Tuần 19 (đã có NV hợp đồng CNTT mới)
    if (teacher.id === 'tch-av-2' || teacher.name === 'Nguyễn Trung Hiếu') {
      if (isDraftContext && weekNumber >= 19) {
        const idx = dutyList.indexOf('Phụ trách CNTT');
        if (idx !== -1) {
          dutyList.splice(idx, 1);
          reductionPeriods -= 3;
        }
        const stoppedLabel = 'Thôi kiêm nhiệm CNTT từ Tuần 19 (có NV hợp đồng mới)';
        if (!dutyList.includes(stoppedLabel)) {
          dutyList.push(stoppedLabel);
        }
      } else if (weekNumber >= 10) {
        if (!dutyList.includes('Phụ trách CNTT')) {
          dutyList.push('Phụ trách CNTT');
          reductionPeriods += 3;
        }
      } else {
        const idx = dutyList.indexOf('Phụ trách CNTT');
        if (idx !== -1) {
          dutyList.splice(idx, 1);
          reductionPeriods -= 3;
        }
      }
    }

    // 4. Giáo viên chủ nhiệm (GVCN: +4 tiết/tuần không phân biệt cấp THPT hay THCS)
    if (isHomeroom) {
      if (!dutyList.includes('GVCN')) dutyList.push('GVCN');
      reductionPeriods += 4;
    }
  }

  // Convert groups into rows
  const rows: TeacherSubjectRow[] = [];
  // Sort order: Core subjects first, then Chuyên đề học tập, then HĐTNHN
  const sortedGroupEntries = Array.from(groups.entries()).sort((a, b) => {
    const isCdMonA = a[0].startsWith('Chuyên đề học tập');
    const isCdMonB = b[0].startsWith('Chuyên đề học tập');
    const isHdA = a[0].includes('Hoạt động trải nghiệm') || a[0].includes('HĐTNHN');
    const isHdB = b[0].includes('Hoạt động trải nghiệm') || b[0].includes('HĐTNHN');

    if (isCdMonA && !isCdMonB && !isHdB) return 1;
    if (!isCdMonA && isCdMonB && !isHdA) return -1;
    if (isHdA && !isHdB) return 1;
    if (!isHdA && isHdB) return -1;
    return a[0].localeCompare(b[0], 'vi');
  });

  for (const [subName, g] of sortedGroupEntries) {
    // Sort class names (e.g. 10CB1, 10CB4, 11CB1, 12CB2, ...)
    const sortedClasses = Array.from(g.classes).sort((a, b) => {
      const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
      if (numA !== numB) return numA - numB;
      return a.localeCompare(b, 'vi');
    });

    rows.push({
      classes: sortedClasses.join(', '),
      classList: sortedClasses,
      subject: subName,
      periods: g.periods,
    });
  }

  const teachingAddition = WEEKLY_TEACHING_ADDITIONS[teacher.id]?.[weekNumber] || 0;
  if (teachingAddition > 0) {
    if (teacher.id === 'tch-t-2' || teacher.name.includes('Quốc Huy') || teacher.code?.includes('Huy.TQ')) {
      const mathRow = rows.find((row) => row.subject === 'Toán' || row.subject.includes('Toán'));
      if (mathRow) {
        if (mathRow.periods < 12) {
          mathRow.periods += teachingAddition;
          if (!mathRow.classes.includes('9A7')) {
            mathRow.classes = mathRow.classes ? `${mathRow.classes}, 9A7` : '9A7';
          }
        }
      } else {
        rows.push({
          classes: '9A7',
          classList: ['9A7'],
          subject: 'Toán',
          periods: teachingAddition,
        });
      }
    } else {
      const languageArtsRow = rows.find((row) => row.subject === 'Ngữ văn');
      if (languageArtsRow) {
        languageArtsRow.periods += teachingAddition;
      } else {
        rows.push({
          classes: 'Toàn trường',
          classList: ['Toàn trường'],
          subject: 'Ngữ văn',
          periods: teachingAddition,
        });
      }
    }
  }

  const teachingPeriods = rows.reduce((sum, r) => sum + r.periods, 0);
  let totalPeriods = teachingPeriods + reductionPeriods;
  let weeklyBalance = totalPeriods - standardPeriods;

  // Trường hợp đặc biệt: Thầy Thái Văn Tiến học Trung cấp chính trị (TT 05: 19t T1-12; TT 99: 20t T13+)
  // Trong các tuần đi học, Thầy Tiến được tính đủ tiết định mức tuần dù thực tế không đi dạy, cộng thêm +1 tiết/tuần Phổ cập (đủ 35 tuần).
  const isTien = teacher.id === 'tch-khtn-2' || teacher.name === 'Thái Văn Tiến';
  if (isTien && !THAY_TIEN_AT_HOME_WEEKS.has(weekNumber)) {
    const tienLabel = `Đi học TC Chính trị (tính đủ ${standardPeriods}t ĐM theo ${isTT99 ? 'TT 99' : 'TT 05'} + 1t Phổ cập)`;
    dutyList.length = 0;
    dutyList.push('Phổ cập', tienLabel);
    reductionPeriods = 1;
    totalPeriods = standardPeriods + 1;
    weeklyBalance = 1;
  }

  // Trường hợp đặc biệt (CHỈ trong Dự thảo): Cô Lê Thị Ngọc Tuyền (tch-av-1) nghỉ hộ sản từ tháng 4 (Tuần 30: 05/04/2027 – Tuần 35: 15/05/2027)
  // Miễn định mức tuần và không tính kiêm nhiệm Tổ trưởng trong thời gian nghỉ hộ sản; toàn bộ tiết dạy đã chuyển cho GV dạy thay.
  const isTuyenMaternityDraft =
    isDraftContext &&
    (teacher.id === 'tch-av-1' || teacher.name === 'Lê Thị Ngọc Tuyền') &&
    weekNumber >= 30;
  let effectiveStandardPeriods = standardPeriods;
  if (isTuyenMaternityDraft) {
    dutyList.length = 0;
    dutyList.push('Nghỉ hộ sản (từ Tuần 30 — 05/04/2027, miễn ĐM & kiêm nhiệm TT)');
    reductionPeriods = 0;
    effectiveStandardPeriods = 0;
    totalPeriods = teachingPeriods;
    weeklyBalance = totalPeriods - effectiveStandardPeriods;
  }

  return {
    rows,
    duties: dutyList.length > 0 ? dutyList.join(', ') : '—',
    dutyList,
    reductionPeriods,
    teachingPeriods,
    totalPeriods,
    standardPeriods: effectiveStandardPeriods,
    weeklyBalance,
    level,
  };
}

const EXAM_DEDUCTION_ROUND_WEEK: Record<ExamDeductionRoundKey, number> = {
  gk1: 9,  // Giữa kỳ 1 (trước điều chỉnh Địa lí tuần 13)
  ck1: 18, // Cuối kỳ 1 (sau điều chỉnh Địa lí tuần 13)
  gk2: 27, // Giữa kỳ 2
  ck2: 35, // Cuối kỳ 2 (dùng tuần 35 để có đủ lớp Địa lí khối 9 vì T34 DIA_9_WEEKS=0)
};

function resolveDeductionSlotTeacherId(
  slot: TimetableSlot,
  teacherIdsByName: Map<string, string[]>
): string | null {
  if (slot.teacherId) return slot.teacherId;
  const normalizedName = (slot.teacherName || '').toLowerCase().trim();
  const normalizedCode = (slot.teacherCode || '').toLowerCase().trim();
  if (
    normalizedName === 'nguyễn hiền vi' ||
    normalizedName === 'hiền vi' ||
    normalizedCode === 'vi.nh' ||
    normalizedCode === 'hiền vi'
  ) {
    return 'tch-v-tk-vi';
  }
  const matched = teacherIdsByName.get(normalizedName);
  return matched && matched.length > 0 ? matched[0] : null;
}

function getExamDeductionRuleForSlot(
  slot: TimetableSlot,
  classMap: Map<string, ClassGroup>,
  roundKey: ExamDeductionRoundKey
): { subjectKey: string; subjectLabel: string; deductionPerClass: number } | null {
  const className = (slot.className || classMap.get(slot.classId)?.name || '').trim();
  if (!className) return null;

  const cls = classMap.get(slot.classId);
  const isThpt =
    cls?.level === 'THPT' ||
    cls?.grade === '10' ||
    cls?.grade === '11' ||
    cls?.grade === '12' ||
    /^(10|11|12)/.test(className);

  const sid = (slot.subjectId || '').toLowerCase().trim();
  const sname = (slot.subjectName || '').toLowerCase().trim();

  if (
    (!sid && !sname) ||
    sname.includes('chuyên đề') ||
    sid === 'sub-hdtn-cd' ||
    sid.includes('hdtn') ||
    sname.includes('hđtnhn') ||
    sname.includes('hoạt động trải nghiệm') ||
    sid === 'sub-chao-co' ||
    sid === 'sub-shl' ||
    sname.includes('chào cờ') ||
    sname.includes('sinh hoạt')
  ) {
    return null;
  }

  if (!isThpt) {
    // THCS: Ngữ văn (-2), Toán (-2), GDCD (-1), LS&ĐL trừ GV Địa lí (-1), Tiếng Anh (-1),
    // KHTN Khối 6-7 (-2 cho 1 GV dạy), Khối 8 (-1/môn: GK1 Lý+Hóa, CK1 Sinh+Hóa, GK2 Lý+Sinh, CK2 Sinh+Hóa),
    // Khối 9 (-1/môn cả 4 đợt: Lý+Hóa).
    if (sid === 'sub-van' || sname === 'ngữ văn' || sname === 'văn') {
      return { subjectKey: 'van', subjectLabel: 'Ngữ văn', deductionPerClass: 2 };
    }
    if (sid === 'sub-toan' || sname === 'toán' || sname === 'toán học') {
      return { subjectKey: 'toan', subjectLabel: 'Toán', deductionPerClass: 2 };
    }
    if (sid === 'sub-gdcd' || sname.includes('giáo dục công dân') || sname === 'gdcd') {
      return { subjectKey: 'gdcd', subjectLabel: 'GDCD', deductionPerClass: 1 };
    }
    if (
      sid !== 'sub-su' &&
      (sid === 'sub-dia' ||
        sid === 'sub-lsdl-cs' ||
        sname === 'địa lí' ||
        sname === 'địa lý' ||
        sname === 'lịch sử và địa lí')
    ) {
      return { subjectKey: 'lsdl_dia', subjectLabel: 'LS&ĐL (Địa)', deductionPerClass: 1 };
    }
    if (sid === 'sub-anh' || sid === 'sub-av' || sname.includes('tiếng anh') || sname === 'anh văn') {
      return { subjectKey: 'anh', subjectLabel: 'Tiếng Anh', deductionPerClass: 1 };
    }

    const grade = (cls?.grade || className.match(/^(\d+)/)?.[1] || '').trim();
    if (grade === '6' || grade === '7') {
      if (
        sid === 'sub-khtn-cs' ||
        sid === 'sub-khtn' ||
        sname.includes('khoa học tự nhiên') ||
        sname === 'khtn'
      ) {
        return { subjectKey: 'khtn', subjectLabel: 'KHTN', deductionPerClass: 2 };
      }
      return null;
    }

    const isLi = sid === 'sub-li' || sid === 'sub-ly' || sname.includes('vật lí') || sname.includes('vật lý');
    const isHoa = sid === 'sub-hoa' || sname.includes('hóa học');
    const isSinh = sid === 'sub-sinh' || sname.includes('sinh học');

    if (grade === '8') {
      if (isLi && (roundKey === 'gk1' || roundKey === 'gk2')) {
        return { subjectKey: 'khtn_li', subjectLabel: 'KHTN (Lý)', deductionPerClass: 1 };
      }
      if (isHoa && (roundKey === 'gk1' || roundKey === 'ck1' || roundKey === 'ck2')) {
        return { subjectKey: 'khtn_hoa', subjectLabel: 'KHTN (Hóa)', deductionPerClass: 1 };
      }
      if (isSinh && (roundKey === 'ck1' || roundKey === 'gk2' || roundKey === 'ck2')) {
        return { subjectKey: 'khtn_sinh', subjectLabel: 'KHTN (Sinh)', deductionPerClass: 1 };
      }
      return null;
    }

    if (grade === '9') {
      if (isLi) {
        return { subjectKey: 'khtn_li', subjectLabel: 'KHTN (Lý)', deductionPerClass: 1 };
      }
      if (isHoa) {
        return { subjectKey: 'khtn_hoa', subjectLabel: 'KHTN (Hóa)', deductionPerClass: 1 };
      }
      return null;
    }

    return null;
  }

  // THPT: Ngữ văn (-2), Toán (-2); Tiếng Anh, Lịch sử, Tin học, Vật lí, Địa lí, GDKT&PL, Hóa học, Sinh học, Công nghệ (-1)
  if (sid === 'sub-van' || sname === 'ngữ văn' || sname === 'văn') {
    return { subjectKey: 'van', subjectLabel: 'Ngữ văn', deductionPerClass: 2 };
  }
  if (sid === 'sub-toan' || sname === 'toán' || sname === 'toán học') {
    return { subjectKey: 'toan', subjectLabel: 'Toán', deductionPerClass: 2 };
  }
  if (sid === 'sub-anh' || sid === 'sub-av' || sname.includes('tiếng anh') || sname === 'anh văn') {
    return { subjectKey: 'anh', subjectLabel: 'Tiếng Anh', deductionPerClass: 1 };
  }
  if (sid === 'sub-su' || sname === 'lịch sử') {
    return { subjectKey: 'su', subjectLabel: 'Lịch sử', deductionPerClass: 1 };
  }
  if (sid === 'sub-tin' || sname === 'tin học' || sname === 'tin') {
    return { subjectKey: 'tin', subjectLabel: 'Tin học', deductionPerClass: 1 };
  }
  if (sid === 'sub-li' || sid === 'sub-ly' || sname.includes('vật lí') || sname.includes('vật lý')) {
    return { subjectKey: 'li', subjectLabel: 'Vật lí', deductionPerClass: 1 };
  }
  if (sid === 'sub-dia' || sname === 'địa lí' || sname === 'địa lý') {
    return { subjectKey: 'dia', subjectLabel: 'Địa lí', deductionPerClass: 1 };
  }
  if (sid === 'sub-ktpl' || sid === 'sub-gdktpl' || sname.includes('kinh tế') || sname.includes('gdkt')) {
    return { subjectKey: 'ktpl', subjectLabel: 'GDKT&PL', deductionPerClass: 1 };
  }
  if (sid === 'sub-hoa' || sname.includes('hóa học')) {
    return { subjectKey: 'hoa', subjectLabel: 'Hóa học', deductionPerClass: 1 };
  }
  if (sid === 'sub-sinh' || sname.includes('sinh học')) {
    return { subjectKey: 'sinh', subjectLabel: 'Sinh học', deductionPerClass: 1 };
  }
  if (sid === 'sub-cn' || sname.includes('công nghệ') || sname.includes('c.nghệ')) {
    return { subjectKey: 'cn', subjectLabel: 'Công nghệ', deductionPerClass: 1 };
  }

  return null;
}

function calculateAutoExamDeductionsForRoundWeek(
  slots: TimetableSlot[],
  classMap: Map<string, ClassGroup>,
  teacherIdsByName: Map<string, string[]>,
  roundKey: ExamDeductionRoundKey
): Map<string, { amount: number; detail: string }> {
  const seenClassSubject = new Set<string>();
  const byTeacher = new Map<
    string,
    { amount: number; subjects: Map<string, { classes: string[]; perClass: number }> }
  >();

  for (const slot of slots) {
    const rule = getExamDeductionRuleForSlot(slot, classMap, roundKey);
    if (!rule) continue;
    const teacherId = resolveDeductionSlotTeacherId(slot, teacherIdsByName);
    if (!teacherId) continue;

    const className = (slot.className || classMap.get(slot.classId)?.name || '').trim();
    const cls = classMap.get(slot.classId);
    const level =
      cls?.level === 'THPT' || /^(10|11|12)/.test(className) ? 'THPT' : 'THCS';

    const dedupKey = `${level}|${className}|${rule.subjectKey}`;
    if (seenClassSubject.has(dedupKey)) continue;
    seenClassSubject.add(dedupKey);

    let entry = byTeacher.get(teacherId);
    if (!entry) {
      entry = { amount: 0, subjects: new Map() };
      byTeacher.set(teacherId, entry);
    }
    entry.amount += rule.deductionPerClass;
    let subEntry = entry.subjects.get(rule.subjectLabel);
    if (!subEntry) {
      subEntry = { classes: [], perClass: rule.deductionPerClass };
      entry.subjects.set(rule.subjectLabel, subEntry);
    }
    subEntry.classes.push(className);
  }

  const out = new Map<string, { amount: number; detail: string }>();
  byTeacher.forEach((entry, teacherId) => {
    const parts: string[] = [];
    entry.subjects.forEach((sub, label) => {
      const sortedCls = [...sub.classes].sort((a, b) => a.localeCompare(b, 'vi'));
      const subTotal = sortedCls.length * sub.perClass;
      parts.push(`${label}: ${sortedCls.join(', ')} (-${subTotal}t)`);
    });
    out.set(teacherId, {
      amount: roundPeriods(entry.amount),
      detail: parts.join('; '),
    });
  });
  return out;
}

/**
 * Calculate all actual teaching workloads for all teachers across weeks
 */
export function calculateAllActualWorkloads(
  selectedWeek: number,
  teachers: Teacher[],
  departments: Department[],
  classes: ClassGroup[],
  subjects: Subject[],
  config: SchoolConfig,
  weeklyTimetables?: Record<number, SchoolTimetable>,
  fallbackTimetable?: SchoolTimetable,
  totalWeeksInSemester: number = 18,
  manualAdjustments: Record<string, number> = {},
  startWeek: number = 1,
  endWeek?: number,
  examProctoringMap?: ExamProctoringPeriodsMap
): TeacherActualWorkload[] {
  const effectiveEndWeek = endWeek || (startWeek === 19 ? 35 : startWeek + totalWeeksInSemester - 1);
  const totalWeeksInThisSemester = effectiveEndWeek - startWeek + 1;
  const activeProctoringMap = examProctoringMap ?? loadExamProctoringPeriods(config.academicYear);

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const homeroomMap = new Map<string, ClassGroup>();
  classes.forEach((c) => {
    if (c.homeroomTeacherId) {
      homeroomMap.set(c.homeroomTeacherId, c);
    }
  });

  const deptMap = new Map(departments.map((d) => [d.id, d.name]));

  // Identify Draft Sandbox context so draft-only maternity leave rules do not alter Official Số tiết thực dạy
  const isDraftContext =
    fallbackTimetable?.id === 'draft-master-timetable' ||
    Boolean(
      weeklyTimetables &&
        Object.values(weeklyTimetables).some((t) => t?.id?.startsWith('draft-'))
    );

  // Cache slots per week to avoid redundant queries
  const weekSlotsCache = new Map<number, TimetableSlot[]>();
  for (let w = startWeek; w <= effectiveEndWeek; w++) {
    weekSlotsCache.set(
      w,
      getSlotsForWeek(w, weeklyTimetables, fallbackTimetable, { teachers })
    );
  }
  // Also ensure selectedWeek and the 4 periodic exam deduction representative weeks are cached
  const extraWeeks = [
    selectedWeek,
    EXAM_DEDUCTION_ROUND_WEEK.gk1,
    EXAM_DEDUCTION_ROUND_WEEK.ck1,
    EXAM_DEDUCTION_ROUND_WEEK.gk2,
    EXAM_DEDUCTION_ROUND_WEEK.ck2,
  ];
  for (const w of extraWeeks) {
    if (!weekSlotsCache.has(w)) {
      weekSlotsCache.set(
        w,
        getSlotsForWeek(w, weeklyTimetables, fallbackTimetable, { teachers })
      );
    }
  }

  const teacherIdsByName = new Map<string, string[]>();
  teachers.forEach((teacher) => {
    const normalizedName = teacher.name.toLowerCase().trim();
    const matchingIds = teacherIdsByName.get(normalizedName) || [];
    matchingIds.push(teacher.id);
    teacherIdsByName.set(normalizedName, matchingIds);
  });

  const autoDeductionsByRound: Record<
    ExamDeductionRoundKey,
    Map<string, { amount: number; detail: string }>
  > = {
    gk1: calculateAutoExamDeductionsForRoundWeek(
      weekSlotsCache.get(EXAM_DEDUCTION_ROUND_WEEK.gk1) || [],
      classMap,
      teacherIdsByName,
      'gk1'
    ),
    ck1: calculateAutoExamDeductionsForRoundWeek(
      weekSlotsCache.get(EXAM_DEDUCTION_ROUND_WEEK.ck1) || [],
      classMap,
      teacherIdsByName,
      'ck1'
    ),
    gk2: calculateAutoExamDeductionsForRoundWeek(
      weekSlotsCache.get(EXAM_DEDUCTION_ROUND_WEEK.gk2) || [],
      classMap,
      teacherIdsByName,
      'gk2'
    ),
    ck2: calculateAutoExamDeductionsForRoundWeek(
      weekSlotsCache.get(EXAM_DEDUCTION_ROUND_WEEK.ck2) || [],
      classMap,
      teacherIdsByName,
      'ck2'
    ),
  };

  const teacherSlotsByWeek = new Map<number, Map<string, TimetableSlot[]>>();
  weekSlotsCache.forEach((slots, weekNumber) => {
    const slotsByTeacher = new Map<string, TimetableSlot[]>();
    slots.forEach((slot) => {
      const matchingTeacherIds = new Set<string>();
      if (slot.teacherId) matchingTeacherIds.add(slot.teacherId);

      const normalizedName = (slot.teacherName || '').toLowerCase().trim();
      teacherIdsByName.get(normalizedName)?.forEach((teacherId) => matchingTeacherIds.add(teacherId));

      const normalizedCode = (slot.teacherCode || '').toLowerCase().trim();
      if (
        normalizedName === 'nguyễn hiền vi' ||
        normalizedName === 'hiền vi' ||
        normalizedCode === 'vi.nh' ||
        normalizedCode === 'hiền vi'
      ) {
        matchingTeacherIds.add('tch-v-tk-vi');
      }

      matchingTeacherIds.forEach((teacherId) => {
        const teacherSlots = slotsByTeacher.get(teacherId) || [];
        teacherSlots.push(slot);
        slotsByTeacher.set(teacherId, teacherSlots);
      });
    });
    teacherSlotsByWeek.set(weekNumber, slotsByTeacher);
  });

  const results: TeacherActualWorkload[] = [];

  for (const teacher of teachers) {
    const deptName = deptMap.get(teacher.departmentId) || 'Chưa phân tổ';
    const callingName = teacher.name.trim().split(/\s+/).pop() || teacher.name;

    // Calculate details for selected week
    const currentWeekSlots = teacherSlotsByWeek.get(selectedWeek)?.get(teacher.id) || [];
    const weekData = calculateTeacherSingleWeek(
      teacher,
      selectedWeek,
      currentWeekSlots,
      classes,
      departments,
      config,
      classMap,
      homeroomMap,
      isDraftContext
    );

    // Calculate multi-week statistics across the semester weeks
    const weeklyTotals: Record<number, number> = {};
    const weeklyTeaching: Record<number, number> = {};
    const weeklyBalances: Record<number, number> = {};
    let semesterTotalTeaching = 0;
    let semesterReductionPeriodsSum = 0;
    let semesterTotalPeriods = 0;
    let semesterRequiredPeriodsSum = 0;
    let cumulativeBalanceToSelectedWeek = 0;

    for (let w = startWeek; w <= effectiveEndWeek; w++) {
      const wSlots = teacherSlotsByWeek.get(w)?.get(teacher.id) || [];
      const wData = w === selectedWeek
        ? weekData
        : calculateTeacherSingleWeek(
            teacher,
            w,
            wSlots,
            classes,
            departments,
            config,
            classMap,
            homeroomMap,
            isDraftContext
          );
      weeklyTotals[w] = wData.totalPeriods;
      weeklyTeaching[w] = wData.teachingPeriods;
      weeklyBalances[w] = wData.weeklyBalance;
      semesterTotalTeaching += wData.teachingPeriods;
      semesterReductionPeriodsSum += wData.reductionPeriods;
      semesterTotalPeriods += wData.totalPeriods;
      semesterRequiredPeriodsSum += wData.standardPeriods;

      if (w <= selectedWeek) {
        cumulativeBalanceToSelectedWeek += wData.weeklyBalance;
      }
    }

    // Apply manual adjustment (if any e.g. compensatory teaching, substitution)
    const extraAdjustment = manualAdjustments[teacher.id] || 0;
    cumulativeBalanceToSelectedWeek = roundPeriods(cumulativeBalanceToSelectedWeek + extraAdjustment);

    // Apply exam proctoring, BDHSG & TN periods (GK1, CK1, GK2, CK2, BDHSG, TN)
    const procRec = activeProctoringMap[teacher.id] || {};
    const procGk1 = roundPeriods(Number(procRec.gk1) || 0);
    const procCk1 = roundPeriods(Number(procRec.ck1) || 0);
    const procGk2 = roundPeriods(Number(procRec.gk2) || 0);
    const procCk2 = roundPeriods(Number(procRec.ck2) || 0);
    const procBdhsg = roundPeriods(Number(procRec.bdhsg) || 0);
    const procTn = roundPeriods(Number(procRec.tn) || 0);
    const procTotal = roundPeriods(procGk1 + procCk1 + procGk2 + procCk2 + procBdhsg + procTn);

    let examInRange = 0;
    if (startWeek === 1 && effectiveEndWeek >= 35) {
      examInRange = procTotal;
    } else if (startWeek === 1 && effectiveEndWeek === 18) {
      examInRange = roundPeriods(procGk1 + procCk1);
    } else if (startWeek === 19 && effectiveEndWeek >= 35) {
      examInRange = roundPeriods(procGk2 + procCk2 + procBdhsg + procTn);
    }

    // Apply periodic exam class deductions (Trừ tiết kiểm tra định kỳ: GK1, CK1, GK2, CK2)
    const deductionRounds: ExamDeductionRoundKey[] = ['gk1', 'ck1', 'gk2', 'ck2'];
    const autoDeductValues = {} as Record<ExamDeductionRoundKey, number>;
    const deductDetails = {} as Record<ExamDeductionRoundKey, string>;
    const deductIsManual = {} as Record<ExamDeductionRoundKey, boolean>;
    const finalDeductValues = {} as Record<ExamDeductionRoundKey, number>;

    for (const rk of deductionRounds) {
      const autoInfo = autoDeductionsByRound[rk].get(teacher.id);
      const autoAmt = roundPeriods(autoInfo?.amount || 0);
      const fieldKey = DEDUCTION_FIELD_BY_ROUND[rk];
      const manualVal = procRec[fieldKey];
      const hasManual = manualVal !== undefined && manualVal !== null && Number.isFinite(Number(manualVal));

      autoDeductValues[rk] = autoAmt;
      deductIsManual[rk] = hasManual;
      finalDeductValues[rk] = hasManual ? roundPeriods(Math.max(0, Number(manualVal))) : autoAmt;
      deductDetails[rk] = autoInfo?.detail || '';
    }

    const deductTotal = roundPeriods(
      finalDeductValues.gk1 + finalDeductValues.ck1 + finalDeductValues.gk2 + finalDeductValues.ck2
    );

    let deductInRange = 0;
    if (startWeek === 1 && effectiveEndWeek >= 35) {
      deductInRange = deductTotal;
    } else if (startWeek === 1 && effectiveEndWeek === 18) {
      deductInRange = roundPeriods(finalDeductValues.gk1 + finalDeductValues.ck1);
    } else if (startWeek === 19 && effectiveEndWeek >= 35) {
      deductInRange = roundPeriods(finalDeductValues.gk2 + finalDeductValues.ck2);
    }

    semesterTotalTeaching = roundPeriods(semesterTotalTeaching);
    const semesterReductionPeriods = roundPeriods(semesterReductionPeriodsSum);
    semesterTotalPeriods = roundPeriods(semesterTotalPeriods + examInRange - deductInRange);

    const semesterRequiredPeriods = roundPeriods(semesterRequiredPeriodsSum);
    const semesterBalance = roundPeriods(
      semesterTotalPeriods - semesterRequiredPeriods + extraAdjustment
    );

    results.push({
      teacherId: teacher.id,
      teacherName: teacher.name,
      callingName,
      teacherCode: teacher.code,
      departmentId: teacher.departmentId,
      departmentName: deptName,
      campus: teacher.campus || (weekData.level === 'THPT' ? 'THPTDBK' : 'THCSDBK'),
      level: weekData.level,
      role: teacher.role,
      rows: weekData.rows,
      duties: weekData.duties,
      dutyList: weekData.dutyList,
      reductionPeriods: weekData.reductionPeriods,
      teachingPeriods: weekData.teachingPeriods,
      totalPeriods: weekData.totalPeriods,
      standardPeriods: weekData.standardPeriods,
      weeklyBalance: weekData.weeklyBalance,
      cumulativeBalance: cumulativeBalanceToSelectedWeek,
      weeklyTotals,
      weeklyTeaching,
      weeklyBalances,
      semesterTotalTeaching,
      semesterReductionPeriods,
      semesterTotalPeriods,
      semesterRequiredPeriods,
      semesterBalance,
      examProctoring: {
        gk1: procGk1,
        ck1: procCk1,
        gk2: procGk2,
        ck2: procCk2,
        bdhsg: procBdhsg,
        tn: procTn,
        total: procTotal,
        inRange: examInRange,
      },
      examDeductions: {
        gk1: finalDeductValues.gk1,
        ck1: finalDeductValues.ck1,
        gk2: finalDeductValues.gk2,
        ck2: finalDeductValues.ck2,
        total: deductTotal,
        inRange: deductInRange,
        auto: autoDeductValues,
        details: deductDetails,
        isManual: deductIsManual,
      },
    });
  }

  return results;
}

/**
 * Export Actual Teaching Hours table to Excel matching the exact visual format
 * and formal Vietnamese administrative document structure (Nghị định 30/2020/NĐ-CP)
 * including Department info, STT, "Ký xác nhận" column, and formal signature block.
 */
export async function exportActualWeeklyExcel(
  selectedWeek: number,
  workloads: TeacherActualWorkload[],
  config: SchoolConfig,
  useShortName: boolean = true,
  deptName?: string,
  scopeLabel?: string,
  leaderName?: string
): Promise<void> {
  return exportExecutiveWeeklyExcel(
    selectedWeek,
    workloads,
    config,
    useShortName,
    deptName,
    scopeLabel,
    leaderName
  );
}

/**
 * Export Multi-Week Summary Matrix to Excel (Showing Weekly Balances & Semester Totals)
 * Full 35-week executive spreadsheet with color-coded balances, KPI summary, zebra striping, and print layout.
 */
export async function exportActualMultiWeekExcel(
  workloads: TeacherActualWorkload[],
  totalWeeks: number,
  config: SchoolConfig,
  startWeek: number = 1,
  endWeek?: number,
  semesterName: string = 'Học kỳ 1'
): Promise<void> {
  return exportExecutiveMultiWeekExcel(
    workloads,
    totalWeeks,
    config,
    startWeek,
    endWeek,
    semesterName
  );
}

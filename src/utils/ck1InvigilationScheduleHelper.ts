import ExcelJS from 'exceljs';
import { ClassGroup, SchoolConfig, SchoolTimetable, Teacher, TimetableSlot } from '../types';
import { ExamProctoringPeriodsMap, roundPeriods } from './examProctoringPeriodsHelper';

export type Ck1CampusKey = 'THPTDBK' | 'THCSDBK' | 'THCSTK';
export type Ck1SeatRole = 'ROOM' | 'HALLWAY';
export type Ck1Session = 'Sáng' | 'Chiều';
export type Ck1RoomCapacityPreset = 24 | 25 | 26 | 28;

export interface Ck1ThptSlotDef {
  id: string;
  order: number;
  dayOfWeek: string;
  dateStr: string;
  session: Ck1Session;
  gradeGroup: 'K11_12' | 'K10';
  slotIndexInSession: 1 | 2;
  subjectKey: string;
  subjectLabel: string;
  timeDisplay: string;
  durationDisplay: string;
  // Khối 11 & 12 (nếu gradeGroup === 'K11_12')
  k11Minutes?: number;
  k11StudentsDefault?: number;
  k11SubjectId?: string;
  k12Minutes?: number;
  k12StudentsDefault?: number;
  k12SubjectId?: string;
  // Khối 10 (nếu gradeGroup === 'K10')
  k10Minutes?: number;
  k10StudentsDefault?: number;
  k10SubjectId?: string;
  note?: string;
}

export interface Ck1ThcsSubjectDef {
  key: string;
  order: number;
  dayOfWeek: string;
  dateStr: string;
  slotIndexInSession: 1 | 2;
  subjectLabel: string;
  shortLabel: string;
  morningTime: string;
  afternoonTime: string;
  durationMinutes: number;
  periods: number;
  note?: string;
}

export interface Ck1Seat {
  seatId: string;
  campusKey: Ck1CampusKey;
  slotKey: string; // Duy nhất theo thời điểm + ca thi tại mỗi điểm trường (không được trùng GV cùng slotKey)
  slotLabel: string;
  dayOfWeek: string;
  dateStr: string;
  session: Ck1Session;
  slotIndexInSession: 1 | 2;
  gradeLabel: string;
  subjectLabel: string;
  roomLabel: string; // VD: P11.1, P12.3, P10.2, HL1, P.01
  role: Ck1SeatRole;
  durationMinutes: number;
  periods: number; // Chính xác durationMinutes / 45
  teacherId: string;
  teacherName: string;
}

export interface Ck1TeacherAudit {
  teacherId: string;
  teacherName: string;
  campusKey: Ck1CampusKey;
  targetPeriods: number;
  assignedPeriods: number;
  deltaPeriods: number; // assigned - target
  roomCount: number;
  hallwayCount: number;
  conflictCount: number;
  seats: Ck1Seat[];
}

export interface Ck1ThptRoomConfig {
  k10?: number;
  k11?: number;
  k12?: number;
}

export type Ck1ThptRoomsMap = Record<string, Ck1ThptRoomConfig>;

export interface Ck1SubjectCoverageTeacher {
  teacherId: string;
  teacherName: string;
  teachesPreferredGrade: boolean;
  taughtGradesLabel: string;
}

export interface Ck1SubjectCoverageItem {
  reqKey: string;
  label: string;
  isEnglish?: boolean;
  minRequired: number;
  totalEligibleSubjectTeachers: number;
  assignedTeachers: Ck1SubjectCoverageTeacher[];
}

export interface Ck1ThptSlotComputed {
  def: Ck1ThptSlotDef;
  roomsK10: number;
  roomsK11: number;
  roomsK12: number;
  hallwayCount: number;
  hallwayMinutes: number;
  hallwayPeriodsEach: number;
  totalSlotPeriods: number;
  k10Students: number;
  k11Students: number;
  k12Students: number;
  seats: Ck1Seat[];
  leavingAfterM1: Array<{ teacherId: string; teacherName: string }>;
  joiningAtM2: Array<{ teacherId: string; teacherName: string }>;
  subjectCoverage?: Ck1SubjectCoverageItem[];
}

export interface Ck1ThcsRoomRow {
  gradeNumber: number;
  roomNumber: number;
  roomLabel: string;
  shift: 'K8_9' | 'K6_7';
  session: Ck1Session;
  gradeLabel: string;
  classHint: string;
  seatsBySubjectKey: Record<string, Ck1Seat>;
}

export interface Ck1CampusPlan {
  campusKey: Ck1CampusKey;
  campusLabel: string;
  totalTargetPeriods: number;
  totalRequiredPeriods: number;
  totalAssignedPeriods: number;
  totalDeltaPeriods: number;
  totalRoomPeriods: number;
  totalHallwayPeriods: number;
  maxAbsTeacherDelta: number;
  meanAbsTeacherDelta: number;
  exactOrNearCount: number; // |delta| <= 0.35
  conflictCount: number;
  teacherAudits: Ck1TeacherAudit[];
  seats: Ck1Seat[];
  // THPT specific
  thptSlots?: Ck1ThptSlotComputed[];
  // THCS specific
  thcsRooms?: Ck1ThcsRoomRow[];
  thcsK89Count?: number;
  thcsK67Count?: number;
  thcsSubjectCoverageByShift?: Record<'K8_9' | 'K6_7', Record<string, Ck1SubjectCoverageItem[]>>;
}

export interface Ck1FullSchedulePlan {
  academicYear: string;
  generatedAt: number;
  thptRoomsMap: Ck1ThptRoomsMap;
  campuses: Record<Ck1CampusKey, Ck1CampusPlan>;
  totalConflicts: number;
}

// ============================================================
// 1. DỮ LIỆU LỊCH KIỂM TRA CK1 CHÍNH THỨC (TỪ FILE PDF ĐÍNH KÈM)
// ============================================================

export const CK1_THCS_SUBJECT_SLOTS: Ck1ThcsSubjectDef[] = [
  {
    key: 'van',
    order: 1,
    dayOfWeek: 'Thứ Hai',
    dateStr: '04/01/2027',
    slotIndexInSession: 1,
    subjectLabel: 'Ngữ văn',
    shortLabel: 'Văn',
    morningTime: '7h30 - 9h00',
    afternoonTime: '13h30 - 15h00',
    durationMinutes: 90,
    periods: 90 / 45,
    note: 'Ngữ văn 9: đề chung của Sở',
  },
  {
    key: 'gdcd',
    order: 2,
    dayOfWeek: 'Thứ Hai',
    dateStr: '04/01/2027',
    slotIndexInSession: 2,
    subjectLabel: 'Giáo dục công dân',
    shortLabel: 'GDCD',
    morningTime: '9h45 - 10h30',
    afternoonTime: '15h45 - 16h30',
    durationMinutes: 45,
    periods: 45 / 45,
  },
  {
    key: 'toan',
    order: 3,
    dayOfWeek: 'Thứ Ba',
    dateStr: '05/01/2027',
    slotIndexInSession: 1,
    subjectLabel: 'Toán',
    shortLabel: 'Toán',
    morningTime: '7h30 - 9h00',
    afternoonTime: '13h30 - 15h00',
    durationMinutes: 90,
    periods: 90 / 45,
    note: 'Toán 9: đề chung của Sở',
  },
  {
    key: 'lsdl',
    order: 4,
    dayOfWeek: 'Thứ Ba',
    dateStr: '05/01/2027',
    slotIndexInSession: 2,
    subjectLabel: 'Lịch sử và Địa lí',
    shortLabel: 'LS&ĐL',
    morningTime: '9h45 - 10h45',
    afternoonTime: '15h45 - 16h45',
    durationMinutes: 60,
    periods: 60 / 45,
  },
  {
    key: 'anh',
    order: 5,
    dayOfWeek: 'Thứ Tư',
    dateStr: '06/01/2027',
    slotIndexInSession: 1,
    subjectLabel: 'Tiếng Anh',
    shortLabel: 'Anh',
    morningTime: '7h30 - 8h30',
    afternoonTime: '13h30 - 14h30',
    durationMinutes: 60,
    periods: 60 / 45,
  },
  {
    key: 'khtn',
    order: 6,
    dayOfWeek: 'Thứ Tư',
    dateStr: '06/01/2027',
    slotIndexInSession: 2,
    subjectLabel: 'Khoa học tự nhiên',
    shortLabel: 'KHTN',
    morningTime: '9h15 - 10h15',
    afternoonTime: '15h15 - 16h15',
    durationMinutes: 60,
    periods: 60 / 45,
  },
];

export const CK1_THPT_SLOT_DEFS: Ck1ThptSlotDef[] = [
  // ---- BUỔI SÁNG: KHỐI 11, 12 ----
  {
    id: 'thpt-k1112-t2-m1',
    order: 1,
    dayOfWeek: 'Thứ Hai',
    dateStr: '04/01/2027',
    session: 'Sáng',
    gradeGroup: 'K11_12',
    slotIndexInSession: 1,
    subjectKey: 'van',
    subjectLabel: 'Ngữ văn 11, 12',
    timeDisplay: '7h30 - 9h00',
    durationDisplay: '90 phút',
    k11Minutes: 90,
    k11StudentsDefault: 147,
    k11SubjectId: 'sub-van',
    k12Minutes: 90,
    k12StudentsDefault: 186,
    k12SubjectId: 'sub-van',
    note: 'Ngữ văn 12: đề chung của Sở',
  },
  {
    id: 'thpt-k1112-t2-m2',
    order: 2,
    dayOfWeek: 'Thứ Hai',
    dateStr: '04/01/2027',
    session: 'Sáng',
    gradeGroup: 'K11_12',
    slotIndexInSession: 2,
    subjectKey: 'li',
    subjectLabel: 'Vật lí 11, 12',
    timeDisplay: 'K11: 9h45-10h30 | K12: 9h45-10h35',
    durationDisplay: 'K11: 45p | K12: 50p',
    k11Minutes: 45,
    k11StudentsDefault: 147,
    k11SubjectId: 'sub-li',
    k12Minutes: 50,
    k12StudentsDefault: 122,
    k12SubjectId: 'sub-li',
  },
  {
    id: 'thpt-k1112-t3-m1',
    order: 3,
    dayOfWeek: 'Thứ Ba',
    dateStr: '05/01/2027',
    session: 'Sáng',
    gradeGroup: 'K11_12',
    slotIndexInSession: 1,
    subjectKey: 'toan',
    subjectLabel: 'Toán 11, 12',
    timeDisplay: '7h30 - 9h00',
    durationDisplay: '90 phút',
    k11Minutes: 90,
    k11StudentsDefault: 147,
    k11SubjectId: 'sub-toan',
    k12Minutes: 90,
    k12StudentsDefault: 186,
    k12SubjectId: 'sub-toan',
    note: 'Toán 12: đề chung của Sở',
  },
  {
    id: 'thpt-k1112-t3-m2',
    order: 4,
    dayOfWeek: 'Thứ Ba',
    dateStr: '05/01/2027',
    session: 'Sáng',
    gradeGroup: 'K11_12',
    slotIndexInSession: 2,
    subjectKey: 'sinh',
    subjectLabel: 'Sinh học 11, 12',
    timeDisplay: 'K11: 9h45-10h30 | K12: 9h45-10h35',
    durationDisplay: 'K11: 45p | K12: 50p',
    k11Minutes: 45,
    k11StudentsDefault: 45,
    k11SubjectId: 'sub-sinh',
    k12Minutes: 50,
    k12StudentsDefault: 92,
    k12SubjectId: 'sub-sinh',
  },
  {
    id: 'thpt-k1112-t4-m1',
    order: 5,
    dayOfWeek: 'Thứ Tư',
    dateStr: '06/01/2027',
    session: 'Sáng',
    gradeGroup: 'K11_12',
    slotIndexInSession: 1,
    subjectKey: 'anh',
    subjectLabel: 'Tiếng Anh 11, 12',
    timeDisplay: '7h30 - 8h30',
    durationDisplay: '60 phút',
    k11Minutes: 60,
    k11StudentsDefault: 147,
    k11SubjectId: 'sub-anh',
    k12Minutes: 60,
    k12StudentsDefault: 186,
    k12SubjectId: 'sub-anh',
    note: 'Nghe - Đọc - Viết; Nói theo KH 40',
  },
  {
    id: 'thpt-k1112-t4-m2',
    order: 6,
    dayOfWeek: 'Thứ Tư',
    dateStr: '06/01/2027',
    session: 'Sáng',
    gradeGroup: 'K11_12',
    slotIndexInSession: 2,
    subjectKey: 'dia',
    subjectLabel: 'Địa lí 11, 12',
    timeDisplay: 'K11: 9h15-10h00 | K12: 9h15-10h05',
    durationDisplay: 'K11: 45p | K12: 50p',
    k11Minutes: 45,
    k11StudentsDefault: 102,
    k11SubjectId: 'sub-dia',
    k12Minutes: 50,
    k12StudentsDefault: 158,
    k12SubjectId: 'sub-dia',
  },
  {
    id: 'thpt-k1112-t5-m1',
    order: 7,
    dayOfWeek: 'Thứ Năm',
    dateStr: '07/01/2027',
    session: 'Sáng',
    gradeGroup: 'K11_12',
    slotIndexInSession: 1,
    subjectKey: 'hoa_ktpl',
    subjectLabel: 'Hóa học HOẶC GDKT&PL 11, 12',
    timeDisplay: 'K11: 7h30-8h15 | K12: 7h30-8h20',
    durationDisplay: 'K11: 45p | K12: 50p',
    k11Minutes: 45,
    k11StudentsDefault: 147,
    k11SubjectId: 'sub-hoa|sub-gdktpl',
    k12Minutes: 50,
    k12StudentsDefault: 186,
    k12SubjectId: 'sub-hoa|sub-gdktpl',
  },
  {
    id: 'thpt-k1112-t5-m2',
    order: 8,
    dayOfWeek: 'Thứ Năm',
    dateStr: '07/01/2027',
    session: 'Sáng',
    gradeGroup: 'K11_12',
    slotIndexInSession: 2,
    subjectKey: 'tin',
    subjectLabel: 'Tin học 11, 12',
    timeDisplay: 'K11: 9h05-9h50 | K12: 9h05-9h55',
    durationDisplay: 'K11: 45p | K12: 50p',
    k11Minutes: 45,
    k11StudentsDefault: 147,
    k11SubjectId: 'sub-tin',
    k12Minutes: 50,
    k12StudentsDefault: 145,
    k12SubjectId: 'sub-tin',
  },
  {
    id: 'thpt-k1112-t6-m1',
    order: 9,
    dayOfWeek: 'Thứ Sáu',
    dateStr: '08/01/2027',
    session: 'Sáng',
    gradeGroup: 'K11_12',
    slotIndexInSession: 1,
    subjectKey: 'su',
    subjectLabel: 'Lịch sử 11, 12',
    timeDisplay: 'K11: 7h30-8h15 | K12: 7h30-8h20',
    durationDisplay: 'K11: 45p | K12: 50p',
    k11Minutes: 45,
    k11StudentsDefault: 147,
    k11SubjectId: 'sub-su',
    k12Minutes: 50,
    k12StudentsDefault: 186,
    k12SubjectId: 'sub-su',
  },

  // ---- BUỔI CHIỀU: KHỐI 10 ----
  {
    id: 'thpt-k10-t2-m1',
    order: 10,
    dayOfWeek: 'Thứ Hai',
    dateStr: '04/01/2027',
    session: 'Chiều',
    gradeGroup: 'K10',
    slotIndexInSession: 1,
    subjectKey: 'van',
    subjectLabel: 'Ngữ văn 10',
    timeDisplay: '13h30 - 15h00',
    durationDisplay: '90 phút',
    k10Minutes: 90,
    k10StudentsDefault: 202,
    k10SubjectId: 'sub-van',
  },
  {
    id: 'thpt-k10-t2-m2',
    order: 11,
    dayOfWeek: 'Thứ Hai',
    dateStr: '04/01/2027',
    session: 'Chiều',
    gradeGroup: 'K10',
    slotIndexInSession: 2,
    subjectKey: 'li',
    subjectLabel: 'Vật lí 10',
    timeDisplay: '15h45 - 16h30',
    durationDisplay: '45 phút',
    k10Minutes: 45,
    k10StudentsDefault: 202,
    k10SubjectId: 'sub-li',
  },
  {
    id: 'thpt-k10-t3-m1',
    order: 12,
    dayOfWeek: 'Thứ Ba',
    dateStr: '05/01/2027',
    session: 'Chiều',
    gradeGroup: 'K10',
    slotIndexInSession: 1,
    subjectKey: 'toan',
    subjectLabel: 'Toán 10',
    timeDisplay: '13h30 - 15h00',
    durationDisplay: '90 phút',
    k10Minutes: 90,
    k10StudentsDefault: 202,
    k10SubjectId: 'sub-toan',
  },
  {
    id: 'thpt-k10-t3-m2',
    order: 13,
    dayOfWeek: 'Thứ Ba',
    dateStr: '05/01/2027',
    session: 'Chiều',
    gradeGroup: 'K10',
    slotIndexInSession: 2,
    subjectKey: 'sinh',
    subjectLabel: 'Sinh học 10',
    timeDisplay: '15h45 - 16h30',
    durationDisplay: '45 phút',
    k10Minutes: 45,
    k10StudentsDefault: 37,
    k10SubjectId: 'sub-sinh',
  },
  {
    id: 'thpt-k10-t4-m1',
    order: 14,
    dayOfWeek: 'Thứ Tư',
    dateStr: '06/01/2027',
    session: 'Chiều',
    gradeGroup: 'K10',
    slotIndexInSession: 1,
    subjectKey: 'anh',
    subjectLabel: 'Tiếng Anh 10',
    timeDisplay: '13h30 - 14h30',
    durationDisplay: '60 phút',
    k10Minutes: 60,
    k10StudentsDefault: 202,
    k10SubjectId: 'sub-anh',
  },
  {
    id: 'thpt-k10-t4-m2',
    order: 15,
    dayOfWeek: 'Thứ Tư',
    dateStr: '06/01/2027',
    session: 'Chiều',
    gradeGroup: 'K10',
    slotIndexInSession: 2,
    subjectKey: 'dia',
    subjectLabel: 'Địa lí 10',
    timeDisplay: '15h15 - 16h00',
    durationDisplay: '45 phút',
    k10Minutes: 45,
    k10StudentsDefault: 165,
    k10SubjectId: 'sub-dia',
  },
  {
    id: 'thpt-k10-t5-m1',
    order: 16,
    dayOfWeek: 'Thứ Năm',
    dateStr: '07/01/2027',
    session: 'Chiều',
    gradeGroup: 'K10',
    slotIndexInSession: 1,
    subjectKey: 'hoa_ktpl',
    subjectLabel: 'Hóa học HOẶC GDKT&PL 10',
    timeDisplay: '13h30 - 14h15',
    durationDisplay: '45 phút',
    k10Minutes: 45,
    k10StudentsDefault: 202,
    k10SubjectId: 'sub-hoa|sub-gdktpl',
  },
  {
    id: 'thpt-k10-t5-m2',
    order: 17,
    dayOfWeek: 'Thứ Năm',
    dateStr: '07/01/2027',
    session: 'Chiều',
    gradeGroup: 'K10',
    slotIndexInSession: 2,
    subjectKey: 'tin',
    subjectLabel: 'Tin học 10',
    timeDisplay: '15h00 - 15h45',
    durationDisplay: '45 phút',
    k10Minutes: 45,
    k10StudentsDefault: 202,
    k10SubjectId: 'sub-tin',
  },
  {
    id: 'thpt-k10-t6-m1',
    order: 18,
    dayOfWeek: 'Thứ Sáu',
    dateStr: '08/01/2027',
    session: 'Chiều',
    gradeGroup: 'K10',
    slotIndexInSession: 1,
    subjectKey: 'su',
    subjectLabel: 'Lịch sử 10',
    timeDisplay: '13h30 - 14h15',
    durationDisplay: '45 phút',
    k10Minutes: 45,
    k10StudentsDefault: 202,
    k10SubjectId: 'sub-su',
  },
];

export const CAMPUS_LABEL_BY_KEY: Record<Ck1CampusKey, string> = {
  THPTDBK: 'THPT Điểm chính',
  THCSDBK: 'THCS Đốc Binh Kiều',
  THCSTK: 'THCS Tân Kiều',
};

// ============================================================
// 2. QUY TẮC GIÁM THỊ HÀNH LANG THPT & ĐẾM SỐ HỌC SINH THEO MÔN
// ============================================================

/**
 * Quy tắc chính thức của trường:
 * - Mỗi buổi/môn kiểm tra THPT cần từ 1 đến 3 giám thị hành lang.
 * - Khối 10: < 4 phòng -> 1 GT hành lang; > 5 phòng -> 2 GT hành lang (4–5 phòng mặc định 2).
 * - Khối 11 & 12: tối thiểu luôn có 2 GT hành lang; khối 12 <= 4 phòng -> 2 GT hành lang; khối 12 > 4 phòng -> 3 GT hành lang.
 */
export function computeThptHallwayCount(
  gradeGroup: 'K10' | 'K11_12',
  roomsK10: number,
  roomsK12: number
): number {
  if (gradeGroup === 'K10') {
    if (roomsK10 < 4) return 1;
    if (roomsK10 > 5) return 2;
    return 2;
  }
  return roomsK12 <= 4 ? 2 : 3;
}

function normalizeGradeNum(grade: string | number | undefined): number {
  const m = String(grade ?? '').match(/\d+/);
  return m ? Number(m[0]) : 0;
}

function countStudentsForSubject(
  classes: ClassGroup[],
  slots: Array<{ classId: string; subjectId?: string }>,
  gradeNum: number,
  subjectExpr: string | undefined,
  fallback: number
): number {
  if (!subjectExpr) return 0;
  const gClasses = classes.filter(
    c => c.campus === 'THPTDBK' && normalizeGradeNum(c.grade) === gradeNum
  );
  if (gClasses.length === 0) return fallback;
  if (!slots || slots.length === 0) return fallback;

  const targetIds = new Set(subjectExpr.split('|'));
  const matched = gClasses.filter(c =>
    slots.some(s => s.classId === c.id && Boolean(s.subjectId) && targetIds.has(s.subjectId!))
  );
  if (matched.length === 0) return fallback;
  const total = matched.reduce((sum, c) => sum + (c.studentCount || 0), 0);
  return total > 0 ? total : fallback;
}

export function buildDefaultThptRoomsMap(
  classes: ClassGroup[],
  slots: Array<{ classId: string; subjectId?: string }>,
  studentsPerRoom: number = 26
): Ck1ThptRoomsMap {
  const cap = Math.max(15, Math.min(45, studentsPerRoom));
  const map: Ck1ThptRoomsMap = {};
  for (const def of CK1_THPT_SLOT_DEFS) {
    if (def.gradeGroup === 'K10') {
      const hs10 = countStudentsForSubject(classes, slots, 10, def.k10SubjectId, def.k10StudentsDefault || 0);
      map[def.id] = { k10: Math.max(1, Math.ceil(hs10 / cap)) };
    } else {
      const hs11 = countStudentsForSubject(classes, slots, 11, def.k11SubjectId, def.k11StudentsDefault || 0);
      const hs12 = countStudentsForSubject(classes, slots, 12, def.k12SubjectId, def.k12StudentsDefault || 0);
      map[def.id] = {
        k11: Math.max(1, Math.ceil(hs11 / cap)),
        k12: Math.max(1, Math.ceil(hs12 / cap)),
      };
    }
  }
  return map;
}

export function getLatestAvailableSlots(
  weeklyTimetables?: Record<number, SchoolTimetable>,
  timetable?: SchoolTimetable
): TimetableSlot[] {
  if (weeklyTimetables) {
    const weeks = Object.keys(weeklyTimetables)
      .map(Number)
      .filter(n => !Number.isNaN(n) && (weeklyTimetables[n]?.slots?.length ?? 0) > 0)
      .sort((a, b) => b - a);
    if (weeks.length > 0) {
      return weeklyTimetables[weeks[0]].slots;
    }
  }
  return timetable?.slots ?? [];
}

// ============================================================
// 3. THUẬT TOÁN XẾP LỊCH CỐ ĐỊNH KHÔNG TRÙNG & KHỚP SÁT ĐỊNH MỨC
// ============================================================

interface SolverTeacher {
  id: string;
  name: string;
  target: number;
  assigned: number;
  hallwayCount: number;
  roomCount: number;
  slots: Set<string>;
}

interface RawSeat {
  seatId: string;
  campusKey: Ck1CampusKey;
  slotKey: string;
  slotLabel: string;
  dayOfWeek: string;
  dateStr: string;
  session: Ck1Session;
  slotIndexInSession: 1 | 2;
  sessionGroupKey: string; // VD: "2027-01-04_Sáng" dùng ưu tiên ở lại cùng phòng/buổi khi hòa điểm
  gradeLabel: string;
  subjectLabel: string;
  roomLabel: string;
  role: Ck1SeatRole;
  durationMinutes: number;
  periods: number;
}

interface TeacherExpertise {
  taughtSubjectGrades: Map<string, Set<number>>;
  primarySubjectId: string;
  qualifiedSubjectIds: Set<string>;
}

interface SlotSubjectRequirement {
  reqKey: string;
  label: string;
  subjectIds: string[];
  minCount: number;
  isEnglish?: boolean;
  preferredGrades: number[];
}

interface SubjectConstraintsContext {
  expertiseByTeacher: Map<string, TeacherExpertise>;
  reqsBySlotKey: Map<string, SlotSubjectRequirement[]>;
}

const NON_SPECIALIST_SUBJECT_IDS = new Set([
  'sub-shl',
  'sub-chao-co',
  'sub-hdtn',
  'sub-hdtn-cd',
  'sub-gddp',
]);

function buildTeacherExpertiseMap(
  teachers: Teacher[],
  classes: ClassGroup[],
  slots: Array<{ classId: string; subjectId?: string; teacherId?: string }>
): Map<string, TeacherExpertise> {
  const classGradeMap = new Map<string, number>();
  for (const c of classes) {
    classGradeMap.set(c.id, normalizeGradeNum(c.grade));
  }
  const map = new Map<string, TeacherExpertise>();
  for (const t of teachers) {
    map.set(t.id, {
      taughtSubjectGrades: new Map(),
      primarySubjectId: t.primarySubjectId || '',
      qualifiedSubjectIds: new Set(t.secondarySubjectIds || []),
    });
  }
  for (const s of slots || []) {
    if (!s.teacherId || !s.subjectId || NON_SPECIALIST_SUBJECT_IDS.has(s.subjectId)) continue;
    const exp = map.get(s.teacherId);
    if (!exp) continue;
    const g = classGradeMap.get(s.classId) ?? 0;
    let gSet = exp.taughtSubjectGrades.get(s.subjectId);
    if (!gSet) {
      gSet = new Set();
      exp.taughtSubjectGrades.set(s.subjectId, gSet);
    }
    if (g > 0) gSet.add(g);
  }
  return map;
}

function getTaughtGradesForReq(exp: TeacherExpertise | undefined, req: SlotSubjectRequirement): number[] {
  if (!exp) return [];
  const grades = new Set<number>();
  for (const sid of req.subjectIds) {
    const gs = exp.taughtSubjectGrades.get(sid);
    if (gs) {
      for (const g of gs) grades.add(g);
    }
  }
  return Array.from(grades).sort((a, b) => a - b);
}

function isDirectTaughtMatch(exp: TeacherExpertise | undefined, req: SlotSubjectRequirement): boolean {
  if (!exp) return false;
  for (const sid of req.subjectIds) {
    if (exp.taughtSubjectGrades.has(sid)) return true;
  }
  return false;
}

function isProfileMatch(exp: TeacherExpertise | undefined, req: SlotSubjectRequirement): boolean {
  if (!exp) return false;
  for (const sid of req.subjectIds) {
    if (exp.primarySubjectId === sid || exp.qualifiedSubjectIds.has(sid)) return true;
  }
  return false;
}

function getReqGradePriority(
  exp: TeacherExpertise | undefined,
  req: SlotSubjectRequirement,
  hasAnyDirectMatchInCampus: boolean
): number {
  if (!exp) return 0;
  if (isDirectTaughtMatch(exp, req)) {
    const grades = getTaughtGradesForReq(exp, req);
    // Ưu tiên cao nhất cho giáo viên đang dạy khối chính (K12 đối với K11-12, K10 đối với K10, K9 đối với K8-9, K7/K6 đối với K6-7)
    if (req.preferredGrades[0] && grades.includes(req.preferredGrades[0])) return 100;
    if (req.preferredGrades[1] && grades.includes(req.preferredGrades[1])) {
      // Với THCS K6,7 cả khối 6 và 7 đều ngang cấp cao
      return req.preferredGrades[0] === 7 && req.preferredGrades[1] === 6 ? 95 : 85;
    }
    return 65; // Dạy đúng bộ môn ở khối khác
  }
  // Chỉ dùng fallback chuyên môn gốc khi trong TKB chưa có ai trực tiếp dạy bộ môn này
  if (!hasAnyDirectMatchInCampus && isProfileMatch(exp, req)) {
    return 40;
  }
  return 0;
}

function getEligibleForReq(
  teachersList: Array<{ id: string; name: string; target: number }>,
  ctx: SubjectConstraintsContext | undefined,
  req: SlotSubjectRequirement
): Array<{ id: string; name: string; target: number; priority: number }> {
  if (!ctx) return [];
  const hasDirect = teachersList.some(t => isDirectTaughtMatch(ctx.expertiseByTeacher.get(t.id), req));
  return teachersList
    .map(t => ({
      ...t,
      priority: getReqGradePriority(ctx.expertiseByTeacher.get(t.id), req, hasDirect),
    }))
    .filter(x => x.priority > 0)
    .sort((a, b) => b.priority - a.priority || b.target - a.target || a.name.localeCompare(b.name, 'vi'));
}

function buildThptSlotRequirements(def: Ck1ThptSlotDef): SlotSubjectRequirement[] {
  const preferredGrades = def.gradeGroup === 'K11_12' ? [12, 11] : [10];
  switch (def.subjectKey) {
    case 'van':
      return [{ reqKey: 'van', label: 'Ngữ văn', subjectIds: ['sub-van'], minCount: 1, preferredGrades }];
    case 'li':
      return [{ reqKey: 'li', label: 'Vật lí', subjectIds: ['sub-li'], minCount: 1, preferredGrades }];
    case 'toan':
      return [{ reqKey: 'toan', label: 'Toán', subjectIds: ['sub-toan'], minCount: 1, preferredGrades }];
    case 'sinh':
      return [{ reqKey: 'sinh', label: 'Sinh học', subjectIds: ['sub-sinh'], minCount: 1, preferredGrades }];
    case 'anh':
      return [{ reqKey: 'anh', label: 'Tiếng Anh', subjectIds: ['sub-anh'], minCount: 1, isEnglish: true, preferredGrades }];
    case 'dia':
      return [{ reqKey: 'dia', label: 'Địa lí', subjectIds: ['sub-dia'], minCount: 1, preferredGrades }];
    case 'hoa_ktpl':
      return [
        { reqKey: 'hoa', label: 'Hóa học', subjectIds: ['sub-hoa'], minCount: 1, preferredGrades },
        { reqKey: 'gdktpl', label: 'GDKT&PL', subjectIds: ['sub-gdktpl'], minCount: 1, preferredGrades },
      ];
    case 'tin':
      return [{ reqKey: 'tin', label: 'Tin học', subjectIds: ['sub-tin'], minCount: 1, preferredGrades }];
    case 'su':
      return [{ reqKey: 'su', label: 'Lịch sử', subjectIds: ['sub-su'], minCount: 1, preferredGrades }];
    default:
      return [];
  }
}

function buildThcsSlotRequirements(subKey: string, shift: 'K8_9' | 'K6_7'): SlotSubjectRequirement[] {
  const preferredGrades = shift === 'K8_9' ? [9, 8] : [7, 6];
  switch (subKey) {
    case 'van':
      return [{ reqKey: 'van', label: 'Ngữ văn', subjectIds: ['sub-van'], minCount: 1, preferredGrades }];
    case 'gdcd':
      return [{ reqKey: 'gdcd', label: 'GDCD', subjectIds: ['sub-gdcd'], minCount: 1, preferredGrades }];
    case 'toan':
      return [{ reqKey: 'toan', label: 'Toán', subjectIds: ['sub-toan'], minCount: 1, preferredGrades }];
    case 'lsdl':
      return [{ reqKey: 'lsdl', label: 'LS&ĐL', subjectIds: ['sub-lsdl-cs', 'sub-su', 'sub-dia'], minCount: 1, preferredGrades }];
    case 'anh':
      return [{ reqKey: 'anh', label: 'Tiếng Anh', subjectIds: ['sub-anh'], minCount: 1, isEnglish: true, preferredGrades }];
    case 'khtn':
      return [{ reqKey: 'khtn', label: 'KHTN', subjectIds: ['sub-khtn-cs', 'sub-li', 'sub-hoa', 'sub-sinh'], minCount: 1, preferredGrades }];
    default:
      return [];
  }
}

function computeSlotCoverage(
  slotSeats: Ck1Seat[],
  reqs: SlotSubjectRequirement[],
  eligibleTeachers: Array<{ id: string; name: string; target: number }>,
  ctx: SubjectConstraintsContext
): Ck1SubjectCoverageItem[] {
  const uniqueAssigned = new Map<string, string>();
  for (const s of slotSeats) {
    if (s.teacherId) uniqueAssigned.set(s.teacherId, s.teacherName);
  }
  return reqs.map(req => {
    const pool = getEligibleForReq(eligibleTeachers, ctx, req);
    const poolMap = new Map(pool.map(p => [p.id, p]));
    const assignedTeachers: Ck1SubjectCoverageTeacher[] = [];
    for (const [tId, tName] of uniqueAssigned.entries()) {
      const match = poolMap.get(tId);
      if (!match) continue;
      const grades = getTaughtGradesForReq(ctx.expertiseByTeacher.get(tId), req);
      assignedTeachers.push({
        teacherId: tId,
        teacherName: tName,
        teachesPreferredGrade: match.priority >= 85,
        taughtGradesLabel: grades.length > 0 ? `K${grades.join(',')}` : 'CM',
      });
    }
    assignedTeachers.sort((a, b) => a.teacherName.localeCompare(b.teacherName, 'vi'));
    return {
      reqKey: req.reqKey,
      label: req.label,
      isEnglish: req.isEnglish,
      minRequired: req.minCount,
      totalEligibleSubjectTeachers: pool.length,
      assignedTeachers,
    };
  });
}

function solveCampusSeats(
  campusKey: Ck1CampusKey,
  rawSeats: RawSeat[],
  eligibleTeachers: Array<{ id: string; name: string; target: number }>,
  manualOverrides?: Record<string, string>,
  subjectCtx?: SubjectConstraintsContext
): Ck1Seat[] {
  const teacherMap = new Map<string, SolverTeacher>();
  const teachersList: SolverTeacher[] = eligibleTeachers.map(t => {
    const st: SolverTeacher = {
      id: t.id,
      name: t.name,
      target: t.target,
      assigned: 0,
      hallwayCount: 0,
      roomCount: 0,
      slots: new Set(),
    };
    teacherMap.set(t.id, st);
    return st;
  });

  if (teachersList.length === 0) {
    return rawSeats.map(s => ({
      ...s,
      teacherId: '',
      teacherName: 'Chưa phân công',
    }));
  }

  // Đảm bảo thứ tự sắp xếp cố định, tất định (môn dài / khó xếp trước)
  const seatAssignments: string[] = new Array(rawSeats.length).fill('');
  const lockedSeats = new Set<number>();

  // 1. Áp dụng các ô người dùng đã ghim tay trước (nếu hợp lệ)
  if (manualOverrides) {
    for (let i = 0; i < rawSeats.length; i++) {
      const ovId = manualOverrides[rawSeats[i].seatId];
      if (ovId && teacherMap.has(ovId)) {
        const st = teacherMap.get(ovId)!;
        seatAssignments[i] = st.id;
        lockedSeats.add(i);
        st.assigned += rawSeats[i].periods;
        st.slots.add(rawSeats[i].slotKey);
        if (rawSeats[i].role === 'HALLWAY') st.hallwayCount++;
        else st.roomCount++;
      }
    }
  }

  // 1.5. Đặt trước GV Tiếng Anh (tối đa theo định mức) & 01 GV chuyên môn cho từng môn kiểm tra
  const protectedSlotTeachers = new Set<string>(); // key: `${slotKey}__${tId}`
  const slotIndicesMap = new Map<string, number[]>();
  for (let i = 0; i < rawSeats.length; i++) {
    const arr = slotIndicesMap.get(rawSeats[i].slotKey) ?? [];
    arr.push(i);
    slotIndicesMap.set(rawSeats[i].slotKey, arr);
  }

  const slotSeatTeacherIds = (slotKey: string): Set<string> => {
    const out = new Set<string>();
    for (const idx of slotIndicesMap.get(slotKey) ?? []) {
      if (seatAssignments[idx]) out.add(seatAssignments[idx]);
    }
    return out;
  };

  if (subjectCtx) {
    // 1.5a. Tiếng Anh trước (2 lượt): lượt 1 bảo đảm MỖI ca thi đều có ít nhất minCount GV Tiếng Anh,
    // lượt 2 phân bổ phần định mức Tiếng Anh còn lại (ưu tiên buổi đông phòng hơn trước)
    const engSlots = Array.from(subjectCtx.reqsBySlotKey.entries())
      .filter(([sk, reqs]) => reqs.some(r => r.isEnglish) && slotIndicesMap.has(sk))
      .sort((a, b) => (slotIndicesMap.get(b[0])?.length ?? 0) - (slotIndicesMap.get(a[0])?.length ?? 0) || a[0].localeCompare(b[0]));

    const engAssignedCount = new Map<string, number>();
    const assignEngForSlot = (slotKey: string, engReq: SlotSubjectRequirement, seatIdxs: number[], limitToMin: boolean) => {
      const engPeriods = rawSeats[seatIdxs[0]].periods;
      const pool = getEligibleForReq(eligibleTeachers, subjectCtx, engReq);
      const presentNow = slotSeatTeacherIds(slotKey);
      const poolIds = new Set(pool.map(p => p.id));
      let alreadyCount = 0;
      for (const id of presentNow) {
        if (poolIds.has(id)) {
          protectedSlotTeachers.add(`${slotKey}__${id}`);
          alreadyCount++;
        }
      }
      if (limitToMin && alreadyCount >= engReq.minCount) return;

      for (const cand of pool) {
        if (limitToMin && alreadyCount >= engReq.minCount) break;
        const present = slotSeatTeacherIds(slotKey);
        if (present.has(cand.id)) continue;
        const st = teacherMap.get(cand.id)!;
        const maxSessions = Math.max(1, Math.floor((st.target + 0.6) / engPeriods));
        const used = engAssignedCount.get(cand.id) ?? 0;
        if (used >= maxSessions) continue;

        const freeIdx = seatIdxs.find(idx => !seatAssignments[idx]);
        if (freeIdx === undefined) break;
        seatAssignments[freeIdx] = st.id;
        st.assigned += rawSeats[freeIdx].periods;
        st.slots.add(slotKey);
        if (rawSeats[freeIdx].role === 'HALLWAY') st.hallwayCount++;
        else st.roomCount++;
        protectedSlotTeachers.add(`${slotKey}__${st.id}`);
        engAssignedCount.set(st.id, used + 1);
        alreadyCount++;
      }
    };

    // Lượt 1: đảm bảo mỗi ca thi có đủ minCount GV Tiếng Anh
    for (const [slotKey, reqs] of engSlots) {
      const engReq = reqs.find(r => r.isEnglish)!;
      const seatIdxs = slotIndicesMap.get(slotKey) ?? [];
      if (seatIdxs.length === 0) continue;
      assignEngForSlot(slotKey, engReq, seatIdxs, true);
    }
    // Lượt 2: phân bổ tiếp các GV Tiếng Anh còn dư định mức vào các ca đông phòng hơn
    for (const [slotKey, reqs] of engSlots) {
      const engReq = reqs.find(r => r.isEnglish)!;
      const seatIdxs = slotIndicesMap.get(slotKey) ?? [];
      if (seatIdxs.length === 0) continue;
      assignEngForSlot(slotKey, engReq, seatIdxs, false);
    }

    // 1.5b. Các môn còn lại: bắt buộc ít nhất 01 GV bộ môn (ưu tiên dạy khối 9/7,6 hoặc khối đang thi)
    const nonEngSlots = Array.from(subjectCtx.reqsBySlotKey.entries())
      .filter(([sk, reqs]) => reqs.some(r => !r.isEnglish) && slotIndicesMap.has(sk))
      .sort((a, b) => a[0].localeCompare(b[0]));

    for (const [slotKey, reqs] of nonEngSlots) {
      const seatIdxs = slotIndicesMap.get(slotKey) ?? [];
      if (seatIdxs.length === 0) continue;
      for (const req of reqs) {
        if (req.isEnglish) continue;
        const pool = getEligibleForReq(eligibleTeachers, subjectCtx, req);
        if (pool.length === 0) continue;
        const poolMap = new Map(pool.map(p => [p.id, p]));
        const present = slotSeatTeacherIds(slotKey);
        const already = Array.from(present).filter(id => poolMap.has(id));
        if (already.length >= req.minCount) {
          for (const id of already) protectedSlotTeachers.add(`${slotKey}__${id}`);
          continue;
        }
        const need = req.minCount - already.length;
        for (let k = 0; k < need; k++) {
          const curPresent = slotSeatTeacherIds(slotKey);
          const ranked = pool
            .filter(p => !curPresent.has(p.id))
            .map(p => ({ p, st: teacherMap.get(p.id)! }))
            .sort((a, b) => {
              // Ưu tiên đúng khối trước, rồi ưu tiên người đang thiếu tiết nhất
              if (b.p.priority !== a.p.priority) return b.p.priority - a.p.priority;
              const da = a.st.target - a.st.assigned;
              const db = b.st.target - b.st.assigned;
              if (Math.abs(db - da) > 1e-6) return db - da;
              return a.st.id.localeCompare(b.st.id);
            });
          if (ranked.length === 0) break;
          const freeIdx = seatIdxs.find(idx => !seatAssignments[idx]);
          if (freeIdx === undefined) break;
          const chosen = ranked[0].st;
          seatAssignments[freeIdx] = chosen.id;
          chosen.assigned += rawSeats[freeIdx].periods;
          chosen.slots.add(slotKey);
          if (rawSeats[freeIdx].role === 'HALLWAY') chosen.hallwayCount++;
          else chosen.roomCount++;
          protectedSlotTeachers.add(`${slotKey}__${chosen.id}`);
        }
      }
    }
  }

  // Đếm ghế theo slot để xử lý slot đông người trước
  const slotDemand = new Map<string, number>();
  for (const s of rawSeats) {
    slotDemand.set(s.slotKey, (slotDemand.get(s.slotKey) ?? 0) + 1);
  }

  // Lưu vết buổi/phòng ưa thích cho từng giáo viên
  const teacherSessionRoom = new Map<string, string>(); // key: `${tId}|${sessionGroupKey}` -> roomLabel

  const orderedIndices = rawSeats
    .map((_, idx) => idx)
    .filter(idx => !lockedSeats.has(idx) && !seatAssignments[idx])
    .sort((a, b) => {
      const sa = rawSeats[a];
      const sb = rawSeats[b];
      // Ưu tiên ghế có thời lượng dài hơn trước (90p -> 60p -> 50p -> 45p) để dễ bù số lẻ sau
      if (sb.periods !== sa.periods) return sb.periods - sa.periods;
      // Rồi ưu tiên slot đông người trước để không bao giờ bị kẹt thiếu người
      const da = slotDemand.get(sa.slotKey) ?? 0;
      const db = slotDemand.get(sb.slotKey) ?? 0;
      if (db !== da) return db - da;
      // Ổn định theo role (ROOM trước HALLWAY) và mã ghế
      if (sa.role !== sb.role) return sa.role === 'ROOM' ? -1 : 1;
      return sa.seatId.localeCompare(sb.seatId);
    });

  // 2. Greedy theo độ thiếu tiết lớn nhất (deficit-first)
  for (const idx of orderedIndices) {
    const seat = rawSeats[idx];
    let best: SolverTeacher | null = null;
    let bestScore = -Infinity;

    for (const st of teachersList) {
      if (st.slots.has(seat.slotKey)) continue;
      const deficit = st.target - st.assigned;
      // Phạt nặng nếu vượt target, ưu tiên người đang thiếu nhiều
      const afterDelta = deficit - seat.periods;
      const errorAfter = Math.abs(afterDelta) + 0.35 * afterDelta * afterDelta;
      const errorBefore = Math.abs(deficit) + 0.35 * deficit * deficit;
      let score = (errorBefore - errorAfter) * 100;

      // Ưu tiên nhẹ ở lại cùng phòng nếu cùng buổi thi
      if (seat.role === 'ROOM' && teacherSessionRoom.get(`${st.id}|${seat.sessionGroupKey}`) === seat.roomLabel) {
        score += 1.5;
      }

      // Phân bổ đều nhiệm vụ giám thị hành lang (chỉ tie-break rất nhẹ để không làm lệch tiết)
      if (seat.role === 'HALLWAY') {
        const expectedHl = Math.max(1, (st.target / 10) * 1.5);
        score -= (st.hallwayCount - expectedHl) * 0.8;
      }

      // Tie-break tất định theo ID
      if (
        score > bestScore + 1e-9 ||
        (Math.abs(score - bestScore) <= 1e-9 && best && st.id < best.id)
      ) {
        best = st;
        bestScore = score;
      }
    }

    // Dự phòng cực hiếm nếu slot có số ghế > số giáo viên có target > 0
    if (!best) {
      best = teachersList.reduce((acc, cur) =>
        cur.assigned - cur.target < acc.assigned - acc.target ? cur : acc
      );
    }

    seatAssignments[idx] = best.id;
    best.assigned += seat.periods;
    best.slots.add(seat.slotKey);
    if (seat.role === 'HALLWAY') best.hallwayCount++;
    else {
      best.roomCount++;
      teacherSessionRoom.set(`${best.id}|${seat.sessionGroupKey}`, seat.roomLabel);
    }
  }

  // Hàm chi phí sai số định mức của 1 giáo viên (ưu tiên sát nhất có thể và không có ai lệch lớn)
  const teacherError = (assigned: number, target: number): number => {
    const d = Math.abs(assigned - target);
    // Phạt mạnh sai số lớn (bình phương + giá trị tuyệt đối)
    return d * 10 + d * d * 25;
  };

  // Đếm chính xác số lần giáo viên xuất hiện ở mỗi slotKey (đề phòng trường hợp manual override trùng)
  const slotTeacherCount = new Map<string, number>();
  const incSlot = (slotKey: string, tId: string) => {
    const k = `${slotKey}__${tId}`;
    slotTeacherCount.set(k, (slotTeacherCount.get(k) ?? 0) + 1);
  };
  const decSlot = (slotKey: string, tId: string) => {
    const k = `${slotKey}__${tId}`;
    const v = (slotTeacherCount.get(k) ?? 1) - 1;
    if (v <= 0) slotTeacherCount.delete(k);
    else slotTeacherCount.set(k, v);
  };
  const hasSlot = (slotKey: string, tId: string) => (slotTeacherCount.get(`${slotKey}__${tId}`) ?? 0) > 0;

  for (let i = 0; i < rawSeats.length; i++) {
    incSlot(rawSeats[i].slotKey, seatAssignments[i]);
  }

  const isProtectedSeat = (idx: number): boolean => {
    const tId = seatAssignments[idx];
    if (!tId) return false;
    return protectedSlotTeachers.has(`${rawSeats[idx].slotKey}__${tId}`);
  };

  // 3. Tối ưu cục bộ (1-seat transfer & 2-seat swap) để ép sai số xuống cực tiểu (giữ nguyên GV chuyên môn/Tiếng Anh)
  const unlockedIndices = rawSeats.map((_, i) => i).filter(i => !lockedSeats.has(i));
  for (let pass = 0; pass < 35; pass++) {
    let improved = false;

    // 3a. Thử chuyển 1 ghế từ GV thừa tiết sang GV thiếu tiết (chỉ khi GV nhận đang rảnh slot đó)
    for (const i of unlockedIndices) {
      if (isProtectedSeat(i)) continue;
      const seat = rawSeats[i];
      const curId = seatAssignments[i];
      const curT = teacherMap.get(curId)!;
      const curErr = teacherError(curT.assigned, curT.target);

      let bestToId: string | null = null;
      let bestGain = 1e-6;

      for (const cand of teachersList) {
        if (cand.id === curId) continue;
        if (hasSlot(seat.slotKey, cand.id)) continue;

        const before = curErr + teacherError(cand.assigned, cand.target);
        const after =
          teacherError(curT.assigned - seat.periods, curT.target) +
          teacherError(cand.assigned + seat.periods, cand.target);
        const gain = before - after;
        if (gain > bestGain) {
          bestGain = gain;
          bestToId = cand.id;
        }
      }

      if (bestToId) {
        const nextT = teacherMap.get(bestToId)!;
        decSlot(seat.slotKey, curId);
        incSlot(seat.slotKey, bestToId);
        curT.assigned -= seat.periods;
        nextT.assigned += seat.periods;
        if (seat.role === 'HALLWAY') {
          curT.hallwayCount--;
          nextT.hallwayCount++;
        } else {
          curT.roomCount--;
          nextT.roomCount++;
        }
        seatAssignments[i] = bestToId;
        improved = true;
      }
    }

    // 3b. Thử hoán đổi 2 ghế khác thời lượng giữa 2 GV (không trùng slot)
    for (let a = 0; a < unlockedIndices.length; a++) {
      const i = unlockedIndices[a];
      const si = rawSeats[i];
      const tiId = seatAssignments[i];
      const ti = teacherMap.get(tiId)!;

      for (let b = a + 1; b < unlockedIndices.length; b++) {
        const j = unlockedIndices[b];
        const sj = rawSeats[j];
        if (Math.abs(si.periods - sj.periods) < 1e-6) continue;
        const tjId = seatAssignments[j];
        if (tiId === tjId) continue;
        const tj = teacherMap.get(tjId)!;
        if (si.slotKey !== sj.slotKey && (isProtectedSeat(i) || isProtectedSeat(j))) continue;

        // Kiểm tra trùng slot sau khi đổi (trừ trường hợp hai ghế cùng 1 slot)
        if (si.slotKey !== sj.slotKey) {
          if (hasSlot(sj.slotKey, tiId) || hasSlot(si.slotKey, tjId)) continue;
        }

        const before = teacherError(ti.assigned, ti.target) + teacherError(tj.assigned, tj.target);
        const after =
          teacherError(ti.assigned - si.periods + sj.periods, ti.target) +
          teacherError(tj.assigned - sj.periods + si.periods, tj.target);

        if (before - after > 1e-6) {
          decSlot(si.slotKey, tiId);
          decSlot(sj.slotKey, tjId);
          incSlot(si.slotKey, tjId);
          incSlot(sj.slotKey, tiId);

          ti.assigned = ti.assigned - si.periods + sj.periods;
          tj.assigned = tj.assigned - sj.periods + si.periods;

          if (si.role !== sj.role) {
            if (si.role === 'HALLWAY') {
              ti.hallwayCount--; ti.roomCount++;
              tj.roomCount--; tj.hallwayCount++;
            } else {
              ti.roomCount--; ti.hallwayCount++;
              tj.hallwayCount--; tj.roomCount++;
            }
          }

          seatAssignments[i] = tjId;
          seatAssignments[j] = tiId;
          improved = true;
          break; // Chuyển sang i tiếp theo
        }
      }
    }

    if (!improved) break;
  }

  // 4. Tối ưu phụ (không làm thay đổi tổng tiết): hoán đổi cùng thời lượng để giảm dồn Giám thị hành lang và giữ ổn định phòng trong cùng buổi
  for (let pass = 0; pass < 6; pass++) {
    let swapped = false;
    for (let a = 0; a < unlockedIndices.length; a++) {
      const i = unlockedIndices[a];
      const si = rawSeats[i];
      if (si.role !== 'HALLWAY') continue;
      const ti = teacherMap.get(seatAssignments[i])!;
      if (ti.hallwayCount <= 1) continue;

      for (let b = 0; b < unlockedIndices.length; b++) {
        const j = unlockedIndices[b];
        const sj = rawSeats[j];
        if (sj.role !== 'ROOM') continue;
        if (Math.abs(si.periods - sj.periods) > 1e-6) continue;
        const tj = teacherMap.get(seatAssignments[j])!;
        if (tj.id === ti.id) continue;
        if (tj.hallwayCount >= ti.hallwayCount - 1) continue;
        if (si.slotKey !== sj.slotKey) {
          if (hasSlot(sj.slotKey, ti.id) || hasSlot(si.slotKey, tj.id)) continue;
        }
        // Đổi vai trò HL <-> ROOM giữa 2 người có cùng số tiết
        decSlot(si.slotKey, ti.id);
        decSlot(sj.slotKey, tj.id);
        incSlot(si.slotKey, tj.id);
        incSlot(sj.slotKey, ti.id);
        ti.hallwayCount--; ti.roomCount++;
        tj.roomCount--; tj.hallwayCount++;
        seatAssignments[i] = tj.id;
        seatAssignments[j] = ti.id;
        swapped = true;
        break;
      }
    }
    if (!swapped) break;
  }

  // 4b. Tối ưu độ gắn kết cùng buổi cho THPT (KHÔNG thay đổi tổng tiết của bất kỳ GV nào):
  // Hoán đổi 2 ghế cùng thời lượng để giảm tối đa số GV phải về/vào giữa Môn 1 và Môn 2 trong cùng một buổi.
  if (campusKey === 'THPTDBK') {
    const groupSessions = new Map<string, { m1: number[]; m2: number[] }>();
    for (let i = 0; i < rawSeats.length; i++) {
      const s = rawSeats[i];
      const gk = `${s.dateStr}|${s.session}`;
      let g = groupSessions.get(gk);
      if (!g) {
        g = { m1: [], m2: [] };
        groupSessions.set(gk, g);
      }
      if (s.slotIndexInSession === 1) g.m1.push(i);
      else g.m2.push(i);
    }

    const totalContinuity = (): number => {
      let score = 0;
      for (const g of groupSessions.values()) {
        if (g.m1.length === 0 || g.m2.length === 0) continue;
        const m1Set = new Set(g.m1.map(idx => seatAssignments[idx]));
        for (const idx of g.m2) {
          if (m1Set.has(seatAssignments[idx])) score++;
        }
      }
      return score;
    };

    for (let pass = 0; pass < 12; pass++) {
      let improved = false;
      const baseCont = totalContinuity();

      for (const g of groupSessions.values()) {
        if (g.m1.length === 0 || g.m2.length === 0) continue;
        const m1Set = new Set(g.m1.map(idx => seatAssignments[idx]));
        const m2Set = new Set(g.m2.map(idx => seatAssignments[idx]));

        for (const i of g.m2) {
          if (lockedSeats.has(i)) continue;
          const tiId = seatAssignments[i];
          if (m1Set.has(tiId)) continue; // GV này đã có ở M1 rồi, không cần đổi
          const si = rawSeats[i];

          for (const j of unlockedIndices) {
            if (j === i) continue;
            const sj = rawSeats[j];
            if (Math.abs(si.periods - sj.periods) > 1e-6) continue;
            const tjId = seatAssignments[j];
            if (tjId === tiId) continue;
            // Ưu tiên kéo GV đang có mặt ở M1 mà chưa có ở M2 ở lại coi M2
            if (!m1Set.has(tjId) || m2Set.has(tjId)) continue;
            if (si.slotKey !== sj.slotKey) {
              if (hasSlot(sj.slotKey, tiId) || hasSlot(si.slotKey, tjId)) continue;
            }

            // Thử đổi tạm thời và kiểm tra tổng độ gắn kết có tăng thực sự không
            seatAssignments[i] = tjId;
            seatAssignments[j] = tiId;
            const nextCont = totalContinuity();
            if (nextCont > baseCont) {
              decSlot(si.slotKey, tiId);
              decSlot(sj.slotKey, tjId);
              incSlot(si.slotKey, tjId);
              incSlot(sj.slotKey, tiId);
              improved = true;
              break;
            } else {
              seatAssignments[i] = tiId;
              seatAssignments[j] = tjId;
            }
          }
          if (improved) break;
        }
        if (improved) break;
      }
      if (!improved) break;
    }
  }

  // 5. Đảm bảo số tiết hiển thị chính xác tuyệt đối không trôi floating point
  return rawSeats.map((s, idx) => {
    const tId = seatAssignments[idx];
    const t = teacherMap.get(tId);
    return {
      ...s,
      teacherId: t?.id ?? '',
      teacherName: t?.name ?? 'Chưa phân công',
    };
  });
}

/**
 * Thuật toán riêng cho THPT (Đốc Binh Kiều):
 * RÀNG BUỘC CỨNG: Với mọi buổi có cả Môn 1 và Môn 2 (khi số ghế M2 <= số ghế M1),
 * danh sách giám thị Môn 2 BẮT BUỘC là tập con của danh sách giám thị Môn 1 (M2 ⊆ M1).
 * Tuyệt đối KHÔNG bổ sung giáo viên mới vào Môn 2 — chỉ cho về bớt sau Môn 1.
 */
function solveThptSeats(
  rawSeats: RawSeat[],
  eligibleTeachers: Array<{ id: string; name: string; target: number }>,
  manualOverrides?: Record<string, string>,
  subjectCtx?: SubjectConstraintsContext
): Ck1Seat[] {
  const teacherMap = new Map<string, SolverTeacher>();
  const teachersList: SolverTeacher[] = eligibleTeachers.map(t => {
    const st: SolverTeacher = {
      id: t.id,
      name: t.name,
      target: t.target,
      assigned: 0,
      hallwayCount: 0,
      roomCount: 0,
      slots: new Set(),
    };
    teacherMap.set(t.id, st);
    return st;
  });

  if (teachersList.length === 0) {
    return rawSeats.map(s => ({
      ...s,
      teacherId: '',
      teacherName: 'Chưa phân công',
    }));
  }

  interface ThptSessionGroup {
    key: string;
    m1Indices: number[];
    m2Indices: number[];
    m1SeatByTeacher: Map<string, number[]>;
    m2SeatByTeacher: Map<string, number[]>;
  }

  const sessionsMap = new Map<string, ThptSessionGroup>();
  for (let i = 0; i < rawSeats.length; i++) {
    const s = rawSeats[i];
    const key = `${s.dateStr}|${s.session}`;
    let g = sessionsMap.get(key);
    if (!g) {
      g = {
        key,
        m1Indices: [],
        m2Indices: [],
        m1SeatByTeacher: new Map(),
        m2SeatByTeacher: new Map(),
      };
      sessionsMap.set(key, g);
    }
    if (s.slotIndexInSession === 1) g.m1Indices.push(i);
    else g.m2Indices.push(i);
  }

  const seatAssignments: string[] = new Array(rawSeats.length).fill('');
  const lockedSeats = new Set<number>();

  const getSessMap = (g: ThptSessionGroup, seatIdx: number) =>
    rawSeats[seatIdx].slotIndexInSession === 1 ? g.m1SeatByTeacher : g.m2SeatByTeacher;

  const getSess = (seatIdx: number) => {
    const s = rawSeats[seatIdx];
    return sessionsMap.get(`${s.dateStr}|${s.session}`)!;
  };

  const assignSeat = (seatIdx: number, tId: string) => {
    const s = rawSeats[seatIdx];
    const st = teacherMap.get(tId)!;
    const g = getSess(seatIdx);
    const map = getSessMap(g, seatIdx);
    const list = map.get(tId) ?? [];
    list.push(seatIdx);
    map.set(tId, list);
    seatAssignments[seatIdx] = tId;
    st.assigned += s.periods;
    st.slots.add(s.slotKey);
    if (s.role === 'HALLWAY') st.hallwayCount++;
    else st.roomCount++;
  };

  const unassignSeat = (seatIdx: number) => {
    const tId = seatAssignments[seatIdx];
    if (!tId) return;
    const s = rawSeats[seatIdx];
    const st = teacherMap.get(tId)!;
    const g = getSess(seatIdx);
    const map = getSessMap(g, seatIdx);
    const list = map.get(tId);
    if (list) {
      const next = list.filter(idx => idx !== seatIdx);
      if (next.length === 0) map.delete(tId);
      else map.set(tId, next);
    }
    st.assigned -= s.periods;
    if (s.role === 'HALLWAY') st.hallwayCount--;
    else st.roomCount--;
    seatAssignments[seatIdx] = '';
  };

  const moveSeat = (seatIdx: number, newTId: string) => {
    unassignSeat(seatIdx);
    assignSeat(seatIdx, newTId);
  };

  const hasInM1 = (g: ThptSessionGroup, tId: string) => (g.m1SeatByTeacher.get(tId)?.length ?? 0) > 0;
  const hasInM2 = (g: ThptSessionGroup, tId: string) => (g.m2SeatByTeacher.get(tId)?.length ?? 0) > 0;

  const teacherError = (assigned: number, target: number): number => {
    const d = Math.abs(assigned - target);
    return d * 10 + d * d * 25;
  };

  // 1. Áp dụng ô ghim tay trước
  if (manualOverrides) {
    for (let i = 0; i < rawSeats.length; i++) {
      const ovId = manualOverrides[rawSeats[i].seatId];
      if (ovId && teacherMap.has(ovId)) {
        assignSeat(i, ovId);
        lockedSeats.add(i);
      }
    }
  }

  // 2. Xử lý từng buổi theo tổng tiết giảm dần (để dễ lấp đầy buổi lớn trước)
  const sessions = Array.from(sessionsMap.values()).sort((a, b) => {
    const ta = [...a.m1Indices, ...a.m2Indices].reduce((s, i) => s + rawSeats[i].periods, 0);
    const tb = [...b.m1Indices, ...b.m2Indices].reduce((s, i) => s + rawSeats[i].periods, 0);
    if (Math.abs(tb - ta) > 1e-6) return tb - ta;
    return a.key.localeCompare(b.key);
  });

  // Nếu người dùng ghim tay GV ở M2 mà chưa có ở M1 thì tự ưu tiên xếp GV đó vào 1 ghế M1 còn trống
  for (const g of sessions) {
    for (const tId of g.m2SeatByTeacher.keys()) {
      if (hasInM1(g, tId)) continue;
      const freeM1 = g.m1Indices.find(idx => !seatAssignments[idx]);
      if (freeM1 !== undefined) {
        assignSeat(freeM1, tId);
      }
    }
  }

  // 1.5. Đặt trước GV Tiếng Anh (tối đa) & 01 GV chuyên môn cho từng môn (ưu tiên dạy K12 / đúng khối thi).
  // BẢO TOÀN TUYỆT ĐỐI M2 ⊆ M1: nếu GV chuyên môn được đặt ở M2 thì tự động đặt luôn ở M1 cùng buổi!
  const protectedSlotTeachers = new Set<string>(); // `${slotKey}__${tId}`
  if (subjectCtx) {
    // 1.5a. Tiếng Anh trước (cả K11,12 sáng lẫn K10 chiều; ưu tiên buổi đông ghế hơn trước)
    const engEntries: Array<{ g: ThptSessionGroup; seatIdxs: number[]; slotKey: string; req: SlotSubjectRequirement }> = [];
    for (const g of sessions) {
      for (const idxs of [g.m1Indices, g.m2Indices]) {
        if (idxs.length === 0) continue;
        const sk = rawSeats[idxs[0]].slotKey;
        const req = (subjectCtx.reqsBySlotKey.get(sk) ?? []).find(r => r.isEnglish);
        if (req) engEntries.push({ g, seatIdxs: idxs, slotKey: sk, req });
      }
    }
    engEntries.sort((a, b) => b.seatIdxs.length - a.seatIdxs.length || a.slotKey.localeCompare(b.slotKey));

    const engUsed = new Map<string, number>();
    for (const entry of engEntries) {
      const { g, seatIdxs, slotKey, req } = entry;
      const isM2 = rawSeats[seatIdxs[0]].slotIndexInSession === 2;
      const engPeriods = rawSeats[seatIdxs[0]].periods;
      const pool = getEligibleForReq(eligibleTeachers, subjectCtx, req);

      for (const cand of pool) {
        const alreadyInSlot = isM2 ? hasInM2(g, cand.id) : hasInM1(g, cand.id);
        if (alreadyInSlot) {
          protectedSlotTeachers.add(`${slotKey}__${cand.id}`);
          engUsed.set(cand.id, (engUsed.get(cand.id) ?? 0) + 1);
          continue;
        }
        const st = teacherMap.get(cand.id)!;
        const maxSessions = Math.max(1, Math.floor((st.target + 0.6) / engPeriods));
        const used = engUsed.get(cand.id) ?? 0;
        if (used >= maxSessions) continue;

        const freeIdx = seatIdxs.find(idx => !seatAssignments[idx]);
        if (freeIdx === undefined) break;
        if (isM2 && !hasInM1(g, st.id)) {
          const freeM1 = g.m1Indices.find(idx => !seatAssignments[idx]);
          if (freeM1 === undefined) continue;
          assignSeat(freeM1, st.id);
          protectedSlotTeachers.add(`${rawSeats[freeM1].slotKey}__${st.id}`);
        }
        assignSeat(freeIdx, st.id);
        protectedSlotTeachers.add(`${slotKey}__${st.id}`);
        engUsed.set(st.id, used + 1);
      }
    }

    // 1.5b. Các môn còn lại: xếp M2 trước M1 để nếu GV trực đề M2 thì bắt buộc có mặt ở M1 cùng buổi (giữ M2 ⊆ M1)
    const slotWork: Array<{ g: ThptSessionGroup; seatIdxs: number[]; slotKey: string; isM2: boolean; reqs: SlotSubjectRequirement[] }> = [];
    for (const g of sessions) {
      if (g.m2Indices.length > 0) {
        const sk = rawSeats[g.m2Indices[0]].slotKey;
        const reqs = (subjectCtx.reqsBySlotKey.get(sk) ?? []).filter(r => !r.isEnglish);
        if (reqs.length > 0) slotWork.push({ g, seatIdxs: g.m2Indices, slotKey: sk, isM2: true, reqs });
      }
      if (g.m1Indices.length > 0) {
        const sk = rawSeats[g.m1Indices[0]].slotKey;
        const reqs = (subjectCtx.reqsBySlotKey.get(sk) ?? []).filter(r => !r.isEnglish);
        if (reqs.length > 0) slotWork.push({ g, seatIdxs: g.m1Indices, slotKey: sk, isM2: false, reqs });
      }
    }
    // Ưu tiên M2 trước rồi tới M1; trong M2/M1 ưu tiên môn ít GV dạy trước (vd Sinh 1 GV, GDKT&PL 1 GV)
    slotWork.sort((a, b) => (a.isM2 === b.isM2 ? a.slotKey.localeCompare(b.slotKey) : a.isM2 ? -1 : 1));

    for (const work of slotWork) {
      const { g, seatIdxs, slotKey, isM2, reqs } = work;
      for (const req of reqs) {
        const pool = getEligibleForReq(eligibleTeachers, subjectCtx, req);
        if (pool.length === 0) continue;
        const poolIds = new Set(pool.map(p => p.id));

        const countPresent = () => {
          const map = isM2 ? g.m2SeatByTeacher : g.m1SeatByTeacher;
          return Array.from(map.keys()).filter(id => poolIds.has(id));
        };
        const already = countPresent();
        if (already.length >= req.minCount) {
          for (const id of already) {
            protectedSlotTeachers.add(`${slotKey}__${id}`);
            if (isM2 && g.m1Indices.length > 0) {
              protectedSlotTeachers.add(`${rawSeats[g.m1Indices[0]].slotKey}__${id}`);
            }
          }
          continue;
        }
        const need = req.minCount - already.length;
        for (let k = 0; k < need; k++) {
          const freeIdx = seatIdxs.find(idx => !seatAssignments[idx]);
          if (freeIdx === undefined) break;
          const ranked = pool
            .filter(p => (isM2 ? !hasInM2(g, p.id) : !hasInM1(g, p.id)))
            .map(p => ({ p, st: teacherMap.get(p.id)! }))
            .sort((a, b) => {
              // Ưu tiên 1: đúng khối (dạy K12 trước K11, dạy K10 trước K11/12)
              if (b.p.priority !== a.p.priority) return b.p.priority - a.p.priority;
              // Ưu tiên 2: nếu là M2 thì ưu tiên người ĐÃ có mặt ở M1 trước
              if (isM2) {
                const aInM1 = hasInM1(g, a.st.id) ? 1 : 0;
                const bInM1 = hasInM1(g, b.st.id) ? 1 : 0;
                if (bInM1 !== aInM1) return bInM1 - aInM1;
              }
              // Ưu tiên 3: đang thiếu nhiều tiết hơn (tránh vượt target)
              const da = a.st.target - a.st.assigned;
              const db = b.st.target - b.st.assigned;
              if (Math.abs(db - da) > 1e-6) return db - da;
              return a.st.id.localeCompare(b.st.id);
            });
          if (ranked.length === 0) break;

          let picked: SolverTeacher | null = null;
          for (const cand of ranked) {
            if (isM2 && !hasInM1(g, cand.st.id)) {
              const freeM1 = g.m1Indices.find(idx => !seatAssignments[idx]);
              if (freeM1 === undefined) continue;
              assignSeat(freeM1, cand.st.id);
              protectedSlotTeachers.add(`${rawSeats[freeM1].slotKey}__${cand.st.id}`);
            }
            picked = cand.st;
            break;
          }
          if (!picked) break;
          assignSeat(freeIdx, picked.id);
          protectedSlotTeachers.add(`${slotKey}__${picked.id}`);
        }
      }
    }
  }

  const sortSeatsDesc = (indices: number[]) =>
    indices
      .filter(idx => !seatAssignments[idx])
      .sort((a, b) => {
        const sa = rawSeats[a];
        const sb = rawSeats[b];
        if (sb.periods !== sa.periods) return sb.periods - sa.periods;
        if (sa.role !== sb.role) return sa.role === 'ROOM' ? -1 : 1;
        return sa.seatId.localeCompare(sb.seatId);
      });

  for (const g of sessions) {
    const m1Pending = sortSeatsDesc(g.m1Indices);
    const avgM2PerM1 =
      g.m2Indices.length > 0 && g.m1Indices.length > 0
        ? g.m2Indices.reduce((s, i) => s + rawSeats[i].periods, 0) / g.m1Indices.length
        : 0;

    // 2a. Xếp Môn 1 trước (ưu tiên GV thiếu tiết; nhẹ tay ưu tiên GV đủ dư tiết để còn có thể ở lại M2)
    for (const seatIdx of m1Pending) {
      const seat = rawSeats[seatIdx];
      let best: SolverTeacher | null = null;
      let bestScore = -Infinity;

      for (const st of teachersList) {
        if (hasInM1(g, st.id)) continue;
        const before = teacherError(st.assigned, st.target);
        // Dùng ước lượng rất nhẹ để các buổi có M2 dài không dồn vào GV đã gần đủ tiết
        const estPeriods = seat.periods + (avgM2PerM1 > 0.5 ? avgM2PerM1 * 0.45 : 0);
        const after = teacherError(st.assigned + estPeriods, st.target);
        let score = before - after;
        if (seat.role === 'HALLWAY') {
          const expectedHl = Math.max(1, (st.target / 10) * 1.5);
          score -= (st.hallwayCount - expectedHl) * 0.3;
        }
        if (
          score > bestScore + 1e-9 ||
          (Math.abs(score - bestScore) <= 1e-9 && best && st.id < best.id)
        ) {
          best = st;
          bestScore = score;
        }
      }

      if (!best) {
        best = teachersList.reduce((acc, cur) =>
          cur.assigned - cur.target < acc.assigned - acc.target ? cur : acc
        );
      }
      assignSeat(seatIdx, best.id);
    }

    // 2b. Xếp Môn 2: BẮT BUỘC chọn từ tập GV đã có mặt ở Môn 1 của đúng buổi này!
    // (Chỉ khi người dùng tự tăng phòng khiến số ghế M2 > số ghế M1 mới cho phép lấy thêm ngoài M1.)
    const m2Pending = sortSeatsDesc(g.m2Indices);
    for (const seatIdx of m2Pending) {
      const seat = rawSeats[seatIdx];
      const inM1Pool = teachersList.filter(st => hasInM1(g, st.id) && !hasInM2(g, st.id));
      const pool =
        inM1Pool.length > 0
          ? inM1Pool
          : teachersList.filter(st => !hasInM2(g, st.id));

      let best: SolverTeacher | null = null;
      let bestScore = -Infinity;

      for (const st of pool) {
        const before = teacherError(st.assigned, st.target);
        const after = teacherError(st.assigned + seat.periods, st.target);
        let score = before - after;
        if (seat.role === 'HALLWAY') {
          const expectedHl = Math.max(1, (st.target / 10) * 1.5);
          score -= (st.hallwayCount - expectedHl) * 0.3;
        }
        if (
          score > bestScore + 1e-9 ||
          (Math.abs(score - bestScore) <= 1e-9 && best && st.id < best.id)
        ) {
          best = st;
          bestScore = score;
        }
      }

      if (!best) {
        best = teachersList.reduce((acc, cur) =>
          cur.assigned - cur.target < acc.assigned - acc.target ? cur : acc
        );
      }
      assignSeat(seatIdx, best.id);
    }
  }

  // Kiểm tra helper: chỉ cho phép các nước đi BẢO TOÀN TUYỆT ĐỐI M2 ⊆ M1 và giữ nguyên GV trực đề/Tiếng Anh
  const isProtected = (seatIdx: number): boolean => {
    const tId = seatAssignments[seatIdx];
    if (!tId) return false;
    return protectedSlotTeachers.has(`${rawSeats[seatIdx].slotKey}__${tId}`);
  };
  const getSingleUnlockedM1 = (g: ThptSessionGroup, tId: string): number | null => {
    const arr = g.m1SeatByTeacher.get(tId);
    if (!arr || arr.length !== 1 || lockedSeats.has(arr[0]) || isProtected(arr[0])) return null;
    return arr[0];
  };
  const getSingleUnlockedM2 = (g: ThptSessionGroup, tId: string): number | null => {
    const arr = g.m2SeatByTeacher.get(tId);
    if (!arr || arr.length !== 1 || lockedSeats.has(arr[0]) || isProtected(arr[0])) return null;
    return arr[0];
  };

  // 3. Tối ưu cục bộ giữ nguyên bất biến M2 ⊆ M1 qua từng bước
  for (let pass = 0; pass < 60; pass++) {
    let improved = false;

    // 3a. Trong cùng buổi: đổi người ở lại M2 ↔ người về sau M1
    for (const g of sessions) {
      if (g.m2Indices.length === 0) continue;
      for (const i of g.m2Indices) {
        if (lockedSeats.has(i) || isProtected(i)) continue;
        const uId = seatAssignments[i];
        if (!uId) continue;
        const u = teacherMap.get(uId)!;
        const p = rawSeats[i].periods;
        const uBefore = teacherError(u.assigned, u.target);

        let bestV: string | null = null;
        let bestGain = 1e-6;
        for (const v of teachersList) {
          if (v.id === uId) continue;
          if (!hasInM1(g, v.id) || hasInM2(g, v.id)) continue;
          const before = uBefore + teacherError(v.assigned, v.target);
          const after =
            teacherError(u.assigned - p, u.target) +
            teacherError(v.assigned + p, v.target);
          const gain = before - after;
          if (gain > bestGain) {
            bestGain = gain;
            bestV = v.id;
          }
        }
        if (bestV) {
          moveSeat(i, bestV);
          improved = true;
        }
      }
    }

    // 3b. Trong cùng buổi: chuyển 1 suất M1_ONLY (không có M2) từ u sang v đang rảnh buổi đó
    for (const g of sessions) {
      for (const i of g.m1Indices) {
        if (lockedSeats.has(i) || isProtected(i)) continue;
        const uId = seatAssignments[i];
        if (!uId || hasInM2(g, uId)) continue;
        const u = teacherMap.get(uId)!;
        const p = rawSeats[i].periods;
        const uBefore = teacherError(u.assigned, u.target);

        let bestV: string | null = null;
        let bestGain = 1e-6;
        for (const v of teachersList) {
          if (v.id === uId || hasInM1(g, v.id)) continue;
          const before = uBefore + teacherError(v.assigned, v.target);
          const after =
            teacherError(u.assigned - p, u.target) +
            teacherError(v.assigned + p, v.target);
          const gain = before - after;
          if (gain > bestGain) {
            bestGain = gain;
            bestV = v.id;
          }
        }
        if (bestV) {
          moveSeat(i, bestV);
          improved = true;
        }
      }
    }

    // 3c. Trong cùng buổi: chuyển cả cặp (M1 + M2) từ u sang v đang rảnh buổi đó
    for (const g of sessions) {
      if (g.m2Indices.length === 0) continue;
      for (const u of teachersList) {
        const i1 = getSingleUnlockedM1(g, u.id);
        const i2 = getSingleUnlockedM2(g, u.id);
        if (i1 === null || i2 === null) continue;
        const p = rawSeats[i1].periods + rawSeats[i2].periods;
        const uBefore = teacherError(u.assigned, u.target);

        let bestV: string | null = null;
        let bestGain = 1e-6;
        for (const v of teachersList) {
          if (v.id === u.id || hasInM1(g, v.id) || hasInM2(g, v.id)) continue;
          const before = uBefore + teacherError(v.assigned, v.target);
          const after =
            teacherError(u.assigned - p, u.target) +
            teacherError(v.assigned + p, v.target);
          const gain = before - after;
          if (gain > bestGain) {
            bestGain = gain;
            bestV = v.id;
          }
        }
        if (bestV) {
          moveSeat(i1, bestV);
          moveSeat(i2, bestV);
          improved = true;
        }
      }
    }

    // 3d. Trong cùng 1 môn/slot: hoán đổi 2 ghế khác thời lượng (vd K11 45p <-> K12 50p) để tinh chỉnh 0.11t
    for (const g of sessions) {
      for (const groupIndices of [g.m1Indices, g.m2Indices]) {
        for (let a = 0; a < groupIndices.length; a++) {
          const i = groupIndices[a];
          if (lockedSeats.has(i)) continue;
          const uiId = seatAssignments[i];
          if (!uiId) continue;
          const si = rawSeats[i];

          for (let b = a + 1; b < groupIndices.length; b++) {
            const j = groupIndices[b];
            if (lockedSeats.has(j)) continue;
            const sj = rawSeats[j];
            if (Math.abs(si.periods - sj.periods) < 1e-6) continue;
            const ujId = seatAssignments[j];
            if (!ujId || ujId === uiId) continue;

            const ui = teacherMap.get(uiId)!;
            const uj = teacherMap.get(ujId)!;
            const before = teacherError(ui.assigned, ui.target) + teacherError(uj.assigned, uj.target);
            const after =
              teacherError(ui.assigned - si.periods + sj.periods, ui.target) +
              teacherError(uj.assigned - sj.periods + si.periods, uj.target);
            if (before - after > 1e-6) {
              moveSeat(i, ujId);
              moveSeat(j, uiId);
              improved = true;
              break;
            }
          }
        }
      }
    }

    // 3e. Đổi chéo giữa 2 buổi khác nhau (chỉ đổi nguyên gói hợp lệ để giữ vững M2 ⊆ M1)
    for (let a = 0; a < sessions.length; a++) {
      const s1 = sessions[a];
      for (let b = a + 1; b < sessions.length; b++) {
        const s2 = sessions[b];

        // (i) M1_ONLY ở s1 <-> M1_ONLY ở s2
        for (const u of teachersList) {
          if (hasInM2(s1, u.id) || hasInM1(s2, u.id)) continue;
          const i1 = getSingleUnlockedM1(s1, u.id);
          if (i1 === null) continue;
          const p1 = rawSeats[i1].periods;

          for (const v of teachersList) {
            if (v.id === u.id || hasInM2(s2, v.id) || hasInM1(s1, v.id)) continue;
            const j1 = getSingleUnlockedM1(s2, v.id);
            if (j1 === null) continue;
            const p2 = rawSeats[j1].periods;
            if (Math.abs(p1 - p2) < 1e-6) continue;

            const before = teacherError(u.assigned, u.target) + teacherError(v.assigned, v.target);
            const after =
              teacherError(u.assigned - p1 + p2, u.target) +
              teacherError(v.assigned - p2 + p1, v.target);
            if (before - after > 1e-6) {
              moveSeat(i1, v.id);
              moveSeat(j1, u.id);
              improved = true;
              break;
            }
          }
        }

        // (ii) Cặp (M1+M2) ở s1 <-> M1_ONLY ở s2 (và chiều ngược lại)
        for (const [sa, sb] of [
          [s1, s2],
          [s2, s1],
        ]) {
          for (const u of teachersList) {
            if (hasInM1(sb, u.id) || hasInM2(sb, u.id)) continue;
            const i1 = getSingleUnlockedM1(sa, u.id);
            const i2 = getSingleUnlockedM2(sa, u.id);
            if (i1 === null || i2 === null) continue;
            const pa = rawSeats[i1].periods + rawSeats[i2].periods;

            for (const v of teachersList) {
              if (v.id === u.id || hasInM1(sa, v.id) || hasInM2(sa, v.id) || hasInM2(sb, v.id)) continue;
              const j1 = getSingleUnlockedM1(sb, v.id);
              if (j1 === null) continue;
              const pb = rawSeats[j1].periods;
              if (Math.abs(pa - pb) < 1e-6) continue;

              const before = teacherError(u.assigned, u.target) + teacherError(v.assigned, v.target);
              const after =
                teacherError(u.assigned - pa + pb, u.target) +
                teacherError(v.assigned - pb + pa, v.target);
              if (before - after > 1e-6) {
                moveSeat(i1, v.id);
                moveSeat(i2, v.id);
                moveSeat(j1, u.id);
                improved = true;
                break;
              }
            }
          }
        }

        // (iii) Cặp (M1+M2) ở s1 <-> Cặp (M1+M2) ở s2
        for (const u of teachersList) {
          if (hasInM1(s2, u.id) || hasInM2(s2, u.id)) continue;
          const i1 = getSingleUnlockedM1(s1, u.id);
          const i2 = getSingleUnlockedM2(s1, u.id);
          if (i1 === null || i2 === null) continue;
          const p1 = rawSeats[i1].periods + rawSeats[i2].periods;

          for (const v of teachersList) {
            if (v.id === u.id || hasInM1(s1, v.id) || hasInM2(s1, v.id)) continue;
            const j1 = getSingleUnlockedM1(s2, v.id);
            const j2 = getSingleUnlockedM2(s2, v.id);
            if (j1 === null || j2 === null) continue;
            const p2 = rawSeats[j1].periods + rawSeats[j2].periods;
            if (Math.abs(p1 - p2) < 1e-6) continue;

            const before = teacherError(u.assigned, u.target) + teacherError(v.assigned, v.target);
            const after =
              teacherError(u.assigned - p1 + p2, u.target) +
              teacherError(v.assigned - p2 + p1, v.target);
            if (before - after > 1e-6) {
              moveSeat(i1, v.id);
              moveSeat(i2, v.id);
              moveSeat(j1, u.id);
              moveSeat(j2, u.id);
              improved = true;
              break;
            }
          }
        }
      }
    }

    if (!improved) break;
  }

  // 4. Cân bằng nhẹ nhiệm vụ hành lang chỉ TRONG CÙNG 1 SLOT (không đổi tổng tiết, giữ nguyên M2 ⊆ M1)
  for (let pass = 0; pass < 4; pass++) {
    let swapped = false;
    for (const g of sessions) {
      for (const groupIndices of [g.m1Indices, g.m2Indices]) {
        for (const i of groupIndices) {
          if (lockedSeats.has(i) || rawSeats[i].role !== 'HALLWAY') continue;
          const ti = teacherMap.get(seatAssignments[i])!;
          if (ti.hallwayCount <= 1) continue;
          for (const j of groupIndices) {
            if (lockedSeats.has(j) || rawSeats[j].role !== 'ROOM') continue;
            if (Math.abs(rawSeats[i].periods - rawSeats[j].periods) > 1e-6) continue;
            const tj = teacherMap.get(seatAssignments[j])!;
            if (tj.id === ti.id || tj.hallwayCount >= ti.hallwayCount - 1) continue;
            moveSeat(i, tj.id);
            moveSeat(j, ti.id);
            swapped = true;
            break;
          }
        }
      }
    }
    if (!swapped) break;
  }

  // 5. Đảm bảo kết quả trả về sạch sẽ
  return rawSeats.map((s, idx) => {
    const tId = seatAssignments[idx];
    const t = teacherMap.get(tId);
    return {
      ...s,
      teacherId: t?.id ?? '',
      teacherName: t?.name ?? 'Chưa phân công',
    };
  });
}

// ============================================================
// 4. XÂY DỰNG KẾ HOẠCH TOÀN TRƯỜNG (3 ĐIỂM TRƯỜNG)
// ============================================================

function computeCampusAudit(
  campusKey: Ck1CampusKey,
  seats: Ck1Seat[],
  eligibleTeachers: Array<{ id: string; name: string; target: number }>
): Omit<Ck1CampusPlan, 'thptSlots' | 'thcsRooms' | 'thcsK89Count' | 'thcsK67Count'> {
  const byTeacher = new Map<string, Ck1TeacherAudit>();
  for (const t of eligibleTeachers) {
    byTeacher.set(t.id, {
      teacherId: t.id,
      teacherName: t.name,
      campusKey,
      targetPeriods: roundPeriods(t.target),
      assignedPeriods: 0,
      deltaPeriods: 0,
      roomCount: 0,
      hallwayCount: 0,
      conflictCount: 0,
      seats: [],
    });
  }

  const slotSeen = new Map<string, Ck1Seat[]>();
  let totalRoomPeriods = 0;
  let totalHallwayPeriods = 0;

  for (const seat of seats) {
    if (seat.role === 'HALLWAY') totalHallwayPeriods += seat.periods;
    else totalRoomPeriods += seat.periods;

    if (!seat.teacherId) continue;
    let audit = byTeacher.get(seat.teacherId);
    if (!audit) {
      audit = {
        teacherId: seat.teacherId,
        teacherName: seat.teacherName,
        campusKey,
        targetPeriods: 0,
        assignedPeriods: 0,
        deltaPeriods: 0,
        roomCount: 0,
        hallwayCount: 0,
        conflictCount: 0,
        seats: [],
      };
      byTeacher.set(seat.teacherId, audit);
    }
    audit.assignedPeriods += seat.periods;
    if (seat.role === 'HALLWAY') audit.hallwayCount++;
    else audit.roomCount++;
    audit.seats.push(seat);

    const k = `${seat.slotKey}__${seat.teacherId}`;
    const arr = slotSeen.get(k) ?? [];
    arr.push(seat);
    slotSeen.set(k, arr);
  }

  let conflictCount = 0;
  for (const [, arr] of slotSeen) {
    if (arr.length > 1) {
      conflictCount += arr.length - 1;
      const tId = arr[0].teacherId;
      const a = byTeacher.get(tId);
      if (a) a.conflictCount += arr.length - 1;
    }
  }

  const audits = Array.from(byTeacher.values())
    .map(a => {
      const assigned = roundPeriods(a.assignedPeriods);
      const delta = roundPeriods(assigned - a.targetPeriods);
      return {
        ...a,
        assignedPeriods: assigned,
        deltaPeriods: delta,
        seats: [...a.seats].sort((x, y) => x.slotKey.localeCompare(y.slotKey)),
      };
    })
    .sort((a, b) => b.targetPeriods - a.targetPeriods || a.teacherName.localeCompare(b.teacherName, 'vi'));

  const totalTarget = roundPeriods(audits.reduce((s, a) => s + a.targetPeriods, 0));
  const totalRequired = roundPeriods(seats.reduce((s, seat) => s + seat.periods, 0));
  const totalAssigned = roundPeriods(audits.reduce((s, a) => s + a.assignedPeriods, 0));
  const maxAbs = audits.reduce((m, a) => Math.max(m, Math.abs(a.deltaPeriods)), 0);
  const meanAbs = audits.length > 0
    ? roundPeriods(audits.reduce((s, a) => s + Math.abs(a.deltaPeriods), 0) / audits.length)
    : 0;
  const exactOrNearCount = audits.filter(a => Math.abs(a.deltaPeriods) <= 0.35).length;

  return {
    campusKey,
    campusLabel: CAMPUS_LABEL_BY_KEY[campusKey],
    totalTargetPeriods: totalTarget,
    totalRequiredPeriods: totalRequired,
    totalAssignedPeriods: totalAssigned,
    totalDeltaPeriods: roundPeriods(totalAssigned - totalTarget),
    totalRoomPeriods: roundPeriods(totalRoomPeriods),
    totalHallwayPeriods: roundPeriods(totalHallwayPeriods),
    maxAbsTeacherDelta: roundPeriods(maxAbs),
    meanAbsTeacherDelta: meanAbs,
    exactOrNearCount,
    conflictCount,
    teacherAudits: audits,
    seats,
  };
}

function getEligibleTeachers(
  teachers: Teacher[],
  campusKey: Ck1CampusKey,
  proctoringMap: ExamProctoringPeriodsMap
): Array<{ id: string; name: string; target: number }> {
  return teachers
    .filter(t => t.campus === campusKey)
    .map(t => ({
      id: t.id,
      name: t.name,
      target: Number(proctoringMap[t.id]?.ck1 ?? 0),
    }))
    .filter(t => t.target > 0)
    .sort((a, b) => b.target - a.target || a.name.localeCompare(b.name, 'vi'));
}

function parseClassNumericSuffix(className: string): number {
  const m = className.match(/A(\d+)/i);
  return m ? Number(m[1]) : 99;
}

function buildThcsCampusPlan(
  campusKey: 'THCSDBK' | 'THCSTK',
  classes: ClassGroup[],
  slots: Array<{ classId: string; subjectId?: string; teacherId?: string }>,
  teachers: Teacher[],
  proctoringMap: ExamProctoringPeriodsMap,
  manualOverrides?: Record<string, string>
): Ck1CampusPlan {
  const campusClasses = classes
    .filter(c => c.campus === campusKey)
    .sort((a, b) => {
      const ga = normalizeGradeNum(a.grade);
      const gb = normalizeGradeNum(b.grade);
      if (ga !== gb) return ga - gb;
      return parseClassNumericSuffix(a.name) - parseClassNumericSuffix(b.name);
    });

  // Đốc Binh Kiều: mỗi khối từ phòng 01 -> 06 (K8: P.01-06, K9: P.01-06; K6: P.01-06, K7: P.01-06)
  // Tân Kiều: mỗi khối từ phòng 07 -> 10, riêng K7 chỉ có 3 phòng 07, 08, 09 (buổi chiều 7 phòng)
  const k89Classes = campusClasses.filter(c => {
    const g = normalizeGradeNum(c.grade);
    return g === 8 || g === 9;
  });
  const k67Classes = campusClasses.filter(c => {
    const g = normalizeGradeNum(c.grade);
    return g === 6 || g === 7;
  });

  const k89Count = k89Classes.length;
  const k67Count = k67Classes.length;

  const startRoomNumForCampus = campusKey === 'THCSTK' ? 7 : 1;

  interface RoomMeta {
    gradeNumber: number;
    roomNumber: number;
    roomLabel: string;
    shift: 'K8_9' | 'K6_7';
    session: Ck1Session;
    gradeLabel: string;
    classHint: string;
  }

  const buildRoomMetas = (
    shift: 'K8_9' | 'K6_7',
    shiftClasses: ClassGroup[],
    session: Ck1Session
  ): RoomMeta[] => {
    const byGrade = new Map<number, ClassGroup[]>();
    for (const c of shiftClasses) {
      const g = normalizeGradeNum(c.grade);
      const arr = byGrade.get(g) ?? [];
      arr.push(c);
      byGrade.set(g, arr);
    }
    const sortedGrades = Array.from(byGrade.keys()).sort((a, b) => a - b);
    const out: RoomMeta[] = [];
    for (const g of sortedGrades) {
      const list = (byGrade.get(g) ?? []).sort(
        (a, b) => parseClassNumericSuffix(a.name) - parseClassNumericSuffix(b.name)
      );
      list.forEach((cls, idx) => {
        const roomNo = startRoomNumForCampus + idx;
        const roomLabel = `P.${String(roomNo).padStart(2, '0')} (K${g})`;
        out.push({
          gradeNumber: g,
          roomNumber: roomNo,
          roomLabel,
          shift,
          session,
          gradeLabel: `Khối ${g}`,
          classHint: cls.name,
        });
      });
    }
    return out;
  };

  const allMetas: RoomMeta[] = [
    ...buildRoomMetas('K8_9', k89Classes, 'Sáng'),
    ...buildRoomMetas('K6_7', k67Classes, 'Chiều'),
  ];

  const rawSeats: RawSeat[] = [];
  for (const rm of allMetas) {
    for (const sub of CK1_THCS_SUBJECT_SLOTS) {
      const slotKey = `${campusKey}_${sub.dateStr}_${rm.session}_M${sub.slotIndexInSession}`;
      const timeStr = rm.session === 'Sáng' ? sub.morningTime : sub.afternoonTime;
      rawSeats.push({
        seatId: `${campusKey}_K${rm.gradeNumber}_P${rm.roomNumber}_${sub.key}`,
        campusKey,
        slotKey,
        slotLabel: `${sub.dayOfWeek} (${sub.dateStr}) • ${rm.session} • ${timeStr} • ${sub.subjectLabel}`,
        dayOfWeek: sub.dayOfWeek,
        dateStr: sub.dateStr,
        session: rm.session,
        slotIndexInSession: sub.slotIndexInSession,
        sessionGroupKey: `${sub.dateStr}_${rm.session}`,
        gradeLabel: rm.gradeLabel,
        subjectLabel: sub.subjectLabel,
        roomLabel: rm.roomLabel,
        role: 'ROOM',
        durationMinutes: sub.durationMinutes,
        periods: sub.durationMinutes / 45,
      });
    }
  }

  const eligible = getEligibleTeachers(teachers, campusKey, proctoringMap);
  const expertiseByTeacher = buildTeacherExpertiseMap(teachers, classes, slots);
  const reqsBySlotKey = new Map<string, SlotSubjectRequirement[]>();
  for (const shift of ['K8_9', 'K6_7'] as const) {
    const session: Ck1Session = shift === 'K8_9' ? 'Sáng' : 'Chiều';
    for (const sub of CK1_THCS_SUBJECT_SLOTS) {
      const slotKey = `${campusKey}_${sub.dateStr}_${session}_M${sub.slotIndexInSession}`;
      reqsBySlotKey.set(slotKey, buildThcsSlotRequirements(sub.key, shift));
    }
  }
  const subjectCtx: SubjectConstraintsContext = { expertiseByTeacher, reqsBySlotKey };

  const solvedSeats = solveCampusSeats(campusKey, rawSeats, eligible, manualOverrides, subjectCtx);
  const seatById = new Map(solvedSeats.map(s => [s.seatId, s]));

  const thcsRooms: Ck1ThcsRoomRow[] = allMetas.map(rm => {
    const seatsBySubjectKey: Record<string, Ck1Seat> = {};
    for (const sub of CK1_THCS_SUBJECT_SLOTS) {
      const s = seatById.get(`${campusKey}_K${rm.gradeNumber}_P${rm.roomNumber}_${sub.key}`);
      if (s) seatsBySubjectKey[sub.key] = s;
    }
    return {
      ...rm,
      seatsBySubjectKey,
    };
  });

  const thcsSubjectCoverageByShift: Record<'K8_9' | 'K6_7', Record<string, Ck1SubjectCoverageItem[]>> = {
    K8_9: {},
    K6_7: {},
  };
  for (const shift of ['K8_9', 'K6_7'] as const) {
    const session: Ck1Session = shift === 'K8_9' ? 'Sáng' : 'Chiều';
    for (const sub of CK1_THCS_SUBJECT_SLOTS) {
      const slotKey = `${campusKey}_${sub.dateStr}_${session}_M${sub.slotIndexInSession}`;
      const slotSeats = solvedSeats.filter(s => s.slotKey === slotKey);
      thcsSubjectCoverageByShift[shift][sub.key] = computeSlotCoverage(
        slotSeats,
        reqsBySlotKey.get(slotKey) ?? [],
        eligible,
        subjectCtx
      );
    }
  }

  const audit = computeCampusAudit(campusKey, solvedSeats, eligible);
  return {
    ...audit,
    thcsRooms,
    thcsK89Count: k89Count,
    thcsK67Count: k67Count,
    thcsSubjectCoverageByShift,
  };
}

function buildThptCampusPlan(
  classes: ClassGroup[],
  slots: Array<{ classId: string; subjectId?: string; teacherId?: string }>,
  teachers: Teacher[],
  proctoringMap: ExamProctoringPeriodsMap,
  thptRoomsMap: Ck1ThptRoomsMap,
  manualOverrides?: Record<string, string>
): Ck1CampusPlan {
  const rawSeats: RawSeat[] = [];

  const metaList: Array<{
    def: Ck1ThptSlotDef;
    roomsK10: number;
    roomsK11: number;
    roomsK12: number;
    hallwayCount: number;
    hallwayMinutes: number;
    k10Students: number;
    k11Students: number;
    k12Students: number;
  }> = [];

  for (const def of CK1_THPT_SLOT_DEFS) {
    const cfg = thptRoomsMap[def.id] ?? {};
    const slotKey = `THPT_${def.dateStr}_${def.session}_M${def.slotIndexInSession}`;
    const sessionGroupKey = `${def.dateStr}_${def.session}`;

    if (def.gradeGroup === 'K10') {
      const k10Students = countStudentsForSubject(classes, slots, 10, def.k10SubjectId, def.k10StudentsDefault || 0);
      const roomsK10 = Math.max(1, cfg.k10 ?? Math.ceil(k10Students / 26));
      const hallwayCount = computeThptHallwayCount('K10', roomsK10, 0);
      const mins = def.k10Minutes ?? 45;

      for (let r = 1; r <= roomsK10; r++) {
        rawSeats.push({
          seatId: `${def.id}_K10_P${r}`,
          campusKey: 'THPTDBK',
          slotKey,
          slotLabel: `${def.dayOfWeek} (${def.dateStr}) • Chiều • ${def.subjectLabel}`,
          dayOfWeek: def.dayOfWeek,
          dateStr: def.dateStr,
          session: 'Chiều',
          slotIndexInSession: def.slotIndexInSession,
          sessionGroupKey,
          gradeLabel: 'Khối 10',
          subjectLabel: def.subjectLabel,
          roomLabel: `P10.${r}`,
          role: 'ROOM',
          durationMinutes: mins,
          periods: mins / 45,
        });
      }
      for (let h = 1; h <= hallwayCount; h++) {
        rawSeats.push({
          seatId: `${def.id}_HL${h}`,
          campusKey: 'THPTDBK',
          slotKey,
          slotLabel: `${def.dayOfWeek} (${def.dateStr}) • Chiều • ${def.subjectLabel}`,
          dayOfWeek: def.dayOfWeek,
          dateStr: def.dateStr,
          session: 'Chiều',
          slotIndexInSession: def.slotIndexInSession,
          sessionGroupKey,
          gradeLabel: 'Khối 10',
          subjectLabel: def.subjectLabel,
          roomLabel: `HL${h}`,
          role: 'HALLWAY',
          durationMinutes: mins,
          periods: mins / 45,
        });
      }

      metaList.push({
        def,
        roomsK10,
        roomsK11: 0,
        roomsK12: 0,
        hallwayCount,
        hallwayMinutes: mins,
        k10Students,
        k11Students: 0,
        k12Students: 0,
      });
    } else {
      const k11Students = countStudentsForSubject(classes, slots, 11, def.k11SubjectId, def.k11StudentsDefault || 0);
      const k12Students = countStudentsForSubject(classes, slots, 12, def.k12SubjectId, def.k12StudentsDefault || 0);
      const roomsK11 = Math.max(1, cfg.k11 ?? Math.ceil(k11Students / 26));
      const roomsK12 = Math.max(1, cfg.k12 ?? Math.ceil(k12Students / 26));
      const hallwayCount = computeThptHallwayCount('K11_12', 0, roomsK12);
      const m11 = def.k11Minutes ?? 45;
      const m12 = def.k12Minutes ?? 50;
      const hlMins = Math.max(m11, m12);

      for (let r = 1; r <= roomsK11; r++) {
        rawSeats.push({
          seatId: `${def.id}_K11_P${r}`,
          campusKey: 'THPTDBK',
          slotKey,
          slotLabel: `${def.dayOfWeek} (${def.dateStr}) • Sáng • ${def.subjectLabel}`,
          dayOfWeek: def.dayOfWeek,
          dateStr: def.dateStr,
          session: 'Sáng',
          slotIndexInSession: def.slotIndexInSession,
          sessionGroupKey,
          gradeLabel: 'Khối 11',
          subjectLabel: def.subjectLabel,
          roomLabel: `P11.${r}`,
          role: 'ROOM',
          durationMinutes: m11,
          periods: m11 / 45,
        });
      }
      for (let r = 1; r <= roomsK12; r++) {
        rawSeats.push({
          seatId: `${def.id}_K12_P${r}`,
          campusKey: 'THPTDBK',
          slotKey,
          slotLabel: `${def.dayOfWeek} (${def.dateStr}) • Sáng • ${def.subjectLabel}`,
          dayOfWeek: def.dayOfWeek,
          dateStr: def.dateStr,
          session: 'Sáng',
          slotIndexInSession: def.slotIndexInSession,
          sessionGroupKey,
          gradeLabel: 'Khối 12',
          subjectLabel: def.subjectLabel,
          roomLabel: `P12.${r}`,
          role: 'ROOM',
          durationMinutes: m12,
          periods: m12 / 45,
        });
      }
      for (let h = 1; h <= hallwayCount; h++) {
        rawSeats.push({
          seatId: `${def.id}_HL${h}`,
          campusKey: 'THPTDBK',
          slotKey,
          slotLabel: `${def.dayOfWeek} (${def.dateStr}) • Sáng • ${def.subjectLabel}`,
          dayOfWeek: def.dayOfWeek,
          dateStr: def.dateStr,
          session: 'Sáng',
          slotIndexInSession: def.slotIndexInSession,
          sessionGroupKey,
          gradeLabel: 'K11-12',
          subjectLabel: def.subjectLabel,
          roomLabel: `HL${h}`,
          role: 'HALLWAY',
          durationMinutes: hlMins,
          periods: hlMins / 45,
        });
      }

      metaList.push({
        def,
        roomsK10: 0,
        roomsK11,
        roomsK12,
        hallwayCount,
        hallwayMinutes: hlMins,
        k10Students: 0,
        k11Students,
        k12Students,
      });
    }
  }

  const eligible = getEligibleTeachers(teachers, 'THPTDBK', proctoringMap);
  const expertiseByTeacher = buildTeacherExpertiseMap(teachers, classes, slots);
  const reqsBySlotKey = new Map<string, SlotSubjectRequirement[]>();
  for (const def of CK1_THPT_SLOT_DEFS) {
    const slotKey = `THPT_${def.dateStr}_${def.session}_M${def.slotIndexInSession}`;
    reqsBySlotKey.set(slotKey, buildThptSlotRequirements(def));
  }
  const subjectCtx: SubjectConstraintsContext = { expertiseByTeacher, reqsBySlotKey };

  const solvedSeats = solveThptSeats(rawSeats, eligible, manualOverrides, subjectCtx);

  const rawThptSlots: Ck1ThptSlotComputed[] = metaList.map(m => {
    const slotSeats = solvedSeats.filter(s => s.seatId.startsWith(`${m.def.id}_`));
    const totalSlotPeriods = roundPeriods(slotSeats.reduce((sum, s) => sum + s.periods, 0));
    const slotKey = `THPT_${m.def.dateStr}_${m.def.session}_M${m.def.slotIndexInSession}`;
    return {
      ...m,
      hallwayPeriodsEach: roundPeriods(m.hallwayMinutes / 45),
      totalSlotPeriods,
      seats: slotSeats,
      leavingAfterM1: [],
      joiningAtM2: [],
      subjectCoverage: computeSlotCoverage(
        slotSeats,
        reqsBySlotKey.get(slotKey) ?? [],
        eligible,
        subjectCtx
      ),
    };
  });

  // Tính rõ GV nào được về sau M1 / GV nào vào thêm ở M2 trong cùng buổi thi
  const thptSlots: Ck1ThptSlotComputed[] = rawThptSlots.map(sl => {
    if (sl.def.slotIndexInSession !== 2) return sl;
    const m1 = rawThptSlots.find(
      x =>
        x.def.dateStr === sl.def.dateStr &&
        x.def.gradeGroup === sl.def.gradeGroup &&
        x.def.slotIndexInSession === 1
    );
    if (!m1) return sl;
    const m1Map = new Map(m1.seats.filter(s => s.teacherId).map(s => [s.teacherId, s.teacherName]));
    const m2Map = new Map(sl.seats.filter(s => s.teacherId).map(s => [s.teacherId, s.teacherName]));
    const leavingAfterM1 = Array.from(m1Map.entries())
      .filter(([id]) => !m2Map.has(id))
      .map(([teacherId, teacherName]) => ({ teacherId, teacherName }))
      .sort((a, b) => a.teacherName.localeCompare(b.teacherName, 'vi'));
    const joiningAtM2 = Array.from(m2Map.entries())
      .filter(([id]) => !m1Map.has(id))
      .map(([teacherId, teacherName]) => ({ teacherId, teacherName }))
      .sort((a, b) => a.teacherName.localeCompare(b.teacherName, 'vi'));
    return {
      ...sl,
      leavingAfterM1,
      joiningAtM2,
    };
  });

  const audit = computeCampusAudit('THPTDBK', solvedSeats, eligible);
  return {
    ...audit,
    thptSlots,
  };
}

export function generateCk1InvigilationPlan(params: {
  config: SchoolConfig;
  teachers: Teacher[];
  classes: ClassGroup[];
  slots: Array<{ classId: string; subjectId?: string; teacherId?: string }>;
  proctoringMap: ExamProctoringPeriodsMap;
  thptRoomsMap?: Ck1ThptRoomsMap;
  studentsPerRoom?: number;
  manualOverrides?: Record<string, string>;
}): Ck1FullSchedulePlan {
  const thptRoomsMap =
    params.thptRoomsMap && Object.keys(params.thptRoomsMap).length > 0
      ? params.thptRoomsMap
      : buildDefaultThptRoomsMap(params.classes, params.slots, params.studentsPerRoom ?? 26);

  const thptPlan = buildThptCampusPlan(
    params.classes,
    params.slots,
    params.teachers,
    params.proctoringMap,
    thptRoomsMap,
    params.manualOverrides
  );
  const dbkPlan = buildThcsCampusPlan(
    'THCSDBK',
    params.classes,
    params.slots,
    params.teachers,
    params.proctoringMap,
    params.manualOverrides
  );
  const tkPlan = buildThcsCampusPlan(
    'THCSTK',
    params.classes,
    params.slots,
    params.teachers,
    params.proctoringMap,
    params.manualOverrides
  );

  return {
    academicYear: params.config.academicYear || '2026 - 2027',
    generatedAt: Date.now(),
    thptRoomsMap,
    campuses: {
      THPTDBK: thptPlan,
      THCSDBK: dbkPlan,
      THCSTK: tkPlan,
    },
    totalConflicts: thptPlan.conflictCount + dbkPlan.conflictCount + tkPlan.conflictCount,
  };
}

// ============================================================
// 5. LƯU CẤU HÌNH CỤC BỘ (GHIM TAY / SỐ PHÒNG THPT)
// ============================================================

export interface Ck1LocalSavedState {
  studentsPerRoom: Ck1RoomCapacityPreset;
  thptRoomsMap: Ck1ThptRoomsMap;
  manualOverrides: Record<string, string>;
  updatedAt: number;
}

function getStorageKey(academicYear: string): string {
  return `ck1_invigilation_schedule_v1_${academicYear.replace(/\s+/g, '_')}`;
}

export function loadCk1LocalSavedState(academicYear: string): Ck1LocalSavedState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(getStorageKey(academicYear));
    if (!raw) return null;
    return JSON.parse(raw) as Ck1LocalSavedState;
  } catch {
    return null;
  }
}

export function saveCk1LocalSavedState(academicYear: string, state: Ck1LocalSavedState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getStorageKey(academicYear), JSON.stringify(state));
  } catch {
    // Bỏ qua nếu bộ nhớ đầy
  }
}

export function clearCk1LocalSavedState(academicYear: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(getStorageKey(academicYear));
  } catch {
    // Ignore
  }
}

// ============================================================
// 6. XUẤT FILE EXCEL A4 (4 SHEET CHUẨN IN ẤN)
// ============================================================

function applyThinBorder(cell: ExcelJS.Cell, color = 'FFCBD5E1') {
  cell.border = {
    top: { style: 'thin', color: { argb: color } },
    left: { style: 'thin', color: { argb: color } },
    bottom: { style: 'thin', color: { argb: color } },
    right: { style: 'thin', color: { argb: color } },
  };
}

function formatShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 2) return fullName;
  return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
}

function setupA4Print(ws: ExcelJS.Worksheet, landscape = true) {
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: landscape ? 'landscape' : 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 },
  };
}

function writeHeaderBlock(ws: ExcelJS.Worksheet, totalCols: number, title: string, subtitle: string) {
  const mid = Math.max(2, Math.floor(totalCols / 2));
  ws.mergeCells(1, 1, 1, mid);
  ws.getCell(1, 1).value = 'SỞ GDĐT TỈNH ĐỒNG THÁP';
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 11, bold: false };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(2, 1, 2, mid);
  ws.getCell(2, 1).value = 'TRƯỜNG THCS VÀ THPT ĐỐC BINH KIỀU';
  ws.getCell(2, 1).font = { name: 'Times New Roman', size: 11, bold: true };
  ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(1, mid + 1, 1, totalCols);
  ws.getCell(1, mid + 1).value = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
  ws.getCell(1, mid + 1).font = { name: 'Times New Roman', size: 11, bold: true };
  ws.getCell(1, mid + 1).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(2, mid + 1, 2, totalCols);
  ws.getCell(2, mid + 1).value = 'Độc lập - Tự do - Hạnh phúc';
  ws.getCell(2, mid + 1).font = { name: 'Times New Roman', size: 11, bold: true, underline: true };
  ws.getCell(2, mid + 1).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(4, 1, 4, totalCols);
  ws.getCell(4, 1).value = title;
  ws.getCell(4, 1).font = { name: 'Times New Roman', size: 14, bold: true, color: { argb: 'FF1E293B' } };
  ws.getCell(4, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(4).height = 26;

  ws.mergeCells(5, 1, 5, totalCols);
  ws.getCell(5, 1).value = subtitle;
  ws.getCell(5, 1).font = { name: 'Times New Roman', size: 10.5, italic: true, color: { argb: 'FF475569' } };
  ws.getCell(5, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(5).height = 18;
}

function buildThptSheet(wb: ExcelJS.Workbook, plan: Ck1CampusPlan, academicYear: string) {
  const ws = wb.addWorksheet('THPT_Diem_Chinh');
  setupA4Print(ws, true);

  const slots = plan.thptSlots ?? [];
  const totalCols = 6;
  writeHeaderBlock(
    ws,
    totalCols,
    'LỊCH PHÂN CÔNG COI KIỂM TRA CUỐI KỲ I - CẤP THPT (ĐIỂM CHÍNH)',
    `Năm học ${academicYear} • Bốc thăm phòng & hành lang trực tiếp theo từng môn • Quy đổi: 45 phút = 1 tiết • Tổng quy định: ${plan.totalRequiredPeriods}t | Dự thảo: ${plan.totalTargetPeriods}t`
  );

  ws.columns = [
    { width: 14 },
    { width: 27 },
    { width: 18 },
    { width: 42 },
    { width: 32 },
    { width: 11 },
  ];

  const writeSection = (startRow: number, title: string, sectionSlots: Ck1ThptSlotComputed[]): number => {
    ws.mergeCells(startRow, 1, startRow, totalCols);
    const titleCell = ws.getCell(startRow, 1);
    titleCell.value = title;
    titleCell.font = { name: 'Times New Roman', size: 11.5, bold: true, color: { argb: 'FF0F172A' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E7FF' } };
    titleCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(startRow).height = 22;
    for (let c = 1; c <= totalCols; c++) applyThinBorder(ws.getCell(startRow, c), 'FF94A3B8');

    const hdrRow = startRow + 1;
    const headers = [
      'Thứ, ngày',
      'Môn - khối kiểm tra',
      'Giờ làm bài / Thời lượng',
      'Danh sách giám thị (bốc thăm phòng & hành lang)',
      'Giáo viên về sau Môn 1',
      'Tổng tiết',
    ];
    headers.forEach((h, i) => {
      const cell = ws.getCell(hdrRow, i + 1);
      cell.value = h;
      cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      applyThinBorder(cell, 'FF1E3A8A');
    });
    ws.getRow(hdrRow).height = 30;

    let r = hdrRow + 1;
    for (const sl of sectionSlots) {
      const uniqueNames = Array.from(
        new Set(sl.seats.map(s => s.teacherName).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b, 'vi'));

      const roomTotal = sl.def.gradeGroup === 'K10' ? sl.roomsK10 : sl.roomsK11 + sl.roomsK12;
      const teacherListText = uniqueNames.map((n, i) => `${i + 1}. ${n}`).join('\n');

      let diffText = '— (Môn đầu buổi)';
      if (sl.def.slotIndexInSession === 2) {
        const parts: string[] = [];
        if (sl.leavingAfterM1.length > 0) {
          parts.push(`VỀ SAU M1 (${sl.leavingAfterM1.length} GV):\n${sl.leavingAfterM1.map(x => `• ${x.teacherName}`).join('\n')}`);
        } else {
          parts.push('Không có GV về sau M1');
        }
        if (sl.joiningAtM2.length > 0) {
          parts.push(`Vào thêm M2 (${sl.joiningAtM2.length} GV):\n${sl.joiningAtM2.map(x => `+ ${x.teacherName}`).join('\n')}`);
        }
        diffText = parts.join('\n\n');
      }

      const covLines = (sl.subjectCoverage ?? [])
        .filter(c => c.assignedTeachers.length > 0)
        .map(c =>
          c.isEnglish
            ? `GV Tiếng Anh (${c.assignedTeachers.length}/${c.totalEligibleSubjectTeachers}): ${c.assignedTeachers.map(t => t.teacherName).join(', ')}`
            : `GV trực đề ${c.label}: ${c.assignedTeachers.map(t => `${t.teacherName} (${t.taughtGradesLabel})`).join(', ')}`
        );
      const subjectCellBase = sl.def.gradeGroup === 'K11_12'
        ? `${sl.def.subjectLabel}\n(${roomTotal}P + ${sl.hallwayCount} HL = ${uniqueNames.length} GT)\nK11: ${sl.roomsK11}P | K12: ${sl.roomsK12}P`
        : `${sl.def.subjectLabel}\n(${roomTotal}P + ${sl.hallwayCount} HL = ${uniqueNames.length} GT)`;

      ws.getCell(r, 1).value = `${sl.def.dayOfWeek}\n${sl.def.dateStr}`;
      ws.getCell(r, 2).value = covLines.length > 0 ? `${subjectCellBase}\n${covLines.join('\n')}` : subjectCellBase;
      ws.getCell(r, 3).value = `${sl.def.timeDisplay}\n${sl.def.durationDisplay}`;
      ws.getCell(r, 4).value = teacherListText;
      ws.getCell(r, 5).value = diffText;
      ws.getCell(r, 6).value = sl.totalSlotPeriods;

      const subjectCellText = String(ws.getCell(r, 2).value ?? '');
      const subjectLines = subjectCellText
        .split('\n')
        .reduce((sum, ln) => sum + Math.max(1, Math.ceil(ln.length / 26)), 0);
      const diffLines = diffText.split('\n').length;
      const lineCount = Math.max(uniqueNames.length, diffLines, subjectLines, 4);
      ws.getRow(r).height = Math.max(42, lineCount * 14.5 + 8);

      for (let c = 1; c <= totalCols; c++) {
        const cell = ws.getCell(r, c);
        cell.font = {
          name: 'Times New Roman',
          size: 9.5,
          bold: c === 1 || c === 6 || (c === 5 && sl.leavingAfterM1.length > 0),
          color: c === 5 && sl.leavingAfterM1.length > 0 ? { argb: 'FF991B1B' } : { argb: 'FF0F172A' },
        };
        cell.alignment = {
          horizontal: c === 4 || (c === 5 && sl.def.slotIndexInSession === 2) ? 'left' : 'center',
          vertical: 'middle',
          wrapText: true,
        };
        if (c === 5 && sl.leavingAfterM1.length > 0) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
        } else if (r % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }
        applyThinBorder(cell);
      }
      r++;
    }
    return r;
  };

  let curRow = 7;
  curRow = writeSection(
    curRow,
    '1. KHỐI 11, 12 (BUỔI SÁNG — Tối thiểu 2 GT hành lang; K12 > 4 phòng: 3 GT hành lang)',
    slots.filter(s => s.def.gradeGroup === 'K11_12')
  );
  curRow++;
  curRow = writeSection(
    curRow,
    '2. KHỐI 10 (BUỔI CHIỀU — Dưới 4 phòng: 1 GT hành lang; Trên 5 phòng: 2 GT hành lang)',
    slots.filter(s => s.def.gradeGroup === 'K10')
  );

  ws.mergeCells(curRow + 1, 1, curRow + 1, 6);
  ws.getCell(curRow + 1, 1).value =
    'Ghi chú: Cấp THPT tổ chức bốc thăm vị trí phòng thi và hành lang trực tiếp trước giờ thi. Môn Công nghệ 12 (lớp 12CB5) không có trong lịch kiểm tra tập trung đính kèm.';
  ws.getCell(curRow + 1, 1).font = { name: 'Times New Roman', size: 9.5, italic: true, color: { argb: 'FF475569' } };
}

function buildThcsSheet(wb: ExcelJS.Workbook, sheetName: string, title: string, plan: Ck1CampusPlan, academicYear: string) {
  const ws = wb.addWorksheet(sheetName);
  setupA4Print(ws, true);

  const totalCols = 7; // Phòng | 6 môn (bỏ cột Lớp tham chiếu)
  writeHeaderBlock(
    ws,
    totalCols,
    title,
    `Năm học ${academicYear} • Quy đổi: 45 phút = 1 tiết (9.00 tiết/phòng) • Tổng cần xếp: ${plan.totalRequiredPeriods}t | Tổng dự thảo: ${plan.totalTargetPeriods}t`
  );

  ws.columns = [
    { width: 13 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
  ];

  const writeShiftTable = (startRow: number, label: string, rows: Ck1ThcsRoomRow[], session: Ck1Session): number => {
    ws.mergeCells(startRow, 1, startRow, totalCols);
    const tc = ws.getCell(startRow, 1);
    tc.value = label;
    tc.font = { name: 'Times New Roman', size: 11, bold: true };
    tc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
    tc.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(startRow).height = 22;
    for (let c = 1; c <= totalCols; c++) applyThinBorder(ws.getCell(startRow, c), 'FF86EFAC');

    const hdrRow = startRow + 1;
    ws.getCell(hdrRow, 1).value = 'Phòng thi';
    CK1_THCS_SUBJECT_SLOTS.forEach((sub, idx) => {
      const time = session === 'Sáng' ? sub.morningTime : sub.afternoonTime;
      ws.getCell(hdrRow, idx + 2).value = `${sub.shortLabel} (${sub.durationMinutes}p)\n${sub.dateStr.slice(0, 5)} ${time}`;
    });
    for (let c = 1; c <= totalCols; c++) {
      const cell = ws.getCell(hdrRow, c);
      cell.font = { name: 'Times New Roman', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF166534' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      applyThinBorder(cell, 'FF166534');
    }
    ws.getRow(hdrRow).height = 32;

    let r = hdrRow + 1;
    let prevGrade = -1;
    for (const room of rows) {
      if (prevGrade !== -1 && prevGrade !== room.gradeNumber) {
        ws.mergeCells(r, 1, r, totalCols);
        const div = ws.getCell(r, 1);
        div.value = `— Khối ${room.gradeNumber} —`;
        div.font = { name: 'Times New Roman', size: 9.5, bold: true, italic: true, color: { argb: 'FF166534' } };
        div.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDF4' } };
        div.alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getRow(r).height = 17;
        for (let c = 1; c <= totalCols; c++) applyThinBorder(ws.getCell(r, c), 'FFBBF7D0');
        r++;
      }
      prevGrade = room.gradeNumber;

      ws.getCell(r, 1).value = room.roomLabel;
      CK1_THCS_SUBJECT_SLOTS.forEach((sub, idx) => {
        const s = room.seatsBySubjectKey[sub.key];
        ws.getCell(r, idx + 2).value = s ? s.teacherName : '';
      });
      ws.getRow(r).height = 21;
      for (let c = 1; c <= totalCols; c++) {
        const cell = ws.getCell(r, c);
        cell.font = { name: 'Times New Roman', size: 9.5, bold: c === 1 };
        cell.alignment = { horizontal: c === 1 ? 'center' : 'left', vertical: 'middle', wrapText: true };
        if (r % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        applyThinBorder(cell);
      }
      r++;
    }
    const shiftKey: 'K8_9' | 'K6_7' = session === 'Sáng' ? 'K8_9' : 'K6_7';
    const covMap = plan.thcsSubjectCoverageByShift?.[shiftKey];
    if (covMap) {
      ws.getCell(r, 1).value = 'GV chuyên môn /\nGV Anh trực nghe';
      ws.getCell(r, 1).font = { name: 'Times New Roman', size: 8.5, bold: true, color: { argb: 'FF065F46' } };
      ws.getCell(r, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
      ws.getCell(r, 1).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      applyThinBorder(ws.getCell(r, 1), 'FF6EE7B7');
      let maxLines = 2;
      CK1_THCS_SUBJECT_SLOTS.forEach((sub, idx) => {
        const items = covMap[sub.key] ?? [];
        const txt = items
          .map(it =>
            it.isEnglish
              ? `Anh (${it.assignedTeachers.length}/${it.totalEligibleSubjectTeachers}):\n${it.assignedTeachers.map(t => t.teacherName).join('\n')}`
              : it.assignedTeachers.map(t => `${t.teacherName} (${t.taughtGradesLabel})`).join('\n')
          )
          .join('\n');
        maxLines = Math.max(maxLines, txt.split('\n').length);
        const cell = ws.getCell(r, idx + 2);
        cell.value = txt;
        cell.font = { name: 'Times New Roman', size: 8.5, bold: false, color: { argb: 'FF064E3B' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        applyThinBorder(cell, 'FF6EE7B7');
      });
      ws.getRow(r).height = Math.max(24, maxLines * 12.5 + 6);
      r++;
    }
    return r;
  };

  const rooms = plan.thcsRooms ?? [];
  let cur = 7;
  cur = writeShiftTable(
    cur,
    `1. KHỐI 8, 9 (BUỔI SÁNG — ${rooms.filter(x => x.shift === 'K8_9').length} phòng)`,
    rooms.filter(x => x.shift === 'K8_9'),
    'Sáng'
  );
  cur++;
  writeShiftTable(
    cur,
    `2. KHỐI 6, 7 (BUỔI CHIỀU — ${rooms.filter(x => x.shift === 'K6_7').length} phòng)`,
    rooms.filter(x => x.shift === 'K6_7'),
    'Chiều'
  );
}

/**
 * Nhóm lịch coi thi của 1 giáo viên theo từng ngày -> buổi (Sáng trước Chiều),
 * bỏ lặp lại ngày/buổi và xuống dòng sau mỗi ngày để dễ đọc trên cả web và Excel.
 * Ví dụ: "04/01: Sáng (Ngữ văn 11, 12; Vật lí 11, 12) | Chiều (Ngữ văn 10; Vật lí 10)"
 */
export function formatTeacherScheduleLinesByDate(seats: Ck1Seat[]): string[] {
  const byDate = new Map<
    string,
    { sortKey: string; sang: Ck1Seat[]; chieu: Ck1Seat[] }
  >();

  for (const s of seats) {
    const shortDate = s.dateStr.slice(0, 5); // "04/01"
    const [dd, mm, yyyy] = s.dateStr.split('/');
    const sortKey = `${yyyy || '2027'}-${mm || '01'}-${dd || '01'}`;
    let entry = byDate.get(shortDate);
    if (!entry) {
      entry = { sortKey, sang: [], chieu: [] };
      byDate.set(shortDate, entry);
    }
    if (s.session === 'Sáng') entry.sang.push(s);
    else entry.chieu.push(s);
  }

  const cleanSub = (label: string) =>
    label.replace('Hóa học HOẶC GDKT&PL', 'Hóa/GDKT&PL');

  const sortSeats = (list: Ck1Seat[]) =>
    [...list].sort((a, b) => a.slotIndexInSession - b.slotIndexInSession);

  return Array.from(byDate.entries())
    .sort((a, b) => a[1].sortKey.localeCompare(b[1].sortKey))
    .map(([shortDate, entry]) => {
      const parts: string[] = [];
      if (entry.sang.length > 0) {
        const subs = Array.from(new Set(sortSeats(entry.sang).map(s => cleanSub(s.subjectLabel))));
        parts.push(`Sáng (${subs.join('; ')})`);
      }
      if (entry.chieu.length > 0) {
        const subs = Array.from(new Set(sortSeats(entry.chieu).map(s => cleanSub(s.subjectLabel))));
        parts.push(`Chiều (${subs.join('; ')})`);
      }
      return `${shortDate}: ${parts.join(' | ')}`;
    });
}

function buildReconciliationSheet(wb: ExcelJS.Workbook, plan: Ck1FullSchedulePlan) {
  const ws = wb.addWorksheet('Doi_Soat_Tiet_CK1');
  setupA4Print(ws, true);

  const totalCols = 8; // Gộp Ca phòng + Ca HL thành 1 cột "Số phòng coi"
  writeHeaderBlock(
    ws,
    totalCols,
    'BẢNG ĐỐI SOÁT SỐ TIẾT COI KIỂM TRA CUỐI KỲ I THEO GIÁO VIÊN',
    `Năm học ${plan.academicYear} • Quy đổi: 45 phút = 1 tiết • Kiểm tra trùng lịch: ${plan.totalConflicts === 0 ? '0 xung đột' : `${plan.totalConflicts} xung đột`}`
  );

  ws.columns = [
    { width: 6 },
    { width: 24 },
    { width: 18 },
    { width: 12 },
    { width: 12 },
    { width: 11 },
    { width: 13 },
    { width: 56 },
  ];

  const headers = [
    'STT',
    'Họ và tên giáo viên',
    'Điểm trường',
    'Tiết dự thảo',
    'Tiết đã xếp',
    'Chênh lệch',
    'Số phòng coi',
    'Chi tiết lịch coi thi (Buổi, ngày, môn)',
  ];
  headers.forEach((h, i) => {
    const cell = ws.getCell(7, i + 1);
    cell.value = h;
    cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    applyThinBorder(cell, 'FF0F172A');
  });
  ws.getRow(7).height = 28;

  let r = 8;
  let stt = 1;
  for (const key of ['THPTDBK', 'THCSDBK', 'THCSTK'] as Ck1CampusKey[]) {
    const cp = plan.campuses[key];
    for (const a of cp.teacherAudits) {
      const lines = formatTeacherScheduleLinesByDate(a.seats);
      const detail = lines.join('\n');

      ws.getCell(r, 1).value = stt++;
      ws.getCell(r, 2).value = a.teacherName;
      ws.getCell(r, 3).value = cp.campusLabel;
      ws.getCell(r, 4).value = a.targetPeriods;
      ws.getCell(r, 5).value = a.assignedPeriods;
      ws.getCell(r, 6).value = a.deltaPeriods;
      ws.getCell(r, 7).value = a.roomCount + a.hallwayCount;
      ws.getCell(r, 8).value = detail;

      const wrappedLineCount = lines.reduce(
        (sum, line) => sum + Math.max(1, Math.ceil(line.length / 72)),
        0
      );
      ws.getRow(r).height = Math.max(20, wrappedLineCount * 14.5 + 8);
      for (let c = 1; c <= totalCols; c++) {
        const cell = ws.getCell(r, c);
        cell.font = {
          name: 'Times New Roman',
          size: 9.5,
          bold: c === 2 || (c === 6 && Math.abs(a.deltaPeriods) > 0.5),
          color: c === 6 && Math.abs(a.deltaPeriods) > 0.5 ? { argb: 'FFB91C1C' } : { argb: 'FF0F172A' },
        };
        cell.alignment = {
          horizontal: c === 2 || c === 8 ? 'left' : 'center',
          vertical: 'middle',
          wrapText: true,
        };
        if (r % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        applyThinBorder(cell);
      }
      r++;
    }
  }
}

function buildTeacherAnnouncementSheet(wb: ExcelJS.Workbook, plan: Ck1FullSchedulePlan) {
  const ws = wb.addWorksheet('Phan_Cong_Coi_KT_CK1');
  setupA4Print(ws, true); // A4 ngang để hiển thị rõ đủ 5 cột

  // 5 cột gọn: A: STT | B: Họ và tên | C: Số phòng coi | D: Số tiết coi | E: Chi tiết lịch coi thi
  ws.columns = [
    { width: 6 },
    { width: 28 },
    { width: 14 },
    { width: 14 },
    { width: 68 },
  ];

  // Header hành chính chuẩn A:C (rộng 48 -> không bao giờ khuất tên trường) | D:E (rộng 82)
  ws.mergeCells('A1:C1');
  ws.getCell('A1').value = 'SỞ GDĐT TỈNH ĐỒNG THÁP';
  ws.getCell('A1').font = { name: 'Times New Roman', size: 11, bold: false };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('A2:C2');
  ws.getCell('A2').value = 'TRƯỜNG THCS VÀ THPT ĐỐC BINH KIỀU';
  ws.getCell('A2').font = { name: 'Times New Roman', size: 11, bold: true };
  ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

  ws.mergeCells('D1:E1');
  ws.getCell('D1').value = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
  ws.getCell('D1').font = { name: 'Times New Roman', size: 11, bold: true };
  ws.getCell('D1').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('D2:E2');
  ws.getCell('D2').value = 'Độc lập - Tự do - Hạnh phúc';
  ws.getCell('D2').font = { name: 'Times New Roman', size: 11, bold: true, underline: true };
  ws.getCell('D2').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.getRow(1).height = 19;
  ws.getRow(2).height = 20;
  ws.getRow(3).height = 10;

  ws.mergeCells('A4:E4');
  ws.getCell('A4').value = 'PHÂN CÔNG COI KIỂM TRA CUỐI KỲ 1';
  ws.getCell('A4').font = { name: 'Times New Roman', size: 14, bold: true, color: { argb: 'FF0F172A' } };
  ws.getCell('A4').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(4).height = 26;

  ws.mergeCells('A5:E5');
  ws.getCell('A5').value = `Năm học ${plan.academicYear}`;
  ws.getCell('A5').font = { name: 'Times New Roman', size: 11, italic: true, color: { argb: 'FF334155' } };
  ws.getCell('A5').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(5).height = 19;
  ws.getRow(6).height = 8;

  // Header bảng gọn gồm 5 cột: STT | Họ và tên | Số phòng coi | Số tiết coi | Chi tiết lịch coi thi (Buổi, ngày, môn)
  const headers = [
    'STT',
    'Họ và tên',
    'Số phòng coi',
    'Số tiết coi',
    'Chi tiết lịch coi thi (Buổi, ngày, môn)',
  ];
  headers.forEach((h, i) => {
    const cell = ws.getCell(7, i + 1);
    cell.value = h;
    cell.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    applyThinBorder(cell, 'FF0F172A');
  });
  ws.getRow(7).height = 28;

  let r = 8;
  const campusOrder: Ck1CampusKey[] = ['THPTDBK', 'THCSDBK', 'THCSTK'];
  for (const key of campusOrder) {
    const cp = plan.campuses[key];
    const audits = cp.teacherAudits;
    if (!audits || audits.length === 0) continue;

    // 1 hàng ngang gom chung Điểm trường (không lặp lại từng dòng)
    const campusTotalRooms = audits.reduce((sum, a) => sum + a.roomCount + a.hallwayCount, 0);
    const campusTotalPeriods = Math.round(audits.reduce((sum, a) => sum + a.assignedPeriods, 0) * 100) / 100;
    ws.mergeCells(r, 1, r, 5);
    const banner = ws.getCell(r, 1);
    banner.value = `${cp.campusLabel} (${audits.length} giáo viên • ${campusTotalRooms} lượt phòng coi • ${campusTotalPeriods} tiết)`;
    banner.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FF1E3A8A' } };
    banner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    banner.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    for (let c = 1; c <= 5; c++) applyThinBorder(ws.getCell(r, c), 'FF94A3B8');
    ws.getRow(r).height = 22;
    r++;

    audits.forEach((a, idx) => {
      const lines = formatTeacherScheduleLinesByDate(a.seats);
      const detail = lines.join('\n');

      ws.getCell(r, 1).value = idx + 1;
      ws.getCell(r, 2).value = a.teacherName;
      ws.getCell(r, 3).value = a.roomCount + a.hallwayCount;
      ws.getCell(r, 4).value = a.assignedPeriods;
      ws.getCell(r, 5).value = detail;

      const wrappedLineCount = lines.reduce(
        (sum, line) => sum + Math.max(1, Math.ceil(line.length / 86)),
        0
      );
      ws.getRow(r).height = Math.max(20, wrappedLineCount * 14.5 + 8);

      for (let c = 1; c <= 5; c++) {
        const cell = ws.getCell(r, c);
        cell.font = {
          name: 'Times New Roman',
          size: c === 5 ? 9.5 : 10,
          bold: c === 2 || c === 3 || c === 4,
          color: { argb: 'FF0F172A' },
        };
        cell.alignment = {
          horizontal: c === 2 || c === 5 ? 'left' : 'center',
          vertical: 'middle',
          wrapText: true,
          indent: c === 2 ? 1 : 0,
        };
        if (idx % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }
        applyThinBorder(cell);
      }
      r++;
    });
  }

  // Khoảng cách trước phần ký tên
  ws.getRow(r).height = 14;
  r++;

  const yearMatch = (plan.academicYear || '').match(/\d{4}/);
  const signYear = yearMatch ? yearMatch[0] : String(new Date().getFullYear());

  // Dòng ngày tháng năm (căn giữa trong cột E - bên phải)
  ws.getCell(r, 5).value = `Đốc Binh Kiều, ngày ... tháng ... năm ${signYear}`;
  ws.getCell(r, 5).font = { name: 'Times New Roman', size: 11, italic: true };
  ws.getCell(r, 5).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(r).height = 20;
  r++;

  // KT. HIỆU TRƯỞNG
  ws.getCell(r, 5).value = 'KT. HIỆU TRƯỞNG';
  ws.getCell(r, 5).font = { name: 'Times New Roman', size: 11, bold: true };
  ws.getCell(r, 5).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(r).height = 19;
  r++;

  // PHÓ HIỆU TRƯỞNG
  ws.getCell(r, 5).value = 'PHÓ HIỆU TRƯỞNG';
  ws.getCell(r, 5).font = { name: 'Times New Roman', size: 11, bold: true };
  ws.getCell(r, 5).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(r).height = 19;
  r++;

  // Chừa trống rộng để ký tên & đóng dấu (~66pt)
  for (let i = 0; i < 3; i++) {
    ws.getRow(r).height = 22;
    r++;
  }

  // Họ tên người ký
  ws.getCell(r, 5).value = 'Nguyễn Minh Trí';
  ws.getCell(r, 5).font = { name: 'Times New Roman', size: 11, bold: true };
  ws.getCell(r, 5).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(r).height = 22;
}

export async function exportCk1InvigilationScheduleExcel(plan: Ck1FullSchedulePlan): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Trường THCS và THPT Đốc Binh Kiều';
  wb.created = new Date();

  buildTeacherAnnouncementSheet(wb, plan);
  buildThptSheet(wb, plan.campuses.THPTDBK, plan.academicYear);
  buildThcsSheet(
    wb,
    'THCS_Doc_Binh_Kieu',
    'LỊCH PHÂN CÔNG COI KIỂM TRA CUỐI KỲ I - THCS ĐIỂM ĐỐC BINH KIỀU',
    plan.campuses.THCSDBK,
    plan.academicYear
  );
  buildThcsSheet(
    wb,
    'THCS_Tan_Kieu',
    'LỊCH PHÂN CÔNG COI KIỂM TRA CUỐI KỲ I - THCS ĐIỂM TÂN KIỀU',
    plan.campuses.THCSTK,
    plan.academicYear
  );
  buildReconciliationSheet(wb, plan);

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Lich_Coi_Kiem_Tra_CK1_${plan.academicYear.replace(/\s+/g, '')}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

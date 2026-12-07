import {
  Assignment,
  ClassGroup,
  SchoolConfig,
  SchoolTimetable,
  Subject,
  Teacher,
  TimetableSlot,
} from '../types';
import { getSlotsForWeek } from './actualTeachingHoursHelper';
import {
  applyBalancedReassignmentRulesToDraftWeeks,
} from '../data/balancedDraftReassignmentPlan';
import {
  DRAFT_CLOUD_VERSION,
  DraftCloudPayload,
  loadDraftLocalCache,
  reconstructDraftFromCloudPayload,
} from './draftCloudSyncHelper';

export type ComprehensivePeriodKey =
  | 'DAU_NAM'
  | 'CUOI_HK1'
  | 'DAU_HK2'
  | 'CUOI_HK2';

export interface ComprehensivePeriodDescriptor {
  key: ComprehensivePeriodKey;
  shortLabel: string;
  fullTitle: string;
  semesterLabel: string;
  sourceNote: string;
  includeAiSubject: boolean;
  includeGddpSubject: boolean;
  isEditable: boolean;
  previousPeriodKey: ComprehensivePeriodKey | null;
}

export const COMPREHENSIVE_PERIOD_ORDER: ComprehensivePeriodKey[] = [
  'DAU_NAM',
  'CUOI_HK1',
  'DAU_HK2',
  'CUOI_HK2',
];

export const COMPREHENSIVE_PERIOD_META: Record<
  ComprehensivePeriodKey,
  ComprehensivePeriodDescriptor
> = {
  DAU_NAM: {
    key: 'DAU_NAM',
    shortLabel: '1. Đầu năm học',
    fullTitle: 'ĐẦU NĂM HỌC (PHÂN CÔNG GỐC HK1)',
    semesterLabel: 'HỌC KỲ I (ĐẦU NĂM HỌC)',
    sourceNote: 'Bảng phân công chuyên môn gốc đầu năm học',
    includeAiSubject: false,
    includeGddpSubject: false,
    isEditable: true,
    previousPeriodKey: null,
  },
  CUOI_HK1: {
    key: 'CUOI_HK1',
    shortLabel: '2. Cuối Học kỳ I',
    fullTitle: 'CUỐI HỌC KỲ I (CẬP NHẬT THEO TKB)',
    semesterLabel: 'HỌC KỲ I (TUẦN 10 – TUẦN 18)',
    sourceNote: 'Dữ liệu Thời khóa biểu thực tế HK1 (Tuần 10–14, GDĐP T11, Địa lí T13)',
    includeAiSubject: false,
    includeGddpSubject: true,
    isEditable: false,
    previousPeriodKey: 'DAU_NAM',
  },
  DAU_HK2: {
    key: 'DAU_HK2',
    shortLabel: '3. Đầu Học kỳ II',
    fullTitle: 'ĐẦU HỌC KỲ II (MỐC TUẦN 19)',
    semesterLabel: 'HỌC KỲ II (TỪ TUẦN 19)',
    sourceNote: 'Tab Dự thảo phân công mới · Mốc Tuần 19 (52 điều chuyển + 53 lớp AI)',
    includeAiSubject: true,
    includeGddpSubject: true,
    isEditable: false,
    previousPeriodKey: 'CUOI_HK1',
  },
  CUOI_HK2: {
    key: 'CUOI_HK2',
    shortLabel: '4. Cuối Học kỳ II',
    fullTitle: 'CUỐI HỌC KỲ II (MỐC TUẦN 28 – TUẦN 35)',
    semesterLabel: 'HỌC KỲ II (TỪ TUẦN 28 ĐẾN HẾT NĂM)',
    sourceNote: 'Tab Dự thảo phân công mới · Mốc Tuần 28 (Đợt 2 hoàn tất cân đối toàn trường)',
    includeAiSubject: true,
    includeGddpSubject: true,
    isEditable: false,
    previousPeriodKey: 'DAU_HK2',
  },
};

export const AI_DISPLAY_SUBJECT: Subject = {
  id: 'sub-ai',
  name: 'Trí tuệ nhân tạo (AI)',
  shortName: 'AI',
  departmentId: 'dept-tieng-anh-tin',
  defaultPeriods: { '10': 1, '11': 1, '12': 1, '6': 1, '7': 1, '8': 1, '9': 1 },
  color: '#6366f1',
};

/**
 * Normalize a timetable slot's subjectId to match ComprehensiveTableView's canonical matrix columns.
 */
function normalizeComprehensiveSlotSubjectId(
  slot: TimetableSlot,
  classLevel?: 'THPT' | 'THCS'
): string | null {
  const rawId = (slot.subjectId || '').toLowerCase().trim();
  const rawName = (slot.subjectName || '').toLowerCase().trim();

  if (rawId === 'sub-chao-co' || rawId === 'chao-co' || rawName === 'chào cờ') {
    return null;
  }
  if (rawId === 'sub-shl' || rawId === 'sub-hdtn-shl' || rawName === 'sinh hoạt lớp') {
    return 'sub-shl';
  }
  if (rawId === 'sub-ai' || rawName.includes('trí tuệ')) {
    return 'sub-ai';
  }
  if (rawId === 'sub-gddp' || rawName.includes('địa phương') || rawName.includes('gdđp')) {
    return 'sub-gddp';
  }
  if (rawId === 'sub-qpan' || rawId === 'qpan') {
    return 'sub-gdqp';
  }
  if (rawId === 'sub-ktpl' || rawId === 'ktpl') {
    return 'sub-gdktpl';
  }
  if (rawId === 'sub-td' || rawId === 'the-duc') {
    return 'sub-gdtc';
  }

  const isHdtn =
    rawId.includes('hdtn') ||
    rawName.includes('hđtn') ||
    rawName.includes('hoạt động trải nghiệm') ||
    rawName.includes('hđ cđ') ||
    rawName.includes('hđ qml');
  if (isHdtn) {
    if (classLevel === 'THPT') {
      return 'sub-hdtn';
    }
    if (rawName.includes('quy mô lớp') || rawName.includes('qml') || rawId === 'sub-hdtn-qml') {
      return 'sub-hdtn-qml';
    }
    return 'sub-hdtn-cd';
  }

  if (rawId === 'sub-lsdl' || rawId === 'sub-lsdl-cs' || rawName === 'lịch sử và địa lí') {
    return 'sub-lsdl-cs';
  }
  if (rawId === 'sub-khtn' || rawId === 'sub-khtn-cs' || rawName === 'khoa học tự nhiên') {
    return 'sub-khtn-cs';
  }

  return slot.subjectId || null;
}

/**
 * Extract canonical Assignment[] strictly from a week's TimetableSlot[] so every matrix cell
 * matches the actual timetable or draft sandbox without stale carry-overs.
 */
export function extractComprehensiveAssignmentsFromSlots(
  slots: TimetableSlot[],
  classes: ClassGroup[],
  options?: {
    includeAiSubject?: boolean;
    includeGddpSubject?: boolean;
  }
): Assignment[] {
  const classById = new Map<string, ClassGroup>(classes.map((c) => [c.id, c]));
  const classByName = new Map<string, ClassGroup>(classes.map((c) => [c.name, c]));

  const includeAi = options?.includeAiSubject ?? true;
  const includeGddp = options?.includeGddpSubject ?? true;

  const grouped = new Map<
    string,
    {
      classId: string;
      subjectId: string;
      periods: number;
      teacherCounts: Map<string, number>;
    }
  >();

  for (const slot of slots || []) {
    if (!slot.teacherId) continue;
    const cls =
      (slot.classId ? classById.get(slot.classId) : undefined) ||
      (slot.className ? classByName.get(slot.className) : undefined);
    if (!cls) continue;

    const canonicalSubId = normalizeComprehensiveSlotSubjectId(slot, cls.level);
    if (!canonicalSubId) continue;
    if (!includeAi && canonicalSubId === 'sub-ai') continue;
    if (!includeGddp && canonicalSubId === 'sub-gddp') continue;

    const key = `${cls.id}_${canonicalSubId}`;
    let entry = grouped.get(key);
    if (!entry) {
      entry = {
        classId: cls.id,
        subjectId: canonicalSubId,
        periods: 0,
        teacherCounts: new Map<string, number>(),
      };
      grouped.set(key, entry);
    }
    entry.periods += 1;
    entry.teacherCounts.set(
      slot.teacherId,
      (entry.teacherCounts.get(slot.teacherId) || 0) + 1
    );
  }

  const result: Assignment[] = [];
  for (const [, entry] of grouped.entries()) {
    const topTeacher = [...entry.teacherCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!topTeacher) continue;

    result.push({
      id: `snap-${entry.classId}-${entry.subjectId}`,
      classId: entry.classId,
      subjectId: entry.subjectId,
      teacherId: topTeacher[0],
      periodsPerWeek: entry.periods,
      note: 'Đồng bộ từ TKB / Dự thảo',
    });
  }

  // Ensure every class has SHL defaulted to its homeroom teacher if TKB omitted SHL
  for (const cls of classes) {
    if (!cls.homeroomTeacherId) continue;
    const hasShl = result.some(
      (a) => a.classId === cls.id && a.subjectId === 'sub-shl'
    );
    if (!hasShl) {
      result.push({
        id: `snap-${cls.id}-sub-shl`,
        classId: cls.id,
        subjectId: 'sub-shl',
        teacherId: cls.homeroomTeacherId,
        periodsPerWeek: 1,
        note: 'GVCN phụ trách SHL',
      });
    }
  }

  return result;
}

/**
 * Resolve draft weekly timetables from Cloud/Local cache if present,
 * or deterministically compute the balanced 80-row draft from live official timetables.
 */
export function resolveDraftWeeklyTimetablesForSummary(
  academicYear: string,
  teachers: Teacher[],
  weeklyTimetables?: Record<number, SchoolTimetable>,
  fallbackTimetable?: SchoolTimetable,
  cloudPayload?: DraftCloudPayload | null
): Record<number, SchoolTimetable> {
  const payload = cloudPayload ?? loadDraftLocalCache();
  if (
    payload &&
    (payload.version || 0) >= DRAFT_CLOUD_VERSION &&
    Array.isArray(payload.week10Slots) &&
    payload.week10Slots.length > 0
  ) {
    return reconstructDraftFromCloudPayload(
      payload,
      academicYear,
      weeklyTimetables,
      fallbackTimetable
    );
  }

  const cleanDraft: Record<number, SchoolTimetable> = {};
  for (let w = 1; w <= 35; w++) {
    const sourceSlots = getSlotsForWeek(w, weeklyTimetables, fallbackTimetable, {
      teachers,
    });
    cleanDraft[w] = {
      id: `draft-tkb-week-${w}`,
      academicYear,
      semester: w <= 18 ? 'HK1' : 'HK2',
      weekNumber: w,
      slots: [...sourceSlots],
      updatedAt: Date.now(),
    };
  }
  return applyBalancedReassignmentRulesToDraftWeeks(cleanDraft, teachers);
}

/**
 * Compute all 4 period Assignment[] arrays at once so switching tabs, comparing diffs,
 * and exporting all 4 tables to Excel use 100% consistent data.
 */
export function buildAllFourPeriodAssignments(params: {
  config: SchoolConfig;
  classes: ClassGroup[];
  teachers: Teacher[];
  initialOrCurrentAssignments: Assignment[];
  weeklyTimetables?: Record<number, SchoolTimetable>;
  fallbackTimetable?: SchoolTimetable;
  draftCloudPayload?: DraftCloudPayload | null;
}): Record<ComprehensivePeriodKey, Assignment[]> {
  const {
    config,
    classes,
    teachers,
    initialOrCurrentAssignments,
    weeklyTimetables,
    fallbackTimetable,
    draftCloudPayload,
  } = params;

  // 1. Đầu năm học: Bảng phân công gốc ban đầu hiện có
  const dauNamAssignments = initialOrCurrentAssignments;

  // 2. Cuối Học kỳ I: TKB thực tế HK1 tại Tuần 18 (bao hàm TKB Tuần 10->14, GDĐP T11, Địa lí T13)
  const hk1EndSlots = getSlotsForWeek(18, weeklyTimetables, fallbackTimetable, {
    teachers,
  });
  const cuoiHk1Assignments = extractComprehensiveAssignmentsFromSlots(
    hk1EndSlots,
    classes,
    {
      includeAiSubject: false,
      includeGddpSubject: true,
    }
  );

  // 3 & 4. Đầu HK2 (Tuần 19) & Cuối HK2 (Tuần 28): Lấy từ Dự thảo phân công mới
  const draftWeeks = resolveDraftWeeklyTimetablesForSummary(
    config.academicYear,
    teachers,
    weeklyTimetables,
    fallbackTimetable,
    draftCloudPayload
  );

  const d19Slots = draftWeeks[19]?.slots || [];
  const d28Slots = draftWeeks[28]?.slots || d19Slots;

  const dauHk2Assignments = extractComprehensiveAssignmentsFromSlots(
    d19Slots,
    classes,
    {
      includeAiSubject: true,
      includeGddpSubject: true,
    }
  );

  const cuoiHk2Assignments = extractComprehensiveAssignmentsFromSlots(
    d28Slots,
    classes,
    {
      includeAiSubject: true,
      includeGddpSubject: true,
    }
  );

  return {
    DAU_NAM: dauNamAssignments,
    CUOI_HK1: cuoiHk1Assignments,
    DAU_HK2: dauHk2Assignments,
    CUOI_HK2: cuoiHk2Assignments,
  };
}

/**
 * Helper used by both ComprehensiveTableView and Excel export to look up
 * the assigned teacherId for a (classId, subjectId) cell.
 */
export function findAssignmentForComprehensiveCell(
  assignments: Assignment[],
  classId: string,
  subjectId: string
): Assignment | undefined {
  const subjectIds =
    subjectId === 'sub-gdqp'
      ? ['sub-gdqp', 'sub-qpan']
      : subjectId === 'sub-shl'
      ? ['sub-shl']
      : subjectId === 'sub-hdtn-qml'
      ? ['sub-hdtn-qml', 'sub-hdtn-shl']
      : subjectId === 'sub-hdtn'
      ? ['sub-hdtn', 'sub-hdtn-cd']
      : [subjectId];

  const direct = assignments.find(
    (a) => a.classId === classId && subjectIds.includes(a.subjectId)
  );
  if (direct || !['sub-su', 'sub-dia'].includes(subjectId)) return direct;

  return assignments.find(
    (a) => a.classId === classId && a.subjectId === 'sub-lsdl-cs'
  );
}

export interface PeriodCellChangeItem {
  classId: string;
  className: string;
  level: 'THPT' | 'THCS';
  subjectId: string;
  subjectShortName: string;
  subjectName: string;
  prevTeacherId: string;
  nextTeacherId: string;
}

/**
 * Compute cell-level changes between two consecutive periods across all 53 classes & active subjects.
 */
export function computeComprehensivePeriodChanges(params: {
  classes: ClassGroup[];
  subjects: Subject[];
  prevAssignments: Assignment[];
  nextAssignments: Assignment[];
  includeAiSubject: boolean;
  includeGddpSubject: boolean;
}): PeriodCellChangeItem[] {
  const {
    classes,
    subjects,
    prevAssignments,
    nextAssignments,
    includeAiSubject,
    includeGddpSubject,
  } = params;

  const subjectPool: Subject[] = [...subjects];
  if (includeAiSubject && !subjectPool.some((s) => s.id === 'sub-ai')) {
    subjectPool.push(AI_DISPLAY_SUBJECT);
  }

  const changes: PeriodCellChangeItem[] = [];

  for (const cls of classes) {
    for (const sub of subjectPool) {
      if (sub.id === 'sub-nv' || sub.id === 'sub-qpan' || sub.id === 'sub-hdtn-shl' || sub.id === 'sub-chao-co' || sub.id === 'sub-lsdl-cs') {
        continue;
      }
      if (sub.id === 'sub-ai' && !includeAiSubject) continue;
      if (sub.id === 'sub-gddp' && !includeGddpSubject) continue;

      const periods = sub.defaultPeriods[cls.grade] || 0;
      if (periods === 0) continue;

      const prevAs = findAssignmentForComprehensiveCell(prevAssignments, cls.id, sub.id);
      const nextAs = findAssignmentForComprehensiveCell(nextAssignments, cls.id, sub.id);

      const prevTId =
        prevAs?.teacherId ||
        (cls.level === 'THCS' && sub.id === 'sub-shl' ? cls.homeroomTeacherId || '' : '');
      const nextTId =
        nextAs?.teacherId ||
        (cls.level === 'THCS' && sub.id === 'sub-shl' ? cls.homeroomTeacherId || '' : '');

      if (prevTId !== nextTId && (prevTId || nextTId)) {
        changes.push({
          classId: cls.id,
          className: cls.name,
          level: cls.level,
          subjectId: sub.id,
          subjectShortName: sub.shortName,
          subjectName: sub.name,
          prevTeacherId: prevTId,
          nextTeacherId: nextTId,
        });
      }
    }
  }

  return changes;
}

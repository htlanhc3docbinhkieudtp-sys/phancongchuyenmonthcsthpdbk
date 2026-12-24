import JSZip from 'jszip';
import {
  ClassGroup,
  Department,
  SchoolConfig,
  SchoolTimetable,
  Subject,
  Teacher,
  TimetableSlot,
} from '../types';
import { ExamPeriodKey, EXAM_PERIOD_CONFIGS } from './examProposerHelper';
import { AdministrativeExportOptions } from './examAdministrativeExportHelper';
import {
  ExamProctoringPeriodsMap,
  applyDraftOptimizedTnPeriods,
  buildProjected3RoundsProctoringMap,
  getDefaultExamProctoringPeriods,
  roundPeriods,
} from './examProctoringPeriodsHelper';
import { calculateAllActualWorkloads, getSlotsForWeek } from './actualTeachingHoursHelper';
import { applyBalancedReassignmentRulesToDraftWeeks } from '../data/balancedDraftReassignmentPlan';
import { loadDraftLocalCache } from './draftCloudSyncHelper';

export type InvigilationSourceMode = 'DRAFT' | 'OFFICIAL';

export interface InvigilationDecisionDocxOptions {
  sourceMode?: InvigilationSourceMode; // 'DRAFT' (mặc định: lấy từ Dự thảo phân công) | 'OFFICIAL' (số tiết thực tế)
  includeLocalEducation?: boolean; // Kèm GV môn Giáo dục địa phương (mặc định: bật)
  includeExperientialActivities?: boolean; // Kèm GV HĐTNHN (mặc định: tắt)
  workingTimeText?: string; // Dòng "Thời gian làm việc" tùy chỉnh
  adminOptions?: AdministrativeExportOptions;
}

export type InvigilationCampusKey = 'THPTDBK' | 'THCSDBK' | 'THCSTK';

export interface InvigilationMemberRow {
  stt: number;
  fullName: string;
  position: string; // Cột 3 (Chức vụ / Nhiệm vụ)
  shortTask: string; // Cột 4 Bảng 1 (DANH SÁCH)
  detailedTask: string; // Cột 4 Bảng 2 (PHÂN CÔNG NHIỆM VỤ)
  shortNote: string; // Cột 5 Bảng 1
  campusLabel: string; // Cột 5 Bảng 2 (Điểm chính / Điểm Đốc Binh Kiều / Điểm Tân Kiều)
  campusKey?: InvigilationCampusKey;
  kind: 'LEADERSHIP' | 'PROCTOR' | 'NON_FOCUSED_EXTRA' | 'STAFF';
  proctoringPeriods?: number;
  nonFocusedSubjects?: string[];
}

export interface InvigilationCampusCount {
  campusKey: InvigilationCampusKey;
  campusLabel: string;
  proctorCount: number;
  nonFocusedExtraCount: number;
  staffCount: number;
  totalPeriods: number;
}

export interface InvigilationDecisionSummary {
  rows: InvigilationMemberRow[];
  leadershipCount: number;
  proctorCount: number;
  nonFocusedExtraCount: number;
  staffCount: number;
  campusCounts: InvigilationCampusCount[];
  totalCount: number;
  totalCountWords: string;
  sourceLabel: string;
}

const TEMPLATE_URL = '/templates/quyet_dinh_coi_kt_template.docx';

const CAMPUS_ORDER: Array<{ key: InvigilationCampusKey; label: string }> = [
  { key: 'THPTDBK', label: 'Điểm chính' },
  { key: 'THCSDBK', label: 'Điểm Đốc Binh Kiều' },
  { key: 'THCSTK', label: 'Điểm Tân Kiều' },
];

const CAMPUS_LABEL_MAP: Record<InvigilationCampusKey, string> = {
  THPTDBK: 'Điểm chính',
  THCSDBK: 'Điểm Đốc Binh Kiều',
  THCSTK: 'Điểm Tân Kiều',
};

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

const IGNORED_SUBJECT_IDS = new Set(['sub-shl', 'sub-hdtn-shl', 'sub-chao-co']);
const GDDP_SUBJECT_IDS = new Set(['sub-gddp']);
const HDTN_SUBJECT_IDS = new Set(['sub-hdtn', 'sub-hdtn-cd', 'sub-hdtn-qml']);

const PERIOD_TEXT_META: Record<
  ExamPeriodKey,
  {
    lower: string;
    upperRoman: string;
    shortCode: string;
    planNumber: string;
    planDateWords: string;
    defaultDateWords: string;
    defaultDateSlash: string;
    defaultWorkingTime: string;
  }
> = {
  gk1: {
    lower: 'giữa kỳ 1',
    upperRoman: 'GIỮA KỲ I',
    shortCode: 'GKI',
    planNumber: '50/KH-THCS&THPTĐBK',
    planDateWords: 'ngày 16 tháng 10 năm 2026',
    defaultDateWords: 'Đồng Tháp, ngày 27 tháng 10 năm 2026',
    defaultDateSlash: '27/10/2026',
    defaultWorkingTime:
      'Ban tổ chức, thư ký: làm việc từ 13 giờ 30 phút ngày 01/11/2026. Giám thị, văn phòng, bảo vệ, y tế: làm việc từ 06 giờ 45 phút ngày 02/11/2026.',
  },
  ck1: {
    lower: 'cuối kỳ 1',
    upperRoman: 'CUỐI KỲ I',
    shortCode: 'CKI',
    planNumber: '102/KH-THCS&THPTĐBK',
    planDateWords: 'ngày 12 tháng 12 năm 2026',
    defaultDateWords: 'Đồng Tháp, ngày 19 tháng 12 năm 2026',
    defaultDateSlash: '19/12/2026',
    defaultWorkingTime:
      'Ban tổ chức, thư ký: làm việc từ 13 giờ 30 phút ngày 03/01/2027. Giám thị, văn phòng, bảo vệ, y tế: làm việc từ 06 giờ 45 phút ngày 04/01/2027.',
  },
  gk2: {
    lower: 'giữa kỳ 2',
    upperRoman: 'GIỮA KỲ II',
    shortCode: 'GKII',
    planNumber: '....../KH-THCS&THPTĐBK',
    planDateWords: 'ngày ..... tháng 03 năm 2027',
    defaultDateWords: 'Đồng Tháp, ngày ..... tháng 03 năm 2027',
    defaultDateSlash: '...../03/2027',
    defaultWorkingTime:
      'Ban tổ chức, thư ký, giám thị, văn phòng, bảo vệ, y tế thực hiện theo lịch coi kiểm tra giữa kỳ 2 năm học 2026 – 2027.',
  },
  ck2: {
    lower: 'cuối kỳ 2',
    upperRoman: 'CUỐI KỲ II',
    shortCode: 'CKII',
    planNumber: '....../KH-THCS&THPTĐBK',
    planDateWords: 'ngày ..... tháng 05 năm 2027',
    defaultDateWords: 'Đồng Tháp, ngày ..... tháng 05 năm 2027',
    defaultDateSlash: '...../05/2027',
    defaultWorkingTime:
      'Ban tổ chức, thư ký, giám thị, văn phòng, bảo vệ, y tế thực hiện theo lịch coi kiểm tra cuối kỳ 2 năm học 2026 – 2027.',
  },
};

export function getDefaultInvigilationWorkingTime(periodKey: ExamPeriodKey): string {
  return PERIOD_TEXT_META[periodKey].defaultWorkingTime;
}

// 5 thành viên Ban tổ chức & Thư ký theo đúng mẫu gốc (KHÔNG trùng lại trong danh sách giám thị)
const LEADERSHIP_NAMES_SET = new Set([
  'lê thanh cường',
  'nguyễn minh trí',
  'phan thanh thảo',
  'nguyễn thanh tòng',
  'trần phước hòa',
]);

// 17 nhân viên hỗ trợ CỨNG (7 Điểm chính + 5 Điểm Đốc Binh Kiều + 5 Điểm Tân Kiều) - TUYỆT ĐỐI KHÔNG THAY ĐỔI
interface HardStaffMember {
  fullName: string;
  position: string;
  shortTask: string;
  detailedTask: string;
  campusKey: InvigilationCampusKey;
}

const HARDCODED_SUPPORT_STAFF: Record<InvigilationCampusKey, HardStaffMember[]> = {
  THPTDBK: [
    {
      fullName: 'Nguyễn Thị Kim Ngọc',
      position: 'Nhân viên văn phòng',
      shortTask: 'Ủy viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THPTDBK',
    },
    {
      fullName: 'Nguyễn Thị Xuyến',
      position: 'Nhân viên thư viện',
      shortTask: 'Ủy viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THPTDBK',
    },
    {
      fullName: 'Minh Tho',
      position: 'Nhân viên Y tế',
      shortTask: 'Ủy viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THPTDBK',
    },
    {
      fullName: 'Phạm Thị Lệ Huyên',
      position: 'Nhân viên thiết bị',
      shortTask: 'Ủy viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THPTDBK',
    },
    {
      fullName: 'Nguyễn Thị Thúy Huỳnh',
      position: 'Giáo vụ',
      shortTask: 'Ủy viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THPTDBK',
    },
    {
      fullName: 'Nguyễn Văn Cường',
      position: 'Bảo vệ',
      shortTask: 'Bảo vệ',
      detailedTask: 'Bảo vệ trong suốt thời gian tổ chức thực hiện kiểm tra',
      campusKey: 'THPTDBK',
    },
    {
      fullName: 'Dương Văn Thắng',
      position: 'Bảo vệ',
      shortTask: 'Bảo vệ',
      detailedTask: 'Bảo vệ trong suốt thời gian tổ chức thực hiện kiểm tra',
      campusKey: 'THPTDBK',
    },
  ],
  THCSDBK: [
    {
      fullName: 'Huỳnh Thị Thu Ngoan',
      position: 'Giáo vụ',
      shortTask: 'Uỷ viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THCSDBK',
    },
    {
      fullName: 'Hồ Văn Hữu',
      position: 'Nhân viên thư viện',
      shortTask: 'Uỷ viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THCSDBK',
    },
    {
      fullName: 'Nguyễn Văn Chữ',
      position: 'Nhân viên thiết bị',
      shortTask: 'Uỷ viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THCSDBK',
    },
    {
      fullName: 'Trần Thị Bích Hạnh',
      position: 'Y tế học đường',
      shortTask: 'Uỷ viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THCSDBK',
    },
    {
      fullName: 'Nguyễn Văn Thuấn',
      position: 'Bảo vệ',
      shortTask: 'Bảo vệ',
      detailedTask: 'Bảo vệ trong suốt thời gian tổ chức thực hiện kiểm tra',
      campusKey: 'THCSDBK',
    },
  ],
  THCSTK: [
    {
      fullName: 'Nguyễn Thị Kim Kha',
      position: 'Giáo vụ',
      shortTask: 'Uỷ viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THCSTK',
    },
    {
      fullName: 'Đặng Thị Lệ Hoa',
      position: 'Y tế học đường',
      shortTask: 'Uỷ viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THCSTK',
    },
    {
      fullName: 'Trần Hoàng Yến Ngọc',
      position: 'Nhân viên thiết bị',
      shortTask: 'Uỷ viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THCSTK',
    },
    {
      fullName: 'Trần Thị Ngọc Tý',
      position: 'Nhân viên thư viện',
      shortTask: 'Uỷ viên',
      detailedTask: 'Thực hiện công tác văn phòng: thu nhận bài, cắt phách bài kiểm tra',
      campusKey: 'THCSTK',
    },
    {
      fullName: 'Huỳnh Quang Huy',
      position: 'Bảo vệ',
      shortTask: 'Bảo vệ',
      detailedTask: 'Bảo vệ trong suốt thời gian tổ chức thực hiện kiểm tra',
      campusKey: 'THCSTK',
    },
  ],
};

function normalizeNameKey(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function getVietnameseSortKey(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[parts.length - 1] || '';
  const rest = parts.slice(0, -1).join(' ');
  return `${firstName} ${rest}`.toLowerCase();
}

function normalizeCampusKey(campus?: string): InvigilationCampusKey {
  if (campus === 'THPTDBK' || campus === 'THCSDBK' || campus === 'THCSTK') {
    return campus;
  }
  return 'THCSDBK';
}

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Chuyển số nguyên dương thành chữ tiếng Việt chuẩn hành chính (ví dụ: 109 -> "một trăm linh chín", 110 -> "một trăm mười").
 */
export function numberToVietnameseWords(num: number): string {
  if (!Number.isFinite(num) || num < 0) return String(num);
  const n = Math.floor(num);
  if (n === 0) return 'không';

  const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

  const readUnderHundred = (x: number, forceFull: boolean): string => {
    if (x === 0) return '';
    if (x < 10) return forceFull ? `linh ${digits[x]}` : digits[x];
    const tens = Math.floor(x / 10);
    const ones = x % 10;
    const tensWord = tens === 1 ? 'mười' : `${digits[tens]} mươi`;
    if (ones === 0) return tensWord;
    if (ones === 1) return tens === 1 ? `${tensWord} một` : `${tensWord} mốt`;
    if (ones === 4 && tens >= 2) return `${tensWord} tư`;
    if (ones === 5) return `${tensWord} lăm`;
    return `${tensWord} ${digits[ones]}`;
  };

  if (n < 100) return readUnderHundred(n, false);
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    const hWord = `${digits[hundreds]} trăm`;
    return rem === 0 ? hWord : `${hWord} ${readUnderHundred(rem, true)}`;
  }
  return String(n);
}

function normalizeNonFocusedLabel(subject: Subject): string {
  if (subject.id === 'sub-gdqp' || subject.id === 'sub-qpan') return 'GDQP&AN';
  if (subject.id === 'sub-gdtc') return 'GDTC';
  if (subject.id === 'sub-gddp') return 'GDĐP';
  if (HDTN_SUBJECT_IDS.has(subject.id)) return 'HĐTNHN';
  if (subject.id === 'sub-tin') return 'Tin học';
  if (subject.id === 'sub-cn') return 'Công nghệ';
  return subject.name;
}

/**
 * Lấy bảng phân bổ số tiết coi kiểm tra từ Bảng Dự thảo phân công (ưu tiên cache đã lưu;
 * nếu chưa có cache thì tính trực tiếp bằng đúng thuật toán chuẩn của DraftAssignmentView).
 */
export function resolveDraftProctoringMap(
  config: SchoolConfig,
  teachers: Teacher[],
  departments: Department[],
  classes: ClassGroup[],
  subjects: Subject[],
  weeklyTimetables?: Record<number, SchoolTimetable>,
  timetable?: SchoolTimetable,
  officialProctoringPeriods?: ExamProctoringPeriodsMap
): { map: ExamProctoringPeriodsMap; sourceLabel: string } {
  // 1. Kiểm tra bản lưu cục bộ của tab Dự thảo phân công (nếu thầy có chỉnh sửa tay trên web)
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const cached = loadDraftLocalCache();
      if (
        cached?.draftProctoringPeriods &&
        Object.keys(cached.draftProctoringPeriods).length > 0
      ) {
        return {
          map: cached.draftProctoringPeriods,
          sourceLabel: 'Bảng Dự thảo phân công (bản đã lưu)',
        };
      }
    } catch {
      // Fallback sang tính toán trực tiếp từ thuật toán dự thảo
    }
  }

  // 2. Tính trực tiếp theo đúng quy tắc chuẩn của DraftAssignmentView
  const cleanDraft: Record<number, SchoolTimetable> = {};
  for (let w = 1; w <= 35; w++) {
    const sourceSlots = getSlotsForWeek(w, weeklyTimetables, timetable, { teachers });
    cleanDraft[w] = {
      id: `draft-tkb-week-${w}`,
      academicYear: config.academicYear,
      semester: w <= 18 ? 'HK1' : 'HK2',
      weekNumber: w,
      slots: [...sourceSlots],
      updatedAt: Date.now(),
    };
  }
  const balancedDraft = applyBalancedReassignmentRulesToDraftWeeks(cleanDraft, teachers);
  const baseSrc = applyDraftOptimizedTnPeriods(
    officialProctoringPeriods ?? getDefaultExamProctoringPeriods()
  );
  const preBalancedWls = calculateAllActualWorkloads(
    13,
    teachers,
    departments,
    classes,
    subjects,
    config,
    balancedDraft,
    balancedDraft[13],
    35,
    {},
    1,
    35,
    baseSrc
  );
  const projected = buildProjected3RoundsProctoringMap(preBalancedWls, baseSrc);
  return {
    map: projected,
    sourceLabel: 'Bảng Dự thảo phân công',
  };
}

/**
 * Xây dựng danh sách đầy đủ thành viên Hội đồng coi kiểm tra theo đúng 3 điểm trường:
 * 1) 5 thành viên BGH & Thư ký theo mẫu gốc (khử trùng lặp Trần Phước Hòa nếu có tiết coi).
 * 2) Tất cả giáo viên có tiết coi kiểm tra > 0 theo nguồn đã chọn (mặc định: Bảng Dự thảo phân công).
 * 3) Tất cả giáo viên dạy môn tự ra đề, tự chấm (môn không kiểm tra tập trung) chưa có tên ở (1) hoặc (2).
 * 4) Toàn bộ 17 nhân viên hỗ trợ cứng (7 Điểm chính + 5 Điểm Đốc Binh Kiều + 5 Điểm Tân Kiều).
 */
export function buildInvigilationDecisionSummary(
  periodKey: ExamPeriodKey,
  config: SchoolConfig,
  teachers: Teacher[],
  departments: Department[],
  classes: ClassGroup[],
  subjects: Subject[],
  activeSlots: TimetableSlot[],
  weeklyTimetables?: Record<number, SchoolTimetable>,
  timetable?: SchoolTimetable,
  officialProctoringPeriods?: ExamProctoringPeriodsMap,
  options: InvigilationDecisionDocxOptions = {}
): InvigilationDecisionSummary {
  const sourceMode = options.sourceMode ?? 'DRAFT';
  const includeLocalEducation = options.includeLocalEducation ?? true;
  const includeExperientialActivities = options.includeExperientialActivities ?? false;

  let proctoringMap: ExamProctoringPeriodsMap;
  let sourceLabel: string;
  if (sourceMode === 'OFFICIAL' && officialProctoringPeriods) {
    proctoringMap = officialProctoringPeriods;
    sourceLabel = 'Số tiết thực tế đã kê';
  } else {
    const resolved = resolveDraftProctoringMap(
      config,
      teachers,
      departments,
      classes,
      subjects,
      weeklyTimetables,
      timetable,
      officialProctoringPeriods
    );
    proctoringMap = resolved.map;
    sourceLabel = resolved.sourceLabel;
  }

  // Quét danh sách giáo viên dạy các môn tự ra đề, tự chấm (không kiểm tra tập trung) từ TKB thực tế
  const classMap = new Map(classes.map(c => [c.id, c]));
  const subjectMap = new Map(subjects.map(s => [s.id, s]));
  const teacherMap = new Map(teachers.map(t => [t.id, t]));

  const nonFocusedByTeacherId = new Map<string, Set<string>>();
  for (const sl of activeSlots) {
    if (!sl.teacherId || !sl.subjectId) continue;
    const cls = classMap.get(sl.classId);
    const subj = subjectMap.get(sl.subjectId);
    const tch = teacherMap.get(sl.teacherId);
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

    if (!nonFocusedByTeacherId.has(tch.id)) {
      nonFocusedByTeacherId.set(tch.id, new Set());
    }
    nonFocusedByTeacherId.get(tch.id)!.add(normalizeNonFocusedLabel(subj));
  }

  const proctorsByCampus: Record<InvigilationCampusKey, InvigilationMemberRow[]> = {
    THPTDBK: [],
    THCSDBK: [],
    THCSTK: [],
  };
  const extrasByCampus: Record<InvigilationCampusKey, InvigilationMemberRow[]> = {
    THPTDBK: [],
    THCSDBK: [],
    THCSTK: [],
  };

  for (const tch of teachers) {
    if (LEADERSHIP_NAMES_SET.has(normalizeNameKey(tch.name))) {
      // Đã có trong 5 dòng Ban tổ chức & Thư ký ở đầu bảng
      continue;
    }

    const campusKey = normalizeCampusKey(tch.campus);
    const campusLabel = CAMPUS_LABEL_MAP[campusKey];
    const periods = roundPeriods(proctoringMap[tch.id]?.[periodKey] || 0);
    const nfSubs = nonFocusedByTeacherId.get(tch.id);

    const safeName =
      tch.id === 'tch-ls-10' || /nguyễn\s+quốc\s+t[aấâ]n/i.test(tch.name)
        ? 'Nguyễn Quốc Tân'
        : tch.name;

    if (periods > 0) {
      proctorsByCampus[campusKey].push({
        stt: 0,
        fullName: safeName,
        position: 'Giáo viên',
        shortTask: 'Giám thị',
        detailedTask:
          'Giám thị coi kiểm tra theo phân công của Trưởng ban; Thực hiện nhiệm vụ được quy định theo Quy chế kiểm tra;',
        shortNote: '',
        campusLabel,
        campusKey,
        kind: 'PROCTOR',
        proctoringPeriods: periods,
        nonFocusedSubjects: nfSubs ? Array.from(nfSubs) : undefined,
      });
    } else if (nfSubs && nfSubs.size > 0) {
      const subList = Array.from(nfSubs);
      extrasByCampus[campusKey].push({
        stt: 0,
        fullName: safeName,
        position: 'Giáo viên',
        shortTask: 'Giám thị',
        detailedTask: `Giám thị coi kiểm tra theo phân công của Trưởng ban; Thực hiện nhiệm vụ được quy định theo Quy chế kiểm tra; (Tự ra đề, chấm tại lớp: ${subList.join(
          ', '
        )})`,
        shortNote: '',
        campusLabel,
        campusKey,
        kind: 'NON_FOCUSED_EXTRA',
        nonFocusedSubjects: subList,
      });
    }
  }

  // Sắp xếp từng điểm trường theo tên tiếng Việt gọn gàng
  for (const { key } of CAMPUS_ORDER) {
    proctorsByCampus[key].sort((a, b) =>
      getVietnameseSortKey(a.fullName).localeCompare(getVietnameseSortKey(b.fullName), 'vi')
    );
    extrasByCampus[key].sort((a, b) =>
      getVietnameseSortKey(a.fullName).localeCompare(getVietnameseSortKey(b.fullName), 'vi')
    );
  }

  // Ghép các dòng động theo đúng thứ tự 3 điểm trường của mẫu gốc:
  // Điểm chính (GV + NV cứng) -> Điểm Đốc Binh Kiều (GV + NV cứng) -> Điểm Tân Kiều (GV + NV cứng)
  const dynamicRows: InvigilationMemberRow[] = [];
  const campusCounts: InvigilationCampusCount[] = [];
  let stt = 6; // 1..5 là Ban tổ chức & Thư ký giữ nguyên từ XML mẫu gốc
  let totalProctorCount = 0;
  let totalExtraCount = 0;
  let totalStaffCount = 0;

  for (const { key, label } of CAMPUS_ORDER) {
    const proctors = proctorsByCampus[key];
    const extras = extrasByCampus[key];
    const staffList = HARDCODED_SUPPORT_STAFF[key];
    const campusPeriodSum = roundPeriods(
      proctors.reduce((s, p) => s + (p.proctoringPeriods || 0), 0)
    );

    for (const p of proctors) {
      dynamicRows.push({ ...p, stt: stt++ });
    }
    for (const e of extras) {
      dynamicRows.push({ ...e, stt: stt++ });
    }
    for (const sv of staffList) {
      dynamicRows.push({
        stt: stt++,
        fullName: sv.fullName,
        position: sv.position,
        shortTask: sv.shortTask,
        detailedTask: sv.detailedTask,
        shortNote: '',
        campusLabel: label,
        campusKey: key,
        kind: 'STAFF',
      });
    }

    totalProctorCount += proctors.length;
    totalExtraCount += extras.length;
    totalStaffCount += staffList.length;
    campusCounts.push({
      campusKey: key,
      campusLabel: label,
      proctorCount: proctors.length,
      nonFocusedExtraCount: extras.length,
      staffCount: staffList.length,
      totalPeriods: campusPeriodSum,
    });
  }

  const leadershipCount = 5;
  const totalCount = leadershipCount + dynamicRows.length;

  return {
    rows: dynamicRows,
    leadershipCount,
    proctorCount: totalProctorCount,
    nonFocusedExtraCount: totalExtraCount,
    staffCount: totalStaffCount,
    campusCounts,
    totalCount,
    totalCountWords: numberToVietnameseWords(totalCount),
    sourceLabel,
  };
}

function extractParagraphText(pXml: string): string {
  const texts: string[] = [];
  const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
  let m: RegExpExecArray | null;
  while ((m = tRegex.exec(pXml)) !== null) {
    texts.push(m[1]);
  }
  return texts.join('');
}

function replaceParagraphByMarker(
  xml: string,
  marker: string,
  buildReplacement: (originalPXml: string) => string
): string {
  const pRegex = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  let replaced = false;
  return xml.replace(pRegex, match => {
    if (replaced) return match;
    const plain = extractParagraphText(match);
    if (plain.includes(marker)) {
      replaced = true;
      return buildReplacement(match);
    }
    return match;
  });
}

function replaceAllParagraphsByMarker(
  xml: string,
  marker: string,
  buildReplacement: (originalPXml: string) => string
): string {
  const pRegex = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  return xml.replace(pRegex, match => {
    const plain = extractParagraphText(match);
    if (plain.includes(marker)) {
      return buildReplacement(match);
    }
    return match;
  });
}

function extractSlashDate(locationDateText?: string): string | null {
  if (!locationDateText) return null;
  const m = locationDateText.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i);
  if (!m) return null;
  return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`;
}

function buildTableRowXml(
  widths: number[],
  values: string[],
  alignments: Array<'center' | 'left'>
): string {
  const cellsXml = widths
    .map((w, idx) => {
      const val = values[idx] || '';
      const jcXml = alignments[idx] === 'center' ? '<w:jc w:val="center"/>' : '';
      const spacingXml = idx === 2 || idx === 3 ? '<w:spacing w:before="20" w:after="20"/>' : '';
      const textXml = val ? `<w:t xml:space="preserve">${xmlEscape(val)}</w:t>` : '';
      return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr>${spacingXml}${jcXml}<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:pPr>${
        textXml
          ? `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr>${textXml}</w:r>`
          : ''
      }</w:p></w:tc>`;
    })
    .join('');

  return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cellsXml}</w:tr>`;
}

function patchMemberTableXml(
  originalTableXml: string,
  widths: number[],
  dynamicRows: InvigilationMemberRow[],
  isDetailedTable: boolean,
  shortPeriodCode: string
): string {
  const tblHeaderMatch = originalTableXml.match(/^(<w:tbl\b.*?<w:tblGrid>.*?<\/w:tblGrid>)/s);
  if (!tblHeaderMatch) {
    throw new Error('Không đọc được cấu trúc bảng trong file mẫu Hội đồng coi kiểm tra.');
  }

  const rowMatches = originalTableXml.match(/<w:tr\b.*?<\/w:tr>/gs);
  if (!rowMatches || rowMatches.length < 6) {
    throw new Error('Bảng trong file mẫu Hội đồng coi kiểm tra thiếu hàng tiêu đề hoặc BGH.');
  }

  // Hàng tiêu đề: giữ nguyên XML gốc + bật lặp tiêu đề khi in sang trang mới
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

  // Giữ nguyên 5 dòng Ban tổ chức & Thư ký (R1..R5), đồng thời cập nhật GKI -> CKI trong bảng nhiệm vụ cụ thể
  const leadershipRowsXml = rowMatches.slice(1, 6).map(tr => {
    let updated = tr.replace(/GKI/g, shortPeriodCode);
    if (!updated.includes('<w:cantSplit')) {
      if (updated.includes('<w:trPr>')) {
        updated = updated.replace('<w:trPr>', '<w:trPr><w:cantSplit/>');
      } else {
        updated = updated.replace(/<w:tr\b[^>]*>/, m => `${m}<w:trPr><w:cantSplit/></w:trPr>`);
      }
    }
    return updated;
  });

  const bodyRowsXml = dynamicRows.map(row =>
    isDetailedTable
      ? buildTableRowXml(
          widths,
          [String(row.stt), row.fullName, row.position, row.detailedTask, row.campusLabel],
          ['center', 'left', 'left', 'left', 'center']
        )
      : buildTableRowXml(
          widths,
          [String(row.stt), row.fullName, row.position, row.shortTask, row.shortNote],
          ['center', 'left', 'left', 'left', 'center']
        )
  );

  return `${tblHeaderMatch[1]}${headerRowXml}${leadershipRowsXml.join('')}${bodyRowsXml.join('')}</w:tbl>`;
}

/**
 * Sửa trực tiếp trên file mẫu "Quyết định thành lập hội đồng coi kiểm tra CK1.docx" bằng JSZip
 * để giữ nguyên 100% thể thức, lề A4, font Times New Roman 13pt, chữ ký và cả 2 bảng biểu.
 */
export async function patchInvigilationDecisionDocxTemplate(
  templateData: ArrayBuffer | Uint8Array,
  summary: InvigilationDecisionSummary,
  academicYear: string,
  periodKey: ExamPeriodKey,
  options: InvigilationDecisionDocxOptions = {}
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(templateData);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Không tìm thấy word/document.xml trong file mẫu Hội đồng coi kiểm tra.');
  }

  let docXml = await docFile.async('string');
  const meta = PERIOD_TEXT_META[periodKey];
  const normalizedYear = (academicYear || '2026 - 2027').trim();
  const compactYear = normalizedYear.replace(/\s*-\s*/g, '-').replace(/\s+/g, '');
  const enDashYear = normalizedYear.replace(/\s*-\s*/g, ' – ');

  const candidateDate = options.adminOptions?.locationDateText?.trim() || '';
  const hasRealCustomDate = Boolean(candidateDate && !candidateDate.includes('...'));
  const dateWords = hasRealCustomDate ? candidateDate : meta.defaultDateWords;
  const dateSlash = hasRealCustomDate
    ? extractSlashDate(candidateDate) || meta.defaultDateSlash
    : meta.defaultDateSlash;

  const rawDecisionNum = options.adminOptions?.decisionNumber?.trim() || '';
  const hasRealDecisionNum = Boolean(
    rawDecisionNum && rawDecisionNum.includes('/QĐ') && !rawDecisionNum.includes('...')
  );
  const headerDecisionNum = hasRealDecisionNum
    ? `Số: ${rawDecisionNum}`
    : 'Số:     /QĐ-THCS&THPTĐBK';
  const refDecisionNum = hasRealDecisionNum ? rawDecisionNum : '     /QĐ-THCS&THPTĐBK';

  const workingTimeSentence =
    options.workingTimeText?.trim() || meta.defaultWorkingTime;

  // 1) Cập nhật bảng đầu trang (TBL00): Số Quyết định & Ngày ban hành
  const tbl0End = docXml.indexOf('</w:tbl>');
  if (tbl0End !== -1) {
    let tbl0 = docXml.slice(0, tbl0End + '</w:tbl>'.length);
    tbl0 = replaceParagraphByMarker(tbl0, 'QĐ-THCS&amp;THPTĐBK', original => {
      const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
      const pPr = pPrMatch ? pPrMatch[0] : '';
      return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">${xmlEscape(
        headerDecisionNum
      )}</w:t></w:r></w:p>`;
    });
    tbl0 = replaceParagraphByMarker(tbl0, 'Đồng Tháp', original => {
      const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
      const pPr = pPrMatch ? pPrMatch[0] : '';
      return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:iCs/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">          ${xmlEscape(
        dateWords
      )}</w:t></w:r></w:p>`;
    });
    docXml = tbl0 + docXml.slice(tbl0End + '</w:tbl>'.length);
  }

  // 2) Cập nhật tiêu đề phụ P03 & năm học P04
  docXml = replaceParagraphByMarker(docXml, 'Thành lập Hội đồng coi kiểm tra', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>${xmlEscape(
      `Thành lập Hội đồng coi kiểm tra ${meta.lower}`
    )}</w:t></w:r></w:p>`;
  });

  docXml = replaceParagraphByMarker(docXml, 'Năm học 202', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>${xmlEscape(
      `Năm học ${normalizedYear}`
    )}</w:t></w:r></w:p>`;
  });

  // 3) Chuẩn hóa căn cứ QĐ 2606/QĐ-UBND (sửa lỗi chính tả "Trung hộc" / "sát nhập" trong file mẫu) & cập nhật căn cứ Kế hoạch P08
  docXml = replaceParagraphByMarker(docXml, '2606/QĐ-UBND', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    const decreeText =
      'Căn cứ Quyết định số 2606/QĐ-UBND ngày 13/8/2026 của UBND tỉnh Đồng Tháp về việc sáp nhập Trường Trung học cơ sở Đốc Binh Kiều, Trường Trung học cơ sở Tân Kiều, Trường Trung học Phổ thông Đốc Binh Kiều thành Trường Trung học cơ sở và Trung học phổ thông Đốc Binh Kiều;';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>${xmlEscape(
      decreeText
    )}</w:t></w:r></w:p>`;
  });

  docXml = replaceParagraphByMarker(docXml, 'Căn cứ Kế hoạch số', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    const planText = `Căn cứ Kế hoạch số ${meta.planNumber} ${meta.planDateWords} của Trường THCS và THPT Đốc Binh Kiều về việc tổ chức thực hiện kiểm tra, đánh giá ${meta.lower} năm học ${enDashYear};`;
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:bCs/><w:i/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>${xmlEscape(
      planText
    )}</w:t></w:r></w:p>`;
  });

  // 4) Cập nhật Điều 1 (P11)
  docXml = replaceParagraphByMarker(docXml, 'Nay thành lập Hội đồng coi kiểm tra', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">      </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>Điều 1.</w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve"> Nay thành lập Hội đồng coi kiểm tra ${xmlEscape(
      meta.lower
    )}, năm học ${xmlEscape(enDashYear)} tại Trường THCS và THPT Đốc Binh Kiều gồm các ông, bà: </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>(có danh sách kèm theo).</w:t></w:r></w:p>`;
  });

  // 5) Cập nhật Điều 2 (P12)
  docXml = replaceParagraphByMarker(docXml, 'có nhiệm vụ chỉ đạo', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">      </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>Điều 2.</w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve"> Hội đồng coi kiểm tra ${xmlEscape(
      meta.lower
    )}, năm học ${xmlEscape(
      enDashYear
    )} của Trường THCS và THPT Đốc Binh Kiều có nhiệm vụ chỉ đạo, tổ chức thực hiện coi kiểm tra ${xmlEscape(
      meta.lower
    )} nghiêm túc, đúng quy chế, chất lượng và hiệu quả. Hội đồng coi kiểm tra được hưởng các chế độ theo quy định của Quy chế chi tiêu nội bộ năm 2026 của đơn vị và theo nội dung quy định các văn bản hiện hành.</w:t></w:r></w:p>`;
  });

  // 6) Cập nhật Thời gian làm việc (P13)
  docXml = replaceParagraphByMarker(docXml, 'Thời gian làm việc', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">   </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:i/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">Thời gian làm việc: </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">${xmlEscape(
      workingTimeSentence
    )} Các thành viên Hội đồng thực hiện thời gian làm việc theo quy định của hội đồng và tự giải thể sau khi hoàn thành nhiệm vụ.</w:t></w:r></w:p>`;
  });

  // 7) Cập nhật tiêu đề phụ lục & dòng "(Kèm theo Quyết định số ...)" cho CẢ 2 BẢNG (P27, P28, P38, P39)
  docXml = replaceAllParagraphsByMarker(docXml, 'HỘI ĐỒNG COI', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>${xmlEscape(
      `HỘI ĐỒNG COI KIỂM TRA ${meta.upperRoman} NĂM HỌC ${compactYear}`
    )}</w:t></w:r></w:p>`;
  });

  docXml = replaceAllParagraphsByMarker(docXml, 'Kèm theo Quyết định số', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>${xmlEscape(
      `(Kèm theo Quyết định số ${refDecisionNum}, ngày ${dateSlash} của Trường Trung học cơ sở và Trung học phổ thông Đốc Binh Kiều)`
    )}</w:t></w:r></w:p>`;
  });

  // 8) Cập nhật cả 2 bảng thành viên (TBL 1: DANH SÁCH & TBL 2: PHÂN CÔNG NHIỆM VỤ)
  const tblRegex = /<w:tbl\b.*?<\/w:tbl>/gs;
  const tblMatches = Array.from(docXml.matchAll(tblRegex));
  if (tblMatches.length < 3) {
    throw new Error('File mẫu Hội đồng coi kiểm tra cần có đủ bảng quốc hiệu và 2 bảng danh sách.');
  }

  // Thay từ bảng cuối ngược lên trước để không lệch vị trí index
  const tbl2Match = tblMatches[2];
  const tbl1Match = tblMatches[1];

  const newTbl2 = patchMemberTableXml(
    tbl2Match[0],
    [710, 2693, 1276, 4066, 1842],
    summary.rows,
    true,
    meta.shortCode
  );
  docXml =
    docXml.slice(0, tbl2Match.index!) +
    newTbl2 +
    docXml.slice(tbl2Match.index! + tbl2Match[0].length);

  const newTbl1 = patchMemberTableXml(
    tbl1Match[0],
    [710, 3391, 2524, 2448, 1276],
    summary.rows,
    false,
    meta.shortCode
  );
  docXml =
    docXml.slice(0, tbl1Match.index!) +
    newTbl1 +
    docXml.slice(tbl1Match.index! + tbl1Match[0].length);

  // 9) Cập nhật cả 2 dòng chốt tổng số thành viên (P32 & P43)
  docXml = replaceAllParagraphsByMarker(docXml, 'Tổng cộng danh sách có', original => {
    const pPrMatch = original.match(/<w:pPr>.*?<\/w:pPr>/s);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="nl-NL"/></w:rPr><w:t>${xmlEscape(
      `Tổng cộng danh sách có ${summary.totalCount} (${summary.totalCountWords}) thành viên.`
    )}</w:t></w:r></w:p>`;
  });

  // 10) Đồng bộ lề dưới 20mm (1134 dxa) chuẩn Nghị định 30 giống file Quyết định ra đề CK1
  docXml = docXml.replace(
    /(<w:pgMar\b[^>]*?w:bottom=")\d+(")/g,
    '$11134$2'
  );

  zip.file('word/document.xml', docXml);
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

/**
 * Tải xuống file Word (.docx) Quyết định thành lập Hội đồng coi kiểm tra khổ A4 đúng mẫu gốc.
 */
export async function exportInvigilationDecisionDocxByPeriod(
  periodKey: ExamPeriodKey,
  config: SchoolConfig,
  teachers: Teacher[],
  departments: Department[],
  classes: ClassGroup[],
  subjects: Subject[],
  activeSlots: TimetableSlot[],
  weeklyTimetables?: Record<number, SchoolTimetable>,
  timetable?: SchoolTimetable,
  officialProctoringPeriods?: ExamProctoringPeriodsMap,
  options: InvigilationDecisionDocxOptions = {}
): Promise<InvigilationDecisionSummary> {
  const response = await fetch(TEMPLATE_URL);
  if (!response.ok) {
    throw new Error(`Không tải được file mẫu Quyết định coi kiểm tra (HTTP ${response.status}).`);
  }
  const templateBuffer = await response.arrayBuffer();

  const summary = buildInvigilationDecisionSummary(
    periodKey,
    config,
    teachers,
    departments,
    classes,
    subjects,
    activeSlots,
    weeklyTimetables,
    timetable,
    officialProctoringPeriods,
    options
  );

  const outputBytes = await patchInvigilationDecisionDocxTemplate(
    templateBuffer,
    summary,
    config.academicYear || '2026 - 2027',
    periodKey,
    options
  );

  const periodCfg = EXAM_PERIOD_CONFIGS[periodKey];
  const yearSlug = (config.academicYear || '2026-2027').replace(/\s+/g, '');
  const fileName = `Quyet_Dinh_Hoi_Dong_Coi_KT_${periodCfg.fileSlug}_${yearSlug}.docx`;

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

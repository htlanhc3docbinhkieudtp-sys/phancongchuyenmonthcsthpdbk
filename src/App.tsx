import React, { useState, useEffect, useMemo, lazy } from 'react';
import {
  SchoolConfig,
  Teacher,
  Department,
  Subject,
  ClassGroup,
  Assignment,
  GradeLevel,
  LockedCell,
  WeeklySchedule,
  WeeklyAssignmentItem,
  SchoolTimetable,
  TimetableSlot
} from './types';
import {
  initialSchoolConfig,
  initialDepartments,
  initialSubjects,
  initialClasses,
  initialTeachers,
  initialAssignments,
  initialLockedCells
} from './data/initialData';
import { officialStaffList } from './data/schoolStaffData';
import { buildOfficialWeek4Timetable, loadOfficialWeek4Timetable } from './data/officialWeek4Timetable';
import { buildOfficialWeek5Timetable, loadOfficialWeek5Timetable } from './data/officialWeek5Timetable';
import { buildOfficialWeek6Timetable, loadOfficialWeek6Timetable } from './data/officialWeek6Timetable';
import { buildOfficialWeek7Timetable, loadOfficialWeek7Timetable } from './data/officialWeek7Timetable';
import { buildOfficialWeek8Timetable, loadOfficialWeek8Timetable } from './data/officialWeek8Timetable';
import { buildOfficialWeek9Timetable, loadOfficialWeek9Timetable } from './data/officialWeek9Timetable';
import { buildOfficialWeek10Timetable, loadOfficialWeek10Timetable } from './data/officialWeek10Timetable';
import { buildOfficialWeek11Timetable, loadOfficialWeek11Timetable } from './data/officialWeek11Timetable';
import { buildOfficialWeek12Timetable, loadOfficialWeek12Timetable } from './data/officialWeek12Timetable';
import { buildOfficialWeek13Timetable, loadOfficialWeek13Timetable } from './data/officialWeek13Timetable';
import { buildOfficialWeek14Timetable, loadOfficialWeek14Timetable } from './data/officialWeek14Timetable';
import { buildOfficialWeek15Timetable, loadOfficialWeek15Timetable } from './data/officialWeek15Timetable';
import { buildOfficialWeek16Timetable, loadOfficialWeek16Timetable } from './data/officialWeek16Timetable';
import { buildOfficialWeek17Timetable, loadOfficialWeek17Timetable } from './data/officialWeek17Timetable';
import {
  calculateTeacherWorkloads,
  auditAssignmentConflicts
} from './utils/workloadCalculator';
import {
  exportComprehensiveExcel,
  ExcelImportResult
} from './utils/excelHelper';
import {
  generateBalancedWeeklySchedules,
  WEEKS_HK1,
  WEEKS_HK2
} from './utils/weeklyScheduleHelper';
import {
  generateInitialTimetable,
  buildOfficialWeek2Timetable,
  buildOfficialWeek3Timetable,
  cloneTimetableForWeek,
  createEmptyTimetableForWeek,
  normalizeTimetableSlots
} from './utils/timetableHelper';
import {
  extractAssignmentsFromTimetableSlots,
  supplementWeekScheduleFromTimetable
} from './utils/timetableReconciliationHelper';
import { OFFICIAL_WEEK_2_SLOTS } from './data/officialWeek2Timetable';
import { setBrowserFavicon } from './utils/faviconHelper';
import {
  extractAssignmentsFromTimetable,
  propagateTeacherToTimetableSlots,
  propagateTeacherToWeeklySchedules,
  buildWeeklyScheduleFromTimetableSlots,
  sanitizeAssignmentsList
} from './utils/timetableSyncHelper';
import { calculateAllActualWorkloads } from './utils/actualTeachingHoursHelper';
import {
  persistWeekTimetable,
  persistAllWeeklyTimetables,
  getSynchronousWeek2Backup,
  WEEK2_EXACT_BACKUP_KEY,
  loadAllTimetablesFromIndexedDB,
  deleteBatchWeekTimetablesFromIndexedDB
} from './utils/persistentStorage';
import { loadOfficialGddpAiFromCloud } from './utils/draftCloudSyncHelper';
import {
  ExamProctoringPeriodsMap,
  loadExamProctoringPeriods,
  saveExamProctoringPeriods,
  subscribeExamProctoringPeriods,
  saveExamProctoringPeriodsToCloud,
} from './utils/examProctoringPeriodsHelper';

import { Header } from './components/Header';
import { ViewTabs, ActiveTabType } from './components/ViewTabs';
import { SchoolTimetableView } from './components/SchoolTimetableView';
const ConcurrentDutiesView = lazy(() => import('./components/ConcurrentDutiesView').then(module => ({ default: module.ConcurrentDutiesView })));
const WeeklyScheduleManagerView = lazy(() => import('./components/WeeklyScheduleManagerView').then(module => ({ default: module.WeeklyScheduleManagerView })));
const WeeklyTeachingLogView = lazy(() => import('./components/WeeklyTeachingLogView').then(module => ({ default: module.WeeklyTeachingLogView })));
const DraftAssignmentView = lazy(() => import('./components/DraftAssignmentView').then(module => ({ default: module.DraftAssignmentView })));
const ComprehensiveTableView = lazy(() => import('./components/ComprehensiveTableView').then(module => ({ default: module.ComprehensiveTableView })));
const CurriculumView = lazy(() => import('./components/CurriculumView').then(module => ({ default: module.CurriculumView })));
const ExamProposerView = lazy(() => import('./components/ExamProposerView').then(module => ({ default: module.ExamProposerView })));
const OvertimePayrollView = lazy(() => import('./components/OvertimePayrollView').then(module => ({ default: module.OvertimePayrollView })));
import { ConflictAuditDrawer } from './components/ConflictAuditDrawer';
import { AdminLoginModal } from './components/AdminLoginModal';
import { Footer } from './components/Footer';
import { logoutOnServer } from './utils/adminSessionHelper';
import { ShieldAlert } from 'lucide-react';

const STORAGE_KEY = 'docbinhkieu_phancong_data_v9';

export type UserRole = 'guest' | 'teacher' | 'admin';

interface SchoolPlanBackup {
  config?: SchoolConfig;
  departments?: Department[];
  subjects?: Subject[];
  classes?: ClassGroup[];
  teachers?: Teacher[];
  assignments?: Assignment[];
  lockedCells?: LockedCell[];
  weeklySchedules?: WeeklySchedule[];
  timetable?: SchoolTimetable;
  weeklyTimetables?: Record<number, SchoolTimetable>;
  updatedAt?: number;
}

function safeLocalStorageSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn(`[Storage] Warning: Failed to save "${key}" to localStorage:`, err);
    try {
      const keysToClear: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('docbinhkieu') && !k.includes('_v9') && !k.includes('emergency')) {
          keysToClear.push(k);
        }
      }
      keysToClear.forEach(k => localStorage.removeItem(k));
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}

export default function App() {
  // Authentication & Role State:
  // - 'guest': Chế độ xem tự do (Khách / Người ngoài) -> CHỈ ĐƯỢC XEM DUY NHẤT TAB THỜI KHÓA BIỂU
  // - 'teacher': Giáo viên trường đăng nhập -> Được xem tự do tất cả các tab, KHÔNG được chỉnh sửa bất cứ gì
  // - 'admin': Quản trị viên -> Toàn quyền quản trị và chỉnh sửa
  const [userRole, setUserRole] = useState<'guest' | 'teacher' | 'admin'>(() => {
    const savedRole = localStorage.getItem(`${STORAGE_KEY}_user_role`);
    if (savedRole === 'admin') return 'admin';
    if (savedRole === 'teacher') return 'teacher';
    const legacyAdmin = localStorage.getItem(`${STORAGE_KEY}_is_admin`);
    if (legacyAdmin === 'true') return 'admin';
    return 'guest';
  });

  const [teacherUser, setTeacherUser] = useState<string>(() => {
    return localStorage.getItem(`${STORAGE_KEY}_teacher_name`) || '';
  });

  const isAdmin = userRole === 'admin';
  const isGuest = userRole === 'guest';

  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginModalMode, setLoginModalMode] = useState<'teacher' | 'admin'>('teacher');
  const [loginPromptReason, setLoginPromptReason] = useState<string | null>(null);
  const [officialGddpAiRevision, setOfficialGddpAiRevision] = useState<number>(0);

  useEffect(() => {
    let isMounted = true;
    loadOfficialGddpAiFromCloud().then((remote) => {
      if (isMounted && remote) {
        setOfficialGddpAiRevision((prev) => prev + 1);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Load saved state or default
  const [config, setConfig] = useState<SchoolConfig>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_config`);
    if (saved) {
      const parsed: SchoolConfig = JSON.parse(saved);
      const stdThpt = !parsed.standardThptPeriods || parsed.standardThptPeriods === 17 ? 18 : parsed.standardThptPeriods;
      const stdThcs = !parsed.standardThcsPeriods || parsed.standardThcsPeriods === 19 ? 20 : parsed.standardThcsPeriods;
      return {
        ...parsed,
        academicYear: (!parsed.academicYear || parsed.academicYear.includes('2024')) ? '2026 - 2027' : parsed.academicYear,
        vicePrincipalName: (parsed.vicePrincipalName && parsed.vicePrincipalName.includes('-')) ? 'Nguyễn Minh Trí' : (parsed.vicePrincipalName || 'Nguyễn Minh Trí'),
        standardThptPeriods: stdThpt,
        standardThcsPeriods: stdThcs,
        logoUrl: '/logo.png',
        homeroomReduction: 4
      };
    }
    return {
      ...initialSchoolConfig,
      homeroomReduction: 4,
      logoUrl: '/logo.png'
    };
  });

  useEffect(() => {
    setBrowserFavicon('/logo.png');
  }, []);

  const [proctoringPeriods, setProctoringPeriods] = useState<ExamProctoringPeriodsMap>(() =>
    loadExamProctoringPeriods(config.academicYear)
  );

  useEffect(() => {
    const year = config.academicYear || '2026 - 2027';
    const unsubscribe = subscribeExamProctoringPeriods(
      year,
      (cloudMap) => {
        setProctoringPeriods(cloudMap);
        saveExamProctoringPeriods(year, cloudMap);
      },
      () => {
        // Fallback keeps local cached + GK1 defaults
      }
    );
    return () => unsubscribe();
  }, [config.academicYear]);

  const handleUpdateProctoringPeriods = (nextMap: ExamProctoringPeriodsMap, toastMsg?: string) => {
    const year = config.academicYear || '2026 - 2027';
    setProctoringPeriods(nextMap);
    saveExamProctoringPeriodsToCloud(year, nextMap, isAdmin ? 'Ban Giám hiệu' : 'Quản trị viên');
    if (toastMsg) showToast(toastMsg);
  };

  const [departments, setDepartments] = useState<Department[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_departments`);
    if (saved) {
      const parsed: Department[] = JSON.parse(saved);
      return parsed.filter(d => d.id !== 'dept-van-phong');
    }
    return initialDepartments;
  });

  const [subjects, setSubjects] = useState<Subject[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_subjects`);
    if (saved) {
      const parsed: Subject[] = JSON.parse(saved);
      return parsed.filter(s => s.id !== 'sub-nv');
    }
    return initialSubjects;
  });

  const [classes, setClasses] = useState<ClassGroup[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_classes`);
    return saved ? JSON.parse(saved) : initialClasses;
  });

  const sanitizeTeachersList = (list: Teacher[]): Teacher[] => {
    const officialMap = new Map((officialStaffList || []).map((t) => [t.id, t]));
    return (list || [])
      .filter(t => 
        t.departmentId !== 'dept-van-phong' && 
        !t.id.startsWith('tch-vp') &&
        t.primarySubjectId !== 'sub-nv'
      )
      .map(t => {
        let updated = { ...t };
        const official = officialMap.get(t.id);
        if (official) {
          updated.duties = official.duties || [];
          updated.role = official.role || 'GVBM';
          if (official.baseStandardPeriods !== undefined) {
            updated.baseStandardPeriods = official.baseStandardPeriods;
          }
          if (official.code) {
            updated.code = official.code;
          }
          if (official.campus) {
            updated.campus = official.campus;
          }
          if (official.notes) {
            updated.notes = official.notes;
          }
        }

        if (t.id === 'tch-khtn-9' || t.name === 'Trần Thị Kiều') {
          return {
            ...updated,
            name: 'Trần Thị Kiều',
            code: 'Kiều.TT (10CB2)',
            role: 'GVBM',
            duties: []
          };
        }
        if (t.id === 'tch-td-5' || t.name === 'Lê Minh Đạt') {
          return {
            ...updated,
            name: 'Lê Minh Đạt',
            code: 'Đạt.LM',
            role: 'GVBM',
            campus: 'THCSDBK',
            duties: [],
            baseStandardPeriods: 20,
            notes: 'THCSDBK - Mỹ thuật (Khối 6-9)'
          };
        }
        if (t.id === 'tch-td-2' || t.name === 'Nguyễn Kim Rang' || t.name === 'Đặng Văn Rạng') {
          return { ...updated, name: 'Nguyễn Kim Rạng', code: 'Rạng.NK (TP)', role: 'ToPho', campus: 'THPTDBK' };
        }
        if (t.id === 'tch-ls-1' || t.name === 'Lê Hồng Thủy') {
          return { ...updated, name: 'Lê Hồng Thúy', code: 'Thúy.LH (TT)', role: 'ToTruong', campus: 'THCSDBK' };
        }
        if (t.id === 'tch-td-1' || t.name === 'Lê Văn Nguyện') {
          return { ...updated, name: 'Lê Văn Nguyên', code: 'Nguyên.LV (TT)', role: 'ToTruong', campus: 'THCSDBK' };
        }
        if (t.id === 'tch-khtn-15' || t.name === 'Võ Ngọc Đỉnh Văn' || t.name === 'Võ Ngọc Đình Văn') {
          return {
            ...updated,
            name: 'Võ Ngọc Đình Văn',
            code: 'Văn.VNĐ',
            role: 'GVBM',
            campus: 'THCSTK',
            duties: [],
            customReductionPeriods: 0,
            baseStandardPeriods: 12,
            notes: 'THCSTK - KHTN (Khối 6-9) - Phụ trách công tác Đội (Từ T13: ĐM 12t/tuần theo TT 99/2026, bỏ kiêm nhiệm; T1-12: ĐM 19t +8t Hỗ trợ TPT Đội)',
          };
        }
        if (t.id === 'tch-av-2' || t.name === 'Nguyễn Trung Hiếu') {
          return {
            ...updated,
            name: 'Nguyễn Trung Hiếu',
            code: 'Hiếu.NT (TP-Tin)',
            role: 'ToPho',
            campus: 'THPTDBK',
            duties: [
              {
                id: 'duty-av2-topho',
                type: 'ToPho',
                name: 'Tổ phó chuyên môn',
                reductionPeriods: 1,
                notes: 'Tổ phó Tổ Ngoại ngữ - Tin học (THPTDBK)'
              },
              {
                id: 'duty-av2-cntt',
                type: 'PhuTrachCNTT',
                name: 'Phụ trách CNTT',
                reductionPeriods: 3,
                notes: 'Phụ trách công nghệ thông tin (3 tiết/tuần từ Tuần 10 đến hết năm học)'
              }
            ],
            baseStandardPeriods: 18,
            notes: 'THPTDBK - Tổ phó Tổ Tiếng Anh - Tin học (Khối 10-12) • Phụ trách CNTT (+3t/tuần từ T10)',
          };
        }
        if (t.id === 'tch-td-6' || t.name === 'Lê Ngọc Ẩn') {
          return {
            ...updated,
            name: 'Lê Ngọc Ẩn',
            code: 'Ẩn.LN (7A4)',
            role: 'GVBM',
            campus: 'THCSDBK',
            baseStandardPeriods: 20,
            duties: [],
            customReductionPeriods: 0,
            notes: 'THCSDBK - GDTC (Khối 6-9) - GVCN 7A4'
          };
        }
        if (t.id === 'tch-ls-7' || t.name === 'Ngô Anh Tuấn') {
          return {
            ...updated,
            name: 'Ngô Anh Tuấn',
            code: 'Tuấn.NA',
            role: 'GVBM',
            campus: 'THPTDBK',
            baseStandardPeriods: 18,
            duties: [],
            customReductionPeriods: 0,
            notes: 'THPTDBK - Địa lý (Khối 10-12)'
          };
        }
        if (t.id === 'tch-ls-12' || t.name === 'Nguyễn Thị Lý') {
          return {
            ...updated,
            name: 'Nguyễn Thị Lý',
            code: 'Lý.NT (TPT)',
            role: 'TongPhuTrachDoi',
            campus: 'THCSDBK',
            baseStandardPeriods: 6,
            notes: 'THCSDBK - Địa lý (Khối 6-9) - Tổng phụ trách Đội (Từ T13: ĐM 6t/tuần theo TT 99/2026; T1-12: ĐM 2t/tuần)',
            duties: [
              {
                id: 'duty-tch-ls-12-tpt',
                type: 'TongPhuTrachDoi',
                name: 'Tổng phụ trách Đội',
                reductionPeriods: 0,
                notes: 'Từ Tuần 13 định mức 6 tiết/tuần theo Thông tư 99/2026 (Tuần 1-12: 2 tiết/tuần theo TT 05/2025)'
              }
            ]
          };
        }

        // BGH Leadership standard teaching quota enforcement:
        // Hiệu trưởng: 2 tiết/tuần
        if (t.id === 'tch-bgh-1' || t.name === 'Lê Thanh Cường') {
          return {
            ...updated,
            name: 'Lê Thanh Cường',
            code: 'Cường.LT (HT)',
            role: 'HieuTruong',
            baseStandardPeriods: 2,
            customReductionPeriods: 0,
            duties: []
          };
        }
        // Phó Hiệu trưởng: 3 tiết/tuần (từ Tuần 13 theo TT 99/2026; T1-12: 4t/tuần)
        if (t.id === 'tch-bgh-2' || t.name === 'Nguyễn Minh Trí') {
          return {
            ...updated,
            name: 'Nguyễn Minh Trí',
            code: 'Trí.NM (PHT)',
            role: 'PhoHieuTruong',
            baseStandardPeriods: 3,
            customReductionPeriods: 0,
            duties: []
          };
        }
        if (t.id === 'tch-bgh-3' || t.name === 'Phan Thanh Thảo') {
          return {
            ...updated,
            name: 'Phan Thanh Thảo',
            code: 'Thảo.PT (PHT)',
            role: 'PhoHieuTruong',
            baseStandardPeriods: 3,
            customReductionPeriods: 0,
            duties: []
          };
        }
        if (t.id === 'tch-bgh-4' || t.name === 'Nguyễn Thanh Tòng') {
          return {
            ...updated,
            name: 'Nguyễn Thanh Tòng',
            code: 'Tòng.NT (PHT)',
            role: 'PhoHieuTruong',
            baseStandardPeriods: 3,
            customReductionPeriods: 0,
            duties: []
          };
        }
        if (t.id === 'tch-khtn-2' || t.name === 'Thái Văn Tiến') {
          const otherDuties = (updated.duties || []).filter(d => d.type !== 'PhoCap' && d.type !== 'ToPho');
          return {
            ...updated,
            name: 'Thái Văn Tiến',
            code: 'Tiến.TV (TP-8A7)',
            role: 'ToPho',
            campus: 'THCSTK',
            baseStandardPeriods: 20,
            duties: [
              {
                id: 'duty-k2-topho',
                type: 'ToPho',
                name: 'Tổ phó chuyên môn',
                reductionPeriods: 1,
                notes: 'Tổ phó Tổ KHTN-CN (THCSTK)'
              },
              {
                id: 'duty-k2-phocap',
                type: 'PhoCap',
                name: 'Phổ cập giáo dục',
                reductionPeriods: 1,
                notes: 'Kiêm nhiệm Phổ cập giáo dục (1 tiết/tuần đủ 35 tuần)'
              },
              ...otherDuties
            ],
            notes: 'THCSTK - Tổ phó Tổ KHTN-CN (Khối 6-9) - GVCN 8A7 • Phổ cập (+1t/tuần)'
          };
        }
        if (t.id === 'tch-khtn-22' || t.name === 'Trần Phi Hải') {
          const otherDuties = (updated.duties || []).filter(d => d.type !== 'PhoCap');
          return {
            ...updated,
            name: 'Trần Phi Hải',
            code: 'Hải.TP (8A2)',
            role: 'GVBM',
            campus: 'THCSDBK',
            baseStandardPeriods: 20,
            duties: [
              {
                id: 'duty-k22-phocap',
                type: 'PhoCap',
                name: 'Phổ cập giáo dục',
                reductionPeriods: 1,
                notes: 'Kiêm nhiệm Phổ cập giáo dục (1 tiết/tuần đủ 35 tuần)'
              },
              ...otherDuties
            ],
            notes: 'THCSDBK - Công nghệ (Khối 6-9) - GVCN 8A2 • Phổ cập (+1t/tuần)'
          };
        }
        return updated;
      });
  };

  const [teachers, setTeachers] = useState<Teacher[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_teachers`);
    const rawList: Teacher[] = saved ? JSON.parse(saved) : initialTeachers;
    return sanitizeTeachersList(rawList);
  });

  const [currentWeek, setCurrentWeek] = useState<number>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_current_week`);
    return saved ? Number(saved) : 17;
  });

  // Timetable is the Master Source of Truth
  const [weeklyTimetables, setWeeklyTimetables] = useState<Record<number, SchoolTimetable>>(() => {
    let saved = localStorage.getItem(`${STORAGE_KEY}_weekly_timetables`);
    if (!saved) {
      saved = localStorage.getItem('docbinhkieu_emergency_timetable_backup');
    }
    if (!saved) {
      for (let v = 9; v >= 1; v--) {
        const prev = localStorage.getItem(`docbinhkieu_phancong_data_v${v}_weekly_timetables`);
        if (prev) {
          saved = prev;
          break;
        }
      }
    }
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          const isW1Cleared = localStorage.getItem('docbinhkieu_w1_is_cleared') === 'true';
          // Check Week 1 slots
          if (parsed[1] && parsed[1].slots && parsed[1].slots.length > 0) {
            parsed[1].slots = normalizeTimetableSlots(parsed[1].slots);
          } else if (isW1Cleared) {
            parsed[1] = createEmptyTimetableForWeek(1, initialSchoolConfig.academicYear);
          } else {
            const emergencyW1 = localStorage.getItem('docbinhkieu_emergency_w1_timetable_backup');
            if (emergencyW1) {
              try {
                const pW1 = JSON.parse(emergencyW1);
                if (pW1 && pW1.slots && pW1.slots.length > 0) {
                  parsed[1] = pW1;
                }
              } catch { /* ignore */ }
            }
            if (!parsed[1] || !parsed[1].slots || parsed[1].slots.length === 0) {
              parsed[1] = generateInitialTimetable(initialClasses, initialSubjects, initialTeachers, initialAssignments, initialSchoolConfig);
            }
          }
          // Normalize subject names for all loaded weeks
          Object.keys(parsed).forEach(wk => {
            if (parsed[wk]?.slots) {
              parsed[wk].slots = normalizeTimetableSlots(parsed[wk].slots);
            }
          });

          // Check if there is a dedicated exact Week 2 backup first!
          const exactW2Backup = getSynchronousWeek2Backup();
          if (exactW2Backup && exactW2Backup.slots && exactW2Backup.slots.length > 0) {
            parsed[2] = exactW2Backup;
          } else if (!parsed[2] || !parsed[2].slots || parsed[2].slots.length === 0) {
            parsed[2] = buildOfficialWeek2Timetable(initialSchoolConfig.academicYear);
          }
          parsed[3] = buildOfficialWeek3Timetable(initialSchoolConfig.academicYear);
          parsed[4] = buildOfficialWeek4Timetable(initialSchoolConfig.academicYear);
          parsed[5] = buildOfficialWeek5Timetable(initialSchoolConfig.academicYear);
          parsed[6] = buildOfficialWeek6Timetable(initialSchoolConfig.academicYear);
          parsed[7] = buildOfficialWeek7Timetable(initialSchoolConfig.academicYear);
          parsed[8] = buildOfficialWeek8Timetable(initialSchoolConfig.academicYear);
          parsed[9] = buildOfficialWeek9Timetable(initialSchoolConfig.academicYear);
          parsed[10] = buildOfficialWeek10Timetable(initialSchoolConfig.academicYear);
          parsed[11] = buildOfficialWeek11Timetable(initialSchoolConfig.academicYear);
          parsed[12] = buildOfficialWeek12Timetable(initialSchoolConfig.academicYear);
          parsed[13] = buildOfficialWeek13Timetable(initialSchoolConfig.academicYear);
          parsed[14] = buildOfficialWeek14Timetable(initialSchoolConfig.academicYear);
          parsed[15] = buildOfficialWeek15Timetable(initialSchoolConfig.academicYear);
          parsed[16] = buildOfficialWeek16Timetable(initialSchoolConfig.academicYear);
          parsed[17] = buildOfficialWeek17Timetable(initialSchoolConfig.academicYear);

          return parsed;
        }
      } catch (e) {
        console.error('Failed to parse weekly timetables', e);
      }
    }
    // Emergency W1 check before initial generation
    const isW1Cleared = localStorage.getItem('docbinhkieu_w1_is_cleared') === 'true';
    const emergencyW1 = !isW1Cleared ? localStorage.getItem('docbinhkieu_emergency_w1_timetable_backup') : null;
    const exactW2Backup = getSynchronousWeek2Backup();
    const week2Tkb = (exactW2Backup && exactW2Backup.slots && exactW2Backup.slots.length > 0)
      ? exactW2Backup
      : buildOfficialWeek2Timetable(initialSchoolConfig.academicYear);
    const week3Tkb = buildOfficialWeek3Timetable(initialSchoolConfig.academicYear);
    const week4Tkb = buildOfficialWeek4Timetable(initialSchoolConfig.academicYear);
    const week5Tkb = buildOfficialWeek5Timetable(initialSchoolConfig.academicYear);
    const week6Tkb = buildOfficialWeek6Timetable(initialSchoolConfig.academicYear);
    const week7Tkb = buildOfficialWeek7Timetable(initialSchoolConfig.academicYear);
    const week8Tkb = buildOfficialWeek8Timetable(initialSchoolConfig.academicYear);
    const week9Tkb = buildOfficialWeek9Timetable(initialSchoolConfig.academicYear);
    const week10Tkb = buildOfficialWeek10Timetable(initialSchoolConfig.academicYear);
    const week11Tkb = buildOfficialWeek11Timetable(initialSchoolConfig.academicYear);
    const week12Tkb = buildOfficialWeek12Timetable(initialSchoolConfig.academicYear);
    const week13Tkb = buildOfficialWeek13Timetable(initialSchoolConfig.academicYear);
    const week14Tkb = buildOfficialWeek14Timetable(initialSchoolConfig.academicYear);
    const week15Tkb = buildOfficialWeek15Timetable(initialSchoolConfig.academicYear);
    const week16Tkb = buildOfficialWeek16Timetable(initialSchoolConfig.academicYear);
    const week17Tkb = buildOfficialWeek17Timetable(initialSchoolConfig.academicYear);

    if (emergencyW1) {
      try {
        const pW1 = JSON.parse(emergencyW1);
        if (pW1 && pW1.slots && pW1.slots.length > 0) {
          return {
            1: pW1,
            2: week2Tkb,
            3: week3Tkb,
            4: week4Tkb,
            5: week5Tkb,
            6: week6Tkb,
            7: week7Tkb,
            8: week8Tkb,
            9: week9Tkb,
            10: week10Tkb,
            11: week11Tkb,
            12: week12Tkb,
            13: week13Tkb,
            14: week14Tkb,
            15: week15Tkb,
            16: week16Tkb,
            17: week17Tkb
          };
        }
      } catch { /* ignore */ }
    }
    const week1Tkb = isW1Cleared
      ? createEmptyTimetableForWeek(1, initialSchoolConfig.academicYear)
      : generateInitialTimetable(initialClasses, initialSubjects, initialTeachers, initialAssignments, initialSchoolConfig);
    return {
      1: week1Tkb,
      2: week2Tkb,
      3: week3Tkb,
      4: week4Tkb,
      5: week5Tkb,
      6: week6Tkb,
      7: week7Tkb,
      8: week8Tkb,
      9: week9Tkb,
      10: week10Tkb,
      11: week11Tkb,
      12: week12Tkb,
      13: week13Tkb,
      14: week14Tkb,
      15: week15Tkb,
      16: week16Tkb,
      17: week17Tkb
    };
  });

  // Base assignments are extracted and synchronized directly from Week 1 Timetable
  const [assignments, setAssignments] = useState<Assignment[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_assignments`);
    let baseList = initialAssignments;
    if (saved) {
      try {
        const parsed: Assignment[] = JSON.parse(saved);
        if (parsed && Array.isArray(parsed) && parsed.length > 0) {
          baseList = parsed;
        }
      } catch (e) {
        console.error('Failed to parse assignments', e);
      }
    }
    const w1Slots = weeklyTimetables[1]?.slots;
    if (w1Slots && w1Slots.length > 0) {
      baseList = extractAssignmentsFromTimetable(w1Slots, initialClasses, initialSubjects, initialTeachers, baseList);
    }
    return sanitizeAssignmentsList(baseList, initialClasses, initialSubjects, initialTeachers);
  });

  const [lockedCells, setLockedCells] = useState<LockedCell[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_locked_cells`);
    return saved ? JSON.parse(saved) : initialLockedCells;
  });

  const [weeklySchedules, setWeeklySchedules] = useState<WeeklySchedule[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_weekly_schedules`);
    if (saved) {
      try {
        const parsed: WeeklySchedule[] = JSON.parse(saved);
        const w1 = parsed.find(ws => ws.weekNumber === 1);
        if (!w1 || w1.assignments.length < 600) {
          return generateBalancedWeeklySchedules('HK1', initialAssignments, initialClasses, initialSubjects);
        }
        return parsed;
      } catch (e) {
        console.error('Failed to parse weekly schedules', e);
      }
    }
    return generateBalancedWeeklySchedules('HK1', initialAssignments, initialClasses, initialSubjects);
  });

  const timetable = useMemo(() => {
    if (weeklyTimetables[currentWeek]) {
      return weeklyTimetables[currentWeek];
    }
    if (currentWeek === 1) {
      if (localStorage.getItem('docbinhkieu_w1_is_cleared') === 'true') {
        return createEmptyTimetableForWeek(1, config.academicYear);
      }
      return generateInitialTimetable(classes, subjects, teachers, assignments, config);
    }
    if (currentWeek === 2) {
      return buildOfficialWeek2Timetable(config.academicYear);
    }
    if (currentWeek === 3) {
      return buildOfficialWeek3Timetable(config.academicYear);
    }
    if (currentWeek === 4) {
      return buildOfficialWeek4Timetable(config.academicYear);
    }
    if (currentWeek === 5) {
      return buildOfficialWeek5Timetable(config.academicYear);
    }
    if (currentWeek === 6) {
      return buildOfficialWeek6Timetable(config.academicYear);
    }
    if (currentWeek === 7) {
      return buildOfficialWeek7Timetable(config.academicYear);
    }
    if (currentWeek === 8) {
      return buildOfficialWeek8Timetable(config.academicYear);
    }
    if (currentWeek === 9) {
      return buildOfficialWeek9Timetable(config.academicYear);
    }
    if (currentWeek === 10) {
      return buildOfficialWeek10Timetable(config.academicYear);
    }
    if (currentWeek === 11) {
      return buildOfficialWeek11Timetable(config.academicYear);
    }
    if (currentWeek === 12) {
      return buildOfficialWeek12Timetable(config.academicYear);
    }
    if (currentWeek === 13) {
      return buildOfficialWeek13Timetable(config.academicYear);
    }
    if (currentWeek === 14) {
      return buildOfficialWeek14Timetable(config.academicYear);
    }
    if (currentWeek === 15) {
      return buildOfficialWeek15Timetable(config.academicYear);
    }
    if (currentWeek === 16) {
      return buildOfficialWeek16Timetable(config.academicYear);
    }
    if (currentWeek === 17) {
      return buildOfficialWeek17Timetable(config.academicYear);
    }
    // Weeks 18 to 35: Empty by default as requested by user
    return createEmptyTimetableForWeek(currentWeek, config.academicYear);
  }, [weeklyTimetables, currentWeek, config.academicYear, classes, subjects, teachers, assignments, config]);

  // Active tab state: If guest, restrict to 'timetable'
  const [activeTab, setActiveTab] = useState<ActiveTabType>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_active_tab`) as ActiveTabType | null;
    const initialRole = localStorage.getItem(`${STORAGE_KEY}_user_role`);
    if (!initialRole || initialRole === 'guest') {
      return 'timetable';
    }
    const allowedTabs: ActiveTabType[] = [
      'timetable',
      'concurrent_duties',
      'homeroom',
      'weekly_schedule',
      'weekly_log',
      'draft_assignment',
      'summary',
      'curriculum',
      'exam_evaluation',
      'exam_proposer',
      'overtime_payroll'
    ];
    if (saved === 'homeroom') {
      return 'concurrent_duties';
    }
    if ((saved === 'exam_proposer' || saved === 'exam_evaluation' || saved === 'draft_assignment' || saved === 'overtime_payroll') && initialRole !== 'admin') {
      return 'timetable';
    }
    if (saved && allowedTabs.includes(saved)) {
      return saved === 'exam_proposer' ? 'exam_evaluation' : saved;
    }
    return 'timetable';
  });

  // Guard: Guests are strictly limited to the 'timetable' tab
  useEffect(() => {
    if (isGuest && activeTab !== 'timetable') {
      setActiveTab('timetable');
    }
  }, [isGuest, activeTab]);

  // Guard: Non-admin users cannot access 'exam_proposer', 'exam_evaluation', 'draft_assignment', or 'overtime_payroll'
  useEffect(() => {
    if (!isAdmin && (activeTab === 'exam_proposer' || activeTab === 'exam_evaluation' || activeTab === 'draft_assignment' || activeTab === 'overtime_payroll')) {
      setActiveTab('timetable');
    }
  }, [isAdmin, activeTab]);

  const [openReconcileOnLoad, setOpenReconcileOnLoad] = useState<boolean>(false);

  useEffect(() => {
    safeLocalStorageSet(`${STORAGE_KEY}_active_tab`, activeTab);
  }, [activeTab]);

  const handleTabChange = (tab: ActiveTabType) => {
    if (tab === 'draft_assignment' && !isAdmin) {
      setLoginModalMode('admin');
      setLoginPromptReason(
        'Tab "Dự thảo phân công mới" là không gian làm việc nội bộ của Ban Giám hiệu, chỉ dành riêng cho Quản trị viên để thử nghiệm phân công chuyên môn.'
      );
      setIsLoginModalOpen(true);
      return;
    }
    if ((tab === 'exam_proposer' || tab === 'exam_evaluation') && !isAdmin) {
      setLoginModalMode('admin');
      setLoginPromptReason(
        'Mục "Đề xuất người ra đề kiểm tra" có tính bảo mật cao, chỉ dành riêng cho Ban Giám hiệu / Quản trị viên nhà trường.'
      );
      setIsLoginModalOpen(true);
      return;
    }
    if (tab === 'overtime_payroll' && !isAdmin) {
      setLoginModalMode('admin');
      setLoginPromptReason(
        'Bảng tính tiền dạy thừa giờ là thông tin bảo mật của Ban Giám hiệu, chỉ tài khoản Quản trị viên mới được phép xem.'
      );
      setIsLoginModalOpen(true);
      return;
    }
    if (isGuest && tab !== 'timetable') {
      setLoginModalMode('teacher');
      setLoginPromptReason(
        'Vui lòng đăng nhập với tài khoản Giáo viên hoặc Quản trị viên để xem chi tiết công việc nội bộ của nhà trường.'
      );
      setIsLoginModalOpen(true);
      return;
    }
    setActiveTab(tab);
  };

  const handleLogout = () => {
    void logoutOnServer();
    setUserRole('guest');
    setTeacherUser('');
    localStorage.removeItem(`${STORAGE_KEY}_user_role`);
    localStorage.removeItem(`${STORAGE_KEY}_teacher_name`);
    localStorage.setItem(`${STORAGE_KEY}_is_admin`, 'false');
    setActiveTab('timetable');
    showToast('Đã đăng xuất về chế độ xem tự do (Chỉ xem Thời khóa biểu)!');
  };

  const handleTeacherLoginSuccess = (teacherName: string = 'Giáo viên trường') => {
    setUserRole('teacher');
    setTeacherUser(teacherName);
    localStorage.setItem(`${STORAGE_KEY}_user_role`, 'teacher');
    localStorage.setItem(`${STORAGE_KEY}_teacher_name`, teacherName);
    localStorage.setItem(`${STORAGE_KEY}_is_admin`, 'false');
    setIsLoginModalOpen(false);
    showToast('Đăng nhập thành công với quyền Giáo viên trường! Thầy/Cô có thể xem tự do tất cả các tab nội bộ.');
  };

  const handleAdminLoginSuccess = () => {
    setUserRole('admin');
    localStorage.setItem(`${STORAGE_KEY}_user_role`, 'admin');
    localStorage.setItem(`${STORAGE_KEY}_is_admin`, 'true');
    setIsLoginModalOpen(false);
    showToast('Đăng nhập Quản trị viên thành công! Bạn hiện có toàn quyền quản trị.');
  };

  const weeklyTimetablesRef = React.useRef<Record<number, SchoolTimetable>>(weeklyTimetables);
  useEffect(() => {
    weeklyTimetablesRef.current = weeklyTimetables;
  }, [weeklyTimetables]);

  // Modals state
  const [isConflictDrawerOpen, setIsConflictDrawerOpen] = useState(false);
  const [shouldLoadDisparityData, setShouldLoadDisparityData] = useState(false);
  const openConflictDrawer = () => {
    setShouldLoadDisparityData(true);
    setIsConflictDrawerOpen(true);
  };

  // In-app Notification Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => (prev === msg ? null : prev));
    }, 4000);
  };

  useEffect(() => {
    if (currentWeek === 4) {
      let isMounted = true;
      loadOfficialWeek4Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week4 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 4: week4 }));
          }
        })
        .catch(error => console.error('Failed to load official week 4 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 5) {
      let isMounted = true;
      loadOfficialWeek5Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week5 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 5: week5 }));
          }
        })
        .catch(error => console.error('Failed to load official week 5 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 6) {
      let isMounted = true;
      loadOfficialWeek6Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week6 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 6: week6 }));
          }
        })
        .catch(error => console.error('Failed to load official week 6 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 7) {
      let isMounted = true;
      loadOfficialWeek7Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week7 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 7: week7 }));
          }
        })
        .catch(error => console.error('Failed to load official week 7 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 8) {
      let isMounted = true;
      loadOfficialWeek8Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week8 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 8: week8 }));
          }
        })
        .catch(error => console.error('Failed to load official week 8 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 9) {
      let isMounted = true;
      loadOfficialWeek9Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week9 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 9: week9 }));
          }
        })
        .catch(error => console.error('Failed to load official week 9 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 10) {
      let isMounted = true;
      loadOfficialWeek10Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week10 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 10: week10 }));
          }
        })
        .catch(error => console.error('Failed to load official week 10 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 11) {
      let isMounted = true;
      loadOfficialWeek11Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week11 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 11: week11 }));
          }
        })
        .catch(error => console.error('Failed to load official week 11 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 12) {
      let isMounted = true;
      loadOfficialWeek12Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week12 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 12: week12 }));
          }
        })
        .catch(error => console.error('Failed to load official week 12 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 13) {
      let isMounted = true;
      loadOfficialWeek13Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week13 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 13: week13 }));
          }
        })
        .catch(error => console.error('Failed to load official week 13 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 14) {
      let isMounted = true;
      loadOfficialWeek14Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week14 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 14: week14 }));
          }
        })
        .catch(error => console.error('Failed to load official week 14 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 15) {
      let isMounted = true;
      loadOfficialWeek15Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week15 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 15: week15 }));
          }
        })
        .catch(error => console.error('Failed to load official week 15 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 16) {
      let isMounted = true;
      loadOfficialWeek16Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week16 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 16: week16 }));
          }
        })
        .catch(error => console.error('Failed to load official week 16 timetable', error));

      return () => {
        isMounted = false;
      };
    } else if (currentWeek === 17) {
      let isMounted = true;
      loadOfficialWeek17Timetable(config.academicYear, initialClasses, initialSubjects, initialTeachers)
        .then(week17 => {
          if (isMounted) {
            setWeeklyTimetables(prev => ({ ...prev, 17: week17 }));
          }
        })
        .catch(error => console.error('Failed to load official week 17 timetable', error));

      return () => {
        isMounted = false;
      };
    }
  }, [config.academicYear, currentWeek]);

  // Restore local timetable data from IndexedDB when browser storage was cleared.
  useEffect(() => {
    let isMounted = true;
    loadAllTimetablesFromIndexedDB().then(idbTimetables => {
      if (idbTimetables && Object.keys(idbTimetables).length > 0 && isMounted) {
        setWeeklyTimetables(prev => {
          let hasChange = false;
          const updated = { ...prev };
          const isW1Cleared = localStorage.getItem('docbinhkieu_w1_is_cleared') === 'true';
          Object.keys(idbTimetables).forEach(wStr => {
            const w = Number(wStr);
            if (w === 1 && isW1Cleared) return;
            if ((!updated[w] || !updated[w].slots || updated[w].slots.length === 0) && idbTimetables[w]?.slots?.length) {
              updated[w] = idbTimetables[w];
              hasChange = true;
            }
          });
          return hasChange ? updated : prev;
        });
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  // Save userRole & isAdmin state
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_user_role`, userRole);
    localStorage.setItem(`${STORAGE_KEY}_is_admin`, String(isAdmin));
    if (userRole === 'teacher') {
      localStorage.setItem(`${STORAGE_KEY}_teacher_name`, teacherUser);
    } else if (userRole === 'guest') {
      localStorage.removeItem(`${STORAGE_KEY}_teacher_name`);
    }
  }, [userRole, teacherUser, isAdmin]);

  // Save currentWeek to localStorage independently (does NOT trigger cloud auto-save)
  useEffect(() => {
    safeLocalStorageSet(`${STORAGE_KEY}_current_week`, String(currentWeek));
  }, [currentWeek]);

  // Persist application data locally; official timetables remain available in src/data.
  useEffect(() => {
    safeLocalStorageSet(`${STORAGE_KEY}_config`, JSON.stringify(config));
    safeLocalStorageSet(`${STORAGE_KEY}_departments`, JSON.stringify(departments));
    safeLocalStorageSet(`${STORAGE_KEY}_subjects`, JSON.stringify(subjects));
    safeLocalStorageSet(`${STORAGE_KEY}_classes`, JSON.stringify(classes));
    safeLocalStorageSet(`${STORAGE_KEY}_teachers`, JSON.stringify(teachers));
    safeLocalStorageSet(`${STORAGE_KEY}_assignments`, JSON.stringify(assignments));
    safeLocalStorageSet(`${STORAGE_KEY}_locked_cells`, JSON.stringify(lockedCells));
    safeLocalStorageSet(`${STORAGE_KEY}_weekly_schedules`, JSON.stringify(weeklySchedules));

    // Safe persistence for weeklyTimetables without dangerous pruning:
    // Every week with slots is preserved across all navigation and reloads.
    safeLocalStorageSet(`${STORAGE_KEY}_weekly_timetables`, JSON.stringify(weeklyTimetables));
    safeLocalStorageSet(`${STORAGE_KEY}_timetable`, JSON.stringify(timetable));

    // Also persist directly into unversioned emergency localStorage and IndexedDB
    try {
      localStorage.setItem('docbinhkieu_emergency_timetable_backup', JSON.stringify(weeklyTimetables));
      if (weeklyTimetables[1]) {
        localStorage.setItem('docbinhkieu_emergency_w1_timetable_backup', JSON.stringify(weeklyTimetables[1]));
      }
      if (weeklyTimetables[2]) {
        localStorage.setItem(WEEK2_EXACT_BACKUP_KEY, JSON.stringify(weeklyTimetables[2]));
      }
    } catch { /* storage full */ }

    // Mirror to IndexedDB (virtually unlimited browser storage)
    persistAllWeeklyTimetables(weeklyTimetables);
  }, [config, departments, subjects, classes, teachers, assignments, lockedCells, weeklySchedules, weeklyTimetables, timetable]);

  // Derived Calculations
  const currentSemester = currentWeek >= 19 ? 'HK2' : 'HK1';
  const semesterStartWeek = currentSemester === 'HK2' ? 19 : 1;
  const semesterEndWeek = currentSemester === 'HK2' ? 35 : 18;
  const totalWeeksInSemester = semesterEndWeek - semesterStartWeek + 1;

  // Authoritative Actual Workloads matching "Bảng Thống Kê Tiết Thực Dạy Học Kỳ 1 & Học Kỳ 2"
  const actualWorkloads = useMemo(() => {
    return calculateAllActualWorkloads(
      currentWeek,
      teachers,
      departments,
      classes,
      subjects,
      config,
      weeklyTimetables,
      timetable,
      totalWeeksInSemester,
      {},
      semesterStartWeek,
      semesterEndWeek,
      proctoringPeriods
    );
  }, [
    currentWeek,
    teachers,
    departments,
    classes,
    subjects,
    config,
    weeklyTimetables,
    timetable,
    totalWeeksInSemester,
    semesterStartWeek,
    semesterEndWeek,
    officialGddpAiRevision,
    proctoringPeriods
  ]);

  // Authoritative Actual Workloads for HK1 (Weeks 1 to 18)
  const actualWorkloadsHK1 = useMemo(() => {
    if (!shouldLoadDisparityData) return [];
    return calculateAllActualWorkloads(
      currentWeek <= 18 ? currentWeek : 3,
      teachers,
      departments,
      classes,
      subjects,
      config,
      weeklyTimetables,
      timetable,
      18,
      {},
      1,
      18,
      proctoringPeriods
    );
  }, [shouldLoadDisparityData, currentWeek, teachers, departments, classes, subjects, config, weeklyTimetables, timetable, officialGddpAiRevision, proctoringPeriods]);

  // Authoritative Actual Workloads for Full Year (Weeks 1 to 35)
  const actualWorkloadsYear = useMemo(() => {
    if (!shouldLoadDisparityData) return [];
    return calculateAllActualWorkloads(
      currentWeek,
      teachers,
      departments,
      classes,
      subjects,
      config,
      weeklyTimetables,
      timetable,
      35,
      {},
      1,
      35,
      proctoringPeriods
    );
  }, [shouldLoadDisparityData, currentWeek, teachers, departments, classes, subjects, config, weeklyTimetables, timetable, officialGddpAiRevision, proctoringPeriods]);

  const workloads = useMemo(() => {
    return calculateTeacherWorkloads(
      teachers,
      assignments,
      classes,
      departments,
      subjects,
      config.homeroomReduction
    );
  }, [teachers, assignments, classes, departments, subjects, config.homeroomReduction]);

  const conflicts = useMemo(() => {
    return auditAssignmentConflicts(
      teachers,
      assignments,
      classes,
      subjects,
      departments,
      workloads,
      lockedCells,
      actualWorkloads,
      currentSemester,
      currentWeek
    );
  }, [
    teachers,
    assignments,
    classes,
    subjects,
    departments,
    workloads,
    lockedCells,
    actualWorkloads,
    currentSemester,
    currentWeek
  ]);

  // Assignment percentage calculation
  const totalRequiredSlots = useMemo(() => {
    let total = 0;
    classes.filter(c => c.level === 'THPT').forEach(cls => {
      subjects.forEach(sub => {
        const p = sub.defaultPeriods[cls.grade] || 0;
        if (p > 0) {
          if (sub.isElective) {
            if (cls.track === 'KHTN' && ['sub-dia', 'sub-gdktpl'].includes(sub.id)) return;
            if (cls.track === 'KHXH' && ['sub-li', 'sub-hoa', 'sub-sinh'].includes(sub.id)) return;
          }
          total++;
        }
      });
    });
    return Math.max(1, total);
  }, [classes, subjects]);

  const assignedSlotsCount = useMemo(() => {
    return assignments.length;
  }, [assignments]);

  const assignedPercentage = useMemo(() => {
    return Math.min(100, Math.round((assignedSlotsCount / totalRequiredSlots) * 100));
  }, [assignedSlotsCount, totalRequiredSlots]);

  const unassignedCount = conflicts.filter(c => c.type === 'UNASSIGNED').length;

  // Handlers
  const handleAssignTeacher = (classId: string, subjectId: string, teacherId: string) => {
    const sub = subjects.find(s => s.id === subjectId);
    const cls = classes.find(c => c.id === classId);
    const periods = sub && cls ? sub.defaultPeriods[cls.grade] || 2 : 2;
    const teacher = teachers.find(t => t.id === teacherId);

    // Automatically remove lock when teacher is assigned
    setLockedCells(prev => prev.filter(lc => !(lc.classId === classId && lc.subjectId === subjectId)));

    // 1. Update assignments state
    setAssignments(prev => {
      const filtered = prev.filter(a => !(a.classId === classId && a.subjectId === subjectId));
      return [
        ...filtered,
        {
          id: `as-${classId}-${subjectId}-${Date.now()}`,
          classId,
          subjectId,
          teacherId,
          periodsPerWeek: periods,
          updatedAt: Date.now(),
        },
      ];
    });

    // 2. Propagate to weeklyTimetables slots across all active weeks
    setWeeklyTimetables(prev => {
      const next: Record<number, SchoolTimetable> = {};
      Object.keys(prev).forEach(wStr => {
        const w = Number(wStr);
        const tbl = prev[w];
        if (tbl && tbl.slots) {
          next[w] = {
            ...tbl,
            slots: propagateTeacherToTimetableSlots(tbl.slots, classId, subjectId, teacher),
            updatedAt: Date.now()
          };
        } else {
          next[w] = tbl;
        }
      });
      return next;
    });

    // 3. Propagate to weeklySchedules
    setWeeklySchedules(prev => propagateTeacherToWeeklySchedules(prev, classId, subjectId, teacherId, periods));
  };

  const handleToggleLockCell = (classId: string, subjectId: string, reason?: string) => {
    setLockedCells(prev => {
      const exists = prev.some(lc => lc.classId === classId && lc.subjectId === subjectId);
      if (exists) {
        return prev.filter(lc => !(lc.classId === classId && lc.subjectId === subjectId));
      } else {
        return [
          ...prev,
          {
            classId,
            subjectId,
            reason: reason || 'Môn không chọn',
            updatedAt: Date.now()
          }
        ];
      }
    });
  };

  const handleBatchLockSubject = (
    subjectId: string,
    targetGradeOrLevel: string = 'ALL_THPT',
    lock: boolean = true,
    reason: string = 'Chưa dạy kỳ này / Phân công sau'
  ) => {
    setLockedCells(prev => {
      const relevantClasses = classes.filter(cls => {
        if (targetGradeOrLevel === 'ALL_THPT') return cls.level === 'THPT';
        if (targetGradeOrLevel === 'THCS') return cls.level === 'THCS';
        if (targetGradeOrLevel === 'ALL') return true;
        return cls.grade === targetGradeOrLevel;
      });

      let result = [...prev];
      relevantClasses.forEach(cls => {
        const sub = subjects.find(s => s.id === subjectId);
        const periods = sub?.defaultPeriods[cls.grade] || 0;
        if (periods > 0) {
          result = result.filter(lc => !(lc.classId === cls.id && lc.subjectId === subjectId));
          if (lock) {
            result.push({
              classId: cls.id,
              subjectId,
              reason,
              updatedAt: Date.now()
            });
          }
        }
      });
      return result;
    });
  };

  const handleBatchLockEmptyElectives = (level: 'THPT' | 'ALL' = 'THPT') => {
    setLockedCells(prev => {
      const targetClasses = classes.filter(c => level === 'ALL' || c.level === level);
      const assignedSet = new Set(assignments.map(a => `${a.classId}_${a.subjectId}`));
      const newLocks = [...prev];

      targetClasses.forEach(cls => {
        subjects.forEach(sub => {
          const p = sub.defaultPeriods[cls.grade] || 0;
          const key = `${cls.id}_${sub.id}`;
          if (p > 0 && !assignedSet.has(key)) {
            if (!newLocks.some(lc => lc.classId === cls.id && lc.subjectId === sub.id)) {
              let reason = 'Môn không chọn';
              if (sub.id === 'sub-gddp' || sub.id === 'sub-hdtn' || sub.id === 'sub-hdtn-cd' || sub.id === 'sub-hdtn-shl') {
                reason = 'Chưa dạy kỳ này / Phân công sau';
              }
              newLocks.push({
                classId: cls.id,
                subjectId: sub.id,
                reason,
                updatedAt: Date.now()
              });
            }
          }
        });
      });
      return newLocks;
    });
  };

  const handleUnlockAll = (targetGradeOrLevel: string = 'ALL_THPT') => {
    setLockedCells(prev => {
      if (targetGradeOrLevel === 'ALL') return [];
      const relevantClasses = classes.filter(cls => {
        if (targetGradeOrLevel === 'ALL_THPT') return cls.level === 'THPT';
        if (targetGradeOrLevel === 'THCS') return cls.level === 'THCS';
        return cls.grade === targetGradeOrLevel;
      });
      const classIdSet = new Set(relevantClasses.map(c => c.id));
      return prev.filter(lc => !classIdSet.has(lc.classId));
    });
  };

  const handleRemoveAssignment = (classId: string, subjectId: string) => {
    // 1. Remove from assignments
    setAssignments(prev => prev.filter(a => !(a.classId === classId && a.subjectId === subjectId)));

    // 2. Clear teacher from weeklyTimetables across all weeks
    setWeeklyTimetables(prev => {
      const next: Record<number, SchoolTimetable> = {};
      Object.keys(prev).forEach(wStr => {
        const w = Number(wStr);
        const tbl = prev[w];
        if (tbl && tbl.slots) {
          next[w] = {
            ...tbl,
            slots: propagateTeacherToTimetableSlots(tbl.slots, classId, subjectId, undefined),
            updatedAt: Date.now()
          };
        } else {
          next[w] = tbl;
        }
      });
      return next;
    });

    // 3. Clear from weeklySchedules
    setWeeklySchedules(prev => propagateTeacherToWeeklySchedules(prev, classId, subjectId, '', 0));
  };

  const handleAssignHomeroom = (classId: string, teacherId: string | undefined) => {
    setClasses(prev =>
      prev.map(cls => (cls.id === classId ? { ...cls, homeroomTeacherId: teacherId } : cls))
    );
    const hrTeacher = teachers.find(t => t.id === teacherId);
    setWeeklyTimetables(prev => {
      const next: Record<number, SchoolTimetable> = {};
      Object.keys(prev).forEach(wStr => {
        const w = Number(wStr);
        const tbl = prev[w];
        if (tbl && tbl.slots) {
          const updatedSlots = tbl.slots.map(s => {
            if (s.classId === classId && (s.subjectId === 'sub-chao-co' || s.subjectId === 'sub-shl' || s.subjectName === 'Chào cờ' || s.subjectName === 'Sinh hoạt lớp')) {
              return {
                ...s,
                teacherId: hrTeacher ? hrTeacher.id : '',
                teacherName: hrTeacher ? hrTeacher.name : '',
                teacherCode: hrTeacher ? hrTeacher.code : '',
                note: hrTeacher ? hrTeacher.code : ''
              };
            }
            return s;
          });
          next[w] = { ...tbl, slots: updatedSlots, updatedAt: Date.now() };
        } else {
          next[w] = tbl;
        }
      });
      return next;
    });
  };

  const handleAddTeacher = (newTeacher: Teacher) => {
    setTeachers(prev => [...prev, newTeacher]);
  };

  const handleUpdateTeacher = (updatedTeacher: Teacher) => {
    setTeachers(prev => prev.map(t => (t.id === updatedTeacher.id ? updatedTeacher : t)));
  };

  const handleUpdateTeacherEmail = (teacherId: string, email: string) => {
    setTeachers(prev => {
      const updated = prev.map(t => (t.id === teacherId ? { ...t, email } : t));
      try {
        localStorage.setItem(`${STORAGE_KEY}_teachers`, JSON.stringify(updated));
      } catch (e) {
        console.warn('Failed to persist teachers update:', e);
      }
      return updated;
    });
  };

  const handleDeleteTeacher = (teacherId: string) => {
    setTeachers(prev => prev.filter(t => t.id !== teacherId));
    setAssignments(prev => prev.filter(a => a.teacherId !== teacherId));
    setClasses(prev =>
      prev.map(c => (c.homeroomTeacherId === teacherId ? { ...c, homeroomTeacherId: undefined } : c))
    );
  };

  const handleUpdateClassSpecialTopic = (
    classId: string,
    topicKey: 'cd1' | 'cd2' | 'cd3',
    title: string,
    teacherId: string
  ) => {
    setClasses(prev =>
      prev.map(c => {
        if (c.id === classId) {
          const currentTopics = c.specialTopics || {};
          return {
            ...c,
            specialTopics: {
              ...currentTopics,
              [topicKey]: {
                title,
                teacherId: teacherId || undefined,
              },
            },
          };
        }
        return c;
      })
    );
  };

  const handleUpdateSubjectPeriod = (subjectId: string, grade: GradeLevel, periods: number) => {
    setSubjects(prev =>
      prev.map(s => {
        if (s.id === subjectId) {
          return {
            ...s,
            defaultPeriods: {
              ...s.defaultPeriods,
              [grade]: periods,
            },
          };
        }
        return s;
      })
    );
  };

  const handleExportExcel = () => {
    exportComprehensiveExcel(
      config,
      departments,
      subjects,
      classes,
      teachers,
      assignments,
      workloads
    );
  };

  const handleApplyImport = (result: ExcelImportResult, mode: 'merge' | 'replace') => {
    if (result.newAssignments && result.newAssignments.length > 0) {
      if (mode === 'replace') {
        setAssignments(result.newAssignments as Assignment[]);
      } else {
        setAssignments(prev => {
          const map = new Map(prev.map(a => [`${a.classId}-${a.subjectId}`, a]));
          result.newAssignments?.forEach(a => {
            if (a.classId && a.subjectId && a.teacherId) {
              map.set(`${a.classId}-${a.subjectId}`, a as Assignment);
            }
          });
          return Array.from(map.values());
        });
      }
    }
  };

  const handleTogglePublicTimetable = () => {
    if (!isAdmin) return;
    const newAllowPublic = !config.allowPublicTimetable;
    const updatedConfig: SchoolConfig = {
      ...config,
      allowPublicTimetable: newAllowPublic,
    };
    setConfig(updatedConfig);
    safeLocalStorageSet(`${STORAGE_KEY}_config`, JSON.stringify(updatedConfig));

    if (newAllowPublic) {
      showToast('Đã mở xem tự do trên thiết bị này.');
    } else {
      showToast('Đã khóa xem tự do trên thiết bị này.');
    }
  };

  const handleExportJsonBackup = () => {
    const payload: SchoolPlanBackup = {
      config,
      departments,
      subjects,
      classes,
      teachers,
      assignments,
      lockedCells,
      weeklySchedules,
      timetable,
      weeklyTimetables,
      updatedAt: Date.now(),
    };
    const filename = `PhanCong_DocBinhKieu_${config.academicYear.replace(/\s+/g, '')}_${config.semester}.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJsonBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        const parsed: SchoolPlanBackup = JSON.parse(content);
        if (parsed) {
          if (parsed.config) setConfig(parsed.config);
          if (parsed.departments) setDepartments(parsed.departments);
          if (parsed.subjects) setSubjects(parsed.subjects);
          if (parsed.classes) setClasses(parsed.classes);
          if (parsed.teachers) setTeachers(sanitizeTeachersList(parsed.teachers));
          if (parsed.assignments) {
            const cleanAssignments = parsed.assignments.map(a => {
              if (
                a.subjectId === 'sub-gdktpl' ||
                a.subjectId === 'sub-ktpl' ||
                (a.teacherId === 'tch-bgh-1' && (a.subjectId.includes('kt') || a.subjectId.includes('pl')))
              ) {
                return { ...a, teacherId: 'tch-ls-8', subjectId: 'sub-gdktpl' };
              }
              if (
                (a.classId === 'cls-8a3' || a.classId === '8A3') &&
                (a.subjectId === 'sub-gdtc' || a.subjectId?.includes('td'))
              ) {
                return { ...a, teacherId: 'tch-td-1' };
              }
              return a;
            });
            setAssignments(cleanAssignments);
          }
          if (parsed.lockedCells) setLockedCells(parsed.lockedCells);
          if (parsed.weeklySchedules) setWeeklySchedules(parsed.weeklySchedules);

          let normalizedWeeklyTimetables: Record<number, SchoolTimetable> = {};
          if (parsed.weeklyTimetables && Object.keys(parsed.weeklyTimetables).length > 0) {
            Object.keys(parsed.weeklyTimetables).forEach(wk => {
              const wNum = Number(wk);
              const tbl = parsed.weeklyTimetables[wNum];
              if (tbl) {
                normalizedWeeklyTimetables[wNum] = {
                  ...tbl,
                  weekNumber: wNum,
                  slots: normalizeTimetableSlots(tbl.slots || [])
                };
              }
            });
            setWeeklyTimetables(normalizedWeeklyTimetables);
            persistAllWeeklyTimetables(normalizedWeeklyTimetables);
            if (normalizedWeeklyTimetables[2]) {
              persistWeekTimetable(2, normalizedWeeklyTimetables[2]);
            }
          } else if (parsed.timetable) {
            const single = {
              1: {
                ...parsed.timetable,
                weekNumber: 1,
                slots: normalizeTimetableSlots(parsed.timetable.slots || [])
              }
            };
            normalizedWeeklyTimetables = single;
            setWeeklyTimetables(single);
            persistAllWeeklyTimetables(single);
          }

          alert('Đã khôi phục dữ liệu từ file sao lưu JSON thành công! Tất cả các tiết học đã được chuẩn hóa tự động.');
        }
      } catch (err) {
        alert('File sao lưu không hợp lệ hoặc bị lỗi định dạng!');
      }
    };
    reader.readAsText(file);
  };

  const handleUpdateTimetable = (updated: SchoolTimetable) => {
    const weekNum = updated.weekNumber || currentWeek || 1;
    const normalizedSlots = normalizeTimetableSlots(updated.slots || []);
    const updatedWithWeek: SchoolTimetable = {
      ...updated,
      weekNumber: weekNum,
      slots: normalizedSlots,
      updatedAt: Date.now()
    };
    setWeeklyTimetables(prev => {
      const next = {
        ...prev,
        [weekNum]: updatedWithWeek
      };
      try {
        localStorage.setItem('docbinhkieu_emergency_timetable_backup', JSON.stringify(next));
        if (weekNum === 1) {
          if (updatedWithWeek.slots && updatedWithWeek.slots.length > 0) {
            localStorage.removeItem('docbinhkieu_w1_is_cleared');
            localStorage.setItem('docbinhkieu_emergency_w1_timetable_backup', JSON.stringify(updatedWithWeek));
          } else {
            localStorage.setItem('docbinhkieu_w1_is_cleared', 'true');
            localStorage.removeItem('docbinhkieu_emergency_w1_timetable_backup');
          }
        }
        if (weekNum === 2) {
          localStorage.setItem(WEEK2_EXACT_BACKUP_KEY, JSON.stringify(updatedWithWeek));
        }
      } catch { /* storage full */ }
      persistWeekTimetable(weekNum, updatedWithWeek);
      persistAllWeeklyTimetables(next);
      return next;
    });

    // 1. Timetable is Master: Synchronize assignments from the updated timetable slots
    const syncedAssignments = extractAssignmentsFromTimetable(
      normalizedSlots,
      classes,
      subjects,
      teachers,
      assignments
    );
    setAssignments(syncedAssignments);

    // 2. Synchronize weekly schedule for this week
    const derivedWeeklySchedule = buildWeeklyScheduleFromTimetableSlots(
      weekNum,
      config.semester || 'HK1',
      normalizedSlots,
      weeklySchedules.find(ws => ws.weekNumber === weekNum)
    );
    setWeeklySchedules(prev => {
      const idx = prev.findIndex(ws => ws.weekNumber === weekNum && ws.semester === derivedWeeklySchedule.semester);
      if (idx >= 0) {
        const clone = [...prev];
        clone[idx] = derivedWeeklySchedule;
        return clone;
      }
      return [...prev, derivedWeeklySchedule];
    });
  };

  const handleCopyTimetableToWeeks = (sourceWeek: number, targetWeeks: number[], overwrite: boolean) => {
    const sourceTkb = weeklyTimetables[sourceWeek] || weeklyTimetables[1];
    if (!sourceTkb) return;

    setWeeklyTimetables(prev => {
      const next = { ...prev };
      targetWeeks.forEach(w => {
        if (overwrite || !next[w]) {
          next[w] = cloneTimetableForWeek(sourceTkb, w, config.academicYear);
        }
      });
      return next;
    });
  };

  const handleRestoreWeek1Official = () => {
    localStorage.removeItem('docbinhkieu_w1_is_cleared');
    const officialTkb = generateInitialTimetable(classes, subjects, teachers, assignments, config);
    officialTkb.slots = normalizeTimetableSlots(officialTkb.slots);
    try {
      localStorage.setItem('docbinhkieu_emergency_w1_timetable_backup', JSON.stringify(officialTkb));
    } catch { /* storage full */ }
    setWeeklyTimetables(prev => {
      const next = {
        ...prev,
        1: officialTkb
      };
      persistWeekTimetable(1, officialTkb);
      persistAllWeeklyTimetables(next);
      return next;
    });

    // Sync assignments and weekly schedule directly from master Week 1 timetable
    const synced = extractAssignmentsFromTimetable(officialTkb.slots, classes, subjects, teachers, assignments);
    setAssignments(synced);
    const derivedW1 = buildWeeklyScheduleFromTimetableSlots(1, config.semester || 'HK1', officialTkb.slots);
    setWeeklySchedules(prev => {
      const idx = prev.findIndex(ws => ws.weekNumber === 1);
      if (idx >= 0) {
        const clone = [...prev];
        clone[idx] = derivedW1;
        return clone;
      }
      return [derivedW1, ...prev];
    });

    showToast('Đã nạp lại Thời khóa biểu Tuần 1 chuẩn chính thức và tự động đồng bộ sang Phân công, Ma trận, Sổ thực dạy!');
  };

  const handleSyncAssignmentsFromTKB = () => {
    const activeSlots = weeklyTimetables[currentWeek]?.slots || weeklyTimetables[1]?.slots || timetable.slots;
    const synced = extractAssignmentsFromTimetable(activeSlots, classes, subjects, teachers, assignments);
    setAssignments(synced);
    showToast(`Đã đồng bộ thành công ${synced.length} phân công chuyên môn từ Thời khóa biểu sang tất cả các tab!`);
  };

  const handleImportTimetableBatch = async (
    importedSlots: TimetableSlot[],
    targetWeek: number,
    applyToSubsequentWeeks: boolean,
    syncWeeklySchedule: boolean,
    importMode: 'merge' | 'replace' = 'merge'
  ) => {
    try {
      if (!importedSlots || importedSlots.length === 0) {
        showToast('Không có tiết học nào được nhận diện từ tệp để áp dụng!');
        return;
      }

      const currentSemester = config.semester || 'HK1';
      const maxWeek = currentSemester === 'HK1' ? 18 : 35;
      const targetWeeks: number[] = [targetWeek];
      if (applyToSubsequentWeeks) {
        for (let w = targetWeek + 1; w <= maxWeek; w++) {
          targetWeeks.push(w);
        }
      }

      // 1. Normalize newly imported slots
      const normalizedSlots = normalizeTimetableSlots(importedSlots);
      let totalFinalSlots = 0;

      // 2. Prepare next weekly timetables
      const nextWeekly: Record<number, SchoolTimetable> = { ...weeklyTimetablesRef.current };
      targetWeeks.forEach(w => {
        let finalSlots = normalizedSlots;
        if (importMode === 'merge') {
          // Only merge with existing slots if the week already has slots
          const existingWeekSlots = nextWeekly[w]?.slots || [];
          const slotMap = new Map<string, TimetableSlot>();
          // Keep all existing slots from other classes/campuses
          existingWeekSlots.forEach(s => {
            const k = `${s.classId}_${s.dayOfWeek}_${s.session}_${s.period}`;
            slotMap.set(k, s);
          });
          // Overwrite/insert newly imported slots
          normalizedSlots.forEach(s => {
            const k = `${s.classId}_${s.dayOfWeek}_${s.session}_${s.period}`;
            slotMap.set(k, s);
          });
          finalSlots = normalizeTimetableSlots(Array.from(slotMap.values()));
        }
        totalFinalSlots = finalSlots.length;

        const updatedWeekTkb: SchoolTimetable = {
          id: `tkb-week-${w}`,
          academicYear: config.academicYear,
          semester: currentSemester,
          weekNumber: w,
          slots: finalSlots,
          updatedAt: Date.now()
        };
        nextWeekly[w] = updatedWeekTkb;
        persistWeekTimetable(w, updatedWeekTkb);
      });

      // Update ref and state
      weeklyTimetablesRef.current = nextWeekly;
      setWeeklyTimetables(nextWeekly);
      persistAllWeeklyTimetables(nextWeekly);
      safeLocalStorageSet(`${STORAGE_KEY}_weekly_timetables`, JSON.stringify(nextWeekly));
      try {
        localStorage.setItem('docbinhkieu_emergency_timetable_backup', JSON.stringify(nextWeekly));
        if (targetWeeks.includes(1) && totalFinalSlots > 0) {
          localStorage.removeItem('docbinhkieu_w1_is_cleared');
          localStorage.setItem('docbinhkieu_emergency_w1_timetable_backup', JSON.stringify(nextWeekly[1]));
        }
      } catch { /* storage full */ }

      // 3. If syncWeeklySchedule is true, update weeklySchedules and base assignments
      let nextSchedules = weeklySchedules;
      let nextAssignments = assignments;
      if (syncWeeklySchedule) {
        const effectiveSlots = nextWeekly[targetWeek]?.slots || normalizedSlots;
        const { weeklyAssignments, baseAssignments: extractedBase } = extractAssignmentsFromTimetableSlots(
          effectiveSlots,
          classes,
          subjects,
          teachers
        );

        nextSchedules = [...weeklySchedules];
        targetWeeks.forEach(w => {
          const idx = nextSchedules.findIndex(ws => ws.weekNumber === w && ws.semester === currentSemester);
          let finalAssignments = weeklyAssignments;
          if (importMode === 'merge' && idx >= 0) {
            const asMap = new Map<string, WeeklyAssignmentItem>();
            (nextSchedules[idx].assignments || []).forEach(a => asMap.set(`${a.classId}_${a.subjectId}`, a));
            weeklyAssignments.forEach(a => asMap.set(`${a.classId}_${a.subjectId}`, a));
            finalAssignments = Array.from(asMap.values());
          }

          const updatedWeekSchedule: WeeklySchedule = {
            weekNumber: w,
            semester: currentSemester,
            title: `Tuần ${w}`,
            assignments: finalAssignments.map(a => ({ ...a })),
            updatedAt: Date.now()
          };
          if (idx >= 0) {
            nextSchedules[idx] = updatedWeekSchedule;
          } else {
            nextSchedules.push(updatedWeekSchedule);
          }
        });
        setWeeklySchedules(nextSchedules);

        if (targetWeeks.includes(1)) {
          const map = new Map<string, Assignment>();
          if (importMode === 'merge') {
            assignments.forEach(a => map.set(`${a.classId}_${a.subjectId}`, a));
          }
          extractedBase.forEach(eb => {
            map.set(`${eb.classId}_${eb.subjectId}`, eb);
          });
          nextAssignments = Array.from(map.values());
          setAssignments(nextAssignments);
        }
      }

      // Switch view directly to target week
      setCurrentWeek(targetWeek);
      safeLocalStorageSet(`${STORAGE_KEY}_current_week`, String(targetWeek));

      showToast(
        importMode === 'merge'
          ? `Đã gộp ${normalizedSlots.length} tiết vào TKB Tuần ${targetWeek} (Tổng: ${totalFinalSlots || normalizedSlots.length} tiết) và lưu trên thiết bị.`
          : `Đã thay thế TKB Tuần ${targetWeek} bằng ${normalizedSlots.length} tiết và lưu trên thiết bị.`
      );
    } catch (err) {
      console.error('[Import] Error applying timetable batch:', err);
      showToast('Có lỗi xảy ra khi áp dụng thời khóa biểu.');
    }
  };

  const handleDeleteWeekTimetable = async (targetWeek: number, deleteAllSubsequent = false) => {
    const currentSemester = config.semester || 'HK1';
    const maxWeek = currentSemester === 'HK1' ? 18 : 35;
    const weeksToDelete: number[] = [targetWeek];
    if (deleteAllSubsequent) {
      for (let w = targetWeek + 1; w <= maxWeek; w++) {
        weeksToDelete.push(w);
      }
    }

    // 1. Explicitly clear in React state with empty slot arrays
    const nextWeekly: Record<number, SchoolTimetable> = { ...weeklyTimetablesRef.current };
    weeksToDelete.forEach(w => {
      nextWeekly[w] = {
        id: `tkb-week-${w}`,
        academicYear: config.academicYear,
        semester: currentSemester,
        weekNumber: w,
        slots: [],
        updatedAt: Date.now()
      };
    });

    weeklyTimetablesRef.current = nextWeekly;
    setWeeklyTimetables(nextWeekly);
    safeLocalStorageSet(`${STORAGE_KEY}_weekly_timetables`, JSON.stringify(nextWeekly));
    try {
      localStorage.setItem('docbinhkieu_emergency_timetable_backup', JSON.stringify(nextWeekly));
    } catch { /* storage full */ }

    if (weeksToDelete.includes(1)) {
      localStorage.setItem('docbinhkieu_w1_is_cleared', 'true');
      try {
        localStorage.removeItem('docbinhkieu_emergency_w1_timetable_backup');
      } catch { /* ignore */ }
    }

    if (weeksToDelete.includes(2)) {
      try {
        localStorage.removeItem(WEEK2_EXACT_BACKUP_KEY);
      } catch { /* ignore */ }
    }

    // Persist empty weeks to IndexedDB and purge records
    await persistAllWeeklyTimetables(nextWeekly);
    try {
      await deleteBatchWeekTimetablesFromIndexedDB(weeksToDelete);
    } catch (e) {
      console.warn('IndexedDB delete notice:', e);
    }

    showToast(
      deleteAllSubsequent
        ? `Đã dọn TKB từ Tuần ${targetWeek} đến Tuần ${maxWeek} trên thiết bị.`
        : `Đã xóa TKB Tuần ${targetWeek} trên thiết bị. Bạn có thể nhập TKB mới.`
    );
  };

  const handleUpdateWeeklySchedule = (updated: WeeklySchedule) => {
    setWeeklySchedules(prev => {
      const existingIdx = prev.findIndex(
        w => w.weekNumber === updated.weekNumber && w.semester === updated.semester
      );
      if (existingIdx >= 0) {
        const clone = [...prev];
        clone[existingIdx] = updated;
        return clone;
      }
      return [...prev, updated];
    });

    // Bidirectional sync: Propagate updated teachers to the weekly timetable for that week
    const weekNum = updated.weekNumber;
    const targetTkb = weeklyTimetables[weekNum] || weeklyTimetables[1];
    if (targetTkb && targetTkb.slots) {
      let slots = targetTkb.slots;
      const teacherMap = new Map(teachers.map(t => [t.id, t]));
      updated.assignments.forEach(item => {
        const t = teacherMap.get(item.teacherId);
        slots = propagateTeacherToTimetableSlots(slots, item.classId, item.subjectId, t);
      });
      setWeeklyTimetables(prev => ({
        ...prev,
        [weekNum]: {
          ...targetTkb,
          slots,
          updatedAt: Date.now()
        }
      }));
    }

    // If Week 1 or matching currentWeek, also update base assignments
    if (weekNum === 1) {
      setAssignments(prev => {
        const asMap = new Map(prev.map(a => [`${a.classId}_${a.subjectId}`, a]));
        updated.assignments.forEach(item => {
          const k = `${item.classId}_${item.subjectId}`;
          const existing = asMap.get(k);
          asMap.set(k, {
            id: existing?.id || `as-${item.classId}-${item.subjectId}`,
            classId: item.classId,
            subjectId: item.subjectId,
            teacherId: item.teacherId,
            periodsPerWeek: item.periods,
            note: item.note || existing?.note || 'Từ phân công tuần'
          });
        });
        return Array.from(asMap.values());
      });
    }
  };

  // Timetable is the Master Source of Truth for all weekly schedules in Teaching Log
  const effectiveWeeklySchedules = useMemo(() => {
    if (activeTab !== 'weekly_schedule') return [];
    const currentSemester = config.semester || 'HK1';
    const weeks = currentSemester === 'HK1' ? WEEKS_HK1 : WEEKS_HK2;
    const scheduleMap = new Map<number, WeeklySchedule>();
    weeklySchedules.forEach(ws => {
      if (ws.semester === currentSemester) {
        scheduleMap.set(ws.weekNumber, ws);
      }
    });

    const masterSlots = weeklyTimetables[1]?.slots || timetable.slots;
    return weeks.map(w => {
      if (scheduleMap.has(w)) {
        const found = scheduleMap.get(w)!;
        if (found.assignments && found.assignments.length >= 500) {
          return found;
        }
      }
      const weekSlots = weeklyTimetables[w]?.slots || (w === 2 ? OFFICIAL_WEEK_2_SLOTS : masterSlots);
      return supplementWeekScheduleFromTimetable(
        scheduleMap.get(w),
        weekSlots,
        classes,
        subjects,
        teachers,
        w
      );
    });
  }, [activeTab, weeklySchedules, weeklyTimetables, timetable.slots, config.semester, classes, subjects, teachers]);

  const handleSyncTimetableToWeek = (targetWeek: number = currentWeek) => {
    const currentSemester = config.semester || 'HK1';
    let targetSlots = weeklyTimetables[targetWeek]?.slots;
    if (!targetSlots || targetSlots.length === 0) {
      if (targetWeek === 2) {
        targetSlots = OFFICIAL_WEEK_2_SLOTS;
      } else if (targetWeek === 1) {
        targetSlots = weeklyTimetables[1]?.slots || timetable.slots;
      } else {
        targetSlots = timetable.slots;
      }
    }

    const derivedSchedule = supplementWeekScheduleFromTimetable(
      weeklySchedules.find(ws => ws.weekNumber === targetWeek && ws.semester === currentSemester),
      targetSlots,
      classes,
      subjects,
      teachers,
      targetWeek
    );

    handleUpdateWeeklySchedule(derivedSchedule);
    setOpenReconcileOnLoad(false);
    showToast(`Đã đồng bộ thành công ${targetSlots.length} tiết từ TKB sang Phân công giảng dạy Tuần ${targetWeek}! (THCS: 1,141 tiết, THPT: 397 tiết, Tổng: 1,538 tiết)`);
  };

  const handleAutoGenerateAllWeeks = () => {
    const currentSemester = config.semester || 'HK1';
    const generated = generateBalancedWeeklySchedules(
      currentSemester,
      assignments,
      classes,
      subjects
    );
    setWeeklySchedules(generated);
  };

  const handleCopyWeekSchedule = (fromWeek: number, toWeek: number) => {
    const currentSemester = config.semester || 'HK1';
    const source = weeklySchedules.find(
      w => w.weekNumber === fromWeek && w.semester === currentSemester
    );
    if (!source) return;

    const targetSchedule: WeeklySchedule = {
      weekNumber: toWeek,
      semester: currentSemester,
      title: `Tuần ${toWeek}`,
      assignments: source.assignments.map(a => ({ ...a })),
      notes: source.notes,
      updatedAt: Date.now()
    };

    handleUpdateWeeklySchedule(targetSchedule);
  };

  const handleResetWeekSchedule = (weekNumber: number) => {
    const currentSemester = config.semester || 'HK1';
    const baseSchedules = generateBalancedWeeklySchedules(
      currentSemester,
      assignments,
      classes,
      subjects
    );
    const baseForWeek = baseSchedules.find(w => w.weekNumber === weekNumber);

    if (baseForWeek) {
      handleUpdateWeeklySchedule(baseForWeek);
    }
  };

  const handleResetData = () => {
    if (window.confirm('Khôi phục toàn bộ dữ liệu mẫu ban đầu của THCS và THPT Đốc Binh Kiều?')) {
      setConfig(initialSchoolConfig);
      setDepartments(initialDepartments);
      setSubjects(initialSubjects);
      setClasses(initialClasses);
      setTeachers(initialTeachers);
      setAssignments(initialAssignments);
      setLockedCells(initialLockedCells);
      const defaultWeekly = generateBalancedWeeklySchedules('HK1', initialAssignments, initialClasses, initialSubjects);
      setWeeklySchedules(defaultWeekly);
      localStorage.clear();
    }
  };

  // Webapp is in free view mode
  return (
    <div className="min-h-screen overflow-x-clip bg-slate-100 flex flex-col text-slate-900 font-['Be_Vietnam_Pro',sans-serif] print:block print:min-h-0 print:overflow-visible print:bg-white print:p-0 print:m-0">
      {/* Header with App Title, Stats & Actions */}
      <Header
        config={config}
        onUpdateConfig={setConfig}
        totalTeachers={teachers.length}
        totalClasses={classes.length}
        assignedPercentage={assignedPercentage}
        conflicts={conflicts}
        isAdmin={isAdmin}
        userRole={userRole}
        teacherUser={teacherUser}
        onOpenAdminLogin={() => {
          setLoginModalMode(userRole === 'teacher' ? 'admin' : 'teacher');
          setLoginPromptReason(null);
          setIsLoginModalOpen(true);
        }}
        onLogoutAdmin={handleLogout}
        onOpenConflictDrawer={openConflictDrawer}
        onResetData={handleResetData}
      />

      {/* Primary Navigation Tabs */}
      <ViewTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
        unassignedCount={unassignedCount}
        isAdmin={isAdmin}
        userRole={userRole}
        teacherUser={teacherUser}
        onPromptLogin={(reason) => {
          setLoginModalMode('teacher');
          setLoginPromptReason(
            reason ||
              'Vui lòng đăng nhập với tài khoản Giáo viên hoặc Quản trị viên để xem chi tiết công việc nội bộ của nhà trường.'
          );
          setIsLoginModalOpen(true);
        }}
      />

      {/* Main Content Area */}
      <main className="flex-1 pb-16 print:p-0 print:m-0 print:w-full print:max-w-none">
        <React.Suspense fallback={<div className="w-full px-3 sm:px-5 lg:px-6 py-8 text-sm text-slate-500" role="status">Đang tải màn hình...</div>}>
        {/* Tab: Thời Khóa Biểu Toàn Trường */}
        {activeTab === 'timetable' && (
          <SchoolTimetableView
            config={config}
            classes={classes}
            subjects={subjects}
            teachers={teachers}
            departments={departments}
            assignments={assignments}
            timetable={timetable}
            currentWeek={currentWeek}
            weeklyTimetables={weeklyTimetables}
            onSelectWeek={setCurrentWeek}
            onCopyTimetableToWeek={handleCopyTimetableToWeeks}
            onRestoreWeek1Official={handleRestoreWeek1Official}
            isAdmin={isAdmin}
            onPromptAdminLogin={() => setIsLoginModalOpen(true)}
            onUpdateTimetable={handleUpdateTimetable}
            onImportTimetableBatch={handleImportTimetableBatch}
            onDeleteWeekTimetable={handleDeleteWeekTimetable}
            onShowToast={showToast}
            onTogglePublicTimetable={handleTogglePublicTimetable}
            onNavigateToWeeklySchedule={(targetWeek) => {
              setCurrentWeek(targetWeek);
              setActiveTab('weekly_schedule');
              setOpenReconcileOnLoad(true);
            }}
          />
        )}

        {/* Tab: Kiêm Nhiệm & Giảm Trừ */}
        {(activeTab === 'concurrent_duties' || (activeTab as string) === 'homeroom') && (
          <ConcurrentDutiesView
            config={config}
            teachers={teachers}
            classes={classes}
            departments={departments}
            workloads={workloads}
            assignments={assignments}
          />
        )}

        {/* Tab: Phân Công Tuần */}
        {activeTab === 'weekly_schedule' && (
          <WeeklyScheduleManagerView
            config={config}
            classes={classes}
            subjects={subjects}
            teachers={teachers}
            baseAssignments={assignments}
            weeklySchedules={effectiveWeeklySchedules}
            timetableSlots={timetable.slots || []}
            weeklyTimetables={weeklyTimetables}
            currentWeek={currentWeek}
            initialReconcileOpen={openReconcileOnLoad}
            isAdmin={isAdmin}
            onPromptAdminLogin={() => {}}
            onUpdateWeeklySchedule={handleUpdateWeeklySchedule}
            onAutoGenerateAllWeeks={handleAutoGenerateAllWeeks}
            onCopyWeekSchedule={handleCopyWeekSchedule}
            onResetWeekSchedule={handleResetWeekSchedule}
            onSyncFromTimetable={handleSyncTimetableToWeek}
            onUpdateBaseAssignments={(newAss) => setAssignments(newAss)}
          />
        )}

        {/* Tab: Sổ Thực Dạy */}
        {activeTab === 'weekly_log' && (
          <WeeklyTeachingLogView
            config={config}
            teachers={teachers}
            departments={departments}
            classes={classes}
            subjects={subjects}
            weeklyTimetables={weeklyTimetables}
            currentWeek={currentWeek}
            timetable={timetable}
            isAdmin={isAdmin}
            officialGddpAiRevision={officialGddpAiRevision}
            proctoringPeriods={proctoringPeriods}
            onUpdateProctoringPeriods={handleUpdateProctoringPeriods}
          />
        )}

        {/* Tab: Dự Thảo Phân Công Mới (Sandbox Thí Điểm - Chỉ dành riêng cho BGH / Quản Trị Viên) */}
        {activeTab === 'draft_assignment' && (
          isAdmin ? (
            <DraftAssignmentView
              config={config}
              teachers={teachers}
              departments={departments}
              classes={classes}
              subjects={subjects}
              weeklyTimetables={weeklyTimetables}
              currentWeek={currentWeek}
              timetable={timetable}
              isAdmin={isAdmin}
              proctoringPeriods={proctoringPeriods}
              onShowToast={showToast}
              onPublishedToOfficial={() => setOfficialGddpAiRevision((prev) => prev + 1)}
            />
          ) : (
            <div className="max-w-xl mx-auto my-16 p-8 bg-white rounded-3xl border border-rose-200 shadow-md text-center">
              <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-black text-slate-900 mb-2">
                Khu vực Bảo mật: Dự thảo phân công mới
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mb-6 leading-relaxed">
                Nội dung <strong>Dự thảo phân công mới</strong> là khu vực dự thảo thí điểm bảo mật của Ban Giám Hiệu. Tài khoản giáo viên và khách không được phép truy cập hoặc xem nội dung này. Vui lòng đăng nhập bằng tài khoản <strong>Quản trị viên (BGH)</strong>.
              </p>
              <button
                onClick={() => {
                  setLoginModalMode('admin');
                  setLoginPromptReason('Vui lòng đăng nhập quyền Quản trị viên để truy cập Dự thảo phân công mới.');
                  setIsLoginModalOpen(true);
                }}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs hover:shadow transition-all cursor-pointer"
              >
                Đăng nhập Quản trị viên
              </button>
            </div>
          )
        )}

        {/* Tab: Tổng Hợp Trường */}
        {activeTab === 'summary' && (
          <ComprehensiveTableView
            config={config}
            classes={classes}
            subjects={subjects}
            teachers={teachers}
            departments={departments}
            assignments={assignments}
            workloads={workloads}
            lockedCells={lockedCells}
            weeklyTimetables={weeklyTimetables}
            timetable={timetable}
            isAdmin={isAdmin}
            onPromptAdminLogin={() => {}}
            onAssignTeacher={handleAssignTeacher}
            onExportExcel={handleExportExcel}
          />
        )}

        {/* Tab: Khung Tiết GDPT */}
        {activeTab === 'curriculum' && (
          <CurriculumView
            subjects={subjects}
            departments={departments}
            isAdmin={isAdmin}
            onPromptAdminLogin={() => {}}
            onUpdateSubjectPeriod={handleUpdateSubjectPeriod}
          />
        )}

        {/* Tab: Kiểm Tra, Đánh Giá (Bảo mật BGH • Chỉ Quản trị viên) */}
        {(activeTab === 'exam_proposer' || activeTab === 'exam_evaluation') && (
          isAdmin ? (
            <ExamProposerView
              config={config}
              classes={classes}
              subjects={subjects}
              teachers={teachers}
              departments={departments}
              assignments={assignments}
              timetable={timetable}
              weeklyTimetables={weeklyTimetables}
              currentWeek={currentWeek}
              onUpdateTeacherEmail={handleUpdateTeacherEmail}
              onShowToast={showToast}
              proctoringPeriods={proctoringPeriods}
              onUpdateProctoringPeriods={handleUpdateProctoringPeriods}
            />
          ) : (
            <div className="max-w-xl mx-auto my-16 p-8 bg-white rounded-3xl border border-rose-200 shadow-md text-center">
              <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-black text-slate-900 mb-2">
                Khu vực Bảo mật: Đề xuất người ra đề kiểm tra
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mb-6 leading-relaxed">
                Nội dung đề xuất và chỉ định người ra đề kiểm tra tập trung có tính bảo mật cao, chỉ được xem khi mở bằng tài khoản <strong>Quản trị viên / Ban Giám hiệu</strong>.
              </p>
              <button
                onClick={() => {
                  setLoginModalMode('admin');
                  setLoginPromptReason('Vui lòng đăng nhập quyền Quản trị viên để truy cập mục Đề xuất ra đề.');
                  setIsLoginModalOpen(true);
                }}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs hover:shadow transition-all cursor-pointer"
              >
                Đăng nhập Quản trị viên
              </button>
            </div>
          )
        )}

        {/* Tab: Thừa Giờ & Chi Trả (Bảo mật tuyệt đối • Chỉ Quản trị viên) */}
        {activeTab === 'overtime_payroll' && (
          isAdmin ? (
            <OvertimePayrollView
              config={config}
              teachers={teachers}
              departments={departments}
              classes={classes}
              subjects={subjects}
              weeklyTimetables={weeklyTimetables}
              timetable={timetable}
              currentWeek={currentWeek}
              proctoringPeriods={proctoringPeriods}
              officialGddpAiRevision={officialGddpAiRevision}
              isAdmin={isAdmin}
              onShowToast={showToast}
            />
          ) : (
            <div className="max-w-xl mx-auto my-16 p-8 bg-white rounded-3xl border border-rose-200 shadow-md text-center">
              <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-black text-slate-900 mb-2">
                Khu vực Bảo mật: Thừa Giờ & Chi Trả
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mb-6 leading-relaxed">
                Thông tin đơn giá 1 tiết và số tiền thừa giờ của từng giáo viên là tài liệu mật, chỉ tài khoản <strong>Quản trị viên</strong> mới được phép xem.
              </p>
              <button
                onClick={() => {
                  setLoginModalMode('admin');
                  setLoginPromptReason('Vui lòng đăng nhập quyền Quản trị viên để xem bảng tiền thừa giờ.');
                  setIsLoginModalOpen(true);
                }}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs hover:shadow transition-all cursor-pointer"
              >
                Đăng nhập Quản trị viên
              </button>
            </div>
          )
        )}
        </React.Suspense>
      </main>

      <Footer />

      {/* Modals & Slide-out Drawers */}
      <ConflictAuditDrawer
        isOpen={isConflictDrawerOpen}
        onClose={() => setIsConflictDrawerOpen(false)}
        conflicts={conflicts}
        onLockCell={handleToggleLockCell}
        currentSemester={currentSemester}
        currentWeek={currentWeek}
        workloadsHK1={actualWorkloadsHK1}
        workloadsYear={actualWorkloadsYear}
        onNavigateToWeeklyLog={() => {
          setIsConflictDrawerOpen(false);
          setActiveTab('weekly_log');
        }}
      />

      {/* Login Modal (supports both Teacher login & Admin login) */}
      <AdminLoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        teachers={teachers}
        initialMode={loginModalMode}
        promptReason={loginPromptReason}
        onLoginAsTeacher={() => {
          handleTeacherLoginSuccess();
        }}
        onLoginAsAdmin={() => {
          handleAdminLoginSuccess();
        }}
        onLoginSuccess={() => {
          handleAdminLoginSuccess();
        }}
      />

      {/* Global In-App Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 print:hidden">
          <div className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
          <p className="text-xs font-medium leading-relaxed">{toastMessage}</p>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white ml-auto text-xs font-bold p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

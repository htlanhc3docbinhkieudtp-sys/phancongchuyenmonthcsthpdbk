import React, { useState, useMemo, useEffect } from 'react';
import {
  SchoolConfig,
  Teacher,
  Department,
  ClassGroup,
  Subject,
  SchoolTimetable,
} from '../types';
import {
  calculateAllActualWorkloads,
  exportActualWeeklyExcel,
  exportActualMultiWeekExcel,
  TeacherActualWorkload,
} from '../utils/actualTeachingHoursHelper';
import {
  ExamRoundKey,
  ExamDeductionRoundKey,
  DEDUCTION_FIELD_BY_ROUND,
  ExamProctoringPeriodsMap,
  ExamProctoringPeriodsRecord,
  EXAM_ROUND_META,
  roundPeriods,
  formatPeriodNumber,
  loadExamProctoringPeriods,
  saveExamProctoringPeriodsToCloud,
  OFFICIAL_GK1_PROCTORING_PERIODS,
  OFFICIAL_BDHSG_PERIODS,
  OFFICIAL_TN_PERIODS,
} from '../utils/examProctoringPeriodsHelper';
import {
  Search,
  Printer,
  FileSpreadsheet,
  TrendingUp,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Filter,
  Layers,
  Info,
  CheckCircle2,
  AlertTriangle,
  ArrowUpDown,
  PlusCircle,
  X,
  Building2,
  Check,
  RotateCcw,
  ChevronDown,
  Sparkles,
  Zap,
} from 'lucide-react';

interface MatrixProctoringCellInputProps {
  value: number;
  onCommit: (nextValue: number) => void;
  title?: string;
}

const MatrixProctoringCellInput: React.FC<MatrixProctoringCellInputProps> = ({
  value,
  onCommit,
  title,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(value ? formatPeriodNumber(value) : '');

  useEffect(() => {
    if (!focused) {
      setDraft(value ? formatPeriodNumber(value) : '');
    }
  }, [value, focused]);

  const handleCommit = () => {
    setFocused(false);
    const trimmed = draft.trim().replace(',', '.');
    if (trimmed === '') {
      if (value !== 0) onCommit(0);
      setDraft('');
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setDraft(value ? formatPeriodNumber(value) : '');
      return;
    }
    const rounded = roundPeriods(parsed);
    if (rounded !== roundPeriods(value)) {
      onCommit(rounded);
    }
    setDraft(rounded ? formatPeriodNumber(rounded) : '');
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft}
      placeholder="0"
      title={title}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={handleCommit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.currentTarget as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(value ? formatPeriodNumber(value) : '');
          setFocused(false);
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
      className={`w-11 px-0.5 py-0.5 text-center text-[11px] rounded border focus:outline-hidden focus:ring-2 focus:ring-indigo-500 ${
        value > 0
          ? 'font-black text-indigo-900 bg-white border-indigo-300'
          : 'font-medium text-slate-400 bg-white/70 border-slate-200 hover:border-indigo-300'
      }`}
    />
  );
};

interface MatrixDeductionCellInputProps {
  value: number;
  isManual: boolean;
  onCommit: (nextValue: number | undefined) => void;
  title?: string;
}

const MatrixDeductionCellInput: React.FC<MatrixDeductionCellInputProps> = ({
  value,
  isManual,
  onCommit,
  title,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(value > 0 ? `-${formatPeriodNumber(value)}` : '');

  useEffect(() => {
    if (!focused) {
      setDraft(value > 0 ? `-${formatPeriodNumber(value)}` : isManual ? '0' : '');
    }
  }, [value, isManual, focused]);

  const handleCommit = () => {
    setFocused(false);
    const trimmed = draft.trim().replace(',', '.');
    if (trimmed === '') {
      if (isManual) onCommit(undefined);
      setDraft(value > 0 ? `-${formatPeriodNumber(value)}` : '');
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraft(value > 0 ? `-${formatPeriodNumber(value)}` : isManual ? '0' : '');
      return;
    }
    const magnitude = roundPeriods(Math.abs(parsed));
    if (!isManual && magnitude === roundPeriods(value)) {
      setDraft(magnitude > 0 ? `-${formatPeriodNumber(magnitude)}` : '');
      return;
    }
    if (isManual && magnitude === roundPeriods(value)) {
      setDraft(magnitude > 0 ? `-${formatPeriodNumber(magnitude)}` : '0');
      return;
    }
    onCommit(magnitude);
    setDraft(magnitude > 0 ? `-${formatPeriodNumber(magnitude)}` : '0');
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft}
      placeholder="0"
      title={title}
      onFocus={(e) => {
        setFocused(true);
        setDraft(value > 0 ? formatPeriodNumber(value) : isManual ? '0' : '');
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={handleCommit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.currentTarget as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(value > 0 ? `-${formatPeriodNumber(value)}` : isManual ? '0' : '');
          setFocused(false);
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
      className={`w-11 px-0.5 py-0.5 text-center text-[11px] rounded border focus:outline-hidden focus:ring-2 focus:ring-rose-500 ${
        value > 0
          ? 'font-black text-rose-800 bg-white border-rose-300'
          : 'font-medium text-slate-400 bg-white/70 border-slate-200 hover:border-rose-300'
      } ${isManual ? 'ring-1 ring-amber-400' : ''}`}
    />
  );
};

export interface ChangedTeacherInfo {
  deltaYear: number;
  deltaWeekly: number;
  oldYearBalance?: number;
  newYearBalance?: number;
  type?: 'GAINED' | 'LOST' | 'MODIFIED';
  reason?: string;
}

interface WeeklyTeachingLogViewProps {
  config: SchoolConfig;
  teachers: Teacher[];
  departments: Department[];
  classes: ClassGroup[];
  subjects: Subject[];
  weeklyTimetables?: Record<number, SchoolTimetable>;
  currentWeek?: number;
  timetable?: SchoolTimetable;
  isAdmin?: boolean;
  storageKeyPrefix?: string;
  customTitle?: string;
  customDescription?: string;
  bannerExtra?: React.ReactNode;
  defaultLevelScope?: LevelScope;
  changedTeachersMap?: Map<string, ChangedTeacherInfo>;
  officialGddpAiRevision?: number;
  proctoringPeriods?: ExamProctoringPeriodsMap;
  onUpdateProctoringPeriods?: (next: ExamProctoringPeriodsMap, toastMsg?: string) => void;
}

type ViewMode = 'WEEKLY_DETAIL' | 'MULTI_WEEK';
export type LevelScope = 'THPT' | 'THCS' | 'THCS_DBK' | 'THCS_TK' | 'ALL';
type StatusFilter = 'ALL' | 'SURPLUS' | 'EXACT' | 'DEFICIT';

export const getScopeLabel = (scope: LevelScope): string => {
  switch (scope) {
    case 'THPT':
      return 'Cấp THPT (Khối 10 - 12)';
    case 'THCS_DBK':
      return 'THCS Đốc Binh Kiều';
    case 'THCS_TK':
      return 'THCS Tân Kiều';
    case 'THCS':
      return 'Cấp THCS (Cả 2 điểm)';
    case 'ALL':
    default:
      return 'Toàn trường';
  }
};

const ADJUSTMENT_STORAGE_KEY = 'docbinhkieu_actual_teaching_hours_adjustments_v1';

export const WeeklyTeachingLogView: React.FC<WeeklyTeachingLogViewProps> = ({
  config,
  teachers,
  departments,
  classes,
  subjects,
  weeklyTimetables,
  currentWeek = 1,
  timetable,
  isAdmin = false,
  storageKeyPrefix,
  customTitle,
  customDescription,
  bannerExtra,
  defaultLevelScope,
  changedTeachersMap,
  officialGddpAiRevision = 0,
  proctoringPeriods,
  onUpdateProctoringPeriods,
}) => {
  const [localProctoringPeriods, setLocalProctoringPeriods] = useState<ExamProctoringPeriodsMap>(() =>
    loadExamProctoringPeriods(config.academicYear)
  );
  const activeProctoringPeriods = proctoringPeriods ?? localProctoringPeriods;

  const handleUpdateExamProctoring = (
    teacherId: string,
    round: ExamRoundKey,
    nextValue: number
  ) => {
    if (!isAdmin) return;
    const prevRec = activeProctoringPeriods[teacherId] || {};
    const hasOfficialDefault =
      (round === 'gk1' && OFFICIAL_GK1_PROCTORING_PERIODS[teacherId] !== undefined) ||
      (round === 'bdhsg' && OFFICIAL_BDHSG_PERIODS[teacherId] !== undefined) ||
      (round === 'tn' && OFFICIAL_TN_PERIODS[teacherId] !== undefined);
    const nextMap: ExamProctoringPeriodsMap = {
      ...activeProctoringPeriods,
      [teacherId]: {
        ...prevRec,
        [round]: nextValue === 0 ? (hasOfficialDefault ? 0 : undefined) : roundPeriods(nextValue),
        updatedAt: Date.now(),
      },
    };
    if (onUpdateProctoringPeriods) {
      onUpdateProctoringPeriods(nextMap);
    } else {
      setLocalProctoringPeriods(nextMap);
      saveExamProctoringPeriodsToCloud(
        config.academicYear || '2026 - 2027',
        nextMap,
        config.vicePrincipalName || 'Ban Giám hiệu'
      );
    }
  };

  const handleUpdateExamDeduction = (
    teacherId: string,
    round: ExamDeductionRoundKey,
    nextValue: number | undefined
  ) => {
    if (!isAdmin) return;
    const prevRec = activeProctoringPeriods[teacherId] || {};
    const fieldKey = DEDUCTION_FIELD_BY_ROUND[round];
    const nextRec: ExamProctoringPeriodsRecord = {
      ...prevRec,
      updatedAt: Date.now(),
    };
    if (nextValue === undefined) {
      delete nextRec[fieldKey];
    } else {
      nextRec[fieldKey] = roundPeriods(Math.max(0, nextValue));
    }
    const nextMap: ExamProctoringPeriodsMap = {
      ...activeProctoringPeriods,
      [teacherId]: nextRec,
    };
    if (onUpdateProctoringPeriods) {
      onUpdateProctoringPeriods(nextMap);
    } else {
      setLocalProctoringPeriods(nextMap);
      saveExamProctoringPeriodsToCloud(
        config.academicYear || '2026 - 2027',
        nextMap,
        config.vicePrincipalName || 'Ban Giám hiệu'
      );
    }
  };
  const effectiveAdjustmentKey = storageKeyPrefix
    ? `${storageKeyPrefix}_adjustments_v1`
    : ADJUSTMENT_STORAGE_KEY;
  // Selected period in week selector: 'FULL_YEAR' | 'HK1' | 'HK2' | '1'..'35'
  const [selectedPeriod, setSelectedPeriod] = useState<string>('FULL_YEAR');
  const isFullYearView = selectedPeriod === 'FULL_YEAR';
  const isSemesterView = selectedPeriod === 'HK1' || selectedPeriod === 'HK2';
  const isMultiWeekPeriod = isFullYearView || isSemesterView;

  const activeSemester: 'FULL_YEAR' | 'HK1' | 'HK2' =
    selectedPeriod === 'FULL_YEAR'
      ? 'FULL_YEAR'
      : selectedPeriod === 'HK2'
      ? 'HK2'
      : selectedPeriod === 'HK1'
      ? 'HK1'
      : Number(selectedPeriod) > 18
      ? 'HK2'
      : 'HK1';

  const startWeek = isFullYearView ? 1 : activeSemester === 'HK2' ? 19 : 1;
  const endWeek = isFullYearView ? 35 : activeSemester === 'HK2' ? 35 : 18;
  const totalWeeks = endWeek - startWeek + 1;
  const semesterName = isFullYearView
    ? 'Cả năm học'
    : activeSemester === 'HK1'
    ? 'Học kỳ 1'
    : 'Học kỳ 2';
  const periodShortLabel = isFullYearView
    ? 'Cả năm'
    : activeSemester === 'HK1'
    ? 'HK1'
    : 'HK2';

  const semesterWeeks = useMemo(() => {
    const list: number[] = [];
    for (let w = startWeek; w <= endWeek; w++) {
      list.push(w);
    }
    return list;
  }, [startWeek, endWeek]);

  // Selected week number for single-week calculations
  const selectedWeekNum = useMemo(() => {
    if (isMultiWeekPeriod) {
      return currentWeek >= startWeek && currentWeek <= endWeek
        ? currentWeek
        : startWeek;
    }
    const num = Number(selectedPeriod);
    return isNaN(num) || num < 1 || num > 35 ? 1 : num;
  }, [isMultiWeekPeriod, selectedPeriod, currentWeek, startWeek, endWeek]);

  // Level scope - defaults to 'ALL' (Toàn trường) or defaultLevelScope so all GK1 proctoring periods appear immediately
  const [levelScope, setLevelScope] = useState<LevelScope>(defaultLevelScope || 'ALL');
  const [showCurriculumNotes, setShowCurriculumNotes] = useState(false);

  // View mode: Weekly Detail (Excel Template) vs Multi-week Overview
  const [viewMode, setViewMode] = useState<ViewMode>('MULTI_WEEK');

  // Matrix cell display mode: 'BALANCE' (± Thừa/Thiếu) | 'TEACHING' (Tiết dạy) | 'TOTAL' (Tổng quy đổi)
  const [cellDisplayMode, setCellDisplayMode] = useState<'BALANCE' | 'TEACHING' | 'TOTAL'>('BALANCE');

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  type ChangeFilter = 'ALL' | 'CHANGED' | 'UNCHANGED';
  const [changeFilter, setChangeFilter] = useState<ChangeFilter>('ALL');

  // Display style: Full name (Tô Thị Lắm) by default as requested by user
  const [useShortName, setUseShortName] = useState<boolean>(false);

  // Manual Adjustments / Overtime offsets per teacher
  const [manualAdjustments, setManualAdjustments] = useState<
    Record<string, number>
  >(() => {
    try {
      const saved = localStorage.getItem(effectiveAdjustmentKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return {};
  });

  const [adjustModalTeacher, setAdjustModalTeacher] =
    useState<TeacherActualWorkload | null>(null);
  const [adjustInputVal, setAdjustInputVal] = useState<number>(0);

  // Save manual adjustments
  const handleSaveAdjustment = (teacherId: string, value: number) => {
    setManualAdjustments((prev) => {
      const next = { ...prev, [teacherId]: value };
      try {
        localStorage.setItem(effectiveAdjustmentKey, JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
    setAdjustModalTeacher(null);
  };

  // Visible exam proctoring, deduction, BDHSG & TN columns based on period range
  const visibleExamRounds: ExamRoundKey[] = useMemo(() => {
    if (isFullYearView) return ['gk1', 'ck1', 'gk2', 'ck2', 'bdhsg', 'tn'];
    if (activeSemester === 'HK1') return ['gk1', 'ck1'];
    return ['gk2', 'ck2', 'bdhsg', 'tn'];
  }, [isFullYearView, activeSemester]);

  const visibleExamColumns = useMemo(() => {
    const cols: Array<
      | { kind: 'proctoring'; roundKey: ExamRoundKey; id: string }
      | { kind: 'deduction'; roundKey: ExamDeductionRoundKey; id: string }
    > = [];
    visibleExamRounds.forEach((roundKey) => {
      cols.push({ kind: 'proctoring', roundKey, id: `proc_${roundKey}` });
      if (
        roundKey === 'gk1' ||
        roundKey === 'ck1' ||
        roundKey === 'gk2' ||
        roundKey === 'ck2'
      ) {
        cols.push({ kind: 'deduction', roundKey, id: `ded_${roundKey}` });
      }
    });
    return cols;
  }, [visibleExamRounds]);

  // Calculate actual workloads from timetable slots
  const allWorkloads = useMemo(() => {
    return calculateAllActualWorkloads(
      selectedWeekNum,
      teachers,
      departments,
      classes,
      subjects,
      config,
      weeklyTimetables,
      timetable,
      totalWeeks,
      manualAdjustments,
      startWeek,
      endWeek,
      activeProctoringPeriods
    );
  }, [
    selectedWeekNum,
    teachers,
    departments,
    classes,
    subjects,
    config,
    weeklyTimetables,
    timetable,
    totalWeeks,
    manualAdjustments,
    startWeek,
    endWeek,
    officialGddpAiRevision,
    activeProctoringPeriods,
  ]);

  const fullYearWorkloads = useMemo(() => {
    if (startWeek === 1 && endWeek === 35) return allWorkloads;
    return calculateAllActualWorkloads(
      selectedWeekNum,
      teachers,
      departments,
      classes,
      subjects,
      config,
      weeklyTimetables,
      timetable,
      35,
      manualAdjustments,
      1,
      35,
      activeProctoringPeriods
    );
  }, [
    allWorkloads,
    selectedWeekNum,
    teachers,
    departments,
    classes,
    subjects,
    config,
    weeklyTimetables,
    timetable,
    manualAdjustments,
    startWeek,
    endWeek,
    officialGddpAiRevision,
    activeProctoringPeriods,
  ]);

  // Filter workloads based on Level, Department, Search, and Status
  const filteredWorkloads = useMemo(() => {
    return allWorkloads.filter((item) => {
      // Level and campus filter
      if (levelScope === 'THPT' && item.level !== 'THPT') return false;
      if (levelScope === 'THCS' && item.level !== 'THCS') return false;
      if (levelScope === 'THCS_DBK' && (item.level !== 'THCS' || item.campus !== 'THCSDBK')) return false;
      if (levelScope === 'THCS_TK' && (item.level !== 'THCS' || item.campus !== 'THCSTK')) return false;

      // Department filter
      if (selectedDept !== 'ALL' && item.departmentId !== selectedDept)
        return false;

      // Status filter
      if (statusFilter === 'SURPLUS' && item.cumulativeBalance <= 0) return false;
      if (statusFilter === 'EXACT' && item.cumulativeBalance !== 0) return false;
      if (statusFilter === 'DEFICIT' && item.cumulativeBalance >= 0) return false;

      // Search term
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const matchName = item.teacherName.toLowerCase().includes(query);
        const matchCalling = item.callingName.toLowerCase().includes(query);
        const matchCode = item.teacherCode.toLowerCase().includes(query);
        const matchDept = item.departmentName.toLowerCase().includes(query);
        const matchSubject = item.rows.some((r) =>
          r.subject.toLowerCase().includes(query)
        );
        const matchClass = item.rows.some((r) =>
          r.classes.toLowerCase().includes(query)
        );
        if (
          !matchName &&
          !matchCalling &&
          !matchCode &&
          !matchDept &&
          !matchSubject &&
          !matchClass
        ) {
          return false;
        }
      }

      // Filter by change status when in draft sandbox view
      if (changedTeachersMap) {
        const isChanged = changedTeachersMap.has(item.teacherId);
        if (changeFilter === 'CHANGED' && !isChanged) return false;
        if (changeFilter === 'UNCHANGED' && isChanged) return false;
      }

      return true;
    });
  }, [allWorkloads, levelScope, selectedDept, statusFilter, searchTerm, changedTeachersMap, changeFilter]);

  // Statistics for changed vs unchanged teachers
  const changedTeachersStats = useMemo(() => {
    if (!changedTeachersMap) return null;
    let changed = 0;
    let unchanged = 0;
    allWorkloads.forEach((w) => {
      if (levelScope === 'THPT' && w.level !== 'THPT') return;
      if (levelScope === 'THCS' && w.level !== 'THCS') return;
      if (levelScope === 'THCS_DBK' && (w.level !== 'THCS' || w.campus !== 'THCSDBK')) return;
      if (levelScope === 'THCS_TK' && (w.level !== 'THCS' || w.campus !== 'THCSTK')) return;
      if (changedTeachersMap.has(w.teacherId)) {
        changed++;
      } else {
        unchanged++;
      }
    });
    return { changed, unchanged, total: changed + unchanged };
  }, [changedTeachersMap, allWorkloads, levelScope]);

  // Department list filtered by selected level / campus
  const availableDepartments = useMemo(() => {
    if (levelScope === 'ALL') return departments;
    const activeDeptIds = new Set(
      allWorkloads
        .filter((w) => {
          if (levelScope === 'THPT') return w.level === 'THPT';
          if (levelScope === 'THCS') return w.level === 'THCS';
          if (levelScope === 'THCS_DBK') return w.level === 'THCS' && w.campus === 'THCSDBK';
          if (levelScope === 'THCS_TK') return w.level === 'THCS' && w.campus === 'THCSTK';
          return true;
        })
        .map((w) => w.departmentId)
    );
    return departments.filter((d) => activeDeptIds.has(d.id));
  }, [departments, allWorkloads, levelScope]);

  // Summary statistics
  const stats = useMemo(() => {
    const list = filteredWorkloads;
    const visibleTeacherIds = new Set(list.map((workload) => workload.teacherId));
    const yearList = fullYearWorkloads.filter((workload) =>
      visibleTeacherIds.has(workload.teacherId)
    );
    const totalTeachers = list.length;
    const isSem = isMultiWeekPeriod || viewMode === 'MULTI_WEEK';

    const totalTeachingPeriods = roundPeriods(
      list.reduce(
        (sum, w) => sum + (isSem ? w.semesterTotalTeaching : w.teachingPeriods),
        0
      )
    );
    const totalReductionPeriods = roundPeriods(
      list.reduce(
        (sum, w) => sum + (isSem ? (w.semesterReductionPeriods ?? w.reductionPeriods * totalWeeks) : w.reductionPeriods),
        0
      )
    );
    const totalExamProctoringPeriods = roundPeriods(
      list.reduce(
        (sum, w) => sum + (isSem ? w.examProctoring?.inRange || 0 : 0),
        0
      )
    );
    const totalExamDeductionPeriods = roundPeriods(
      list.reduce(
        (sum, w) => sum + (isSem ? w.examDeductions?.inRange || 0 : 0),
        0
      )
    );
    const totalConvertedPeriods = roundPeriods(
      list.reduce(
        (sum, w) => sum + (isSem ? w.semesterTotalPeriods : w.totalPeriods),
        0
      )
    );
    const surplusCount = list.filter((w) =>
      isSem ? w.semesterBalance > 0 : w.cumulativeBalance > 0
    ).length;
    const exactCount = list.filter((w) =>
      isSem ? w.semesterBalance === 0 : w.cumulativeBalance === 0
    ).length;
    const deficitCount = list.filter((w) =>
      isSem ? w.semesterBalance < 0 : w.cumulativeBalance < 0
    ).length;
    const hk1Balances = yearList.map((workload) =>
      roundPeriods(
        Array.from({ length: 18 }, (_, index) => workload.weeklyBalances[index + 1] ?? 0)
          .reduce((sum, balance) => sum + balance, 0) +
          (manualAdjustments[workload.teacherId] || 0) +
          (workload.examProctoring?.gk1 || 0) +
          (workload.examProctoring?.ck1 || 0) -
          (workload.examDeductions?.gk1 || 0) -
          (workload.examDeductions?.ck1 || 0)
      )
    );
    const yearBalances = yearList.map((workload) => workload.semesterBalance);

    return {
      totalTeachers,
      totalTeachingPeriods,
      totalReductionPeriods,
      totalExamProctoringPeriods,
      totalExamDeductionPeriods,
      totalConvertedPeriods,
      surplusCount,
      exactCount,
      deficitCount,
      hk1SurplusPeriods: roundPeriods(
        hk1Balances.reduce((sum, balance) => sum + Math.max(balance, 0), 0)
      ),
      hk1DeficitPeriods: roundPeriods(
        hk1Balances.reduce((sum, balance) => sum + Math.max(-balance, 0), 0)
      ),
      yearSurplusPeriods: roundPeriods(
        yearBalances.reduce((sum, balance) => sum + Math.max(balance, 0), 0)
      ),
      yearDeficitPeriods: roundPeriods(
        yearBalances.reduce((sum, balance) => sum + Math.max(-balance, 0), 0)
      ),
    };
  }, [filteredWorkloads, fullYearWorkloads, manualAdjustments, isMultiWeekPeriod, viewMode, totalWeeks]);

  // Handle period change from dropdown or mode buttons
  const handlePeriodChange = (val: string) => {
    setSelectedPeriod(val);
    if (val === 'FULL_YEAR' || val === 'HK1' || val === 'HK2') {
      setViewMode('MULTI_WEEK');
    } else {
      setViewMode('WEEKLY_DETAIL');
    }
  };

  const displayVicePrincipal = useMemo(() => {
    if (config.vicePrincipalName && config.vicePrincipalName.includes('-')) {
      return config.vicePrincipalName.split('-')[0].trim();
    }
    return config.vicePrincipalName || 'Nguyễn Minh Trí';
  }, [config.vicePrincipalName]);

  // Dynamic current date string for Vietnamese administrative documents: "Đốc Binh Kiều, ngày DD tháng MM năm YYYY"
  const currentDateString = useMemo(() => {
    const now = new Date();
    const day = now.getDate().toString().padStart(2, '0');
    const month = (now.getMonth() + 1).toString().padStart(2, '0');
    const year = now.getFullYear();
    return `Đốc Binh Kiều, ngày ${day} tháng ${month} năm ${year}`;
  }, []);

  // Build print groups by department for official administrative printouts
  const printDepartmentGroups = useMemo(() => {
    if (selectedDept !== 'ALL') {
      const deptObj = availableDepartments.find((d) => d.id === selectedDept);
      const deptLeader = teachers.find(
        (t) => t.departmentId === selectedDept && t.role === 'ToTruong'
      );
      return [
        {
          deptId: selectedDept,
          deptName: deptObj ? deptObj.name : 'Tổ chuyên môn',
          leaderName: deptLeader ? deptLeader.name : '',
          workloads: filteredWorkloads,
        },
      ];
    }

    // If 'ALL' is selected, group filtered workloads by department in official department order
    const groups: {
      deptId: string;
      deptName: string;
      leaderName: string;
      workloads: TeacherActualWorkload[];
    }[] = [];

    availableDepartments.forEach((dept) => {
      const deptWorkloads = filteredWorkloads.filter((w) => w.departmentId === dept.id);
      if (deptWorkloads.length > 0) {
        const deptLeader = teachers.find(
          (t) => t.departmentId === dept.id && t.role === 'ToTruong'
        );
        groups.push({
          deptId: dept.id,
          deptName: dept.name,
          leaderName: deptLeader ? deptLeader.name : '',
          workloads: deptWorkloads,
        });
      }
    });

    const assignedIds = new Set(groups.flatMap((g) => g.workloads.map((w) => w.teacherId)));
    const remaining = filteredWorkloads.filter((w) => !assignedIds.has(w.teacherId));
    if (remaining.length > 0) {
      groups.push({
        deptId: 'other',
        deptName: 'Các Giáo viên khác / Chưa phân tổ',
        leaderName: '',
        workloads: remaining,
      });
    }

    return groups;
  }, [selectedDept, availableDepartments, teachers, filteredWorkloads]);

  // Handle previous / next week
  const handlePrevWeek = () => {
    if (selectedPeriod === 'FULL_YEAR') {
      // already at Full Year (start of overview)
    } else if (selectedPeriod === 'HK1') {
      handlePeriodChange('FULL_YEAR');
    } else if (selectedPeriod === 'HK2') {
      handlePeriodChange('HK1');
    } else {
      const w = Number(selectedPeriod);
      if (w > 1) {
        handlePeriodChange(String(w - 1));
      } else {
        handlePeriodChange('HK1');
      }
    }
  };

  const handleNextWeek = () => {
    if (selectedPeriod === 'FULL_YEAR') {
      handlePeriodChange('HK1');
    } else if (selectedPeriod === 'HK1') {
      handlePeriodChange('HK2');
    } else if (selectedPeriod === 'HK2') {
      handlePeriodChange('1');
    } else {
      const w = Number(selectedPeriod);
      if (w < 35) {
        handlePeriodChange(String(w + 1));
      } else {
        handlePeriodChange('FULL_YEAR');
      }
    }
  };

  // Export handlers
  const handleExportExcel = () => {
    if (isMultiWeekPeriod || viewMode === 'MULTI_WEEK') {
      exportActualMultiWeekExcel(
        filteredWorkloads,
        totalWeeks,
        config,
        startWeek,
        endWeek,
        semesterName
      );
    } else {
      const currentDeptObj = availableDepartments.find((d) => d.id === selectedDept);
      const currentDeptName = selectedDept === 'ALL'
        ? 'Tất cả tổ chuyên môn'
        : (currentDeptObj ? currentDeptObj.name : 'Tổ chuyên môn');
      const deptLeader = selectedDept !== 'ALL'
        ? teachers.find((t) => t.departmentId === selectedDept && t.role === 'ToTruong')
        : undefined;
      exportActualWeeklyExcel(
        selectedWeekNum,
        filteredWorkloads,
        config,
        useShortName,
        currentDeptName,
        getScopeLabel(levelScope),
        deptLeader ? deptLeader.name : ''
      );
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div id="weekly-teaching-log-view" className="w-full px-2 sm:px-4 lg:px-6 py-4 space-y-4 print:p-0">
      {bannerExtra && (
        <div className="print:hidden">
          {bannerExtra}
        </div>
      )}

      {/* Top Banner & Control Bar */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center p-2 rounded-lg bg-yellow-400 text-black font-bold shadow-sm">
                <FileSpreadsheet className="w-5 h-5" />
              </span>
              <div>
                <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  {customTitle || 'Số Tiết Thực Dạy'}
                </h1>
                <p className="text-xs text-slate-500">
                  {customDescription ||
                    'Phân công giảng dạy trích xuất từ Thời Khóa Biểu thực tế • Tự động tính tiết dạy, kiêm nhiệm, định mức và thừa/thiếu'}
                </p>
              </div>
            </div>
          </div>

          {/* Level Scope Segmented Switch */}
          <div className="flex items-center gap-2">
            <div className="inline-flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold gap-1">
              <button
                id="btn-scope-thpt"
                onClick={() => setLevelScope('THPT')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  levelScope === 'THPT'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {levelScope === 'THPT' && <Check className="w-3.5 h-3.5" />}
                Cấp THPT (Khối 10 - 12)
                {levelScope === 'THPT' && (
                  <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">
                    Đang xem
                  </span>
                )}
              </button>
              <button
                id="btn-scope-thcs-dbk"
                onClick={() => setLevelScope('THCS_DBK')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  levelScope === 'THCS_DBK'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {levelScope === 'THCS_DBK' && <Check className="w-3.5 h-3.5" />}
                THCS Đốc Binh Kiều
                {levelScope === 'THCS_DBK' && (
                  <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">
                    Đang xem
                  </span>
                )}
              </button>
              <button
                id="btn-scope-thcs-tk"
                onClick={() => setLevelScope('THCS_TK')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  levelScope === 'THCS_TK'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {levelScope === 'THCS_TK' && <Check className="w-3.5 h-3.5" />}
                THCS Tân Kiều
                {levelScope === 'THCS_TK' && (
                  <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">
                    Đang xem
                  </span>
                )}
              </button>
              <button
                id="btn-scope-thcs"
                onClick={() => setLevelScope('THCS')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  levelScope === 'THCS'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {levelScope === 'THCS' && <Check className="w-3.5 h-3.5" />}
                Cấp THCS (Cả 2 điểm)
              </button>
              <button
                id="btn-scope-all"
                onClick={() => setLevelScope('ALL')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  levelScope === 'ALL'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {levelScope === 'ALL' && <Check className="w-3.5 h-3.5" />}
                Toàn trường
                {levelScope === 'ALL' && (
                  <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">
                    Đang xem
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* View Mode & Week Selection Navigation */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          {/* View Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2 max-w-full">
            <div className="inline-flex flex-wrap max-w-full gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-medium">
              <button
                id="btn-mode-full-year"
                onClick={() => handlePeriodChange('FULL_YEAR')}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${
                  selectedPeriod === 'FULL_YEAR'
                    ? 'bg-purple-700 text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarRange className={`w-3.5 h-3.5 ${selectedPeriod === 'FULL_YEAR' ? 'text-white' : 'text-purple-600'}`} />
                Cả năm học (35 tuần)
              </button>
              <button
                id="btn-mode-hk1"
                onClick={() => handlePeriodChange('HK1')}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${
                  selectedPeriod === 'HK1'
                    ? 'bg-emerald-700 text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarRange className={`w-3.5 h-3.5 ${selectedPeriod === 'HK1' ? 'text-white' : 'text-emerald-600'}`} />
                Tổng hợp HK1 (18 tuần)
              </button>
              <button
                id="btn-mode-hk2"
                onClick={() => handlePeriodChange('HK2')}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${
                  selectedPeriod === 'HK2'
                    ? 'bg-blue-700 text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarRange className={`w-3.5 h-3.5 ${selectedPeriod === 'HK2' ? 'text-white' : 'text-blue-600'}`} />
                Tổng hợp HK2 (17 tuần)
              </button>
              <button
                id="btn-mode-weekly"
                onClick={() => {
                  if (isMultiWeekPeriod) {
                    handlePeriodChange(String(selectedWeekNum));
                  } else {
                    setViewMode('WEEKLY_DETAIL');
                  }
                }}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${
                  viewMode === 'WEEKLY_DETAIL' && !isMultiWeekPeriod
                    ? 'bg-white text-slate-900 font-bold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-yellow-600" />
                Chi tiết từng tuần (Mẫu Excel)
              </button>
            </div>

            {/* Name format toggle */}
            {viewMode === 'WEEKLY_DETAIL' && (
              <button
                id="btn-toggle-shortname"
                onClick={() => setUseShortName(!useShortName)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-2xs"
                title="Chuyển đổi giữa Họ và tên đầy đủ và Tên gọi"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                <span>{useShortName ? 'Xem Họ và tên đầy đủ' : 'Đang hiện: Họ và tên đầy đủ'}</span>
              </button>
            )}
          </div>

          {/* Week Selector Controls */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              id="btn-prev-week"
              onClick={handlePrevWeek}
              disabled={selectedPeriod === 'FULL_YEAR'}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Tuần trước / Học kỳ trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 flex-1 sm:flex-none min-w-0">
              <span className="text-xs font-semibold text-slate-700 hidden sm:inline shrink-0">Chọn tuần / Học kỳ:</span>
              <select
                id="select-active-week"
                value={selectedPeriod}
                onChange={(e) => handlePeriodChange(e.target.value)}
                className="w-full sm:w-auto min-w-0 text-xs font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-yellow-400"
              >
                <optgroup label="Tổng quan toàn trường">
                  <option value="FULL_YEAR">★ Cả năm học 2026-2027 (Tuần 1 - Tuần 35)</option>
                  <option value="HK1">Học kỳ 1 (Tuần 1 - Tuần 18)</option>
                  <option value="HK2">Học kỳ 2 (Tuần 19 - Tuần 35)</option>
                </optgroup>
                <optgroup label="Từng tuần (Học kỳ 1: T1 - T18)">
                  {Array.from({ length: 18 }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={String(w)}>
                      Tuần {w} {w === currentWeek ? '(Hiện tại)' : ''}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Từng tuần (Học kỳ 2: T19 - T35)">
                  {Array.from({ length: 17 }, (_, i) => i + 19).map((w) => (
                    <option key={w} value={String(w)}>
                      Tuần {w} {w === currentWeek ? '(Hiện tại)' : ''}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <button
              id="btn-next-week"
              onClick={handleNextWeek}
              disabled={selectedPeriod === '35'}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Tuần sau / Học kỳ sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* Export & Print */}
            <div className="flex flex-wrap items-center gap-2 ml-0 sm:ml-2 border-l-0 sm:border-l border-slate-200 pl-0 sm:pl-2 w-full sm:w-auto">
              <button
                id="btn-export-excel"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition-all hover:scale-[1.02]"
                title="Xuất file Excel cao cấp chuẩn văn bản NĐ 30/2020/NĐ-CP: Có màu sắc trực quan, bảng thống kê KPI, định dạng sẵn trang in khổ ngang và 3 vị trí chữ ký"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Xuất Excel (Chuẩn in ấn & Báo cáo)
              </button>

              <button
                id="btn-print-report"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm transition-colors"
                title={
                  selectedDept !== 'ALL'
                    ? `In biểu mẫu PDF ký nhận cho ${availableDepartments.find((d) => d.id === selectedDept)?.name || 'tổ này'}`
                    : 'In trọn bộ biểu mẫu ký xác nhận theo từng tổ (mỗi tổ riêng 1 trang)'
                }
              >
                <Printer className="w-3.5 h-3.5 text-white" />
                {selectedDept !== 'ALL' ? 'In biểu mẫu tổ (PDF)' : 'In biểu mẫu ký (PDF)'}
              </button>
            </div>
          </div>
        </div>

        {/* Filter bar: Search, Dept, Status */}
        <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          {/* Search box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              id="input-search-teacher"
              type="text"
              placeholder="Tìm theo tên GV, môn, lớp..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-yellow-400"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Department filter */}
          <div>
            <select
              id="select-department-filter"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-yellow-400 bg-white"
            >
              <option value="ALL">Tất cả tổ chuyên môn</option>
              {availableDepartments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status filter */}
          <div>
            <select
              id="select-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-yellow-400 bg-white"
            >
              <option value="ALL">Tất cả tình trạng tiết</option>
              <option value="SURPLUS">Thừa tiết (+)</option>
              <option value="EXACT">Đủ định mức (0)</option>
              <option value="DEFICIT">Thiếu tiết (-)</option>
            </select>
          </div>

          {/* Info pill */}
          <div className="flex items-center justify-start md:justify-end text-[11px] text-slate-500 font-medium pr-1 sm:col-span-2 md:col-span-1">
            <span>
              Định mức từ T13 (TT 99): THPT <strong>{config.standardThptPeriods || 18}t</strong>, THCS <strong>{config.standardThcsPeriods || 20}t</strong> (T1–12 TT 05: 17t/19t • GVCN -4t, Tổ trưởng -3t, Tổ phó -1t, Con nhỏ -3t)
            </span>
          </div>

          {/* Helpful Department Selection Banner */}
          {selectedDept !== 'ALL' && (
            <div className="col-span-full bg-indigo-50/80 border border-indigo-200 rounded-lg px-3 py-1.5 text-xs text-indigo-950 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  Đang lọc: <strong>{availableDepartments.find((d) => d.id === selectedDept)?.name}</strong> ({filteredWorkloads.length} giáo viên)
                  • Tổ trưởng bấm <strong>"In biểu mẫu tổ (PDF)"</strong> để in phiếu ký xác nhận cho tổ mình.
                </span>
              </div>
              <button
                onClick={() => setSelectedDept('ALL')}
                className="text-xs text-indigo-700 hover:text-indigo-900 underline font-semibold cursor-pointer"
              >
                Xem toàn trường
              </button>
            </div>
          )}

          {/* Changed vs Unchanged Filter & Visual Legend (Active in Sandbox Draft View) */}
          {changedTeachersMap && changedTeachersStats && (
            <div className="col-span-full bg-gradient-to-r from-purple-50 via-indigo-50/70 to-slate-50 border border-purple-200/90 rounded-xl p-3 text-xs shadow-2xs space-y-2.5 mt-1">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* Visual Legend */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black text-purple-950 uppercase tracking-wide flex items-center gap-1.5 text-[11px]">
                    <Sparkles className="w-3.5 h-3.5 text-purple-700" />
                    Tô màu nhận diện phân công mới:
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-950 border border-emerald-300 font-bold text-xs shadow-2xs">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block animate-pulse"></span>
                    Tô xanh lá: Được bù tiết (+26t hoặc +52t)
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 border border-amber-300 font-bold text-xs shadow-2xs">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block"></span>
                    Tô vàng cam: Giảm tiết (Né Tin học / giảm tải)
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white text-slate-700 border border-slate-300 font-medium text-xs">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-300 inline-block"></span>
                    Màu trắng: Giữ nguyên phân công
                  </span>
                </div>

                {/* Quick Filter: All vs Changed vs Unchanged */}
                <div className="inline-flex flex-wrap max-w-full items-center gap-1 bg-white p-1 rounded-xl border border-purple-200 shadow-2xs self-start lg:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setChangeFilter('ALL')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      changeFilter === 'ALL'
                        ? 'bg-purple-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    Tất cả ({changedTeachersStats.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setChangeFilter('CHANGED')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      changeFilter === 'CHANGED'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-purple-700 hover:bg-purple-50 font-bold'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5 fill-current" />
                    <span>⚡ Có thay đổi ({changedTeachersStats.changed} GV)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChangeFilter('UNCHANGED')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      changeFilter === 'UNCHANGED'
                        ? 'bg-slate-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>✓ Giữ nguyên ({changedTeachersStats.unchanged} GV)</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* KPI Stats Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 print:hidden">
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">
            Số giáo viên ({getScopeLabel(levelScope)})
          </span>
          <div className="text-lg font-bold text-slate-900 mt-0.5">
            {stats.totalTeachers} <span className="text-xs font-normal text-slate-400">GV</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">
            Tiết thực dạy ({isMultiWeekPeriod || viewMode === 'MULTI_WEEK' ? (isFullYearView ? 'Cả năm (35 tuần)' : `Cả ${semesterName}`) : `Tuần ${selectedWeekNum}`})
          </span>
          <div className="text-lg font-bold text-blue-700 mt-0.5">
            {formatPeriodNumber(stats.totalTeachingPeriods)} <span className="text-xs font-normal text-slate-400">tiết</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">
            Quy đổi kiêm nhiệm ({isMultiWeekPeriod || viewMode === 'MULTI_WEEK' ? (isFullYearView ? 'Cả năm (35 tuần)' : `Cả ${semesterName}`) : `Tuần ${selectedWeekNum}`})
          </span>
          <div className="text-lg font-bold text-indigo-700 mt-0.5">
            {formatPeriodNumber(stats.totalReductionPeriods)} <span className="text-xs font-normal text-slate-400">tiết</span>
          </div>
          {stats.totalExamProctoringPeriods > 0 && (
            <div className="text-[10px] font-bold text-indigo-600 mt-0.5">
              +{formatPeriodNumber(stats.totalExamProctoringPeriods)}t coi KT, BDHSG & TN
            </div>
          )}
          {stats.totalExamDeductionPeriods > 0 && (
            <div className="text-[10px] font-bold text-rose-600 mt-0.5">
              -{formatPeriodNumber(stats.totalExamDeductionPeriods)}t trừ KT định kỳ
            </div>
          )}
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">
            Thừa tiết ({isMultiWeekPeriod || viewMode === 'MULTI_WEEK' ? (isFullYearView ? 'Cả năm > 0' : 'Cả kỳ > 0') : 'Lũy kế > 0'})
          </span>
          <div className="text-lg font-bold text-emerald-600 mt-0.5 flex items-center gap-1">
            {stats.surplusCount} <span className="text-xs font-normal text-slate-400">GV</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">
            Đủ định mức (= 0)
          </span>
          <div className="text-lg font-bold text-slate-700 mt-0.5">
            {stats.exactCount} <span className="text-xs font-normal text-slate-400">GV</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">
            Thiếu tiết ({isMultiWeekPeriod || viewMode === 'MULTI_WEEK' ? (isFullYearView ? 'Cả năm < 0' : 'Cả kỳ < 0') : 'Lũy kế < 0'})
          </span>
          <div className="text-lg font-bold text-amber-600 mt-0.5 flex items-center gap-1">
            {stats.deficitCount} <span className="text-xs font-normal text-slate-400">GV</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">Tổng tiết thừa Học kỳ 1</span>
          <div className="text-lg font-bold text-emerald-600 mt-0.5">
            {formatPeriodNumber(stats.hk1SurplusPeriods)} <span className="text-xs font-normal text-slate-400">tiết</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">Tổng tiết thừa cả năm</span>
          <div className="text-lg font-bold text-emerald-600 mt-0.5">
            {formatPeriodNumber(stats.yearSurplusPeriods)} <span className="text-xs font-normal text-slate-400">tiết</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">Tổng tiết thiếu Học kỳ 1</span>
          <div className="text-lg font-bold text-rose-600 mt-0.5">
            {formatPeriodNumber(stats.hk1DeficitPeriods)} <span className="text-xs font-normal text-slate-400">tiết</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">Tổng tiết thiếu cuối năm</span>
          <div className="text-lg font-bold text-rose-600 mt-0.5">
            {formatPeriodNumber(stats.yearDeficitPeriods)} <span className="text-xs font-normal text-slate-400">tiết</span>
          </div>
        </div>
      </div>

      {/* KHTN 8 & 9 Curriculum Schedule Note for THCS */}
      {(levelScope === 'THCS' || levelScope === 'ALL') && (
        <div className="space-y-2 print:hidden">
          <button
            type="button"
            onClick={() => setShowCurriculumNotes((isVisible) => !isVisible)}
            aria-expanded={showCurriculumNotes}
            aria-controls="curriculum-schedule-notes"
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <span>Xem ghi chú phân phối môn KHTN và Công nghệ</span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform ${showCurriculumNotes ? 'rotate-180' : ''}`}
            />
          </button>
          {showCurriculumNotes && (
          <div id="curriculum-schedule-notes" className="space-y-2">
          <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-3 flex items-start gap-2.5 text-xs text-indigo-950">
            <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <div className="font-semibold text-indigo-950 flex items-center gap-2">
                <span>Đặc thù môn Lịch sử cấp THPT (52 tiết/năm theo Khung GDPT 2018):</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-200 text-indigo-900">
                  Đã đồng bộ 52 tiết/năm
                </span>
              </div>
              <div className="text-[11px] text-indigo-900 leading-relaxed space-y-0.5">
                <p>
                  • <strong>Khối 10, 11 (52t/năm)</strong>: <strong>Học kỳ 1 học 1 tiết/tuần</strong> (18 tuần = 18 tiết); <strong>Học kỳ 2 học 2 tiết/tuần</strong> (17 tuần = 34 tiết). Tổng cả năm = <strong>52 tiết/lớp</strong>.
                  <br />
                  - <em>Phân công Khối 10</em>: Cô <strong>Nguyễn Thị Bé Trang</strong> (10CB1, 10CB4, 10CB5); Thầy <strong>Trịnh Văn Sơn</strong> (10CB2, 10CB3).
                  <br />
                  - <em>Phân công Khối 11</em>: Thầy <strong>Trần Văn Rỡ</strong> (11CB1, 11CB2, 11CB3, 11CB4).
                </p>
                <p>
                  • <strong>Khối 12 (52t/năm môn bắt buộc + 35t Cụm chuyên đề Lịch sử CĐ3)</strong>: Bố trí ngược lại: <strong>Học kỳ 1 học 2 tiết/tuần</strong> môn bắt buộc (18 tuần = 36 tiết) + 1 tiết CĐ3 Lịch sử (18 tuần = 18 tiết) = 3 tiết/tuần; <strong>Học kỳ 2 học 1 tiết/tuần</strong> môn bắt buộc (16 tuần = 16 tiết) + 1 tiết CĐ3 Lịch sử (17 tuần = 17 tiết) = 2 tiết/tuần. Tổng cả năm môn bắt buộc = <strong>52 tiết/lớp</strong>; Cụm chuyên đề = <strong>35 tiết/lớp</strong>.
                  <br />
                  - <em>Phân công Khối 12</em>: Thầy <strong>Trịnh Văn Sơn</strong> (12CB1, 12CB5); Cô <strong>Nguyễn Thị Bé Trang</strong> (12CB2, 12CB4); Thầy <strong>Trần Văn Rỡ</strong> (12CB3).
                </p>
              </div>
            </div>
          </div>

          <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3 flex items-start gap-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <div className="font-semibold text-emerald-950 flex items-center gap-2">
                <span>Đặc thù môn Khoa học tự nhiên (KHTN) Khối 8 & Khối 9:</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-200 text-emerald-900">
                  Đã đồng bộ 18 tuần
                </span>
              </div>
              <p className="text-[11px] text-emerald-800 leading-relaxed">
                Môn KHTN 8 (Lý 24t, Hóa 24t, Sinh 24t) và KHTN 9 (Lý 24t, Hóa 29t, Sinh 19t) được hệ thống tự động tính toán chính xác theo từng tuần và phân môn cụ thể cho từng giáo viên (Cô Phượng, Thầy Văn, Thầy Toàn, Cô Thắm, Cô Hậu, Cô Tài, Cô Giàu, Cô Nhung, Cô Ngân, Cô Hiếu, Cô Phương), đảm bảo tổng số tiết học kỳ 1 và số tiết thực dạy từng tuần khớp 100% với phân công chuyên môn.
              </p>
            </div>
          </div>

          <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-950">
            <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <div className="font-semibold text-amber-950 flex items-center gap-2">
                <span>Đặc thù môn Công nghệ (C.Nghệ) Khối 8 & Khối 9 (52 tiết/năm):</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-200 text-amber-900">
                  Đã đồng bộ 52 tiết/năm
                </span>
              </div>
              <div className="text-[11px] text-amber-900 leading-relaxed space-y-0.5">
                <p>
                  • <strong>Khối 8 (52t/năm - HK1: 26t, HK2: 26t)</strong>: Tuần 1–8 dạy 2 tiết/tuần; Tuần 9–18 dạy 1 tiết/tuần. Phân công: Thầy <strong>Trần Phi Hải</strong> (8A1–8A6, HK1: 156t), Thầy <strong>Phan Văn Tặt</strong> (8A7–8A10, HK1: 104t).
                </p>
                <p>
                  • <strong>Khối 9 (52t/năm - HK1: 18t, HK2: 34t)</strong>: Tuần 1–18 dạy 1 tiết/tuần. Phân công: Cô <strong>Trần Thị Cẩm</strong> (9A1–9A3, HK1: 54t), Cô <strong>Lê Kim Ngân</strong> (9A4–9A6, HK1: 54t), Cô <strong>Nguyễn Thị Ngọc Diễm</strong> (9A7–9A10, HK1: 72t).
                </p>
                <p>
                  • <strong>Quy định môn Hoạt động trải nghiệm, hướng nghiệp (HĐTNHN)</strong>:
                  <br />
                  - <em>Cấp THPT</em>: Tính <strong>2 tiết/lớp/tuần</strong> (hiển thị <em>'Hoạt động trải nghiệm, hướng nghiệp'</em>).
                  <br />
                  - <em>Cấp THCS</em>: Chia nhỏ chi tiết theo phân công chuyên môn: <strong>HĐTNHN (Chuyên đề)</strong> tính <strong>1 tiết/lớp/tuần</strong> và <strong>HĐTNHN (Quy mô lớp)</strong> tính <strong>1 tiết/lớp/tuần</strong> giúp kiểm tra, đối soát chính xác theo từng tuần.
                </p>
                <p>
                  • <strong>Lịch học TC Chính trị Thầy Thái Văn Tiến & Phân công dạy thay (từ Tuần 4)</strong>:
                  <br />
                  - <em>15 tuần Ở NHÀ</em> (HK1: Tuần 3, 4, 7, 8, 11, 12, 15, 16; HK2: Tuần 20, 22, 26, 27, 30, 31, 34): Thầy Tiến dạy đủ 4 lớp Sinh 8 (8A7–8A10) và 4 lớp HĐTNHN (8A7–8A10, 8 tiết/tuần).
                  <br />
                  - <em>20 tuần ĐI HỌC</em> (HK1: Tuần 1, 2, 5, 6, 9, 10, 13, 14, 17, 18; HK2: Tuần 19, 21, 23, 24, 25, 28, 29, 32, 33, 35): Cô <strong>Đinh Thị Giàu</strong> dạy thay 4 lớp Sinh 8; Thầy <strong>Phan Văn Tặt</strong> dạy thay 4 lớp HĐTNHN (8 tiết/tuần); Thầy <strong>Thái Văn Tiến</strong> được tính đủ tiết định mức tuần (19t T1–12 theo TT 05; 20t T13+ theo TT 99) cộng <strong>+1 tiết/tuần Phổ cập</strong> (đủ 35 tuần).
                </p>
                <p>
                  • <strong>Phân công môn GDTC (Thể dục) tại điểm Đốc Binh Kiều (tính từ Tuần 3 đến hết năm học)</strong>:
                  <br />
                  - <strong>Thầy Lê Văn Nguyên (Tổ trưởng)</strong>: Dạy <strong>7 lớp GDTC</strong> (7A1, 7A2, 7A3, 7A5, 8A1, 8A2, 8A3) = <strong>14 tiết/tuần</strong>; Giảm trừ kiêm nhiệm Tổ trưởng <strong>3 tiết</strong> &rarr; Tổng tính: <strong>17 tiết/tuần</strong>.
                  <br />
                  - <strong>Thầy Huỳnh Thanh Dân (GVCN 8A6)</strong>: Dạy <strong>7 lớp GDTC</strong> (8A4, 8A5, 8A6, 9A3, 9A4, 9A5, 9A6) = <strong>14 tiết/tuần</strong> + Dạy 1 tiết HĐTNHN (Quy mô lớp 8A6) = <strong>15 tiết thực dạy</strong>; Giảm trừ kiêm nhiệm GVCN <strong>4 tiết</strong> &rarr; Tổng tính: <strong>19 tiết/tuần</strong> (Đạt đúng 100% định mức 19 tiết THCS).
                </p>
              </div>
            </div>
          </div>
          </div>
          )}
        </div>
      )}

      {/* VIEW 1: WEEKLY DETAIL VIEW (EXCEL TEMPLATE) */}
      {viewMode === 'WEEKLY_DETAIL' && (
        <>
          {/* Screen Table Container (Hidden when Printing) */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden print:hidden">
            {/* Header title for Screen */}
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-yellow-400"></span>
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                  Bảng Số Tiết Thực Dạy • Tuần {selectedWeekNum} • {getScopeLabel(levelScope)}
                  {selectedDept !== 'ALL' && (
                    <span className="ml-2 normal-case font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded text-xs border border-indigo-100">
                      Tổ: {availableDepartments.find((d) => d.id === selectedDept)?.name}
                    </span>
                  )}
                </h2>
              </div>
              <div className="text-xs text-slate-500">
                Hiển thị {filteredWorkloads.length} giáo viên
              </div>
            </div>

            <div className="overflow-x-auto">
              {/* The Excel-style Table on Screen */}
              <table
                id="actual-teaching-hours-table"
                className="w-full border-collapse text-xs text-slate-800"
                style={{ minWidth: '960px' }}
              >
                <thead>
                  <tr className="bg-[#FFFF00] text-black font-bold border-b border-black">
                    <th
                      className="border border-black px-2 py-2 text-center"
                      style={{ width: '45px' }}
                    >
                      STT
                    </th>
                    <th
                      className="border border-black px-3 py-2 text-center"
                      style={{ width: '150px' }}
                    >
                      Họ và tên GV
                    </th>
                    <th
                      className="border border-black px-3 py-2 text-left"
                      style={{ width: '200px' }}
                    >
                      Lớp dạy
                    </th>
                    <th
                      className="border border-black px-3 py-2 text-left"
                      style={{ width: '250px' }}
                    >
                      Môn dạy
                    </th>
                    <th
                      className="border border-black px-3 py-2 text-center"
                      style={{ width: '75px' }}
                    >
                      Tiết dạy
                    </th>
                    <th
                      className="border border-black px-3 py-2 text-center"
                      style={{ width: '130px' }}
                    >
                      Kiêm nhiệm & Giảm trừ
                    </th>
                    <th
                      className="border border-black px-3 py-2 text-center"
                      style={{ width: '85px' }}
                    >
                      Tổng tiết
                    </th>
                    <th
                      className="border border-black px-3 py-2 text-center"
                      style={{ width: '135px' }}
                    >
                      Thừa/thiếu đến tuần {selectedWeekNum}
                    </th>
                    <th
                      className="border border-black px-2 py-2 text-center bg-amber-300"
                      style={{ width: '110px' }}
                    >
                      Ký xác nhận
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWorkloads.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="border border-slate-300 px-4 py-8 text-center text-slate-500"
                      >
                        Không tìm thấy giáo viên nào phù hợp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    filteredWorkloads.map((teacherWorkload, tIdx) => {
                      const rowCount =
                        teacherWorkload.rows.length > 0
                          ? teacherWorkload.rows.length
                          : 1;
                      const displayName = useShortName
                        ? teacherWorkload.callingName
                        : teacherWorkload.teacherName;

                      const cumBalance = teacherWorkload.cumulativeBalance;
                      const balanceColor =
                        cumBalance > 0
                          ? 'text-emerald-700 font-bold'
                          : cumBalance < 0
                          ? 'text-rose-700 font-bold'
                          : 'text-slate-700 font-bold';

                      const balanceDisplay =
                        cumBalance > 0 ? `+${cumBalance}` : `${cumBalance}`;

                      if (teacherWorkload.rows.length === 0) {
                        return (
                          <tr
                            key={teacherWorkload.teacherId}
                            className="hover:bg-amber-50/50 transition-colors"
                          >
                            <td className="border border-slate-300 px-2 py-2 text-center font-bold text-slate-700 bg-slate-50/40">
                              {tIdx + 1}
                            </td>
                            <td className="border border-slate-300 px-3 py-2 text-center font-bold text-slate-900 bg-slate-50/40">
                              {displayName}
                            </td>
                            <td className="border border-slate-300 px-3 py-2 text-slate-400 italic">
                              —
                            </td>
                            <td className="border border-slate-300 px-3 py-2 text-slate-400 italic">
                              —
                            </td>
                            <td className="border border-slate-300 px-3 py-2 text-center font-medium">
                              0
                            </td>
                            <td className="border border-slate-300 px-3 py-2 text-center">
                              {teacherWorkload.duties}
                            </td>
                            <td className="border border-slate-300 px-3 py-2 text-center font-bold text-slate-900">
                              {teacherWorkload.totalPeriods}
                            </td>
                            <td
                              className={`border border-slate-300 px-3 py-2 text-center ${balanceColor}`}
                            >
                              {balanceDisplay}
                            </td>
                            <td className="border border-slate-300 px-2 py-2 text-center align-middle bg-slate-50/20">
                              <span className="text-[10px] text-slate-300 italic">Ký tên</span>
                            </td>
                          </tr>
                        );
                      }

                      return teacherWorkload.rows.map((subRow, rIdx) => (
                        <tr
                          key={`${teacherWorkload.teacherId}_${rIdx}`}
                          className="hover:bg-amber-50/40 transition-colors"
                        >
                          {/* Column 1: STT (Rowspanned) */}
                          {rIdx === 0 && (
                            <td
                              rowSpan={rowCount}
                              className="border border-slate-300 px-2 py-2 text-center font-bold text-slate-700 bg-slate-50/40 align-middle"
                            >
                              {tIdx + 1}
                            </td>
                          )}

                          {/* Column 2: Tên GV (Rowspanned) */}
                          {rIdx === 0 && (
                            <td
                              rowSpan={rowCount}
                              className="border border-slate-300 px-3 py-2 text-center font-bold text-slate-900 bg-slate-50/40 align-middle"
                            >
                              <div className="font-bold text-sm text-slate-900 flex items-center justify-center gap-1.5 flex-wrap">
                                <span>{displayName}</span>
                                {changedTeachersMap && (
                                  changedTeachersMap.has(teacherWorkload.teacherId) ? (
                                    (changedTeachersMap.get(teacherWorkload.teacherId)!.deltaYear > 0) ? (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-emerald-600 text-white shadow-2xs">
                                        ⚡ +{changedTeachersMap.get(teacherWorkload.teacherId)!.deltaYear}t
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-600 text-white shadow-2xs">
                                        ⚡ {changedTeachersMap.get(teacherWorkload.teacherId)!.deltaYear}t
                                      </span>
                                    )
                                  ) : (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                      Giữ nguyên
                                    </span>
                                  )
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500 font-normal">
                                {teacherWorkload.departmentName}
                              </div>
                            </td>
                          )}

                          {/* Column 3: Lớp dạy */}
                          <td className="border border-slate-300 px-3 py-2 text-left font-medium text-slate-800">
                            {subRow.classes}
                          </td>

                          {/* Column 4: Môn dạy */}
                          <td className="border border-slate-300 px-3 py-2 text-left font-medium text-slate-900">
                            {subRow.subject}
                          </td>

                          {/* Column 5: Tiết dạy */}
                          <td className="border border-slate-300 px-3 py-2 text-center font-semibold text-slate-900">
                            {subRow.periods}
                          </td>

                          {/* Column 6: Kiêm nhiệm (Rowspanned) */}
                          {rIdx === 0 && (
                            <td
                              rowSpan={rowCount}
                              className="border border-slate-300 px-3 py-2 text-center text-slate-800 align-middle font-medium"
                            >
                              {teacherWorkload.duties !== '—' ? (
                                <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-semibold">
                                  {teacherWorkload.duties}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                              {teacherWorkload.reductionPeriods > 0 && (
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  (+{teacherWorkload.reductionPeriods} tiết QĐ)
                                </div>
                              )}
                            </td>
                          )}

                          {/* Column 7: Tổng tiết (Rowspanned) */}
                          {rIdx === 0 && (
                            <td
                              rowSpan={rowCount}
                              className="border border-slate-300 px-3 py-2 text-center font-bold text-base text-slate-900 align-middle bg-slate-50/20"
                            >
                              {teacherWorkload.totalPeriods}
                              <div className="text-[10px] text-slate-500 font-normal">
                                {teacherWorkload.teachingPeriods} dạy +{' '}
                                {teacherWorkload.reductionPeriods} KN
                              </div>
                            </td>
                          )}

                          {/* Column 8: Thừa/thiếu tiết đến tuần hiện tại (Rowspanned) */}
                          {rIdx === 0 && (
                            <td
                              rowSpan={rowCount}
                              className={`border border-slate-300 px-3 py-2 text-center align-middle ${balanceColor}`}
                            >
                              <div className="inline-flex items-center gap-1">
                                <span className="text-sm font-bold">
                                  {balanceDisplay}
                                </span>
                                {isAdmin && (
                                  <button
                                    onClick={() => {
                                      setAdjustModalTeacher(teacherWorkload);
                                      setAdjustInputVal(
                                        manualAdjustments[
                                          teacherWorkload.teacherId
                                        ] || 0
                                      );
                                    }}
                                    className="text-[10px] text-slate-400 hover:text-slate-700 underline print:hidden ml-1"
                                    title="Ghi nhận tiết bù / dạy thay"
                                  >
                                    [±]
                                  </button>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500 font-normal">
                                {cumBalance > 0
                                  ? 'Thừa tiết'
                                  : cumBalance < 0
                                  ? 'Thiếu tiết'
                                  : 'Đủ chuẩn'}
                              </div>
                            </td>
                          )}

                          {/* Column 9: Ký xác nhận (Rowspanned) */}
                          {rIdx === 0 && (
                            <td
                              rowSpan={rowCount}
                              className="border border-slate-300 px-2 py-2 text-center align-middle bg-slate-50/20"
                            >
                              <div className="flex flex-col items-center justify-center min-h-[44px] h-full">
                                <span className="text-[10px] text-slate-300 italic">Ký tên</span>
                              </div>
                            </td>
                          )}
                        </tr>
                      ));
                    })
                  )}
                </tbody>

                {/* Table Footer Total Row */}
                <tfoot>
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-400 text-slate-900">
                    <td className="border border-slate-300 px-2 py-2.5 text-center">
                      #
                    </td>
                    <td
                      colSpan={3}
                      className="border border-slate-300 px-3 py-2.5 text-left text-slate-700"
                    >
                      TỔNG CỘNG: {filteredWorkloads.length} giáo viên • Quy đổi kiêm nhiệm: {stats.totalReductionPeriods} tiết
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 text-center text-blue-800">
                      {stats.totalTeachingPeriods}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 text-center text-slate-600">
                      +{stats.totalReductionPeriods}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 text-center text-emerald-800 text-base">
                      {stats.totalConvertedPeriods}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 text-center text-slate-800">
                      {stats.surplusCount} thừa / {stats.deficitCount} thiếu
                    </td>
                    <td className="border border-slate-300 px-2 py-2.5 text-center text-slate-400 italic">
                      Xác nhận
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* On-screen preview of signature block matching print/export */}
            <div className="p-6 bg-slate-50/60 border-t border-slate-200 print:hidden">
              <div className="max-w-3xl ml-auto mr-4">
                <div className="grid grid-cols-2 text-center text-slate-800">
                  <div></div>
                  <div className="italic text-xs text-slate-600 mb-1.5 font-['Times_New_Roman',serif]">
                    {currentDateString}
                  </div>
                  <div>
                    <div className="font-bold text-xs uppercase tracking-wide text-slate-900 font-['Times_New_Roman',serif]">
                      TỔ TRƯỞNG CHUYÊN MÔN
                    </div>
                    <div className="text-[11px] text-slate-500 italic mb-12 font-['Times_New_Roman',serif]">
                      (Ký và ghi rõ họ tên)
                    </div>
                    <div className="font-bold text-xs text-slate-800 font-['Times_New_Roman',serif]">
                      {selectedDept !== 'ALL'
                        ? teachers.find((t) => t.departmentId === selectedDept && t.role === 'ToTruong')?.name || ''
                        : ''}
                    </div>
                  </div>
                  <div>
                    <div className="font-bold text-xs uppercase tracking-wide text-slate-900 font-['Times_New_Roman',serif]">
                      PHÓ HIỆU TRƯỞNG
                    </div>
                    <div className="text-[11px] text-slate-500 italic mb-12 font-['Times_New_Roman',serif]">
                      (Ký và ghi rõ họ tên)
                    </div>
                    <div className="font-bold text-xs text-slate-800 font-['Times_New_Roman',serif]">
                      Nguyễn Minh Trí
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* =========================================================================
              DEDICATED PRINT / PDF DOCUMENT (Visible ONLY when Printing / PDF Export)
              Strictly complies with Vietnamese Administrative Document Standards (Nghị định 30/2020/NĐ-CP)
              ========================================================================= */}
          <div className="hidden print:block font-['Times_New_Roman',Times,serif] text-black">
            {printDepartmentGroups.map((group, gIdx) => {
              const groupTeachingPeriods = group.workloads.reduce((s, w) => s + w.teachingPeriods, 0);
              const groupReductionPeriods = group.workloads.reduce((s, w) => s + w.reductionPeriods, 0);
              const groupConvertedPeriods = group.workloads.reduce((s, w) => s + w.totalPeriods, 0);
              const groupSurplus = group.workloads.filter((w) => w.cumulativeBalance > 0).length;
              const groupDeficit = group.workloads.filter((w) => w.cumulativeBalance < 0).length;

              return (
                <div
                  key={group.deptId}
                  className={`weekly-teaching-print-container p-0 m-0 ${gIdx > 0 ? 'print-page-break' : ''}`}
                >
                  {/* Administrative Header according to Nghị định 30/2020/NĐ-CP */}
                  <table className="w-full border-none mb-1 text-black" style={{ borderCollapse: 'collapse' }}>
                    <tbody>
                      <tr className="align-top">
                        <td className="w-1/2 text-center p-0 border-none" style={{ border: 'none' }}>
                          <div className="text-[10pt] uppercase tracking-normal" style={{ fontSize: '10pt' }}>
                            SỞ GIÁO DỤC VÀ ĐÀO TẠO ĐỒNG THÁP
                          </div>
                          <div className="text-[10pt] uppercase font-bold tracking-tight" style={{ fontSize: '10pt', fontWeight: 'bold' }}>
                            {config.schoolName || 'TRƯỜNG THCS VÀ THPT ĐỐC BINH KIỀU'}
                          </div>
                          <div className="text-[10pt] uppercase font-bold text-slate-900 mt-0.5" style={{ fontSize: '10pt', fontWeight: 'bold' }}>
                            TỔ CHUYÊN MÔN: {group.deptName.toUpperCase()}
                          </div>
                          <div className="w-32 mx-auto my-0.5 border-b border-black" style={{ width: '130px', margin: '3px auto', borderBottom: '1px solid black' }}></div>
                        </td>
                        <td className="w-1/2 text-center p-0 border-none" style={{ border: 'none' }}>
                          <div className="text-[10pt] uppercase font-bold" style={{ fontSize: '10pt', fontWeight: 'bold' }}>
                            CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                          </div>
                          <div className="text-[10pt] font-bold" style={{ fontSize: '10pt', fontWeight: 'bold' }}>
                            Độc lập - Tự do - Hạnh phúc
                          </div>
                          <div className="w-40 mx-auto my-0.5 border-b border-black" style={{ width: '160px', margin: '3px auto', borderBottom: '1.2px solid black' }}></div>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Document Title */}
                  <div className="text-center my-2">
                    <h1 className="text-[12.5pt] font-bold uppercase tracking-wide" style={{ fontSize: '12.5pt', fontWeight: 'bold' }}>
                      BẢNG THỐNG KÊ CHI TIẾT SỐ TIẾT THỰC DẠY HÀNG TUẦN
                    </h1>
                    <div className="text-[10pt] font-bold uppercase mt-0.5" style={{ fontSize: '10pt', fontWeight: 'bold' }}>
                      TUẦN {selectedWeekNum} • {config.semester || 'HỌC KỲ I'} • NĂM HỌC {config.academicYear || '2026 - 2027'}
                    </div>
                    <div className="text-[8.5pt] italic text-slate-700" style={{ fontSize: '8.5pt', fontStyle: 'italic' }}>
                      (Biểu mẫu kê khai, đối soát định mức và ký nhận số tiết giảng dạy hàng tuần của giáo viên)
                    </div>
                  </div>

                  {/* Data Table with Black Borders and Columns */}
                  <div className="weekly-teaching-print-table-wrapper">
                    <table className="weekly-teaching-print-table w-full">
                      <thead>
                        <tr className="bg-slate-100 font-bold border-b border-black">
                          <th style={{ width: '4%' }} className="text-center">STT</th>
                          <th style={{ width: '15%' }} className="text-center">Họ và tên GV</th>
                          <th style={{ width: '16%' }} className="text-center">Lớp dạy</th>
                          <th style={{ width: '18%' }} className="text-center">Môn dạy</th>
                          <th style={{ width: '6.5%' }} className="text-center">Tiết dạy</th>
                          <th style={{ width: '14%' }} className="text-center">Kiêm nhiệm & Giảm trừ</th>
                          <th style={{ width: '7.5%' }} className="text-center">Tổng tiết</th>
                          <th style={{ width: '9%' }} className="text-center">Thừa/thiếu đến tuần {selectedWeekNum}</th>
                          <th style={{ width: '10%' }} className="text-center">Ký xác nhận</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.workloads.map((teacherWorkload, tIdx) => {
                          const rowCount = teacherWorkload.rows.length > 0 ? teacherWorkload.rows.length : 1;
                          const displayName = teacherWorkload.teacherName;
                          const cumBalance = teacherWorkload.cumulativeBalance;
                          const balanceDisplay = cumBalance > 0 ? `+${cumBalance}` : `${cumBalance}`;

                          if (teacherWorkload.rows.length === 0) {
                            return (
                              <tr key={teacherWorkload.teacherId}>
                                <td className="text-center font-bold">{tIdx + 1}</td>
                                <td className="text-left font-bold pl-1">{displayName}</td>
                                <td className="text-center italic">—</td>
                                <td className="text-center italic">—</td>
                                <td className="text-center">0</td>
                                <td className="text-center">{teacherWorkload.duties}</td>
                                <td className="text-center font-bold">{teacherWorkload.totalPeriods}</td>
                                <td className="text-center font-bold">{balanceDisplay}</td>
                                <td className="text-center align-middle">
                                  <div className="h-10 min-h-[38px] flex items-end justify-center pb-1">
                                    <div className="w-14 border-b border-dotted border-black/40"></div>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          return teacherWorkload.rows.map((subRow, rIdx) => (
                            <tr key={`${teacherWorkload.teacherId}_${rIdx}`}>
                              {rIdx === 0 && (
                                <td rowSpan={rowCount} className="text-center font-bold">
                                  {tIdx + 1}
                                </td>
                              )}
                              {rIdx === 0 && (
                                <td rowSpan={rowCount} className="text-left font-bold pl-1">
                                  <div>{displayName}</div>
                                  {selectedDept === 'ALL' && (
                                    <div className="text-[7pt] font-normal text-slate-600">
                                      {teacherWorkload.departmentName}
                                    </div>
                                  )}
                                </td>
                              )}
                              <td className="text-left pl-1">{subRow.classes}</td>
                              <td className="text-left pl-1">{subRow.subject}</td>
                              <td className="text-center font-semibold">{subRow.periods}</td>
                              {rIdx === 0 && (
                                <td rowSpan={rowCount} className="text-center">
                                  <div>{teacherWorkload.duties}</div>
                                  {teacherWorkload.reductionPeriods > 0 && (
                                    <div className="text-[7pt] text-slate-600">
                                      (+{teacherWorkload.reductionPeriods}t QĐ)
                                    </div>
                                  )}
                                </td>
                              )}
                              {rIdx === 0 && (
                                <td rowSpan={rowCount} className="text-center font-bold">
                                  {teacherWorkload.totalPeriods}
                                </td>
                              )}
                              {rIdx === 0 && (
                                <td rowSpan={rowCount} className="text-center font-bold">
                                  {balanceDisplay}
                                </td>
                              )}
                              {rIdx === 0 && (
                                <td rowSpan={rowCount} className="text-center align-middle">
                                  <div className="h-10 min-h-[38px] flex items-end justify-center pb-1">
                                    <div className="w-14 border-b border-dotted border-black/40"></div>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ));
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 font-bold border-t border-black text-black">
                          <td colSpan={4} className="text-center">
                            TỔNG CỘNG ({group.workloads.length} giáo viên • {group.deptName})
                          </td>
                          <td className="text-center">{groupTeachingPeriods}</td>
                          <td className="text-center">+{groupReductionPeriods}t</td>
                          <td className="text-center">{groupConvertedPeriods}</td>
                          <td className="text-center text-[7.5pt]">
                            {groupSurplus} thừa / {groupDeficit} thiếu
                          </td>
                          <td className="text-center italic text-[7pt]">Xác nhận</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Formal Signature Block according to Nghị định 30/2020/NĐ-CP */}
                  <div className="mt-4 pt-2 text-black print-avoid-break">
                    <table className="w-full border-none text-center" style={{ borderCollapse: 'collapse' }}>
                      <tbody>
                        {/* Dòng ngày tháng năm tự động - Nằm bên phải phía trên PHÓ HIỆU TRƯỞNG */}
                        <tr>
                          <td className="w-1/2 p-0 border-none" style={{ border: 'none' }}></td>
                          <td className="w-1/2 p-0 border-none" style={{ border: 'none' }}>
                            <div className="italic text-[9pt] mb-1">
                              {currentDateString}
                            </div>
                          </td>
                        </tr>
                        {/* Dòng chức vụ: TỔ TRƯỞNG CHUYÊN MÔN và PHÓ HIỆU TRƯỞNG - Cùng 1 hàng ngang tuyệt đối */}
                        <tr>
                          <td className="w-1/2 p-0 border-none align-top" style={{ border: 'none' }}>
                            <div className="font-bold uppercase text-[9.5pt]">TỔ TRƯỞNG CHUYÊN MÔN</div>
                            <div className="italic text-[8.5pt] mb-12">(Ký và ghi rõ họ tên)</div>
                            <div className="font-bold text-[9.5pt]">{group.leaderName || ''}</div>
                          </td>
                          <td className="w-1/2 p-0 border-none align-top" style={{ border: 'none' }}>
                            <div className="font-bold uppercase text-[9.5pt]">PHÓ HIỆU TRƯỞNG</div>
                            <div className="italic text-[8.5pt] mb-12">(Ký và ghi rõ họ tên)</div>
                            <div className="font-bold text-[9.5pt]">Nguyễn Minh Trí</div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* VIEW 2: MULTI-WEEK MATRIX VIEW ("Tổng thể các tuần / Học kỳ") */}
      {viewMode === 'MULTI_WEEK' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                  Bảng Tổng Hợp Thừa / Thiếu Tiết Dạy • {isFullYearView ? 'CẢ NĂM HỌC 2026-2027' : semesterName.toUpperCase()} ({totalWeeks} Tuần: Tuần {startWeek} - {endWeek}) • {getScopeLabel(levelScope)}
                </h2>
                <div className="text-xs text-slate-500 mt-0.5">
                  Theo dõi số tiết thừa (+) hoặc thiếu (-) theo từng tuần và tổng quan phân công {isFullYearView ? 'cả năm học 2026-2027' : `cả ${semesterName.toLowerCase()}`}
                </div>
              </div>
            </div>

            {/* Cell Display Mode Toggle */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Hiển thị ô tuần:</span>
              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
                <button
                  id="btn-cell-balance"
                  onClick={() => setCellDisplayMode('BALANCE')}
                  className={`px-2.5 py-1 rounded-md transition-all font-semibold ${
                    cellDisplayMode === 'BALANCE'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Hiển thị độ thừa (+) hoặc thiếu (-) của từng tuần"
                >
                  ± Thừa/Thiếu tuần
                </button>
                <button
                  id="btn-cell-teaching"
                  onClick={() => setCellDisplayMode('TEACHING')}
                  className={`px-2.5 py-1 rounded-md transition-all font-semibold ${
                    cellDisplayMode === 'TEACHING'
                      ? 'bg-white text-blue-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Hiển thị số tiết thực dạy trong tuần"
                >
                  Tiết thực dạy
                </button>
                <button
                  id="btn-cell-total"
                  onClick={() => setCellDisplayMode('TOTAL')}
                  className={`px-2.5 py-1 rounded-md transition-all font-semibold ${
                    cellDisplayMode === 'TOTAL'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Hiển thị tổng tiết quy đổi (Dạy + Kiêm nhiệm)"
                >
                  Tổng tiết quy đổi
                </button>
              </div>
            </div>
          </div>

          {levelScope === 'THPT' && stats.totalExamProctoringPeriods === 0 && (
            <div className="px-4 py-2 bg-indigo-50/70 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950">
              <span>
                Lưu ý: Hiện có <strong>Coi KTGK1 (638.95 tiết)</strong> gồm 39 GV THCS (351.65t) và 28 GV THPT điểm chính (287.3t).
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLevelScope('THCS')}
                  className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer transition-colors"
                >
                  Xem Cấp THCS
                </button>
                <button
                  type="button"
                  onClick={() => setLevelScope('ALL')}
                  className="px-2.5 py-1 rounded-md bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold cursor-pointer transition-colors"
                >
                  Xem Toàn trường
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table
              id="multi-week-teaching-hours-table"
              className="w-full border-collapse text-xs text-slate-800"
              style={{ minWidth: isFullYearView ? '2280px' : '1340px' }}
            >
              <thead>
                <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                  <th className="border border-slate-300 px-2 py-2 text-center w-10 sticky left-0 z-20 bg-slate-100">
                    STT
                  </th>
                  <th className="border border-slate-300 px-3 py-2 text-left w-36 sticky left-10 z-20 bg-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]">
                    Giáo viên
                  </th>
                  <th className="border border-slate-300 px-3 py-2 text-left w-32">
                    Tổ chuyên môn
                  </th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-24">
                    Kiêm nhiệm
                  </th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-14" title="Định mức tiết/tuần">
                    ĐM/T
                  </th>

                  {/* Week Columns for the active semester / full year */}
                  {semesterWeeks.map((w) => (
                    <th
                      key={w}
                      className={`border border-slate-300 px-1 py-2 text-center w-11 text-[11px] ${
                        String(w) === selectedPeriod
                          ? 'bg-yellow-200 text-black font-extrabold'
                          : ''
                      } ${w === 18 && isFullYearView ? 'border-r-2 border-r-slate-400' : ''}`}
                      title={w <= 18 ? `Học kỳ 1 • Tuần ${w}` : `Học kỳ 2 • Tuần ${w}`}
                    >
                      T{w}
                    </th>
                  ))}

                  {/* Compact Exam Proctoring, Adjacent Periodic Deductions, BDHSG & TN Columns */}
                  {visibleExamColumns.map((col, cIdx) => {
                    const meta = EXAM_ROUND_META.find((m) => m.key === col.roundKey)!;
                    if (col.kind === 'deduction') {
                      return (
                        <th
                          key={col.id}
                          className="border border-slate-300 px-0.5 py-1.5 text-center w-12 bg-rose-700 text-[10px] leading-tight font-extrabold text-white"
                          title={`${meta.deductLabel}: Trừ tiết kiểm tra định kỳ theo lớp & phân môn dạy (gồm KHTN K6-9). ${isAdmin ? 'Admin có thể nhập sửa tay; xóa trống để khôi phục tự động.' : ''}`}
                        >
                          <div className="leading-tight">
                            Trừ
                            <br />
                            {meta.deductCompactTag}
                          </div>
                        </th>
                      );
                    }
                    const roundKey = col.roundKey;
                    const isBdhsg = roundKey === 'bdhsg';
                    const isTn = roundKey === 'tn';
                    return (
                      <th
                        key={col.id}
                        className={`border border-slate-300 px-0.5 py-1.5 text-center ${
                          isBdhsg
                            ? 'w-14 bg-teal-700'
                            : isTn
                            ? 'w-12 bg-amber-600'
                            : 'w-12 bg-indigo-700'
                        } text-[10px] leading-tight font-extrabold text-white ${
                          cIdx === 0 ? 'border-l-2 border-l-indigo-950' : ''
                        }`}
                        title={`${meta.fullLabel}${isAdmin ? ' (Quản trị viên có thể nhập/chỉnh sửa trực tiếp)' : ''}`}
                      >
                        {isBdhsg ? (
                          <div className="leading-tight">BDHSG</div>
                        ) : isTn ? (
                          <div className="leading-tight">TN</div>
                        ) : (
                          <div className="leading-tight">
                            Coi
                            <br />
                            {meta.compactTag}
                          </div>
                        )}
                      </th>
                    );
                  })}

                  <th className="border border-slate-300 px-2 py-2 text-center w-16 bg-blue-50 font-bold text-blue-900" title={`Tổng tiết dạy thực tế ${isFullYearView ? 'cả năm học' : 'cả học kỳ'}`}>
                    Tổng Dạy
                  </th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-16 bg-indigo-50 font-bold text-indigo-900" title={`Tổng tiết giảm trừ kiêm nhiệm ${isFullYearView ? 'cả năm học' : 'cả học kỳ'}`}>
                    Tổng KN
                  </th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-24 bg-emerald-50 font-bold text-emerald-900" title={`Tổng tiết quy đổi ${isFullYearView ? 'cả năm học' : 'cả học kỳ'} (Dạy + KN + Coi KT/BDHSG/TN - Trừ KT)`}>
                    Tổng QĐ
                  </th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-16 bg-slate-50" title={`Định mức tiết ${isFullYearView ? 'cả năm học' : 'cả học kỳ'}`}>
                    {isFullYearView ? 'ĐM Năm' : 'ĐM Kỳ'}
                  </th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-20 font-bold" title={`Lũy kế đến tuần ${selectedWeekNum}`}>
                    Lũy kế T{selectedWeekNum}
                  </th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-24 font-extrabold bg-amber-50 text-amber-950" title={`Tổng thừa hoặc thiếu của ${isFullYearView ? 'cả năm học' : 'cả ' + semesterName}`}>
                    Thừa/Thiếu {periodShortLabel}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredWorkloads.map((w, idx) => {
                  const cumBal = roundPeriods(w.cumulativeBalance);
                  const cumColor =
                    cumBal > 0
                      ? 'text-emerald-700 font-bold'
                      : cumBal < 0
                      ? 'text-rose-700 font-bold'
                      : 'text-slate-600';

                  const semBal = roundPeriods(w.semesterBalance);
                  const semColor =
                    semBal > 0
                      ? 'text-emerald-700'
                      : semBal < 0
                      ? 'text-rose-700'
                      : 'text-slate-600';

                  const examInRange = roundPeriods(w.examProctoring?.inRange || 0);
                  const deductInRange = roundPeriods(w.examDeductions?.inRange || 0);
                  const changeInfo = changedTeachersMap?.get(w.teacherId);
                  const isChanged = !!changeInfo;

                  let rowClasses = 'group hover:bg-slate-50/80 transition-colors';
                  if (isChanged) {
                    if (changeInfo.deltaYear > 0) {
                      rowClasses = 'group bg-emerald-50/70 hover:bg-emerald-100/70 transition-colors border-l-4 border-l-emerald-600';
                    } else if (changeInfo.deltaYear < 0) {
                      rowClasses = 'group bg-amber-50/70 hover:bg-amber-100/70 transition-colors border-l-4 border-l-amber-500';
                    } else {
                      rowClasses = 'group bg-purple-50/60 hover:bg-purple-100/70 transition-colors border-l-4 border-l-purple-600';
                    }
                  }

                  return (
                    <tr
                      key={w.teacherId}
                      className={rowClasses}
                    >
                      <td className={`border border-slate-300 px-2 py-1.5 text-center font-medium sticky left-0 z-10 ${
                        isChanged
                          ? changeInfo.deltaYear > 0
                            ? 'bg-emerald-100 text-emerald-950 font-black'
                            : 'bg-amber-100 text-amber-950 font-black'
                          : 'bg-white text-slate-500 group-hover:bg-slate-50'
                      }`}>
                        {idx + 1}
                      </td>
                      <td className={`border border-slate-300 px-3 py-1.5 font-bold sticky left-10 z-10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)] ${
                        isChanged
                          ? changeInfo.deltaYear > 0
                            ? 'bg-emerald-100/90 text-emerald-950'
                            : 'bg-amber-100/90 text-amber-950'
                          : 'bg-white text-slate-900 group-hover:bg-slate-50'
                      }`}>
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{w.teacherName}</span>
                            {isChanged ? (
                              changeInfo.deltaYear > 0 ? (
                                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-emerald-600 text-white shadow-2xs inline-flex items-center gap-0.5">
                                  ⚡ +{changeInfo.deltaYear}t
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-amber-600 text-white shadow-2xs inline-flex items-center gap-0.5">
                                  ⚡ {changeInfo.deltaYear}t
                                </span>
                              )
                            ) : changedTeachersMap ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                Giữ nguyên
                              </span>
                            ) : null}
                          </div>
                          {w.callingName && w.callingName !== w.teacherName && (
                            <span className="text-[10px] text-slate-500 font-normal">
                              ({w.callingName})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-slate-700">
                        {w.departmentName}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-800">
                        <span className="inline-block px-1.5 py-0.5 rounded text-[11px] bg-slate-100 text-slate-700">
                          {w.duties}
                        </span>
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-slate-700">
                        {w.standardPeriods}
                      </td>

                      {/* Week totals / balances */}
                      {semesterWeeks.map((wk) => {
                        const bal =
                          w.weeklyBalances?.[wk] ??
                          ((w.weeklyTotals?.[wk] ?? 0) - w.standardPeriods);
                        const teachingP = w.weeklyTeaching?.[wk] ?? 0;
                        const totalP = w.weeklyTotals?.[wk] ?? 0;
                        const isDraftAdjustedWeek = isChanged && wk >= 10;

                        return (
                          <td
                            key={wk}
                            className={`border border-slate-300 px-1 py-1 text-center text-[11px] ${
                              String(wk) === selectedPeriod
                                ? 'bg-yellow-100/70 font-bold'
                                : isDraftAdjustedWeek
                                ? changeInfo.deltaYear > 0
                                  ? 'bg-emerald-50/80 font-semibold'
                                  : 'bg-amber-50/80 font-semibold'
                                : ''
                            } ${wk === 18 && isFullYearView ? 'border-r-2 border-r-slate-400' : ''}`}
                            title={`Tuần ${wk}: Dạy ${teachingP}t + KN ${w.reductionPeriods}t = ${totalP}t (Định mức: ${w.standardPeriods}t) -> Thừa/thiếu: ${
                              bal > 0 ? `+${bal}` : bal
                            } tiết${isDraftAdjustedWeek ? ' (Phân công mới từ Tuần 10)' : ''}`}
                          >
                            <div className="flex flex-col items-center justify-center min-h-[30px]">
                              {cellDisplayMode === 'BALANCE' ? (
                                <>
                                  {bal > 0 ? (
                                    <span className="inline-block px-1.5 py-0.5 rounded font-bold text-[11px] text-emerald-800 bg-emerald-100/90">
                                      +{bal}
                                    </span>
                                  ) : bal < 0 ? (
                                    <span className="inline-block px-1.5 py-0.5 rounded font-bold text-[11px] text-rose-800 bg-rose-100/90">
                                      {bal}
                                    </span>
                                  ) : (
                                    <span className="inline-block px-1.5 py-0.5 rounded font-medium text-[11px] text-slate-500 bg-slate-100">
                                      0
                                    </span>
                                  )}
                                  <span className="text-[9px] text-slate-400 font-normal">
                                    {teachingP}t
                                  </span>
                                </>
                              ) : cellDisplayMode === 'TEACHING' ? (
                                <span className="font-semibold text-blue-800">
                                  {teachingP}
                                </span>
                              ) : (
                                <span className="font-semibold text-slate-800">
                                  {totalP}
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}

                      {/* Exam Proctoring, Adjacent Periodic Deductions, BDHSG & TN Cells */}
                      {visibleExamColumns.map((col, cIdx) => {
                        const meta = EXAM_ROUND_META.find((m) => m.key === col.roundKey)!;
                        if (col.kind === 'deduction') {
                          const rk = col.roundKey;
                          const dedVal = roundPeriods(w.examDeductions?.[rk] ?? 0);
                          const isManualDed = Boolean(w.examDeductions?.isManual?.[rk]);
                          const autoVal = roundPeriods(w.examDeductions?.auto?.[rk] ?? 0);
                          const detailStr = w.examDeductions?.details?.[rk] || '';
                          const tipText = `${meta.deductLabel} - ${w.teacherName}: ${dedVal > 0 ? `-${formatPeriodNumber(dedVal)}t` : '0t'}${detailStr ? ` (${detailStr})` : ''}${isManualDed ? ` [Sửa tay; tự động: -${formatPeriodNumber(autoVal)}t]` : ''}`;
                          return (
                            <td
                              key={col.id}
                              className={`border border-slate-300 px-0.5 py-1 text-center text-[11px] ${
                                dedVal > 0 ? 'bg-rose-50/70' : 'bg-rose-50/15'
                              }`}
                              title={tipText}
                            >
                              {isAdmin ? (
                                <MatrixDeductionCellInput
                                  value={dedVal}
                                  isManual={isManualDed}
                                  onCommit={(val) =>
                                    handleUpdateExamDeduction(w.teacherId, rk, val)
                                  }
                                  title={tipText}
                                />
                              ) : (
                                <span
                                  className={
                                    dedVal > 0
                                      ? 'font-bold text-rose-700'
                                      : 'text-slate-400'
                                  }
                                >
                                  {dedVal > 0 ? `-${formatPeriodNumber(dedVal)}` : '—'}
                                </span>
                              )}
                            </td>
                          );
                        }

                        const roundKey = col.roundKey;
                        const examVal = roundPeriods(w.examProctoring?.[roundKey] ?? 0);
                        const isBdhsg = roundKey === 'bdhsg';
                        const isTn = roundKey === 'tn';
                        return (
                          <td
                            key={col.id}
                            className={`border border-slate-300 px-0.5 py-1 text-center text-[11px] ${
                              cIdx === 0 ? 'border-l-2 border-l-indigo-300' : ''
                            } ${
                              examVal > 0
                                ? isBdhsg
                                  ? 'bg-teal-50/80'
                                  : isTn
                                  ? 'bg-amber-50/80'
                                  : 'bg-indigo-50/70'
                                : isBdhsg
                                ? 'bg-teal-50/15'
                                : isTn
                                ? 'bg-amber-50/15'
                                : 'bg-indigo-50/15'
                            }`}
                            title={`${meta.fullLabel} - ${w.teacherName}: ${formatPeriodNumber(examVal)} tiết`}
                          >
                            {isAdmin ? (
                              <MatrixProctoringCellInput
                                value={examVal}
                                onCommit={(val) =>
                                  handleUpdateExamProctoring(w.teacherId, roundKey, val)
                                }
                                title={`${meta.fullLabel} (${w.teacherName})`}
                              />
                            ) : (
                              <span
                                className={
                                  examVal > 0
                                    ? isBdhsg
                                      ? 'font-bold text-teal-800'
                                      : isTn
                                      ? 'font-bold text-amber-800'
                                      : 'font-bold text-indigo-800'
                                    : 'text-slate-400'
                                }
                              >
                                {examVal > 0 ? formatPeriodNumber(examVal) : '—'}
                              </span>
                            )}
                          </td>
                        );
                      })}

                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-blue-900 bg-blue-50/40">
                        {formatPeriodNumber(w.semesterTotalTeaching)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-medium text-indigo-900 bg-indigo-50/40">
                        {formatPeriodNumber(w.semesterReductionPeriods ?? w.reductionPeriods * totalWeeks)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-emerald-900 bg-emerald-50/40">
                        <div>{formatPeriodNumber(w.semesterTotalPeriods)}</div>
                        {(examInRange > 0 || deductInRange > 0) && (() => {
                          const bdhsgInRange = visibleExamRounds.includes('bdhsg')
                            ? roundPeriods(w.examProctoring?.bdhsg || 0)
                            : 0;
                          const tnInRange = visibleExamRounds.includes('tn')
                            ? roundPeriods(w.examProctoring?.tn || 0)
                            : 0;
                          const examOnlyInRange = roundPeriods(examInRange - bdhsgInRange - tnInRange);
                          const posParts: string[] = [];
                          if (examOnlyInRange > 0) posParts.push(`+${formatPeriodNumber(examOnlyInRange)}t coi KT`);
                          if (bdhsgInRange > 0) posParts.push(`+${formatPeriodNumber(bdhsgInRange)}t BDHSG`);
                          if (tnInRange > 0) posParts.push(`+${formatPeriodNumber(tnInRange)}t TN`);
                          return (
                            <div className="text-[9px] font-bold leading-tight">
                              {posParts.length > 0 && (
                                <span className="text-indigo-700 block">({posParts.join(', ')})</span>
                              )}
                              {deductInRange > 0 && (
                                <span className="text-rose-700 block">(-{formatPeriodNumber(deductInRange)}t trừ KT)</span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-600 bg-slate-50/40">
                        <span className="font-semibold">{formatPeriodNumber(w.semesterRequiredPeriods)}</span>
                        <div className="text-[10px] text-slate-400">
                          {w.semesterRequiredPeriods === w.standardPeriods * totalWeeks
                            ? `(${w.standardPeriods}t × ${totalWeeks}T)`
                            : '(ĐM TT05 + TT99)'}
                        </div>
                      </td>
                      <td
                        className={`border border-slate-300 px-2 py-1.5 text-center ${cumColor}`}
                      >
                        {cumBal > 0 ? `+${formatPeriodNumber(cumBal)}` : formatPeriodNumber(cumBal)}
                      </td>
                      <td className={`border border-slate-300 px-2 py-1.5 text-center ${
                        isChanged
                          ? changeInfo.deltaYear > 0
                            ? 'bg-emerald-100/70'
                            : 'bg-amber-100/70'
                          : 'bg-slate-50/60'
                      }`}>
                        <div className={`text-sm font-extrabold ${semColor}`}>
                          {semBal > 0 ? `+${formatPeriodNumber(semBal)}` : formatPeriodNumber(semBal)}
                        </div>
                        {isChanged ? (
                          <div className="text-[10px] font-bold mt-0.5">
                            <span className={changeInfo.deltaYear > 0 ? 'text-emerald-800' : 'text-amber-900'}>
                              (Gốc: {changeInfo.oldYearBalance !== undefined ? (changeInfo.oldYearBalance > 0 ? `+${changeInfo.oldYearBalance}` : changeInfo.oldYearBalance) : '—'}t | {changeInfo.deltaYear > 0 ? `+${changeInfo.deltaYear}t` : `${changeInfo.deltaYear}t`})
                            </span>
                          </div>
                        ) : (
                          <div className="text-[10px] font-medium text-slate-500">
                            {semBal > 0
                              ? (isFullYearView ? 'Thừa cả năm' : 'Thừa tiết')
                              : semBal < 0
                              ? (isFullYearView ? 'Thiếu cả năm' : 'Thiếu tiết')
                              : 'Đủ chuẩn'}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {/* Multi-week table footer summary */}
              <tfoot>
                <tr className="bg-slate-100 font-bold border-t-2 border-slate-400 text-slate-900">
                  <td className="border border-slate-300 px-2 py-2 text-center sticky left-0 z-10 bg-slate-100">
                    ∑
                  </td>
                  <td
                    colSpan={4}
                    className="border border-slate-300 px-3 py-2 text-left text-slate-700 sticky left-10 z-10 bg-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]"
                  >
                    TỔNG CỘNG ({filteredWorkloads.length} giáo viên)
                  </td>

                  {/* Week column sums */}
                  {semesterWeeks.map((wk) => {
                    const totalTeachingThisWeek = filteredWorkloads.reduce(
                      (sum, w) => sum + (w.weeklyTeaching?.[wk] ?? 0),
                      0
                    );
                    const totalBalanceThisWeek = filteredWorkloads.reduce(
                      (sum, w) =>
                        sum +
                        (w.weeklyBalances?.[wk] ??
                          ((w.weeklyTotals?.[wk] ?? 0) - w.standardPeriods)),
                      0
                    );

                    return (
                      <td
                        key={wk}
                        className={`border border-slate-300 px-1 py-1.5 text-center text-[11px] ${
                          wk === 18 && isFullYearView ? 'border-r-2 border-r-slate-400' : ''
                        }`}
                      >
                        {cellDisplayMode === 'BALANCE' ? (
                          <span
                            className={`font-bold ${
                              totalBalanceThisWeek > 0
                                ? 'text-emerald-700'
                                : totalBalanceThisWeek < 0
                                ? 'text-rose-700'
                                : 'text-slate-600'
                            }`}
                          >
                            {totalBalanceThisWeek > 0
                              ? `+${totalBalanceThisWeek}`
                              : totalBalanceThisWeek}
                          </span>
                        ) : (
                          <span className="font-bold text-blue-900">
                            {totalTeachingThisWeek}
                          </span>
                        )}
                      </td>
                    );
                  })}

                  {/* Exam Proctoring, Deduction, BDHSG & TN column sums */}
                  {visibleExamColumns.map((col, cIdx) => {
                    if (col.kind === 'deduction') {
                      const totalDeductRound = roundPeriods(
                        filteredWorkloads.reduce(
                          (sum, w) => sum + (w.examDeductions?.[col.roundKey] ?? 0),
                          0
                        )
                      );
                      return (
                        <td
                          key={col.id}
                          className="border border-slate-300 px-0.5 py-1.5 text-center text-[11px] font-black text-rose-800 bg-rose-100/70"
                        >
                          {totalDeductRound > 0 ? `-${formatPeriodNumber(totalDeductRound)}` : '0'}
                        </td>
                      );
                    }
                    const roundKey = col.roundKey;
                    const totalExamRound = roundPeriods(
                      filteredWorkloads.reduce(
                        (sum, w) => sum + (w.examProctoring?.[roundKey] ?? 0),
                        0
                      )
                    );
                    const isBdhsg = roundKey === 'bdhsg';
                    const isTn = roundKey === 'tn';
                    return (
                      <td
                        key={col.id}
                        className={`border border-slate-300 px-0.5 py-1.5 text-center text-[11px] font-black ${
                          isBdhsg
                            ? 'text-teal-900 bg-teal-100/70'
                            : isTn
                            ? 'text-amber-900 bg-amber-100/70'
                            : 'text-indigo-900 bg-indigo-100/70'
                        } ${
                          cIdx === 0 ? 'border-l-2 border-l-indigo-300' : ''
                        }`}
                      >
                        {formatPeriodNumber(totalExamRound)}
                      </td>
                    );
                  })}

                  <td className="border border-slate-300 px-2 py-2 text-center font-bold text-blue-900 bg-blue-100/50">
                    {formatPeriodNumber(
                      filteredWorkloads.reduce((sum, w) => sum + w.semesterTotalTeaching, 0)
                    )}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-bold text-indigo-900 bg-indigo-100/50">
                    {formatPeriodNumber(
                      filteredWorkloads.reduce((sum, w) => sum + (w.semesterReductionPeriods ?? w.reductionPeriods * totalWeeks), 0)
                    )}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-bold text-emerald-900 bg-emerald-100/50">
                    {formatPeriodNumber(
                      filteredWorkloads.reduce((sum, w) => sum + w.semesterTotalPeriods, 0)
                    )}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-bold text-slate-700 bg-slate-100">
                    {formatPeriodNumber(
                      filteredWorkloads.reduce((sum, w) => sum + w.semesterRequiredPeriods, 0)
                    )}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-bold text-slate-800">
                    {stats.surplusCount} thừa / {stats.deficitCount} thiếu
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-extrabold bg-amber-100/60 text-slate-900">
                    {(() => {
                      const netSem = roundPeriods(
                        filteredWorkloads.reduce((sum, w) => sum + w.semesterBalance, 0)
                      );
                      return netSem > 0 ? `+${formatPeriodNumber(netSem)}` : formatPeriodNumber(netSem);
                    })()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Manual Adjustment / Compensation Modal */}
      {adjustModalTeacher && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                Ghi nhận tiết bù / dạy thay
              </h3>
              <button
                onClick={() => setAdjustModalTeacher(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 mb-4">
              Điều chỉnh số tiết chênh lệch lũy kế cho giáo viên{' '}
              <strong className="text-slate-900">
                {adjustModalTeacher.teacherName}
              </strong>{' '}
              ({adjustModalTeacher.callingName}) do dạy thay, bồi dưỡng học sinh
              giỏi hoặc bù tiết.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số tiết điều chỉnh (+ hoặc -):
                </label>
                <input
                  type="number"
                  value={adjustInputVal}
                  onChange={(e) => setAdjustInputVal(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-yellow-400"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Ví dụ: nhập +2 để cộng 2 tiết thừa, nhập -1 để trừ 1 tiết.
                </span>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                onClick={() => setAdjustModalTeacher(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                Hủy
              </button>
              <button
                onClick={() =>
                  handleSaveAdjustment(
                    adjustModalTeacher.teacherId,
                    adjustInputVal
                  )
                }
                className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-500 text-slate-900 text-xs font-bold shadow-sm transition-colors"
              >
                Lưu điều chỉnh
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

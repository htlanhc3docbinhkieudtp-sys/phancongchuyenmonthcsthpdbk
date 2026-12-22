import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  FileQuestion,
  ShieldCheck,
  Download,
  Printer,
  Sparkles,
  RotateCcw,
  Search,
  CheckCircle2,
  AlertCircle,
  Users,
  BookOpen,
  Calendar,
  X,
  Check,
  Star,
  Info,
  Clock,
  CloudCheck,
  CloudUpload,
  CloudOff,
  RefreshCw,
  MonitorCloud,
  FileSpreadsheet,
  ClipboardCheck,
  FileCheck,
  Settings2,
  ChevronDown,
  Mail,
  FileText,
  ArrowUpDown,
} from 'lucide-react';
import {
  Department,
  ClassGroup,
  Subject,
  Teacher,
  Assignment,
  TimetableSlot,
  SchoolConfig,
  SchoolTimetable
} from '../types';
import { initialDepartments } from '../data/initialData';
import {
  FocusedExamSubjectItem,
  YearExamProposalMap,
  YearExamProposalRecord,
  ExamPeriodKey,
  EXAM_PERIOD_LIST,
  EXAM_PERIOD_CONFIGS,
  buildFocusedExamItems,
  loadYearExamProposals,
  saveYearExamProposals,
  sanitizeYearExamProposalsMap,
  generateAutoExamProposalsForPeriod,
  exportYearExamProposalsToExcel,
  subscribeYearExamProposals,
  saveYearExamProposalsToCloud
} from '../utils/examProposerHelper';
import {
  exportExamInvigilationExcelByPeriod,
  exportExamMakerExcelByPeriod,
  exportFullExamDossierExcelByPeriod,
  getDefaultAdminOptionsForPeriod,
  AdministrativeExportOptions
} from '../utils/examAdministrativeExportHelper';
import {
  buildDecisionMemberSummary,
  exportExamDecisionDocxByPeriod,
} from '../utils/examDecisionDocxExportHelper';
import {
  InvigilationSourceMode,
  buildInvigilationDecisionSummary,
  exportInvigilationDecisionDocxByPeriod,
  getDefaultInvigilationWorkingTime,
} from '../utils/examInvigilationDecisionDocxExportHelper';
import { MidTermPlanModal } from './MidTermPlanModal';
import { TeacherEmailNotificationModal } from './TeacherEmailNotificationModal';
import { ExamInvigilationView } from './ExamInvigilationView';
import { Ck1InvigilationScheduleView } from './Ck1InvigilationScheduleView';
import {
  ExamProctoringPeriodsMap,
  loadExamProctoringPeriods,
  saveExamProctoringPeriodsToCloud,
} from '../utils/examProctoringPeriodsHelper';

interface ExamProposerViewProps {
  config: SchoolConfig;
  classes: ClassGroup[];
  subjects: Subject[];
  teachers: Teacher[];
  departments?: Department[];
  assignments: Assignment[];
  timetable?: SchoolTimetable;
  weeklyTimetables?: Record<number, SchoolTimetable>;
  currentWeek?: number;
  onUpdateTeacherEmail?: (teacherId: string, email: string) => void;
  onShowToast?: (msg: string) => void;
  proctoringPeriods?: ExamProctoringPeriodsMap;
  onUpdateProctoringPeriods?: (next: ExamProctoringPeriodsMap, toastMsg?: string) => void;
}

export const ExamProposerView: React.FC<ExamProposerViewProps> = ({
  config,
  classes,
  subjects,
  teachers,
  departments = initialDepartments,
  assignments,
  timetable,
  weeklyTimetables,
  currentWeek = 7,
  onUpdateTeacherEmail,
  onShowToast,
  proctoringPeriods,
  onUpdateProctoringPeriods,
}) => {
  const academicYear = config.academicYear || '2026 - 2027';
  const [localProctoring, setLocalProctoring] = useState<ExamProctoringPeriodsMap>(() =>
    loadExamProctoringPeriods(academicYear)
  );
  const effectiveProctoring = proctoringPeriods ?? localProctoring;
  const handleUpdateProctoring = (nextMap: ExamProctoringPeriodsMap, toastMsg?: string) => {
    if (onUpdateProctoringPeriods) {
      onUpdateProctoringPeriods(nextMap, toastMsg);
    } else {
      setLocalProctoring(nextMap);
      saveExamProctoringPeriodsToCloud(academicYear, nextMap, 'Ban Giám hiệu');
      if (toastMsg) onShowToast?.(toastMsg);
    }
  };

  // Load latest slots from current week or timetable
  const activeSlots = useMemo(() => {
    if (weeklyTimetables && weeklyTimetables[currentWeek]?.slots?.length) {
      return weeklyTimetables[currentWeek].slots;
    }
    if (weeklyTimetables && weeklyTimetables[7]?.slots?.length) {
      return weeklyTimetables[7].slots;
    }
    if (timetable?.slots?.length) {
      return timetable.slots;
    }
    return [];
  }, [weeklyTimetables, currentWeek, timetable]);

  // Build focused exam items with teacher stats and subject-specific teacher lists
  const allExamItems = useMemo(() => {
    return buildFocusedExamItems(classes, subjects, teachers, assignments, activeSlots);
  }, [classes, subjects, teachers, assignments, activeSlots]);

  // Proposals state across the 4 periods for the full school year (initialized from local cache)
  const [proposals, setProposals] = useState<YearExamProposalMap>(() => {
    return loadYearExamProposals(academicYear);
  });

  // Active exam period selector ('gk1' | 'ck1' | 'gk2' | 'ck2')
  // Automatically focuses Cuối HK1 when in late HK1 (week >= 11) or when GK1 is already completed and CK1 is pending
  const [activePeriod, setActivePeriod] = useState<ExamPeriodKey>(() => {
    if (currentWeek >= 28) return 'ck2';
    if (currentWeek >= 19) return 'gk2';
    if (currentWeek >= 11) return 'ck1';
    const initialMap = loadYearExamProposals(academicYear);
    const entries = Object.values(initialMap);
    const gk1Done = entries.filter(r => r.gk1TeacherId && r.gk1TeacherName).length;
    const ck1Done = entries.filter(r => r.ck1TeacherId && r.ck1TeacherName).length;
    if (gk1Done >= 40 && ck1Done < gk1Done) return 'ck1';
    return 'gk1';
  });

  const activePeriodMeta = EXAM_PERIOD_CONFIGS[activePeriod];

  // Cloud Synchronization state
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'synced' | 'syncing' | 'offline' | 'error'>('syncing');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [lastSyncedBy, setLastSyncedBy] = useState<string>('Quản trị viên');
  const lastLocalWriteAtRef = useRef<number>(0);

  // Real-time listener: syncs across all devices & computers instantly
  useEffect(() => {
    setCloudSyncStatus('syncing');
    const unsubscribe = subscribeYearExamProposals(
      academicYear,
      (cloudProposals, updatedAt, updatedBy) => {
        const hasCloudKeys = Object.keys(cloudProposals).length > 0;
        const msSinceLocalWrite = Date.now() - lastLocalWriteAtRef.current;

        // Protect optimistic local edits from stale snapshot echoes during active write
        if (msSinceLocalWrite < 3500 && updatedAt && updatedAt < lastLocalWriteAtRef.current) {
          return;
        }

        if (hasCloudKeys) {
          setProposals(cloudProposals);
          saveYearExamProposals(academicYear, cloudProposals); // Keep local cache in sync
          setCloudSyncStatus('synced');
          setLastSyncedAt(updatedAt || Date.now());
          if (updatedBy) setLastSyncedBy(updatedBy);
        } else {
          // If cloud has no record yet, check if current computer has existing local selections
          const localCache = loadYearExamProposals(academicYear);
          if (Object.keys(localCache).length > 0) {
            setProposals(localCache);
            // Automatically push local selections up to Firestore so other computers receive them immediately
            saveYearExamProposalsToCloud(academicYear, localCache, 'Quản trị viên (Đồng bộ ban đầu)').then((success) => {
              setCloudSyncStatus(success ? 'synced' : 'offline');
              if (success) setLastSyncedAt(Date.now());
            });
          } else {
            setCloudSyncStatus('synced');
          }
        }
      },
      (err) => {
        console.warn('Realtime sync subscription warning, running in offline/cached mode:', err);
        setCloudSyncStatus('offline');
      }
    );

    return () => {
      unsubscribe();
    };
  }, [academicYear]);

  // Filters state
  const [levelFilter, setLevelFilter] = useState<'ALL' | 'THCS' | 'THPT'>('ALL');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ASSIGNED' | 'UNASSIGNED'>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [activeModule, setActiveModule] = useState<'PROPOSAL' | 'PERIOD_AUDIT' | 'CK1_SCHEDULE'>('PROPOSAL');

  // Fast lookups
  const teacherMap = useMemo(() => new Map(teachers.map(t => [t.id, t])), [teachers]);
  const examItemMap = useMemo(() => new Map(allExamItems.map(i => [i.id, i])), [allExamItems]);

  // Update proposal handler for any period (gk1, ck1, gk2, ck2)
  const handleUpdatePeriodTeacher = (itemId: string, periodKey: ExamPeriodKey, teacherId: string) => {
    const itemMeta = examItemMap.get(itemId);
    const tch = teacherId ? teacherMap.get(teacherId) : undefined;
    const teacherName = tch?.name || '';
    const periodLabel = EXAM_PERIOD_CONFIGS[periodKey].label;

    lastLocalWriteAtRef.current = Date.now();
    setCloudSyncStatus('syncing');

    setProposals(prev => {
      const existing: YearExamProposalRecord = prev[itemId] || {
        durationMinutes: itemMeta?.defaultDuration || 45,
        examFormat: itemMeta?.defaultFormat || 'Trắc nghiệm + Tự luận',
      };

      const updated: YearExamProposalRecord = {
        ...existing,
        updatedAt: Date.now(),
      };

      if (teacherId && teacherName) {
        updated[`${periodKey}TeacherId`] = teacherId;
        updated[`${periodKey}TeacherName`] = teacherName;
      } else {
        delete updated[`${periodKey}TeacherId`];
        delete updated[`${periodKey}TeacherName`];
      }

      const next = sanitizeYearExamProposalsMap({ ...prev, [itemId]: updated });

      // 1. Instant local persistence
      saveYearExamProposals(academicYear, next);

      // 2. Realtime cloud persistence to Firestore (syncs to other computers)
      saveYearExamProposalsToCloud(academicYear, next, 'Quản trị viên').then((ok) => {
        setCloudSyncStatus(ok ? 'synced' : 'offline');
        if (ok) {
          setLastSyncedAt(Date.now());
        } else {
          onShowToast?.('⚠️ Đã lưu trên máy. Không thể đồng bộ đám mây lúc này.');
        }
      });

      return next;
    });

    if (teacherId && teacherName) {
      onShowToast?.(
        `Đã lưu ${periodLabel}: ${itemMeta ? `${itemMeta.subjectName} (${itemMeta.gradeLabel})` : itemId} — ${teacherName}`
      );
    } else {
      onShowToast?.(
        `Đã bỏ chọn người ra đề ${periodLabel}${itemMeta ? `: ${itemMeta.subjectName} (${itemMeta.gradeLabel})` : ''}`
      );
    }
  };

  const handleUpdateField = (itemId: string, field: 'durationMinutes' | 'examFormat' | 'notes', value: any) => {
    const itemMeta = examItemMap.get(itemId);
    lastLocalWriteAtRef.current = Date.now();
    setCloudSyncStatus('syncing');
    setProposals(prev => {
      const existing: YearExamProposalRecord = prev[itemId] || {
        durationMinutes: itemMeta?.defaultDuration || 45,
        examFormat: itemMeta?.defaultFormat || 'Trắc nghiệm + Tự luận',
      };

      const updated: YearExamProposalRecord = {
        ...existing,
        updatedAt: Date.now(),
      };

      if (field === 'notes' && !value) {
        delete updated.notes;
      } else {
        (updated as any)[field] = value;
      }

      const next = sanitizeYearExamProposalsMap({ ...prev, [itemId]: updated });
      saveYearExamProposals(academicYear, next);
      saveYearExamProposalsToCloud(academicYear, next, 'Quản trị viên').then((ok) => {
        setCloudSyncStatus(ok ? 'synced' : 'offline');
        if (ok) setLastSyncedAt(Date.now());
      });
      return next;
    });
  };

  // Auto-propose action for the active period (fills unassigned slots without overwriting manual picks unless requested)
  const handleAutoProposeActivePeriod = () => {
    const unassignedCount = allExamItems.filter(item => {
      const prop = proposals[item.id];
      return !(prop?.[`${activePeriod}TeacherId`] && prop?.[`${activePeriod}TeacherName`]);
    }).length;

    let overwrite = false;
    if (unassignedCount === 0) {
      const confirmed = window.confirm(
        `Đợt ${activePeriodMeta.label} đã phân công đủ 100% môn-khối. Bạn có muốn hệ thống gợi ý lại toàn bộ cho đợt ${activePeriodMeta.label} không?`
      );
      if (!confirmed) return;
      overwrite = true;
    }

    lastLocalWriteAtRef.current = Date.now();
    setCloudSyncStatus('syncing');
    setProposals(prev => {
      const merged = generateAutoExamProposalsForPeriod(allExamItems, activePeriod, prev, overwrite);
      saveYearExamProposals(academicYear, merged);
      saveYearExamProposalsToCloud(academicYear, merged, `Quản trị viên (Gợi ý ${activePeriodMeta.label})`).then((ok) => {
        setCloudSyncStatus(ok ? 'synced' : 'offline');
        if (ok) setLastSyncedAt(Date.now());
      });
      return merged;
    });

    onShowToast?.(
      overwrite
        ? `Đã đề xuất lại toàn bộ đợt ${activePeriodMeta.label} và lưu đồng bộ!`
        : `Đã tự động điền ${unassignedCount} môn-khối còn trống cho đợt ${activePeriodMeta.label} và lưu đồng bộ!`
    );
  };

  // Reset proposals
  const handleResetProposals = () => {
    if (window.confirm('Bạn có chắc chắn muốn xóa toàn bộ danh sách đề xuất người ra đề trên máy chủ đám mây của năm học này?')) {
      lastLocalWriteAtRef.current = Date.now();
      setCloudSyncStatus('syncing');
      setProposals({});
      saveYearExamProposals(academicYear, {});
      saveYearExamProposalsToCloud(academicYear, {}, 'Quản trị viên (Đặt lại)').then((ok) => {
        setCloudSyncStatus(ok ? 'synced' : 'offline');
        if (ok) setLastSyncedAt(Date.now());
      });
      onShowToast?.('Đã đặt lại danh sách đề xuất người ra đề trên máy chủ đám mây!');
    }
  };

  // Manual cloud force sync
  const handleManualSyncCloud = async () => {
    lastLocalWriteAtRef.current = Date.now();
    setCloudSyncStatus('syncing');
    const ok = await saveYearExamProposalsToCloud(academicYear, proposals, 'Quản trị viên (Đồng bộ thủ công)');
    setCloudSyncStatus(ok ? 'synced' : 'offline');
    if (ok) {
      setLastSyncedAt(Date.now());
      onShowToast?.('☁️ Đã đồng bộ thành công dữ liệu phân công lên đám mây Firestore!');
    } else {
      onShowToast?.('⚠️ Không thể kết nối máy chủ đám mây. Dữ liệu vẫn được lưu an toàn trên máy này.');
    }
  };


  // Modals State
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);

  const [adminOptionsByPeriod, setAdminOptionsByPeriod] = useState<Record<ExamPeriodKey, AdministrativeExportOptions>>(() => ({
    gk1: getDefaultAdminOptionsForPeriod('gk1'),
    ck1: getDefaultAdminOptionsForPeriod('ck1'),
    gk2: getDefaultAdminOptionsForPeriod('gk2'),
    ck2: getDefaultAdminOptionsForPeriod('ck2'),
  }));
  const adminExportOptions = adminOptionsByPeriod[activePeriod];
  const updateActiveAdminExportOption = (field: keyof AdministrativeExportOptions, value: string) => {
    setAdminOptionsByPeriod(prev => ({
      ...prev,
      [activePeriod]: {
        ...prev[activePeriod],
        [field]: value,
      },
    }));
  };

  // Export Excel action (Full Year 4 periods)
  const [isExporting, setIsExporting] = useState(false);
  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      await exportYearExamProposalsToExcel(filteredItems, proposals, academicYear);
      onShowToast?.('Đã xuất thành công file Excel Bảng phân công người ra đề 4 đợt!');
    } catch (err) {
      console.error(err);
      onShowToast?.('Có lỗi xảy ra khi xuất file Excel');
    } finally {
      setIsExporting(false);
    }
  };

  // Export 1: Phân công COI KIỂM TRA theo đợt (Chuẩn A4, Nghị định 30)
  const handleExportInvigilation = async () => {
    try {
      setIsExporting(true);
      await exportExamInvigilationExcelByPeriod(teachers, departments, academicYear, activePeriod, adminExportOptions);
      onShowToast?.(`📋 Đã xuất thành công file Excel Bảng phân công coi kiểm tra ${activePeriodMeta.label} (Khổ A4)!`);
    } catch (err) {
      console.error(err);
      onShowToast?.('Có lỗi khi xuất file Excel phân công coi kiểm tra');
    } finally {
      setIsExporting(false);
    }
  };

  // Export 2: Phân công RA ĐỀ theo đợt (Chuẩn A4, Nghị định 30)
  const handleExportExamMaker = async () => {
    try {
      setIsExporting(true);
      await exportExamMakerExcelByPeriod(filteredItems, proposals, academicYear, activePeriod, adminExportOptions);
      onShowToast?.(`📄 Đã xuất thành công file Excel Bảng phân công ra đề ${activePeriodMeta.label} (Khổ A4)!`);
    } catch (err) {
      console.error(err);
      onShowToast?.('Có lỗi khi xuất file Excel phân công ra đề');
    } finally {
      setIsExporting(false);
    }
  };

  // Export 3: Trọn bộ Hồ sơ Ban Ra đề & Coi thi theo đợt (2 sheet A4)
  const handleExportFullDossier = async () => {
    try {
      setIsExporting(true);
      await exportFullExamDossierExcelByPeriod(
        filteredItems,
        proposals,
        teachers,
        departments,
        academicYear,
        activePeriod,
        adminExportOptions
      );
      onShowToast?.(`📑 Đã xuất trọn bộ Hồ sơ Ban ra đề & Coi kiểm tra ${activePeriodMeta.label} (2 Sheet A4)!`);
    } catch (err) {
      console.error(err);
      onShowToast?.('Có lỗi khi xuất trọn bộ hồ sơ');
    } finally {
      setIsExporting(false);
    }
  };


  // Tùy chọn môn bổ sung cho Quyết định Word (.docx) A4
  const [includeLocalEducation, setIncludeLocalEducation] = useState<boolean>(true);
  const [includeExperientialActivities, setIncludeExperientialActivities] = useState<boolean>(false);

  const decisionSummary = useMemo(() => {
    return buildDecisionMemberSummary(
      allExamItems,
      proposals,
      activePeriod,
      classes,
      subjects,
      teachers,
      assignments,
      activeSlots,
      { includeLocalEducation, includeExperientialActivities }
    );
  }, [
    allExamItems,
    proposals,
    activePeriod,
    classes,
    subjects,
    teachers,
    assignments,
    activeSlots,
    includeLocalEducation,
    includeExperientialActivities,
  ]);

  // Export 4: Quyết định thành lập Ban ra đề (Word .docx khổ A4 theo đúng mẫu trường)
  const handleExportDecisionDocx = async () => {
    try {
      setIsExporting(true);
      const summary = await exportExamDecisionDocxByPeriod(
        allExamItems,
        proposals,
        activePeriod,
        academicYear,
        classes,
        subjects,
        teachers,
        assignments,
        activeSlots,
        {
          includeLocalEducation,
          includeExperientialActivities,
          adminOptions: adminExportOptions,
        }
      );
      onShowToast?.(
        `📝 Đã xuất Quyết định Word (A4) ${activePeriodMeta.label}: ${summary.totalCount} thành viên (${summary.leadershipCount} BGH/VP + ${summary.focusedCount} ra đề tập trung + ${summary.nonFocusedCount} môn không kiểm tra tập trung)!`
      );
    } catch (err) {
      console.error(err);
      onShowToast?.('Có lỗi khi xuất file Word Quyết định thành lập Ban ra đề');
    } finally {
      setIsExporting(false);
    }
  };

  // Tùy chọn xuất Quyết định Hội đồng coi kiểm tra (Word .docx) A4
  const [invigilationSourceMode, setInvigilationSourceMode] = useState<InvigilationSourceMode>('DRAFT');
  const [invigilationWorkingTimeByPeriod, setInvigilationWorkingTimeByPeriod] = useState<
    Partial<Record<ExamPeriodKey, string>>
  >({});
  const currentInvigilationWorkingTime =
    invigilationWorkingTimeByPeriod[activePeriod] ?? getDefaultInvigilationWorkingTime(activePeriod);

  const invigilationDecisionSummary = useMemo(() => {
    if (!isExportModalOpen) return null;
    return buildInvigilationDecisionSummary(
      activePeriod,
      config,
      teachers,
      departments,
      classes,
      subjects,
      activeSlots,
      weeklyTimetables,
      timetable,
      effectiveProctoring,
      {
        sourceMode: invigilationSourceMode,
        includeLocalEducation,
        includeExperientialActivities,
      }
    );
  }, [
    isExportModalOpen,
    activePeriod,
    config,
    teachers,
    departments,
    classes,
    subjects,
    activeSlots,
    weeklyTimetables,
    timetable,
    effectiveProctoring,
    invigilationSourceMode,
    includeLocalEducation,
    includeExperientialActivities,
  ]);

  // Export 5: Quyết định thành lập Hội đồng coi kiểm tra (Word .docx khổ A4 đúng mẫu gốc)
  const handleExportInvigilationDecisionDocx = async () => {
    try {
      setIsExporting(true);
      const summary = await exportInvigilationDecisionDocxByPeriod(
        activePeriod,
        config,
        teachers,
        departments,
        classes,
        subjects,
        activeSlots,
        weeklyTimetables,
        timetable,
        effectiveProctoring,
        {
          sourceMode: invigilationSourceMode,
          includeLocalEducation,
          includeExperientialActivities,
          workingTimeText: currentInvigilationWorkingTime,
          adminOptions: adminExportOptions,
        }
      );
      onShowToast?.(
        `📝 Đã xuất QĐ Hội đồng coi KT (Word A4) ${activePeriodMeta.label}: ${summary.totalCount} thành viên (${summary.leadershipCount} BGH/TK + ${summary.proctorCount} giám thị + ${summary.nonFocusedExtraCount} GV môn tự ra đề + ${summary.staffCount} NV cứng)!`
      );
    } catch (err) {
      console.error(err);
      onShowToast?.('Có lỗi khi xuất file Word Quyết định Hội đồng coi kiểm tra');
    } finally {
      setIsExporting(false);
    }
  };

  // Filtered items (status filter evaluates the currently active exam period)
  const filteredItems = useMemo(() => {
    return allExamItems.filter(item => {
      if (levelFilter !== 'ALL' && item.level !== levelFilter) return false;
      if (gradeFilter !== 'ALL' && item.grade !== gradeFilter) return false;
      if (subjectFilter !== 'ALL' && item.subjectKey !== subjectFilter) return false;

      const prop = proposals[item.id];
      const isAssignedActive = Boolean(
        prop?.[`${activePeriod}TeacherId`] && prop?.[`${activePeriod}TeacherName`]
      );
      if (statusFilter === 'ASSIGNED' && !isAssignedActive) return false;
      if (statusFilter === 'UNASSIGNED' && isAssignedActive) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchSubject = item.subjectName.toLowerCase().includes(q);
        const matchGrade = item.gradeLabel.toLowerCase().includes(q);
        const matchTeacher = item.teachers.some(t => t.teacherName.toLowerCase().includes(q) || t.teacherCode.toLowerCase().includes(q));
        const matchAssigned = (prop?.gk1TeacherName?.toLowerCase().includes(q)) ||
                              (prop?.ck1TeacherName?.toLowerCase().includes(q)) ||
                              (prop?.gk2TeacherName?.toLowerCase().includes(q)) ||
                              (prop?.ck2TeacherName?.toLowerCase().includes(q));
        const matchClass = item.teachers.some(t => t.classes.some(c => c.className.toLowerCase().includes(q)));
        if (!matchSubject && !matchGrade && !matchTeacher && !matchAssigned && !matchClass) {
          return false;
        }
      }

      return true;
    });
  }, [allExamItems, levelFilter, gradeFilter, subjectFilter, statusFilter, searchTerm, proposals, activePeriod]);

  // KPI Stats across all 4 periods and for activePeriod
  const kpiStats = useMemo(() => {
    const totalItems = allExamItems.length;
    const counts: Record<ExamPeriodKey, number> = {
      gk1: 0,
      ck1: 0,
      gk2: 0,
      ck2: 0,
    };

    allExamItems.forEach(item => {
      const prop = proposals[item.id];
      if (prop?.gk1TeacherId && prop?.gk1TeacherName) counts.gk1++;
      if (prop?.ck1TeacherId && prop?.ck1TeacherName) counts.ck1++;
      if (prop?.gk2TeacherId && prop?.gk2TeacherName) counts.gk2++;
      if (prop?.ck2TeacherId && prop?.ck2TeacherName) counts.ck2++;
    });

    const activeCount = counts[activePeriod];
    const activeCompletionRate = totalItems > 0 ? Math.round((activeCount / totalItems) * 100) : 0;

    return {
      totalItems,
      counts,
      gk1Count: counts.gk1,
      ck1Count: counts.ck1,
      gk2Count: counts.gk2,
      ck2Count: counts.ck2,
      activeCount,
      unassignedActive: totalItems - activeCount,
      activeCompletionRate,
    };
  }, [allExamItems, proposals, activePeriod]);

  // Unique subject list for filter dropdown
  const uniqueSubjects = useMemo(() => {
    const map = new Map<string, string>();
    allExamItems.forEach(item => {
      if (!map.has(item.subjectKey)) {
        map.set(item.subjectKey, item.subjectName);
      }
    });
    return Array.from(map.entries()).map(([key, name]) => ({ key, name }));
  }, [allExamItems]);

  const thcsCount = useMemo(() => allExamItems.filter(i => i.level === 'THCS').length, [allExamItems]);
  const thptCount = useMemo(() => allExamItems.filter(i => i.level === 'THPT').length, [allExamItems]);


  return (
    <div className="w-full px-2 sm:px-4 lg:px-6 py-4 space-y-5 pb-16 print:p-0 print:m-0 print:space-y-4">
      {/* 0. THANH ĐIỀU HƯỚNG 3 PHÂN HỆ KIỂM TRA & ĐÁNH GIÁ */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-sm border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-indigo-500/20 text-indigo-300 rounded-xl border border-indigo-400/30">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-white">
                Kỳ Kiểm Tra & Đánh Giá Định Kỳ
              </h2>
              <span className="px-2.5 py-0.5 bg-indigo-600 text-[11px] font-bold rounded-full border border-indigo-400/30">
                4 Đợt / Năm • Bảo Mật BGH
              </span>
            </div>
            <p className="text-xs text-slate-300 font-medium mt-0.5">
              Phân công ra đề 55 môn-khối • Kê tiết coi kiểm tra 4 đợt • Xếp lịch coi thi CK1 cố định 3 điểm trường
            </p>
          </div>
        </div>

        {/* 3 Nút Chuyển Phân Hệ */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-800/90 p-1.5 rounded-xl border border-slate-700">
          <button
            type="button"
            onClick={() => setActiveModule('PROPOSAL')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeModule === 'PROPOSAL'
                ? 'bg-indigo-600 text-white font-black shadow-xs ring-1 ring-indigo-300'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
            }`}
          >
            <FileQuestion className="w-4 h-4 text-indigo-200" />
            <span>1. Phân Công Ra Đề (55 Môn)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('PERIOD_AUDIT')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeModule === 'PERIOD_AUDIT'
                ? 'bg-emerald-600 text-white font-black shadow-xs ring-1 ring-emerald-300'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
            }`}
          >
            <ArrowUpDown className="w-4 h-4 text-emerald-200" />
            <span>2. Kê Tiết Coi Kiểm Tra</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('CK1_SCHEDULE')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeModule === 'CK1_SCHEDULE'
                ? 'bg-amber-600 text-white font-black shadow-xs ring-1 ring-amber-300'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
            }`}
          >
            <Calendar className="w-4 h-4 text-amber-200" />
            <span>3. Lịch Coi Thi CK1 (Môn & GV)</span>
          </button>
        </div>
      </div>

      {activeModule === 'PERIOD_AUDIT' && (
        <ExamInvigilationView
          teachers={teachers}
          departments={departments}
          classes={classes}
          subjects={subjects}
          config={config}
          weeklyTimetables={weeklyTimetables}
          timetable={timetable}
          onShowToast={onShowToast}
          proctoringPeriods={effectiveProctoring}
          onUpdateProctoringPeriods={handleUpdateProctoring}
        />
      )}

      {activeModule === 'CK1_SCHEDULE' && (
        <Ck1InvigilationScheduleView
          config={config}
          teachers={teachers}
          departments={departments}
          classes={classes}
          subjects={subjects}
          weeklyTimetables={weeklyTimetables}
          timetable={timetable}
          officialProctoringPeriods={effectiveProctoring}
          onShowToast={onShowToast}
        />
      )}

      {activeModule === 'PROPOSAL' && (
        <>
          {/* 1. Header Banner & Action Control Bar (Gọn gàng, Cân đối, Không bị dày đặc nút) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-5 print:border-none print:shadow-none print:p-0">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          
          {/* Cụm Tiêu Đề & Huy Hiệu Trạng Thái */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full font-bold bg-slate-100 text-slate-800 border border-slate-200">
                Năm học {academicYear}
              </span>
              <span className="px-2.5 py-0.5 rounded-full font-bold bg-blue-50 text-blue-700 border border-blue-200">
                Kế hoạch 50/KH
              </span>
              <span className="px-2.5 py-0.5 rounded-full font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-rose-600" />
                Bảo mật BGH
              </span>
              {cloudSyncStatus === 'synced' && (
                <span
                  title={lastSyncedAt ? `Lần cuối lưu đám mây: ${new Date(lastSyncedAt).toLocaleTimeString('vi-VN')} (${lastSyncedBy})` : 'Đã đồng bộ đám mây'}
                  className="px-2.5 py-0.5 rounded-full font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 flex items-center gap-1"
                >
                  <CloudCheck className="w-3 h-3 text-emerald-600" />
                  <span>Firestore Cloud ✓</span>
                </span>
              )}
              {cloudSyncStatus === 'syncing' && (
                <span className="px-2.5 py-0.5 rounded-full font-bold bg-blue-50 text-blue-800 border border-blue-300 flex items-center gap-1 animate-pulse">
                  <RefreshCw className="w-3 h-3 text-blue-600 animate-spin" />
                  <span>Đang đồng bộ...</span>
                </span>
              )}
              {cloudSyncStatus === 'offline' && (
                <span className="px-2.5 py-0.5 rounded-full font-bold bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1">
                  <CloudOff className="w-3 h-3 text-amber-600" />
                  <span>Đã lưu trên máy</span>
                </span>
              )}
            </div>

            <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <FileQuestion className="w-5 h-5 text-indigo-600 shrink-0" />
              <span>Bảng Đề Xuất Phân Công Ra Đề Kiểm Tra Tập Trung</span>
            </h1>
          </div>

          {/* Cụm Tác Vụ: Phân Nhóm Logic (Không dồn 8 nút màu mè thành 1 hàng) */}
          <div className="flex flex-wrap items-center gap-2 print:hidden shrink-0">
            {/* Nhóm 1: Tác vụ Đề & Email (Nổi bật) */}
            <button
              onClick={() => setIsEmailModalOpen(true)}
              title="Gửi email thông báo phân công ra đề bảo mật riêng cho từng giáo viên (1-1)"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white shadow-xs hover:shadow transition-all cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 text-amber-300" />
              <span>Gửi Email Ra Đề (Mật)</span>
            </button>

            <button
              onClick={() => setIsPlanModalOpen(true)}
              title="Xem toàn văn Kế hoạch 50/KH (Lịch thi Tuần 9, thời lượng, hạn nộp đề)"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 transition-all cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span>Kế hoạch 50/KH</span>
            </button>

            {/* Phân cách nhẹ */}
            <div className="h-6 w-px bg-slate-200 mx-0.5 hidden sm:block" />

            {/* Nhóm 2: Xuất bản Excel A4 chuẩn Nghị định 30 theo đợt đang chọn */}
            <button
              onClick={handleExportInvigilation}
              disabled={isExporting}
              title={`Xuất file Excel Phân công coi kiểm tra ${activePeriodMeta.label} (Khổ A4)`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow-xs hover:shadow transition-all cursor-pointer disabled:opacity-50"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Coi Thi {activePeriodMeta.shortLabel} (A4)</span>
            </button>

            <button
              onClick={handleExportExamMaker}
              disabled={isExporting}
              title={`Xuất file Excel Phân công giáo viên ra đề ${activePeriodMeta.label} (Khổ A4)`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs hover:shadow transition-all cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Ra Đề {activePeriodMeta.shortLabel} (A4)</span>
            </button>

            <button
              onClick={handleExportDecisionDocx}
              disabled={isExporting}
              title={`Xuất Quyết định Word (.docx) Ban ra đề ${activePeriodMeta.label} (A4 đúng mẫu gốc + GV môn không kiểm tra tập trung)`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-sky-600 hover:bg-sky-700 text-white shadow-xs hover:shadow transition-all cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>QĐ Ra Đề (Word)</span>
            </button>

            <button
              onClick={handleExportInvigilationDecisionDocx}
              disabled={isExporting}
              title={`Xuất Quyết định Word (.docx) Hội đồng coi kiểm tra ${activePeriodMeta.label} (A4 đúng mẫu gốc, lấy DS từ Dự thảo + GV tự ra đề + 17 NV cứng)`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white shadow-xs hover:shadow transition-all cursor-pointer disabled:opacity-50"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>QĐ Coi KT (Word)</span>
            </button>

            <button
              onClick={() => setIsExportModalOpen(true)}
              title={`Tùy chọn trích yếu, xuất trọn bộ hồ sơ ${activePeriodMeta.label} (A4) & Bảng 4 đợt`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Hồ sơ A4</span>
            </button>

            {/* Phân cách nhẹ */}
            <div className="h-6 w-px bg-slate-200 mx-0.5 hidden sm:block" />

            {/* Nhóm 3: Công cụ thao tác nhanh */}
            <button
              onClick={handleAutoProposeActivePeriod}
              title={`Gợi ý tự động cho đợt ${activePeriodMeta.label} (ưu tiên xoay vòng GV trong khối)`}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-all cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span className="hidden md:inline">Gợi ý {activePeriodMeta.shortLabel}</span>
            </button>

            <button
              onClick={handleManualSyncCloud}
              disabled={cloudSyncStatus === 'syncing'}
              title="Lưu đồng bộ tức thì lên Google Cloud Firestore"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer disabled:opacity-50"
            >
              <MonitorCloud className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden md:inline">Lưu mây</span>
            </button>

            <button
              onClick={() => window.print()}
              title="In trực tiếp bảng phân công"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleResetProposals}
              title="Đặt lại toàn bộ phân công"
              className="p-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 1B. Thanh Chọn Đợt Kiểm Tra Đang Thao Tác (Giữa HK1 / Cuối HK1 / Giữa HK2 / Cuối HK2) */}
        <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-600 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              <span>Đợt kiểm tra đang chọn & xuất file:</span>
            </span>
            <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
              {EXAM_PERIOD_LIST.map((p, idx) => {
                const count = kpiStats.counts[p.key];
                const isSelected = activePeriod === p.key;
                const isFull = kpiStats.totalItems > 0 && count === kpiStats.totalItems;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setActivePeriod(p.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-xs ring-1 ring-indigo-300'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                    }`}
                  >
                    <span>{idx + 1}. {p.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] font-extrabold ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : isFull
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200/80 text-slate-700'
                      }`}
                    >
                      {count}/{kpiStats.totalItems}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 font-semibold">
              ⏰ {activePeriodMeta.deadlineHint}
            </span>
          </div>
        </div>

        {/* 2. Dải Tiến Độ & Tổng Quan Tinh Gọn (Theo Đợt Đang Chọn) */}
        <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs print:hidden">
          {/* Cụm KPI chính */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Tổng số:</span>
              <strong className="text-slate-900 font-bold">{allExamItems.length} môn-khối</strong>
              <span className="text-slate-400 font-normal">({thcsCount} THCS • {thptCount} THPT)</span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 hidden sm:block" />

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Đã chọn {activePeriodMeta.label}:</span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 font-black">
                {kpiStats.activeCount}/{kpiStats.totalItems} ({kpiStats.activeCompletionRate}%)
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 hidden sm:block" />

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Chưa chọn ({activePeriodMeta.shortLabel}):</span>
              <span className={`px-2 py-0.5 rounded-md font-bold ${
                kpiStats.unassignedActive === 0 ? 'bg-slate-100 text-slate-600' : 'bg-amber-100 text-amber-800'
              }`}>
                {kpiStats.unassignedActive === 0 ? '0 (Đã hoàn tất 100%)' : `${kpiStats.unassignedActive} môn`}
              </span>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 italic">
            Mọi lựa chọn ở cả 4 đợt tự động lưu ngay lên máy & đám mây Firestore.
          </div>
        </div>
      </div>

      {/* 3. Thanh Bộ Lọc Đồng Mức Trên Đúng 1 Hàng Ngang (Không phân tán 2 hàng, không trống trải) */}
      <div className="bg-white px-4 py-2.5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-2.5 text-xs print:hidden">
        
        {/* Nhóm bộ lọc bên trái */}
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Ô Tìm Kiếm vừa vặn */}
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Tìm môn, khối, tên GV..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:bg-white text-slate-800 placeholder-slate-400 transition-all"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Chọn Cấp Học */}
          <div className="inline-flex flex-wrap max-w-full gap-0.5 p-0.5 bg-slate-100 rounded-lg text-xs font-bold border border-slate-200/60">
            <button
              onClick={() => setLevelFilter('ALL')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                levelFilter === 'ALL' ? 'bg-white text-indigo-700 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả ({allExamItems.length})
            </button>
            <button
              onClick={() => setLevelFilter('THCS')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                levelFilter === 'THCS' ? 'bg-white text-blue-700 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              THCS ({thcsCount})
            </button>
            <button
              onClick={() => setLevelFilter('THPT')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                levelFilter === 'THPT' ? 'bg-white text-purple-700 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              THPT ({thptCount})
            </button>
          </div>

          {/* Chọn Khối */}
          <select
            value={gradeFilter}
            onChange={e => setGradeFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="ALL">Tất cả khối</option>
            <option value="6">Khối 6</option>
            <option value="7">Khối 7</option>
            <option value="8">Khối 8</option>
            <option value="9">Khối 9</option>
            <option value="10">Khối 10</option>
            <option value="11">Khối 11</option>
            <option value="12">Khối 12</option>
          </select>

          {/* Chọn Môn */}
          <select
            value={subjectFilter}
            onChange={e => setSubjectFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none max-w-[150px] truncate"
          >
            <option value="ALL">Tất cả môn</option>
            {uniqueSubjects.map(s => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
          </select>

          {/* Chọn Tình trạng theo đợt đang chọn */}
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as any)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="ALL">Tất cả ({activePeriodMeta.shortLabel})</option>
            <option value="ASSIGNED">Đã chọn {activePeriodMeta.shortLabel}</option>
            <option value="UNASSIGNED">Chưa chọn {activePeriodMeta.shortLabel}</option>
          </select>

          {(gradeFilter !== 'ALL' || subjectFilter !== 'ALL' || statusFilter !== 'ALL' || levelFilter !== 'ALL' || searchTerm) && (
            <button
              onClick={() => {
                setLevelFilter('ALL');
                setGradeFilter('ALL');
                setSubjectFilter('ALL');
                setStatusFilter('ALL');
                setSearchTerm('');
              }}
              className="text-xs font-bold text-rose-600 hover:text-rose-800 underline cursor-pointer ml-1"
            >
              Đặt lại lọc
            </button>
          )}
        </div>

        {/* Thông tin số lượng bên phải */}
        <div className="shrink-0 text-slate-500 text-xs font-medium">
          Hiển thị: <strong className="text-slate-800 font-bold">{filteredItems.length}</strong> / {allExamItems.length} môn-khối
        </div>
      </div>

      {/* 4. Print Header (Visible only on print) */}
      <div className="hidden print:block text-center space-y-1 mb-4">
        <div className="text-xs uppercase font-bold text-slate-700">SỞ GIÁO DỤC VÀ ĐÀO TẠO ĐỒNG THÁP — TRƯỜNG THCS VÀ THPT ĐỐC BINH KIỀU</div>
        <h2 className="text-lg font-black uppercase text-slate-900">
          BẢNG ĐỀ XUẤT PHÂN CÔNG NGƯỜI RA ĐỀ KIỂM TRA {activePeriodMeta.fullLabel.toUpperCase()}
        </h2>
        <div className="text-xs text-slate-600">
          NĂM HỌC: {academicYear} • BỐ TRÍ 4 ĐỢT: GIỮA HK1, CUỐI HK1, GIỮA HK2, CUỐI HK2
        </div>
      </div>

      {/* 5. Main Harmonious Table (Gom 4 đợt kiểm tra vào 1 ô duy nhất) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden print:border-slate-300">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 text-slate-700 border-b border-slate-200/90 text-[11px] uppercase tracking-wider font-extrabold select-none">
                <th className="py-3 px-2 text-center w-10">STT</th>
                <th className="py-3 px-2 text-center w-16">Khối</th>
                <th className="py-3 px-3 w-36">Môn kiểm tra</th>
                <th className="py-3 px-2 text-center w-16">Số lớp</th>
                <th className="py-3 px-3 min-w-[240px]">
                  Thống kê GV đang dạy & Số lớp
                  <span className="block text-[10px] font-normal text-slate-500 lowercase">
                    (bấm thẻ để gán nhanh {activePeriodMeta.label})
                  </span>
                </th>
                
                {/* CỘT DUY NHẤT: GOM 4 ĐỢT KIỂM TRA VÀO 1 Ô */}
                <th className="py-3 px-3 min-w-[360px] max-w-[420px] bg-indigo-50/70 text-indigo-950 border-x border-indigo-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                      <span className="font-black text-slate-900">Người ra đề 4 đợt kiểm tra</span>
                    </div>
                    <span className="text-[10px] font-bold text-indigo-700 bg-white px-2 py-0.5 rounded-full border border-indigo-200">
                      GHK1 • CHK1 • GHK2 • CHK2
                    </span>
                  </div>
                  <span className="block text-[9px] font-normal text-slate-500 mt-0.5">
                    Đang thao tác đợt ⭐ <strong>{activePeriodMeta.label}</strong>; chọn ở cả 4 ô đều tự lưu ngay
                  </span>
                </th>

                <th className="py-3 px-2 text-center w-28">Thời lượng & Hình thức</th>
                <th className="py-3 px-2 w-32">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 italic">
                    <Info className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    Không tìm thấy môn/khối nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, index) => {
                  const prop = proposals[item.id] || {
                    durationMinutes: item.defaultDuration,
                    examFormat: item.defaultFormat,
                  };

                  const isActiveAssigned = Boolean(
                    prop[`${activePeriod}TeacherId`] && prop[`${activePeriod}TeacherName`]
                  );

                  // Compact Dropdown strictly listing teachers of this subject
                  const renderCompactTeacherSelect = (
                    periodKey: 'gk1' | 'ck1' | 'gk2' | 'ck2',
                    currentTeacherId?: string,
                    currentTeacherName?: string,
                    isCurrentHighlight: boolean = false
                  ) => {
                    const getOtherPeriodTag = (teacherId: string): string => {
                      const tags: string[] = [];
                      if (periodKey !== 'gk1' && prop.gk1TeacherId === teacherId) tags.push('GK1');
                      if (periodKey !== 'ck1' && prop.ck1TeacherId === teacherId) tags.push('CK1');
                      if (periodKey !== 'gk2' && prop.gk2TeacherId === teacherId) tags.push('GK2');
                      if (periodKey !== 'ck2' && prop.ck2TeacherId === teacherId) tags.push('CK2');
                      return tags.length > 0 ? ` [${tags.join(', ')}]` : '';
                    };

                    return (
                      <div className="relative flex items-center">
                        <select
                          value={currentTeacherId || ''}
                          onChange={e => handleUpdatePeriodTeacher(item.id, periodKey, e.target.value)}
                          className={`w-full text-[11px] py-1 px-1.5 pr-5 rounded-md border transition-all cursor-pointer truncate ${
                            currentTeacherId
                              ? isCurrentHighlight
                                ? 'bg-indigo-50/70 border-indigo-400 text-indigo-950 font-black'
                                : 'bg-emerald-50/50 border-emerald-300 text-emerald-950 font-bold'
                              : isCurrentHighlight
                              ? 'bg-amber-50/60 border-amber-300 text-amber-900 font-medium'
                              : 'bg-white border-slate-200 text-slate-400 font-normal hover:border-slate-300'
                          }`}
                        >
                          <option value="">-- Chưa chọn --</option>
                          {item.teachers.length > 0 && (
                            <optgroup label={`GV dạy ${item.subjectName} khối ${item.grade}`}>
                              {item.teachers.map(t => (
                                <option key={t.teacherId} value={t.teacherId}>
                                  {t.teacherName} ({t.classCount} lớp){getOtherPeriodTag(t.teacherId)}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {item.otherSubjectTeachers.length > 0 && (
                            <optgroup label={`GV khác cùng dạy ${item.subjectName}`}>
                              {item.otherSubjectTeachers.map(t => (
                                <option key={t.teacherId} value={t.teacherId}>
                                  {t.teacherName}{getOtherPeriodTag(t.teacherId)}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>

                        {currentTeacherId && (
                          <button
                            type="button"
                            onClick={() => handleUpdatePeriodTeacher(item.id, periodKey, '')}
                            title="Xóa lựa chọn"
                            className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 p-0.5 print:hidden cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    );
                  };

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isActiveAssigned ? 'bg-white' : 'bg-amber-50/15'
                      }`}
                    >
                      {/* STT */}
                      <td className="py-2.5 px-2 text-center font-bold text-slate-400">
                        {index + 1}
                      </td>

                      {/* Khối & Cấp */}
                      <td className="py-2.5 px-2 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-black ${
                            item.level === 'THPT'
                              ? 'bg-purple-100 text-purple-800 border border-purple-200'
                              : 'bg-blue-100 text-blue-800 border border-blue-200'
                          }`}
                        >
                          {item.gradeLabel}
                        </span>
                        <span className="block text-[10px] text-slate-500 mt-0.5 font-semibold">
                          {item.level}
                        </span>
                      </td>

                      {/* Môn kiểm tra */}
                      <td className="py-2.5 px-3">
                        <div className="font-extrabold text-slate-900 text-[13px]">
                          {item.subjectName}
                        </div>
                        <span className="text-[10px] text-slate-500 font-medium">
                          {item.level === 'THCS' ? 'Tập trung THCS' : 'Tập trung THPT'}
                        </span>
                      </td>

                      {/* Số lớp trong khối */}
                      <td className="py-2.5 px-2 text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                          {item.totalClassesInGrade} lớp
                        </span>
                      </td>

                      {/* Thống kê giáo viên & số lớp phụ trách */}
                      <td className="py-2.5 px-3">
                        {item.teachers.length === 0 ? (
                          <span className="text-slate-400 italic text-[11px]">
                            Chưa có dữ liệu phân công giảng dạy
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {item.teachers.map(t => {
                              const isActiveTeacher = prop[`${activePeriod}TeacherId`] === t.teacherId;
                              const otherAssignedBadges = EXAM_PERIOD_LIST
                                .filter(p => p.key !== activePeriod && prop[`${p.key}TeacherId`] === t.teacherId)
                                .map(p => ({
                                  key: p.key,
                                  label: p.key === 'gk1' ? 'GK1' : p.key === 'ck1' ? 'CK1' : p.key === 'gk2' ? 'GK2' : 'CK2',
                                }));
                              const classListStr = t.classes.map(c => c.className).join(', ');

                              return (
                                <div
                                  key={t.teacherId}
                                  className={`group relative flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs transition-all ${
                                    isActiveTeacher
                                      ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-bold ring-1 ring-indigo-400'
                                      : 'bg-slate-50 hover:bg-slate-100/90 border-slate-200 text-slate-700'
                                  }`}
                                  title={`${t.teacherName} dạy ${t.classCount} lớp: ${classListStr}`}
                                >
                                  <div className="flex flex-col">
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="font-bold text-[11px]">{t.teacherName}</span>
                                      {isActiveTeacher && (
                                        <span className="text-[9px] px-1 py-0.1 bg-indigo-600 text-white rounded-xs font-black">
                                          {activePeriod === 'gk1' ? 'GK1' : activePeriodMeta.shortCode}
                                        </span>
                                      )}
                                      {otherAssignedBadges.map(badge => (
                                        <span
                                          key={badge.key}
                                          className={`text-[9px] px-1.5 py-0.1 rounded-xs font-black ${
                                            badge.key === 'gk1'
                                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                              : 'bg-slate-200 text-slate-600'
                                          }`}
                                          title={`Đã ra đề đợt ${badge.label}`}
                                        >
                                          {badge.label}
                                        </span>
                                      ))}
                                    </div>
                                    <span className="text-[10px] text-slate-500">
                                      <strong className="text-slate-700 font-bold">{t.classCount} lớp:</strong>{' '}
                                      {classListStr}
                                    </span>
                                  </div>

                                  {/* Quick assign button to currently active exam period */}
                                  {!isActiveTeacher && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdatePeriodTeacher(item.id, activePeriod, t.teacherId)}
                                      title={`Gán nhanh làm người ra đề ${activePeriodMeta.label}`}
                                      className="hidden group-hover:inline-flex p-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-[10px] font-bold cursor-pointer shrink-0 print:hidden"
                                    >
                                      + {activePeriodMeta.shortCode}
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>

                      {/* CỘT DUY NHẤT: 4 ĐỢT KIỂM TRA GOM TRONG 1 Ô */}
                      <td className="py-2.5 px-3 bg-indigo-50/15 border-x border-indigo-100">
                        {/* Display on Web: Compact 2x2 Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 print:hidden">
                          {EXAM_PERIOD_LIST.map(periodCfg => {
                            const pKey = periodCfg.key;
                            const pTeacherId = prop[`${pKey}TeacherId`];
                            const pTeacherName = prop[`${pKey}TeacherName`];
                            const isCurrent = pKey === activePeriod;

                            return (
                              <div
                                key={pKey}
                                className={`p-1.5 rounded-lg border transition-all ${
                                  isCurrent
                                    ? pTeacherId
                                      ? 'bg-indigo-50/80 border-indigo-300 shadow-2xs ring-1 ring-indigo-200'
                                      : 'bg-amber-50/60 border-amber-300 shadow-2xs ring-1 ring-amber-200'
                                    : pTeacherId
                                    ? 'bg-slate-50 border-emerald-300'
                                    : 'bg-slate-50/60 border-slate-200'
                                }`}
                              >
                                <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                                  <span
                                    className={`flex items-center gap-1 ${
                                      isCurrent ? 'text-indigo-950 font-extrabold' : 'text-slate-700'
                                    }`}
                                  >
                                    {isCurrent && (
                                      <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0" />
                                    )}
                                    <span>{periodCfg.label}:</span>
                                  </span>
                                  {pTeacherName ? (
                                    <span className="text-[9px] px-1 bg-emerald-100 text-emerald-800 rounded-xs font-bold">
                                      Đã chọn
                                    </span>
                                  ) : isCurrent ? (
                                    <span className="text-[9px] px-1 bg-amber-100 text-amber-800 rounded-xs font-bold">
                                      Cần chọn
                                    </span>
                                  ) : null}
                                </div>
                                {renderCompactTeacherSelect(pKey, pTeacherId, pTeacherName, isCurrent)}
                              </div>
                            );
                          })}
                        </div>

                        {/* Display on Print (Clean text layout) */}
                        <div className="hidden print:block text-[10px] space-y-0.5">
                          <div><strong>GHK1:</strong> {prop.gk1TeacherName || '---'}</div>
                          <div><strong>CHK1:</strong> {prop.ck1TeacherName || '---'}</div>
                          <div><strong>GHK2:</strong> {prop.gk2TeacherName || '---'}</div>
                          <div><strong>CHK2:</strong> {prop.ck2TeacherName || '---'}</div>
                        </div>
                      </td>

                      {/* Thời lượng & Hình thức thi (Gom thành 1 ô xếp tầng) */}
                      <td className="py-2.5 px-2 text-center">
                        <div className="space-y-1">
                          <select
                            value={prop.durationMinutes || item.defaultDuration}
                            onChange={e => handleUpdateField(item.id, 'durationMinutes', Number(e.target.value))}
                            className="w-full py-1 px-1.5 text-[11px] font-bold rounded-lg border border-slate-200 bg-white text-slate-800 text-center"
                          >
                            <option value={45}>45 phút</option>
                            <option value={60}>60 phút</option>
                            <option value={90}>90 phút</option>
                          </select>
                          <select
                            value={prop.examFormat || item.defaultFormat}
                            onChange={e => handleUpdateField(item.id, 'examFormat', e.target.value)}
                            className="w-full py-1 px-1 text-[10px] rounded-lg border border-slate-200 bg-white text-slate-700"
                          >
                            <option value="Trắc nghiệm 100%">Trắc nghiệm 100%</option>
                            <option value="Tự luận 100%">Tự luận 100%</option>
                            <option value="Trắc nghiệm + Tự luận">TN + Tự luận</option>
                            <option value="Trắc nghiệm + Thực hành">TN + Thực hành</option>
                          </select>
                        </div>
                      </td>

                      {/* Ghi chú */}
                      <td className="py-2.5 px-2">
                        <input
                          type="text"
                          value={prop.notes || ''}
                          onChange={e => handleUpdateField(item.id, 'notes', e.target.value)}
                          placeholder="Hạn nộp, ma trận..."
                          className="w-full py-1.5 px-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-slate-800 placeholder-slate-400"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Footer Signature Block (Printed only) */}
      <div className="hidden print:grid grid-cols-3 gap-6 pt-10 text-center text-xs">
        <div>
          <div className="font-bold text-slate-900 uppercase">Người Lập Bảng</div>
          <div className="text-slate-500 text-[10px] italic mb-16">(Ký và ghi rõ họ tên)</div>
          <div className="font-bold text-slate-800">Phụ trách Chuyên môn</div>
        </div>
        <div>
          <div className="font-bold text-slate-900 uppercase">Phó Hiệu Trưởng Duyệt</div>
          <div className="text-slate-500 text-[10px] italic mb-16">(Ký và ghi rõ họ tên)</div>
          <div className="font-bold text-slate-800">Nguyễn Minh Trí</div>
        </div>
        <div>
          <div className="font-bold text-slate-900 uppercase">Hiệu Trưởng Phê Duyệt</div>
          <div className="text-slate-500 text-[10px] italic mb-16">(Ký và đóng dấu)</div>
          <div className="font-bold text-slate-800">Lê Thanh Cường</div>
        </div>
      </div>

      {/* 7. Modal: Tùy Chọn & Xuất File Excel Hồ Sơ Ban Ra Đề - Coi Kiểm Tra theo Đợt (Khổ A4) */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-3xl w-full p-6 sm:p-7 space-y-5 my-8 animate-in fade-in zoom-in duration-200">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 bg-teal-50 text-teal-700 rounded-lg">
                    <ClipboardCheck className="w-5 h-5" />
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-slate-900">
                    Xuất File Excel Hồ Sơ Ban Ra Đề & Coi Kiểm Tra {activePeriodMeta.label}
                  </h3>
                </div>
                <p className="text-xs text-slate-500">
                  Thiết kế theo khổ giấy A4 (210 x 297 mm), căn lề 2.0cm, vẽ bảng đẹp mắt, viền nét mảnh rõ nét, thể thức chuẩn văn bản hành chính nhà nước (Nghị định 30/2020/NĐ-CP).
                </p>
              </div>
              <button
                onClick={() => setIsExportModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Chọn nhanh đợt xuất hồ sơ ngay trong modal */}
            <div className="flex flex-wrap items-center gap-2 bg-indigo-50/60 border border-indigo-100 rounded-2xl p-3 text-xs">
              <span className="font-bold text-indigo-950">Đợt kiểm tra xuất file:</span>
              <div className="inline-flex flex-wrap gap-1">
                {EXAM_PERIOD_LIST.map(p => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setActivePeriod(p.key)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      activePeriod === p.key
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
                    }`}
                  >
                    {p.label} ({kpiStats.counts[p.key]}/{kpiStats.totalItems})
                  </button>
                ))}
              </div>
            </div>

            {/* Thông số thể thức hành chính tùy chỉnh */}
            <div className="bg-slate-50/80 rounded-2xl border border-slate-200/80 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                <Settings2 className="w-4 h-4 text-indigo-600" />
                <span>Thông tin thể thức văn bản đợt {activePeriodMeta.label} (Có thể điều chỉnh trước khi xuất):</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Số Quyết định / Kế hoạch:</label>
                  <input
                    type="text"
                    value={adminExportOptions.decisionNumber || ''}
                    onChange={e => updateActiveAdminExportOption('decisionNumber', e.target.value)}
                    placeholder="....../KH-THCS&THPTĐBK"
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Ngày ký Quyết định:</label>
                  <input
                    type="text"
                    value={adminExportOptions.decisionDateText || ''}
                    onChange={e => updateActiveAdminExportOption('decisionDateText', e.target.value)}
                    placeholder="ngày ..... tháng ..... năm 2026"
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Thời gian kiểm tra tập trung:</label>
                  <input
                    type="text"
                    value={adminExportOptions.examDaysText || ''}
                    onChange={e => updateActiveAdminExportOption('examDaysText', e.target.value)}
                    placeholder="Theo lịch kiểm tra của trường"
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Hạn chót nộp đề niêm phong:</label>
                  <input
                    type="text"
                    value={adminExportOptions.submissionDeadlineText || ''}
                    onChange={e => updateActiveAdminExportOption('submissionDeadlineText', e.target.value)}
                    placeholder="Nộp cho PHT Nguyễn Minh Trí"
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Địa danh & ngày tháng ban hành:</label>
                  <input
                    type="text"
                    value={adminExportOptions.locationDateText || ''}
                    onChange={e => updateActiveAdminExportOption('locationDateText', e.target.value)}
                    placeholder="Đồng Tháp, ngày ..... tháng ..... năm 2026"
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>
              </div>

              {/* Standard compliance badges */}
              <div className="pt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
                <span className="px-2.5 py-1 bg-white rounded-lg border border-slate-200 font-semibold text-emerald-700">
                  ✓ Khổ giấy A4 (210 x 297mm)
                </span>
                <span className="px-2.5 py-1 bg-white rounded-lg border border-slate-200 font-semibold text-emerald-700">
                  ✓ Căn lề chuẩn: Trái 2.0cm, Phải 1.5cm, Trên 2.0cm, Dưới 2.0cm
                </span>
                <span className="px-2.5 py-1 bg-white rounded-lg border border-slate-200 font-semibold text-emerald-700">
                  ✓ Font chuẩn Times New Roman
                </span>
                <span className="px-2.5 py-1 bg-white rounded-lg border border-slate-200 font-semibold text-emerald-700">
                  ✓ Kẻ viền bảng rõ nét, có cột ký nhận
                </span>
              </div>
            </div>

            {/* Download Action Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Card 0 (Featured): Quyết định Word (.docx) A4 theo đúng mẫu trường */}
              <div className="sm:col-span-2 p-4 rounded-2xl border-2 border-sky-300 bg-sky-50/60 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-sky-800 font-bold text-xs uppercase">
                      <FileText className="w-4 h-4 text-sky-600" />
                      <span>Quyết Định Thành Lập Ban Ra Đề (Word .docx • Khổ A4 đúng mẫu gốc)</span>
                    </div>
                    <h4 className="text-sm font-black text-slate-900">
                      Quyết định Ban ra đề kiểm tra {activePeriodMeta.label} — Tổng cộng {decisionSummary.totalCount} thành viên
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Giữ nguyên 100% thể thức, font Times New Roman 13pt, lề giấy A4 (trái 3cm, trên/dưới/phải 2cm), đường kẻ và bố cục chữ ký theo mẫu trường. Gồm{' '}
                      <strong>{decisionSummary.leadershipCount} BGH/VP</strong> +{' '}
                      <strong>{decisionSummary.focusedCount} GV môn kiểm tra tập trung</strong> ({activePeriodMeta.shortLabel}) +{' '}
                      <strong>{decisionSummary.nonFocusedCount} lượt GV các môn không kiểm tra tập trung</strong> (tự động lọc từ TKB đang áp dụng).
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] bg-white/80 rounded-xl px-3 py-2 border border-sky-200/80">
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeLocalEducation}
                      onChange={e => setIncludeLocalEducation(e.target.checked)}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                    />
                    <span>Kèm môn Giáo dục địa phương (GDĐP)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeExperientialActivities}
                      onChange={e => setIncludeExperientialActivities(e.target.checked)}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                    />
                    <span>Kèm Hoạt động trải nghiệm, hướng nghiệp (HĐTNHN)</span>
                  </label>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[10px] text-sky-900">
                  {decisionSummary.nonFocusedSubjectCounts.map(item => (
                    <span
                      key={item.subjectName}
                      className="px-2 py-0.5 rounded-md bg-white border border-sky-200 font-semibold"
                    >
                      {item.subjectName}: {item.count} GV
                    </span>
                  ))}
                </div>

                <button
                  onClick={async () => {
                    await handleExportDecisionDocx();
                    setIsExportModalOpen(false);
                  }}
                  disabled={isExporting}
                  className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>Tải Quyết Định Ban Ra Đề {activePeriodMeta.shortLabel} (Word .docx • A4)</span>
                </button>
              </div>

              {/* Card 0B (Featured): Quyết định Hội đồng coi kiểm tra Word (.docx) A4 theo đúng mẫu trường */}
              <div className="sm:col-span-2 p-4 rounded-2xl border-2 border-cyan-300 bg-cyan-50/60 space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-cyan-800 font-bold text-xs uppercase">
                    <ClipboardCheck className="w-4 h-4 text-cyan-700" />
                    <span>Quyết Định Thành Lập Hội Đồng Coi Kiểm Tra (Word .docx • Khổ A4 đúng mẫu gốc)</span>
                  </div>
                  <h4 className="text-sm font-black text-slate-900">
                    Quyết định Hội đồng coi kiểm tra {activePeriodMeta.label}
                    {invigilationDecisionSummary
                      ? ` — Tổng cộng ${invigilationDecisionSummary.totalCount} (${invigilationDecisionSummary.totalCountWords}) thành viên`
                      : ''}
                  </h4>
                  {invigilationDecisionSummary && (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Giữ nguyên 100% thể thức, font Times New Roman 13pt, lề giấy A4, cả 2 bảng (<em>Danh sách</em> &amp; <em>Phân công nhiệm vụ</em>) và chữ ký. Gồm{' '}
                      <strong>{invigilationDecisionSummary.leadershipCount} BGH/Thư ký</strong> +{' '}
                      <strong>{invigilationDecisionSummary.proctorCount} Giám thị</strong> ({invigilationDecisionSummary.sourceLabel}) +{' '}
                      <strong>{invigilationDecisionSummary.nonFocusedExtraCount} GV môn tự ra đề, chấm</strong> +{' '}
                      <strong>{invigilationDecisionSummary.staffCount} NV hỗ trợ cứng</strong> (không thay đổi).
                    </p>
                  )}
                </div>

                {invigilationDecisionSummary && (
                  <div className="flex flex-wrap gap-1.5 text-[10px] text-cyan-950">
                    {invigilationDecisionSummary.campusCounts.map(c => (
                      <span
                        key={c.campusKey}
                        className="px-2 py-0.5 rounded-md bg-white border border-cyan-200 font-semibold"
                      >
                        {c.campusLabel}: {c.proctorCount} GT
                        {c.nonFocusedExtraCount > 0 ? ` + ${c.nonFocusedExtraCount} tự ra đề` : ''} + {c.staffCount} NV ({c.totalPeriods}t)
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] bg-white/85 rounded-xl p-2.5 border border-cyan-200/80">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-bold text-slate-700">Nguồn DS coi KT:</span>
                    <label className="inline-flex items-center gap-1 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="invigilationSourceMode"
                        checked={invigilationSourceMode === 'DRAFT'}
                        onChange={() => setInvigilationSourceMode('DRAFT')}
                        className="text-cyan-700 cursor-pointer"
                      />
                      <span>Dự thảo phân công</span>
                    </label>
                    <label className="inline-flex items-center gap-1 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="invigilationSourceMode"
                        checked={invigilationSourceMode === 'OFFICIAL'}
                        onChange={() => setInvigilationSourceMode('OFFICIAL')}
                        className="text-cyan-700 cursor-pointer"
                      />
                      <span>Đã kê thực tế</span>
                    </label>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-slate-500">
                      (Dùng chung tùy chọn GDĐP / HĐTNHN ở khung trên)
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-600 mb-1">
                      Thời gian làm việc ghi trong Điều 2:
                    </label>
                    <input
                      type="text"
                      value={currentInvigilationWorkingTime}
                      onChange={e =>
                        setInvigilationWorkingTimeByPeriod(prev => ({
                          ...prev,
                          [activePeriod]: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-800"
                    />
                  </div>
                </div>

                <button
                  onClick={async () => {
                    await handleExportInvigilationDecisionDocx();
                    setIsExportModalOpen(false);
                  }}
                  disabled={isExporting}
                  className="w-full py-2.5 px-4 bg-cyan-700 hover:bg-cyan-800 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>Tải Quyết Định Hội Đồng Coi KT {activePeriodMeta.shortLabel} (Word .docx • A4)</span>
                </button>
              </div>

              {/* Card 1: Coi thi */}
              <div className="p-4 rounded-2xl border border-teal-200 bg-teal-50/40 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-teal-800 font-bold text-xs uppercase">
                    <ClipboardCheck className="w-4 h-4 text-teal-600" />
                    <span>1. Phân Công Coi Kiểm Tra</span>
                  </div>
                  <h4 className="text-sm font-black text-slate-900">
                    Bảng Phân Công Coi Kiểm Tra {activePeriodMeta.label}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Phân công toàn bộ <strong>{teachers.length} cán bộ, giáo viên</strong> trong trường làm nhiệm vụ Trưởng ban, Phó ban, Thư ký, Giám thị coi thi sáng/chiều, phòng thi, có cột ký nhận nhiệm vụ.
                  </p>
                </div>
                <button
                  onClick={async () => {
                    await handleExportInvigilation();
                    setIsExportModalOpen(false);
                  }}
                  disabled={isExporting}
                  className="w-full py-2.5 px-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>Tải Bảng Coi Thi {activePeriodMeta.shortLabel} (A4)</span>
                </button>
              </div>

              {/* Card 2: Ra đề */}
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-xs uppercase">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>2. Phân Công Ra Đề</span>
                  </div>
                  <h4 className="text-sm font-black text-slate-900">
                    Bảng Phân Công Ra Đề {activePeriodMeta.label}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Gồm <strong>{filteredItems.length} môn-khối</strong> kiểm tra tập trung đợt <strong>{activePeriodMeta.label}</strong>, tên giáo viên ra đề đã chọn, thời lượng, hình thức, có cột ký bàn giao đề niêm phong.
                  </p>
                </div>
                <button
                  onClick={async () => {
                    await handleExportExamMaker();
                    setIsExportModalOpen(false);
                  }}
                  disabled={isExporting}
                  className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>Tải Bảng Ra Đề {activePeriodMeta.shortLabel} (A4)</span>
                </button>
              </div>

              {/* Card 3: Trọn bộ 2 sheet */}
              <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-indigo-800 font-bold text-xs uppercase">
                    <FileCheck className="w-4 h-4 text-indigo-600" />
                    <span>3. Trọn Bộ Hồ Sơ Ban (2 Sheet)</span>
                  </div>
                  <h4 className="text-sm font-black text-slate-900">
                    Hồ Sơ Ban Ra Đề & Coi Thi {activePeriodMeta.label}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Gộp cả <strong>2 bảng Coi thi & Ra đề {activePeriodMeta.label}</strong> vào cùng 1 file Excel (2 sheet A4 riêng biệt) để in ấn trọn bộ lưu hồ sơ.
                  </p>
                </div>
                <button
                  onClick={async () => {
                    await handleExportFullDossier();
                    setIsExportModalOpen(false);
                  }}
                  disabled={isExporting}
                  className="w-full py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>Tải Trọn Bộ {activePeriodMeta.shortLabel} (2 Sheet A4)</span>
                </button>
              </div>

              {/* Card 4: Tổng hợp 4 đợt cả năm */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs uppercase">
                    <Calendar className="w-4 h-4 text-slate-600" />
                    <span>4. Kế Hoạch 4 Đợt Cả Năm</span>
                  </div>
                  <h4 className="text-sm font-black text-slate-900">
                    Bảng Phân Công 4 Đợt Kiểm Tra
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    File tổng hợp ma trận phân công người ra đề qua cả 4 đợt (Giữa HK1, Cuối HK1, Giữa HK2, Cuối HK2).
                  </p>
                </div>
                <button
                  onClick={async () => {
                    await handleExportExcel();
                    setIsExportModalOpen(false);
                  }}
                  disabled={isExporting}
                  className="w-full py-2.5 px-3 bg-slate-700 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>Tải Bảng 4 Đợt Cả Năm</span>
                </button>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
              <button
                onClick={() => setIsExportModalOpen(false)}
                className="px-5 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {/* Modal: Toàn văn & Lịch thi Kế hoạch 50/KH */}
      <MidTermPlanModal
        isOpen={isPlanModalOpen}
        onClose={() => setIsPlanModalOpen(false)}
      />

      {/* Modal: Gửi Email Phân Công Ra Đề MẬT cho từng giáo viên */}
      <TeacherEmailNotificationModal
        isOpen={isEmailModalOpen}
        onClose={() => setIsEmailModalOpen(false)}
        items={filteredItems}
        proposals={proposals}
        teachers={teachers}
        periodKey={activePeriod}
        onUpdateTeacherEmail={onUpdateTeacherEmail}
        onShowToast={onShowToast}
      />
    </div>
  );
};


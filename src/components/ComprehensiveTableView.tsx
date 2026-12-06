import React, { useState, useMemo, useEffect } from 'react';
import {
  Teacher,
  Assignment,
  ClassGroup,
  Subject,
  Department,
  SchoolConfig,
  WorkloadStats,
  LockedCell,
  SchoolTimetable,
} from '../types';
import {
  Search,
  Printer,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  Check,
  ArrowRight,
  GitCompareArrows,
} from 'lucide-react';
import {
  AI_DISPLAY_SUBJECT,
  COMPREHENSIVE_PERIOD_META,
  COMPREHENSIVE_PERIOD_ORDER,
  ComprehensivePeriodKey,
  buildAllFourPeriodAssignments,
  computeComprehensivePeriodChanges,
  findAssignmentForComprehensiveCell,
} from '../utils/comprehensiveSnapshotHelper';
import { DraftCloudPayload, loadDraftFromCloud } from '../utils/draftCloudSyncHelper';
import {
  exportComprehensiveExcel,
  exportAllFourPeriodsComprehensiveExcel,
} from '../utils/excelHelper';

interface ComprehensiveTableViewProps {
  config: SchoolConfig;
  classes: ClassGroup[];
  subjects: Subject[];
  teachers: Teacher[];
  departments: Department[];
  assignments: Assignment[];
  workloads: WorkloadStats[];
  lockedCells?: LockedCell[];
  weeklyTimetables?: Record<number, SchoolTimetable>;
  timetable?: SchoolTimetable;
  isAdmin?: boolean;
  onPromptAdminLogin?: () => void;
  onAssignTeacher: (classId: string, subjectId: string, teacherId: string) => void;
  onExportExcel: () => void;
}

export const ComprehensiveTableView: React.FC<ComprehensiveTableViewProps> = ({
  config,
  classes,
  subjects,
  teachers,
  departments,
  assignments,
  workloads,
  lockedCells = [],
  weeklyTimetables,
  timetable,
  isAdmin = false,
  onPromptAdminLogin,
  onAssignTeacher,
}) => {
  const [activePeriod, setActivePeriod] = useState<ComprehensivePeriodKey>('DAU_NAM');
  const [draftCloudPayload, setDraftCloudPayload] = useState<DraftCloudPayload | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGrade, setSelectedGrade] = useState<string>('ALL');
  const [editingCell, setEditingCell] = useState<{ classId: string; subjectId: string } | null>(null);
  const [printScope, setPrintScope] = useState<'ALL' | 'THPT' | 'THCS'>('ALL');
  const [showPrintMenu, setShowPrintMenu] = useState(false);
  const [showExcelMenu, setShowExcelMenu] = useState(false);
  const [printFontSize, setPrintFontSize] = useState<'6.8pt' | '7.2pt' | '7.8pt'>('7.2pt');
  const [nameDisplayStyle, setNameDisplayStyle] = useState<'clean_code' | 'full_name'>('clean_code');
  const [highlightChanges, setHighlightChanges] = useState<boolean>(true);
  const [showChangesDrawer, setShowChangesDrawer] = useState<boolean>(false);

  // Sync live Draft Assignment cloud snapshot on mount so HK2 tables match Dự thảo phân công mới
  useEffect(() => {
    let isMounted = true;
    loadDraftFromCloud()
      .then((cloudData) => {
        if (isMounted && cloudData && Array.isArray(cloudData.week10Slots) && cloudData.week10Slots.length > 0) {
          setDraftCloudPayload(cloudData);
        }
      })
      .catch(() => {
        /* fallback to local cache or deterministic 80-row draft */
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const teacherMap = useMemo(() => new Map<string, Teacher>(teachers.map((t) => [t.id, t])), [teachers]);
  const lockedSet = useMemo(() => new Set(lockedCells.map((lc) => `${lc.classId}_${lc.subjectId}`)), [lockedCells]);

  // Build all 4 authoritative assignment matrices
  const allPeriodAssignments = useMemo(() => {
    return buildAllFourPeriodAssignments({
      config,
      classes,
      teachers,
      initialOrCurrentAssignments: assignments,
      weeklyTimetables,
      fallbackTimetable: timetable,
      draftCloudPayload,
    });
  }, [config, classes, teachers, assignments, weeklyTimetables, timetable, draftCloudPayload]);

  const activePeriodMeta = COMPREHENSIVE_PERIOD_META[activePeriod];
  const activeAssignments = allPeriodAssignments[activePeriod] || [];

  // Compute cell-level diffs relative to the immediately preceding period
  const periodChanges = useMemo(() => {
    if (!activePeriodMeta.previousPeriodKey) return [];
    const prevAssignments = allPeriodAssignments[activePeriodMeta.previousPeriodKey] || [];
    return computeComprehensivePeriodChanges({
      classes,
      subjects,
      prevAssignments,
      nextAssignments: activeAssignments,
      includeAiSubject: activePeriodMeta.includeAiSubject,
      includeGddpSubject: activePeriodMeta.includeGddpSubject,
    });
  }, [activePeriodMeta, allPeriodAssignments, classes, subjects, activeAssignments]);

  const changedCellMap = useMemo(() => {
    const m = new Map<string, { prevTeacherId: string; nextTeacherId: string }>();
    for (const c of periodChanges) {
      m.set(`${c.classId}_${c.subjectId}`, {
        prevTeacherId: c.prevTeacherId,
        nextTeacherId: c.nextTeacherId,
      });
    }
    return m;
  }, [periodChanges]);

  const cleanDisplayName = (text?: string): string => {
    if (!text) return '';
    return text.replace(/\s*\([^)]*\)/g, '').trim();
  };

  const isThptView = selectedGrade === 'THPT' || selectedGrade === '10' || selectedGrade === '11' || selectedGrade === '12';
  const isThcsView = selectedGrade === 'THCS' || selectedGrade === '6' || selectedGrade === '7' || selectedGrade === '8' || selectedGrade === '9';

  const displayAcademicYear =
    !config.academicYear || config.academicYear.includes('2024')
      ? '2026 - 2027'
      : config.academicYear;

  const displayVicePrincipal =
    config.vicePrincipalName && config.vicePrincipalName.includes('-')
      ? 'Nguyễn Minh Trí'
      : config.vicePrincipalName || 'Nguyễn Minh Trí';

  const effectiveSubjects = useMemo(() => {
    if (activePeriodMeta.includeAiSubject && !subjects.some((s) => s.id === 'sub-ai')) {
      return [...subjects, AI_DISPLAY_SUBJECT];
    }
    return subjects;
  }, [subjects, activePeriodMeta.includeAiSubject]);

  const getSubjectsForLevel = (level: 'THPT' | 'THCS') =>
    effectiveSubjects.filter((sub) => {
      if (sub.id === 'sub-nv') return false;
      if (sub.id === 'sub-qpan' || sub.id === 'sub-hdtn-shl') return false;
      if (sub.id === 'sub-ai' && !activePeriodMeta.includeAiSubject) return false;
      const grades = level === 'THPT' ? ['10', '11', '12'] : ['6', '7', '8', '9'];
      return grades.some((grade) => (sub.defaultPeriods[grade] || 0) > 0);
    });

  const matchesSearch = (cls: ClassGroup) => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return true;
    const homeroomTeacher = cls.homeroomTeacherId ? teacherMap.get(cls.homeroomTeacherId) : undefined;
    return (
      cls.name.toLowerCase().includes(term) ||
      homeroomTeacher?.name.toLowerCase().includes(term) === true ||
      activeAssignments
        .filter((assignment) => assignment.classId === cls.id)
        .some((assignment) => teacherMap.get(assignment.teacherId)?.name.toLowerCase().includes(term))
    );
  };

  const getTeacherName = (teacherId?: string) => {
    const teacher = teacherId ? teacherMap.get(teacherId) : undefined;
    if (!teacher) return '';
    if (nameDisplayStyle === 'full_name') {
      return cleanDisplayName(teacher.name);
    }
    return cleanDisplayName(teacher.code) || cleanDisplayName(teacher.name);
  };

  const getAssignmentForSubject = (classId: string, subjectId: string) =>
    findAssignmentForComprehensiveCell(activeAssignments, classId, subjectId);

  const triggerPrint = (scope: 'ALL' | 'THPT' | 'THCS') => {
    setPrintScope(scope);
    setShowPrintMenu(false);
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const handleExportCurrentPeriodExcel = () => {
    setShowExcelMenu(false);
    exportComprehensiveExcel(
      config,
      departments,
      subjects,
      classes,
      teachers,
      activeAssignments,
      workloads,
      {
        periodTitle: activePeriodMeta.fullTitle,
        periodSubtitle: `${activePeriodMeta.semesterLabel} - NĂM HỌC ${displayAcademicYear} (Chương trình GDPT 2018)`,
        includeAiSubject: activePeriodMeta.includeAiSubject,
        includeGddpSubject: activePeriodMeta.includeGddpSubject,
        fileSuffix: activePeriod,
      }
    );
  };

  const handleExportAll4PeriodsExcel = () => {
    setShowExcelMenu(false);
    exportAllFourPeriodsComprehensiveExcel({
      config,
      departments,
      subjects,
      classes,
      teachers,
      periodAssignments: allPeriodAssignments,
    });
  };

  const levelsToRender: ('THPT' | 'THCS')[] = ['THPT', 'THCS'];

  const filteredChanges = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return periodChanges.filter((c) => {
      if (isThptView && c.level !== 'THPT') return false;
      if (isThcsView && c.level !== 'THCS') return false;
      if (!term) return true;
      const prevN = getTeacherName(c.prevTeacherId).toLowerCase();
      const nextN = getTeacherName(c.nextTeacherId).toLowerCase();
      return (
        c.className.toLowerCase().includes(term) ||
        c.subjectName.toLowerCase().includes(term) ||
        prevN.includes(term) ||
        nextN.includes(term)
      );
    });
  }, [periodChanges, searchTerm, isThptView, isThcsView, nameDisplayStyle]);

  return (
    <div className="w-full px-2 sm:px-4 lg:px-6 py-4 space-y-4 print:p-0 print:m-0 print:w-full print:max-w-none">
      {/* 4-Period Switcher Bar (Hidden in Print) */}
      <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2.5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Chọn giai đoạn phân công chuyên môn"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {COMPREHENSIVE_PERIOD_ORDER.map((periodKey) => {
              const meta = COMPREHENSIVE_PERIOD_META[periodKey];
              const isSelected = activePeriod === periodKey;
              return (
                <button
                  key={periodKey}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActivePeriod(periodKey);
                    setEditingCell(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>

          {activePeriodMeta.previousPeriodKey && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none whitespace-nowrap shrink-0">
                <input
                  type="checkbox"
                  checked={highlightChanges}
                  onChange={(e) => setHighlightChanges(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900 focus:ring-slate-500 cursor-pointer"
                />
                <span>Đánh dấu ô thay đổi</span>
              </label>

              <button
                type="button"
                onClick={() => setShowChangesDrawer((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <GitCompareArrows className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  Đối chiếu thay đổi ({periodChanges.length})
                </span>
                {showChangesDrawer ? (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Clean Unboxed Metadata Line */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 border-t border-slate-100 pt-2">
          <span className="font-semibold text-slate-700">{activePeriodMeta.fullTitle}</span>
          <span aria-hidden="true">·</span>
          <span>Cơ sở dữ liệu: {activePeriodMeta.sourceNote}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{classes.length} lớp học</span>
          {activePeriodMeta.previousPeriodKey && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {periodChanges.length} phân công thay đổi so với{' '}
                {COMPREHENSIVE_PERIOD_META[activePeriodMeta.previousPeriodKey].shortLabel.replace(/^\d+\.\s*/, '')}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Collapsible Period Comparison List */}
      {showChangesDrawer && activePeriodMeta.previousPeriodKey && (
        <div className="bg-white rounded-lg border border-slate-200 p-3 print:hidden">
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100">
            <h3 className="text-xs font-bold text-slate-900">
              Danh sách thay đổi so với{' '}
              {COMPREHENSIVE_PERIOD_META[activePeriodMeta.previousPeriodKey].shortLabel.replace(/^\d+\.\s*/, '')}{' '}
              ({filteredChanges.length} mục)
            </h3>
            <button
              type="button"
              onClick={() => setShowChangesDrawer(false)}
              className="text-xs text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
            >
              Thu gọn
            </button>
          </div>
          {filteredChanges.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">Không có thay đổi khớp với bộ lọc hiện tại.</p>
          ) : (
            <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-md">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="py-1.5 px-2.5 font-semibold w-12 text-center">STT</th>
                    <th className="py-1.5 px-2.5 font-semibold w-20">Lớp</th>
                    <th className="py-1.5 px-2.5 font-semibold w-16">Cấp</th>
                    <th className="py-1.5 px-2.5 font-semibold">Môn học</th>
                    <th className="py-1.5 px-2.5 font-semibold">Giáo viên trước</th>
                    <th className="py-1.5 px-2.5 font-semibold">Giáo viên mới</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredChanges.map((item, idx) => (
                    <tr key={`${item.classId}_${item.subjectId}`} className="hover:bg-slate-50">
                      <td className="py-1.5 px-2.5 text-center text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="py-1.5 px-2.5 font-semibold text-slate-900">{item.className}</td>
                      <td className="py-1.5 px-2.5 text-slate-500">{item.level}</td>
                      <td className="py-1.5 px-2.5 text-slate-700">{item.subjectName}</td>
                      <td className="py-1.5 px-2.5 text-slate-500">
                        {item.prevTeacherId ? getTeacherName(item.prevTeacherId) : 'Chưa phân công'}
                      </td>
                      <td className="py-1.5 px-2.5 font-semibold text-amber-800 flex items-center gap-1">
                        <ArrowRight className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>{item.nextTeacherId ? getTeacherName(item.nextTeacherId) : '—'}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Header Toolbar (Hidden completely in Print) */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm lớp, GVCN hoặc GVBM..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-7 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:outline-hidden focus:ring-1 focus:ring-indigo-500 w-48 sm:w-56"
            />
          </div>

          <select
            value={selectedGrade}
            onChange={(e) => {
              setSelectedGrade(e.target.value);
              if (e.target.value === 'THPT' || ['10', '11', '12'].includes(e.target.value)) {
                setPrintScope('THPT');
              } else if (e.target.value === 'THCS' || ['6', '7', '8', '9'].includes(e.target.value)) {
                setPrintScope('THCS');
              } else {
                setPrintScope('ALL');
              }
            }}
            className="text-xs bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 text-slate-700 focus:outline-hidden cursor-pointer"
          >
            <option value="ALL">Toàn trường ({classes.length} lớp: K6 - K12)</option>
            <option value="THPT">Điểm chính THPT ({classes.filter((c) => c.level === 'THPT').length} lớp: K10 - K12)</option>
            <option value="12">Khối 12 THPT ({classes.filter((c) => c.grade === '12').length} lớp)</option>
            <option value="11">Khối 11 THPT ({classes.filter((c) => c.grade === '11').length} lớp)</option>
            <option value="10">Khối 10 THPT ({classes.filter((c) => c.grade === '10').length} lớp)</option>
            <option value="THCS">Khối THCS ({classes.filter((c) => c.level === 'THCS').length} lớp: K6 - K9)</option>
            <option value="6">Khối 6 THCS ({classes.filter((c) => c.grade === '6').length} lớp)</option>
            <option value="7">Khối 7 THCS ({classes.filter((c) => c.grade === '7').length} lớp)</option>
            <option value="8">Khối 8 THCS ({classes.filter((c) => c.grade === '8').length} lớp)</option>
            <option value="9">Khối 9 THCS ({classes.filter((c) => c.grade === '9').length} lớp)</option>
          </select>

          <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[11px] text-slate-600">
            <span className="font-semibold text-slate-500">Tên GV:</span>
            <select
              value={nameDisplayStyle}
              onChange={(e) => setNameDisplayStyle(e.target.value as 'clean_code' | 'full_name')}
              className="bg-transparent font-bold text-slate-800 focus:outline-hidden cursor-pointer"
              title="Loại bỏ đuôi lớp chủ nhiệm và kiêm nhiệm giúp bảng thoáng mắt, dễ nhìn"
            >
              <option value="clean_code">Viết tắt gọn (Huy.TQ, Cường.LT)</option>
              <option value="full_name">Họ và tên đầy đủ (Trần Quốc Huy, Lê Thanh Cường)</option>
            </select>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 relative">
          <div className="hidden sm:flex items-center gap-1 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[11px] text-slate-600">
            <span className="font-semibold text-slate-500">Cỡ in:</span>
            <select
              value={printFontSize}
              onChange={(e) => setPrintFontSize(e.target.value as '6.8pt' | '7.2pt' | '7.8pt')}
              className="bg-transparent font-bold text-slate-800 focus:outline-hidden cursor-pointer"
              title="Chọn cỡ chữ khi in ra PDF/máy in"
            >
              <option value="6.8pt">6.8pt (Siêu gọn - không mất chữ)</option>
              <option value="7.2pt">7.2pt (Chuẩn A4 ngang)</option>
              <option value="7.8pt">7.8pt (Vừa vặn)</option>
            </select>
          </div>

          {/* Print Dropdown Button */}
          <div className="relative inline-block text-left">
            <div className="flex rounded-md">
              <button
                type="button"
                onClick={() => {
                  const scope = isThptView ? 'THPT' : isThcsView ? 'THCS' : 'ALL';
                  triggerPrint(scope);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-l-md text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="In Báo Cáo giai đoạn đang xem chuẩn A4 nằm ngang"
              >
                <Printer className="w-3.5 h-3.5 text-indigo-600" />
                <span>In Báo Cáo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExcelMenu(false);
                  setShowPrintMenu(!showPrintMenu);
                }}
                className="px-1.5 py-1.5 rounded-r-md text-slate-600 bg-slate-50 hover:bg-slate-100 border-y border-r border-slate-300 transition-colors cursor-pointer"
                title="Tùy chọn phạm vi in"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {showPrintMenu && (
              <div className="origin-top-right absolute right-0 mt-1 w-64 rounded-md shadow-lg bg-white ring-1 ring-black/10 z-50 py-1 text-xs">
                <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 border-b border-slate-100">
                  PHẠM VI IN ({activePeriodMeta.shortLabel.replace(/^\d+\.\s*/, '')})
                </div>
                <button
                  onClick={() => triggerPrint('THPT')}
                  className="w-full text-left px-3 py-2 text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-bold">In Cấp THPT (Khối 10 - 12)</div>
                    <div className="text-[10px] text-slate-500">Trọn vẹn 1 trang A4 nằm ngang</div>
                  </div>
                  {printScope === 'THPT' && <Check className="w-4 h-4 text-indigo-600" />}
                </button>
                <button
                  onClick={() => triggerPrint('THCS')}
                  className="w-full text-left px-3 py-2 text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-bold">In Cấp THCS (Khối 6 - 9)</div>
                    <div className="text-[10px] text-slate-500">Trọn vẹn 1 trang A4 nằm ngang</div>
                  </div>
                  {printScope === 'THCS' && <Check className="w-4 h-4 text-indigo-600" />}
                </button>
                <button
                  onClick={() => triggerPrint('ALL')}
                  className="w-full text-left px-3 py-2 text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 flex items-center justify-between border-t border-slate-100 cursor-pointer"
                >
                  <div>
                    <div className="font-bold">In Toàn Trường (Cả THPT & THCS)</div>
                    <div className="text-[10px] text-slate-500">Mỗi cấp học 1 trang A4 ngang riêng</div>
                  </div>
                  {printScope === 'ALL' && <Check className="w-4 h-4 text-indigo-600" />}
                </button>
              </div>
            )}
          </div>

          {/* Excel Export Split Button */}
          <div className="relative inline-block text-left">
            <div className="flex rounded-md">
              <button
                type="button"
                onClick={handleExportCurrentPeriodExcel}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-l-md text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Tải tệp Excel cho bảng phân công đang xem"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Xuất Excel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPrintMenu(false);
                  setShowExcelMenu(!showExcelMenu);
                }}
                className="px-1.5 py-1.5 rounded-r-md text-white bg-emerald-700 hover:bg-emerald-800 border-l border-emerald-500 transition-colors cursor-pointer"
                title="Tùy chọn xuất Excel"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {showExcelMenu && (
              <div className="origin-top-right absolute right-0 mt-1 w-72 rounded-md shadow-lg bg-white ring-1 ring-black/10 z-50 py-1 text-xs">
                <button
                  type="button"
                  onClick={handleExportCurrentPeriodExcel}
                  className="w-full text-left px-3 py-2 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 cursor-pointer"
                >
                  <div className="font-bold">Xuất bảng đang xem</div>
                  <div className="text-[10px] text-slate-500">{activePeriodMeta.fullTitle}</div>
                </button>
                <button
                  type="button"
                  onClick={handleExportAll4PeriodsExcel}
                  className="w-full text-left px-3 py-2 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 border-t border-slate-100 cursor-pointer"
                >
                  <div className="font-bold">Xuất trọn bộ 4 bảng (1 file Excel)</div>
                  <div className="text-[10px] text-slate-500">
                    Đầu năm, Cuối HK1, Đầu HK2, Cuối HK2 + Sheet đối chiếu
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Screen View Header Card (Only visible on web screen, NOT printed) */}
      <div className="bg-white rounded-lg border border-slate-200 p-3.5 print:hidden">
        <div className="flex justify-between items-start text-xs uppercase font-bold text-slate-700 mb-2">
          <div className="text-left">
            <div className="text-[11px] text-slate-500">{config.subTitle}</div>
            <div className="text-indigo-950 font-extrabold">{config.schoolName}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-500">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div className="font-normal normal-case text-[11px] text-slate-600">Độc lập - Tự do - Hạnh phúc</div>
          </div>
        </div>

        <div className="text-center">
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 uppercase tracking-tight">
            BẢNG TỔNG HỢP PHÂN CÔNG CHUYÊN MÔN GIẢNG DẠY — {activePeriodMeta.fullTitle}
          </h2>
          <p className="text-[11px] text-slate-600 font-semibold mt-0.5">
            {activePeriodMeta.semesterLabel} - NĂM HỌC {displayAcademicYear} (Chương trình GDPT 2018)
          </p>
        </div>
      </div>

      {/* Official Table Sections */}
      {levelsToRender.map((level, levelIdx) => {
        const isThpt = level === 'THPT';
        const isHiddenInPrint =
          (printScope === 'THPT' && !isThpt) ||
          (printScope === 'THCS' && isThpt);

        const levelClasses = classes.filter(
          (cls) =>
            cls.level === level &&
            matchesSearch(cls) &&
            (selectedGrade === 'ALL' || selectedGrade === level || cls.grade === selectedGrade)
        );

        if (levelClasses.length === 0) return null;

        const levelSubjects = getSubjectsForLevel(level);

        return (
          <div
            key={`${activePeriod}_${level}`}
            style={{ ['--print-font-size' as string]: printFontSize }}
            className={`w-full bg-white rounded-lg border border-slate-200 p-3 print:p-0 print:border-none print:shadow-none print:m-0 comprehensive-print-container ${
              isHiddenInPrint ? 'print:hidden' : ''
            } ${levelIdx > 0 && printScope === 'ALL' ? 'print-page-break' : ''}`}
          >
            {/* FORMAL VIETNAMESE ADMINISTRATIVE HEADER (Print Only) */}
            <div className="hidden print:block mb-2 font-['Times_New_Roman',serif] text-black">
              <table className="w-full border-none mb-1 text-black" style={{ borderCollapse: 'collapse' }}>
                <tbody>
                  <tr className="align-top">
                    <td className="w-1/2 text-center p-0 border-none" style={{ border: 'none' }}>
                      <div className="text-[10pt] uppercase tracking-normal" style={{ fontSize: '10pt', fontWeight: 'normal' }}>
                        SỞ GIÁO DỤC VÀ ĐÀO TẠO ĐỒNG THÁP
                      </div>
                      <div className="text-[10pt] uppercase font-bold tracking-tight" style={{ fontSize: '10pt', fontWeight: 'bold' }}>
                        TRƯỜNG THCS VÀ THPT ĐỐC BINH KIỀU
                      </div>
                      <div className="w-28 mx-auto my-0.5 border-b border-black" style={{ width: '120px', margin: '2px auto', borderBottom: '1px solid black' }}></div>
                    </td>
                    <td className="w-1/2 text-center p-0 border-none" style={{ border: 'none' }}>
                      <div className="text-[10pt] uppercase font-bold" style={{ fontSize: '10pt', fontWeight: 'bold' }}>
                        CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                      </div>
                      <div className="text-[10pt] font-bold" style={{ fontSize: '10pt', fontWeight: 'bold' }}>
                        Độc lập - Tự do - Hạnh phúc
                      </div>
                      <div className="w-36 mx-auto my-0.5 border-b border-black" style={{ width: '150px', margin: '2px auto', borderBottom: '1.2px solid black' }}></div>
                      <div className="text-[9pt] italic font-normal mt-0.5" style={{ fontSize: '9pt', fontStyle: 'italic' }}>
                        Đồng Tháp, ngày ..... tháng ..... năm 2026
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="text-center my-1.5">
                <h1 className="text-[12pt] font-bold uppercase tracking-wide" style={{ fontSize: '12pt', fontWeight: 'bold' }}>
                  BẢNG TỔNG HỢP PHÂN CÔNG CHUYÊN MÔN GIẢNG DẠY ({activePeriodMeta.fullTitle})
                </h1>
                <div className="text-[10pt] font-bold uppercase mt-0.5" style={{ fontSize: '10pt', fontWeight: 'bold' }}>
                  {isThpt ? 'CẤP TRUNG HỌC PHỔ THÔNG (KHỐI 10 - 12)' : 'CẤP TRUNG HỌC CƠ SỞ (KHỐI 6 - 9)'}
                </div>
                <div className="text-[8.5pt] italic text-slate-700" style={{ fontSize: '8.5pt', fontStyle: 'italic' }}>
                  {activePeriodMeta.semesterLabel} - Năm học {displayAcademicYear} (Chương trình GDPT 2018)
                </div>
              </div>
            </div>

            {/* Screen Level Title (Clean hairline divider, no border-l-4) */}
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 mb-2.5 border-b border-slate-100 print:hidden">
              <div className="flex flex-wrap items-baseline gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  {isThpt ? 'Khối 10 – 12 (Cấp THPT)' : 'Khối 6 – 9 (Cấp THCS)'}
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {levelClasses.length} lớp · {levelSubjects.length} môn học
                </span>
              </div>
              {activePeriodMeta.isEditable && isAdmin && (
                <span className="text-[11px] text-slate-500">
                  Nhấp vào ô môn học để điều chỉnh giáo viên đầu năm
                </span>
              )}
              {!activePeriodMeta.isEditable && (
                <span className="text-[11px] text-slate-500">
                  Tự động đồng bộ từ {activePeriod === 'CUOI_HK1' ? 'Thời khóa biểu HK1' : 'Dự thảo phân công mới'}
                </span>
              )}
            </div>

            {/* DATA TABLE */}
            <div className="overflow-x-auto border border-slate-300 rounded-lg comprehensive-print-table-wrapper print:overflow-visible print:border-none print:rounded-none">
              <table className="w-full text-xs text-left border-collapse comprehensive-print-table print:w-full print:table-fixed print:min-w-0">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 print:bg-slate-200">
                    <th className="p-1 border border-slate-300 text-center w-7 print:w-[2.4%] text-[10px] print:text-[7pt]">STT</th>
                    <th className="p-1 border border-slate-300 text-center w-10 print:w-[4.6%] text-[10px] print:text-[7pt]">Lớp</th>
                    <th className="p-1 border border-slate-300 text-center w-9 print:w-[2.8%] text-[10px] print:text-[7pt]">Sĩ số</th>
                    <th className="p-1 border border-slate-300 text-left w-28 print:w-[8%] text-[10px] print:text-[7pt] print:text-center">GV Chủ Nhiệm</th>
                    {levelSubjects.map((sub) => (
                      <th
                        key={sub.id}
                        className={`p-1 border border-slate-300 text-center font-bold whitespace-nowrap text-[10px] print:text-[7pt] print:font-bold ${
                          sub.id === 'sub-ai'
                            ? 'bg-indigo-50 text-indigo-950 print:bg-slate-200 print:text-black'
                            : 'text-slate-900'
                        }`}
                        style={{
                          width: isThpt
                            ? activePeriodMeta.includeAiSubject
                              ? '3.9%'
                              : '4.2%'
                            : activePeriodMeta.includeAiSubject
                            ? '5.4%'
                            : '5.8%',
                        }}
                      >
                        <div>{sub.shortName}</div>
                        <div className="text-[8px] print:text-[6pt] text-slate-500 print:text-black font-normal tabular-nums">
                          {sub.defaultPeriods[isThpt ? '10' : '6'] || 0}t
                        </div>
                      </th>
                    ))}
                    {isThpt &&
                      ['CĐ1', 'CĐ2', 'CĐ3'].map((topic) => (
                        <th
                          key={topic}
                          className="p-1 border border-slate-300 text-center bg-sky-50 text-sky-950 text-[10px] print:bg-slate-200 print:text-black print:text-[7pt] font-bold"
                          style={{ width: '5%' }}
                        >
                          {topic}
                          <div className="text-[8px] print:text-[6pt] font-normal text-sky-700 print:text-black">
                            C.Đề
                          </div>
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300">
                  {levelClasses.map((cls, idx) => {
                    const hrTeacher = cls.homeroomTeacherId ? teacherMap.get(cls.homeroomTeacherId) : undefined;
                    return (
                      <tr key={cls.id} className="hover:bg-slate-50 print:bg-transparent">
                        <td className="p-1 border border-slate-300 text-center font-medium text-slate-600 print:text-black text-[10px] print:text-[7pt] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="p-1 border border-slate-300 text-center font-extrabold text-indigo-900 print:text-black text-xs print:text-[7.5pt]">
                          {cls.name}
                        </td>
                        <td className="p-1 border border-slate-300 text-center font-bold text-slate-800 print:text-black text-[10px] print:text-[7pt] tabular-nums">
                          {cls.studentCount || 0}
                        </td>
                        <td className="p-1 border border-slate-300 text-left print:text-center">
                          {hrTeacher ? (
                            <span className="font-bold text-slate-900 print:text-black text-[10px] print:text-[var(--print-font-size)] print:whitespace-normal print:break-words">
                              <span className="print:hidden">
                                {nameDisplayStyle === 'full_name'
                                  ? cleanDisplayName(hrTeacher.name)
                                  : cleanDisplayName(hrTeacher.code) || cleanDisplayName(hrTeacher.name)}
                              </span>
                              <span className="hidden print:inline">
                                {cleanDisplayName(hrTeacher.code) || cleanDisplayName(hrTeacher.name)}
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[9px] print:text-[6.5pt]">—</span>
                          )}
                        </td>

                        {levelSubjects.map((sub) => {
                          const periods = sub.defaultPeriods[cls.grade] || 0;
                          const assignment = getAssignmentForSubject(cls.id, sub.id);
                          const assignedTeacher = assignment ? teacherMap.get(assignment.teacherId) : null;
                          const displayedTeacher =
                            assignedTeacher ||
                            (!isThpt && sub.id === 'sub-shl' && cls.homeroomTeacherId
                              ? teacherMap.get(cls.homeroomTeacherId)
                              : null);
                          const isEditing = editingCell?.classId === cls.id && editingCell?.subjectId === sub.id;
                          const changeInfo = changedCellMap.get(`${cls.id}_${sub.id}`);
                          const isChangedHighlighted = Boolean(highlightChanges && changeInfo);

                          if (periods === 0) {
                            return (
                              <td
                                key={sub.id}
                                className="p-0.5 border border-slate-300 text-center bg-slate-100/60 print:bg-transparent text-slate-300 print:text-slate-400 text-[9px] print:text-[6.5pt]"
                              >
                                —
                              </td>
                            );
                          }

                          const canEditThisCell = activePeriodMeta.isEditable && isAdmin;
                          const prevTeacherDisplay = changeInfo?.prevTeacherId
                            ? getTeacherName(changeInfo.prevTeacherId)
                            : 'Chưa PC';
                          const cellTooltip = changeInfo
                            ? `Thay đổi: ${prevTeacherDisplay} -> ${displayedTeacher ? getTeacherName(displayedTeacher.id) : '—'}`
                            : canEditThisCell
                            ? 'Bấm để gán giáo viên'
                            : 'Đồng bộ tự động từ TKB / Dự thảo';

                          return (
                            <td
                              key={sub.id}
                              onClick={() => {
                                if (canEditThisCell) {
                                  setEditingCell({ classId: cls.id, subjectId: sub.id });
                                } else if (activePeriodMeta.isEditable && !isAdmin) {
                                  onPromptAdminLogin?.();
                                }
                              }}
                              className={`p-0.5 border border-slate-300 text-center transition-colors ${
                                isChangedHighlighted ? 'bg-amber-50/90 print:bg-transparent' : ''
                              } ${canEditThisCell ? 'cursor-pointer hover:bg-indigo-50/40' : 'cursor-default'}`}
                              title={cellTooltip}
                            >
                              {isEditing && canEditThisCell ? (
                                <select
                                  autoFocus
                                  value={assignedTeacher?.id || ''}
                                  onChange={(e) => {
                                    if (e.target.value) onAssignTeacher(cls.id, sub.id, e.target.value);
                                    setEditingCell(null);
                                  }}
                                  onBlur={() => setEditingCell(null)}
                                  className="text-[10px] p-0.5 border border-indigo-500 rounded bg-white w-full print:hidden"
                                >
                                  <option value="">-- Bỏ gán --</option>
                                  {teachers
                                    .filter((t) => t.primarySubjectId === sub.id || t.departmentId === sub.departmentId)
                                    .map((t) => (
                                      <option key={t.id} value={t.id}>
                                        {cleanDisplayName(t.name)} ({cleanDisplayName(t.code)})
                                      </option>
                                    ))}
                                </select>
                              ) : null}

                              {displayedTeacher ? (
                                <span
                                  className={`font-bold print:text-black text-[10px] print:text-[var(--print-font-size)] block truncate print:whitespace-normal print:overflow-visible print:break-words leading-tight ${
                                    isChangedHighlighted ? 'text-amber-900' : 'text-indigo-950'
                                  }`}
                                >
                                  {isChangedHighlighted && (
                                    <span className="text-amber-700 mr-0.5 print:hidden" aria-label="Đã điều chỉnh">
                                      *
                                    </span>
                                  )}
                                  {nameDisplayStyle === 'full_name'
                                    ? cleanDisplayName(displayedTeacher.name)
                                    : cleanDisplayName(displayedTeacher.code) || cleanDisplayName(displayedTeacher.name)}
                                </span>
                              ) : lockedSet.has(`${cls.id}_${sub.id}`) ? (
                                <span className="text-amber-800/80 print:text-slate-500 font-medium text-[9px] print:text-[6.5pt]">
                                  Khóa
                                </span>
                              ) : (
                                <span className="text-slate-300 print:text-slate-400 text-[9px] print:text-[6.5pt]">
                                  —
                                </span>
                              )}
                            </td>
                          );
                        })}

                        {isThpt &&
                          (['cd1', 'cd2', 'cd3'] as const).map((topicKey) => {
                            const topic = cls.specialTopics?.[topicKey];
                            return (
                              <td
                                key={topicKey}
                                className="p-0.5 border border-slate-300 text-center bg-sky-50/50 print:bg-transparent"
                              >
                                {topic ? (
                                  <div className="leading-tight">
                                    <div className="text-[9px] print:text-[6.2pt] font-medium text-sky-800 print:text-slate-800 truncate print:whitespace-normal print:overflow-visible print:break-words">
                                      {topic.title}
                                    </div>
                                    <div className="text-[10px] print:text-[var(--print-font-size)] font-black text-sky-950 print:text-black truncate print:whitespace-normal print:overflow-visible print:break-words">
                                      {getTeacherName(topic.teacherId)}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-300 print:text-slate-400 text-[9px] print:text-[6.5pt]">
                                    —
                                  </span>
                                )}
                              </td>
                            );
                          })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* FORMAL SIGNATURES FOR PRINT */}
            <div className="hidden print:block mt-3 pt-1 border-t border-black text-black font-['Times_New_Roman',serif]">
              <div className="grid grid-cols-2 text-center text-[9.5pt]">
                <div>
                  <div className="font-bold uppercase mb-12">NGƯỜI LẬP BẢNG</div>
                  <div className="font-bold">{displayVicePrincipal}</div>
                </div>
                <div>
                  <div className="italic text-[8.5pt] mb-0.5">
                    Đồng Tháp, ngày ..... tháng ..... năm 2026
                  </div>
                  <div className="font-bold uppercase mb-12">HIỆU TRƯỞNG</div>
                  <div className="font-bold">{config.principalName}</div>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Screen Footer Signatures Card */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 print:hidden">
        <div className="grid grid-cols-2 text-center text-xs font-semibold text-slate-800">
          <div>
            <div className="uppercase font-bold text-slate-900 mb-8">NGƯỜI LẬP BẢNG</div>
            <div className="font-bold text-slate-900">{displayVicePrincipal}</div>
          </div>
          <div>
            <div className="italic text-slate-500 font-normal mb-1">
              Đốc Binh Kiều, ngày ..... tháng ..... năm 2026
            </div>
            <div className="uppercase font-bold text-slate-900 mb-8">HIỆU TRƯỞNG</div>
            <div className="font-extrabold text-slate-900">{config.principalName}</div>
          </div>
        </div>
      </div>
    </div>
  );
};

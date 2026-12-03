import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  SchoolConfig,
  Teacher,
  Department,
  ClassGroup,
  Subject,
  SchoolTimetable,
} from '../types';
import { calculateAllActualWorkloads } from '../utils/actualTeachingHoursHelper';
import {
  ExamProctoringPeriodsMap,
  formatPeriodNumber,
} from '../utils/examProctoringPeriodsHelper';
import {
  OvertimeRatesPayload,
  UnauthorizedAdminError,
  fetchOvertimeRates,
  loginAdminOnServer,
  uploadOvertimeRatesExcel,
  resetOvertimeRatesOverride,
} from '../utils/adminSessionHelper';
import {
  ANNUAL_OVERTIME_CAP_PERIODS,
  PayrollRateMode,
  TeacherOvertimePayrollRow,
  buildOvertimePayrollRows,
  exportOvertimePayrollExcel,
  formatVnd,
} from '../utils/overtimePayrollHelper';
import {
  Lock,
  ShieldCheck,
  Search,
  FileSpreadsheet,
  Upload,
  RotateCcw,
  ArrowUpDown,
  AlertTriangle,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Info,
  KeyRound,
} from 'lucide-react';

interface OvertimePayrollViewProps {
  config: SchoolConfig;
  teachers: Teacher[];
  departments: Department[];
  classes: ClassGroup[];
  subjects: Subject[];
  weeklyTimetables?: Record<number, SchoolTimetable>;
  timetable?: SchoolTimetable;
  currentWeek?: number;
  proctoringPeriods?: ExamProctoringPeriodsMap;
  officialGddpAiRevision?: number;
  isAdmin: boolean;
  onShowToast?: (msg: string) => void;
}

type CampusScopeFilter = 'ALL' | 'THPTDBK' | 'THCSDBK' | 'THCSTK';
type StatusFilter = 'SURPLUS' | 'ALL_PAYROLL' | 'DEFICIT' | 'BGH_EXCLUDED';
type SortField = 'AMOUNT' | 'SURPLUS' | 'RATE' | 'NAME';
type SortDir = 'DESC' | 'ASC';

const ADJUSTMENT_STORAGE_KEY = 'docbinhkieu_actual_teaching_hours_adjustments_v1';

export const OvertimePayrollView: React.FC<OvertimePayrollViewProps> = ({
  config,
  teachers,
  departments,
  classes,
  subjects,
  weeklyTimetables,
  timetable,
  currentWeek = 35,
  proctoringPeriods,
  officialGddpAiRevision = 0,
  isAdmin,
  onShowToast,
}) => {
  // Server-protected payroll rates state
  const [ratesPayload, setRatesPayload] = useState<OvertimeRatesPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [needsServerAuth, setNeedsServerAuth] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Inline re-auth unlock state if admin session token expired / missing
  const [unlockPassword, setUnlockPassword] = useState('');
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [isUnlocking, setIsUnlocking] = useState(false);

  // View controls
  const [campusScope, setCampusScope] = useState<CampusScopeFilter>('ALL');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('SURPLUS');
  const [searchTerm, setSearchTerm] = useState('');
  const [rateMode, setRateMode] = useState<PayrollRateMode>('OVERTIME_150');
  const [applyCap200, setApplyCap200] = useState<boolean>(true);
  const [sortField, setSortField] = useState<SortField>('AMOUNT');
  const [sortDir, setSortDir] = useState<SortDir>('DESC');
  const [expandedTeacherId, setExpandedTeacherId] = useState<string | null>(null);
  const [showFormulaNotes, setShowFormulaNotes] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Defensive check: never fetch or render confidential payroll if not admin
  const loadRatesFromServer = async () => {
    if (!isAdmin) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const payload = await fetchOvertimeRates();
      setRatesPayload(payload);
      setNeedsServerAuth(false);
    } catch (err) {
      if (err instanceof UnauthorizedAdminError) {
        setNeedsServerAuth(true);
        setRatesPayload(null);
      } else {
        setLoadError(err instanceof Error ? err.message : 'Không thể tải dữ liệu chi trả.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadRatesFromServer();
    } else {
      setRatesPayload(null);
      setNeedsServerAuth(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUnlocking) return;
    const clean = unlockPassword.trim();
    if (!clean) {
      setUnlockError('Vui lòng nhập mật khẩu Quản trị viên.');
      return;
    }
    setIsUnlocking(true);
    setUnlockError('');
    const res = await loginAdminOnServer(clean);
    setIsUnlocking(false);
    if (res.ok === false) {
      setUnlockError(res.error);
      return;
    }
    setUnlockPassword('');
    await loadRatesFromServer();
    onShowToast?.('Đã xác thực phiên bảo mật bảng tính tiền thừa giờ.');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      onShowToast?.('Vui lòng chọn tệp Excel định dạng .xlsx.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onShowToast?.('Tệp Excel vượt quá giới hạn 5 MB.');
      return;
    }
    setIsUploading(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không thể đọc tệp đã chọn.'));
        reader.readAsDataURL(file);
      });
      const updated = await uploadOvertimeRatesExcel(file.name, base64Data);
      setRatesPayload(updated);
      onShowToast?.(`Đã cập nhật bảng đơn giá từ tệp "${file.name}" (${updated.records.length} giáo viên).`);
    } catch (err) {
      if (err instanceof UnauthorizedAdminError) {
        setNeedsServerAuth(true);
        setRatesPayload(null);
      } else {
        onShowToast?.(err instanceof Error ? err.message : 'Lỗi cập nhật tệp Excel.');
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleRestoreDefaultFile = async () => {
    setIsUploading(true);
    try {
      const restored = await resetOvertimeRatesOverride();
      setRatesPayload(restored);
      onShowToast?.(`Đã khôi phục bảng đơn giá gốc "${restored.sourceFile}".`);
    } catch (err) {
      if (err instanceof UnauthorizedAdminError) {
        setNeedsServerAuth(true);
        setRatesPayload(null);
      } else {
        onShowToast?.(err instanceof Error ? err.message : 'Lỗi khôi phục dữ liệu gốc.');
      }
    } finally {
      setIsUploading(false);
    }
  };

  // Read manual adjustments synced with WeeklyTeachingLogView
  const manualAdjustments = useMemo<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(ADJUSTMENT_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore parse error
    }
    return {};
  }, []);

  // Authoritative Full-Year (Weeks 1 -> 35) workloads
  const fullYearWorkloads = useMemo(() => {
    if (!isAdmin || !ratesPayload) return [];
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
      manualAdjustments,
      1,
      35,
      proctoringPeriods
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isAdmin,
    ratesPayload,
    currentWeek,
    teachers,
    departments,
    classes,
    subjects,
    config,
    weeklyTimetables,
    timetable,
    manualAdjustments,
    proctoringPeriods,
    officialGddpAiRevision,
  ]);

  const { rows: allPayrollRows, summary } = useMemo(() => {
    if (!ratesPayload) {
      return {
        rows: [] as TeacherOvertimePayrollRow[],
        summary: {
          totalTeachers: 0,
          matchedTeachersCount: 0,
          bghExcludedCount: 0,
          bghSurplusPeriodsTotal: 0,
          surplusTeacherCount: 0,
          deficitTeacherCount: 0,
          exactTeacherCount: 0,
          overCapTeacherCount: 0,
          rawSurplusPeriods: 0,
          totalPayablePeriods: 0,
          totalAmountVnd: 0,
          campuses: [],
        },
      };
    }
    return buildOvertimePayrollRows(fullYearWorkloads, ratesPayload, rateMode, applyCap200, manualAdjustments);
  }, [fullYearWorkloads, ratesPayload, rateMode, applyCap200, manualAdjustments]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = allPayrollRows.filter((row) => {
      if (campusScope !== 'ALL' && row.campus !== campusScope) return false;
      if (selectedDeptId !== 'ALL' && row.departmentId !== selectedDeptId) return false;

      if (statusFilter === 'SURPLUS') {
        if (row.isBGH || row.rawBalancePeriods <= 0) return false;
      } else if (statusFilter === 'ALL_PAYROLL') {
        if (row.isBGH) return false;
      } else if (statusFilter === 'DEFICIT') {
        if (row.isBGH || row.rawBalancePeriods >= 0) return false;
      } else if (statusFilter === 'BGH_EXCLUDED') {
        if (!row.isBGH) return false;
      }

      if (q) {
        const hay = `${row.teacherName} ${row.teacherCode} ${row.departmentName} ${row.campusLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'AMOUNT') {
        cmp = a.totalAmountVnd - b.totalAmountVnd || a.rawBalancePeriods - b.rawBalancePeriods;
      } else if (sortField === 'SURPLUS') {
        cmp = a.rawBalancePeriods - b.rawBalancePeriods;
      } else if (sortField === 'RATE') {
        cmp = a.appliedUnitRate - b.appliedUnitRate;
      } else {
        cmp = a.teacherName.localeCompare(b.teacherName, 'vi');
      }
      return sortDir === 'DESC' ? -cmp : cmp;
    });

    return sorted;
  }, [allPayrollRows, campusScope, selectedDeptId, statusFilter, searchTerm, sortField, sortDir]);

  const filteredTotals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        if (r.rawBalancePeriods > 0) acc.rawSurplus += r.rawBalancePeriods;
        acc.payable += r.payablePeriods;
        acc.amount += r.totalAmountVnd;
        return acc;
      },
      { rawSurplus: 0, payable: 0, amount: 0 }
    );
  }, [filteredRows]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'DESC' ? 'ASC' : 'DESC'));
    } else {
      setSortField(field);
      setSortDir(field === 'NAME' ? 'ASC' : 'DESC');
    }
  };

  const handleExport = async () => {
    if (isExporting || allPayrollRows.length === 0) return;
    setIsExporting(true);
    try {
      await exportOvertimePayrollExcel(
        allPayrollRows,
        summary,
        config.academicYear || '2026 - 2027',
        rateMode,
        applyCap200
      );
      onShowToast?.('Đã xuất file Excel bảng tính tiền thừa giờ (Bảo mật BGH).');
    } catch {
      onShowToast?.('Không thể xuất file Excel. Vui lòng thử lại.');
    } finally {
      setIsExporting(false);
    }
  };

  if (!isAdmin) {
    return null;
  }

  // Server authentication gate if token is absent or expired
  if (needsServerAuth) {
    return (
      <div className="max-w-md mx-auto my-14 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-7">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Xác thực khu vực Bảo mật</h2>
            <p className="text-xs text-slate-500">
              Bảng tiền thừa giờ chỉ dành riêng cho tài khoản Quản trị viên
            </p>
          </div>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed mb-4">
          Dữ liệu lương và đơn giá 1 tiết thừa giờ được bảo vệ trên máy chủ. Vui lòng nhập lại mật khẩu Quản trị viên để mở khóa phiên làm việc.
        </p>
        <form onSubmit={handleUnlockSubmit} className="space-y-3">
          <div className="relative">
            <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type={showUnlockPassword ? 'text' : 'password'}
              value={unlockPassword}
              onChange={(e) => {
                setUnlockPassword(e.target.value);
                if (unlockError) setUnlockError('');
              }}
              placeholder="Nhập mật khẩu Quản trị viên..."
              className="w-full pl-9 pr-10 py-2 bg-slate-50 border border-slate-300 focus:border-slate-900 focus:bg-white rounded-lg text-sm font-mono text-slate-900 outline-none"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShowUnlockPassword((v) => !v)}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
              title={showUnlockPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            >
              {showUnlockPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {unlockError && (
            <p className="text-xs font-medium text-rose-600 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{unlockError}</span>
            </p>
          )}
          <button
            type="submit"
            disabled={isUnlocking}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
          >
            {isUnlocking ? 'Đang xác thực...' : 'Mở khóa Bảng Tiền Thừa Giờ'}
          </button>
        </form>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="w-full px-3 sm:px-5 lg:px-6 py-12 text-center text-sm text-slate-500">
        Đang tải và đối chiếu bảng tính tiền thừa giờ toàn trường...
      </div>
    );
  }

  if (loadError || !ratesPayload) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white border border-rose-200 rounded-xl p-6 text-center">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
        <h3 className="text-sm font-bold text-slate-900 mb-1">Không thể tải bảng đơn giá thừa giờ</h3>
        <p className="text-xs text-slate-600 mb-4">{loadError || 'Đã xảy ra lỗi không xác định.'}</p>
        <button
          onClick={loadRatesFromServer}
          className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <div className="w-full px-3 sm:px-5 lg:px-6 py-4 space-y-4">
      {/* Top Confidential Admin Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 mb-1">
            <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Khu vực Bảo mật — Chỉ tài khoản Quản trị viên được phép xem</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            Bảng Dự Toán & Chi Trả Tiền Dạy Thừa Giờ Toàn Trường
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Đối chiếu số tiết thực dạy cả năm (Tuần 1 → 35, đã gồm kiêm nhiệm, coi KT/BDHSG/TN và trừ tiết KT định kỳ) với bảng lương{' '}
            <span className="font-medium text-slate-700">{ratesPayload.sourceFile}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer transition-colors disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5 text-slate-500" />
            <span>{isUploading ? 'Đang xử lý...' : 'Cập nhật bảng đơn giá (.xlsx)'}</span>
          </button>

          {ratesPayload.isOverride && (
            <button
              type="button"
              onClick={handleRestoreDefaultFile}
              disabled={isUploading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Khôi phục file gốc</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer transition-colors disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{isExporting ? 'Đang xuất...' : 'Xuất Excel Bảo mật'}</span>
          </button>
        </div>
      </div>

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Tổng tiền thừa giờ toàn trường
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {formatVnd(summary.totalAmountVnd)}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.surplusTeacherCount} / {summary.matchedTeachersCount} GV hưởng thừa giờ (
            {rateMode === 'OVERTIME_150' ? 'Đơn giá 150%' : 'Đơn giá 100%'})
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Tổng số tiết thừa giờ thanh toán
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {formatPeriodNumber(summary.totalPayablePeriods)} tiết
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.overCapTeacherCount > 0
              ? `Có ${summary.overCapTeacherCount} GV vượt trần 200t (Tổng thực thừa: ${formatPeriodNumber(summary.rawSurplusPeriods)}t)`
              : `Không có GV nào vượt trần ${ANNUAL_OVERTIME_CAP_PERIODS} tiết/năm (TT 21/2025)`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Cấp THPT (Đốc Binh Kiều)
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {formatVnd(summary.campuses.find((c) => c.campus === 'THPTDBK')?.totalAmountVnd ?? 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.campuses.find((c) => c.campus === 'THPTDBK')?.surplusTeacherCount ?? 0} GV thừa giờ &bull;{' '}
            {formatPeriodNumber(summary.campuses.find((c) => c.campus === 'THPTDBK')?.payablePeriods ?? 0)} tiết
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Cấp THCS (2 điểm trường)
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {formatVnd(
              (summary.campuses.find((c) => c.campus === 'THCSDBK')?.totalAmountVnd ?? 0) +
                (summary.campuses.find((c) => c.campus === 'THCSTK')?.totalAmountVnd ?? 0)
            )}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            ĐBK: {formatVnd(summary.campuses.find((c) => c.campus === 'THCSDBK')?.totalAmountVnd ?? 0)} &bull; TK:{' '}
            {formatVnd(summary.campuses.find((c) => c.campus === 'THCSTK')?.totalAmountVnd ?? 0)}
          </div>
        </div>
      </div>

      {/* Filters & Regulation Mode Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Campus segmented tabs */}
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {(
              [
                { id: 'ALL', label: 'Toàn trường' },
                { id: 'THPTDBK', label: 'THPT Đốc Binh Kiều' },
                { id: 'THCSDBK', label: 'THCS Đốc Binh Kiều' },
                { id: 'THCSTK', label: 'THCS Tân Kiều' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCampusScope(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  campusScope === opt.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Search, Department, Status & Mode */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none min-w-[210px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm giáo viên, tổ chuyên môn..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>

            <select
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-slate-900"
            >
              <option value="ALL">Tất cả tổ chuyên môn</option>
              {departments
                .filter((d) => d.id !== 'dept-bgh')
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-700 font-medium focus:outline-none focus:border-slate-900"
            >
              <option value="SURPLUS">GV có thừa giờ ({summary.surplusTeacherCount} GV)</option>
              <option value="ALL_PAYROLL">Tất cả GV bảng lương ({summary.matchedTeachersCount} GV)</option>
              <option value="DEFICIT">GV thiếu giờ ({summary.deficitTeacherCount} GV)</option>
              <option value="BGH_EXCLUDED">Ban Giám hiệu (Loại trừ {summary.bghExcludedCount})</option>
            </select>
          </div>
        </div>

        {/* Calculation Method & Legal Footnote Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Mức tính:</span>
              <select
                value={rateMode}
                onChange={(e) => setRateMode(e.target.value as PayrollRateMode)}
                className="px-2 py-1 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-md text-slate-800"
              >
                <option value="OVERTIME_150">Tiền 1 tiết thừa giờ (150% — TT 21/2025)</option>
                <option value="REGULAR_100">Tiền 1 tiết dạy thông thường (100%)</option>
              </select>
            </div>

            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyCap200}
                onChange={(e) => setApplyCap200(e.target.checked)}
                className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>Áp dụng trần tối đa {ANNUAL_OVERTIME_CAP_PERIODS} tiết/năm (TT 21/2025)</span>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setShowFormulaNotes((v) => !v)}
            className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Căn cứ tính lương & ghi chú bảng lương</span>
            {showFormulaNotes ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {showFormulaNotes && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">
              Thông số từ bảng tính ({ratesPayload.sourceFile}):
            </div>
            <div className="tabular-nums">
              Lương cơ sở: <strong>{formatVnd(ratesPayload.params.baseSalary)}</strong> &bull; Số tuần giảng dạy:{' '}
              <strong>{ratesPayload.params.teachingWeeks} tuần</strong> &bull; Số tuần làm việc:{' '}
              <strong>{ratesPayload.params.workingWeeks} tuần</strong> &bull; Tỷ lệ thừa giờ:{' '}
              <strong>{Math.round(ratesPayload.params.overtimeMultiplier * 100)}%</strong> &bull; ĐM chuẩn: THCS{' '}
              {ratesPayload.params.standardThcs}t, THPT {ratesPayload.params.standardThpt}t
            </div>
            {ratesPayload.notes.map((n, idx) => (
              <div key={idx}>{n}</div>
            ))}
          </div>
        )}
      </div>

      {/* Main Payroll Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                <th className="py-2.5 px-3 text-center w-10">STT</th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('NAME')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Giáo viên / Tổ chuyên môn</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">Điểm trường</th>
                <th className="py-2.5 px-2 text-center">Ngạch</th>
                <th className="py-2.5 px-3 text-right">ĐM năm</th>
                <th className="py-2.5 px-3 text-right">Thực dạy + QĐ</th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('SURPLUS')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ml-auto"
                  >
                    <span>Thừa / Thiếu</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">Tiết tính tiền</th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('RATE')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ml-auto"
                  >
                    <span>Đơn giá 1 tiết</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('AMOUNT')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ml-auto"
                  >
                    <span>Thành tiền thừa giờ</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    Không có giáo viên nào khớp điều kiện lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => {
                  const isExpanded = expandedTeacherId === row.teacherId;
                  const isPositive = row.rawBalancePeriods > 0;
                  const isNegative = row.rawBalancePeriods < 0;

                  return (
                    <React.Fragment key={row.teacherId}>
                      <tr
                        onClick={() => setExpandedTeacherId(isExpanded ? null : row.teacherId)}
                        className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                      >
                        <td className="py-2.5 px-3 text-center text-slate-400 tabular-nums">{idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{row.teacherName}</div>
                          <div className="text-[11px] text-slate-500">
                            {row.departmentName}
                            {row.isBGH ? ' • CBQL (loại khỏi bảng lương)' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{row.campusLabel}</td>
                        <td className="py-2.5 px-2 text-center text-slate-600 whitespace-nowrap">
                          {row.rateRecord?.capHocNgach || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                          {formatPeriodNumber(row.standardPeriods)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">
                          {formatPeriodNumber(row.totalConvertedPeriods)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                            isPositive
                              ? 'text-emerald-700'
                              : isNegative
                              ? 'text-rose-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {isPositive ? `+${formatPeriodNumber(row.rawBalancePeriods)}` : formatPeriodNumber(row.rawBalancePeriods)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-medium text-slate-900 tabular-nums">
                          {row.payablePeriods > 0 ? formatPeriodNumber(row.payablePeriods) : '—'}
                          {row.cappedOutPeriods > 0 && (
                            <span className="block text-[10px] text-amber-700">
                              (cắt {formatPeriodNumber(row.cappedOutPeriods)}t vượt 200)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums whitespace-nowrap">
                          {row.appliedUnitRate > 0 ? formatVnd(row.appliedUnitRate) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {row.totalAmountVnd > 0 ? formatVnd(row.totalAmountVnd) : '—'}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={10} className="px-4 py-3 text-xs text-slate-600 border-t border-slate-100">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                              <div>
                                <span className="text-slate-400 block text-[11px]">Chi tiết tiết cả năm (Tuần 1→35)</span>
                                <span>
                                  Giảng dạy: <strong>{formatPeriodNumber(row.teachingPeriods)}t</strong> &bull; Kiêm
                                  nhiệm: <strong>{formatPeriodNumber(row.concurrentPeriods)}t</strong> &bull; Coi
                                  KT/BDHSG/TN: <strong>+{formatPeriodNumber(row.proctoringPeriods)}t</strong>
                                  {row.examDeductionPeriods > 0 && (
                                    <>
                                      {' '}
                                      &bull; Trừ KT định kỳ:{' '}
                                      <strong className="text-rose-700">
                                        -{formatPeriodNumber(row.examDeductionPeriods)}t
                                      </strong>
                                    </>
                                  )}
                                  {row.manualAdjustment !== 0 && (
                                    <>
                                      {' '}
                                      &bull; Điều chỉnh tay:{' '}
                                      <strong>
                                        {row.manualAdjustment > 0 ? '+' : ''}
                                        {formatPeriodNumber(row.manualAdjustment)}t
                                      </strong>
                                    </>
                                  )}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400 block text-[11px]">Thông tin bảng lương T12/2026</span>
                                {row.rateRecord ? (
                                  <span>
                                    Hệ số: <strong>{row.rateRecord.heSoLuong}</strong> &bull; Phụ cấp:{' '}
                                    <strong>{formatVnd(row.rateRecord.phuCap)}</strong> &bull; Thực lĩnh:{' '}
                                    <strong>{formatVnd(row.rateRecord.tongLuongThucLinh)}</strong>
                                  </span>
                                ) : (
                                  <span>Không nằm trong danh sách đơn giá (CBQL).</span>
                                )}
                              </div>
                              <div>
                                <span className="text-slate-400 block text-[11px]">So sánh đơn giá 1 tiết</span>
                                {row.rateRecord ? (
                                  <span>
                                    100% (thường): <strong>{formatVnd(row.unitRate100)}</strong> &bull; 150% (thừa giờ):{' '}
                                    <strong>{formatVnd(row.unitRate150)}</strong>
                                  </span>
                                ) : (
                                  <span>—</span>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
            {filteredRows.length > 0 && statusFilter !== 'BGH_EXCLUDED' && (
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 text-xs font-bold text-slate-900">
                  <td colSpan={6} className="py-3 px-3 text-right">
                    Tổng theo bộ lọc ({filteredRows.length} giáo viên):
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-emerald-800">
                    +{formatPeriodNumber(filteredTotals.rawSurplus)}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {formatPeriodNumber(filteredTotals.payable)}
                  </td>
                  <td className="py-3 px-3 text-right text-slate-500 font-normal">—</td>
                  <td className="py-3 px-3 text-right tabular-nums text-slate-900">
                    {formatVnd(filteredTotals.amount)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* BGH Exclusion Note */}
      {summary.bghExcludedCount > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <div>
            <strong>Lưu ý về Ban Giám hiệu ({summary.bghExcludedCount} CBQL):</strong> Theo mục 5 trong bảng lương gốc{' '}
            <em>{ratesPayload.sourceFile}</em>, cán bộ quản lý không có đơn giá tính tiền thừa giờ trong bảng (hiện có tổng{' '}
            <strong className="tabular-nums">{formatPeriodNumber(summary.bghSurplusPeriodsTotal)} tiết</strong> thừa ở khối
            CBQL nên chưa cộng vào tổng tiền <strong>{formatVnd(summary.totalAmountVnd)}</strong>).
          </div>
        </div>
      )}
    </div>
  );
};

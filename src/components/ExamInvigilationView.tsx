import React, { useState, useMemo, useEffect } from 'react';
import {
  Teacher,
  Department,
  ClassGroup,
  Subject,
  SchoolConfig,
  SchoolTimetable,
} from '../types';
import {
  ExamRoundKey,
  ExamDeductionRoundKey,
  DEDUCTION_FIELD_BY_ROUND,
  ExamProctoringPeriodsMap,
  ExamProctoringPeriodsRecord,
  TeacherExamDeductionsSummary,
  roundPeriods,
  formatPeriodNumber,
  loadExamProctoringPeriods,
  saveExamProctoringPeriodsToCloud,
  OFFICIAL_GK1_PROCTORING_PERIODS,
  OFFICIAL_BDHSG_PERIODS,
  OFFICIAL_TN_PERIODS,
  parseProctoringExcelFile,
  exportProctoring4RoundsExcel,
} from '../utils/examProctoringPeriodsHelper';
import { calculateAllActualWorkloads } from '../utils/actualTeachingHoursHelper';
import {
  RotateCcw,
  Search,
  CheckCircle2,
  Upload,
  Download,
} from 'lucide-react';

interface ProctoringCellInputProps {
  value: number;
  onCommit: (nextValue: number) => void;
  className?: string;
  title?: string;
}

const ProctoringCellInput: React.FC<ProctoringCellInputProps> = ({
  value,
  onCommit,
  className = '',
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
      className={className}
    />
  );
};

interface DeductionCellInputProps {
  value: number;
  isManual: boolean;
  onCommit: (nextValue: number | undefined) => void;
  className?: string;
  title?: string;
}

const DeductionCellInput: React.FC<DeductionCellInputProps> = ({
  value,
  isManual,
  onCommit,
  className = '',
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
      className={className}
    />
  );
};

interface ExamInvigilationViewProps {
  teachers: Teacher[];
  departments: Department[];
  classes: ClassGroup[];
  subjects: Subject[];
  config: SchoolConfig;
  weeklyTimetables?: Record<number, SchoolTimetable>;
  timetable?: SchoolTimetable;
  onShowToast?: (msg: string) => void;
  proctoringPeriods?: ExamProctoringPeriodsMap;
  onUpdateProctoringPeriods?: (next: ExamProctoringPeriodsMap, toastMsg?: string) => void;
}

export const ExamInvigilationView: React.FC<ExamInvigilationViewProps> = ({
  teachers,
  departments,
  classes,
  subjects,
  config,
  weeklyTimetables,
  timetable,
  onShowToast,
  proctoringPeriods,
  onUpdateProctoringPeriods,
}) => {
  const [localProctoring, setLocalProctoring] = useState<ExamProctoringPeriodsMap>(() =>
    loadExamProctoringPeriods(config.academicYear)
  );
  const effectiveProctoring = proctoringPeriods ?? localProctoring;

  const [auditFilter, setAuditFilter] = useState<'ALL' | 'ENTERED' | 'THCSDBK' | 'THCSTK' | 'THPTDBK'>('ENTERED');
  const [importRound, setImportRound] = useState<ExamRoundKey>('ck1');
  const [searchTerm, setSearchTerm] = useState('');
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const commitProctoringUpdate = async (next: ExamProctoringPeriodsMap, toastMsg?: string) => {
    if (onUpdateProctoringPeriods) {
      onUpdateProctoringPeriods(next, toastMsg);
    } else {
      setLocalProctoring(next);
      await saveExamProctoringPeriodsToCloud(
        config.academicYear || '2026 - 2027',
        next,
        config.vicePrincipalName || 'Ban Giám hiệu'
      );
      if (toastMsg && onShowToast) {
        onShowToast(toastMsg);
      }
    }
  };

  const handleUpdateTeacherRound = (teacherId: string, round: ExamRoundKey, val: number) => {
    const prevRec = effectiveProctoring[teacherId] || {};
    const hasOfficialDefault =
      (round === 'gk1' && OFFICIAL_GK1_PROCTORING_PERIODS[teacherId] !== undefined) ||
      (round === 'bdhsg' && OFFICIAL_BDHSG_PERIODS[teacherId] !== undefined) ||
      (round === 'tn' && OFFICIAL_TN_PERIODS[teacherId] !== undefined);
    const nextRec = {
      ...prevRec,
      [round]: val === 0 ? (hasOfficialDefault ? 0 : undefined) : roundPeriods(val),
      updatedAt: Date.now(),
    };
    const nextMap: ExamProctoringPeriodsMap = {
      ...effectiveProctoring,
      [teacherId]: nextRec,
    };
    commitProctoringUpdate(nextMap);
  };

  const handleUpdateTeacherDeduction = (
    teacherId: string,
    round: ExamDeductionRoundKey,
    val: number | undefined
  ) => {
    const prevRec = effectiveProctoring[teacherId] || {};
    const fieldKey = DEDUCTION_FIELD_BY_ROUND[round];
    const nextRec: ExamProctoringPeriodsRecord = {
      ...prevRec,
      updatedAt: Date.now(),
    };
    if (val === undefined) {
      delete nextRec[fieldKey];
    } else {
      nextRec[fieldKey] = roundPeriods(Math.max(0, val));
    }
    const nextMap: ExamProctoringPeriodsMap = {
      ...effectiveProctoring,
      [teacherId]: nextRec,
    };
    commitProctoringUpdate(nextMap);
  };

  const handleResetOfficialGk1 = () => {
    if (!window.confirm('Khôi phục cột Coi KTGK1 về đúng số liệu chính thức 67 giáo viên (351.65t THCS + 287.3t THPT = 638.95 tiết)? Các cột KTCK1, KTGK2, KTCK2, BDHSG và TN sẽ được giữ nguyên.')) {
      return;
    }
    const nextMap: ExamProctoringPeriodsMap = { ...effectiveProctoring };
    teachers.forEach((t) => {
      const existing = nextMap[t.id] ? { ...nextMap[t.id] } : {};
      const officialGk1 = OFFICIAL_GK1_PROCTORING_PERIODS[t.id];
      if (officialGk1 !== undefined) {
        existing.gk1 = officialGk1;
      } else {
        delete existing.gk1;
      }
      existing.updatedAt = Date.now();
      nextMap[t.id] = existing;
    });
    commitProctoringUpdate(nextMap, 'Đã khôi phục số liệu Coi KTGK1 chuẩn (67 GV • 638.95 tiết)!');
  };

  const handleImportProctoringFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { matchedCount, unmatchedNames, valuesByTeacherId } = await parseProctoringExcelFile(
        file,
        teachers
      );
      if (matchedCount === 0) {
        onShowToast?.('Không tìm thấy giáo viên khớp trong file Excel. Vui lòng kiểm tra cột Họ và tên & Số tiết.');
        return;
      }
      const nextMap: ExamProctoringPeriodsMap = { ...effectiveProctoring };
      Object.entries(valuesByTeacherId).forEach(([tId, val]) => {
        const hasOfficialDefault =
          (importRound === 'gk1' && OFFICIAL_GK1_PROCTORING_PERIODS[tId] !== undefined) ||
          (importRound === 'bdhsg' && OFFICIAL_BDHSG_PERIODS[tId] !== undefined) ||
          (importRound === 'tn' && OFFICIAL_TN_PERIODS[tId] !== undefined);
        nextMap[tId] = {
          ...(nextMap[tId] || {}),
          [importRound]: val === 0 ? (hasOfficialDefault ? 0 : undefined) : val,
          updatedAt: Date.now(),
        };
      });
      const roundLabel =
        importRound === 'bdhsg' ? 'BDHSG' : importRound === 'tn' ? 'TN' : `KT${importRound.toUpperCase()}`;
      const extraMsg = unmatchedNames.length > 0 ? ` (${unmatchedNames.length} tên chưa khớp)` : '';
      await commitProctoringUpdate(
        nextMap,
        `Đã nhập ${matchedCount} giáo viên vào cột Coi ${roundLabel}${extraMsg}!`
      );
    } catch (err) {
      onShowToast?.(err instanceof Error ? err.message : 'Lỗi khi đọc file Excel kê tiết coi kiểm tra!');
    }
  };

  const { fullYearBalanceMap, deductionsByTeacherId, workloadByTeacherId } = useMemo(() => {
    const workloads = calculateAllActualWorkloads(
      1,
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
      effectiveProctoring
    );
    const balMap = new Map<string, number>();
    const dedMap = new Map<string, TeacherExamDeductionsSummary>();
    const wMap = new Map<string, (typeof workloads)[number]>();
    workloads.forEach((w) => {
      balMap.set(w.teacherId, w.semesterBalance);
      dedMap.set(w.teacherId, {
        gk1: w.examDeductions.gk1,
        ck1: w.examDeductions.ck1,
        gk2: w.examDeductions.gk2,
        ck2: w.examDeductions.ck2,
        total: w.examDeductions.total,
      });
      wMap.set(w.teacherId, w);
    });
    return { fullYearBalanceMap: balMap, deductionsByTeacherId: dedMap, workloadByTeacherId: wMap };
  }, [teachers, departments, classes, subjects, config, weeklyTimetables, timetable, effectiveProctoring]);

  const deptNameMap = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);

  const proctoringAuditRows = useMemo(() => {
    return teachers
      .map((t) => {
        const rec = effectiveProctoring[t.id] || {};
        const w = workloadByTeacherId.get(t.id);
        const gk1 = roundPeriods(rec.gk1 || 0);
        const ck1 = roundPeriods(rec.ck1 || 0);
        const gk2 = roundPeriods(rec.gk2 || 0);
        const ck2 = roundPeriods(rec.ck2 || 0);
        const bdhsg = roundPeriods(rec.bdhsg || 0);
        const tn = roundPeriods(rec.tn || 0);
        const dGk1 = roundPeriods(w?.examDeductions?.gk1 || 0);
        const dCk1 = roundPeriods(w?.examDeductions?.ck1 || 0);
        const dGk2 = roundPeriods(w?.examDeductions?.gk2 || 0);
        const dCk2 = roundPeriods(w?.examDeductions?.ck2 || 0);
        const totalProctoring = roundPeriods(gk1 + ck1 + gk2 + ck2 + bdhsg + tn);
        const totalDeduction = roundPeriods(dGk1 + dCk1 + dGk2 + dCk2);
        const netTotal = roundPeriods(totalProctoring - totalDeduction);
        return {
          teacher: t,
          deptName: deptNameMap.get(t.departmentId) || 'Chuyên môn',
          gk1,
          dGk1,
          ck1,
          dCk1,
          gk2,
          dGk2,
          ck2,
          dCk2,
          bdhsg,
          tn,
          totalProctoring,
          totalDeduction,
          netTotal,
          deductDetails: w?.examDeductions?.details,
          deductIsManual: w?.examDeductions?.isManual,
          deductAuto: w?.examDeductions?.auto,
          yearBalance: fullYearBalanceMap.get(t.id) ?? 0,
        };
      })
      .filter((row) => {
        if (auditFilter === 'ENTERED' && row.totalProctoring === 0 && row.totalDeduction === 0) {
          return false;
        }
        if (auditFilter === 'THCSDBK' && row.teacher.campus !== 'THCSDBK') return false;
        if (auditFilter === 'THCSTK' && row.teacher.campus !== 'THCSTK') return false;
        if (auditFilter === 'THPTDBK' && row.teacher.campus !== 'THPTDBK') return false;
        if (searchTerm.trim()) {
          const term = searchTerm.toLowerCase();
          return (
            row.teacher.name.toLowerCase().includes(term) ||
            row.teacher.code.toLowerCase().includes(term) ||
            row.deptName.toLowerCase().includes(term)
          );
        }
        return true;
      });
  }, [teachers, effectiveProctoring, workloadByTeacherId, deptNameMap, fullYearBalanceMap, auditFilter, searchTerm]);

  const proctoringTotals = useMemo(() => {
    let gk1Count = 0;
    let bdhsgCount = 0;
    let tnCount = 0;
    let enteredAnyCount = 0;
    let sumGk1 = 0;
    let sumCk1 = 0;
    let sumGk2 = 0;
    let sumCk2 = 0;
    let sumBdhsg = 0;
    let sumTn = 0;
    let sumDeductGk1 = 0;
    let sumDeductCk1 = 0;
    let sumDeductGk2 = 0;
    let sumDeductCk2 = 0;
    teachers.forEach((t) => {
      const rec = effectiveProctoring[t.id] || {};
      const w = workloadByTeacherId.get(t.id);
      const g1 = rec.gk1 || 0;
      const c1 = rec.ck1 || 0;
      const g2 = rec.gk2 || 0;
      const c2 = rec.ck2 || 0;
      const bd = rec.bdhsg || 0;
      const tn = rec.tn || 0;
      const dg1 = w?.examDeductions?.gk1 || 0;
      const dc1 = w?.examDeductions?.ck1 || 0;
      const dg2 = w?.examDeductions?.gk2 || 0;
      const dc2 = w?.examDeductions?.ck2 || 0;
      if (g1 > 0) gk1Count++;
      if (bd > 0) bdhsgCount++;
      if (tn > 0) tnCount++;
      if (g1 + c1 + g2 + c2 + bd + tn + dg1 + dc1 + dg2 + dc2 > 0) enteredAnyCount++;
      sumGk1 = roundPeriods(sumGk1 + g1);
      sumCk1 = roundPeriods(sumCk1 + c1);
      sumGk2 = roundPeriods(sumGk2 + g2);
      sumCk2 = roundPeriods(sumCk2 + c2);
      sumBdhsg = roundPeriods(sumBdhsg + bd);
      sumTn = roundPeriods(sumTn + tn);
      sumDeductGk1 = roundPeriods(sumDeductGk1 + dg1);
      sumDeductCk1 = roundPeriods(sumDeductCk1 + dc1);
      sumDeductGk2 = roundPeriods(sumDeductGk2 + dg2);
      sumDeductCk2 = roundPeriods(sumDeductCk2 + dc2);
    });
    const sumAll = roundPeriods(sumGk1 + sumCk1 + sumGk2 + sumCk2 + sumBdhsg + sumTn);
    const sumDeductions = roundPeriods(sumDeductGk1 + sumDeductCk1 + sumDeductGk2 + sumDeductCk2);
    return {
      gk1Count,
      bdhsgCount,
      tnCount,
      enteredAnyCount,
      sumGk1,
      sumCk1,
      sumGk2,
      sumCk2,
      sumBdhsg,
      sumTn,
      sumAll,
      sumDeductGk1,
      sumDeductCk1,
      sumDeductGk2,
      sumDeductCk2,
      sumDeductions,
      sumNet: roundPeriods(sumAll - sumDeductions),
    };
  }, [teachers, effectiveProctoring, workloadByTeacherId]);

  return (
    <div className="space-y-4">
      {/* 3 KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-gradient-to-br from-indigo-50 to-white p-4 rounded-2xl border border-indigo-200 shadow-2xs">
          <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">Coi KTGK1 & Trừ Tiết Định Kỳ</span>
          <p className="text-2xl font-black text-indigo-900 mt-1">
            {formatPeriodNumber(proctoringTotals.sumGk1)}t <span className="text-base font-bold text-rose-600">/ -{formatPeriodNumber(proctoringTotals.sumDeductGk1)}t</span>
          </p>
          <p className="text-[11px] text-indigo-700 mt-0.5 font-semibold">
            {proctoringTotals.gk1Count} GV coi GK1 • Tổng trừ 4 đợt: -{formatPeriodNumber(proctoringTotals.sumDeductions)}t
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Trừ 4 Đợt • BDHSG • TN</span>
          <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs font-black text-slate-800">
            <span>Trừ/đợt: <b className="text-rose-700">-{formatPeriodNumber(proctoringTotals.sumDeductCk1)}t</b></span>
            <span>BDHSG: <b className="text-teal-700">{formatPeriodNumber(proctoringTotals.sumBdhsg)}t</b></span>
            <span>TN: <b className="text-amber-700">{formatPeriodNumber(proctoringTotals.sumTn)}t</b></span>
          </div>
          <p className="text-[11px] text-slate-600 mt-1">
            Văn/Toán/KHTN 6-7: -2t/lớp • KHTN 8 (GK1 Lý-Hóa, CK1 Sinh-Hóa, GK2 Lý-Sinh, CK2 Sinh-Hóa) • KHTN 9 (4 đợt Lý-Hóa): -1t/môn
          </p>
        </div>

        <div className="bg-gradient-to-br from-emerald-50 to-white p-4 rounded-2xl border border-emerald-200 shadow-2xs">
          <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">Tổng Quy Đổi (Sau Trừ KT)</span>
          <p className={`text-2xl font-black mt-1 ${proctoringTotals.sumNet >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {proctoringTotals.sumNet >= 0 ? `+${formatPeriodNumber(proctoringTotals.sumNet)}` : formatPeriodNumber(proctoringTotals.sumNet)} tiết
          </p>
          <p className="text-[11px] text-emerald-700 mt-0.5 font-medium">
            +{formatPeriodNumber(proctoringTotals.sumAll)}t coi/BDHSG/TN − {formatPeriodNumber(proctoringTotals.sumDeductions)}t trừ KT
          </p>
        </div>
      </div>

      {/* Main Exam Proctoring, BDHSG & TN Entry & Audit Table */}
      <div className="bg-white rounded-2xl border border-indigo-200 overflow-hidden shadow-2xs">
        <div className="p-4 bg-gradient-to-r from-indigo-50/80 via-white to-slate-50 border-b border-indigo-100 space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div>
              <h4 className="font-black text-sm text-indigo-950 uppercase tracking-tight flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                Bảng Kê Tiết Coi Kiểm Tra, BDHSG & Ôn Thi TN (KTGK1 • KTCK1 • KTGK2 • KTCK2 • BDHSG • TN)
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                Đã nhập chính thức <b>{proctoringTotals.gk1Count} GV</b> coi KTGK1 (<b>{formatPeriodNumber(proctoringTotals.sumGk1)}t</b>), <b>{proctoringTotals.bdhsgCount} GV BDHSG</b> (<b>{formatPeriodNumber(proctoringTotals.sumBdhsg)}t</b>) và <b>{proctoringTotals.tnCount} GV Ôn thi TN</b> (<b>{formatPeriodNumber(proctoringTotals.sumTn)}t</b>) • Có thể nhập trực tiếp để tự động đồng bộ sang tab <b>Số tiết thực dạy</b>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-white border border-slate-300 rounded-xl px-2 py-1">
                <span className="text-[11px] font-bold text-slate-600">Nhập Excel vào:</span>
                <select
                  value={importRound}
                  onChange={(e) => setImportRound(e.target.value as ExamRoundKey)}
                  className="text-xs font-black text-indigo-800 bg-transparent focus:outline-hidden cursor-pointer"
                >
                  <option value="gk1">Coi KTGK1</option>
                  <option value="ck1">Coi KTCK1</option>
                  <option value="gk2">Coi KTGK2</option>
                  <option value="ck2">Coi KTCK2</option>
                  <option value="bdhsg">BDHSG</option>
                  <option value="tn">TN (Ôn thi tốt nghiệp)</option>
                </select>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleImportProctoringFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="ml-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Chọn File Excel
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  exportProctoring4RoundsExcel(
                    config,
                    teachers,
                    departments,
                    effectiveProctoring,
                    fullYearBalanceMap,
                    deductionsByTeacherId
                  )
                }
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Xuất Excel 4 Đợt
              </button>

              <button
                type="button"
                onClick={handleResetOfficialGk1}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Khôi phục đúng 638.95 tiết GK1 chuẩn (THCS + THPT) từ các file đã gửi"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Nạp Lại GK1 Chuẩn
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'ENTERED', label: `Đã kê tiết coi KT (${proctoringTotals.enteredAnyCount} GV)` },
                { id: 'ALL', label: `Tất cả toàn trường (${teachers.length} GV)` },
                { id: 'THCSDBK', label: 'THCS Đốc Binh Kiều' },
                { id: 'THCSTK', label: 'THCS Tân Kiều' },
                { id: 'THPTDBK', label: 'THPT Đốc Binh Kiều' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAuditFilter(tab.id as typeof auditFilter)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    auditFilter === tab.id
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm tên, mã GV hoặc tổ CM..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300 font-black text-slate-800 text-center">
                <th className="py-2.5 px-2.5 w-12 border-r border-slate-200">STT</th>
                <th className="py-2.5 px-3 text-left border-r border-slate-200 min-w-[175px]">Họ và tên giáo viên</th>
                <th className="py-2.5 px-2.5 border-r border-slate-200 w-28">Điểm trường</th>
                <th className="py-2.5 px-3 text-left border-r border-slate-200 min-w-[155px]">Tổ chuyên môn</th>
                <th className="py-2.5 px-1.5 bg-indigo-700 text-white border-r border-indigo-600 w-20">Coi KTGK1</th>
                <th className="py-2.5 px-1.5 bg-rose-700 text-white border-r border-rose-600 w-20" title="Trừ tiết kiểm tra định kỳ Giữa kỳ 1 (tự động từ TKB hoặc sửa tay, xóa trống để khôi phục tự động)">Trừ KTGK1</th>
                <th className="py-2.5 px-1.5 bg-indigo-600 text-white border-r border-indigo-500 w-20">Coi KTCK1</th>
                <th className="py-2.5 px-1.5 bg-rose-700 text-white border-r border-rose-600 w-20" title="Trừ tiết kiểm tra định kỳ Cuối kỳ 1">Trừ KTCK1</th>
                <th className="py-2.5 px-1.5 bg-indigo-600 text-white border-r border-indigo-500 w-20">Coi KTGK2</th>
                <th className="py-2.5 px-1.5 bg-rose-700 text-white border-r border-rose-600 w-20" title="Trừ tiết kiểm tra định kỳ Giữa kỳ 2">Trừ KTGK2</th>
                <th className="py-2.5 px-1.5 bg-indigo-600 text-white border-r border-indigo-500 w-20">Coi KTCK2</th>
                <th className="py-2.5 px-1.5 bg-rose-700 text-white border-r border-rose-600 w-20" title="Trừ tiết kiểm tra định kỳ Cuối kỳ 2">Trừ KTCK2</th>
                <th className="py-2.5 px-2 bg-teal-700 text-white border-r border-teal-600 w-20" title="Bồi dưỡng học sinh giỏi văn hóa (cộng 1 lần cho cả năm)">BDHSG</th>
                <th className="py-2.5 px-2 bg-amber-600 text-white border-r border-amber-500 w-20" title="Ôn thi tốt nghiệp (cộng 1 lần cho cả năm)">TN</th>
                <th className="py-2.5 px-2.5 bg-emerald-50 text-emerald-950 border-r border-slate-200 w-24">Tổng QĐ (Sau trừ)</th>
                <th className="py-2.5 px-2.5 bg-amber-50 text-amber-950 w-28">Thừa/Thiếu Cả Năm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {proctoringAuditRows.length === 0 ? (
                <tr>
                  <td colSpan={16} className="py-8 text-center text-slate-400 italic">
                    Không có giáo viên phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                proctoringAuditRows.map((row, idx) => {
                  const campusLabel =
                    row.teacher.campus === 'THPTDBK'
                      ? 'THPT ĐBK'
                      : row.teacher.campus === 'THCSTK'
                      ? 'THCS Tân Kiều'
                      : 'THCS ĐBK';
                  const dedTip = (rk: ExamDeductionRoundKey, val: number) => {
                    const detailStr = row.deductDetails?.[rk] || 'Không có tiết trừ tự động (hoặc KHTN tạm tính 0t)';
                    const modeStr = row.deductIsManual?.[rk]
                      ? `Đang sửa tay (Tự động: -${formatPeriodNumber(row.deductAuto?.[rk] || 0)}t; xóa trống để khôi phục)`
                      : 'Tự động tính từ TKB';
                    return `Trừ ${rk.toUpperCase()} (${row.teacher.name}): -${formatPeriodNumber(val)}t • ${detailStr} • ${modeStr}`;
                  };
                  return (
                    <tr key={row.teacher.id} className="hover:bg-indigo-50/30 transition-colors">
                      <td className="py-1.5 px-2.5 text-center text-slate-500 border-r border-slate-100">{idx + 1}</td>
                      <td className="py-1.5 px-3 font-bold text-slate-900 border-r border-slate-100">
                        {row.teacher.name}
                      </td>
                      <td className="py-1.5 px-2.5 text-center border-r border-slate-100">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          row.teacher.campus === 'THPTDBK'
                            ? 'bg-blue-50 text-blue-700'
                            : row.teacher.campus === 'THCSTK'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-emerald-50 text-emerald-800'
                        }`}>
                          {campusLabel}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-slate-700 border-r border-slate-100">{row.deptName}</td>

                      <td className={`py-1 px-1 text-center border-r border-slate-100 ${row.gk1 > 0 ? 'bg-indigo-50/70' : ''}`}>
                        <ProctoringCellInput
                          value={row.gk1}
                          onCommit={(val) => handleUpdateTeacherRound(row.teacher.id, 'gk1', val)}
                          title={`Coi kiểm tra giữa kỳ 1 - ${row.teacher.name}`}
                          className={`w-14 px-1 py-1 text-center text-xs rounded-lg border focus:outline-hidden focus:ring-2 focus:ring-indigo-500 ${
                            row.gk1 > 0
                              ? 'font-black text-indigo-900 bg-white border-indigo-300'
                              : 'font-medium text-slate-500 bg-slate-50/70 border-slate-200'
                          }`}
                        />
                      </td>
                      <td className={`py-1 px-1 text-center border-r border-slate-100 ${row.dGk1 > 0 ? 'bg-rose-50/70' : ''}`}>
                        <DeductionCellInput
                          value={row.dGk1}
                          isManual={Boolean(row.deductIsManual?.gk1)}
                          onCommit={(val) => handleUpdateTeacherDeduction(row.teacher.id, 'gk1', val)}
                          title={dedTip('gk1', row.dGk1)}
                          className={`w-14 px-1 py-1 text-center text-xs rounded-lg border focus:outline-hidden focus:ring-2 focus:ring-rose-500 ${
                            row.dGk1 > 0
                              ? 'font-black text-rose-800 bg-white border-rose-300'
                              : 'font-medium text-slate-400 bg-slate-50/70 border-slate-200'
                          } ${row.deductIsManual?.gk1 ? 'ring-1 ring-amber-400' : ''}`}
                        />
                      </td>

                      <td className={`py-1 px-1 text-center border-r border-slate-100 ${row.ck1 > 0 ? 'bg-blue-50/60' : ''}`}>
                        <ProctoringCellInput
                          value={row.ck1}
                          onCommit={(val) => handleUpdateTeacherRound(row.teacher.id, 'ck1', val)}
                          title={`Coi kiểm tra cuối kỳ 1 - ${row.teacher.name}`}
                          className={`w-14 px-1 py-1 text-center text-xs rounded-lg border focus:outline-hidden focus:ring-2 focus:ring-indigo-500 ${
                            row.ck1 > 0
                              ? 'font-black text-blue-900 bg-white border-blue-300'
                              : 'font-medium text-slate-500 bg-slate-50/70 border-slate-200'
                          }`}
                        />
                      </td>
                      <td className={`py-1 px-1 text-center border-r border-slate-100 ${row.dCk1 > 0 ? 'bg-rose-50/70' : ''}`}>
                        <DeductionCellInput
                          value={row.dCk1}
                          isManual={Boolean(row.deductIsManual?.ck1)}
                          onCommit={(val) => handleUpdateTeacherDeduction(row.teacher.id, 'ck1', val)}
                          title={dedTip('ck1', row.dCk1)}
                          className={`w-14 px-1 py-1 text-center text-xs rounded-lg border focus:outline-hidden focus:ring-2 focus:ring-rose-500 ${
                            row.dCk1 > 0
                              ? 'font-black text-rose-800 bg-white border-rose-300'
                              : 'font-medium text-slate-400 bg-slate-50/70 border-slate-200'
                          } ${row.deductIsManual?.ck1 ? 'ring-1 ring-amber-400' : ''}`}
                        />
                      </td>

                      <td className={`py-1 px-1 text-center border-r border-slate-100 ${row.gk2 > 0 ? 'bg-emerald-50/60' : ''}`}>
                        <ProctoringCellInput
                          value={row.gk2}
                          onCommit={(val) => handleUpdateTeacherRound(row.teacher.id, 'gk2', val)}
                          title={`Coi kiểm tra giữa kỳ 2 - ${row.teacher.name}`}
                          className={`w-14 px-1 py-1 text-center text-xs rounded-lg border focus:outline-hidden focus:ring-2 focus:ring-indigo-500 ${
                            row.gk2 > 0
                              ? 'font-black text-emerald-900 bg-white border-emerald-300'
                              : 'font-medium text-slate-500 bg-slate-50/70 border-slate-200'
                          }`}
                        />
                      </td>
                      <td className={`py-1 px-1 text-center border-r border-slate-100 ${row.dGk2 > 0 ? 'bg-rose-50/70' : ''}`}>
                        <DeductionCellInput
                          value={row.dGk2}
                          isManual={Boolean(row.deductIsManual?.gk2)}
                          onCommit={(val) => handleUpdateTeacherDeduction(row.teacher.id, 'gk2', val)}
                          title={dedTip('gk2', row.dGk2)}
                          className={`w-14 px-1 py-1 text-center text-xs rounded-lg border focus:outline-hidden focus:ring-2 focus:ring-rose-500 ${
                            row.dGk2 > 0
                              ? 'font-black text-rose-800 bg-white border-rose-300'
                              : 'font-medium text-slate-400 bg-slate-50/70 border-slate-200'
                          } ${row.deductIsManual?.gk2 ? 'ring-1 ring-amber-400' : ''}`}
                        />
                      </td>

                      <td className={`py-1 px-1 text-center border-r border-slate-100 ${row.ck2 > 0 ? 'bg-purple-50/60' : ''}`}>
                        <ProctoringCellInput
                          value={row.ck2}
                          onCommit={(val) => handleUpdateTeacherRound(row.teacher.id, 'ck2', val)}
                          title={`Coi kiểm tra cuối kỳ 2 - ${row.teacher.name}`}
                          className={`w-14 px-1 py-1 text-center text-xs rounded-lg border focus:outline-hidden focus:ring-2 focus:ring-indigo-500 ${
                            row.ck2 > 0
                              ? 'font-black text-purple-900 bg-white border-purple-300'
                              : 'font-medium text-slate-500 bg-slate-50/70 border-slate-200'
                          }`}
                        />
                      </td>
                      <td className={`py-1 px-1 text-center border-r border-slate-100 ${row.dCk2 > 0 ? 'bg-rose-50/70' : ''}`}>
                        <DeductionCellInput
                          value={row.dCk2}
                          isManual={Boolean(row.deductIsManual?.ck2)}
                          onCommit={(val) => handleUpdateTeacherDeduction(row.teacher.id, 'ck2', val)}
                          title={dedTip('ck2', row.dCk2)}
                          className={`w-14 px-1 py-1 text-center text-xs rounded-lg border focus:outline-hidden focus:ring-2 focus:ring-rose-500 ${
                            row.dCk2 > 0
                              ? 'font-black text-rose-800 bg-white border-rose-300'
                              : 'font-medium text-slate-400 bg-slate-50/70 border-slate-200'
                          } ${row.deductIsManual?.ck2 ? 'ring-1 ring-amber-400' : ''}`}
                        />
                      </td>

                      <td className={`py-1 px-1 text-center border-r border-slate-100 ${row.bdhsg > 0 ? 'bg-teal-50/70' : ''}`}>
                        <ProctoringCellInput
                          value={row.bdhsg}
                          onCommit={(val) => handleUpdateTeacherRound(row.teacher.id, 'bdhsg', val)}
                          title={`Bồi dưỡng học sinh giỏi văn hóa (cả năm) - ${row.teacher.name}`}
                          className={`w-14 px-1 py-1 text-center text-xs rounded-lg border focus:outline-hidden focus:ring-2 focus:ring-teal-500 ${
                            row.bdhsg > 0
                              ? 'font-black text-teal-900 bg-white border-teal-300'
                              : 'font-medium text-slate-500 bg-slate-50/70 border-slate-200'
                          }`}
                        />
                      </td>

                      <td className={`py-1 px-1 text-center border-r border-slate-100 ${row.tn > 0 ? 'bg-amber-50/70' : ''}`}>
                        <ProctoringCellInput
                          value={row.tn}
                          onCommit={(val) => handleUpdateTeacherRound(row.teacher.id, 'tn', val)}
                          title={`Ôn thi tốt nghiệp (cả năm) - ${row.teacher.name}`}
                          className={`w-14 px-1 py-1 text-center text-xs rounded-lg border focus:outline-hidden focus:ring-2 focus:ring-amber-500 ${
                            row.tn > 0
                              ? 'font-black text-amber-900 bg-white border-amber-300'
                              : 'font-medium text-slate-500 bg-slate-50/70 border-slate-200'
                          }`}
                        />
                      </td>

                      <td className={`py-1.5 px-2.5 text-center font-black border-r border-slate-100 ${
                        row.netTotal > 0 ? 'text-emerald-800 bg-emerald-50/40' : row.netTotal < 0 ? 'text-rose-700 bg-rose-50/40' : 'text-slate-600'
                      }`}>
                        {row.netTotal > 0 ? `+${formatPeriodNumber(row.netTotal)}` : formatPeriodNumber(row.netTotal)}
                      </td>

                      <td className={`py-1.5 px-2.5 text-center font-black ${
                        row.yearBalance < 0 ? 'text-rose-700 bg-rose-50/40' : row.yearBalance > 0 ? 'text-emerald-700 bg-emerald-50/30' : 'text-slate-600'
                      }`}>
                        {row.yearBalance > 0 ? `+${formatPeriodNumber(row.yearBalance)}` : formatPeriodNumber(row.yearBalance)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              {(() => {
                const filteredGk1 = roundPeriods(proctoringAuditRows.reduce((s, r) => s + r.gk1, 0));
                const filteredDGk1 = roundPeriods(proctoringAuditRows.reduce((s, r) => s + r.dGk1, 0));
                const filteredCk1 = roundPeriods(proctoringAuditRows.reduce((s, r) => s + r.ck1, 0));
                const filteredDCk1 = roundPeriods(proctoringAuditRows.reduce((s, r) => s + r.dCk1, 0));
                const filteredGk2 = roundPeriods(proctoringAuditRows.reduce((s, r) => s + r.gk2, 0));
                const filteredDGk2 = roundPeriods(proctoringAuditRows.reduce((s, r) => s + r.dGk2, 0));
                const filteredCk2 = roundPeriods(proctoringAuditRows.reduce((s, r) => s + r.ck2, 0));
                const filteredDCk2 = roundPeriods(proctoringAuditRows.reduce((s, r) => s + r.dCk2, 0));
                const filteredBdhsg = roundPeriods(proctoringAuditRows.reduce((s, r) => s + r.bdhsg, 0));
                const filteredTn = roundPeriods(proctoringAuditRows.reduce((s, r) => s + r.tn, 0));
                const filteredNet = roundPeriods(
                  filteredGk1 + filteredCk1 + filteredGk2 + filteredCk2 + filteredBdhsg + filteredTn -
                  (filteredDGk1 + filteredDCk1 + filteredDGk2 + filteredDCk2)
                );
                return (
                  <tr className="bg-amber-50 border-t-2 border-slate-300 font-black text-slate-900 text-center">
                    <td className="py-2.5 px-2.5 border-r border-slate-200">∑</td>
                    <td colSpan={3} className="py-2.5 px-3 text-left border-r border-slate-200">
                      TỔNG CỘNG ({proctoringAuditRows.length} giáo viên đang hiển thị)
                    </td>
                    <td className="py-2.5 px-1.5 text-indigo-900 border-r border-slate-200">
                      {formatPeriodNumber(filteredGk1)}
                    </td>
                    <td className="py-2.5 px-1.5 text-rose-700 bg-rose-100/60 border-r border-slate-200">
                      -{formatPeriodNumber(filteredDGk1)}
                    </td>
                    <td className="py-2.5 px-1.5 text-blue-900 border-r border-slate-200">
                      {formatPeriodNumber(filteredCk1)}
                    </td>
                    <td className="py-2.5 px-1.5 text-rose-700 bg-rose-100/60 border-r border-slate-200">
                      -{formatPeriodNumber(filteredDCk1)}
                    </td>
                    <td className="py-2.5 px-1.5 text-emerald-900 border-r border-slate-200">
                      {formatPeriodNumber(filteredGk2)}
                    </td>
                    <td className="py-2.5 px-1.5 text-rose-700 bg-rose-100/60 border-r border-slate-200">
                      -{formatPeriodNumber(filteredDGk2)}
                    </td>
                    <td className="py-2.5 px-1.5 text-purple-900 border-r border-slate-200">
                      {formatPeriodNumber(filteredCk2)}
                    </td>
                    <td className="py-2.5 px-1.5 text-rose-700 bg-rose-100/60 border-r border-slate-200">
                      -{formatPeriodNumber(filteredDCk2)}
                    </td>
                    <td className="py-2.5 px-1.5 text-teal-900 bg-teal-100/60 border-r border-slate-200">
                      {formatPeriodNumber(filteredBdhsg)}
                    </td>
                    <td className="py-2.5 px-1.5 text-amber-900 bg-amber-100/70 border-r border-slate-200">
                      {formatPeriodNumber(filteredTn)}
                    </td>
                    <td className={`py-2.5 px-2.5 border-r border-slate-200 ${filteredNet >= 0 ? 'text-emerald-800 bg-emerald-100/60' : 'text-rose-700 bg-rose-100/60'}`}>
                      {filteredNet >= 0 ? `+${formatPeriodNumber(filteredNet)}` : formatPeriodNumber(filteredNet)}
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-600 text-[11px] font-bold">
                      Đã đồng bộ Thực dạy
                    </td>
                  </tr>
                );
              })()}
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};

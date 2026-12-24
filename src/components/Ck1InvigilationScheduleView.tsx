import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  Building2,
  CalendarClock,
  Minus,
  Plus,
} from 'lucide-react';
import {
  ClassGroup,
  Department,
  SchoolConfig,
  SchoolTimetable,
  Subject,
  Teacher,
} from '../types';
import {
  ExamProctoringPeriodsMap,
  formatPeriodNumber,
  roundPeriods,
} from '../utils/examProctoringPeriodsHelper';
import {
  InvigilationSourceMode,
  exportInvigilationDecisionDocxByPeriod,
  resolveDraftProctoringMap,
} from '../utils/examInvigilationDecisionDocxExportHelper';
import {
  CK1_THCS_SUBJECT_SLOTS,
  Ck1CampusKey,
  Ck1RoomCapacityPreset,
  Ck1Seat,
  Ck1ThptRoomsMap,
  buildDefaultThptRoomsMap,
  clearCk1LocalSavedState,
  exportCk1InvigilationScheduleExcel,
  formatTeacherScheduleLinesByDate,
  generateCk1InvigilationPlan,
  getLatestAvailableSlots,
  loadCk1LocalSavedState,
  saveCk1LocalSavedState,
} from '../utils/ck1InvigilationScheduleHelper';

interface Ck1InvigilationScheduleViewProps {
  config: SchoolConfig;
  teachers: Teacher[];
  departments: Department[];
  classes: ClassGroup[];
  subjects: Subject[];
  weeklyTimetables?: Record<number, SchoolTimetable>;
  timetable?: SchoolTimetable;
  officialProctoringPeriods: ExamProctoringPeriodsMap;
  onShowToast?: (msg: string) => void;
}

type ActiveTabKey = Ck1CampusKey | 'RECONCILE';

const CAPACITY_PRESETS: Ck1RoomCapacityPreset[] = [24, 25, 26, 28];

export const Ck1InvigilationScheduleView: React.FC<Ck1InvigilationScheduleViewProps> = ({
  config,
  teachers,
  departments,
  classes,
  subjects,
  weeklyTimetables,
  timetable,
  officialProctoringPeriods,
  onShowToast,
}) => {
  const academicYear = config.academicYear || '2026 - 2027';
  const latestSlots = useMemo(
    () => getLatestAvailableSlots(weeklyTimetables, timetable),
    [weeklyTimetables, timetable]
  );

  const initialSaved = useMemo(() => loadCk1LocalSavedState(academicYear), [academicYear]);

  const [sourceMode, setSourceMode] = useState<InvigilationSourceMode>('DRAFT');
  const [studentsPerRoom, setStudentsPerRoom] = useState<Ck1RoomCapacityPreset>(
    initialSaved?.studentsPerRoom ?? 26
  );
  const [thptRoomsMap, setThptRoomsMap] = useState<Ck1ThptRoomsMap>(() => {
    if (initialSaved?.thptRoomsMap && Object.keys(initialSaved.thptRoomsMap).length > 0) {
      return initialSaved.thptRoomsMap;
    }
    return buildDefaultThptRoomsMap(classes, latestSlots, 26);
  });
  const [manualOverrides, setManualOverrides] = useState<Record<string, string>>(
    initialSaved?.manualOverrides ?? {}
  );

  const [activeTab, setActiveTab] = useState<ActiveTabKey>('THPTDBK');
  const [reconcileCampusFilter, setReconcileCampusFilter] = useState<'ALL' | Ck1CampusKey>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);

  // Nguồn định mức CK1 (mặc định: Bảng Dự thảo phân công — khớp 100% Quyết định Hội đồng coi KT)
  const resolvedSource = useMemo(() => {
    if (sourceMode === 'OFFICIAL') {
      return {
        map: officialProctoringPeriods,
        sourceLabel: 'Đã kê thực tế (Tab 2)',
      };
    }
    return resolveDraftProctoringMap(
      config,
      teachers,
      departments,
      classes,
      subjects,
      weeklyTimetables,
      timetable,
      officialProctoringPeriods
    );
  }, [
    sourceMode,
    officialProctoringPeriods,
    config,
    teachers,
    departments,
    classes,
    subjects,
    weeklyTimetables,
    timetable,
  ]);

  const plan = useMemo(() => {
    return generateCk1InvigilationPlan({
      config,
      teachers,
      classes,
      slots: latestSlots,
      proctoringMap: resolvedSource.map,
      thptRoomsMap,
      studentsPerRoom,
      manualOverrides,
    });
  }, [config, teachers, classes, latestSlots, resolvedSource.map, thptRoomsMap, studentsPerRoom, manualOverrides]);

  // Danh sách giáo viên đủ điều kiện chọn tay cho từng điểm trường (những GV có tiết CK1 > 0 + toàn bộ GV cùng điểm để phòng cần thay thế khẩn)
  const teacherOptionsByCampus = useMemo(() => {
    const build = (campus: Ck1CampusKey) => {
      const targetMap = new Map(
        plan.campuses[campus].teacherAudits.map(a => [a.teacherId, a])
      );
      return teachers
        .filter(t => t.campus === campus)
        .map(t => ({
          id: t.id,
          name: t.name,
          target: targetMap.get(t.id)?.targetPeriods ?? 0,
          assigned: targetMap.get(t.id)?.assignedPeriods ?? 0,
        }))
        .sort((a, b) => {
          if ((b.target > 0 ? 1 : 0) !== (a.target > 0 ? 1 : 0)) {
            return (b.target > 0 ? 1 : 0) - (a.target > 0 ? 1 : 0);
          }
          return b.target - a.target || a.name.localeCompare(b.name, 'vi');
        });
    };
    return {
      THPTDBK: build('THPTDBK'),
      THCSDBK: build('THCSDBK'),
      THCSTK: build('THCSTK'),
    };
  }, [teachers, plan]);

  // Xác định tập hợp seatId đang bị trùng lịch để tô đỏ chính xác
  const conflictedSeatIds = useMemo(() => {
    const set = new Set<string>();
    for (const key of ['THPTDBK', 'THCSDBK', 'THCSTK'] as Ck1CampusKey[]) {
      const seen = new Map<string, string[]>();
      for (const s of plan.campuses[key].seats) {
        if (!s.teacherId) continue;
        const k = `${s.slotKey}__${s.teacherId}`;
        const list = seen.get(k) ?? [];
        list.push(s.seatId);
        seen.set(k, list);
      }
      for (const [, list] of seen) {
        if (list.length > 1) {
          list.forEach(id => set.add(id));
        }
      }
    }
    return set;
  }, [plan]);

  const persistState = (
    nextCap: Ck1RoomCapacityPreset,
    nextRooms: Ck1ThptRoomsMap,
    nextOverrides: Record<string, string>
  ) => {
    saveCk1LocalSavedState(academicYear, {
      studentsPerRoom: nextCap,
      thptRoomsMap: nextRooms,
      manualOverrides: nextOverrides,
      updatedAt: Date.now(),
    });
  };

  const handleSelectCapacityPreset = (cap: Ck1RoomCapacityPreset) => {
    const nextRooms = buildDefaultThptRoomsMap(classes, latestSlots, cap);
    // Bỏ ghim tay ở THPT khi đổi số phòng để thuật toán xếp lại đồng bộ
    const nextOverrides: Record<string, string> = {};
    for (const [seatId, tId] of Object.entries(manualOverrides)) {
      if (!seatId.startsWith('thpt-')) {
        nextOverrides[seatId] = tId;
      }
    }
    setStudentsPerRoom(cap);
    setThptRoomsMap(nextRooms);
    setManualOverrides(nextOverrides);
    persistState(cap, nextRooms, nextOverrides);
    onShowToast?.(`Đã cập nhật quy mô phòng thi THPT theo mức ~${cap} HS/phòng và tự động tính lại giám thị hành lang.`);
  };

  const handleAdjustThptRoom = (slotId: string, gradeField: 'k10' | 'k11' | 'k12', delta: number) => {
    const current = thptRoomsMap[slotId] ?? {};
    const curVal = current[gradeField] ?? 1;
    const nextVal = Math.max(1, Math.min(15, curVal + delta));
    if (nextVal === curVal) return;
    const nextRooms: Ck1ThptRoomsMap = {
      ...thptRoomsMap,
      [slotId]: {
        ...current,
        [gradeField]: nextVal,
      },
    };
    // Bỏ override cũ của slot này để không giữ mã phòng không còn tồn tại
    const nextOverrides: Record<string, string> = {};
    for (const [seatId, tId] of Object.entries(manualOverrides)) {
      if (!seatId.startsWith(`${slotId}_`)) {
        nextOverrides[seatId] = tId;
      }
    }
    setThptRoomsMap(nextRooms);
    setManualOverrides(nextOverrides);
    persistState(studentsPerRoom, nextRooms, nextOverrides);
  };

  const handleManualAssign = (seat: Ck1Seat, nextTeacherId: string) => {
    const nextOverrides = {
      ...manualOverrides,
      [seat.seatId]: nextTeacherId,
    };
    setManualOverrides(nextOverrides);
    persistState(studentsPerRoom, thptRoomsMap, nextOverrides);
  };

  const handleAutoReset = () => {
    const nextRooms = buildDefaultThptRoomsMap(classes, latestSlots, studentsPerRoom);
    setThptRoomsMap(nextRooms);
    setManualOverrides({});
    clearCk1LocalSavedState(academicYear);
    onShowToast?.('Đã xóa chỉnh sửa tay và xếp lại tự động lịch coi kiểm tra CK1 toàn trường.');
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      await exportCk1InvigilationScheduleExcel(plan);
      onShowToast?.('Đã xuất file Excel A4 Lịch coi kiểm tra CK1 (4 sheet: THPT, THCS ĐBK, THCS Tân Kiều, Đối soát tiết GV).');
    } catch (err) {
      console.error(err);
      onShowToast?.('Có lỗi khi xuất file Excel lịch coi kiểm tra CK1.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportDecisionDocx = async () => {
    try {
      setIsExportingDocx(true);
      const summary = await exportInvigilationDecisionDocxByPeriod(
        'ck1',
        config,
        teachers,
        departments,
        classes,
        subjects,
        latestSlots,
        weeklyTimetables,
        timetable,
        officialProctoringPeriods,
        {
          sourceMode,
          includeLocalEducation: true,
          includeExperientialActivities: false,
        }
      );
      onShowToast?.(
        `Đã xuất QĐ Hội đồng coi KT cuối kỳ 1 (Word A4): ${summary.totalCount} thành viên (${summary.leadershipCount} BGH/TK + ${summary.proctorCount} giám thị + ${summary.nonFocusedExtraCount} GV môn không KT tập trung + ${summary.staffCount} NV cứng).`
      );
    } catch (err) {
      console.error(err);
      onShowToast?.('Có lỗi khi xuất file Word Quyết định Hội đồng coi kiểm tra CK1.');
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const totalOverrideCount = Object.keys(manualOverrides).length;

  const thptPlan = plan.campuses.THPTDBK;
  const dbkPlan = plan.campuses.THCSDBK;
  const tkPlan = plan.campuses.THCSTK;

  const thptSlotsMorning = (thptPlan.thptSlots ?? []).filter(s => s.def.gradeGroup === 'K11_12');
  const thptSlotsAfternoon = (thptPlan.thptSlots ?? []).filter(s => s.def.gradeGroup === 'K10');

  const reconcileRows = useMemo(() => {
    const keys: Ck1CampusKey[] =
      reconcileCampusFilter === 'ALL'
        ? ['THPTDBK', 'THCSDBK', 'THCSTK']
        : [reconcileCampusFilter];
    const q = searchQuery.trim().toLowerCase();
    return keys
      .flatMap(k => plan.campuses[k].teacherAudits)
      .filter(a => {
        if (!q) return true;
        return (
          a.teacherName.toLowerCase().includes(q) ||
          plan.campuses[a.campusKey].campusLabel.toLowerCase().includes(q)
        );
      });
  }, [plan, reconcileCampusFilter, searchQuery]);

  const renderSeatSelect = (seat: Ck1Seat, customLabel?: string) => {
    const isConflict = conflictedSeatIds.has(seat.seatId);
    const isPinned = Boolean(manualOverrides[seat.seatId]);
    const opts = teacherOptionsByCampus[seat.campusKey];

    return (
      <div
        key={seat.seatId}
        className={`flex flex-col gap-0.5 rounded-lg border px-2 py-1.5 transition-colors ${
          isConflict
            ? 'border-rose-500 bg-rose-50'
            : isPinned
              ? 'border-indigo-400 bg-indigo-50/70'
              : 'border-slate-200 bg-white hover:border-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
          <span
            className={
              isConflict
                ? 'text-rose-700'
                : 'text-slate-600'
            }
          >
            {customLabel ?? seat.roomLabel}
            {isPinned ? ' • Ghim' : ''}
          </span>
          <span className="text-slate-400 font-semibold">
            {seat.durationMinutes}p ({formatPeriodNumber(seat.periods)}t)
          </span>
        </div>
        <select
          value={seat.teacherId}
          onChange={e => handleManualAssign(seat, e.target.value)}
          className={`w-full bg-transparent text-xs font-semibold focus:outline-none cursor-pointer truncate ${
            isConflict ? 'text-rose-800' : 'text-slate-900'
          }`}
          title={`${seat.teacherName} • ${seat.slotLabel}`}
        >
          {opts.map(opt => (
            <option key={opt.id} value={opt.id}>
              {opt.name} ({formatPeriodNumber(opt.assigned)}/{formatPeriodNumber(opt.target)}t)
            </option>
          ))}
        </select>
        {isConflict && (
          <span className="text-[10px] font-bold text-rose-600 flex items-center gap-0.5">
            <AlertTriangle className="w-3 h-3 shrink-0" /> Trùng giờ thi
          </span>
        )}
      </div>
    );
  };

  const renderThcsMatrix = (campusKey: 'THCSDBK' | 'THCSTK') => {
    const cp = plan.campuses[campusKey];
    const rooms = cp.thcsRooms ?? [];
    const k89 = rooms.filter(r => r.shift === 'K8_9');
    const k67 = rooms.filter(r => r.shift === 'K6_7');

    const renderShiftBlock = (
      title: string,
      shiftRooms: typeof rooms,
      session: 'Sáng' | 'Chiều'
    ) => (
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-emerald-950 uppercase tracking-tight">
              {title}
            </h3>
            <p className="text-xs text-emerald-800/80 font-medium">
              {shiftRooms.length} phòng × 9,00 tiết/phòng = {shiftRooms.length * 9} tiết • Nghỉ 45 phút giữa 2 môn cùng buổi
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-white border border-emerald-300 text-[11px] font-bold text-emerald-900">
            {session === 'Sáng' ? '07h30 bắt đầu' : '13h30 bắt đầu'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-xs">
            <thead>
              <tr className="bg-slate-800 text-white">
                <th className="px-2.5 py-2.5 text-center font-bold border border-slate-700 w-28">Phòng thi</th>
                {CK1_THCS_SUBJECT_SLOTS.map(sub => (
                  <th key={sub.key} className="px-2.5 py-2 text-center font-bold border border-slate-700">
                    <div>{sub.shortLabel} ({sub.durationMinutes}p • {formatPeriodNumber(sub.periods)}t)</div>
                    <div className="text-[10px] font-medium text-slate-300 mt-0.5">
                      {sub.dateStr.slice(0, 5)} • {session === 'Sáng' ? sub.morningTime : sub.afternoonTime}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shiftRooms.map((room, rIdx) => {
                const showGradeDivider = rIdx > 0 && shiftRooms[rIdx - 1].gradeNumber !== room.gradeNumber;
                return (
                  <React.Fragment key={room.roomLabel}>
                    {showGradeDivider && (
                      <tr className="bg-emerald-50/80">
                        <td
                          colSpan={7}
                          className="px-3 py-1 text-center text-[11px] font-bold text-emerald-900 border border-emerald-200 uppercase tracking-wide"
                        >
                          Khối {room.gradeNumber}
                        </td>
                      </tr>
                    )}
                    <tr className={rIdx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="px-2 py-1.5 text-center font-black text-slate-900 border border-slate-200">
                        {room.roomLabel}
                      </td>
                      {CK1_THCS_SUBJECT_SLOTS.map(sub => {
                        const seat = room.seatsBySubjectKey[sub.key];
                        if (!seat) {
                          return <td key={sub.key} className="border border-slate-200 px-2 py-1.5" />;
                        }
                        const isConflict = conflictedSeatIds.has(seat.seatId);
                        const isPinned = Boolean(manualOverrides[seat.seatId]);
                        const opts = teacherOptionsByCampus[campusKey];
                        return (
                          <td
                            key={sub.key}
                            className={`border border-slate-200 px-1.5 py-1 ${
                              isConflict
                                ? 'bg-rose-50'
                                : isPinned
                                  ? 'bg-indigo-50/60'
                                  : ''
                            }`}
                          >
                            <select
                              value={seat.teacherId}
                              onChange={e => handleManualAssign(seat, e.target.value)}
                              className={`w-full bg-transparent text-[11.5px] font-semibold focus:outline-none cursor-pointer truncate ${
                                isConflict ? 'text-rose-700' : 'text-slate-900'
                              }`}
                            >
                              {opts.map(opt => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.name} ({formatPeriodNumber(opt.assigned)}/{formatPeriodNumber(opt.target)}t)
                                </option>
                              ))}
                            </select>
                          </td>
                        );
                      })}
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
            {cp.thcsSubjectCoverageByShift?.[
              session === 'Sáng' ? 'K8_9' : 'K6_7'
            ] && (
              <tfoot>
                <tr className="bg-emerald-50/80 text-emerald-950">
                  <td className="border border-emerald-200 px-2 py-2 text-center text-[10px] font-black leading-tight">
                    GV chuyên môn /<br />Anh trực nghe
                  </td>
                  {CK1_THCS_SUBJECT_SLOTS.map(sub => {
                    const cov =
                      cp.thcsSubjectCoverageByShift?.[
                        session === 'Sáng' ? 'K8_9' : 'K6_7'
                      ]?.[sub.key] ?? [];
                    return (
                      <td
                        key={sub.key}
                        className="border border-emerald-200 px-2 py-1.5 text-[10.5px] leading-snug align-top"
                      >
                        {cov.map(item => (
                          <div key={item.reqKey} className="space-y-0.5">
                            {item.isEnglish && (
                              <div className="font-black text-emerald-800">
                                Nghe ({item.assignedTeachers.length}/{item.totalEligibleSubjectTeachers}):
                              </div>
                            )}
                            {item.assignedTeachers.map(t => (
                              <div key={t.teacherId} className="font-semibold text-emerald-900">
                                {t.teacherName}{' '}
                                <span className="text-emerald-700 font-normal">({t.taughtGradesLabel})</span>
                              </div>
                            ))}
                          </div>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    );

    return (
      <div className="space-y-4">
        {renderShiftBlock('1. Khối 8, 9 (Buổi sáng)', k89, 'Sáng')}
        {renderShiftBlock('2. Khối 6, 7 (Buổi chiều)', k67, 'Chiều')}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Thanh tiêu đề & điều khiển chính */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4 print:border-none print:shadow-none print:p-0">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                Lịch CK1: 04/01 – 08/01/2027
              </span>
              <span className="px-2.5 py-0.5 rounded-full font-bold bg-slate-100 text-slate-800 border border-slate-200">
                Quy đổi: 45 phút = 1 tiết
              </span>
              <span className="px-2.5 py-0.5 rounded-full font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                Nguồn tiết: {resolvedSource.sourceLabel}
              </span>
              {totalOverrideCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full font-bold bg-amber-50 text-amber-800 border border-amber-300">
                  {totalOverrideCount} ô đã ghim tay
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-indigo-600 shrink-0" />
              <span>Phân Công Lịch Coi Kiểm Tra Cuối Kỳ I (3 Điểm Trường)</span>
            </h2>
            <p className="text-xs text-slate-600 font-medium">
              Xếp cố định theo từng phòng và từng môn ở THPT kèm giám thị hành lang tự động; cân bằng sát định mức tiết coi CK1 của từng giáo viên.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleAutoReset}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Xếp lại tự động
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              In A4
            </button>
            <button
              type="button"
              onClick={handleExportDecisionDocx}
              disabled={isExportingDocx}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors disabled:opacity-60"
              title="Xuất Quyết định thành lập Hội đồng coi kiểm tra cuối kỳ 1 (Word A4 đúng thể thức) gồm toàn bộ GV coi KT + GV môn không kiểm tra tập trung + NV hỗ trợ"
            >
              <FileText className="w-3.5 h-3.5" />
              {isExportingDocx ? 'Đang xuất QĐ...' : 'Xuất QĐ Word (A4)'}
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExporting}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {isExporting ? 'Đang xuất...' : 'Xuất Excel A4'}
            </button>
          </div>
        </div>

        {/* Bộ chọn nguồn số tiết & sĩ số/phòng THPT */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 print:hidden">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">Nguồn phân bổ tiết CK1:</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => setSourceMode('DRAFT')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  sourceMode === 'DRAFT'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Dự thảo phân công
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('OFFICIAL')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  sourceMode === 'OFFICIAL'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đã kê thực tế (Tab 2)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">Mức sĩ số/phòng THPT:</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
              {CAPACITY_PRESETS.map(cap => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => handleSelectCapacityPreset(cap)}
                  className={`px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                    studentsPerRoom === cap
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ~{cap} HS{cap === 26 ? ' ★' : ''}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4 Thẻ thống kê nhanh */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-indigo-700">
            <span>THPT Điểm chính</span>
            <Building2 className="w-4 h-4" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-slate-900">
            {formatPeriodNumber(thptPlan.totalRequiredPeriods)}
            <span className="text-sm font-bold text-slate-400"> / {formatPeriodNumber(thptPlan.totalTargetPeriods)}t</span>
          </div>
          <div className="mt-1 text-[11px] font-semibold text-slate-600">
            Phòng: {formatPeriodNumber(thptPlan.totalRoomPeriods)}t • HL: {formatPeriodNumber(thptPlan.totalHallwayPeriods)}t • {thptPlan.teacherAudits.length} GV
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>THCS Đốc Binh Kiều</span>
            <Users className="w-4 h-4" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-slate-900">
            {formatPeriodNumber(dbkPlan.totalRequiredPeriods)}
            <span className="text-sm font-bold text-slate-400"> / {formatPeriodNumber(dbkPlan.totalTargetPeriods)}t</span>
          </div>
          <div className="mt-1 text-[11px] font-semibold text-slate-600">
            {dbkPlan.thcsK89Count}P Sáng + {dbkPlan.thcsK67Count}P Chiều • {dbkPlan.teacherAudits.length} GV
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-teal-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-teal-700">
            <span>THCS Tân Kiều</span>
            <Users className="w-4 h-4" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-slate-900">
            {formatPeriodNumber(tkPlan.totalRequiredPeriods)}
            <span className="text-sm font-bold text-slate-400"> / {formatPeriodNumber(tkPlan.totalTargetPeriods)}t</span>
          </div>
          <div className="mt-1 text-[11px] font-semibold text-slate-600">
            {tkPlan.thcsK89Count}P Sáng + {tkPlan.thcsK67Count}P Chiều • {tkPlan.teacherAudits.length} GV
          </div>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-2xs ${
            plan.totalConflicts === 0
              ? 'bg-emerald-50 border-emerald-300'
              : 'bg-rose-50 border-rose-300'
          }`}
        >
          <div
            className={`flex items-center justify-between text-xs font-bold ${
              plan.totalConflicts === 0 ? 'text-emerald-800' : 'text-rose-800'
            }`}
          >
            <span>Kiểm tra xung đột & sai lệch</span>
            {plan.totalConflicts === 0 ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
          </div>
          <div
            className={`mt-1.5 text-2xl font-black ${
              plan.totalConflicts === 0 ? 'text-emerald-900' : 'text-rose-900'
            }`}
          >
            {plan.totalConflicts === 0 ? '0 xung đột' : `${plan.totalConflicts} trùng giờ`}
          </div>
          <div
            className={`mt-1 text-[11px] font-semibold ${
              plan.totalConflicts === 0 ? 'text-emerald-800' : 'text-rose-800'
            }`}
          >
            Lệch TB/GV: ±{formatPeriodNumber(roundPeriods((thptPlan.meanAbsTeacherDelta + dbkPlan.meanAbsTeacherDelta + tkPlan.meanAbsTeacherDelta) / 3))}t • Lệch lớn nhất: ±{formatPeriodNumber(Math.max(thptPlan.maxAbsTeacherDelta, dbkPlan.maxAbsTeacherDelta, tkPlan.maxAbsTeacherDelta))}t
          </div>
        </div>
      </div>

      {/* Thanh chuyển điểm trường */}
      <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200 print:hidden">
        {(
          [
            { key: 'THPTDBK', label: `THPT Điểm chính (${thptPlan.thptSlots?.length ?? 0} môn thi)` },
            { key: 'THCSDBK', label: `THCS Đốc Binh Kiều (${(dbkPlan.thcsRooms ?? []).length} phòng)` },
            { key: 'THCSTK', label: `THCS Tân Kiều (${(tkPlan.thcsRooms ?? []).length} phòng)` },
            {
              key: 'RECONCILE',
              label: `Theo Giáo Viên & Môn (${thptPlan.teacherAudits.length + dbkPlan.teacherAudits.length + tkPlan.teacherAudits.length} GV)`,
            },
          ] as Array<{ key: ActiveTabKey; label: string }>
        ).map(tab => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === tab.key
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* NỘI DUNG TỪNG ĐIỂM TRƯỜNG */}
      {activeTab === 'THPTDBK' && (
        <div className="space-y-4">
          {/* Quy tắc giám thị hành lang */}
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-amber-950">
            <span className="font-black flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
              Quy tắc Giám thị hành lang (HL) THPT:
            </span>
            <span className="font-semibold">
              • <strong>Khối 10:</strong> &lt; 4 phòng → 1 HL; &gt; 5 phòng → 2 HL
            </span>
            <span className="font-semibold">
              • <strong>Khối 11, 12:</strong> luôn ≥ 2 HL (K12 ≤ 4 phòng → 2 HL; K12 &gt; 4 phòng → 3 HL)
            </span>
            <span className="text-amber-800 italic">
              (Bấm +/- số phòng từng môn để điều chỉnh trực tiếp, số HL tự động cập nhật)
            </span>
          </div>

          {[
            {
              title: '1. Khối 11, 12 (Buổi sáng)',
              subtitle: 'Thứ Hai 04/01 đến Thứ Sáu 08/01/2027 • K11 (45p/60p/90p) • K12 (50p/60p/90p)',
              slots: thptSlotsMorning,
            },
            {
              title: '2. Khối 10 (Buổi chiều)',
              subtitle: 'Thứ Hai 04/01 đến Thứ Sáu 08/01/2027 • Thời lượng 45p / 60p / 90p',
              slots: thptSlotsAfternoon,
            },
          ].map(group => (
            <div key={group.title} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="px-4 py-3 bg-indigo-50 border-b border-indigo-200">
                <h3 className="text-sm font-black text-indigo-950 uppercase tracking-tight">
                  {group.title}
                </h3>
                <p className="text-xs text-indigo-800/80 font-medium">{group.subtitle}</p>
              </div>

              <div className="divide-y divide-slate-200">
                {group.slots.map(sl => {
                  const roomSeats = sl.seats.filter(s => s.role === 'ROOM');
                  const hlSeats = sl.seats.filter(s => s.role === 'HALLWAY');
                  return (
                    <div key={sl.def.id} className="p-3.5 sm:p-4 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold">
                              {sl.def.dayOfWeek}, {sl.def.dateStr.slice(0, 5)}
                            </span>
                            <span className="text-sm font-black text-slate-900">
                              {sl.def.subjectLabel}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold">
                              {sl.hallwayCount} GT hành lang
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-bold">
                              Tổng {formatPeriodNumber(sl.totalSlotPeriods)} tiết
                            </span>
                          </div>
                          <div className="text-[11.5px] font-medium text-slate-600">
                            {sl.def.timeDisplay} • Thời lượng: {sl.def.durationDisplay}
                            {sl.def.note ? ` • ${sl.def.note}` : ''}
                          </div>
                        </div>

                        {/* Điều chỉnh nhanh số phòng */}
                        <div className="flex flex-wrap items-center gap-2 text-xs print:hidden">
                          {sl.def.gradeGroup === 'K10' ? (
                            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1">
                              <span className="font-bold text-slate-700">K10 ({sl.k10Students} HS):</span>
                              <button
                                type="button"
                                onClick={() => handleAdjustThptRoom(sl.def.id, 'k10', -1)}
                                className="p-0.5 rounded hover:bg-slate-200 cursor-pointer"
                                aria-label="Giảm phòng K10"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-black text-slate-900 w-6 text-center">{sl.roomsK10}P</span>
                              <button
                                type="button"
                                onClick={() => handleAdjustThptRoom(sl.def.id, 'k10', 1)}
                                className="p-0.5 rounded hover:bg-slate-200 cursor-pointer"
                                aria-label="Tăng phòng K10"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1">
                                <span className="font-bold text-slate-700">K11 ({sl.k11Students} HS):</span>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustThptRoom(sl.def.id, 'k11', -1)}
                                  className="p-0.5 rounded hover:bg-slate-200 cursor-pointer"
                                  aria-label="Giảm phòng K11"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="font-black text-slate-900 w-6 text-center">{sl.roomsK11}P</span>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustThptRoom(sl.def.id, 'k11', 1)}
                                  className="p-0.5 rounded hover:bg-slate-200 cursor-pointer"
                                  aria-label="Tăng phòng K11"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1">
                                <span className="font-bold text-slate-700">K12 ({sl.k12Students} HS):</span>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustThptRoom(sl.def.id, 'k12', -1)}
                                  className="p-0.5 rounded hover:bg-slate-200 cursor-pointer"
                                  aria-label="Giảm phòng K12"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="font-black text-slate-900 w-6 text-center">{sl.roomsK12}P</span>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustThptRoom(sl.def.id, 'k12', 1)}
                                  className="p-0.5 rounded hover:bg-slate-200 cursor-pointer"
                                  aria-label="Tăng phòng K12"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <div>
                          <div className="text-[11px] font-bold text-slate-600 mb-1.5 uppercase tracking-wide">
                            Danh sách giám thị bốc thăm ({roomSeats.length} phòng + {hlSeats.length} hành lang = {sl.seats.length} giám thị)
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2">
                            {[...sl.seats]
                              .sort((a, b) => a.teacherName.localeCompare(b.teacherName, 'vi'))
                              .map((seat, idx) => renderSeatSelect(seat, `GT ${String(idx + 1).padStart(2, '0')}`))}
                          </div>
                        </div>

                        {sl.subjectCoverage && sl.subjectCoverage.length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border px-3 py-2 text-xs bg-emerald-50/80 border-emerald-200 text-emerald-950">
                            {sl.subjectCoverage.map(cov => (
                              <div key={cov.reqKey} className="flex flex-wrap items-center gap-1">
                                <span className="font-black shrink-0 text-emerald-900">
                                  {cov.isEnglish
                                    ? `GV Tiếng Anh trực nghe (${cov.assignedTeachers.length}/${cov.totalEligibleSubjectTeachers}):`
                                    : `GV trực đề ${cov.label}:`}
                                </span>
                                <span className="font-semibold text-emerald-800">
                                  {cov.assignedTeachers.length > 0
                                    ? cov.assignedTeachers
                                        .map(t =>
                                          cov.isEnglish
                                            ? t.teacherName
                                            : `${t.teacherName} (${t.taughtGradesLabel})`
                                        )
                                        .join(', ')
                                    : 'Chưa có'}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {sl.def.slotIndexInSession === 2 && (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border px-3 py-2 text-xs bg-rose-50/80 border-rose-200 text-rose-950">
                            <span className="font-black shrink-0">
                              {sl.leavingAfterM1.length > 0
                                ? `Về sau Môn 1 (${sl.leavingAfterM1.length} GV):`
                                : 'Không có GV về sau Môn 1'}
                            </span>
                            {sl.leavingAfterM1.length > 0 && (
                              <span className="font-semibold text-rose-900">
                                {sl.leavingAfterM1.map(x => x.teacherName).join(', ')}
                              </span>
                            )}
                            {sl.joiningAtM2.length > 0 && (
                              <span className="sm:ml-auto text-indigo-800 font-semibold">
                                • Vào thêm M2 ({sl.joiningAtM2.length}): {sl.joiningAtM2.map(x => x.teacherName).join(', ')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          <p className="text-xs text-slate-500 italic px-1">
            Lưu ý: Môn Công nghệ 12 (lớp 12CB5) không có trong lịch kiểm tra tập trung đính kèm. Chênh lệch nhỏ giữa tổng THPT quy định ({formatPeriodNumber(thptPlan.totalRequiredPeriods)}t) và tổng dự thảo ({formatPeriodNumber(thptPlan.totalTargetPeriods)}t) do làm tròn sĩ số/phòng ({studentsPerRoom} HS/phòng).
          </p>
        </div>
      )}

      {activeTab === 'THCSDBK' && renderThcsMatrix('THCSDBK')}
      {activeTab === 'THCSTK' && renderThcsMatrix('THCSTK')}

      {activeTab === 'RECONCILE' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'ALL', label: 'Toàn trường' },
                  { key: 'THPTDBK', label: 'THPT Điểm chính' },
                  { key: 'THCSDBK', label: 'THCS ĐBK' },
                  { key: 'THCSTK', label: 'THCS Tân Kiều' },
                ] as Array<{ key: 'ALL' | Ck1CampusKey; label: string }>
              ).map(f => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setReconcileCampusFilter(f.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${
                    reconcileCampusFilter === f.key
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Tìm tên giáo viên..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2.5 py-2.5 text-center w-12 border border-slate-700">STT</th>
                  <th className="px-3 py-2.5 text-left border border-slate-700 w-52">Họ và tên GV</th>
                  <th className="px-2.5 py-2.5 text-center border border-slate-700 w-36">Điểm trường</th>
                  <th className="px-2.5 py-2.5 text-center border border-slate-700 w-24">Tiết dự thảo</th>
                  <th className="px-2.5 py-2.5 text-center border border-slate-700 w-24">Tiết đã xếp</th>
                  <th className="px-2.5 py-2.5 text-center border border-slate-700 w-24">Chênh lệch</th>
                  <th className="px-2.5 py-2.5 text-center border border-slate-700 w-24">Số phòng coi</th>
                  <th className="px-3 py-2.5 text-left border border-slate-700">Chi tiết lịch coi thi (Buổi, ngày, môn)</th>
                </tr>
              </thead>
              <tbody>
                {reconcileRows.map((a, idx) => {
                  const isBigDelta = Math.abs(a.deltaPeriods) > 0.5;
                  return (
                    <tr
                      key={a.teacherId}
                      className={
                        a.conflictCount > 0
                          ? 'bg-rose-50'
                          : idx % 2 === 1
                            ? 'bg-slate-50/60'
                            : 'bg-white'
                      }
                    >
                      <td className="px-2 py-2 text-center font-semibold text-slate-500 border border-slate-200">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2 font-bold text-slate-900 border border-slate-200">
                        {a.teacherName}
                        {a.conflictCount > 0 && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                            Trùng {a.conflictCount}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-center text-slate-600 font-medium border border-slate-200">
                        {plan.campuses[a.campusKey].campusLabel}
                      </td>
                      <td className="px-2 py-2 text-center font-bold text-slate-800 border border-slate-200">
                        {formatPeriodNumber(a.targetPeriods)}
                      </td>
                      <td className="px-2 py-2 text-center font-black text-indigo-700 border border-slate-200">
                        {formatPeriodNumber(a.assignedPeriods)}
                      </td>
                      <td
                        className={`px-2 py-2 text-center font-black border border-slate-200 ${
                          isBigDelta
                            ? 'text-rose-700'
                            : Math.abs(a.deltaPeriods) <= 0.05
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {a.deltaPeriods > 0 ? '+' : ''}
                        {formatPeriodNumber(a.deltaPeriods)}
                      </td>
                      <td className="px-2 py-2 text-center font-black text-slate-800 border border-slate-200">
                        {a.roomCount + a.hallwayCount}
                      </td>
                      <td className="px-2.5 py-2 border border-slate-200">
                        <div className="flex flex-col gap-1">
                          {formatTeacherScheduleLinesByDate(a.seats).map(line => (
                            <div
                              key={line}
                              className="text-[11px] font-medium text-slate-800 leading-snug"
                            >
                              {line}
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

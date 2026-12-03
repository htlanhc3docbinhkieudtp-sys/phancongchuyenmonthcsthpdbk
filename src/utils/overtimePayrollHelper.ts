import ExcelJS from 'exceljs';
import { TeacherActualWorkload } from './actualTeachingHoursHelper';
import { roundPeriods } from './examProctoringPeriodsHelper';
import { OvertimeRateRecord, OvertimeRatesPayload } from './adminSessionHelper';

export const ANNUAL_OVERTIME_CAP_PERIODS = 200; // TT 21/2025/TT-BGDĐT

export type PayrollRateMode = 'OVERTIME_150' | 'REGULAR_100';

export interface TeacherOvertimePayrollRow {
  teacherId: string;
  teacherName: string;
  callingName: string;
  teacherCode: string;
  departmentId: string;
  departmentName: string;
  campus: 'THPTDBK' | 'THCSDBK' | 'THCSTK' | string;
  campusLabel: string;
  teachingLevel: 'THPT' | 'THCS';
  role: string;
  isBGH: boolean;
  // Periods (Full Year Tuần 1 -> 35)
  teachingPeriods: number;
  concurrentPeriods: number;
  proctoringPeriods: number;
  examDeductionPeriods: number;
  manualAdjustment: number;
  totalConvertedPeriods: number;
  standardPeriods: number;
  rawBalancePeriods: number;
  payablePeriods: number; // capped at 200t if applyCap200 = true
  cappedOutPeriods: number; // > 200t excluded by TT 21/2025 cap
  // Salary rate data from Tien_1_tiet_giao_vien_T12-2026.xlsx
  matchedRate: boolean;
  matchType: 'EXACT' | 'NORMALIZED' | 'UNMATCHED';
  rateRecord: OvertimeRateRecord | null;
  unitRate100: number;
  unitRate150: number;
  appliedUnitRate: number;
  totalAmountVnd: number;
}

export interface CampusPayrollStats {
  campus: string;
  label: string;
  totalTeachers: number;
  surplusTeacherCount: number;
  deficitTeacherCount: number;
  rawSurplusPeriods: number;
  payablePeriods: number;
  totalAmountVnd: number;
}

export interface OvertimePayrollSummary {
  totalTeachers: number;
  matchedTeachersCount: number;
  bghExcludedCount: number;
  bghSurplusPeriodsTotal: number;
  surplusTeacherCount: number;
  deficitTeacherCount: number;
  exactTeacherCount: number;
  overCapTeacherCount: number;
  rawSurplusPeriods: number;
  totalPayablePeriods: number;
  totalAmountVnd: number;
  campuses: CampusPayrollStats[];
}

export function getCampusLabel(campus: string): string {
  switch (campus) {
    case 'THPTDBK':
      return 'THPT Đốc Binh Kiều';
    case 'THCSDBK':
      return 'THCS Đốc Binh Kiều';
    case 'THCSTK':
      return 'THCS Tân Kiều';
    default:
      return campus || 'Khác';
  }
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

function normalizeBasicName(s: string): string {
  return String(s || '')
    .normalize('NFC')
    .replace(/\(TT\)|\(TP\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function stripVietnameseAccents(s: string): string {
  return normalizeBasicName(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

export function buildOvertimePayrollRows(
  fullYearWorkloads: TeacherActualWorkload[],
  ratesPayload: OvertimeRatesPayload,
  rateMode: PayrollRateMode = 'OVERTIME_150',
  applyCap200 = true,
  manualAdjustments: Record<string, number> = {}
): { rows: TeacherOvertimePayrollRow[]; summary: OvertimePayrollSummary } {
  const byExact = new Map<string, OvertimeRateRecord>();
  const byNoAccent = new Map<string, OvertimeRateRecord[]>();

  for (const rec of ratesPayload.records) {
    const basic = normalizeBasicName(rec.rawName);
    byExact.set(basic, rec);
    const noAcc = stripVietnameseAccents(rec.rawName);
    const bucket = byNoAccent.get(noAcc) || [];
    bucket.push(rec);
    byNoAccent.set(noAcc, bucket);
  }

  const rows: TeacherOvertimePayrollRow[] = fullYearWorkloads.map((w) => {
    const isBGH =
      w.role === 'HieuTruong' ||
      w.role === 'PhoHieuTruong' ||
      w.departmentName.toLowerCase().includes('ban giám hiệu');

    const basic = normalizeBasicName(w.teacherName);
    const exactMatch = byExact.get(basic) || null;
    let rateRecord = exactMatch;
    let matchType: 'EXACT' | 'NORMALIZED' | 'UNMATCHED' = exactMatch ? 'EXACT' : 'UNMATCHED';

    if (!rateRecord && !isBGH) {
      const candidates = byNoAccent.get(stripVietnameseAccents(w.teacherName)) || [];
      if (candidates.length === 1) {
        rateRecord = candidates[0];
        matchType = 'NORMALIZED';
      }
    }

    const rawBalance = roundPeriods(w.semesterBalance);
    const positiveSurplus = rawBalance > 0 ? rawBalance : 0;
    const payablePeriods =
      rateRecord && positiveSurplus > 0
        ? applyCap200
          ? roundPeriods(Math.min(positiveSurplus, ANNUAL_OVERTIME_CAP_PERIODS))
          : positiveSurplus
        : 0;
    const cappedOutPeriods =
      rateRecord && applyCap200 && positiveSurplus > ANNUAL_OVERTIME_CAP_PERIODS
        ? roundPeriods(positiveSurplus - ANNUAL_OVERTIME_CAP_PERIODS)
        : 0;

    const unitRate100 = rateRecord?.tien1TietThuong ?? 0;
    const unitRate150 = rateRecord?.tien1TietThuaGio ?? 0;
    const appliedUnitRate = rateMode === 'OVERTIME_150' ? unitRate150 : unitRate100;
    const totalAmountVnd = payablePeriods > 0 && appliedUnitRate > 0 ? Math.round(payablePeriods * appliedUnitRate) : 0;

    const proctoringPeriods = roundPeriods(w.examProctoring?.inRange || 0);
    const examDeductionPeriods = roundPeriods(w.examDeductions?.inRange || 0);
    const concurrentPeriods = roundPeriods(w.semesterReductionPeriods || 0);
    const manualAdj = roundPeriods(manualAdjustments[w.teacherId] || 0);

    return {
      teacherId: w.teacherId,
      teacherName: w.teacherName,
      callingName: w.callingName,
      teacherCode: w.teacherCode,
      departmentId: w.departmentId,
      departmentName: w.departmentName,
      campus: w.campus,
      campusLabel: getCampusLabel(w.campus),
      teachingLevel: w.level,
      role: w.role,
      isBGH,
      teachingPeriods: roundPeriods(w.semesterTotalTeaching),
      concurrentPeriods,
      proctoringPeriods,
      examDeductionPeriods,
      manualAdjustment: manualAdj,
      totalConvertedPeriods: roundPeriods(w.semesterTotalPeriods),
      standardPeriods: roundPeriods(w.semesterRequiredPeriods),
      rawBalancePeriods: rawBalance,
      payablePeriods,
      cappedOutPeriods,
      matchedRate: Boolean(rateRecord),
      matchType,
      rateRecord,
      unitRate100,
      unitRate150,
      appliedUnitRate,
      totalAmountVnd,
    };
  });

  const campusOrder = ['THPTDBK', 'THCSDBK', 'THCSTK'];
  const campusMap = new Map<string, CampusPayrollStats>();
  for (const c of campusOrder) {
    campusMap.set(c, {
      campus: c,
      label: getCampusLabel(c),
      totalTeachers: 0,
      surplusTeacherCount: 0,
      deficitTeacherCount: 0,
      rawSurplusPeriods: 0,
      payablePeriods: 0,
      totalAmountVnd: 0,
    });
  }

  let matchedTeachersCount = 0;
  let bghExcludedCount = 0;
  let bghSurplusPeriodsTotal = 0;
  let surplusTeacherCount = 0;
  let deficitTeacherCount = 0;
  let exactTeacherCount = 0;
  let overCapTeacherCount = 0;
  let rawSurplusPeriods = 0;
  let totalPayablePeriods = 0;
  let totalAmountVnd = 0;

  for (const row of rows) {
    const campStats = campusMap.get(row.campus);
    if (campStats) campStats.totalTeachers += 1;

    if (row.isBGH || !row.matchedRate) {
      if (row.isBGH) {
        bghExcludedCount += 1;
        if (row.rawBalancePeriods > 0) {
          bghSurplusPeriodsTotal = roundPeriods(bghSurplusPeriodsTotal + row.rawBalancePeriods);
        }
      }
      continue;
    }

    matchedTeachersCount += 1;
    if (row.rawBalancePeriods > 0) {
      surplusTeacherCount += 1;
      rawSurplusPeriods = roundPeriods(rawSurplusPeriods + row.rawBalancePeriods);
      totalPayablePeriods = roundPeriods(totalPayablePeriods + row.payablePeriods);
      totalAmountVnd += row.totalAmountVnd;
      if (row.cappedOutPeriods > 0) overCapTeacherCount += 1;
      if (campStats) {
        campStats.surplusTeacherCount += 1;
        campStats.rawSurplusPeriods = roundPeriods(campStats.rawSurplusPeriods + row.rawBalancePeriods);
        campStats.payablePeriods = roundPeriods(campStats.payablePeriods + row.payablePeriods);
        campStats.totalAmountVnd += row.totalAmountVnd;
      }
    } else if (row.rawBalancePeriods < 0) {
      deficitTeacherCount += 1;
      if (campStats) campStats.deficitTeacherCount += 1;
    } else {
      exactTeacherCount += 1;
    }
  }

  return {
    rows,
    summary: {
      totalTeachers: rows.length,
      matchedTeachersCount,
      bghExcludedCount,
      bghSurplusPeriodsTotal,
      surplusTeacherCount,
      deficitTeacherCount,
      exactTeacherCount,
      overCapTeacherCount,
      rawSurplusPeriods,
      totalPayablePeriods,
      totalAmountVnd,
      campuses: campusOrder.map((c) => campusMap.get(c)!),
    },
  };
}

export async function exportOvertimePayrollExcel(
  rows: TeacherOvertimePayrollRow[],
  summary: OvertimePayrollSummary,
  academicYear: string,
  rateMode: PayrollRateMode,
  applyCap200: boolean
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Trường THCS và THPT Đốc Binh Kiều (Quản trị BGH)';
  wb.created = new Date();

  const rateLabel = rateMode === 'OVERTIME_150' ? '150% (TT 21/2025)' : '100% (Đơn giá tiết thường)';

  // Sheet 1: Tổng hợp chi trả toàn trường
  const wsSummary = wb.addWorksheet('Tổng hợp Chi trả', {
    views: [{ showGridLines: true }],
  });

  wsSummary.mergeCells('A1:F1');
  wsSummary.getCell('A1').value = 'BẢNG TỔNG HỢP THANH TOÁN TIỀN DẠY THỪA GIỜ (TÀI LIỆU BẢO MẬT - BGH)';
  wsSummary.getCell('A1').font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: 'FF1E293B' } };
  wsSummary.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

  wsSummary.mergeCells('A2:F2');
  wsSummary.getCell('A2').value = `Trường THCS và THPT Đốc Binh Kiều • Năm học ${academicYear} • Áp dụng: ${rateLabel} • Trần ${applyCap200 ? '200 tiết/năm' : 'Không giới hạn'}`;
  wsSummary.getCell('A2').font = { name: 'Times New Roman', size: 11, italic: true, color: { argb: 'FF475569' } };
  wsSummary.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

  wsSummary.addRow([]);
  const sumHeader = wsSummary.addRow([
    'Điểm trường / Cấp học',
    'Tổng số GV bảng lương',
    'Số GV thừa giờ',
    'Số GV thiếu giờ',
    'Tổng số tiết thừa thanh toán',
    'Tổng thành tiền thừa giờ (VNĐ)',
  ]);
  sumHeader.eachCell((cell) => {
    cell.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  });

  for (const camp of summary.campuses) {
    const r = wsSummary.addRow([
      camp.label,
      camp.totalTeachers,
      camp.surplusTeacherCount,
      camp.deficitTeacherCount,
      camp.payablePeriods,
      camp.totalAmountVnd,
    ]);
    r.eachCell((cell, colNumber) => {
      cell.font = { name: 'Times New Roman', size: 11 };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
      if (colNumber >= 2 && colNumber <= 4) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (colNumber === 5) {
        cell.numFmt = '#,##0.##';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
      if (colNumber === 6) {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.font = { name: 'Times New Roman', size: 11, bold: true };
      }
    });
  }

  const totalRow = wsSummary.addRow([
    'TỔNG TOÀN TRƯỜNG (Đã loại CBQL theo quy định)',
    summary.matchedTeachersCount,
    summary.surplusTeacherCount,
    summary.deficitTeacherCount,
    summary.totalPayablePeriods,
    summary.totalAmountVnd,
  ]);
  totalRow.eachCell((cell, colNumber) => {
    cell.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
    cell.border = {
      top: { style: 'medium' },
      left: { style: 'thin' },
      bottom: { style: 'medium' },
      right: { style: 'thin' },
    };
    if (colNumber >= 2 && colNumber <= 4) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    if (colNumber === 5) {
      cell.numFmt = '#,##0.##';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    }
    if (colNumber === 6) {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    }
  });

  wsSummary.columns = [
    { width: 34 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 24 },
    { width: 28 },
  ];

  // Sheet 2: Chi tiết từng giáo viên
  const wsDetail = wb.addWorksheet('Chi tiết Giáo viên', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  wsDetail.mergeCells('A1:L1');
  wsDetail.getCell('A1').value = 'CHI TIẾT TIỀN DẠY THỪA GIỜ TỪNG GIÁO VIÊN (TÀI LIỆU MẬT - CHỈ QUẢN TRỊ)';
  wsDetail.getCell('A1').font = { name: 'Times New Roman', size: 13, bold: true };
  wsDetail.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

  wsDetail.mergeCells('A2:L2');
  wsDetail.getCell('A2').value = `Năm học ${academicYear} • Tuần 1 đến Tuần 35 • Đơn giá áp dụng: ${rateLabel}`;
  wsDetail.getCell('A2').font = { name: 'Times New Roman', size: 11, italic: true };
  wsDetail.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

  wsDetail.addRow([]);
  const detailHeader = wsDetail.addRow([
    'STT',
    'Họ và tên',
    'Tổ chuyên môn',
    'Điểm trường',
    'Cấp ngạch',
    'Định mức năm',
    'Tổng quy đổi',
    'Thừa / Thiếu (tiết)',
    'Tiết thanh toán',
    'Hệ số lương',
    'Đơn giá 1 tiết (VNĐ)',
    'Thành tiền thừa giờ (VNĐ)',
  ]);
  detailHeader.height = 28;
  detailHeader.eachCell((cell) => {
    cell.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  });

  const exportRows = rows
    .filter((r) => !r.isBGH)
    .sort((a, b) => b.totalAmountVnd - a.totalAmountVnd || b.rawBalancePeriods - a.rawBalancePeriods);

  exportRows.forEach((item, idx) => {
    const r = wsDetail.addRow([
      idx + 1,
      item.teacherName,
      item.departmentName,
      item.campusLabel,
      item.rateRecord?.capHocNgach || item.teachingLevel,
      item.standardPeriods,
      item.totalConvertedPeriods,
      item.rawBalancePeriods,
      item.payablePeriods,
      item.rateRecord?.heSoLuong || 0,
      item.appliedUnitRate,
      item.totalAmountVnd,
    ]);
    r.eachCell((cell, colNumber) => {
      cell.font = {
        name: 'Times New Roman',
        size: 10.5,
        bold: colNumber === 12 && item.totalAmountVnd > 0,
        color: item.totalAmountVnd > 0 && colNumber === 12 ? { argb: 'FF065F46' } : { argb: 'FF0F172A' },
      };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
      if (colNumber === 1 || colNumber === 5) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if (colNumber >= 6 && colNumber <= 10) {
        cell.numFmt = colNumber === 10 ? '0.00' : '#,##0.##';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (colNumber >= 11) {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
  });

  wsDetail.columns = [
    { width: 6 },
    { width: 24 },
    { width: 26 },
    { width: 20 },
    { width: 12 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 15 },
    { width: 12 },
    { width: 18 },
    { width: 22 },
  ];

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Bao_mat_Tien_thua_gio_DBK_${academicYear.replace(/\s+/g, '')}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

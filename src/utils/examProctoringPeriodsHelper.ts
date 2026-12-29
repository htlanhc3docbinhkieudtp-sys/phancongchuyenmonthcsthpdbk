import ExcelJS from 'exceljs';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { SchoolConfig, Teacher, Department } from '../types';

export type ExamRoundKey = 'gk1' | 'ck1' | 'gk2' | 'ck2' | 'bdhsg' | 'tn';
export type ExamDeductionRoundKey = 'gk1' | 'ck1' | 'gk2' | 'ck2';
export type ExamDeductionFieldKey = 'deductGk1' | 'deductCk1' | 'deductGk2' | 'deductCk2';

export const DEDUCTION_FIELD_BY_ROUND: Record<ExamDeductionRoundKey, ExamDeductionFieldKey> = {
  gk1: 'deductGk1',
  ck1: 'deductCk1',
  gk2: 'deductGk2',
  ck2: 'deductCk2',
};

export const OFFICIAL_PROCTORING_CORRECTIONS_VERSION = 3;

export interface ExamProctoringPeriodsRecord {
  gk1?: number; // Coi kiểm tra giữa kỳ 1
  ck1?: number; // Coi kiểm tra cuối kỳ 1
  gk2?: number; // Coi kiểm tra giữa kỳ 2
  ck2?: number; // Coi kiểm tra cuối kỳ 2
  bdhsg?: number; // Bồi dưỡng học sinh giỏi văn hóa (cộng 1 lần cho cả năm)
  tn?: number; // Phụ đạo HS12 (cộng 1 lần cho cả năm)
  deductGk1?: number; // Tùy chọn sửa tay số tiết trừ kiểm tra giữa kỳ 1 (lưu giá trị dương >= 0)
  deductCk1?: number; // Tùy chọn sửa tay số tiết trừ kiểm tra cuối kỳ 1
  deductGk2?: number; // Tùy chọn sửa tay số tiết trừ kiểm tra giữa kỳ 2
  deductCk2?: number; // Tùy chọn sửa tay số tiết trừ kiểm tra cuối kỳ 2
  updatedAt?: number;
}

export type ExamProctoringPeriodsMap = Record<string, ExamProctoringPeriodsRecord>;

export const EXAM_ROUND_META: Array<{
  key: ExamRoundKey;
  shortLabel: string;
  compactTag: string;
  deductLabel?: string;
  deductCompactTag?: string;
  fullLabel: string;
  semester: 'HK1' | 'HK2';
}> = [
  { key: 'gk1', shortLabel: 'Coi KTGK1', compactTag: 'KTGK1', deductLabel: 'Trừ KTGK1', deductCompactTag: 'KTGK1', fullLabel: 'Coi kiểm tra giữa kỳ 1', semester: 'HK1' },
  { key: 'ck1', shortLabel: 'Coi KTCK1', compactTag: 'KTCK1', deductLabel: 'Trừ KTCK1', deductCompactTag: 'KTCK1', fullLabel: 'Coi kiểm tra cuối kỳ 1', semester: 'HK1' },
  { key: 'gk2', shortLabel: 'Coi KTGK2', compactTag: 'KTGK2', deductLabel: 'Trừ KTGK2', deductCompactTag: 'KTGK2', fullLabel: 'Coi kiểm tra giữa kỳ 2', semester: 'HK2' },
  { key: 'ck2', shortLabel: 'Coi KTCK2', compactTag: 'KTCK2', deductLabel: 'Trừ KTCK2', deductCompactTag: 'KTCK2', fullLabel: 'Coi kiểm tra cuối kỳ 2', semester: 'HK2' },
  { key: 'bdhsg', shortLabel: 'BDHSG', compactTag: 'BDHSG', fullLabel: 'Bồi dưỡng học sinh giỏi văn hóa (cả năm)', semester: 'HK2' },
  { key: 'tn', shortLabel: 'TN', compactTag: 'TN', fullLabel: 'Phụ đạo HS12 (cả năm)', semester: 'HK2' },
];

export function roundPeriods(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatPeriodNumber(value: number): string {
  const rounded = roundPeriods(value);
  if (Object.is(rounded, -0) || rounded === 0) return '0';
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/**
 * Dữ liệu chính thức Coi kiểm tra giữa kỳ 1 (67 giáo viên có tiết coi > 0, tổng 638.95 tiết):
 * - Điểm THCS Đốc Binh Kiều: 24 giáo viên từ "KÊ TIẾT COI KIỂM TRA GK1.xlsx" (216.65 tiết)
 * - Điểm THCS Tân Kiều: 15/27 giáo viên có tiết coi = 9t/người (135 tiết; 12 GV còn lại = 0t)
 *   theo file chuẩn "PC COI KTRA GIỮA KỲ I các môn tập trung ĐIỂM TÂN KIỀU.xls"
 * - Điểm chính (THPT): 28 giáo viên từ "THỐNG KÊ TIẾT COI KIỂM TRA GIỮA HỌC KÌ I ĐIỂM CHÍNH" (287.3 tiết)
 */
export const OFFICIAL_GK1_PROCTORING_PERIODS: Record<string, number> = {
  // --- Điểm THCS Đốc Binh Kiều (24 GV = 216.65 tiết) ---
  'tch-t-9': 9,       // Nguyễn Thái Hùng (Tổ Toán)
  'tch-t-10': 9,      // Nguyễn Văn Ngoan (Tổ Toán)
  'tch-t-11': 9,      // Nguyễn Quốc Nguyễn (Tổ Toán)
  'tch-t-12': 9,      // Nguyễn Văn Tài (Tổ Toán)
  'tch-v-2': 9,       // Trương Văn Nghĩa (Tổ Ngữ Văn)
  'tch-v-8': 9,       // Phạm Thanh Lâm (Tổ Ngữ Văn)
  'tch-v-9': 9,       // Nguyễn Thị Kim Xoa (Tổ Ngữ Văn)
  'tch-ls-1': 9,      // Lê Hồng Thúy (Tổ Lịch sử - Địa lý - GDCD)
  'tch-ls-9': 8.66,   // Lê Thị Kim The (Tổ Lịch sử - Địa lý - GDCD)
  'tch-ls-10': 9,     // Nguyễn Quốc Tân (Tổ Lịch sử - Địa lý - GDCD)
  'tch-ls-13': 9.33,  // Nguyễn Thị Xe (Tổ Lịch sử - Địa lý - GDCD)
  'tch-khtn-10': 9.33,// Trần Thị Hậu (Tổ KHTN)
  'tch-khtn-11': 9,   // Lê Thái Phương (Tổ KHTN)
  'tch-khtn-13': 9.33,// Nguyễn Thị Thắm (Tổ KHTN)
  'tch-khtn-16': 9,   // Nguyễn Thị Cẩm Nhung (Tổ KHTN)
  'tch-khtn-17': 9,   // Nguyễn Kim Ngân (Tổ KHTN)
  'tch-khtn-18': 9,   // Hồ Thị Ngọc Tài (Tổ KHTN)
  'tch-khtn-22': 9,   // Trần Phi Hải (Tổ KHTN)
  'tch-av-3': 9,      // Nguyễn Thị Mai Khanh (Tổ Tiếng Anh - Tin học)
  'tch-av-10': 9,     // Trần Thanh Hậu (Tổ Tiếng Anh - Tin học)
  'tch-td-1': 9,      // Lê Văn Nguyên (Tổ GDTC - QPAN - Nghệ thuật)
  'tch-td-6': 9,      // Lê Ngọc Ẩn (Tổ GDTC - QPAN - Nghệ thuật)
  'tch-td-7': 9,      // Huỳnh Thanh Dân (Tổ GDTC - QPAN - Nghệ thuật)
  'tch-td-8': 9,      // Nguyễn Thanh Hùng (Tổ GDTC - QPAN - Nghệ thuật)

  // --- Điểm THCS Tân Kiều (15 GV có coi KT = 135 tiết; 12 GV còn lại = 0t) ---
  'tch-ls-14': 9,     // Châu Thị Kim Hà (405p = 9t)
  'tch-t-2': 9,       // Trần Quốc Huy (405p = 9t)
  'tch-khtn-21': 9,   // Nguyễn Thị Lụa (405p = 9t)
  'tch-khtn-19': 9,   // Trần Kim Phương (405p = 9t)
  'tch-ls-15': 9,     // Nguyễn Thị Kim Sang (405p = 9t)
  'tch-t-13': 9,      // Nguyễn Thành Tín (405p = 9t)
  'tch-khtn-15': 9,   // Võ Ngọc Đình Văn (405p = 9t)
  'tch-td-11': 9,     // Lê Văn Chính (405p = 9t)
  'tch-khtn-20': 9,   // Đinh Thị Giàu (405p = 9t)
  'tch-av-16': 9,     // Lê Phước Hậu (405p = 9t)
  'tch-khtn-14': 9,   // Nguyễn Thị Bích Phượng (405p = 9t)
  'tch-ls-16': 9,     // Nguyễn Mỹ Ngân (405p = 9t)
  'tch-td-10': 9,     // Trần Thị Mỹ Quốc (405p = 9t)
  'tch-av-1': 9,      // Lê Thị Ngọc Tuyền (405p = 9t)
  'tch-td-12': 9,     // Nguyễn Anh Văn (405p = 9t)

  // --- Điểm chính cấp THPT (28 GV = 287.3 tiết) ---
  'tch-av-5': 17.2,   // Ngô Bảo Quốc (Thầy Quốc)
  'tch-av-6': 19,     // Trương Sơn Bền (Thầy Bền)
  'tch-khtn-3': 13.8, // Phạm Biên Thùy (Thầy Thuỳ)
  'tch-ls-5': 13.6,   // Trần Văn Rỡ (Thầy Rỡ)
  'tch-t-1': 11.4,    // Nguyễn Văn Tới (Thầy Tới)
  'tch-v-5': 9.6,     // Lê Thị Mỹ Ny (Cô Ny)
  'tch-khtn-5': 10.7, // Cao Văn Tùng (Thầy Tùng)
  'tch-khtn-8': 10.9, // Phạm Long Phi (Thầy Phi)
  'tch-av-4': 12.9,   // Võ Thị Hiền Thi (Cô Thi)
  'tch-t-7': 7.3,     // Võ Thị Ngọc Hương (Cô Hương)
  'tch-av-8': 7.3,    // Đào Thị Ngọc Liên (Cô Liên)
  'tch-av-9': 5.3,    // Lê Thị Thu Diễm (Cô Diễm)
  'tch-ls-4': 8.6,    // Nguyễn Thị Bé Trang (Cô Trang)
  'tch-ls-2': 12,     // Trịnh Văn Sơn (Thầy Sơn)
  'tch-t-4': 8.3,     // Trần Văn Giang (Thầy Giang)
  'tch-t-5': 12.9,    // Lê Cao Toàn (Thầy C Toàn)
  'tch-v-1': 9.1,     // Tô Thị Lắm (Cô Lắm)
  'tch-td-2': 4,      // Nguyễn Kim Rạng (Cô Rạng)
  'tch-khtn-6': 8,    // Trần Thị Ngọc Hiền (Cô Hiền)
  'tch-khtn-1': 12.4, // Bùi Kim Huỳnh (Cô Huỳnh)
  'tch-ls-8': 12.4,   // Phạm Nguyễn Văn Trường (Thầy Trường)
  'tch-v-6': 10.3,    // Trương Thị Mỹ Duyên (Cô Duyên)
  'tch-v-4': 12.3,    // Hồ Văn Nhịnh (Thầy Nhịnh)
  'tch-av-7': 12.6,   // Nguyễn Thị Vân Anh (Cô Vân Anh)
  'tch-t-6': 7.3,     // Lê Văn Toàn (Thầy V Toàn)
  'tch-ls-7': 9.8,    // Ngô Anh Tuấn (Thầy Tuấn)
  'tch-khtn-7': 4.2,  // Phan Thị Ngọc Thơ (Cô Thơ)
  'tch-av-2': 4.1,    // Nguyễn Trung Hiếu (Thầy Hiếu)
};

/**
 * Toàn bộ 27 giáo viên Điểm THCS Tân Kiều theo file chuẩn
 * "PC COI KTRA GIỮA KỲ I các môn tập trung ĐIỂM TÂN KIỀU.xls" (15 GV = 9t, 12 GV = 0t)
 */
export const OFFICIAL_TK_GK1_CORRECTIONS: Record<string, number> = {
  'tch-ls-14': 9,
  'tch-t-2': 9,
  'tch-khtn-21': 9,
  'tch-khtn-19': 9,
  'tch-ls-15': 9,
  'tch-t-13': 9,
  'tch-khtn-15': 9,
  'tch-td-11': 9,
  'tch-khtn-20': 9,
  'tch-av-16': 9,
  'tch-khtn-14': 9,
  'tch-ls-16': 9,
  'tch-td-10': 9,
  'tch-av-1': 9,
  'tch-td-12': 9,
  'tch-v-3': 0,
  'tch-v-13': 0,
  'tch-v-tk-vi': 0,
  'tch-av-15': 0,
  'tch-ls-3': 0,
  'tch-t-15': 0,
  'tch-t-14': 0,
  'tch-td-3': 0,
  'tch-khtn-26': 0,
  'tch-khtn-25': 0,
  'tch-khtn-2': 0,
  'tch-bgh-4': 0,
};

/**
 * Dữ liệu chính thức Bồi dưỡng học sinh giỏi văn hóa (BDHSG - cộng 1 lần cho cả năm, 10 giáo viên = 360 tiết):
 * 1/ Trần Văn Rỡ, Nguyễn Thị Bé Trang, Trịnh Văn Sơn: +20 tiết/người
 * 2/ Phan Thị Ngọc Thơ: +60 tiết
 * 3/ Bùi Kim Huỳnh: +60 tiết
 * 4/ Tô Thị Lắm, Lê Thị Mỹ Ny: +30 tiết/người (đã cập nhật từ 60 -> 30 tiết/người)
 * 5/ Trương Sơn Bền: +60 tiết
 * 6/ Nguyễn Trung Hiếu, Bùi Kim Phướng: +30 tiết/người
 */
export const OFFICIAL_BDHSG_PERIODS: Record<string, number> = {
  'tch-ls-5': 20,    // Trần Văn Rỡ (Thầy Rỡ)
  'tch-ls-4': 20,    // Nguyễn Thị Bé Trang (Cô Trang)
  'tch-ls-2': 20,    // Trịnh Văn Sơn (Thầy Sơn)
  'tch-khtn-7': 60,  // Phan Thị Ngọc Thơ (Cô Thơ)
  'tch-khtn-1': 60,  // Bùi Kim Huỳnh (Cô Huỳnh)
  'tch-v-1': 30,     // Tô Thị Lắm (Cô Lắm)
  'tch-v-5': 30,     // Lê Thị Mỹ Ny (Cô Ny)
  'tch-av-6': 60,    // Trương Sơn Bền (Thầy Bền)
  'tch-av-2': 30,    // Nguyễn Trung Hiếu (Thầy Hiếu)
  'tch-av-14': 30,   // Bùi Kim Phướng (Cô Phướng)
};

/**
 * Dữ liệu chính thức Phụ đạo HS12 (mã cột TN - cộng 1 lần cho cả năm, 17 giáo viên = 600 tiết):
 * 1/ Phạm Biên Thùy, Phan Thị Ngọc Thơ, Bùi Kim Huỳnh, Trịnh Văn Sơn, Cao Văn Tùng, Nguyễn Trung Hiếu, Phạm Nguyễn Văn Trường: +24 tiết/người
 * 2/ Trần Văn Rỡ, Trần Phước Hòa, Nguyễn Thị Bé Trang, Ngô Anh Tuấn: +48 tiết/người
 * 3/ Ngữ văn & Toán Khối 12 (+24 tiết/lớp):
 *    - Lê Thị Mỹ Ny (12CB1, 12CB4): +48t | Tô Thị Lắm (12CB3, 12CB5): +48t | Trương Thị Mỹ Duyên (12CB2): +24t
 *    - Nguyễn Văn Tới (12CB1, 12CB4): +48t | Lê Văn Toàn (12CB2, 12CB5): +48t | Võ Thị Ngọc Hương (12CB3): +24t
 */
export const OFFICIAL_TN_PERIODS: Record<string, number> = {
  'tch-khtn-3': 24,  // Phạm Biên Thùy (Thầy Thùy)
  'tch-khtn-7': 24,  // Phan Thị Ngọc Thơ (Cô Thơ)
  'tch-khtn-1': 24,  // Bùi Kim Huỳnh (Cô Huỳnh)
  'tch-ls-2': 24,    // Trịnh Văn Sơn (Thầy Sơn)
  'tch-khtn-5': 24,  // Cao Văn Tùng (Thầy Tùng)
  'tch-av-2': 24,    // Nguyễn Trung Hiếu (Thầy Hiếu)
  'tch-ls-8': 24,    // Phạm Nguyễn Văn Trường (Thầy Trường)
  'tch-ls-5': 48,    // Trần Văn Rỡ (Thầy Rỡ)
  'tch-ls-6': 48,    // Trần Phước Hòa (Thầy Hòa)
  'tch-ls-4': 48,    // Nguyễn Thị Bé Trang (Cô Trang)
  'tch-ls-7': 48,    // Ngô Anh Tuấn (Thầy Tuấn)
  'tch-v-5': 48,     // Lê Thị Mỹ Ny (Ngữ văn 12CB1, 12CB4 - 2 lớp × 24t)
  'tch-v-1': 48,     // Tô Thị Lắm (Ngữ văn 12CB3, 12CB5 - 2 lớp × 24t)
  'tch-v-6': 24,     // Trương Thị Mỹ Duyên (Ngữ văn 12CB2 - 1 lớp × 24t)
  'tch-t-1': 48,     // Nguyễn Văn Tới (Toán 12CB1, 12CB4 - 2 lớp × 24t)
  'tch-t-6': 48,     // Lê Văn Toàn (Toán 12CB2, 12CB5 - 2 lớp × 24t)
  'tch-t-7': 24,     // Võ Thị Ngọc Hương (Toán 12CB3 - 1 lớp × 24t)
};

/**
 * Mức tối ưu Phụ đạo HS12 trong Bản Dự Thảo PA A (88 dòng | 0 / 101 GV thừa giờ):
 * - Khống chế đúng trần theo suất gốc (≤ 24t cho GV 1 suất, ≤ 48t cho GV 2 suất — không ai vượt 48t)
 * - Giữ nguyên 100% tiết coi kiểm tra GK1 gốc (638,95t) — không hạ GK1 của bất kỳ GV nào
 * - Môn Công nghệ 12 KHÔNG thi tốt nghiệp THPT → Thầy Cao Văn Tùng (tch-khtn-5) = 0 tiết phụ đạo HS12
 * - Cô Phan Thị Ngọc Thơ (tch-khtn-7): nâng lên trần 24t nhờ chuyển sớm Hóa 11CB1 sang cô Kiều từ Tuần 19
 * - Tổng quỹ 16 GV = 514 tiết (-86t / -14,3% so với 600t chính thức; bù bằng cân đối coi KT tự động)
 */
export const DRAFT_OPTIMIZED_TN_PERIODS: Record<string, number> = {
  'tch-khtn-7': 24,  // Phan Thị Ngọc Thơ (nâng lên trần 24t sau khi chuyển sớm Hóa 11CB1 từ T19)
  'tch-v-1': 15,     // Tô Thị Lắm (giữ nguyên GK1=9,1 & lớp dạy; CK=0/0/0 -> tối đa 15t)
  'tch-khtn-1': 1,   // Bùi Kim Huỳnh (giữ nguyên GK1=12,4 & lớp dạy; CK=0/0/0 -> tối đa 1t)
  'tch-v-5': 42,     // Lê Thị Mỹ Ny (trần 48t)
  'tch-ls-2': 24,    // Trịnh Văn Sơn (rút khỏi 12CB5 AI, trần 24t)
  'tch-ls-4': 48,    // Nguyễn Thị Bé Trang (trần 48t)
  'tch-ls-5': 48,    // Trần Văn Rỡ (trần 48t)
  'tch-t-1': 48,     // Nguyễn Văn Tới (trần 48t)
  'tch-khtn-3': 24,  // Phạm Biên Thùy (trần 24t)
  'tch-khtn-5': 0,   // Cao Văn Tùng (Công nghệ 12 KHÔNG thi tốt nghiệp THPT -> 0t)
  'tch-av-2': 24,    // Nguyễn Trung Hiếu (trần 24t)
  'tch-ls-8': 24,    // Phạm Nguyễn Văn Trường (trần 24t)
  'tch-ls-6': 48,    // Trần Phước Hòa (trần 48t)
  'tch-ls-7': 48,    // Ngô Anh Tuấn (trần 48t)
  'tch-v-6': 24,     // Trương Thị Mỹ Duyên (trần 24t)
  'tch-t-6': 48,     // Lê Văn Toàn (trần 48t)
  'tch-t-7': 24,     // Võ Thị Ngọc Hương (trần 24t)
};

export function applyDraftOptimizedTnPeriods(
  baseMap: ExamProctoringPeriodsMap
): ExamProctoringPeriodsMap {
  const next: ExamProctoringPeriodsMap = {};
  Object.entries(baseMap).forEach(([tId, rec]) => {
    next[tId] = { ...rec };
  });
  Object.entries(DRAFT_OPTIMIZED_TN_PERIODS).forEach(([tId, tnVal]) => {
    const existing = next[tId] ? { ...next[tId] } : {};
    if (tnVal > 0) {
      existing.tn = tnVal;
    } else {
      delete existing.tn;
    }
    next[tId] = existing;
  });
  return next;
}

export function getDefaultExamProctoringPeriods(): ExamProctoringPeriodsMap {
  const map: ExamProctoringPeriodsMap = {};
  Object.entries(OFFICIAL_GK1_PROCTORING_PERIODS).forEach(([teacherId, gk1]) => {
    map[teacherId] = { gk1 };
  });
  Object.entries(OFFICIAL_BDHSG_PERIODS).forEach(([teacherId, bdhsg]) => {
    map[teacherId] = { ...(map[teacherId] || {}), bdhsg };
  });
  Object.entries(OFFICIAL_TN_PERIODS).forEach(([teacherId, tn]) => {
    map[teacherId] = { ...(map[teacherId] || {}), tn };
  });
  return map;
}

export function mergeWithOfficialGk1Defaults(
  raw?: ExamProctoringPeriodsMap | null,
  sourceCorrectionsVersion = 0
): ExamProctoringPeriodsMap {
  const defaults = getDefaultExamProctoringPeriods();
  if (!raw || typeof raw !== 'object') return defaults;

  const merged: ExamProctoringPeriodsMap = { ...defaults };
  Object.entries(raw).forEach(([teacherId, rec]) => {
    if (!rec || typeof rec !== 'object') return;
    const base = merged[teacherId] || {};
    let bdhsgVal = rec.bdhsg !== undefined ? roundPeriods(Number(rec.bdhsg) || 0) : base.bdhsg;

    // Di chuyển dữ liệu cũ (v < 2): sửa BDHSG Cô Lắm (tch-v-1) và Cô Ny (tch-v-5) từ 60t -> 30t
    if (
      sourceCorrectionsVersion < 2 &&
      (teacherId === 'tch-v-1' || teacherId === 'tch-v-5') &&
      bdhsgVal === 60
    ) {
      bdhsgVal = 30;
    }

    let gk1Val = rec.gk1 !== undefined ? roundPeriods(Number(rec.gk1) || 0) : base.gk1;

    // Di chuyển dữ liệu cũ (v < 3): áp dụng chuẩn file Excel Coi KTGK1 Điểm THCS Tân Kiều
    if (sourceCorrectionsVersion < 3 && OFFICIAL_TK_GK1_CORRECTIONS[teacherId] !== undefined) {
      const tkVal = OFFICIAL_TK_GK1_CORRECTIONS[teacherId];
      gk1Val = tkVal > 0 ? tkVal : undefined;
    }

    merged[teacherId] = {
      gk1: gk1Val,
      ck1: rec.ck1 !== undefined ? roundPeriods(Number(rec.ck1) || 0) : base.ck1,
      gk2: rec.gk2 !== undefined ? roundPeriods(Number(rec.gk2) || 0) : base.gk2,
      ck2: rec.ck2 !== undefined ? roundPeriods(Number(rec.ck2) || 0) : base.ck2,
      bdhsg: bdhsgVal,
      tn: rec.tn !== undefined ? roundPeriods(Number(rec.tn) || 0) : base.tn,
      deductGk1:
        rec.deductGk1 !== undefined ? roundPeriods(Math.max(0, Number(rec.deductGk1) || 0)) : undefined,
      deductCk1:
        rec.deductCk1 !== undefined ? roundPeriods(Math.max(0, Number(rec.deductCk1) || 0)) : undefined,
      deductGk2:
        rec.deductGk2 !== undefined ? roundPeriods(Math.max(0, Number(rec.deductGk2) || 0)) : undefined,
      deductCk2:
        rec.deductCk2 !== undefined ? roundPeriods(Math.max(0, Number(rec.deductCk2) || 0)) : undefined,
      updatedAt: rec.updatedAt || base.updatedAt,
    };
  });

  if (sourceCorrectionsVersion < 3) {
    Object.entries(OFFICIAL_TK_GK1_CORRECTIONS).forEach(([tId, tkVal]) => {
      const existing = merged[tId] ? { ...merged[tId] } : {};
      if (tkVal > 0) {
        existing.gk1 = tkVal;
        merged[tId] = existing;
      } else {
        delete existing.gk1;
        if (Object.keys(existing).length > 0) {
          merged[tId] = existing;
        } else {
          delete merged[tId];
        }
      }
    });
  }

  return merged;
}

export function getExamProctoringStorageKey(academicYear = '2026 - 2027'): string {
  const cleanYear = academicYear.replace(/\s+/g, '_');
  return `docbinhkieu_exam_proctoring_periods_v1_${cleanYear}`;
}

export function getExamProctoringCorrectionsVersionKey(academicYear = '2026 - 2027'): string {
  const cleanYear = academicYear.replace(/\s+/g, '_');
  return `docbinhkieu_exam_proctoring_corr_ver_${cleanYear}`;
}

export function getExamProctoringDocId(academicYear = '2026 - 2027'): string {
  return academicYear.trim().replace(/[^a-zA-Z0-9]/g, '_');
}

export function loadExamProctoringPeriods(
  academicYear = '2026 - 2027'
): ExamProctoringPeriodsMap {
  if (typeof window === 'undefined' || !window.localStorage) {
    return getDefaultExamProctoringPeriods();
  }
  try {
    const raw = window.localStorage.getItem(getExamProctoringStorageKey(academicYear));
    const storedVerRaw = window.localStorage.getItem(getExamProctoringCorrectionsVersionKey(academicYear));
    const storedVer = Number(storedVerRaw || 0) || 0;

    if (!raw) {
      window.localStorage.setItem(
        getExamProctoringCorrectionsVersionKey(academicYear),
        String(OFFICIAL_PROCTORING_CORRECTIONS_VERSION)
      );
      return getDefaultExamProctoringPeriods();
    }
    const parsed = JSON.parse(raw) as ExamProctoringPeriodsMap;
    const merged = mergeWithOfficialGk1Defaults(parsed, storedVer);
    if (storedVer < OFFICIAL_PROCTORING_CORRECTIONS_VERSION) {
      window.localStorage.setItem(getExamProctoringStorageKey(academicYear), JSON.stringify(merged));
      window.localStorage.setItem(
        getExamProctoringCorrectionsVersionKey(academicYear),
        String(OFFICIAL_PROCTORING_CORRECTIONS_VERSION)
      );
    }
    return merged;
  } catch (err) {
    console.warn('Could not load exam proctoring periods from localStorage:', err);
    return getDefaultExamProctoringPeriods();
  }
}

export function saveExamProctoringPeriods(
  academicYear = '2026 - 2027',
  map: ExamProctoringPeriodsMap
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      getExamProctoringStorageKey(academicYear),
      JSON.stringify(map)
    );
    window.localStorage.setItem(
      getExamProctoringCorrectionsVersionKey(academicYear),
      String(OFFICIAL_PROCTORING_CORRECTIONS_VERSION)
    );
  } catch (err) {
    console.warn('Could not save exam proctoring periods to localStorage:', err);
  }
}

export function subscribeExamProctoringPeriods(
  academicYear: string,
  onUpdate: (map: ExamProctoringPeriodsMap, updatedAt?: number, updatedBy?: string) => void,
  onError?: (err: unknown) => void
): () => void {
  const docId = getExamProctoringDocId(academicYear);
  const path = `exam_proctoring/${docId}`;
  const docRef = doc(db, 'exam_proctoring', docId);

  return onSnapshot(
    docRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        const raw = (data.periods || {}) as ExamProctoringPeriodsMap;
        const ver = Number(data.correctionsVersion || 0) || 0;
        const merged = mergeWithOfficialGk1Defaults(raw, ver);
        onUpdate(merged, data.updatedAt, data.lastUpdatedBy);
        if (ver < OFFICIAL_PROCTORING_CORRECTIONS_VERSION) {
          saveExamProctoringPeriodsToCloud(academicYear, merged, data.lastUpdatedBy || 'Ban Giám hiệu');
        }
      } else {
        onUpdate(loadExamProctoringPeriods(academicYear), undefined, undefined);
      }
    },
    (error) => {
      console.warn('[Firestore] Exam proctoring subscription warning:', error);
      onError?.(error);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Ignored so client keeps running in cached offline mode
      }
    }
  );
}

export async function saveExamProctoringPeriodsToCloud(
  academicYear: string,
  map: ExamProctoringPeriodsMap,
  lastUpdatedBy = 'Ban Giám hiệu'
): Promise<boolean> {
  saveExamProctoringPeriods(academicYear, map);
  const docId = getExamProctoringDocId(academicYear);
  const path = `exam_proctoring/${docId}`;
  try {
    const docRef = doc(db, 'exam_proctoring', docId);
    const cleaned: ExamProctoringPeriodsMap = {};
    Object.entries(map).forEach(([tId, rec]) => {
      if (!rec) return;
      const entry: ExamProctoringPeriodsRecord = {};
      if (rec.gk1 !== undefined) entry.gk1 = roundPeriods(rec.gk1);
      if (rec.ck1 !== undefined) entry.ck1 = roundPeriods(rec.ck1);
      if (rec.gk2 !== undefined) entry.gk2 = roundPeriods(rec.gk2);
      if (rec.ck2 !== undefined) entry.ck2 = roundPeriods(rec.ck2);
      if (rec.bdhsg !== undefined) entry.bdhsg = roundPeriods(rec.bdhsg);
      if (rec.tn !== undefined) entry.tn = roundPeriods(rec.tn);
      if (rec.deductGk1 !== undefined) entry.deductGk1 = roundPeriods(Math.max(0, rec.deductGk1));
      if (rec.deductCk1 !== undefined) entry.deductCk1 = roundPeriods(Math.max(0, rec.deductCk1));
      if (rec.deductGk2 !== undefined) entry.deductGk2 = roundPeriods(Math.max(0, rec.deductGk2));
      if (rec.deductCk2 !== undefined) entry.deductCk2 = roundPeriods(Math.max(0, rec.deductCk2));
      if (rec.updatedAt !== undefined) entry.updatedAt = rec.updatedAt;
      if (Object.keys(entry).length > 0) {
        cleaned[tId] = entry;
      }
    });

    await setDoc(
      docRef,
      {
        academicYear,
        periods: cleaned,
        correctionsVersion: OFFICIAL_PROCTORING_CORRECTIONS_VERSION,
        updatedAt: Date.now(),
        lastUpdatedBy,
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.warn('[Firestore] Failed to save exam proctoring periods:', error);
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Ignored
    }
    return false;
  }
}

export async function fetchExamProctoringPeriodsFromCloud(
  academicYear: string
): Promise<ExamProctoringPeriodsMap | null> {
  const docId = getExamProctoringDocId(academicYear);
  const path = `exam_proctoring/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'exam_proctoring', docId));
    if (snap.exists()) {
      const data = snap.data();
      const ver = Number(data.correctionsVersion || 0) || 0;
      return mergeWithOfficialGk1Defaults((data.periods || {}) as ExamProctoringPeriodsMap, ver);
    }
    return null;
  } catch (error) {
    console.warn('[Firestore] Fetch proctoring periods warning:', error);
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      // Ignored
    }
    return null;
  }
}

/**
 * Parse uploaded Excel file matching format of KÊ TIẾT COI KIỂM TRA GK1.xlsx (STT, Họ và Tên, Tổ chuyên môn, Số tiết)
 */
export async function parseProctoringExcelFile(
  file: File,
  teachers: Teacher[]
): Promise<{
  matchedCount: number;
  unmatchedNames: string[];
  valuesByTeacherId: Record<string, number>;
}> {
  const buffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) {
    throw new Error('File Excel không có dữ liệu sheet hợp lệ.');
  }

  const normalizeName = (s: string) =>
    s.trim().replace(/\s+/g, ' ').toLowerCase();

  const teacherByName = new Map<string, Teacher>();
  teachers.forEach((t) => {
    teacherByName.set(normalizeName(t.name), t);
  });

  // Auto-detect header row & name/value columns
  let headerRowIdx = -1;
  let nameCol = 2;
  let valCol = 4;

  for (let r = 1; r <= Math.min(ws.rowCount, 12); r++) {
    const row = ws.getRow(r);
    const texts: string[] = [];
    for (let c = 1; c <= Math.min(ws.columnCount, 12); c++) {
      texts.push(String(row.getCell(c).value || '').toLowerCase().trim());
    }
    const foundNameIdx = texts.findIndex(
      (txt) => txt.includes('họ và tên') || txt.includes('họ tên') || txt.includes('giáo viên')
    );
    if (foundNameIdx !== -1) {
      headerRowIdx = r;
      nameCol = foundNameIdx + 1;
      const foundValIdx = texts.findIndex(
        (txt, idx) =>
          idx !== foundNameIdx &&
          (txt.includes('tiết') || txt.includes('coi') || txt.includes('kê') || txt.includes('gk') || txt.includes('ck'))
      );
      if (foundValIdx !== -1) {
        valCol = foundValIdx + 1;
      } else {
        valCol = Math.max(nameCol + 1, ws.columnCount);
      }
      break;
    }
  }

  const startRow = headerRowIdx !== -1 ? headerRowIdx + 1 : 1;
  const valuesByTeacherId: Record<string, number> = {};
  const unmatchedNames: string[] = [];

  for (let r = startRow; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    let rawName = row.getCell(nameCol).value;
    if (rawName && typeof rawName === 'object' && 'richText' in rawName) {
      rawName = (rawName as { richText: Array<{ text: string }> }).richText
        .map((x) => x.text)
        .join('');
    }
    const nameStr = String(rawName || '').trim();
    if (!nameStr || nameStr.toLowerCase().includes('tổng cộng')) continue;

    let rawVal = row.getCell(valCol).value;
    if (rawVal && typeof rawVal === 'object' && 'result' in rawVal) {
      rawVal = (rawVal as { result: unknown }).result as ExcelJS.CellValue;
    }
    const numVal = Number(String(rawVal ?? '').replace(',', '.'));
    if (!Number.isFinite(numVal)) continue;

    const matched = teacherByName.get(normalizeName(nameStr));
    if (matched) {
      valuesByTeacherId[matched.id] = roundPeriods(numVal);
    } else {
      unmatchedNames.push(nameStr);
    }
  }

  return {
    matchedCount: Object.keys(valuesByTeacherId).length,
    unmatchedNames,
    valuesByTeacherId,
  };
}

export interface TeacherExamDeductionsSummary {
  gk1: number;
  ck1: number;
  gk2: number;
  ck2: number;
  total: number;
}

/**
 * Export styled A4 Excel for Kê tiết coi kiểm tra & trừ tiết kiểm tra 4 đợt (GK1, CK1, GK2, CK2)
 */
export async function exportProctoring4RoundsExcel(
  config: SchoolConfig,
  teachers: Teacher[],
  departments: Department[],
  proctoringMap: ExamProctoringPeriodsMap,
  yearBalanceByTeacherId?: Map<string, number>,
  deductionsByTeacherId?: Map<string, TeacherExamDeductionsSummary>
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = config.vicePrincipalName || 'Nguyễn Minh Trí';
  wb.created = new Date();

  const ws = wb.addWorksheet('Ke_Tiet_Coi_KT_4_Dot', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 6, showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 },
      printTitlesRow: '6:6',
    },
  });

  const deptMap = new Map(departments.map((d) => [d.id, d.name]));
  const totalCols = 16;

  // Decree 30 Header
  ws.mergeCells('A1:D1');
  ws.getCell('A1').value = (config.subTitle || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO ĐỒNG THÁP').toUpperCase();
  ws.getCell('A1').font = { name: 'Times New Roman', size: 10 };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('A2:D2');
  ws.getCell('A2').value = (config.schoolName || 'TRƯỜNG THCS VÀ THPT ĐỐC BINH KIỀU').toUpperCase();
  ws.getCell('A2').font = { name: 'Times New Roman', size: 10.5, bold: true, underline: true };
  ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('E1:P1');
  ws.getCell('E1').value = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
  ws.getCell('E1').font = { name: 'Times New Roman', size: 10.5, bold: true };
  ws.getCell('E1').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('E2:P2');
  ws.getCell('E2').value = 'Độc lập - Tự do - Hạnh phúc';
  ws.getCell('E2').font = { name: 'Times New Roman', size: 10.5, bold: true, underline: true };
  ws.getCell('E2').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('A4:P4');
  const titleCell = ws.getCell('A4');
  titleCell.value = `BẢNG KÊ TIẾT COI KIỂM TRA, TRỪ TIẾT ĐỊNH KỲ, BDHSG & PHỤ ĐẠO HS12 - NĂM HỌC ${config.academicYear || '2026 - 2027'}`;
  titleCell.font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: 'FF1E3A8A' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  titleCell.border = { top: { style: 'medium', color: { argb: 'FF1E3A8A' } } };
  ws.getRow(4).height = 26;

  const headers = [
    'STT',
    'Họ và Tên Giáo Viên',
    'Điểm Trường',
    'Tổ Chuyên Môn',
    'Coi KTGK1',
    'Trừ KTGK1',
    'Coi KTCK1',
    'Trừ KTCK1',
    'Coi KTGK2',
    'Trừ KTGK2',
    'Coi KTCK2',
    'Trừ KTCK2',
    'BDHSG',
    'TN',
    'Tổng QĐ\n(Sau trừ)',
    'Thừa/Thiếu\nCả Năm',
  ];

  const hRow = ws.getRow(6);
  hRow.height = 30;
  headers.forEach((h, idx) => {
    const cell = hRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    const isCoiCol = idx === 4 || idx === 6 || idx === 8 || idx === 10;
    const isDeductCol = idx === 5 || idx === 7 || idx === 9 || idx === 11;
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb: isCoiCol
          ? 'FF4338CA'
          : isDeductCol
          ? 'FFBE123C'
          : idx === 12
          ? 'FF0F766E'
          : idx === 13
          ? 'FFD97706'
          : idx >= 14
          ? 'FF0F766E'
          : 'FF1E3A8A',
      },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF0F172A' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: idx === 0 ? 'medium' : 'thin', color: { argb: idx === 0 ? 'FF0F172A' : 'FFCBD5E1' } },
      right: { style: idx === totalCols - 1 ? 'medium' : 'thin', color: { argb: idx === totalCols - 1 ? 'FF0F172A' : 'FFCBD5E1' } },
    };
  });

  let rowIdx = 7;
  let sumGk1 = 0;
  let sumDeductGk1 = 0;
  let sumCk1 = 0;
  let sumDeductCk1 = 0;
  let sumGk2 = 0;
  let sumDeductGk2 = 0;
  let sumCk2 = 0;
  let sumDeductCk2 = 0;
  let sumBdhsg = 0;
  let sumTn = 0;
  let sumNetAll = 0;

  teachers.forEach((t, idx) => {
    const rec = proctoringMap[t.id] || {};
    const ded = deductionsByTeacherId?.get(t.id);
    const gk1 = roundPeriods(rec.gk1 || 0);
    const dGk1 = roundPeriods(ded?.gk1 ?? rec.deductGk1 ?? 0);
    const ck1 = roundPeriods(rec.ck1 || 0);
    const dCk1 = roundPeriods(ded?.ck1 ?? rec.deductCk1 ?? 0);
    const gk2 = roundPeriods(rec.gk2 || 0);
    const dGk2 = roundPeriods(ded?.gk2 ?? rec.deductGk2 ?? 0);
    const ck2 = roundPeriods(rec.ck2 || 0);
    const dCk2 = roundPeriods(ded?.ck2 ?? rec.deductCk2 ?? 0);
    const bdhsg = roundPeriods(rec.bdhsg || 0);
    const tn = roundPeriods(rec.tn || 0);
    const netExam = roundPeriods(gk1 + ck1 + gk2 + ck2 + bdhsg + tn - (dGk1 + dCk1 + dGk2 + dCk2));
    const yearBal = yearBalanceByTeacherId?.get(t.id);

    sumGk1 = roundPeriods(sumGk1 + gk1);
    sumDeductGk1 = roundPeriods(sumDeductGk1 + dGk1);
    sumCk1 = roundPeriods(sumCk1 + ck1);
    sumDeductCk1 = roundPeriods(sumDeductCk1 + dCk1);
    sumGk2 = roundPeriods(sumGk2 + gk2);
    sumDeductGk2 = roundPeriods(sumDeductGk2 + dGk2);
    sumCk2 = roundPeriods(sumCk2 + ck2);
    sumDeductCk2 = roundPeriods(sumDeductCk2 + dCk2);
    sumBdhsg = roundPeriods(sumBdhsg + bdhsg);
    sumTn = roundPeriods(sumTn + tn);
    sumNetAll = roundPeriods(sumNetAll + netExam);

    const r = ws.getRow(rowIdx++);
    r.height = 21;
    const rowBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';

    const campusName =
      t.campus === 'THPTDBK' ? 'THPT ĐBK' : t.campus === 'THCSTK' ? 'THCS Tân Kiều' : 'THCS ĐBK';

    const vals: (string | number)[] = [
      idx + 1,
      t.name,
      campusName,
      deptMap.get(t.departmentId) || '',
      gk1 || '',
      dGk1 > 0 ? -dGk1 : '',
      ck1 || '',
      dCk1 > 0 ? -dCk1 : '',
      gk2 || '',
      dGk2 > 0 ? -dGk2 : '',
      ck2 || '',
      dCk2 > 0 ? -dCk2 : '',
      bdhsg || '',
      tn || '',
      netExam !== 0 ? netExam : '',
      yearBal !== undefined ? roundPeriods(yearBal) : '',
    ];

    vals.forEach((v, cIdx) => {
      const c = r.getCell(cIdx + 1);
      c.value = v;
      const isDeductCell = cIdx === 5 || cIdx === 7 || cIdx === 9 || cIdx === 11;
      const hasDeductVal = isDeductCell && typeof v === 'number' && v < 0;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: cIdx === 1 || hasDeductVal || cIdx >= 12,
        color: {
          argb:
            cIdx === 15 && typeof v === 'number'
              ? v < 0
                ? 'FFB91C1C'
                : v > 0
                ? 'FF15803D'
                : 'FF334155'
              : cIdx === 14 && typeof v === 'number'
              ? v < 0
                ? 'FFB91C1C'
                : v > 0
                ? 'FF047857'
                : 'FF334155'
              : hasDeductVal
              ? 'FFBE123C'
              : cIdx === 12 && bdhsg > 0
              ? 'FF0F766E'
              : cIdx === 13 && tn > 0
              ? 'FFB45309'
              : 'FF0F172A',
        },
      };
      c.alignment = {
        horizontal: cIdx === 1 || cIdx === 3 ? 'left' : 'center',
        vertical: 'middle',
      };
      c.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: {
          argb:
            cIdx === 4 && gk1 > 0
              ? 'FFEDE9FE'
              : hasDeductVal
              ? 'FFFFE4E6'
              : cIdx === 12 && bdhsg > 0
              ? 'FFCCFBF1'
              : cIdx === 13 && tn > 0
              ? 'FFFEF3C7'
              : rowBg,
        },
      };
      c.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: cIdx === 0 ? 'medium' : 'thin', color: { argb: cIdx === 0 ? 'FF0F172A' : 'FFCBD5E1' } },
        right: { style: cIdx === totalCols - 1 ? 'medium' : 'thin', color: { argb: cIdx === totalCols - 1 ? 'FF0F172A' : 'FFCBD5E1' } },
      };
    });
  });

  // Total row
  const tRow = ws.getRow(rowIdx++);
  tRow.height = 24;
  ws.mergeCells(`A${tRow.number}:D${tRow.number}`);
  tRow.getCell(1).value = `TỔNG CỘNG (${teachers.length} GIÁO VIÊN)`;
  tRow.getCell(5).value = sumGk1;
  tRow.getCell(6).value = sumDeductGk1 > 0 ? -sumDeductGk1 : 0;
  tRow.getCell(7).value = sumCk1;
  tRow.getCell(8).value = sumDeductCk1 > 0 ? -sumDeductCk1 : 0;
  tRow.getCell(9).value = sumGk2;
  tRow.getCell(10).value = sumDeductGk2 > 0 ? -sumDeductGk2 : 0;
  tRow.getCell(11).value = sumCk2;
  tRow.getCell(12).value = sumDeductCk2 > 0 ? -sumDeductCk2 : 0;
  tRow.getCell(13).value = sumBdhsg;
  tRow.getCell(14).value = sumTn;
  tRow.getCell(15).value = sumNetAll;
  tRow.getCell(16).value = '';

  for (let c = 1; c <= totalCols; c++) {
    const cell = tRow.getCell(c);
    const isDeductSum = c === 6 || c === 8 || c === 10 || c === 12;
    cell.font = {
      name: 'Times New Roman',
      size: 10.5,
      bold: true,
      color: { argb: isDeductSum ? 'FFBE123C' : 'FF0F172A' },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF0F172A' } },
      bottom: { style: 'double', color: { argb: 'FF0F172A' } },
      left: { style: c === 1 ? 'medium' : 'thin', color: { argb: c === 1 ? 'FF0F172A' : 'FF94A3B8' } },
      right: { style: c === totalCols ? 'medium' : 'thin', color: { argb: c === totalCols ? 'FF0F172A' : 'FF94A3B8' } },
    };
  }

  // Footnote on KHTN pending rule
  const noteRow = ws.getRow(rowIdx++);
  ws.mergeCells(`A${noteRow.number}:P${noteRow.number}`);
  noteRow.getCell(1).value =
    'Ghi chú: Trừ tiết kiểm tra định kỳ = -2t/lớp (Ngữ văn, Toán, KHTN K6-7) và -1t/lớp (các môn thi khác); THCS LS&ĐL (-1t) trừ GV Địa lí; KHTN K8 (-1t/phân môn: GK1 Lý+Hóa, CK1 Sinh+Hóa, GK2 Lý+Sinh, CK2 Sinh+Hóa); KHTN K9 (-1t/môn cả 4 đợt: Lý+Hóa).';
  noteRow.getCell(1).font = { name: 'Times New Roman', size: 9.5, italic: true, color: { argb: 'FF475569' } };
  noteRow.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };

  // Signature block
  const now = new Date();
  rowIdx += 1;
  ws.mergeCells(`I${rowIdx}:P${rowIdx}`);
  ws.getCell(`I${rowIdx}`).value = `Đốc Binh Kiều, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;
  ws.getCell(`I${rowIdx}`).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(`I${rowIdx}`).alignment = { horizontal: 'center' };
  rowIdx++;
  ws.mergeCells(`A${rowIdx}:D${rowIdx}`);
  ws.getCell(`A${rowIdx}`).value = 'NGƯỜI LẬP BẢNG';
  ws.getCell(`A${rowIdx}`).font = { name: 'Times New Roman', size: 10.5, bold: true };
  ws.getCell(`A${rowIdx}`).alignment = { horizontal: 'center' };
  ws.mergeCells(`I${rowIdx}:P${rowIdx}`);
  ws.getCell(`I${rowIdx}`).value = 'KT. HIỆU TRƯỞNG\nPHÓ HIỆU TRƯỞNG';
  ws.getCell(`I${rowIdx}`).font = { name: 'Times New Roman', size: 10.5, bold: true };
  ws.getCell(`I${rowIdx}`).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  ws.getRow(rowIdx).height = 28;
  rowIdx += 4;
  ws.mergeCells(`I${rowIdx}:P${rowIdx}`);
  ws.getCell(`I${rowIdx}`).value = config.vicePrincipalName || 'Nguyễn Minh Trí';
  ws.getCell(`I${rowIdx}`).font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FF1E3A8A' } };
  ws.getCell(`I${rowIdx}`).alignment = { horizontal: 'center' };

  ws.columns = [
    { width: 5.5 },
    { width: 24 },
    { width: 14 },
    { width: 22 },
    { width: 10 },
    { width: 10 },
    { width: 10 },
    { width: 10 },
    { width: 10 },
    { width: 10 },
    { width: 10 },
    { width: 10 },
    { width: 9.5 },
    { width: 9.5 },
    { width: 12 },
    { width: 14 },
  ];

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Bang_Ke_Tiet_Coi_Va_Tru_KT_4_Dot_${(config.academicYear || '2026_2027').replace(/\s+/g, '_')}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}

export interface Projected3RoundsCampusSummary {
  campus: 'THPTDBK' | 'THCSDBK' | 'THCSTK';
  campusLabel: string;
  maxPerRound: number;
  targetPerRound: number;
  gk1Sum: number;
  ck1Sum: number;
  gk2Sum: number;
  ck2Sum: number;
  eligibleDeficitCount: number;
  surplusTouchedCount: number;
  maxAssignedPerRound: number;
}

export interface WorkloadForProctoringProjection {
  teacherId: string;
  teacherName: string;
  campus: string;
  role: string;
  semesterBalance: number;
  examProctoring?: {
    gk1?: number;
    ck1?: number;
    gk2?: number;
    ck2?: number;
  };
}

/**
 * Tự động phân bổ dự kiến số tiết coi kiểm tra cho 3 đợt còn lại (CK1, GK2, CK2)
 * chỉ dùng trong tab Dự thảo phân công mới:
 * - Ưu tiên giáo viên âm tiết nhiều (water-filling 3 đợt và chia đều từng đợt)
 * - Tuyệt đối không đụng đến giáo viên đang thừa tiết (preBalance > 0 -> 0t)
 * - Trần chung mỗi người/đợt: THCS <= 15 tiết, THPT <= 19 tiết
 * - Trần ưu tiên riêng (không thay đổi phân công chuyên môn): Trần Văn Giang & Hồ Văn Nhịnh <= 23t/đợt (THPT), Trương Văn Nghĩa <= 18t/đợt (THCS ĐBK)
 * - Tổng tiết mỗi điểm trường ở từng đợt (CK1, GK2, CK2) bằng chính xác tổng Coi KTGK1 của điểm trường đó
 */
export const DRAFT_PRIORITY_PROCTORING_CAP_OVERRIDES: Record<string, number> = {
  'tch-t-4': 23, // Trần Văn Giang (THPT ĐBK)
  'tch-v-4': 23, // Hồ Văn Nhịnh (THPT ĐBK)
  'tch-v-2': 18, // Trương Văn Nghĩa (THCS ĐBK)
};

export function buildProjected3RoundsProctoringMap(
  baseWorkloads: WorkloadForProctoringProjection[],
  sourceProctoringMap: ExamProctoringPeriodsMap
): ExamProctoringPeriodsMap {
  const nextMap: ExamProctoringPeriodsMap = {};

  Object.entries(sourceProctoringMap || {}).forEach(([tId, rec]) => {
    if (!rec) return;
    nextMap[tId] = {
      ...rec,
      ck1: undefined,
      gk2: undefined,
      ck2: undefined,
    };
  });

  const campusConfigs: Array<{ campus: 'THPTDBK' | 'THCSDBK' | 'THCSTK'; maxPerRound: number }> = [
    { campus: 'THPTDBK', maxPerRound: 19 },
    { campus: 'THCSDBK', maxPerRound: 15 },
    { campus: 'THCSTK', maxPerRound: 15 },
  ];

  for (const { campus, maxPerRound } of campusConfigs) {
    const members = baseWorkloads
      .filter((w) => w.campus === campus)
      .map((w) => {
        const existingExtra3 = roundPeriods(
          (w.examProctoring?.ck1 || 0) +
            (w.examProctoring?.gk2 || 0) +
            (w.examProctoring?.ck2 || 0)
        );
        const preBalance = roundPeriods(w.semesterBalance - existingExtra3);
        const gk1Val = roundPeriods(
          w.examProctoring?.gk1 ?? sourceProctoringMap[w.teacherId]?.gk1 ?? 0
        );
        return {
          teacherId: w.teacherId,
          teacherName: w.teacherName,
          role: w.role,
          gk1: gk1Val,
          initBal: preBalance,
          eligible:
            preBalance < 0 &&
            w.role !== 'HieuTruong' &&
            w.role !== 'PhoHieuTruong',
          rounds: [0, 0, 0] as [number, number, number],
        };
      });

    const targetPerRound = roundPeriods(
      members.reduce((sum, m) => sum + m.gk1, 0)
    );
    if (targetPerRound <= 0) continue;

    let eligible = members.filter((m) => m.eligible);
    // Fallback safety only if non-BGH deficit capacity < 3 * targetPerRound (not the case for current staff)
    const maxNonBghCap = eligible.reduce(
      (s, m) => s + Math.min(maxPerRound * 3, Math.max(0, -m.initBal)),
      0
    );
    if (maxNonBghCap + 1e-6 < targetPerRound * 3) {
      eligible = members.filter((m) => m.initBal <= 0);
    }
    if (eligible.length === 0) continue;

    const target3 = roundPeriods(targetPerRound * 3);
    const max3 = maxPerRound * 3;
    const fracPerRound = roundPeriods(targetPerRound - Math.floor(targetPerRound));

    // 1. Water-fill total 3-round allocation capped by min(3 * maxPerRound, -initBal)
    let lo = -1000;
    let hi = 0;
    for (let iter = 0; iter < 100; iter++) {
      const mid = (lo + hi) / 2;
      const sum = eligible.reduce(
        (s, m) => s + Math.max(0, Math.min(max3, -m.initBal, mid - m.initBal)),
        0
      );
      if (sum < target3) lo = mid;
      else hi = mid;
    }
    const level = (lo + hi) / 2;

    const intTarget3 = Math.round(target3 - roundPeriods(fracPerRound * 3));
    const allocs = eligible.map((m) => {
      const exact = Math.max(0, Math.min(max3, -m.initBal, level - m.initBal));
      const maxIntCap = Math.min(max3, Math.floor(-m.initBal + 1e-9));
      return {
        m,
        val: Math.min(maxIntCap, Math.floor(exact)),
        maxIntCap,
      };
    });

    let intDiff = intTarget3 - allocs.reduce((s, a) => s + a.val, 0);
    while (intDiff !== 0) {
      if (intDiff > 0) {
        const cand = allocs
          .filter((a) => a.val + 1 <= a.maxIntCap)
          .sort(
            (a, b) =>
              a.m.initBal + a.val - (b.m.initBal + b.val) ||
              a.m.initBal - b.m.initBal
          )[0];
        if (!cand) break;
        cand.val += 1;
        intDiff -= 1;
      } else {
        const cand = allocs
          .filter((a) => a.val >= 1)
          .sort((a, b) => b.m.initBal + b.val - (a.m.initBal + a.val))[0];
        if (!cand) break;
        cand.val -= 1;
        intDiff += 1;
      }
    }

    // 2. Choose one carrier for fractional per-round remainder (e.g. 0.3 for 287.3 or 0.65 for 216.65)
    let fracCarrier: (typeof allocs)[number] | undefined;
    if (fracPerRound > 0) {
      fracCarrier = allocs
        .filter((a) => {
          const ceilPerRound = Math.ceil(a.val / 3);
          return (
            ceilPerRound + fracPerRound <= maxPerRound &&
            a.m.initBal + a.val + roundPeriods(fracPerRound * 3) <= 0
          );
        })
        .sort(
          (a, b) =>
            a.m.initBal + a.val - (b.m.initBal + b.val) ||
            a.m.initBal - b.m.initBal
        )[0];
    }

    // 3. Split each teacher's 3-round total evenly across CK1, GK2, CK2 and balance round totals
    const intPerRoundTarget = Math.floor(targetPerRound);
    const roundSplits = allocs.map((a) => {
      const q = Math.floor(a.val / 3);
      const rem = a.val % 3;
      const arr: [number, number, number] = [
        q + (rem >= 1 ? 1 : 0),
        q + (rem >= 2 ? 1 : 0),
        q,
      ];
      return { a, arr };
    });

    const getRoundSum = (rIdx: number) =>
      roundSplits.reduce((s, item) => s + item.arr[rIdx], 0);

    for (let guard = 0; guard < 200; guard++) {
      const sums = [getRoundSum(0), getRoundSum(1), getRoundSum(2)];
      const over = sums.findIndex((s) => s > intPerRoundTarget);
      const under = sums.findIndex((s) => s < intPerRoundTarget);
      if (over === -1 || under === -1) break;

      const mover =
        roundSplits.find(
          (x) =>
            x.arr[over] > x.arr[under] &&
            x.arr[over] > 0 &&
            x.arr[under] + 1 <= maxPerRound
        ) ||
        roundSplits.find(
          (x) => x.arr[over] > 0 && x.arr[under] + 1 <= maxPerRound
        );
      if (!mover) break;
      mover.arr[over] -= 1;
      mover.arr[under] += 1;
    }

    roundSplits.forEach((item) => {
      const [r0, r1, r2] = item.arr;
      const addFrac = fracCarrier && item.a.m.teacherId === fracCarrier.m.teacherId ? fracPerRound : 0;
      const ck1 = roundPeriods(r0 + addFrac);
      const gk2 = roundPeriods(r1 + addFrac);
      const ck2 = roundPeriods(r2 + addFrac);

      if (ck1 > 0 || gk2 > 0 || ck2 > 0) {
        const prev = nextMap[item.a.m.teacherId] || {};
        nextMap[item.a.m.teacherId] = {
          ...prev,
          ...(ck1 > 0 ? { ck1 } : {}),
          ...(gk2 > 0 ? { gk2 } : {}),
          ...(ck2 > 0 ? { ck2 } : {}),
          updatedAt: Date.now(),
        };
      }
    });

    // 4. Priority rebalancing for deep-deficit teachers (Giang/Nhịnh -> 23t/đợt, Nghĩa -> 18t/đợt)
    // Pull 1t/step from the least-negative non-priority teacher in the same campus & same round
    const campusPriorityIds = members
      .map((m) => m.teacherId)
      .filter((id) => DRAFT_PRIORITY_PROCTORING_CAP_OVERRIDES[id] !== undefined);

    if (campusPriorityIds.length > 0) {
      const rounds: Array<'ck1' | 'gk2' | 'ck2'> = ['ck1', 'gk2', 'ck2'];
      const initBalById = new Map(members.map((m) => [m.teacherId, m.initBal]));
      const getEstBal = (tId: string) => {
        const rec = nextMap[tId] || {};
        return roundPeriods(
          (initBalById.get(tId) ?? 0) + (rec.ck1 || 0) + (rec.gk2 || 0) + (rec.ck2 || 0)
        );
      };

      for (const rKey of rounds) {
        for (const pid of campusPriorityIds) {
          const cap = DRAFT_PRIORITY_PROCTORING_CAP_OVERRIDES[pid];
          while ((nextMap[pid]?.[rKey] || 0) + 1e-9 < cap) {
            const pBal = getEstBal(pid);
            if (pBal + 1 > 0 + 1e-9) break;

            const donors = members
              .filter(
                (m) =>
                  !campusPriorityIds.includes(m.teacherId) &&
                  (nextMap[m.teacherId]?.[rKey] || 0) >= 2
              )
              .map((m) => ({
                id: m.teacherId,
                estBal: getEstBal(m.teacherId),
                curR: nextMap[m.teacherId]?.[rKey] || 0,
              }))
              .sort((a, b) => b.estBal - a.estBal || b.curR - a.curR || a.id.localeCompare(b.id));

            if (donors.length === 0) break;
            const donor = donors[0];
            if (donor.estBal - 1 < pBal + 1 - 1e-9) break;

            nextMap[donor.id] = {
              ...(nextMap[donor.id] || {}),
              [rKey]: roundPeriods((nextMap[donor.id]?.[rKey] || 0) - 1),
              updatedAt: Date.now(),
            };
            nextMap[pid] = {
              ...(nextMap[pid] || {}),
              [rKey]: roundPeriods((nextMap[pid]?.[rKey] || 0) + 1),
              updatedAt: Date.now(),
            };
          }
        }
      }
    }
  }

  return nextMap;
}

export function summarizeProjected3RoundsByCampus(
  baseWorkloads: WorkloadForProctoringProjection[],
  draftProctoringMap: ExamProctoringPeriodsMap
): Projected3RoundsCampusSummary[] {
  const configs: Array<{
    campus: 'THPTDBK' | 'THCSDBK' | 'THCSTK';
    campusLabel: string;
    maxPerRound: number;
  }> = [
    { campus: 'THPTDBK', campusLabel: 'Điểm chính (THPT)', maxPerRound: 19 },
    { campus: 'THCSDBK', campusLabel: 'THCS Đốc Binh Kiều', maxPerRound: 15 },
    { campus: 'THCSTK', campusLabel: 'THCS Tân Kiều', maxPerRound: 15 },
  ];

  return configs.map(({ campus, campusLabel, maxPerRound }) => {
    const members = baseWorkloads.filter((w) => w.campus === campus);
    let gk1Sum = 0;
    let ck1Sum = 0;
    let gk2Sum = 0;
    let ck2Sum = 0;
    let eligibleDeficitCount = 0;
    let surplusTouchedCount = 0;
    let maxAssignedPerRound = 0;

    members.forEach((w) => {
      const rec = draftProctoringMap[w.teacherId] || {};
      const gk1 = roundPeriods(rec.gk1 ?? w.examProctoring?.gk1 ?? 0);
      const ck1 = roundPeriods(rec.ck1 || 0);
      const gk2 = roundPeriods(rec.gk2 || 0);
      const ck2 = roundPeriods(rec.ck2 || 0);
      gk1Sum = roundPeriods(gk1Sum + gk1);
      ck1Sum = roundPeriods(ck1Sum + ck1);
      gk2Sum = roundPeriods(gk2Sum + gk2);
      ck2Sum = roundPeriods(ck2Sum + ck2);
      maxAssignedPerRound = Math.max(maxAssignedPerRound, ck1, gk2, ck2);
      if (ck1 > 0 || gk2 > 0 || ck2 > 0) {
        eligibleDeficitCount++;
        const preBal = roundPeriods(
          w.semesterBalance -
            ((w.examProctoring?.ck1 || 0) +
              (w.examProctoring?.gk2 || 0) +
              (w.examProctoring?.ck2 || 0))
        );
        if (preBal > 0) surplusTouchedCount++;
      }
    });

    return {
      campus,
      campusLabel,
      maxPerRound,
      targetPerRound: gk1Sum,
      gk1Sum,
      ck1Sum,
      gk2Sum,
      ck2Sum,
      eligibleDeficitCount,
      surplusTouchedCount,
      maxAssignedPerRound,
    };
  });
}


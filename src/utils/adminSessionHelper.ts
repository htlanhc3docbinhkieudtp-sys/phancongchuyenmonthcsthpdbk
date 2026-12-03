import {
  CONFIDENTIAL_PAYROLL_VAULT,
  STATIC_TEACHER_SHA256_DIGESTS,
} from '../data/confidentialPayrollVault';

export interface OvertimeRateRecord {
  stt: number;
  rawName: string;
  normalizedName: string;
  heSoLuong: number;
  phuCap: number;
  tongLuongThucLinh: number;
  tien1TietThuong: number;
  tien1TietThuaGio: number;
  capHocNgach: string;
}

export interface OvertimeRatesPayload {
  sourceFile: string;
  isOverride: boolean;
  updatedAt: number;
  params: {
    baseSalary: number;
    teachingWeeks: number;
    workingWeeks: number;
    overtimeMultiplier: number;
    standardThcs: number;
    standardThpt: number;
    standardTieuhoc: number;
  };
  notes: string[];
  records: OvertimeRateRecord[];
}

const SESSION_TOKEN_KEY = 'dbk_admin_session_token_v1';
const VAULT_SESSION_KEY = 'dbk_vault_decrypted_payload_v1';
const VAULT_OVERRIDE_SESSION_KEY = 'dbk_vault_override_payload_v1';

let memoryAdminToken: string | null = null;
let memoryUnlockedPayload: OvertimeRatesPayload | null = null;
let memoryOverridePayload: OvertimeRatesPayload | null = null;

function b64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function sha256Hex(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyTeacherPasswordInVault(password: string): Promise<boolean> {
  const clean = password.trim().toLowerCase();
  if (!clean) return false;
  for (const item of STATIC_TEACHER_SHA256_DIGESTS) {
    const [salt, expectedHex] = item.split(':');
    if (!salt || !expectedHex) continue;
    const actualHex = await sha256Hex(`${salt}:${clean}`);
    if (actualHex === expectedHex) return true;
  }
  // Allow admin password to also unlock teacher view if entered there
  const adminUnlocked = await decryptVaultWithPassword(password.trim());
  return adminUnlocked !== null;
}

async function decryptVaultWithPassword(password: string): Promise<OvertimeRatesPayload | null> {
  const clean = password.trim();
  if (!clean || typeof crypto === 'undefined' || !crypto.subtle) return null;

  const pwBytes = new TextEncoder().encode(clean);
  const baseKey = await crypto.subtle.importKey('raw', pwBytes, 'PBKDF2', false, ['deriveKey']);

  for (const slot of CONFIDENTIAL_PAYROLL_VAULT.keySlots) {
    try {
      const salt = b64ToUint8Array(slot.saltB64);
      const iv = b64ToUint8Array(slot.ivB64);
      const wrapped = b64ToUint8Array(slot.wrappedKeyB64);

      const kek = await crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: toExactArrayBuffer(salt),
          iterations: CONFIDENTIAL_PAYROLL_VAULT.iterations,
          hash: 'SHA-256',
        },
        baseKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      );

      const rawDekBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: toExactArrayBuffer(iv) },
        kek,
        toExactArrayBuffer(wrapped)
      );

      const dek = await crypto.subtle.importKey('raw', rawDekBuf, { name: 'AES-GCM' }, false, ['decrypt']);
      const dataIv = b64ToUint8Array(CONFIDENTIAL_PAYROLL_VAULT.dataIvB64);
      const ciphertext = b64ToUint8Array(CONFIDENTIAL_PAYROLL_VAULT.ciphertextB64);

      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: toExactArrayBuffer(dataIv) },
        dek,
        toExactArrayBuffer(ciphertext)
      );

      const decoded = new TextDecoder().decode(plainBuf);
      return JSON.parse(decoded) as OvertimeRatesPayload;
    } catch {
      // Wrong slot / wrong password -> try next slot
    }
  }
  return null;
}

function setSessionUnlockedPayload(payload: OvertimeRatesPayload | null): void {
  memoryUnlockedPayload = payload;
  try {
    if (payload) {
      sessionStorage.setItem(VAULT_SESSION_KEY, JSON.stringify(payload));
    } else {
      sessionStorage.removeItem(VAULT_SESSION_KEY);
    }
  } catch {
    // Ignore storage failure
  }
}

function getSessionUnlockedPayload(): OvertimeRatesPayload | null {
  if (memoryOverridePayload) return memoryOverridePayload;
  try {
    const ov = sessionStorage.getItem(VAULT_OVERRIDE_SESSION_KEY);
    if (ov) {
      memoryOverridePayload = JSON.parse(ov) as OvertimeRatesPayload;
      return memoryOverridePayload;
    }
  } catch {
    // Ignore parse error
  }
  if (memoryUnlockedPayload) return memoryUnlockedPayload;
  try {
    const stored = sessionStorage.getItem(VAULT_SESSION_KEY);
    if (stored) {
      memoryUnlockedPayload = JSON.parse(stored) as OvertimeRatesPayload;
      return memoryUnlockedPayload;
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

export function getAdminToken(): string | null {
  if (memoryAdminToken) return memoryAdminToken;
  try {
    const stored = sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (stored) {
      memoryAdminToken = stored;
      return stored;
    }
  } catch {
    // Ignore storage access failure
  }
  return null;
}

export function setAdminToken(token: string): void {
  memoryAdminToken = token;
  try {
    sessionStorage.setItem(SESSION_TOKEN_KEY, token);
  } catch {
    // Ignore storage access failure
  }
}

export function clearAdminToken(): void {
  memoryAdminToken = null;
  memoryUnlockedPayload = null;
  memoryOverridePayload = null;
  try {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    sessionStorage.removeItem(VAULT_SESSION_KEY);
    sessionStorage.removeItem(VAULT_OVERRIDE_SESSION_KEY);
  } catch {
    // Ignore storage access failure
  }
}

async function tryParseJson(res: Response): Promise<{ isJson: boolean; data: any }> {
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text().catch(() => '');
  if (!contentType.includes('application/json') && text.trim().startsWith('<')) {
    return { isJson: false, data: null };
  }
  try {
    return { isJson: true, data: JSON.parse(text) };
  } catch {
    return { isJson: false, data: null };
  }
}

export async function loginAdminOnServer(
  password: string
): Promise<{ ok: true; token: string; expiresAt: number } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ password }),
    });
    const { isJson, data } = await tryParseJson(res);
    if (isJson) {
      if (!res.ok || !data?.ok || !data?.token) {
        return {
          ok: false,
          error: data?.error || 'Mật khẩu quản trị không chính xác. Vui lòng kiểm tra lại!',
        };
      }
      setAdminToken(data.token);
      return { ok: true, token: data.token, expiresAt: Number(data.expiresAt || 0) };
    }
  } catch {
    // Fallback to encrypted vault when running on static hosting
  }

  // Static / Shared App hosting fallback: decrypt AES-256-GCM vault using admin password
  const decrypted = await decryptVaultWithPassword(password);
  if (!decrypted) {
    return {
      ok: false,
      error: 'Mật khẩu quản trị không chính xác. Vui lòng kiểm tra lại!',
    };
  }
  const staticToken = `vault-session-${Date.now()}`;
  setAdminToken(staticToken);
  setSessionUnlockedPayload(decrypted);
  return { ok: true, token: staticToken, expiresAt: Date.now() + 8 * 60 * 60 * 1000 };
}

export async function loginTeacherOnServer(
  password: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/teacher-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ password }),
    });
    const { isJson, data } = await tryParseJson(res);
    if (isJson) {
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          error: data?.error || 'Mật khẩu giáo viên không chính xác. Vui lòng thử lại!',
        };
      }
      clearAdminToken();
      return { ok: true };
    }
  } catch {
    // Fallback to salted SHA-256 digest verification on static hosting
  }

  const ok = await verifyTeacherPasswordInVault(password);
  if (!ok) {
    return {
      ok: false,
      error: 'Mật khẩu giáo viên không chính xác. Vui lòng thử lại!',
    };
  }
  clearAdminToken();
  return { ok: true };
}

export async function logoutOnServer(): Promise<void> {
  clearAdminToken();
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    });
  } catch {
    // Best-effort server logout
  }
}

function buildAdminHeaders(): HeadersInit {
  const token = getAdminToken();
  return token && !token.startsWith('vault-session-') ? { Authorization: `Bearer ${token}` } : {};
}

export class UnauthorizedAdminError extends Error {
  constructor(message = 'Cần xác thực phiên Quản trị viên để xem bảng chi trả thừa giờ.') {
    super(message);
    this.name = 'UnauthorizedAdminError';
  }
}

export async function fetchOvertimeRates(): Promise<OvertimeRatesPayload> {
  // If already unlocked in browser vault session and using static token, return immediately
  const currentToken = getAdminToken();
  if (currentToken?.startsWith('vault-session-')) {
    const unlocked = getSessionUnlockedPayload();
    if (unlocked) return unlocked;
  }

  try {
    const res = await fetch('/api/admin/overtime-rates', {
      method: 'GET',
      headers: buildAdminHeaders(),
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (res.status === 401 || res.status === 403) {
      clearAdminToken();
      throw new UnauthorizedAdminError();
    }
    const { isJson, data } = await tryParseJson(res);
    if (isJson) {
      if (!res.ok || !data?.ok || !data?.data) {
        throw new Error(data?.error || 'Không thể tải dữ liệu bảng đơn giá thừa giờ.');
      }
      return data.data as OvertimeRatesPayload;
    }
  } catch (err) {
    if (err instanceof UnauthorizedAdminError) throw err;
    // Non-JSON / HTML / network fallback when /api/* is unavailable on static hosting
  }

  const unlocked = getSessionUnlockedPayload();
  if (unlocked) {
    return unlocked;
  }
  clearAdminToken();
  throw new UnauthorizedAdminError();
}

async function parseExcelClientSide(fileName: string, base64Data: string): Promise<OvertimeRatesPayload> {
  const XLSX = await import('xlsx');
  const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const binaryStr = atob(cleanBase64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  const wb = XLSX.read(bytes, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error('File Excel không có trang tính hợp lệ.');
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' }) as unknown[][];

  const toNum = (val: unknown, fallback = 0): number => {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    const n = Number(String(val ?? '').replace(/[,\s]/g, ''));
    return Number.isFinite(n) ? n : fallback;
  };

  const params = {
    baseSalary: 2530000,
    teachingWeeks: 35,
    workingWeeks: 52,
    overtimeMultiplier: 1.5,
    standardThcs: 20,
    standardThpt: 18,
    standardTieuhoc: 24,
  };
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const r = rows[i];
    if (!Array.isArray(r)) continue;
    const label = String(r[1] || '').toLowerCase();
    const val = toNum(r[2], NaN);
    if (!Number.isFinite(val)) continue;
    if (label.includes('mức lương cơ sở')) params.baseSalary = val;
    else if (label.includes('số tuần giảng dạy')) params.teachingWeeks = val;
    else if (label.includes('số tuần làm việc')) params.workingWeeks = val;
    else if (label.includes('tỷ lệ tiền 1 tiết')) params.overtimeMultiplier = val;
    else if (label === 'thcs') params.standardThcs = val;
    else if (label === 'thpt') params.standardThpt = val;
    else if (label.includes('tiểu học')) params.standardTieuhoc = val;
  }

  const records: OvertimeRateRecord[] = [];
  const notes: string[] = [];
  let inNotes = false;
  for (const r of rows) {
    if (!Array.isArray(r)) continue;
    const firstText = String(r[0] ?? '').trim();
    if (firstText.toLowerCase().startsWith('ghi chú')) {
      inNotes = true;
      continue;
    }
    if (inNotes) {
      if (firstText) notes.push(firstText);
      continue;
    }
    const stt = typeof r[0] === 'number' ? r[0] : Number(firstText);
    const rawName = String(r[1] ?? '').trim();
    const tien1TietThuong = toNum(r[5], NaN);
    const tien1TietThuaGio = toNum(r[6], NaN);
    if (Number.isInteger(stt) && stt > 0 && rawName && Number.isFinite(tien1TietThuaGio) && tien1TietThuaGio > 0) {
      records.push({
        stt,
        rawName,
        normalizedName: rawName.normalize('NFC').replace(/\(TT\)|\(TP\)/gi, '').replace(/\s+/g, ' ').trim(),
        heSoLuong: toNum(r[2], 0),
        phuCap: toNum(r[3], 0),
        tongLuongThucLinh: toNum(r[4], 0),
        tien1TietThuong: Number.isFinite(tien1TietThuong) ? Math.round(tien1TietThuong) : 0,
        tien1TietThuaGio: Math.round(tien1TietThuaGio),
        capHocNgach: String(r[7] ?? '').trim() || 'THCS',
      });
    }
  }
  if (records.length === 0) {
    throw new Error('Không tìm thấy dữ liệu đơn giá hợp lệ trong file Excel.');
  }
  return {
    sourceFile: fileName,
    isOverride: true,
    updatedAt: Date.now(),
    params,
    notes,
    records,
  };
}

export async function uploadOvertimeRatesExcel(
  fileName: string,
  base64Data: string
): Promise<OvertimeRatesPayload> {
  const currentToken = getAdminToken();
  if (!currentToken) throw new UnauthorizedAdminError();

  if (!currentToken.startsWith('vault-session-')) {
    try {
      const res = await fetch('/api/admin/overtime-rates/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAdminHeaders(),
        },
        credentials: 'same-origin',
        body: JSON.stringify({ fileName, base64Data }),
      });
      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        throw new UnauthorizedAdminError();
      }
      const { isJson, data } = await tryParseJson(res);
      if (isJson) {
        if (!res.ok || !data?.ok || !data?.data) {
          throw new Error(data?.error || 'Không thể cập nhật tệp đơn giá mới.');
        }
        return data.data as OvertimeRatesPayload;
      }
    } catch (err) {
      if (err instanceof UnauthorizedAdminError) throw err;
    }
  }

  // Static hosting session-only override
  const parsed = await parseExcelClientSide(fileName, base64Data);
  memoryOverridePayload = parsed;
  try {
    sessionStorage.setItem(VAULT_OVERRIDE_SESSION_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage error
  }
  return parsed;
}

export async function resetOvertimeRatesOverride(): Promise<OvertimeRatesPayload> {
  const currentToken = getAdminToken();
  if (!currentToken) throw new UnauthorizedAdminError();

  if (!currentToken.startsWith('vault-session-')) {
    try {
      const res = await fetch('/api/admin/overtime-rates/override', {
        method: 'DELETE',
        headers: buildAdminHeaders(),
        credentials: 'same-origin',
      });
      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        throw new UnauthorizedAdminError();
      }
      const { isJson, data } = await tryParseJson(res);
      if (isJson) {
        if (!res.ok || !data?.ok || !data?.data) {
          throw new Error(data?.error || 'Không thể khôi phục tệp đơn giá gốc.');
        }
        return data.data as OvertimeRatesPayload;
      }
    } catch (err) {
      if (err instanceof UnauthorizedAdminError) throw err;
    }
  }

  memoryOverridePayload = null;
  try {
    sessionStorage.removeItem(VAULT_OVERRIDE_SESSION_KEY);
  } catch {
    // Ignore
  }
  const base = getSessionUnlockedPayload();
  if (!base) throw new UnauthorizedAdminError();
  return base;
}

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
let memoryAdminToken: string | null = null;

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
  try {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage access failure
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok || !data?.token) {
      return {
        ok: false,
        error: data?.error || 'Mật khẩu quản trị không chính xác. Vui lòng kiểm tra lại!',
      };
    }
    setAdminToken(data.token);
    return { ok: true, token: data.token, expiresAt: Number(data.expiresAt || 0) };
  } catch {
    return {
      ok: false,
      error: 'Không thể kết nối máy chủ xác thực. Vui lòng thử lại.',
    };
  }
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Mật khẩu giáo viên không chính xác. Vui lòng thử lại!',
      };
    }
    clearAdminToken();
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Không thể kết nối máy chủ xác thực. Vui lòng thử lại.',
    };
  }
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
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export class UnauthorizedAdminError extends Error {
  constructor(message = 'Cần xác thực phiên Quản trị viên để xem bảng chi trả thừa giờ.') {
    super(message);
    this.name = 'UnauthorizedAdminError';
  }
}

export async function fetchOvertimeRates(): Promise<OvertimeRatesPayload> {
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
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.ok || !json?.data) {
    throw new Error(json?.error || 'Không thể tải dữ liệu bảng đơn giá thừa giờ.');
  }
  return json.data as OvertimeRatesPayload;
}

export async function uploadOvertimeRatesExcel(
  fileName: string,
  base64Data: string
): Promise<OvertimeRatesPayload> {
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
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.ok || !json?.data) {
    throw new Error(json?.error || 'Không thể cập nhật tệp đơn giá mới.');
  }
  return json.data as OvertimeRatesPayload;
}

export async function resetOvertimeRatesOverride(): Promise<OvertimeRatesPayload> {
  const res = await fetch('/api/admin/overtime-rates/override', {
    method: 'DELETE',
    headers: buildAdminHeaders(),
    credentials: 'same-origin',
  });
  if (res.status === 401 || res.status === 403) {
    clearAdminToken();
    throw new UnauthorizedAdminError();
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.ok || !json?.data) {
    throw new Error(json?.error || 'Không thể khôi phục tệp đơn giá mặc định.');
  }
  return json.data as OvertimeRatesPayload;
}

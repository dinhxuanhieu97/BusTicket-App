/**
 * Đọc biến môi trường số nguyên. Không đặt hoặc chỉ có khoảng trắng → giá trị mặc định
 * (trước đây `Number("")` = 0 làm tắt âm thầm các tác vụ nền khi biến được đặt rỗng).
 * Giá trị không phải số nguyên hoặc nhỏ hơn `min` → lỗi khi khởi động, thay vì chạy với cấu hình sai.
 */
export function intEnv(name: string, raw: string | undefined, opts: { default: number; min: number }): number {
  if (raw === undefined || raw.trim() === '') return opts.default;
  const text = raw.trim();
  if (!/^-?\d+$/.test(text)) throw new Error(`Environment variable ${name} must be an integer, got "${raw}"`);
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < opts.min) {
    throw new Error(`Environment variable ${name} must be an integer >= ${opts.min}, got "${raw}"`);
  }
  return value;
}

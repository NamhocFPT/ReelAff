/** Lỗi từ API (kèm mã HTTP) — dùng chung cho api.ts và kho tác vụ nền. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

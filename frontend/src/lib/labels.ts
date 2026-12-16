/** Nhãn tiếng Việt cho trạng thái đơn Shopee (conversionReport.orderStatus). */
export const ORDER_STATUS: Record<string, string> = {
  COMPLETED: "Hoàn thành",
  PENDING: "Đang chờ",
  CANCELLED: "Đã huỷ",
  UNPAID: "Chưa thanh toán",
};

export const orderStatusLabel = (s: string) => ORDER_STATUS[s] ?? s;

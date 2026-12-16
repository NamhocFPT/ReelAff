export const formatVnd = (n: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(n);

export const formatNumber = (n: number) => new Intl.NumberFormat("vi-VN").format(n);

export const formatPercent = (n: number) => `${(n * 100).toFixed(0)}%`;

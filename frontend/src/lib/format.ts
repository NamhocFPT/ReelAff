export const formatVnd = (n: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(n);

export const formatNumber = (n: number) => new Intl.NumberFormat("vi-VN").format(n);

export const formatPercent = (n: number) => `${(n * 100).toFixed(0)}%`;

export const formatDateTime = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Asia/Ho_Chi_Minh", // cố định múi giờ để server và trình duyệt hiển thị giống nhau
      }).format(
        new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`),
      )
    : "—";

export const formatCompactVnd = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}tr` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`;

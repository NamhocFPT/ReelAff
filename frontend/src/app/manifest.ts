import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ReelAff — Quản lý Reels affiliate",
    short_name: "ReelAff",
    description: "Lên ý tưởng, dựng, duyệt và đăng Reels review sản phẩm Shopee",
    start_url: "/",
    display: "standalone",
    background_color: "#0E1525",
    theme_color: "#0F63B5",
    lang: "vi",
    icons: [
      { src: "/brand/reelaff-mark-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/reelaff-mark-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/reelaff-mark.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}

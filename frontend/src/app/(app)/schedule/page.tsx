import { redirect } from "next/navigation";

/** Lịch đăng đã gộp vào Hàng đợi đăng. */
export default function SchedulePage() {
  redirect("/queue#scheduled");
}

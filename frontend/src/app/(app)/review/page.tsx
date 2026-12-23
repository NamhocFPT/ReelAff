import { redirect } from "next/navigation";

/** Hàng chờ duyệt đã gộp vào Hàng đợi đăng. */
export default function ReviewPage() {
  redirect("/queue#review");
}

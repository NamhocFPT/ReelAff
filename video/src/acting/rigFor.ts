/** Ai diễn cảnh hoạt cảnh: lời của bạn diễn (đang hiện) do chính bạn diễn diễn, còn lại là người
 * dẫn. Cùng thông số nhân vật -> cùng một hình ở mọi tập của chuỗi. */
export function rigFor<R extends { show?: boolean | null }>(speaker: string | null | undefined, host: R, friend: R): R {
  return speaker === "friend" && friend.show ? { ...friend, show: host.show } : host;
}

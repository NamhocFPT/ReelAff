"use client";

import { Mic, Music } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { Button, Card } from "@/components/ui/Card";
import { MusicPickerDialog } from "@/features/music/MusicPicker";
import { VoicePickerDialog } from "@/features/voices/VoicePicker";

/** Hộp chọn chỉ vẽ ở trình duyệt (mở sẵn khi vào trang mà không lệch HTML của máy chủ). */
const noop = () => () => undefined;
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

/** Trang Thư viện › Giọng đọc: mở đúng bộ chọn giọng đang dùng trong Tạo video / Phân cảnh. */
export function VoiceLibrary() {
  const mounted = useMounted();
  const [open, setOpen] = useState(true);
  const [voice, setVoice] = useState("");
  return (
    <Card title="Giọng đọc VieNeu" subtitle="Nghe đoạn mẫu hoặc nghe với lời của bạn, gắn sao, đặt giọng mặc định cho video mới.">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => setOpen(true)}>
          <Mic size={16} /> Mở danh sách giọng
        </Button>
        {voice && <p className="text-sm text-muted">Giọng vừa chọn: <span className="font-semibold text-text">{voice}</span></p>}
      </div>
      <VoicePickerDialog
        open={mounted && open}
        value={voice}
        title="Giọng đọc"
        onPick={(v) => {
          setVoice(v);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </Card>
  );
}

/** Trang Thư viện › Nhạc nền: mở đúng thư viện nhạc đang dùng trong Phân cảnh / Chỉnh sửa. */
export function MusicLibraryPage() {
  const mounted = useMounted();
  const [open, setOpen] = useState(true);
  return (
    <Card title="Thư viện nhạc nền" subtitle="Danh sách theo tâm trạng, nghe thử, yêu thích, danh sách riêng và tải bài của bạn lên. Chọn bài cho từng video ở Phân cảnh.">
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Music size={16} /> Mở thư viện nhạc
      </Button>
      <MusicPickerDialog open={mounted && open} onClose={() => setOpen(false)} />
    </Card>
  );
}

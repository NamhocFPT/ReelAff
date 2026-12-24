import { PageHeader } from "@/components/ui/Card";
import { CharacterStudio } from "@/features/characters/CharacterStudio";

export default function CharactersPage() {
  return (
    <>
      <PageHeader
        title="Nhân vật & chuỗi"
        description="Lưu nhiều nhân vật gốc của kênh, chọn người dẫn mặc định và gom video thành chuỗi để các tập giữ cùng nhân vật, bối cảnh, câu mở/kết."
      />
      <CharacterStudio />
    </>
  );
}

import { Composition } from "remotion";

import { ReviewNhanh } from "./templates/ReviewNhanh/ReviewNhanh";
import {
  dimensions,
  durationInFrames,
  FPS,
  HEIGHT,
  reviewNhanhSchema,
  type ReviewNhanhProps,
  WIDTH,
} from "./templates/ReviewNhanh/schema";

export const sampleProps: ReviewNhanhProps = {
  productName: "Bình giữ nhiệt 500ml",
  productImage: "https://placehold.co/1080x1080/png?text=San+pham",
  price: 159000,
  mascot: { name: "Vẹt Vàng", color: "#FAD85D", accent: "#2BB673", show: true },
  scenes: [
    { template: "hook", caption: "Đá còn sau 24 giờ?", narration: "Đá vẫn còn sau hai mươi bốn giờ?", duration: 3 },
    { template: "van_de", caption: "Nước nóng hết", narration: "Mang nước đi làm, tới nơi đã nóng hết.", icon: "😩", duration: 3.5 },
    { template: "san_pham", caption: "Hai lớp thép", narration: "Bình này hai lớp thép, giữ lạnh cực lâu.", duration: 3.5 },
    { template: "diem_noi_bat", caption: "Vì sao mình thích", narration: "Gọn, nắp khoá chặt, rửa dễ.", bullets: ["Gọn nhẹ", "Nắp khoá chặt", "Dễ rửa"], duration: 3.5 },
    { template: "so_sanh", caption: "Trước và sau", narration: "Trước thì nước nóng, giờ vẫn còn đá.", bullets: ["Nước nóng sau 2 giờ", "Vẫn còn đá buổi tối"], duration: 3.5 },
    { template: "cta", caption: "Link ở bình luận đầu tiên 👇", narration: "Link mình để ở bình luận đầu tiên!", duration: 3 },
  ],
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="ReviewNhanh"
    component={ReviewNhanh}
    schema={reviewNhanhSchema}
    defaultProps={sampleProps}
    fps={FPS}
    width={WIDTH}
    height={HEIGHT}
    durationInFrames={durationInFrames(sampleProps)}
    calculateMetadata={({ props }) => ({
      durationInFrames: durationInFrames(props),
      ...dimensions(props.aspect),
    })}
  />
);

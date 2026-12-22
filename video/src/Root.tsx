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
  scenes: [
    { caption: "Đá còn sau 24 giờ?", narration: "Đá vẫn còn sau hai mươi bốn giờ?", duration: 3 },
    { caption: "Nước nóng hết", narration: "Mang nước đi làm, tới nơi đã nóng hết.", asset: "icon", icon: "😩", duration: 3.5 },
    { caption: "Hai lớp thép", narration: "Bình này hai lớp thép, giữ lạnh cực lâu.", duration: 3.5 },
    { caption: "Link ở bình luận đầu tiên 👇", narration: "Link mình để ở bình luận đầu tiên!", asset: "mascot", duration: 3 },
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

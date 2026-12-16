import { Composition } from "remotion";

import { ReviewNhanh } from "./templates/ReviewNhanh/ReviewNhanh";
import {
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
  lines: [
    { text: "Đá vẫn còn sau hai mươi bốn giờ?", start: 0, end: 2.4 },
    { text: "Mình thử thật và đây là kết quả.", start: 2.4, end: 5 },
    { text: "Gọn nhẹ, giữ lạnh cực lâu.", start: 5, end: 7.2 },
    { text: "Link mình để ở bình luận đầu tiên!", start: 7.2, end: 9.6 },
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
    calculateMetadata={({ props }) => ({ durationInFrames: durationInFrames(props) })}
  />
);

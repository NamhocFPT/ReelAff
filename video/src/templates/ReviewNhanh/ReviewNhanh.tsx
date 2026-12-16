import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import { activeIndex, type ReviewNhanhProps, type TimedWord, wordsForLine } from "./schema";

const resolveSrc = (src: string) => (/^(https?:|data:)/.test(src) ? src : staticFile(src));

/** Template 9:16 "Review nhanh": ảnh sản phẩm chuyển động 2D + tên + phụ đề karaoke to. */
export const ReviewNhanh: React.FC<ReviewNhanhProps> = ({
  productName,
  productImage,
  voiceAudio,
  lines,
  words,
  accentColor = "#FFD400",
  ctaText = "Link ở bình luận đầu tiên 👇",
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const t = frame / fps;

  const enter = spring({ frame, fps, config: { damping: 14 } });
  const zoom = interpolate(frame, [0, durationInFrames], [1, 1.12]);
  const bob = Math.sin(frame / 12) * 12;

  const lineIdx = Math.max(0, activeIndex(lines, t));
  const line = lines[lineIdx];
  const lineWords: TimedWord[] = words
    ? words.filter((w) => w.start >= line.start - 0.01 && w.end <= line.end + 0.01)
    : wordsForLine(line);
  const wordIdx = activeIndex(lineWords, t);
  const showCta = t > lines[lines.length - 1].end - 1.5;

  return (
    <AbsoluteFill style={{ backgroundColor: "#111827", fontFamily: "Inter, 'Segoe UI', sans-serif" }}>
      {voiceAudio ? <Audio src={resolveSrc(voiceAudio)} /> : null}

      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", top: -260 }}>
        <div
          style={{
            width: 820,
            height: 820,
            borderRadius: 48,
            overflow: "hidden",
            transform: `scale(${enter * zoom}) translateY(${bob}px)`,
            boxShadow: "0 40px 80px rgba(0,0,0,0.45)",
            background: "#fff",
          }}
        >
          <Img src={resolveSrc(productImage)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      </AbsoluteFill>

      <div
        style={{
          position: "absolute",
          top: 120,
          width: "100%",
          textAlign: "center",
          color: "#fff",
          fontSize: 64,
          fontWeight: 800,
          opacity: enter,
          padding: "0 60px",
        }}
      >
        {productName}
      </div>

      <div
        data-testid="karaoke"
        style={{
          position: "absolute",
          bottom: 380,
          width: "100%",
          padding: "0 70px",
          textAlign: "center",
          fontSize: 84,
          fontWeight: 900,
          lineHeight: 1.2,
          textShadow: "0 6px 0 #000, 0 0 24px rgba(0,0,0,0.8)",
        }}
      >
        {lineWords.map((w, i) => (
          <span
            key={`${w.text}-${i}`}
            style={{
              color: i === wordIdx ? accentColor : i < wordIdx ? "#ffffff" : "rgba(255,255,255,0.75)",
              display: "inline-block",
              marginRight: 22,
              transform: i === wordIdx ? "scale(1.12)" : "none",
            }}
          >
            {w.text}
          </span>
        ))}
      </div>

      {showCta ? (
        <div
          style={{
            position: "absolute",
            bottom: 180,
            left: 140,
            right: 140,
            padding: "28px 0",
            borderRadius: 999,
            background: accentColor,
            color: "#111",
            textAlign: "center",
            fontSize: 52,
            fontWeight: 800,
          }}
        >
          {ctaText}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

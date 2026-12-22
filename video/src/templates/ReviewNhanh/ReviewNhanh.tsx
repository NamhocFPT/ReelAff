import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import {
  activeIndex,
  DISCLOSURE,
  linesFromScenes,
  type ReviewNhanhProps,
  sceneTimeline,
  type TimedScene,
  type TimedWord,
  totalSeconds,
  wordsForLine,
} from "./schema";

const resolveSrc = (src: string) => (/^(https?:|data:)/.test(src) ? src : staticFile(src));

/** Nhân vật 2D đơn giản tự vẽ (không dùng hình người thật / asset có bản quyền của bên khác). */
const Mascot: React.FC<{ size: number; color: string }> = ({ size, color }) => (
  <svg width={size} height={size} viewBox="0 0 200 200" aria-label="mascot">
    <ellipse cx="100" cy="110" rx="80" ry="72" fill={color} />
    <circle cx="72" cy="98" r="12" fill="#111" />
    <circle cx="128" cy="98" r="12" fill="#111" />
    <path d="M70 132 Q100 156 130 132" stroke="#111" strokeWidth="8" fill="none" strokeLinecap="round" />
  </svg>
);

/** Hình của một cảnh: ảnh sản phẩm, emoji lớn hoặc nhân vật. Frame tính từ đầu cảnh. */
const SceneVisual: React.FC<{
  scene: TimedScene;
  productImage: string;
  accentColor: string;
  box: number;
}> = ({ scene, productImage, accentColor, box }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 14 } });
  const zoom = interpolate(frame, [0, scene.duration * fps], [1, 1.08], { extrapolateRight: "clamp" });
  const bob = Math.sin(frame / 12) * 10;
  const transform = `scale(${enter * zoom}) translateY(${bob}px)`;

  if (scene.asset === "icon" && scene.icon) {
    return <div style={{ fontSize: box * 0.6, transform, lineHeight: 1 }}>{scene.icon}</div>;
  }
  if (scene.asset === "mascot") {
    return (
      <div style={{ transform }}>
        <Mascot size={box * 0.8} color={accentColor} />
      </div>
    );
  }
  return (
    <div
      style={{
        width: box,
        height: box,
        borderRadius: box * 0.06,
        overflow: "hidden",
        transform,
        boxShadow: "0 40px 80px rgba(0,0,0,0.45)",
        background: "#fff",
      }}
    >
      <Img src={resolveSrc(scene.image || productImage)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </div>
  );
};

/** Template "Review nhanh": dọc 9:16 (hoặc 1:1, 16:9), từng cảnh có hình + chữ to + phụ đề karaoke. */
export const ReviewNhanh: React.FC<ReviewNhanhProps> = ({
  productName,
  productImage,
  scenes,
  voiceAudio,
  lines: legacyLines,
  words: legacyWords,
  disclosure = DISCLOSURE,
  accentColor = "#FFD400",
  ctaText = "Link ở bình luận đầu tiên 👇",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const u = Math.min(width, height) / 1080; // hệ số co giãn theo khung hình
  const box = Math.min(width, height) * (height > width ? 0.76 : 0.6);

  const timeline = scenes?.length ? sceneTimeline(scenes) : [];
  const fromScenes = scenes?.length ? linesFromScenes(scenes) : null;
  const lines = fromScenes?.lines ?? legacyLines ?? [];
  const words = fromScenes ? fromScenes.words : legacyWords;
  const total = totalSeconds({ scenes, lines: legacyLines });

  const lineIdx = Math.max(0, activeIndex(lines, t));
  const line = lines[lineIdx];
  const lineWords: TimedWord[] = !line
    ? []
    : words
      ? words.filter((w) => w.start >= line.start - 0.01 && w.end <= line.end + 0.01)
      : wordsForLine(line);
  const wordIdx = activeIndex(lineWords, t);

  const sceneIdx = Math.max(0, activeIndex(timeline, t));
  const current = timeline[sceneIdx];
  const lastCaption = timeline[timeline.length - 1]?.caption;
  const showCta = t > total - 1.5 && lastCaption !== ctaText;
  const enter = spring({ frame, fps, config: { damping: 14 } });
  const title = current ? current.caption || productName : productName;

  return (
    <AbsoluteFill style={{ backgroundColor: "#111827", fontFamily: "Inter, 'Segoe UI', sans-serif" }}>
      {voiceAudio && !timeline.length ? <Audio src={resolveSrc(voiceAudio)} /> : null}

      {timeline.length ? (
        timeline.map((s, i) => (
          <Sequence
            key={i}
            from={Math.round(s.start * fps)}
            durationInFrames={Math.max(1, Math.round(s.duration * fps))}
            layout="none"
          >
            {s.audio ? <Audio src={resolveSrc(s.audio)} /> : null}
            <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", top: -height * 0.12 }}>
              <SceneVisual scene={s} productImage={productImage} accentColor={accentColor} box={box} />
            </AbsoluteFill>
          </Sequence>
        ))
      ) : (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", top: -height * 0.12 }}>
          <SceneVisual
            scene={{ narration: productName, duration: total || 1, start: 0, end: total || 1 }}
            productImage={productImage}
            accentColor={accentColor}
            box={box}
          />
        </AbsoluteFill>
      )}

      <div
        data-testid="caption"
        style={{
          position: "absolute",
          top: height * 0.06,
          width: "100%",
          textAlign: "center",
          color: "#fff",
          fontSize: 64 * u,
          fontWeight: 800,
          opacity: enter,
          padding: `0 ${60 * u}px`,
        }}
      >
        {title}
      </div>

      <div
        data-testid="karaoke"
        style={{
          position: "absolute",
          bottom: height * 0.2,
          width: "100%",
          padding: `0 ${70 * u}px`,
          textAlign: "center",
          fontSize: 76 * u,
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
              marginRight: 20 * u,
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
            bottom: height * 0.09,
            left: width * 0.13,
            right: width * 0.13,
            padding: `${26 * u}px 0`,
            borderRadius: 999,
            background: accentColor,
            color: "#111",
            textAlign: "center",
            fontSize: 48 * u,
            fontWeight: 800,
          }}
        >
          {ctaText}
        </div>
      ) : null}

      {disclosure ? (
        <div
          data-testid="disclosure"
          style={{
            position: "absolute",
            bottom: height * 0.025,
            width: "100%",
            textAlign: "center",
            color: "rgba(255,255,255,0.7)",
            fontSize: 26 * u,
          }}
        >
          {disclosure}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

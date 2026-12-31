import { AbsoluteFill, Audio, Loop, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";

import { fitSubtitle } from "../../acting/layout";
import { ActingScene } from "../../acting/ActingScene";
import { duckGain, musicFade, sfxCues, voiceSpans } from "../../acting/sfx";
import { fadeOut, OVERLAP, TRANSITION_FRAMES } from "./transitions";
import { rigFor } from "../../acting/rigFor";
import type { Pose } from "../../mascot/pose";
import { Background, type Brand, hasOwnTitle, LAYOUTS, resolveSrc, shortLine, Stickers } from "./scenes";
import {
  activeIndex,
  DISCLOSURE,
  linesFromScenes,
  type ReviewNhanhProps,
  type SceneTemplate,
  sceneTimeline,
  subtitleShadow,
  type TimedWord,
  totalSeconds,
  transitionStyle,
  wordsForLine,
} from "./schema";

/**
 * Template "Review nhanh": dọc 9:16 (hoặc 1:1, 16:9). Mỗi cảnh một mẫu (Mở đầu, Vấn đề,
 * Sản phẩm, So sánh, Điểm nổi bật, Kêu gọi) + linh vật vẹt + phụ đề karaoke + dòng công khai.
 */
/** Bảng trắng / tối giản: cảnh chưa có hoạt cảnh (thẻ số liệu, mẫu cũ) vẫn vẽ trên giấy trắng
 * cùng người dẫn, không rơi về nền tối của mẫu màu. */
const BOARD_FALLBACK = { action: "tell" } as const;

export const ReviewNhanh: React.FC<ReviewNhanhProps> = ({
  productName,
  productImage,
  scenes,
  voiceAudio,
  lines: legacyLines,
  words: legacyWords,
  price,
  mascot,
  setting = "studio",
  friend,
  cast,
  disclosure = DISCLOSURE,
  accentColor = "#FFD400",
  ctaText = "Link ở bình luận đầu tiên 👇",
  music,
  musicVolume = 0.15,
  look = "color",
  sfx,
  continuous = false,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const boardLook = look === "whiteboard" || look === "mono";
  const t = frame / fps;
  const u = Math.min(width, height) / 1080;
  const brand: Brand = {
    name: mascot?.name ?? "Vẹt",
    color: mascot?.color ?? accentColor,
    accent: mascot?.accent ?? "#2BB673",
    show: mascot?.show ?? true,
    species: mascot?.species ?? "parrot",
    accessory: mascot?.accessory ?? "none",
    outfit: mascot?.outfit ?? "none",
    outfitColor: mascot?.outfitColor ?? null,
    expression: mascot?.expression ?? "happy",
    hair: mascot?.hair ?? null,
  };
  const light = look === "mono" || look === "whiteboard";

  // Video tự do (không ảnh sản phẩm) hoặc chọn bối cảnh khác studio -> vẽ bối cảnh
  const backdrop = !productImage || setting !== "studio" ? setting : null;
  const friendProps = {
    name: friend?.name ?? "Mây",
    color: friend?.color ?? "#7CC6FE",
    accent: friend?.accent ?? "#FFFFFF",
    show: friend?.show ?? false,
    species: friend?.species ?? "cloud",
    accessory: friend?.accessory ?? "none",
    outfit: friend?.outfit ?? "none",
    outfitColor: friend?.outfitColor ?? null,
    expression: friend?.expression ?? "happy",
    hair: friend?.hair ?? null,
  };
  const legacyScene = { narration: productName, duration: totalSeconds({ lines: legacyLines }) || 1 };
  const timeline = sceneTimeline(scenes?.length ? scenes : [legacyScene]);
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

  const spans = voiceSpans(timeline); // nhạc nền nhỏ lại khi có lời
  const sceneIdx = Math.max(0, activeIndex(timeline, t));
  const current = timeline[sceneIdx];
  const currentTemplate = (current?.template ?? "classic") as SceneTemplate;
  const lastTemplate = (timeline[timeline.length - 1]?.template ?? "classic") as SceneTemplate;
  const showCta = Boolean(ctaText) && t > total - 1.5 && lastTemplate !== "cta" && timeline[timeline.length - 1]?.caption !== ctaText;
  const enter = spring({ frame, fps, config: { damping: 14 } });
  const sub = current?.textStyle ?? null;
  // Cảnh có nhân vật diễn đứng giữa khung: chữ "giữa màn hình" sẽ đè lên người dẫn,
  // nên đưa lên khoảng trống phía trên đầu (lựa chọn của bạn vẫn giữ nguyên trong dữ liệu).
  const castScene = current?.template === "cast";
  const acted = Boolean((current?.acting || boardLook) && !castScene);
  // Truyện: phụ đề ghi tên người đang nói
  const speakerTag = castScene ? cast?.find((m) => m.key === current?.speaker) : undefined;
  const subPos = sub?.position === "middle" && acted ? "top" : (sub?.position ?? "bottom");
  const subSize = 70 * u * (sub?.size ?? 1);
  // Cảnh có nhân vật: chữ nằm trọn vùng trống trên đầu / dưới chân, dài quá thì thu nhỏ
  const fit = acted ? fitSubtitle(lineWords.map((w) => w.text).join(" "), subPos, subSize, { width, height }, 70 * u, 18 * u) : null;

  const bgBase = boardLook ? (look === "whiteboard" ? "#FEFEFC" : "#FFFFFF") : "#111827";

  return (
    <AbsoluteFill style={{ backgroundColor: bgBase, fontFamily: "Inter, 'Segoe UI', sans-serif" }}>
      {voiceAudio && !scenes?.length ? <Audio src={resolveSrc(voiceAudio)} /> : null}
      {music ? (
        <Loop durationInFrames={Math.max(1, Math.round(total * fps))}>
          <Audio src={resolveSrc(music)} volume={(f) => musicVolume * duckGain(spans, f / fps) * musicFade(f / fps, total)} loop />
        </Loop>
      ) : null}

      {timeline.map((s, i) => {
        const template = (s.template ?? "classic") as SceneTemplate;
        const Layout = LAYOUTS[template];
        const tipNo = timeline.slice(0, i + 1).filter((x) => x.template === "list_tips").length;
        const from = Math.round(s.start * fps);
        const len = Math.max(1, Math.round(s.duration * fps));
        const next = timeline[i + 1]?.transition;
        const prev = timeline[i - 1];
        const prevActed = Boolean(prev && !prev.background?.footage && (prev.acting || boardLook) && prev.template !== "cast");
        // Lướt / zoom / quét: cảnh trước nằm dưới thêm vài khung để cảnh sau đè lên (không lộ nền đen).
        // Tiếng vẫn dừng đúng lúc cảnh hết (Sequence tiếng riêng), nên không cắt hay chồng lời.
        const tail = next && OVERLAP.has(next) ? TRANSITION_FRAMES : 0;
        return (
          <Sequence key={i} from={from} durationInFrames={len + tail} name={`${i + 1}. ${template}`}>
            {s.audio ? (
              <Sequence durationInFrames={len} layout="none">
                <Audio src={resolveSrc(s.audio)} />
              </Sequence>
            ) : null}
            <AbsoluteFill style={{ ...transitionStyle(i === 0 ? "cut" : s.transition, frame - from, TRANSITION_FRAMES), opacity: (transitionStyle(i === 0 ? "cut" : s.transition, frame - from, TRANSITION_FRAMES).opacity ?? 1) * (next === "fade" ? fadeOut(frame - from, len) : 1) }}>
            {s.background?.footage ? (
              <Background scene={s} accent={brand.accent} color={brand.color} setting={null} />
            ) : (s.acting || boardLook) && s.template !== "cast" ? (
              <ActingScene
                acting={s.acting ? (s.acting.emotion || !s.emotion ? s.acting : { ...s.acting, emotion: s.emotion }) : BOARD_FALLBACK}
                rig={rigFor(s.speaker, brand, friendProps)}
                caption={(s.acting ? "" : s.bullets?.[0] ? `${s.bullets[0]} · ` : "") + (shortLine(s) || productName)}
                duration={s.duration}
                productImage={s.asset === "product" ? s.image || productImage || null : null}
                words={s.words}
                imageSrc={resolveSrc}
                look={look}
                continuous={Boolean(continuous && prevActed)}
                pose={(s.pose as Pose | null | undefined) ?? undefined}
                customPose={Boolean(s.poseCustom)}
              />
            ) : (
              <div style={{ position: "absolute", inset: 0, filter: light ? "grayscale(1) contrast(1.08)" : look === "paint" ? "sepia(0.35) saturate(0.85)" : undefined }}>
                <Background scene={s} accent={brand.accent} color={brand.color} setting={backdrop} />
                <Layout scene={s} productName={productName} productImage={productImage ?? ""} price={price} brand={brand} ctaText={ctaText} words={s.words} friend={friendProps} tipNo={tipNo} cast={cast} />
              </div>
            )}
            {s.stickers?.length ? <Stickers items={s.stickers} /> : null}
            </AbsoluteFill>
          </Sequence>
        );
      })}
      {/* Sợi chỉ chung của cả video: vạch tiến độ màu nhấn chạy liền qua mọi cảnh */}
      {timeline.length > 1 ? (
        <div data-testid="thread" style={{ position: "absolute", top: 0, left: 0, height: 8 * u, width: `${Math.min(100, (t / Math.max(0.1, total)) * 100)}%`, backgroundColor: brand.accent, opacity: 0.9 }} />
      ) : null}
      {sfx
        ? sfxCues(timeline, look)
            .filter((c) => sfx[c.kind])
            .map((c, i) => (
              <Sequence key={`sfx-${i}`} from={Math.round(c.at * fps)} durationInFrames={Math.round(2 * fps)} name={`âm thanh: ${c.kind}`}>
                <Audio src={sfx[c.kind]} volume={c.volume} />
              </Sequence>
            ))
        : null}

      {!hasOwnTitle(currentTemplate) && !current?.acting && (
        <div
          data-testid="caption"
          style={{ position: "absolute", top: height * 0.06, width: "100%", textAlign: "center", color: "#fff", fontSize: 64 * u, fontWeight: 800, opacity: enter, padding: `0 ${60 * u}px` }}
        >
          {current?.caption || productName}
        </div>
      )}

      <div
        data-testid="karaoke"
        style={{
          position: "absolute",
          ...(fit ? { top: fit.top } : subPos === "top" ? { top: height * 0.2 } : subPos === "middle" ? { top: height * 0.45 } : { bottom: height * 0.11 }),
          width: "100%",
          padding: `0 ${70 * u}px`,
          textAlign: "center",
          fontSize: fit ? fit.size : subSize,
          ...(fit?.place === "band" ? { background: boardLook ? "rgba(255,255,255,0.92)" : "rgba(17,24,39,0.72)", paddingTop: 6 * u, paddingBottom: 6 * u } : {}),
          fontWeight: 900,
          lineHeight: 1.2,
          // Bảng trắng / trắng đen: chữ mực đậm trên nền sáng, không viền đen
          textShadow: boardLook ? "none" : subtitleShadow(sub?.outline ?? "thick", u),
          fontFamily: boardLook ? "'Segoe Print', 'Comic Sans MS', cursive" : undefined,
        }}
      >
        {speakerTag ? (
          <span data-testid="speaker-tag" style={{ color: speakerTag.show === false ? (boardLook ? "#374151" : "#E5E7EB") : speakerTag.color, display: "inline-block", marginRight: 18 * u, fontStyle: speakerTag.show === false ? "italic" : undefined }}>
            {speakerTag.name}:
          </span>
        ) : null}
        {lineWords.map((w, i) => (
          <span
            key={`${w.text}-${i}`}
            style={{ color: boardLook ? (i === wordIdx ? "#E63946" : i < wordIdx ? "#1F2937" : "rgba(31,41,55,0.45)") : i === wordIdx ? sub?.color || brand.color : i < wordIdx ? "#ffffff" : "rgba(255,255,255,0.75)", display: "inline-block", marginRight: 18 * u, transform: i === wordIdx ? "scale(1.12)" : "none" }}
          >
            {w.text}
          </span>
        ))}
      </div>

      {showCta ? (
        <div style={{ position: "absolute", bottom: height * 0.045 + 40 * u, left: width * 0.13, right: width * 0.13, padding: `${22 * u}px 0`, borderRadius: 999, background: brand.color, color: "#111", textAlign: "center", fontSize: 44 * u, fontWeight: 800 }}>
          {ctaText}
        </div>
      ) : null}

      {disclosure ? (
        <div data-testid="disclosure" style={{ position: "absolute", bottom: height * 0.022, width: "100%", textAlign: "center", color: "rgba(255,255,255,0.72)", fontSize: 26 * u }}>
          {disclosure}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

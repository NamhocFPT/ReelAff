/**
 * API client. Mọi trang chỉ gọi qua đây — không fetch trực tiếp trong component.
 * Gọi đường dẫn tương đối /api/* (Next chuyển tiếp sang backend), cookie phiên tự đi kèm.
 */
import type { ReviewNhanhProps } from "@video/templates/ReviewNhanh/schema";

import { ApiError } from "./api-error";
import { startTask } from "./tasks";
import type { Brief, ChannelReport, KeywordReport, NicheChannel, OutlierVideo, ResearchHistoryItem, ResearchMeta, ResearchOptions, ResearchVideo, ScriptScoreResult, VideoInsight, ImageGenOptions, ImageGenResult, ImageKind, TikTokPack, TrendOptions, TrendQuery, TrendResult, StudioAction, StudioBoard, StudioBulkResult, McpState, AssetLibraryData, AiUsage, Acting, BrandDna, BrandDnaState, DnaAnalysis, AiCommandResult, EditOp, EditorPresets, TimedWord, VariationResult, VideoVersionItem, AutopilotConfig, AutopilotData, AutopilotDigest, PlanItem, ActingCatalog, AiChoice, AiSettings, Aspect, AutoBatch, AutoInput, AutoRun, BatchInput, BrandKit, ChannelProfile, Character, CharacterInput, CharacterLibrary, CheckResponse, CheckResult, ContentLength, ContentSection, DashboardData, FreeformOptions, Idea, IdeasResult, IdeaStatus, Integration, MainContent, ManualProductInput, Offer, OfferPage, OfferSort, Onboarding, PostDraft, Product, Provider, QueueData, QueueItem, Reference, ReferenceApply, ReferenceLinkResult, ReportSummary, SaveResult, SceneEdit, ScriptsResult, Series, SeriesDetail, SeriesInput, SettingId, StockItem, StockProvider, Storyboard, User, Video, Workflow, RemixStyle, Preset, Look, AiCallEstimate, VoiceCatalog, VoicePreview, MusicLibrary, MusicListId, MusicMix, MusicTrack, RulesVerdict, StepEstimate, Story, StoryInput, StoryLine, StoryOutline, StorySummary } from "./types";

export { ApiError } from "./api-error";

const FIELD_LABELS: Record<string, string> = {
  email: "Email",
  password: "Mật khẩu",
  new_password: "Mật khẩu mới",
  name: "Tên",
  public_id: "ID",
  secret: "Khoá bí mật",
  force: "Tuỳ chọn",
};

/** Đọc thông báo lỗi từ FastAPI: chuỗi, {code, message} hoặc danh sách lỗi 422. */
export function parseError(status: number, body: unknown): ApiError {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return new ApiError(detail, status);
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    const d = detail as { message?: string; code?: string };
    return new ApiError(d.message ?? "Có lỗi xảy ra", status, d.code);
  }
  if (Array.isArray(detail) && detail.length) {
    const first = detail[0] as { loc?: string[]; msg?: string; type?: string };
    const field = first.loc?.[first.loc.length - 1] ?? "";
    let msg = (first.msg ?? "").replace(/^Value error, /, "");
    if (first.type?.includes("email") || (field === "email" && /email/i.test(msg))) {
      msg = "Email không hợp lệ";
    } else if (first.type === "string_too_short" || first.type === "missing") {
      msg = `${FIELD_LABELS[field] ?? field} chưa hợp lệ hoặc quá ngắn`;
    }
    return new ApiError(msg || "Dữ liệu không hợp lệ", status);
  }
  if (status === 502 || status === 503 || status === 504)
    return new ApiError("Không gọi được máy chủ (backend cổng 8000 chưa chạy, hoặc trả lời quá lâu). Thử lại sau ít giây.", status);
  if (status >= 500) return new ApiError("Máy chủ gặp lỗi khi xử lý yêu cầu này. Thử lại; nếu vẫn lỗi, xem log backend.", status);
  return new ApiError(`Lỗi ${status}`, status);
}

/** Gửi form có file (multipart). Không đặt Content-Type để trình duyệt tự thêm boundary. */
async function requestForm<T>(path: string, form: FormData): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", credentials: "same-origin", cache: "no-store", body: form });
  } catch {
    throw new ApiError("Không kết nối được máy chủ. Kiểm tra backend (cổng 8000) đã chạy chưa.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) onUnauthorized();
    throw parseError(res.status, data);
  }
  return data as T;
}

let onUnauthorized: () => void = () => {
  if (typeof window !== "undefined" && !["/login", "/register"].includes(window.location.pathname)) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    // Ngoài cây React (không có router) nên điều hướng cứng; cũng xoá sạch state cũ.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?expired=1&next=${next}`);
  }
};

/** Cho phép test thay hành vi khi phiên hết hạn. */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

async function request<T>(method: string, path: string, body?: unknown, skipAuthRedirect = false): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Không kết nối được máy chủ. Kiểm tra backend (cổng 8000) đã chạy chưa.", 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !skipAuthRedirect) onUnauthorized();
    throw parseError(res.status, data);
  }
  return data as T;
}

const qs = (params: Record<string, string | number | boolean | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const api = {
  // Tài khoản
  me: () => request<User>("GET", "/api/auth/me", undefined, true),
  login: (email: string, password: string) =>
    request<User>("POST", "/api/auth/login", { email, password }, true),
  register: (email: string, name: string, password: string) =>
    request<User>("POST", "/api/auth/register", { email, name, password }, true),
  logout: () => request<void>("POST", "/api/auth/logout", undefined, true),
  updateProfile: (name: string) => request<User>("PATCH", "/api/account/profile", { name }),
  changePassword: (current_password: string, new_password: string) =>
    request<void>("POST", "/api/account/password", { current_password, new_password }),

  // Kết nối
  integrations: () => request<Integration[]>("GET", "/api/integrations"),
  /** Backend kiểm tra khoá trước; sai thì không lưu (saved=false) trừ khi force=true. */
  saveIntegration: (provider: Provider, public_id: string, secret: string, force = false) =>
    request<SaveResult>("PUT", `/api/integrations/${provider}`, { public_id, secret, force }),
  /** Thử khoá mà không lưu. */
  testIntegration: (provider: Provider, public_id: string, secret: string) =>
    request<CheckResult>("POST", `/api/integrations/${provider}/test`, { public_id, secret }),
  deleteIntegration: (provider: Provider) => request<void>("DELETE", `/api/integrations/${provider}`),
  checkIntegration: (provider: Provider) =>
    request<CheckResponse>("POST", `/api/integrations/${provider}/check`),

  // Sản phẩm Shopee
  searchOffers: (p: { keyword?: string; sort?: OfferSort; top?: boolean; page?: number }) =>
    request<OfferPage>("GET", `/api/shopee/offers${qs({ ...p, limit: 20 })}`),
  products: () => request<Product[]>("GET", "/api/products"),
  saveProduct: (o: Offer) =>
    request<Product>("POST", "/api/products", {
      item_id: o.item_id,
      name: o.name,
      price: o.price,
      commission_rate: o.commission_rate,
      commission: o.commission,
      sales: o.sales,
      rating: o.rating,
      shop_name: o.shop_name,
      image_url: o.image_url,
      product_link: o.product_link,
      offer_link: o.offer_link,
    }),
  deleteProduct: (id: number) => request<void>("DELETE", `/api/products/${id}`),
  createManualProduct: (b: ManualProductInput) => request<Product>("POST", "/api/products/manual", b),
  updateProduct: (id: number, b: Partial<ManualProductInput>) => request<Product>("PATCH", `/api/products/${id}`, b),
  uploadProductImages: (id: number, files: File[]) => {
    const form = new FormData();
    for (const f of files) form.append("files", f);
    return requestForm<{ product: Product; errors: string[] }>(`/api/products/${id}/images`, form);
  },
  deleteProductImage: (id: number, name: string) =>
    request<Product>("DELETE", `/api/products/${id}/images/${encodeURIComponent(name)}`),
  createShortLink: (id: number, sub: { reel?: string; template?: string; hook?: string; voice?: string }) =>
    request<Product>("POST", `/api/products/${id}/short-link`, sub),

  // Nội dung
  voices: () => request<string[]>("GET", "/api/voices"),
  ideas: (f: { product_id?: number; status?: IdeaStatus; kind?: "product" | "free" } = {}) =>
    request<Idea[]>("GET", `/api/ideas${qs(f)}`),
  generateIdeas: (productId: number, count = 5) =>
    startTask<IdeasResult>({ label: "Vẹt lên ý tưởng", path: `/api/products/${productId}/ideas`, body: { count } }),
  setIdeaStatus: (id: number, status: IdeaStatus) => request<Idea>("PATCH", `/api/ideas/${id}`, { status }),
  ideaScripts: (id: number, useFriend = false) =>
    startTask<ScriptsResult>({ label: "Viết kịch bản từ ý tưởng", path: `/api/ideas/${id}/scripts`, body: { use_friend: useFriend } }),
  // Nội dung tự do (không cần sản phẩm)
  freeformOptions: () => request<FreeformOptions>("GET", "/api/freeform/options"),
  generateTopicIdeas: (topic: string, useFriend = false, count = 5) =>
    startTask<IdeasResult>({ label: "Lên ý tưởng theo chủ đề", path: "/api/topics/ideas", body: { topic, count, use_friend: useFriend } }),
  suggestTopicScripts: (topic: string, pillar: string, useFriend = false) =>
    startTask<ScriptsResult>({ label: "Gợi ý kịch bản", path: "/api/topics/script-suggestions", body: { topic, pillar, use_friend: useFriend } }),
  suggestScripts: (productId: number, pillar: string) =>
    startTask<ScriptsResult>({ label: "Gợi ý kịch bản", path: `/api/products/${productId}/script-suggestions`, body: { pillar } }),
  references: () => request<Reference[]>("GET", "/api/references"),
  deleteReference: (id: number) => request<void>("DELETE", `/api/references/${id}`),
  referenceFromLink: (url: string, transcript = "") => startTask<ReferenceLinkResult>({ label: "Phân tích video mẫu", path: "/api/references/link", body: { url, transcript } }),
  referenceFromTranscript: (transcript: string, title = "", source_url = "") =>
    startTask<Reference>({ label: "Phân tích lời thoại mẫu", path: "/api/references/transcript", body: { transcript, title, source_url } }),
  referenceFromUpload: (file: File, transcript = "", ownFootage = false) => {
    const form = new FormData();
    form.append("file", file);
    if (transcript.trim()) form.append("transcript", transcript);
    if (ownFootage) form.append("own_footage", "true");
    return requestForm<Reference>("/api/references/upload", form);
  },
  referenceFromVideo: (videoId: number) => startTask<Reference>({ label: "Phân tích video của tôi", path: `/api/references/own/${videoId}` }),
  applyReference: (id: number, b: { mode: "structure" | "remix"; product_id?: number; topic?: string; style?: RemixStyle; prev?: string[]; regen?: number[] }) =>
    startTask<ReferenceApply>({ label: b.regen?.length ? "Viết lại vài câu" : b.mode === "remix" ? "Xoay mới nội dung" : "Viết theo cấu trúc mẫu", path: `/api/references/${id}/apply`, body: b }),
  footageVideo: (id: number, b: { narration: string[]; title?: string; caption?: string }) => request<Storyboard>("POST", `/api/references/${id}/footage-video`, b),
  writeMain: (b: { product_id?: number; topic?: string; idea_id?: number; notes?: string; length: ContentLength }) =>
    startTask<MainContent>({ label: "Viết nội dung chính", path: "/api/writer/main", body: b }),
  rewriteMain: (b: {
    product_id?: number;
    topic?: string;
    notes?: string;
    length: ContentLength;
    content: MainContent;
    section: ContentSection;
    index?: number;
    variant?: number;
  }) => startTask<MainContent>({ label: "Viết lại một phần", path: "/api/writer/rewrite", body: b }),
  postDraft: (videoId: number) => request<PostDraft>("GET", `/api/videos/${videoId}/post-draft`),
  videos: () => request<Video[]>("GET", "/api/videos"),
  approveVideo: (id: number, note?: string) => request<Video>("POST", `/api/videos/${id}/approve`, { note }),
  rejectVideo: (id: number, note?: string) => request<Video>("POST", `/api/videos/${id}/reject`, { note }),
  // Kho video + hàng đợi đăng + tiến trình
  workflow: (id: number) => request<Workflow>("GET", `/api/videos/${id}/workflow`),
  onboarding: () => request<Onboarding>("GET", "/api/onboarding"),
  duplicateVideo: (id: number) => request<Video>("POST", `/api/videos/${id}/duplicate`),
  archiveVideo: (id: number) => request<Video>("POST", `/api/videos/${id}/archive`),
  unarchiveVideo: (id: number) => request<Video>("POST", `/api/videos/${id}/unarchive`),
  deleteVideo: (id: number) => request<void>("DELETE", `/api/videos/${id}`),
  bulkDeleteVideos: (ids: number[]) =>
    request<{ deleted: number[]; failed: { id: number; reason: string }[] }>("POST", "/api/videos/bulk-delete", { ids }),
  queue: () => request<QueueData>("GET", "/api/queue"),
  queueSettings: (b: { paused?: boolean; posts_per_day?: number; min_gap_hours?: number }) =>
    request<{ paused: boolean; posts_per_day: number; min_gap_hours: number }>("PUT", "/api/queue/settings", b),
  editPost: (id: number, caption: string | null) => request<QueueItem>("PATCH", `/api/videos/${id}/post`, { caption }),
  scheduleVideo: (id: number, scheduledAt: string) =>
    request<QueueItem>("POST", `/api/videos/${id}/schedule`, { scheduled_at: scheduledAt }),
  unscheduleVideo: (id: number) => request<QueueItem>("POST", `/api/videos/${id}/unschedule`),
  publishNow: (id: number) => request<QueueItem>("POST", `/api/videos/${id}/publish-now`),

  // Phân cảnh
  createVideo: (b: {
    product_id?: number | null;
    topic?: string;
    setting?: SettingId;
    use_friend?: boolean;
    friend_voice?: string;
    script: string;
    voice?: string;
    aspect?: Aspect;
    title?: string;
    idea_id?: number;
    caption?: string;
    preset?: Preset;
    host_id?: number | null;
    series_id?: number | null;
    reference_id?: number;
    preserve_beats?: boolean;
    speech_rate?: number;
  }) =>
    request<Storyboard>("POST", "/api/videos", b),
  getBrief: () => request<Brief>("GET", "/api/brief"),
  briefSuggestions: () => request<{ video_id: number; title: string; why: string; brief: Pick<Brief, "source" | "product" | "topic" | "style" | "host" | "series"> & { source: "product" | "topic" } }[]>("GET", "/api/brief/suggestions"),
  saveBrief: (b: Brief) => request<Brief>("PUT", "/api/brief", b),
  reference: (id: number) => request<Reference>("GET", `/api/references/${id}`),
  voiceCatalog: () => request<VoiceCatalog>("GET", "/api/voices/catalog"),
  voicePreview: (voice: string, text = "", videoId?: number) =>
    request<VoicePreview>("POST", "/api/voices/preview", { voice, text, video_id: videoId ?? null }),
  voiceFavorite: (voice: string, favorite: boolean) => request<{ favorites: string[] }>("PUT", "/api/voices/favorite", { voice, favorite }),
  voiceDefault: (voice: string) => request<{ default: string }>("PUT", "/api/voices/default", { voice }),
  voiceReread: (videoId: number, voice: string) =>
    request<{ scenes: number; total?: number }>("GET", `/api/voices/reread/${videoId}?voice=${encodeURIComponent(voice)}`),
  referenceEstimate: (id: number, count = 1) => request<AiCallEstimate>("GET", `/api/references/${id}/estimate?count=${count}`),
  storyboard: (id: number) => request<Storyboard>("GET", `/api/videos/${id}/storyboard`),
  updateVideo: (
    id: number,
    b: {
      voice?: string;
      aspect?: Aspect;
      setting?: SettingId;
      host_id?: number;
      look?: Look;
      sfx?: boolean;
      speech_rate?: number;
      use_friend?: boolean;
      friend_voice?: string;
      product_id?: number;
      detach_product?: boolean;
    },
  ) =>
    request<Storyboard>("PATCH", `/api/videos/${id}`, b),
  resplit: (id: number, script: string) => startTask<Storyboard>({ label: "Chia lại cảnh", path: `/api/videos/${id}/resplit`, body: { script } }),
  updateScene: (id: number, b: SceneEdit) => request<Storyboard>("PATCH", `/api/scenes/${id}`, b),
  actingCatalog: () => request<ActingCatalog>("GET", "/api/acting/catalog"),
  suggestActing: (sceneId: number) => request<Acting>("POST", `/api/scenes/${sceneId}/acting/suggest`),

  // Bộ nhận diện (linh vật vẹt)
  brand: () => request<BrandKit>("GET", "/api/brand"),
  saveBrand: (b: BrandKit) =>
    request<BrandKit>("PUT", "/api/brand", {
      mascot_name: b.mascot_name,
      color: b.color,
      accent: b.accent,
      show_mascot: b.show_mascot,
    }),

  // Hồ sơ kênh (Fanpage)
  channel: () => request<ChannelProfile>("GET", "/api/brand/channel"),
  saveChannel: (c: ChannelProfile) =>
    request<ChannelProfile>("PUT", "/api/brand/channel", {
      page_name: c.page_name,
      mascot_name: c.mascot_name,
      tone: c.tone,
      audience: c.audience,
      opening: c.opening,
      closing: c.closing,
      avoid_words: c.avoid_words,
      pillars: c.pillars,
      default_voice: c.default_voice,
      target_seconds: c.target_seconds,
      friend_name: c.friend_name,
      friend_color: c.friend_color,
    }),

  // Cảnh nền Pexels / Pixabay
  stockProviders: () => request<{ provider: StockProvider; connected: boolean }[]>("GET", "/api/stock/providers"),
  stockKeywords: (sceneId: number) =>
    request<{ keywords: string[]; source: "claude" | "rules" }>("GET", `/api/scenes/${sceneId}/stock-keywords`),
  stockSearch: (provider: StockProvider, q: string, kind: "video" | "image", page = 1) =>
    request<{ items: StockItem[]; page: number }>(
      "GET",
      `/api/stock/search?${new URLSearchParams({ provider, q, kind, page: String(page) })}`,
    ),
  pickBackground: (sceneId: number, item: Pick<StockItem, "provider" | "id" | "kind">, query = "") =>
    request<Storyboard>("POST", `/api/scenes/${sceneId}/background`, {
      provider: item.provider,
      item_id: item.id,
      kind: item.kind,
      query,
    }),
  autoBackgrounds: (videoId: number, replace = false) =>
    startTask<Storyboard & { auto_background: { picked: number; skipped: number; note: string } }>({ label: "Tự chọn cảnh nền", path: `/api/videos/${videoId}/auto-backgrounds`, body: { provider: "auto", replace } }),
  clearBackground: (sceneId: number) => request<Storyboard>("DELETE", `/api/scenes/${sceneId}/background`),
  applyStyle: (videoId: number) =>
    request<{ changed: { host: boolean; acting: number; backgrounds: number }; storyboard: Storyboard }>("POST", `/api/videos/${videoId}/apply-style`).then((r) => r.storyboard),
  addScene: (videoId: number, afterId?: number) =>
    request<Storyboard>("POST", `/api/videos/${videoId}/scenes`, { after_id: afterId }),
  deleteScene: (id: number) => request<Storyboard>("DELETE", `/api/scenes/${id}`),
  reorderScenes: (videoId: number, scene_ids: number[]) =>
    request<Storyboard>("POST", `/api/videos/${videoId}/reorder`, { scene_ids }),
  duplicateScene: (id: number) => request<Storyboard>("POST", `/api/scenes/${id}/duplicate`),
  editorProps: (videoId: number) => request<ReviewNhanhProps>("GET", `/api/videos/${videoId}/editor-props`),
  uploadMusic: (videoId: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return requestForm<Storyboard>(`/api/videos/${videoId}/music`, form);
  },
  setMusicVolume: (videoId: number, volume: number) => request<Storyboard>("PATCH", `/api/videos/${videoId}/music`, { volume }),
  deleteMusic: (videoId: number) => request<Storyboard>("DELETE", `/api/videos/${videoId}/music`),
  musicLibrary: () => request<MusicLibrary>("GET", "/api/music"),
  musicPref: (trackId: number, pref: { favorite?: boolean; banned?: boolean }) => request<MusicTrack>("PUT", `/api/music/${trackId}/pref`, pref),
  musicSettings: (auto_music: boolean) => request<{ auto_music: boolean }>("PUT", "/api/music/settings", { auto_music }),
  musicMix: (trackId: number, voice: string, volume?: number) =>
    request<MusicMix>("POST", `/api/music/${trackId}/mix-preview`, { voice, ...(volume != null ? { volume } : {}) }),
  useMusicTrack: (videoId: number, trackId: number | null) => request<Storyboard>("POST", `/api/videos/${videoId}/music-track`, { track_id: trackId }),
  createMusicList: (name: string, track_ids: number[]) => request<{ id: number; name: string; track_ids: number[] }>("POST", "/api/music/lists", { name, track_ids }),
  updateMusicList: (id: number, name: string, track_ids: number[]) =>
    request<{ id: number; name: string; track_ids: number[] }>("PUT", `/api/music/lists/${id}`, { name, track_ids }),
  deleteMusicList: (id: number) => request<void>("DELETE", `/api/music/lists/${id}`),
  uploadMusicTrack: (file: File, meta: { title: string; list_id: MusicListId; rights: boolean; artist?: string; source_url?: string }) => {
    const form = new FormData();
    form.append("file", file);
    form.append("title", meta.title);
    form.append("list_id", meta.list_id);
    form.append("rights", String(meta.rights));
    if (meta.artist) form.append("artist", meta.artist);
    if (meta.source_url) form.append("source_url", meta.source_url);
    return requestForm<MusicTrack>("/api/music/upload", form);
  },
  rebuild: (videoId: number) => request<Storyboard>("POST", `/api/videos/${videoId}/rebuild`),
  splitScene: (id: number) => request<Storyboard>("POST", `/api/scenes/${id}/split`),
  mergeNext: (id: number) => request<Storyboard>("POST", `/api/scenes/${id}/merge-next`),
  approveAll: (videoId: number) => request<Storyboard>("POST", `/api/videos/${videoId}/approve-all`),
  generate: (videoId: number) => request<Storyboard>("POST", `/api/videos/${videoId}/generate`),
  retryScene: (id: number) => request<Storyboard>("POST", `/api/scenes/${id}/retry`),
  regenerateScene: (id: number) => request<Storyboard>("POST", `/api/scenes/${id}/regenerate`),
  assemble: (videoId: number) => request<Storyboard>("POST", `/api/videos/${videoId}/assemble`),

  // Thư viện nhân vật + chuỗi video
  characters: () => request<CharacterLibrary>("GET", "/api/characters"),
  createCharacter: (c: CharacterInput) => request<Character>("POST", "/api/characters", c),
  updateCharacter: (id: number, c: CharacterInput) => request<Character>("PUT", `/api/characters/${id}`, c),
  setHost: (id: number) => request<{ characters: Character[] }>("POST", `/api/characters/${id}/host`),
  archiveCharacter: (id: number) => request<{ characters: Character[] }>("DELETE", `/api/characters/${id}`),
  series: () => request<Series[]>("GET", "/api/series"),
  stories: () => request<StorySummary[]>("GET", "/api/stories"),
  story: (id: number) => request<Story>("GET", `/api/stories/${id}`),
  createStory: (body: StoryInput) => request<Story>("POST", "/api/stories", body),
  updateStory: (id: number, body: StoryInput) => request<Story>("PUT", `/api/stories/${id}`, body),
  storyEstimate: (id: number, step: "outline" | "episode") =>
    request<StepEstimate>("GET", `/api/stories/${id}/estimate?step=${step}`),
  writeOutline: (id: number) => request<Story>("POST", `/api/stories/${id}/outline`),
  saveOutline: (id: number, outline: StoryOutline) => request<Story>("PUT", `/api/stories/${id}/outline`, outline),
  approveOutline: (id: number) => request<Story>("POST", `/api/stories/${id}/outline/approve`),
  writeEpisode: (id: number, n: number) => request<Story>("POST", `/api/stories/${id}/episodes/${n}/write`),
  saveEpisode: (id: number, n: number, lines: StoryLine[], caption: string) =>
    request<Story>("PUT", `/api/stories/${id}/episodes/${n}`, { lines, caption }),
  acceptEpisode: (id: number, n: number) => request<Story>("POST", `/api/stories/${id}/episodes/${n}/accept`),
  approveEpisode: (id: number, n: number) => request<Story>("POST", `/api/stories/${id}/episodes/${n}/approve`),
  unapproveEpisode: (id: number, n: number) => request<Story>("POST", `/api/stories/${id}/episodes/${n}/unapprove`),
  episodeVideo: (id: number, n: number) => request<Story>("POST", `/api/stories/${id}/episodes/${n}/video`),
  createSeries: (s: SeriesInput) => request<Series>("POST", "/api/series", s),
  updateSeries: (id: number, s: SeriesInput) => request<Series>("PUT", `/api/series/${id}`, s),
  seriesDetail: (id: number) => request<SeriesDetail>("GET", `/api/series/${id}`),
  archiveSeries: (id: number) => request<void>("DELETE", `/api/series/${id}`),

  // Nhà cung cấp AI
  aiSettings: () => request<AiSettings>("GET", "/api/ai/settings"),
  saveAiSettings: (provider: AiChoice) => request<AiSettings>("PUT", "/api/ai/settings", { provider }),

  // Tự động tạo video
  autoRuns: () => request<AutoRun[]>("GET", "/api/auto/runs"),
  autoRun: (id: number) => request<AutoRun>("GET", `/api/auto/runs/${id}`),
  startAuto: (body: AutoInput) => request<AutoRun>("POST", "/api/auto/runs", body),
  cancelAuto: (id: number) => request<AutoRun>("POST", `/api/auto/runs/${id}/cancel`),
  resumeAuto: (id: number) => request<AutoRun>("POST", `/api/auto/runs/${id}/resume`),
  acceptScript: (id: number) => request<AutoRun>("POST", `/api/auto/runs/${id}/accept-script`),
  fixScript: (id: number, lines: string[]) =>
    request<AutoRun>("PUT", `/api/auto/runs/${id}/script`, { lines }),
  scriptCheck: (videoId: number) => request<RulesVerdict>("GET", `/api/videos/${videoId}/script-check`),
  autoBatches: () => request<AutoBatch[]>("GET", "/api/auto/batches"),
  startBatch: (body: BatchInput) => request<AutoBatch>("POST", "/api/auto/batches", body),
  cancelBatch: (id: string) => request<AutoBatch>("POST", `/api/auto/batches/${id}/cancel`),
  approveBatch: (id: string, schedule: boolean) => request<AutoBatch>("POST", `/api/auto/batches/${id}/approve`, { schedule }),

  generateCharacter: (description: string) => request<{ draft: CharacterInput; source: string }>("POST", "/api/characters/generate", { description }),

  assets: (p: { kind?: string; q?: string }) => request<AssetLibraryData>("GET", `/api/assets?${new URLSearchParams(p as Record<string, string>)}`),
  saveAssetMeta: (kind: string, ref: string, b: { tags: string[]; favorite: boolean }) =>
    request<{ tags: string[]; favorite: boolean }>("PUT", `/api/assets/${kind}/${encodeURIComponent(ref)}`, b),
  useStockAsset: (assetId: number, sceneId: number) => request<{ ok: boolean }>("POST", `/api/assets/stock/${assetId}/use`, { scene_id: sceneId }),
  useMusicAsset: (sourceVideoId: number, videoId: number) => request<{ ok: boolean }>("POST", `/api/assets/music/${sourceVideoId}/use`, { video_id: videoId }),
  imageOptions: () => request<ImageGenOptions>("GET", "/api/images/options"),
  generateImage: (kind: ImageKind, description: string) => request<ImageGenResult>("POST", "/api/images/generate", { kind, description }),
  tiktokPack: (videoId: number) => request<TikTokPack>("GET", `/api/videos/${videoId}/tiktok`),
  trendOptions: () => request<TrendOptions>("GET", "/api/trends/youtube/options"),
  trends: (t: TrendQuery) => {
    const p = new URLSearchParams({ mode: t.mode, q: t.q ?? "", category: t.category ?? "", days: String(t.days ?? 7), shorts: String(t.shorts ?? true), refresh: String(!!t.refresh) });
    return request<TrendResult>("GET", `/api/trends/youtube?${p}`);
  },
  researchOptions: () => request<ResearchOptions>("GET", "/api/research/options"),
  researchVideos: (q: string, days: number, shorts: boolean, sort: string, refresh = false) =>
    request<{ items: ResearchVideo[]; total_results: number } & ResearchMeta>("GET", `/api/research/videos${qs({ q, days, shorts, sort, refresh })}`),
  researchNiche: (q: string, days: number, shorts: boolean, min_subs: number, max_subs: number, refresh = false) =>
    request<{ keyword: string; videos: OutlierVideo[]; channels: NicheChannel[] } & ResearchMeta>("GET", `/api/research/niche${qs({ q, days, shorts, min_subs, max_subs, refresh })}`),
  researchChannel: (ref: string, refresh = false) => request<ChannelReport & ResearchMeta>("GET", `/api/research/channel${qs({ ref, refresh })}`),
  researchCompare: (refs: string[], refresh = false) => request<{ channels: ChannelReport[] } & ResearchMeta>("GET", `/api/research/compare${qs({ refs: refs.join(","), refresh })}`),
  researchKeyword: (q: string, days: number, shorts: boolean, refresh = false) => request<KeywordReport & ResearchMeta>("GET", `/api/research/keyword${qs({ q, days, shorts, refresh })}`),
  researchVideo: (ref: string, refresh = false) => request<VideoInsight & ResearchMeta>("GET", `/api/research/video${qs({ ref, refresh })}`),
  scoreScript: (b: { script?: string; title?: string; reference_id?: number }) => request<ScriptScoreResult>("POST", "/api/research/score", b),
  researchIdeas: (topics: string[], source = "") => request<{ added: string[]; skipped: number }>("POST", "/api/research/ideas", { topics, source }),
  researchHistory: (kind = "") => request<ResearchHistoryItem[]>("GET", `/api/research/history${qs({ kind })}`),
  researchItem: (id: number) => request<ResearchHistoryItem>("GET", `/api/research/history/${id}`),
  deleteResearchItem: (id: number) => request<void>("DELETE", `/api/research/history/${id}`),
  studio: () => request<StudioBoard>("GET", "/api/studio"),
  studioBulk: (action: StudioAction, ids: number[], note?: string) => request<StudioBulkResult>("POST", "/api/studio/bulk", { action, ids, note }),
  mcpState: () => request<McpState>("GET", "/api/claude-desktop"),
  createMcpToken: (name: string) => request<McpState>("POST", "/api/claude-desktop/tokens", { name }),
  revokeMcpToken: (id: number) => request<McpState>("DELETE", `/api/claude-desktop/tokens/${id}`),
  aiUsage: () => request<AiUsage>("GET", "/api/ai/usage"),
  saveAiBudget: (b: { monthly_vnd: number; warn_percent: number; hard_stop: boolean }) => request<AiUsage>("PUT", "/api/ai/budget", b),

  // Brand DNA
  brandDna: () => request<BrandDnaState>("GET", "/api/brand/dna"),
  saveDna: (dna: BrandDna, note: string, source: "manual" | "analysis") => request<BrandDnaState>("PUT", "/api/brand/dna", { dna, note, source }),
  activateDna: (id: number) => request<BrandDnaState>("POST", `/api/brand/dna/versions/${id}/activate`),
  dnaOff: () => request<BrandDnaState>("POST", "/api/brand/dna/off"),
  analyzeDna: (posts: string) => request<DnaAnalysis>("POST", "/api/brand/dna/analyze", { posts }),

  // Trình chỉnh sửa nâng cao
  editorPresets: () => request<EditorPresets>("GET", "/api/editor/presets"),
  applyPreset: (videoId: number, preset: string) => request<Storyboard>("POST", `/api/videos/${videoId}/preset`, { preset }),
  editWords: (sceneId: number, words: TimedWord[]) => request<Storyboard>("PUT", `/api/scenes/${sceneId}/words`, { words }),
  cutScene: (sceneId: number, start: number, end: number) => request<Storyboard>("POST", `/api/scenes/${sceneId}/cut`, { start, end }),
  aiCommand: (videoId: number, prompt: string, dry_run = false) =>
    request<AiCommandResult>("POST", `/api/videos/${videoId}/ai-command`, { prompt, dry_run }),
  applyEdits: (videoId: number, edits: EditOp[]) => request<Storyboard>("POST", `/api/videos/${videoId}/apply-edits`, { edits }),
  variations: (sceneId: number, kind: "text" | "acting" | "transition") =>
    request<VariationResult>("POST", `/api/scenes/${sceneId}/variations`, { kind }),
  versions: (videoId: number) => request<VideoVersionItem[]>("GET", `/api/videos/${videoId}/versions`),
  saveVersion: (videoId: number, label: string, after_id?: number) =>
    request<VideoVersionItem>("POST", `/api/videos/${videoId}/versions`, { label, after_id: after_id ?? null }),
  restoreVersion: (videoId: number, versionId: number) =>
    request<Storyboard>("POST", `/api/videos/${videoId}/versions/${versionId}/restore`),

  // Lái tự động
  autopilot: () => request<AutopilotData>("GET", "/api/autopilot"),
  saveAutopilot: (c: Omit<AutopilotConfig, "paused" | "last_run_at" | "last_note">) =>
    request<AutopilotConfig>("PUT", "/api/autopilot", c),
  pauseAutopilot: (paused: boolean) => request<AutopilotConfig>("POST", "/api/autopilot/pause", { paused }),
  runAutopilot: () =>
    request<{ planned: number; created: number; scheduled: number }>("POST", "/api/autopilot/run"),
  planAutopilot: () => request<{ planned: number }>("POST", "/api/autopilot/plan"),
  editPlanItem: (id: number, b: { product_id?: number | null; topic?: string }) =>
    request<PlanItem>("PATCH", `/api/autopilot/items/${id}`, b),
  skipPlanItem: (id: number) => request<PlanItem>("POST", `/api/autopilot/items/${id}/skip`),
  autopilotDigest: () => request<AutopilotDigest>("GET", "/api/autopilot/digest"),

  // Báo cáo
  dashboard: () => request<DashboardData>("GET", "/api/dashboard"),
  reportSummary: (days = 30) => request<ReportSummary>("GET", `/api/reports/summary${qs({ days })}`),
  syncReport: (days: number) =>
    request<{ conversions: number; items: number }>("POST", "/api/reports/sync", { days }),
  syncValidated: (validation_id: number) =>
    request<{ conversions: number; items: number }>("POST", "/api/reports/sync-validated", { validation_id }),
};

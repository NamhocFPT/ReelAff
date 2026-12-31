// Kiểu dữ liệu khớp JSON backend FastAPI (snake_case).

export type VideoStatus =
  | "draft"
  | "rendering"
  | "pending_review"
  | "approved"
  | "rejected"
  | "scheduled"
  | "published"
  | "failed";

export interface User {
  id: number;
  email: string;
  name: string;
  created_at: string;
}

export type CoreProvider = "facebook" | "shopee";
/** Kho cảnh nền miễn phí: chỉ cần API key (không có ID). */
export type StockProvider = "pexels" | "pixabay";
/** Claude (Anthropic): khoá để Vẹt lên ý tưởng / viết kịch bản. */
export type AiProvider = "anthropic" | "gemini";
/** Nguồn xu hướng qua API chính thức (chỉ đọc). */
export type TrendProvider = "youtube";
export type Provider = CoreProvider | StockProvider | AiProvider | TrendProvider;

export interface TrendVideo {
  video_id: string;
  title: string;
  channel: string;
  published_at: string;
  views: number;
  likes: number;
  comments: number;
  duration_s: number;
  views_per_hour: number;
  thumb_url: string;
  url: string;
  is_short: boolean;
}

export type ImageKind = "background" | "cover" | "character";

export interface ImageGenOptions {
  connected: boolean;
  kinds: { id: ImageKind; label: string; aspect: string }[];
  model: string;
  vnd_per_image: number;
  budget: { spent_vnd: number; cap_vnd: number; hard_stop: boolean; over: boolean; warning: boolean };
}

export interface ImageGenResult {
  asset: { id: number; kind: ImageKind; title: string; url: string; width: number; height: number };
  vnd: number;
  budget: ImageGenOptions["budget"];
}

export interface TikTokPack {
  video_id: number;
  title: string;
  download_url: string;
  file_name: string;
  caption: string;
  hashtags: string[];
  affiliate: boolean;
  ai_images: boolean;
  ai_label: boolean;
  checklist: string[];
  note: string;
  /** Bộ đăng bài */
  post_title?: string;
  description?: string;
  pinned_comment?: string;
  cover_url?: string;
  cover_title?: string;
}

export interface TrendResult {
  items: TrendVideo[];
  cached: boolean;
  fetched_at: string;
  units_used: number;
  units_today: number;
  daily_quota: number;
}

export interface TrendOptions {
  connected: boolean;
  categories: { id: string; label: string }[];
  units_today: number;
  daily_quota: number;
  cost: { popular: number; search: number };
  cache_hours: number;
}

export interface TrendQuery {
  mode: "popular" | "search";
  q?: string;
  category?: string;
  days?: number;
  shorts?: boolean;
  refresh?: boolean;
}

export type CheckStatus = "ok" | "warning" | "error";

/** Kết quả kiểm tra kết nối (backend: reelaff/integrations_check.py). */
export interface CheckResult {
  ok: boolean;
  status: CheckStatus;
  message: string;
  hint: string | null;
  code: string | null;
  raw_error: string | null;
  latency_ms: number;
  details: { label: string; value: string }[];
  checked_at: string;
}

export interface Integration {
  provider: Provider;
  connected: boolean;
  source: "account" | "env" | null;
  public_id: string | null;
  secret_masked: string | null;
  display_name: string | null;
  last_check: CheckResult | null;
}

export interface SaveResult {
  saved: boolean;
  result: CheckResult;
  integration: Integration;
}

export interface CheckResponse {
  result: CheckResult;
  integration: Integration;
}

export interface Offer {
  item_id: string;
  name: string;
  price: number;
  commission_rate: number;
  commission: number;
  sales: number;
  rating: number;
  image_url: string;
  offer_link: string;
  product_link: string;
  shop_name: string;
  discount_rate: number;
  saved: boolean;
}

export interface OfferPage {
  items: Offer[];
  page: number;
  has_next: boolean;
}

export type OfferSort = "commission" | "sales" | "relevance" | "price_asc" | "price_desc";

export interface Product {
  id: number;
  shopee_item_id: string;
  name: string;
  price: number;
  commission_rate: number;
  commission: number;
  sales: number;
  rating: number;
  shop_name: string;
  image_url: string | null;
  product_link: string | null;
  offer_link: string | null;
  aff_link: string | null;
  sub_id: string | null;
  /** "shopee" = lưu từ Open API, "manual" = tự nhập */
  source: "shopee" | "manual";
  description: string;
  images: ProductImage[];
  created_at: string;
}

export interface ProductImage {
  name: string;
  url: string;
}

export interface ManualProductInput {
  name: string;
  price: number;
  product_link?: string | null;
  aff_link?: string | null;
  shop_name?: string;
  description?: string;
}

export type IdeaStatus = "new" | "used" | "skipped";
export type ContentSource = "claude" | "gemini" | "rules";

export interface Idea {
  id: number;
  product_id: number | null;
  product_name: string;
  /** Chủ đề (ý tưởng nội dung tự do) */
  topic: string;
  kind: "product" | "free";
  pillar: string;
  hook: string;
  angle: string;
  why: string;
  templates: SceneTemplate[];
  /** Câu hỏi về trải nghiệm thật người dùng phải tự trả lời */
  slots: string[];
  lines: string[];
  caption: string;
  status: IdeaStatus;
  source: ContentSource;
  created_at: string;
}

export interface IdeasResult {
  ideas: Idea[];
  source: ContentSource;
  source_label: string;
  ai_error: string | null;
  skipped_pillars: string[];
}

export interface ScriptVariant {
  title: string;
  lines: string[];
  script: string;
  caption: string;
  hashtags: string[];
  slots: string[];
  rules?: RulesVerdict;
}

export interface ScriptsResult {
  variants: ScriptVariant[];
  source: ContentSource;
  source_label: string;
  ai_error: string | null;
  idea_id?: number;
  /** chủ đề lúc bấm viết (chỉ ở trình duyệt) — để báo khi kịch bản không còn khớp chủ đề đang nhập */
  for_topic?: string;
}

/** Hồ sơ kênh (Fanpage) — AI viết theo giọng này. */
export interface ChannelProfile {
  page_name: string;
  mascot_name: string;
  tone: string;
  audience: string;
  opening: string;
  closing: string;
  avoid_words: string;
  pillars: string[];
  default_voice: string;
  target_seconds: number;
  friend_name: string;
  friend_color: string;
  saved?: boolean;
}

export interface PostDraft {
  caption: string;
  first_comment: string;
  has_link: boolean;
  /** false = video nội dung tự do: không bình luận link, không dòng công khai */
  affiliate: boolean;
  credits: string;
  disclosure: string;
  page_name: string;
}

export interface Video {
  id: number;
  product_id: number | null;
  product_name: string;
  title: string;
  caption: string;
  voice: string | null;
  status: VideoStatus;
  review_note: string | null;
  scheduled_at: string | null;
  published_at: string | null;
  created_at: string;
  render_url?: string | null;
  download_url?: string | null;
  kind?: "product" | "free";
  topic?: string;
  archived?: boolean;
  parent_id?: number | null;
  approved_at?: string | null;
  post_caption?: string | null;
  publish_error?: string | null;
  publish_attempts?: number;
  fb_post_url?: string | null;
  duration?: number;
  scene_count?: number;
  thumb_url?: string | null;
  pillar?: string;
  progress?: { done: number; total: number; current: WorkflowStep | null };
}

/** Tiến trình 8 bước của một video. */
export type StepKey = "idea" | "script" | "scenes" | "media" | "render" | "review" | "schedule" | "publish";
export type StepWho = "manual" | "auto" | "auto_check";
export type StepState = "todo" | "running" | "needs_you" | "done" | "error" | "locked";
export interface WorkflowStep {
  key: StepKey;
  label: string;
  who: StepWho;
  state: StepState;
  detail: string;
  href: string;
}
export interface Workflow {
  done: number;
  total: number;
  current: WorkflowStep | null;
  steps: WorkflowStep[];
}

export interface OnboardingItem {
  key: string;
  label: string;
  done: boolean;
  optional: boolean;
  href: string;
  hint: string;
}
export interface Onboarding {
  items: OnboardingItem[];
  done_required: number;
  total_required: number;
  complete: boolean;
}

export interface QueueItem extends Video {
  post: { caption: string; edited: boolean; first_comment: string; affiliate: boolean; has_link: boolean };
}
export interface QueueData {
  paused: boolean;
  posts_per_day: number;
  min_gap_hours: number;
  hard_cap: number;
  today: { used: number; limit: number };
  facebook: { connected: boolean; name: string; status: string | null };
  timezone: string;
  suggested_slots: string[];
  review: QueueItem[];
  ready: QueueItem[];
  scheduled: QueueItem[];
  published: QueueItem[];
  failed: QueueItem[];
}

export interface Kpi {
  label: string;
  value: number;
  format: "vnd" | "number";
  hint: string;
  tone: "mint" | "yellow" | "lilac" | "sky";
  href: string;
  /** % so với 30 ngày trước; null khi kỳ trước chưa có số liệu. */
  trend?: number | null;
}

export interface StatItem {
  label: string;
  value: number;
  format?: "vnd" | "number";
}

export interface ProgressItem {
  label: string;
  value: number;
  target: number;
}

export interface StatusCount {
  status: string;
  count: number;
}

export interface PostRow {
  id: number;
  title: string;
  product: string;
  date: string;
  commission: number;
  status: VideoStatus;
}

export interface DashboardData {
  greeting_name: string;
  connections: Record<CoreProvider, boolean>;
  kpis: Kpi[];
  monthly: { month: string; commission: number; orders: number }[];
  weekly: { day: string; reels: number }[];
  posts: PostRow[];
  scheduled_days: string[];
  order_status: StatusCount[];
  stats: StatItem[];
  progress: ProgressItem[];
  pending_review: number;
  output: { day: string; created: number; published: number }[];
  upcoming: { id: number; title: string; product: string; at: string }[];
  top_products: { id: number; name: string; price: number; image: string | null; videos: number; commission: number }[];
  video_status: Record<VideoStatus, number>;
}

export interface Totals {
  orders: number;
  items: number;
  commission: number;
  amount: number;
}

export interface SubIdRow {
  sub_ids: string;
  reel: string | null;
  orders: number;
  commission: number;
  amount: number;
}

export interface ReportSummary {
  connected: boolean;
  days: number;
  provisional: Totals;
  validated: Totals;
  daily: { day: string; orders: number; commission: number }[];
  by_sub_id: SubIdRow[];
  by_status: StatusCount[];
  video_status: Record<VideoStatus, number>;
}

// ---------- Phân cảnh ----------

export type SceneStatus =
  | "draft"
  | "queued"
  | "generating_voice"
  | "generating_subtitles"
  | "rendering"
  | "done"
  | "failed";
export type SceneRole = "hook" | "problem" | "product" | "proof" | "cta";
export type SceneAsset = "product" | "icon" | "mascot";
export type Aspect = "9:16" | "1:1" | "16:9";

export interface Scene {
  id: number;
  position: number;
  role: SceneRole;
  narration: string;
  caption: string;
  visual: string;
  asset: SceneAsset;
  icon: string | null;
  image: string | null;
  duration: number;
  effective_duration: number;
  approved: boolean;
  status: SceneStatus;
  error: string | null;
  attempts: number;
  audio_url: string | null;
  audio_duration: number | null;
  timing_source: "whisper" | "estimated" | "manual" | null;
  preview_url: string | null;
  elapsed_seconds: number | null;
  updated_at: string;
  template: SceneTemplate;
  pose: MascotPose;
  pose_is_default: boolean;
  bullets: string[];
  speaker: Speaker;
  background: SceneBackground | null;
  stickers: Sticker[];
  /** Hoạt cảnh: nhân vật diễn theo lời nói; null = đứng nói (mẫu cảnh thường). */
  acting?: Acting | null;
  /** Lỗi "khớp nội dung" của riêng cảnh này (đạo cụ / bối cảnh lời không gọi tên) */
  visual_flags?: string[];
  transition?: Transition;
  text_style?: TextStyle | null;
  words?: TimedWord[];
}

/** Nhãn dán (chữ / emoji) trên cảnh; x, y theo % khung hình, size 0.5–3. */
export interface Sticker {
  text: string;
  x: number;
  y: number;
  size: number;
}

export type SceneTemplate =
  | "classic"
  | "hook"
  | "van_de"
  | "san_pham"
  | "so_sanh"
  | "diem_noi_bat"
  | "cta"
  // Không cần sản phẩm (video nội dung tự do)
  | "talk"
  | "dialogue"
  | "list_tips"
  | "fact_card"
  | "qanda"
  | "story"
  | "cast";
/** mascot | friend | (truyện) c<id nhân vật> | narrator */
export type Speaker = string;
export type SettingId = "studio" | "living_room" | "kitchen" | "office" | "outdoor" | "classroom" | "shop";

export interface FreeformOptions {
  settings: { id: SettingId; label: string }[];
  pillars: string[];
  friend: { name: string; color: string };
  mascot: { name: string; color: string; accent: string };
  soft_cta: string;
}
export type MascotPose =
  | "idle"
  | "wave"
  | "point_left"
  | "point_right"
  | "point_down"
  | "wing_up"
  | "surprised"
  | "thinking"
  | "two_hands_up"
  | "thumbs_up"
  | "hands_hips"
  | "crossed_arms"
  | "bow"
  | "shrug"
  | "present"
  | "lean_forward"
  | "cheer"
  | "walk";

export interface SceneBackground {
  id: number;
  provider: StockProvider;
  kind: "video" | "image";
  url: string;
  author: string;
  author_url: string;
  page_url: string;
  license: string;
}

export interface StockItem {
  provider: StockProvider;
  id: string;
  kind: "video" | "image";
  thumb: string;
  width: number;
  height: number;
  duration: number | null;
  author: string;
  author_url: string;
  page_url: string;
  license: string;
  portrait: boolean;
}

export interface BrandKit {
  mascot_name: string;
  color: string;
  accent: string;
  show_mascot: boolean;
  saved?: boolean;
}

export interface StoryboardSummary {
  total_duration: number;
  scene_count: number;
  done: number;
  failed: number;
  busy: number;
  approved: number;
  status_counts: Record<SceneStatus, number>;
  warnings: string[];
  ideal_range: [number, number];
}

export interface Storyboard {
  video: {
    id: number;
    title: string;
    /** product = video tiếp thị sản phẩm; free = nội dung tự do (không sản phẩm). */
    kind: "product" | "free";
    /** Có sản phẩm -> dòng công khai + lời mời xem link ở bình luận đầu. */
    affiliate: boolean;
    topic: string;
    setting: SettingId;
    use_friend: boolean;
    friend_voice: string | null;
    friend_name: string;
    product_id: number | null;
    product_name: string;
    product_image: string | null;
    product_images: ProductImage[];
    voice: string | null;
    aspect: Aspect;
    template: string;
    /** Phong cách hình + hiệu ứng âm thanh */
    look?: Look;
    sfx?: boolean;
    pacing?: string;
    speech_rate?: number;
    preserve_beats?: boolean;
    /** "Tự chọn: … – vì …" khi máy chọn phong cách theo nội dung */
    style_reason?: string;
    host_id?: number | null;
    host_name?: string;
    host_species?: string;
    host_rig?: HostRig | null;
    /** Phong cách nói một đằng, cảnh dùng một nẻo (rỗng = khớp) */
    style_mismatch?: string;
    status: VideoStatus;
    script_text: string | null;
    split_source: "claude" | "rules" | "story" | null;
    /** Truyện: ai nói được trong cảnh + giọng cố định của từng người. */
    story_cast?: { key: string; name: string; voice: string }[];
    render_url: string | null;
    download_url: string | null;
    render_error: string | null;
    music_name?: string;
    music_url?: string | null;
    music_volume?: number;
    music_track_id?: number | null;
    music_credit?: string;
    rebuild_pending?: boolean;
  };
  scenes: Scene[];
  /** Cảnh có lời đọc nhắc tên nhân vật khác người dẫn: gợi ý câu thay (không gọi AI). */
  name_hints?: Record<string, NameHint>;
  summary: StoryboardSummary;
  voices: string[];
  settings: { id: SettingId; label: string }[];
  hosts?: { id: number; name: string; species: Species; species_label: string }[];
  /** Mẫu cảnh dùng được cho video này (video tự do không có Sản phẩm / Kêu gọi). */
  templates: SceneTemplate[];
}

export type SceneEdit = Partial<
  Pick<
    Scene,
    "narration" | "caption" | "visual" | "asset" | "icon" | "duration" | "approved" | "template" | "bullets" | "speaker"
  >
> & { image?: string | null; pose?: MascotPose | null; stickers?: Sticker[]; acting?: Acting | null; transition?: Transition; text_style?: TextStyle | null };

export interface Acting {
  action: string;
  setting?: string;
  props?: string[];
  /** Trang phục theo lời cảnh (vd. "crown" khi lời nói tới nhà vua) */
  costume?: string;
  emotion?: string;
  camera?: string;
  caption_position?: "top" | "bottom";
}

export interface ActingAction {
  id: string;
  label: string;
  emoji: string;
  stage: string;
  props: string[];
  motion: string;
  particles: string;
  product: boolean;
}

export interface ActingCatalog {
  actions: ActingAction[];
  stages: { id: string; label: string }[];
  props: string[];
  cameras: string[];
}

// ---------- Thư viện nhân vật, chuỗi, nhà cung cấp AI, tự động tạo video ----------

export type Species = "parrot" | "cat" | "dog" | "owl" | "bear" | "robot" | "cloud" | "rabbit" | "fox" | "chicken" | "penguin" | "dino" | "dolphin" | "stickman";
export type Hair = "none" | "short" | "spiky" | "long" | "bun" | "curly";
export type Look = "color" | "mono" | "whiteboard" | "paint";
export type Accessory = "none" | "glasses" | "hat" | "cap" | "scarf" | "bow" | "headphones" | "crown" | "bowtie" | "flower";
export type Outfit = "none" | "tshirt" | "hoodie" | "apron" | "suit" | "sport" | "raincoat";
export type Expression = "happy" | "cheeky" | "calm" | "excited";

export interface HostRig {
  name?: string;
  color: string;
  accent: string;
  species?: Species | null;
  accessory?: Accessory | null;
  expression?: Expression | null;
  outfit?: Outfit | null;
  outfitColor?: string | null;
  hair?: Hair | null;
  show?: boolean;
}

export interface CharacterInput {
  name: string;
  species: Species;
  color: string;
  accent: string;
  accessory: Accessory;
  expression: Expression;
  personality: string;
  catchphrase: string;
  voice: string;
  outfit: Outfit;
  outfit_color: string;
  /** Người que: kiểu tóc */
  hair?: Hair;
}

export interface Character extends CharacterInput {
  id: number;
  species_label: string;
  is_host: boolean;
  archived: boolean;
}

export interface Option<T extends string = string> {
  id: T;
  label: string;
}

export interface CharacterLibrary {
  characters: Character[];
  species: Option<Species>[];
  accessories: Option<Accessory>[];
  expressions: Option<Expression>[];
  outfits: Option<Outfit>[];
  hairs?: Option<Hair>[];
  voices: string[];
  settings: Option[];
}

export interface SeriesInput {
  name: string;
  description: string;
  host_id: number;
  guest_id: number | null;
  guest_rotation?: number[];
  setting: string;
  intro: string;
  outro: string;
  pillar: string;
  stock_mode?: StockMode;
  /** Giọng cố định của từng nhân vật trong chuỗi ({id: giọng}); thiếu = giọng của nhân vật */
  voices?: Record<string, string>;
  /** Phong cách hình / khung hình cho mọi tập ("" = theo từng video) */
  look?: Look | "";
  aspect?: Aspect | "";
  /** Đổi giọng khi tập cũ đã có tiếng: ask = hỏi trước, new = chỉ tập mới, all = cả tập cũ */
  reapply?: "ask" | "new" | "all";
}

export interface SeriesCastMember {
  id: number;
  name: string;
  species: string;
  role: "host" | "guest";
  voice: string;
  from: "series" | "character" | "channel";
}

export interface SeriesEpisode {
  id: number;
  episode: number | null;
  title: string;
  status: VideoStatus;
  look: string;
  aspect: string;
  voice: string | null;
  friend_voice: string | null;
  host_id: number | null;
  guest_id: number | null;
}

export interface SeriesDetail extends Series {
  cast: SeriesCastMember[];
  episode_list: SeriesEpisode[];
}

export interface Series extends SeriesInput {
  id: number;
  kind?: "chain" | "story";
  /** Hai kiểu của một Chuỗi: story = kể chuyện liền mạch, topic = theo chủ đề. */
  mode?: "story" | "topic";
  cast_ids?: number[];
  revoiced?: { changed: number; skipped: number; scenes: number };
  next_guest_id?: number | null;
  next_episode: number;
  episodes: number;
  archived: boolean;
}

export type AiChoice = "auto" | "gemini" | "claude";

export type AssetKind = "video" | "product_image" | "stock" | "music" | "character" | "reference";

export interface AssetItem {
  kind: AssetKind;
  kind_label: string;
  ref: string;
  title: string;
  subtitle: string;
  thumb: string | null;
  url: string | null;
  link: string | null;
  created_at: string;
  meta: Record<string, unknown> & { status?: string; archived?: boolean; width?: number; height?: number; duration?: number | null; character?: unknown };
  tags: string[];
  favorite: boolean;
  use_count: number;
}

export interface AssetLibraryData {
  items: AssetItem[];
  total: number;
  counts: Record<AssetKind, number>;
  kinds: { id: AssetKind; label: string }[];
  tags: { tag: string; count: number }[];
}

export type StudioColumnKey = "ideas" | "writing" | "rendering" | "review" | "scheduled" | "published";

export interface StudioCard {
  key: string;
  kind: "video" | "run" | "idea" | "plan";
  id: number;
  video_id: number | null;
  title: string;
  status: string;
  sub: string;
  thumb_url: string | null;
  render_url: string | null;
  progress: { done: number; total: number } | null;
  at: string | null;
  note: string;
  column: string;
  post?: { caption: string; first_comment: string; affiliate: boolean; has_link: boolean };
}

export interface StudioBoard {
  columns: { key: StudioColumnKey; title: string; hint: string; items: StudioCard[]; count: number }[];
  failed: StudioCard[];
  posts_per_day: number;
  paused: boolean;
}

export type StudioAction = "approve" | "approve_schedule" | "reject" | "archive" | "delete" | "unschedule";

export interface StudioBulkResult {
  done: number[];
  scheduled: number[];
  failed: { id: number; reason: string }[];
  board: StudioBoard;
}

export interface McpToken {
  id: number;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
}

export interface McpState {
  tokens: McpToken[];
  server: { command: string; args: string[]; url: string };
  tools: string[];
  blocked: string;
  created?: McpToken & { token: string };
}

export interface AiUsageBucket {
  key: string;
  label: string;
  requests: number;
  tokens: number;
  vnd: number;
}

export interface AiUsage {
  month: string;
  spent_vnd: number;
  requests: number;
  tokens: number;
  failed: number;
  cap_vnd: number;
  warn_percent: number;
  hard_stop: boolean;
  warning: boolean;
  over: boolean;
  by_provider: AiUsageBucket[];
  by_feature: AiUsageBucket[];
  by_day: { day: string; vnd: number }[];
  recent: { id: number; at: string; provider: string; feature: string; input_tokens: number; output_tokens: number; vnd: number; ok: boolean }[];
}
export type StockMode = "off" | "auto" | "pixabay" | "pexels";

export interface AiSettings {
  provider: AiChoice;
  active: "gemini" | "claude" | null;
  active_label: string;
  connected: { gemini: boolean; claude: boolean };
}

export type AutoStageStatus = "pending" | "running" | "done" | "failed" | "waiting" | "cancelled";

export interface AutoStage {
  key: string;
  label: string;
  who: "ai" | "auto" | "you";
  status: AutoStageStatus;
  detail: string;
}

export type AutoStatus = "queued" | "running" | "waiting" | "done" | "failed" | "cancelled" | "needs_fix";

/** Quy chế kịch bản: một lỗi (chặn) hoặc lưu ý (không chặn) ở một cảnh. */
export interface RuleProblem {
  part: "hook" | "payoff" | "middle" | "ending" | "banned" | "facts" | "topic" | "visual" | "flow";
  part_label: string;
  reason: string;
  index: number | null;
  line: string;
  gate: boolean;
  scene_id?: number | null;
}
export interface RulesVerdict {
  ok: boolean;
  label: string;
  problems: RuleProblem[];
  warnings: RuleProblem[];
  hook_type: string;
  fmt: string;
  with_plan: boolean;
  summary?: string;
}
/** Phần sau: Tự động / Có / Không */
export type NextPart = "auto" | "yes" | "no";

export interface AutoRun {
  id: number;
  status: AutoStatus;
  stage: string;
  error: string | null;
  source: string;
  product_id: number | null;
  product_name: string | null;
  topic: string;
  series_id: number | null;
  host_id: number | null;
  guest_id: number | null;
  video_id: number | null;
  video_status: string | null;
  title: string | null;
  script?: string;
  main_points?: MainPoint[];
  idea: { pillar: string; hook: string; angle: string } | null;
  pick_reason: string | null;
  /** video mẫu / ý tưởng mà lần chạy này dùng (null = không dùng) */
  reference_id?: number | null;
  idea_id?: number | null;
  batch_id: string | null;
  stock_mode?: StockMode;
  progress: number;
  stages: AutoStage[];
  rules?: RulesVerdict | null;
  rules_override?: boolean;
  next_part?: NextPart;
  next_idea?: { title: string; outline: string } | null;
  created_at: string;
  updated_at: string;
}

export interface AutoInput {
  product_id?: number | null;
  topic?: string;
  series_id?: number | null;
  host_id?: number | null;
  guest_id?: number | null;
  pillar?: string;
  stock_mode?: StockMode | null;
  length?: ContentLength;
  preset?: Preset;
  /** Từ video mẫu: không có sản phẩm = Xoay mới; có sản phẩm = áp cấu trúc mẫu */
  reference_id?: number | null;
  rewrite?: Rewrite;
  /** Từ ý tưởng đã lưu: giữ đúng kịch bản của ý tưởng */
  idea_id?: number | null;
  /** "" = giọng của người dẫn */
  voice?: string;
  next_part?: NextPart;
}
export type Rewrite = "close" | "balanced" | "creative";
/** Phiếu sản xuất: mọi lựa chọn của luồng Tạo video, lưu trên máy chủ. */
export interface Brief {
  source: "product" | "topic" | "idea" | "reference" | "draft" | "story" | null;
  mode: "manual" | "auto";
  count: "one" | "batch";
  style: "auto" | "default" | "stickman";
  ref: number | null;
  refs: number[];
  rewrite: Rewrite;
  product: number | null;
  topic: string;
  host: number | null;
  series: number | null;
  length: ContentLength;
  idea?: number | null;
  ideas?: number[];
  voice?: string;
  next_part?: NextPart;
}
/** Mẫu phong cách: "" = mặc định, "stickman_story" = Người que kể chuyện */
export type Preset = "" | "stickman_story" | "auto";

export interface AutoBatch {
  id: string;
  created_at: string;
  total: number;
  active: number;
  done: number;
  failed: number;
  cancelled: number;
  needs_fix?: number;
  ready_for_review: number;
  progress: number;
  runs: AutoRun[];
  skipped?: { product_id?: number; video_id?: number; idea_id?: number; reference_id?: number; name?: string | null; title?: string; reason: string }[];
  kept_rendering?: number;
  approved?: number[];
  scheduled?: { video_id: number; title: string; at: string }[];
}

export interface BatchInput {
  product_ids: number[];
  topics: string[];
  series_id?: number | null;
  host_id?: number | null;
  guest_id?: number | null;
  pillar?: string;
  stock_mode?: StockMode | null;
  length?: ContentLength;
  preset?: Preset;
  reference_ids?: number[];
  rewrite?: Rewrite;
  idea_ids?: number[];
  voice?: string;
  next_part?: NextPart;
}

/** Nội dung chính do AI (hoặc mẫu dự phòng) viết: đủ ý, không chỉ tiêu đề. */
export type ContentLength = "short" | "medium" | "long";
export type ContentSection = "hook" | "points" | "example" | "tip" | "cta" | "narration" | "caption";

export interface MainPoint {
  title: string;
  detail: string;
}

export interface MainContent {
  hook: string;
  points: MainPoint[];
  example: string;
  tip: string;
  cta: string;
  narration: string[];
  caption: string;
  hashtags: string[];
  first_comment: string;
  disclosure: string;
  source: ContentSource;
  length: ContentLength;
  mode: "manual" | "auto";
  note: string;
  slots: string[];
  words: number;
  seconds: number;
  length_label: string;
  script: string;
  ai_error: string;
  has_key?: boolean;
  rules?: RulesVerdict | null;
  rules_rewritten?: boolean;
  next_part?: { title: string; outline: string } | null;
}

// ---- Học từ video mẫu ----
export interface ReferenceBeat {
  name: string;
  purpose: string;
  seconds: number | null;
}
export interface ReferenceAnalysis {
  title: string;
  topic: string;
  hook_type: string;
  hook_text: string;
  beats: ReferenceBeat[];
  on_screen_text: string;
  cta: string;
  techniques: string[];
  why_it_works: string[];
  weak_points: string[];
  tone: string;
}
export interface Reference {
  id: number;
  title: string;
  source_kind: "youtube" | "upload" | "transcript" | "own_video" | "tiktok" | "facebook" | "instagram" | "shopee" | "other";
  source_url: string;
  attribution: string;
  transcript: string;
  duration_s: number | null;
  cuts: number | null;
  pacing: { words: number; duration_s: number | null; words_per_sec?: number | null; cuts?: number; cuts_per_10s?: number };
  segments?: { text: string; start?: number | null; end?: number | null; duration?: number | null }[];
  analysis: ReferenceAnalysis;
  provider: "gemini" | "claude" | "rules";
  note: string;
  video_id: number | null;
  /** Video tự quay / có quyền dùng: được dùng lại cảnh quay */
  own_footage?: boolean;
  created_at: string;
}
export type ReferenceLinkResult =
  | (Reference & { needs_transcript: false })
  | { needs_transcript: true; kind: string; message: string; meta: { title?: string; author?: string } };
export interface ReferenceApply extends MainContent {
  topic: string;
  product_id: number | null;
  originality: { max_run: number; phrase: string; dropped: string[]; rewrites: number; ok: boolean; limit: number };
  reference: { id: number; title: string; attribution: string; source_url: string };
  /** Giữ đúng ý chính của mẫu (xoay mới) / đúng chủ đề mới (áp dụng cấu trúc) */
  fidelity?: { ok: boolean; score: number; coverage: number; missing: string[]; unverified: string[]; reason: string; checked_by: string; retried: boolean };
  core?: { topic: string; hook: string; payoff: string; facts: string[]; entities: string[]; teaser: string; hashtags: string[] };
  style?: RemixStyle;
  engagement?: { hook: number; curiosity: number; payoff: number; energy: number; note: string; score: number; source: number; ok: boolean; bland: string[]; retried: boolean; checked_by: string };
  dna?: { hook_mechanism: string; hook_why: string; open_loops: { question: string; payoff: string }[]; twist: string; wow_facts: { fact: string; wow: number }[] };
  regen?: number[];
}
export type RemixStyle = "close" | "balanced" | "creative";

// Lái tự động
export type PlanStatus = "planned" | "creating" | "review" | "approved" | "scheduled" | "published" | "skipped" | "failed";
export interface AutopilotConfig {
  enabled: boolean;
  paused: boolean;
  per_day: number;
  product_ratio: number;
  days_ahead: number;
  lead_days: number;
  run_hour: number;
  length: "short" | "medium" | "long";
  stock_mode: "off" | "auto" | "pixabay" | "pexels";
  series_id: number | null;
  auto_schedule: boolean;
  min_hook_score?: number;
  preset?: Preset;
  last_run_at?: string | null;
  last_note?: string;
}
export interface PlanItem {
  id: number;
  day: string;
  slot_at: string;
  time: string;
  kind: "product" | "free";
  product_id: number | null;
  product_name: string | null;
  topic: string;
  pillar: string;
  reference_id: number | null;
  reason: string;
  status: PlanStatus;
  auto_run_id: number | null;
  video_id: number | null;
  error: string | null;
}
export interface AutopilotDigest {
  to_review: number;
  review_ids: number[];
  creating: number;
  planned: number;
  scheduled_today: number;
  enabled: boolean;
  paused: boolean;
  last_note: string;
}
export interface AutopilotData {
  config: AutopilotConfig;
  today: string;
  items: PlanItem[];
  digest: AutopilotDigest;
}

// Trình chỉnh sửa nâng cao
export type Transition = "cut" | "fade" | "slide" | "zoom" | "wipe";
export interface TextStyle {
  size?: number;
  color?: string | null;
  outline?: "none" | "thin" | "thick";
  position?: "top" | "middle" | "bottom";
}
export interface TimedWord {
  text: string;
  start: number;
  end: number;
}
export interface EditorPresets {
  pacing: { id: string; label: string; hint: string }[];
  text: { id: string; label: string; style: TextStyle }[];
  transitions: Transition[];
}
export interface AiEstimate {
  provider: string;
  input_tokens: number;
  output_tokens: number;
  vnd: number;
}
export interface EditOp {
  scene_id: number;
  delete?: boolean;
  changes: Record<string, unknown>;
}
export interface AiCommandResult {
  summary: string;
  edits: EditOp[];
  preview: { index: number; field: string; before: unknown; after: unknown }[];
  estimate: AiEstimate;
  source: string;
}
export interface VideoVersionItem {
  id: number;
  label: string;
  created_at: string;
}
export interface VariationResult {
  options: { narration?: string; caption?: string; acting?: Acting; transition?: Transition }[];
  estimate: AiEstimate;
}

// Brand DNA
export interface BrandDna {
  tone_words: string[];
  vocabulary: string[];
  banned: string[];
  hook_styles: string[];
  cta_styles: string[];
  emoji: "none" | "light" | "heavy";
  sentence_length: "short" | "medium" | "long";
  palette: string[];
  notes: string;
}
export interface BrandDnaState {
  active: BrandDna | null;
  active_version_id: number | null;
  prompt_preview: string;
  versions: { id: number; number: number; source: "manual" | "analysis"; note: string; created_at: string }[];
}
export interface DnaAnalysis {
  dna: BrandDna;
  stats: { posts: number; sentences: number; avg_words_per_sentence: number; emoji_per_post: number; top_hashtags: string[] };
  source: string;
  estimate: AiEstimate | null;
}

// ---------- Nghiên cứu YouTube ----------

export interface ResearchMeta {
  cached: boolean;
  units_used: number;
  units_today: number;
  daily_quota: number;
  history_id: number | null;
}

export interface ResearchOptions {
  connected: boolean;
  ai: boolean;
  gemini: boolean;
  cost: { videos: number; niche: number; keyword: number; channel: number; compare_each: number; video: number };
  units_today: number;
  daily_quota: number;
}

export interface ResearchVideo extends TrendVideo {
  engagement: number;
}

export interface ChannelInfo {
  channel_id: string;
  title: string;
  handle: string;
  subscribers: number;
  hidden_subs: boolean;
  views: number;
  videos: number;
  country: string;
  created_at: string;
  thumb_url: string;
  uploads: string;
  url: string;
}

export interface NicheChannel extends ChannelInfo {
  hits: number;
  best_ratio: number;
  best_views: number;
  median_ratio: number;
}

export interface OutlierVideo extends ResearchVideo {
  channel_id: string;
  channel_url: string;
  subscribers: number;
  ratio: number;
}

export interface ChannelReport {
  channel: ChannelInfo;
  sample: number;
  avg_views: number;
  median_views: number;
  avg_engagement: number;
  uploads_per_week: number;
  shorts_share: number;
  avg_short_seconds: number;
  views_per_sub: number | null;
  hours_vn: number[];
  weekdays_vn: number[];
  weekday_labels: string[];
  best_hours_vn: number[];
  best_weekday: string;
  top_videos: ResearchVideo[];
  audience_estimate: { label: string; hints: string[]; note: string };
}

export interface KeywordReport {
  keyword: string;
  days: number;
  sample: number;
  label: string;
  total_results: number;
  demand_views_per_day_median: number;
  demand_views_per_day_sum: number;
  competition: number;
  competition_level: "thấp" | "vừa" | "cao";
  median_subs_top: number;
  big_channels_in_top: number;
  median_age_days: number;
  opportunity: number;
  top_videos: ResearchVideo[];
}

export interface VideoInsight {
  video: ResearchVideo;
  tags: string[];
  description: string;
  comments: { text: string; likes: number; replies: number }[];
  comment_insight: { liked: string[]; questions: string[]; complaints: string[]; ideas: string[]; tone: string } | null;
  thumbnail: { text_on_image: string; has_face: boolean; emotion: string; colors: string[]; contrast: string; why_clicks: string; tips_for_us: string[] } | null;
  ai_note: string;
}

export interface ScoreCriterion {
  score: number;
  comment: string;
  fixes: string[];
}

export interface ScriptScoreResult {
  hook: ScoreCriterion;
  pacing: ScoreCriterion;
  structure: ScoreCriterion;
  ending: ScoreCriterion;
  retention_risks: string[];
  better_hook: string;
  summary: string;
  overall: number;
  provider: string;
  history_id: number | null;
}

export type ResearchKind = "videos" | "niche" | "channel" | "compare" | "keyword" | "video" | "score";

export interface ResearchHistoryItem {
  id: number;
  kind: ResearchKind;
  title: string;
  query: string;
  summary: string;
  units: number;
  created_at: string;
  data?: unknown;
}

/** Trước khi bấm: số lần gọi AI tối đa và chi phí tối đa (ước tính). */
export interface AiCallEstimate {
  has_key: boolean;
  calls_max: number;
  vnd_max: number;
  count?: number;
}

export interface NameHint {
  found: string;
  host: string;
  suggestion: string;
}

/** Giọng preset trong bộ chọn giọng (thông tin đúng như tệp giọng VieNeu ghi). */
export interface VoiceRow {
  name: string;
  gender: string;
  region: string;
  style: string;
  favorite: boolean;
  sample: VoicePreview;
}

export interface VoicePreview {
  key: string;
  status: "ready" | "pending" | "missing" | "error";
  url?: string;
  error?: string;
  text?: string;
  seconds?: number;
}

export interface VoiceCatalog {
  voices: VoiceRow[];
  default: string;
  sample_text: string;
  max_text: number;
  speed_supported: boolean;
}

export type MusicListId = "ke_chuyen" | "hoi_hop" | "vui_nhon" | "nhe_nhang" | "nang_dong" | "trang_trong";

export interface MusicTrack {
  id: number;
  title: string;
  artist: string;
  list_id: MusicListId;
  source: "generated" | "incompetech" | "opengameart" | "upload";
  source_url: string;
  license_name: string;
  license_url: string;
  credit_text: string;
  needs_credit: boolean;
  duration: number;
  bpm: number | null;
  mine: boolean;
  favorite: boolean;
  banned: boolean;
  usable: boolean;
  problem: string;
  url: string | null;
}

export interface MusicLibrary {
  lists: { id: MusicListId; label: string; count: number }[];
  tracks: MusicTrack[];
  my_lists: { id: number; name: string; track_ids: number[] }[];
  auto_music: boolean;
}

export interface MusicMix {
  status: "ready" | "pending" | "missing" | "error";
  url?: string;
  voice?: string;
  error?: string;
}


// ---------- Truyện nhiều tập / tập lẻ ----------

export type StoryMode = "series" | "single";
export type StoryEmotion = "neutral" | "happy" | "sad" | "surprised" | "excited" | "sleepy";
export type EpisodeState = "empty" | "written" | "needs_fix" | "approved";

export interface StoryCastInput {
  character_id: number;
  role: string;
  gender: "" | "Nam" | "Nữ";
  voice: string;
}

export interface StoryCast extends StoryCastInput {
  key: string;
  name: string;
  voice_info: { gender?: string; region?: string; style?: string };
}

export interface StoryInput {
  name: string;
  mode: StoryMode;
  premise: string;
  genre: string;
  episodes_planned: number;
  seconds: number;
  narrator_on: boolean;
  narrator_voice: string;
  setting: string;
  cast: StoryCastInput[];
  /** Đổi giọng khi đã dựng tập: ask = hỏi trước, new = chỉ tập mới, all = cả tập cũ. */
  reapply?: "ask" | "new" | "all";
}

export interface EpisodeOutline {
  no?: number;
  title: string;
  summary: string;
  question: string;
  cliff: string;
}

export interface StoryOutline {
  title: string;
  logline: string;
  episodes: EpisodeOutline[];
}

export interface StoryLine {
  speaker: string;
  name?: string;
  text: string;
  emotion: StoryEmotion;
  action: string;
}

export interface StoryEpisode {
  no: number;
  outline: EpisodeOutline | null;
  fmt: "episode" | "final" | "standalone";
  state: EpisodeState;
  lines: StoryLine[];
  caption: string;
  rules: RulesVerdict | null;
  rewritten: boolean;
  accepted: boolean;
  flags: string[];
  by: string;
  can_write: string | null;
  video_id: number | null;
  video_status: string | null;
}

export interface StoryMemory {
  episode: number;
  facts: string[];
  relations: string[];
  open_threads: string[];
}

export interface Story {
  id: number;
  revoiced?: { changed: number; skipped: number; scenes: number };
  name: string;
  setting: string;
  mode: StoryMode;
  premise: string;
  genre: string;
  episodes_planned: number;
  seconds: number;
  narrator: { on: boolean; voice: string };
  cast: StoryCast[];
  voice_warnings: string[];
  voices_locked: boolean;
  outline: StoryOutline | null;
  outline_by: string;
  outline_approved: boolean;
  memory: StoryMemory[];
  episodes: StoryEpisode[];
  emotions: Record<StoryEmotion, string>;
  narrator_name: string;
  has_key: boolean | null;
  note?: string;
  video_id?: number;
}

export interface StorySummary {
  id: number;
  name: string;
  mode: StoryMode;
  episodes_planned: number;
  approved: number;
}

export interface StepEstimate {
  has_key: boolean;
  calls_max: number;
  vnd_max: number;
  step: "outline" | "episode";
}

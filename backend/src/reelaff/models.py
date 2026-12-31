"""Bảng dữ liệu (SQLModel). Giữ kiểu dữ liệu tương thích Postgres."""

from datetime import UTC, datetime
from enum import StrEnum

from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(UTC)


class VideoStatus(StrEnum):
    DRAFT = "draft"
    RENDERING = "rendering"
    PENDING_REVIEW = "pending_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    SCHEDULED = "scheduled"
    PUBLISHED = "published"
    FAILED = "failed"


class SceneStatus(StrEnum):
    """Vòng đời một cảnh: draft -> queued -> generating_voice -> generating_subtitles
    -> rendering (ảnh xem trước) -> done | failed."""

    DRAFT = "draft"
    QUEUED = "queued"
    GENERATING_VOICE = "generating_voice"
    GENERATING_SUBTITLES = "generating_subtitles"
    RENDERING = "rendering"
    DONE = "done"
    FAILED = "failed"


class SceneRole(StrEnum):
    HOOK = "hook"
    PROBLEM = "problem"
    PRODUCT = "product"
    PROOF = "proof"
    CTA = "cta"


class SceneAsset(StrEnum):
    PRODUCT = "product"  # ảnh sản phẩm từ Shopee Open API
    ICON = "icon"  # biểu tượng emoji to
    MASCOT = "mascot"  # nhân vật 2D dùng chung (asset có bản quyền)


class SceneTemplate(StrEnum):
    """Mẫu cảnh Remotion (video/src/templates/ReviewNhanh/scenes.tsx)."""

    CLASSIC = "classic"  # một hình ở giữa (kiểu cũ)
    HOOK = "hook"  # Mở đầu: câu hỏi chữ to + vẹt ngạc nhiên
    VAN_DE = "van_de"  # Vấn đề: biểu tượng cảm xúc
    SAN_PHAM = "san_pham"  # Sản phẩm: ảnh lớn, giá
    SO_SANH = "so_sanh"  # So sánh: Trước / Sau
    DIEM_NOI_BAT = "diem_noi_bat"  # Điểm nổi bật: 3 gạch đầu dòng
    CTA = "cta"  # Kêu gọi: link ở bình luận đầu tiên
    # Mẫu dùng được khi KHÔNG có sản phẩm (video nội dung tự do)
    TALK = "talk"  # Vẹt nói với người xem + chữ to
    DIALOGUE = "dialogue"  # 2 nhân vật thoại qua lại, bong bóng lời
    LIST_TIPS = "list_tips"  # mẹo đánh số
    FACT_CARD = "fact_card"  # một con số / sự thật thật to
    QANDA = "qanda"  # hỏi – đáp
    STORY = "story"  # kể chuyện trên bối cảnh
    CAST = "cast"  # truyện: cả dàn nhân vật trên sân khấu, chỉ người nói cử động miệng


class MascotPose(StrEnum):
    IDLE = "idle"
    WAVE = "wave"
    POINT_LEFT = "point_left"
    POINT_RIGHT = "point_right"
    POINT_DOWN = "point_down"
    WING_UP = "wing_up"
    SURPRISED = "surprised"
    THINKING = "thinking"
    TWO_HANDS_UP = "two_hands_up"
    THUMBS_UP = "thumbs_up"
    HANDS_HIPS = "hands_hips"
    CROSSED_ARMS = "crossed_arms"
    BOW = "bow"
    SHRUG = "shrug"
    PRESENT = "present"
    LEAN_FORWARD = "lean_forward"
    CHEER = "cheer"
    WALK = "walk"


class JobStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    DONE = "done"
    FAILED = "failed"


class Product(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    user_id: int | None = Field(default=None, foreign_key="user.id", index=True)
    shopee_item_id: str = Field(index=True)
    name: str
    price: int  # VND
    commission_rate: float = 0.0  # 0.1 = 10%
    commission: int = 0  # VND / sản phẩm (theo Shopee)
    sales: int = 0
    rating: float = 0.0
    shop_name: str = ""
    image_url: str | None = None
    product_link: str | None = None  # link gốc trên Shopee
    offer_link: str | None = None  # link offer Shopee trả về
    aff_link: str | None = None  # shortLink tạo bằng generateShortLink
    sub_id: str | None = Field(default=None, index=True)  # các Sub ID nối bằng "-"
    # "shopee" (lưu từ Open API) hoặc "manual" (người dùng tự nhập khi chưa có API)
    source: str = "shopee"
    description: str = ""  # mô tả / điểm nổi bật (tự nhập)
    images_json: str = "[]"  # tên file ảnh đã tải lên, trong data/media/products/<id>/
    created_at: datetime = Field(default_factory=utcnow)


class Idea(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    # None = ý tưởng nội dung tự do (theo chủ đề, không gắn sản phẩm)
    product_id: int | None = Field(default=None, foreign_key="product.id", index=True)
    user_id: int | None = Field(default=None, foreign_key="user.id", index=True)
    topic: str = ""
    hook: str
    angle: str
    script_json: str  # JSON: list[str] các câu thoại
    caption: str = ""
    # Ý tưởng do "Vẹt lên ý tưởng" tạo: chủ đề (pillar) của kênh, vì sao có thể bán được,
    # chuỗi mẫu cảnh gợi ý, các chỗ người dùng PHẢI điền trải nghiệm thật.
    pillar: str = Field(default="", index=True)
    why: str = ""
    templates_json: str = "[]"
    slots_json: str = "[]"
    status: str = Field(default="new", index=True)  # new | used | skipped
    source: str = "claude"  # claude | rules (mẫu có sẵn, chưa dùng AI)
    created_at: datetime = Field(default_factory=utcnow)


class Video(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    # None = video nội dung tự do: không công khai tiếp thị, không kêu gọi xem link
    product_id: int | None = Field(default=None, foreign_key="product.id", index=True)
    user_id: int | None = Field(default=None, foreign_key="user.id", index=True)
    kind: str = Field(default="product", index=True)  # product | free
    topic: str = ""
    setting: str = "studio"  # bối cảnh vẽ sẵn (reelaff.freeform.SETTINGS)
    use_friend: bool = False  # có bạn diễn thứ hai (cảnh thoại)
    friend_voice: str | None = None
    idea_id: int | None = Field(default=None, foreign_key="idea.id")
    title: str
    caption: str = ""
    voice: str | None = None
    audio_path: str | None = None
    subtitle_path: str | None = None
    render_path: str | None = None
    music_path: str | None = None  # nhạc nền người dùng tải lên (file trong thư mục video)
    music_name: str = ""  # tên gốc của file nhạc, chỉ để hiển thị
    music_volume: float = 0.15
    # Bài trong Thư viện nhạc đang dùng + dòng ghi công bắt buộc (CC BY); trống = không cần
    music_track_id: int | None = None
    music_credit: str = ""
    rebuild_pending: bool = False  # "Lưu & dựng lại": dựng video khi mọi cảnh xong
    status: VideoStatus = Field(default=VideoStatus.DRAFT, index=True)
    review_note: str | None = None
    scheduled_at: datetime | None = None
    published_at: datetime | None = None
    fb_video_id: str | None = None
    # Hàng đợi đăng + kho video
    approved_at: datetime | None = None
    archived: bool = Field(default=False, index=True)  # ẩn khỏi kho (không xoá bản ghi đã đăng)
    # Đã xoá khỏi ReelAff nhưng từng đăng: giữ bản ghi cho báo cáo, ẩn ở mọi nơi khác
    deleted_at: datetime | None = Field(default=None, index=True)
    parent_id: int | None = None  # nhân bản từ video nào
    publish_attempts: int = 0
    next_attempt_at: datetime | None = None
    publish_error: str | None = None  # lý do chưa đăng / lỗi đăng (tiếng Việt)
    fb_post_url: str | None = None
    post_caption: str | None = None  # caption cuối cùng bạn đã sửa (không link); None = dùng nháp
    first_comment_id: str | None = None
    # Phân cảnh
    template: str = "ReviewNhanh"
    # Phong cách hình: color | mono (trắng đen) | whiteboard (bảng trắng) | paint (màu vẽ tay)
    look: str = "color"
    sfx: bool = False  # hiệu ứng âm thanh tự tổng hợp theo hành động
    style_reason: str = ""  # "Tự chọn: … – vì …" khi để máy chọn phong cách theo nội dung
    hook_type: str = ""  # kiểu câu mở đầu (quy chế kịch bản) — để video sau đổi kiểu
    rules_json: str = ""  # kết quả kiểm quy chế kịch bản khi tạo (script_rules.Verdict.out)
    pacing: str = ""  # mẫu nhịp đã áp dụng khi tạo (editor_tools.PACING_PRESETS), "" = chưa
    speech_rate: float = 1.0  # tốc độ đọc (>1.0 tăng tốc qua ffmpeg giữ cao độ)
    preserve_beats: bool = False  # tách cảnh giữ nguyên từng nhịp video mẫu (tối đa 24 cảnh)
    aspect: str = "9:16"  # 9:16 | 1:1 | 16:9
    script_text: str | None = None
    split_source: str | None = None  # "claude" | "rules"
    render_error: str | None = None
    # Nhân vật + chuỗi (series): cùng thông số -> cùng hình qua mọi tập
    host_id: int | None = Field(default=None, foreign_key="character.id")
    guest_id: int | None = Field(default=None, foreign_key="character.id")
    series_id: int | None = Field(default=None, foreign_key="series.id", index=True)
    episode: int | None = None
    created_at: datetime = Field(default_factory=utcnow)


class Scene(SQLModel, table=True):
    """Một cảnh của video. Mỗi cảnh có giọng đọc, mốc thời gian và ảnh xem trước riêng
    để tạo lại / thử lại độc lập mà không đụng tới cảnh khác."""

    id: int | None = Field(default=None, primary_key=True)
    video_id: int = Field(foreign_key="video.id", index=True)
    position: int = 0
    role: SceneRole = SceneRole.PRODUCT
    narration: str  # lời đọc (TTS)
    caption: str = ""  # chữ to trên màn hình
    visual: str = ""  # mô tả hình ảnh cho cảnh
    asset: SceneAsset = SceneAsset.PRODUCT
    icon: str | None = None  # emoji khi asset = icon
    image: str | None = None  # ảnh sản phẩm riêng cho cảnh (tên file); None = ảnh chính
    duration: float = 4.0  # thời lượng dự kiến (giây)
    template: SceneTemplate = SceneTemplate.CLASSIC
    pose: MascotPose | None = None  # None = tư thế mặc định của mẫu cảnh
    speaker: str = "mascot"  # mascot | friend | c<id nhân vật> | narrator (truyện)
    emotion: str = ""  # cảm xúc của người nói (truyện)
    voice_used: str = ""  # giọng đã đọc cảnh này (kiểm mỗi câu đúng giọng người nói)
    bullets_json: str = "[]"  # gạch đầu dòng (Điểm nổi bật) / 2 vế (So sánh)
    stickers_json: str = "[]"  # nhãn dán [{text,x,y,size}] thêm trong trình chỉnh sửa
    acting_json: str | None = (
        None  # hoạt cảnh {action, setting, props, emotion, camera}; None = đứng nói
    )
    background_id: int | None = Field(default=None, foreign_key="stockasset.id")
    # Dùng lại cảnh quay của chính bạn: hiện rõ cả khung (không làm mờ), bắt đầu từ giây này
    footage_offset: float | None = None
    transition: str = "cut"  # chuyển cảnh khi vào cảnh này: cut | fade | slide | zoom | wipe
    text_style_json: str | None = None  # kiểu phụ đề {size, color, outline, position}
    approved: bool = False
    status: SceneStatus = Field(default=SceneStatus.DRAFT, index=True)
    error: str | None = None
    attempts: int = 0
    audio_path: str | None = None  # tên file trong thư mục media của video
    audio_duration: float | None = None
    timing_json: str | None = None  # [{text,start,end}] tương đối trong cảnh
    timing_source: str | None = None  # "whisper" | "estimated"
    preview_path: str | None = None
    started_at: datetime | None = None
    finished_at: datetime | None = None
    updated_at: datetime = Field(default_factory=utcnow)


class Job(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    kind: str = Field(index=True)
    payload_json: str = "{}"
    status: JobStatus = Field(default=JobStatus.QUEUED, index=True)
    attempts: int = 0
    max_attempts: int = 3
    error: str | None = None
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class User(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    email: str = Field(index=True, unique=True)
    name: str
    password_hash: str
    created_at: datetime = Field(default_factory=utcnow)


class AuthSession(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    token_hash: str = Field(index=True, unique=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    expires_at: datetime
    created_at: datetime = Field(default_factory=utcnow)


class IntegrationProvider(StrEnum):
    FACEBOOK = "facebook"
    SHOPEE = "shopee"
    PEXELS = "pexels"  # kho video/ảnh miễn phí (chỉ cần API key)
    PIXABAY = "pixabay"
    ANTHROPIC = "anthropic"  # khoá Claude để Vẹt lên ý tưởng / viết kịch bản (chỉ cần API key)
    GEMINI = "gemini"  # khoá Gemini (Google AI Studio, có gói miễn phí) — chỉ cần API key
    YOUTUBE = "youtube"  # YouTube Data API v3 (Google Cloud) — chỉ đọc video thịnh hành công khai


class Integration(SQLModel, table=True):
    """Khoá API của người dùng. `secret_enc` luôn được mã hoá (Fernet), không bao giờ trả về FE."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    provider: IntegrationProvider = Field(index=True)
    public_id: str  # Page ID hoặc Shopee App ID (không bí mật)
    secret_enc: str  # Page token hoặc Shopee Secret (đã mã hoá)
    display_name: str | None = None  # ví dụ tên Fanpage lấy khi kiểm tra kết nối
    # Kết quả kiểm tra kết nối gần nhất (giữ lại sau khi tải lại trang)
    last_status: str | None = None  # "ok" | "warning" | "error"
    last_message: str | None = None
    last_hint: str | None = None
    last_code: str | None = None
    last_error: str | None = None  # lỗi gốc từ API
    last_latency_ms: int | None = None
    last_details_json: str | None = None
    last_checked_at: datetime | None = None
    updated_at: datetime = Field(default_factory=utcnow)


class ConversionKind(StrEnum):
    PROVISIONAL = "provisional"  # conversionReport (tạm tính)
    VALIDATED = "validated"  # validatedReport (đã đối soát)


class Conversion(SQLModel, table=True):
    """Một dòng sản phẩm trong đơn chuyển đổi Shopee, đã tách Sub ID từ utmContent."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    kind: ConversionKind = Field(index=True)
    conversion_id: str = Field(index=True)
    order_id: str
    item_id: str
    item_name: str
    order_status: str | None = None
    purchase_time: datetime | None = None
    utm_content: str | None = None
    sub_id1: str | None = Field(default=None, index=True)
    sub_id2: str | None = Field(default=None, index=True)
    sub_id3: str | None = None
    sub_id4: str | None = None
    sub_id5: str | None = None
    actual_amount: float = 0
    commission: float = 0  # itemTotalCommission
    synced_at: datetime = Field(default_factory=utcnow)


class BrandKit(SQLModel, table=True):
    """Bộ nhận diện + hồ sơ kênh theo tài khoản: linh vật vẹt và giọng văn của Fanpage."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", unique=True, index=True)
    mascot_name: str = "Vẹt"
    color: str = "#FAD85D"
    accent: str = "#2BB673"
    show_mascot: bool = True
    # Hồ sơ kênh (Fanpage): AI viết ý tưởng / kịch bản theo các thông tin này
    page_name: str = "Vẹt Biết Hết"
    tone: str = "Hóm hỉnh, nói thẳng, câu ngắn; ra vẻ “biết hết” nhưng luôn trung thực"
    audience: str = "Người trẻ 18–35 mua sắm online, thích đồ tiện, giá hợp lý"
    opening: str = "Vẹt biết hết nè!"
    closing: str = "Link Vẹt để ở bình luận đầu tiên nha!"
    avoid_words: str = "rẻ nhất, tốt nhất, cam kết, 100%, chữa khỏi"
    pillars_json: str = (
        '["Vẹt soi giá", "Vẹt so sánh", "Vẹt mách mẹo", "Top 3 Vẹt chọn", "Đừng mua nếu…"]'
    )
    default_voice: str = ""  # trống = giọng mặc định của hệ thống
    favorite_voices: str = "[]"  # giọng đã gắn sao (đưa lên đầu danh sách)
    auto_music: bool = True  # tự chọn nhạc nền theo nội dung (tắt = video mới không có nhạc)
    target_seconds: int = 18
    # Bạn diễn thứ hai (nhân vật tròn tự vẽ) cho cảnh thoại của video nội dung tự do
    friend_name: str = "Mây"
    friend_color: str = "#7CC6FE"
    # Hàng đợi đăng: số Reel/ngày (1..3), khoảng cách tối thiểu giữa 2 Reel, tạm dừng tự đăng
    posts_per_day: int = 2
    min_gap_hours: int = 3
    queue_paused: bool = False
    # Nhà cung cấp AI mặc định: auto (Gemini nếu có khoá, không thì Claude) | gemini | claude
    ai_provider: str = "auto"
    # Brand DNA đang dùng (bản sao của BrandDnaVersion đang bật), đưa vào mọi prompt AI
    dna_json: str | None = None
    dna_version_id: int | None = None
    updated_at: datetime = Field(default_factory=utcnow)


class BrandDnaVersion(SQLModel, table=True):
    """Mỗi lần lưu Brand DNA là một phiên bản; có thể bật lại bản cũ."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    number: int = 1
    source: str = "manual"  # manual | analysis
    note: str = ""
    data_json: str
    created_at: datetime = Field(default_factory=utcnow)


class StockAsset(SQLModel, table=True):
    """Cảnh nền tải từ Pexels / Pixabay, lưu kèm tác giả + nguồn + giấy phép để ghi công."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    provider: str  # pexels | pixabay
    external_id: str = Field(index=True)
    kind: str  # video | image
    file_name: str  # trong data/media/stock/
    width: int = 0
    height: int = 0
    duration: float | None = None
    author: str = ""
    author_url: str = ""
    page_url: str = ""
    license: str = ""
    query: str = ""
    created_at: datetime = Field(default_factory=utcnow)


class Character(SQLModel, table=True):
    """Nhân vật tự vẽ bằng code (vector rig, không ảnh AI): cùng thông số -> cùng một hình.
    Dùng làm người dẫn (host) / bạn diễn (guest) cho video và cả chuỗi video."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    name: str
    species: str = "parrot"  # parrot | cat | dog | owl | bear | robot | cloud
    color: str = "#FAD85D"
    accent: str = "#2BB673"
    accessory: str = "none"  # none | glasses | hat | scarf | bow | headphones | cap
    expression: str = "happy"  # happy | cheeky | calm | excited
    personality: str = ""  # tính cách, cách nói chuyện (đưa vào prompt AI)
    catchphrase: str = ""
    voice: str = ""  # giọng preset VieNeu ("" = giọng mặc định của kênh)
    outfit: str = "none"  # none | tshirt | hoodie | apron | suit | sport | raincoat
    outfit_color: str = "#3A86FF"
    hair: str = "none"  # người que: none | short | spiky | long | bun | curly
    is_host: bool = Field(default=False, index=True)  # người dẫn mặc định của tài khoản
    archived: bool = False
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class Series(SQLModel, table=True):
    """Chuỗi video: cố định nhân vật, bối cảnh, câu mở/kết, đánh số tập."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    name: str
    description: str = ""
    host_id: int | None = Field(default=None, foreign_key="character.id")
    guest_id: int | None = Field(default=None, foreign_key="character.id")
    # Luân phiên bạn diễn theo tập: [id, id, ...] (trống = luôn dùng guest_id)
    guest_rotation_json: str = "[]"
    setting: str = "studio"
    intro: str = ""  # câu mở đầu cố định của chuỗi ("" = câu mở của kênh)
    outro: str = ""  # câu kết cố định ("" = câu kết của kênh)
    pillar: str = ""  # chủ đề kênh mặc định
    stock_mode: str = "auto"  # tự chọn cảnh nền cho các tập: off | auto | pixabay | pexels
    next_episode: int = 1
    kind: str = "chain"  # chain = chuỗi video thường | story = truyện nhiều tập / tập lẻ
    story_json: str = ""  # dữ liệu truyện (reelaff.story): dàn nhân vật, dàn ý, trí nhớ, từng tập
    # Chuỗi giữ thiết lập cho mọi tập: giọng cố định của từng nhân vật ({id: giọng preset},
    # thiếu = giọng của nhân vật), phong cách hình và khung hình ("" = theo từng video)
    voices_json: str = "{}"
    look: str = ""
    aspect: str = ""
    archived: bool = False
    created_at: datetime = Field(default_factory=utcnow)


class AutoRun(SQLModel, table=True):
    """Một lần "Tự động tạo video": ý tưởng -> chọn ý hay nhất -> kịch bản -> chia cảnh ->
    gán mẫu/nhân vật -> giọng -> phụ đề -> dựng -> DỪNG ở "Chờ duyệt" (không bao giờ tự đăng)."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    product_id: int | None = Field(default=None, foreign_key="product.id")
    topic: str = ""
    series_id: int | None = Field(default=None, foreign_key="series.id")
    host_id: int | None = Field(default=None, foreign_key="character.id")
    guest_id: int | None = Field(default=None, foreign_key="character.id")
    pillar: str = ""
    # queued | running | waiting (chờ worker tạo cảnh/dựng) | done | failed | cancelled
    status: str = Field(default="queued", index=True)
    stage: str = "ideas"  # khoá giai đoạn hiện tại (reelaff.auto.STAGES)
    stages_json: str = "{}"  # {stage: {status, detail, at}}
    state_json: str = (
        "{}"  # kết quả trung gian (ý tưởng, kịch bản...) để chạy tiếp sau khởi động lại
    )
    error: str | None = None
    source: str = "rules"  # gemini | claude | rules
    video_id: int | None = Field(default=None, foreign_key="video.id")
    batch_id: str | None = Field(default=None, index=True)
    stock_mode: str = "auto"  # tự chọn cảnh nền: off | auto | pixabay | pexels
    length: str = "medium"  # độ dài nội dung chính: short | medium | long
    preset: str = ""  # "" | stickman_story (Người que kể chuyện) | auto (tự chọn theo nội dung)
    reference_id: int | None = None  # làm từ video mẫu (Xoay mới / áp cấu trúc)
    rewrite: str = "close"  # Bám sát | Cân bằng | Sáng tạo (references/engage.Style)
    next_part: str = "auto"  # Phần sau: auto | yes | no (quy chế kịch bản)
    # làm từ ý tưởng đã lưu: giữ đúng móc mở đầu, hướng và kịch bản của ý tưởng
    idea_id: int | None = None
    voice: str = ""  # giọng người dẫn bạn chọn ("" = giọng của người dẫn / mặc định)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class BgTask(SQLModel, table=True):
    """Tác vụ dài chạy nền trên máy chủ (AI viết, phân tích video mẫu…): chạy tiếp dù người dùng
    chuyển trang, đổi tab hay đóng trình duyệt; kết quả lưu lại để trang mở lại lấy về."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    key: str = Field(
        default="", index=True
    )  # khoá để trang nhận lại kết quả, vd "writer:product:5"
    label: str = ""
    link: str = ""  # trang xem kết quả
    method: str = "POST"
    path: str = ""
    body_json: str = "{}"
    status: str = Field(default="queued", index=True)  # queued | running | done | failed
    result_json: str | None = None
    error: str | None = None
    error_status: int | None = None
    dismissed: bool = False
    # Khoá chống chạy trùng: cùng API + cùng dữ liệu (hoặc header Idempotency-Key)
    idem_key: str = Field(default="", index=True)
    created_at: datetime = Field(default_factory=utcnow)
    started_at: datetime | None = None
    finished_at: datetime | None = None


class Reference(SQLModel, table=True):
    """ "Mẫu tham khảo": cấu trúc học được từ một video mẫu (link YouTube, file tải lên, lời thoại
    dán vào, hoặc video của chính mình). Chỉ lưu phân tích + lời thoại để học cấu trúc;
    không lưu / không dùng lại hình ảnh, âm thanh của video gốc."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    title: str = ""
    source_kind: str = "transcript"  # youtube | upload | transcript | own_video | tiktok | ...
    source_url: str = ""
    attribution: str = ""  # tác giả / tên kênh / tên file gốc
    transcript: str = ""
    duration_s: float | None = None
    cuts: int | None = None
    analysis_json: str = "{}"
    provider: str = "rules"  # gemini | claude | rules
    note: str = ""  # vì sao chỉ phân tích bằng luật / AI lỗi gì
    video_id: int | None = Field(default=None, foreign_key="video.id")
    # Video do chính bạn quay / có quyền dùng: được giữ lại để dùng lại cảnh quay (cắt 9:16, zoom).
    # Không bao giờ áp dụng cho link YouTube / video của người khác.
    own_footage: bool = False
    footage_asset_id: int | None = Field(default=None, foreign_key="stockasset.id")
    created_at: datetime = Field(default_factory=utcnow)


class AutopilotConfig(SQLModel, table=True):
    """ "Lái tự động": tự lên lịch nội dung tuần và tự tạo video tới bước Chờ duyệt.
    Không bao giờ tự đăng khi chưa có người duyệt (luật cứng)."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", unique=True, index=True)
    enabled: bool = False
    paused: bool = False
    per_day: int = 2  # số video mỗi ngày (<= số Reel/ngày của hàng đợi, trần cứng 3)
    product_ratio: int = 70  # % video sản phẩm, còn lại là nội dung tự do
    days_ahead: int = 7  # lên kế hoạch bao nhiêu ngày tới
    lead_days: int = 1  # tạo video trước ngày đăng bao nhiêu ngày
    run_hour: int = 7  # giờ chạy hằng ngày (giờ Việt Nam)
    length: str = "medium"
    stock_mode: str = "auto"
    series_id: int | None = Field(default=None, foreign_key="series.id")
    auto_schedule: bool = True  # video đã DUYỆT thì tự xếp vào giờ đã lên kế hoạch
    # Tự chấm kịch bản (AI) khi tạo tự động: câu mở < ngưỡng thì viết lại câu mở (0 = tắt)
    min_hook_score: int = 0
    # "auto" (tự chọn theo nội dung, mặc định) | "" (mặc định của kênh) | stickman_story
    preset: str = "auto"
    last_run_on: str = ""  # YYYY-MM-DD (giờ VN) của lần chạy hằng ngày gần nhất
    last_run_at: datetime | None = None
    last_note: str = ""
    updated_at: datetime = Field(default_factory=utcnow)


class PlanItem(SQLModel, table=True):
    """Một ô trong lịch nội dung do Lái tự động lập: ngày + giờ đăng dự kiến + nội dung."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    day: str = Field(index=True)  # YYYY-MM-DD giờ Việt Nam
    slot_at: datetime  # giờ đăng dự kiến (UTC)
    kind: str = "product"  # product | free
    product_id: int | None = Field(default=None, foreign_key="product.id")
    topic: str = ""
    pillar: str = ""
    reference_id: int | None = Field(default=None, foreign_key="reference.id")
    reason: str = ""  # vì sao chọn (hiển thị cho người dùng)
    # planned | creating | review | approved | scheduled | published | skipped | failed
    status: str = Field(default="planned", index=True)
    auto_run_id: int | None = Field(default=None, foreign_key="autorun.id")
    video_id: int | None = Field(default=None, foreign_key="video.id")
    error: str | None = None
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class VideoVersion(SQLModel, table=True):
    """Lịch sử phiên bản trong trình chỉnh sửa (tự lưu sau mỗi thay đổi; hoàn tác / khôi phục)."""

    id: int | None = Field(default=None, primary_key=True)
    video_id: int = Field(foreign_key="video.id", index=True)
    label: str = ""
    snapshot_json: str = "[]"
    created_at: datetime = Field(default_factory=utcnow)


class TrendCache(SQLModel, table=True):
    """Kết quả xu hướng đã lấy (giữ 6 giờ để tiết kiệm hạn mức) và số đơn vị hạn mức đã tiêu."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    source: str = Field(default="youtube", index=True)
    key: str = Field(index=True)  # vd. popular:VN:26 | search:VN:7:1:<từ khoá>
    payload_json: str = "[]"
    units: int = 0
    fetched_at: datetime = Field(default_factory=utcnow, index=True)


class ResearchItem(SQLModel, table=True):
    """Lịch sử "Nghiên cứu": mỗi lần quét ngách / phân tích kênh / từ khoá / video / chấm điểm."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    kind: str = Field(index=True)  # videos | niche | channel | compare | keyword | video | score
    title: str = ""
    query: str = ""
    summary: str = ""
    payload_json: str = "{}"
    units: int = 0
    created_at: datetime = Field(default_factory=utcnow, index=True)


class AiUsage(SQLModel, table=True):
    """Một lần gọi AI (Sổ chi phí AI): nhà cung cấp, tính năng, token, chi phí ước tính."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    month: str = Field(index=True)  # YYYY-MM
    provider: str = "gemini"  # gemini | claude
    model: str = ""  # model thật đã trả lời (vd gemini-3.8-flash); trống = dòng cũ chưa ghi
    feature: str = ""  # vd "auto:script", "editor:ai", "writer"
    input_tokens: int = 0
    output_tokens: int = 0
    vnd: float = 0
    ok: bool = True
    idempotency_key: str | None = Field(default=None, index=True)
    result_json: str | None = None  # kết quả đã trả tiền (chỉ lưu khi có khoá idempotency)
    created_at: datetime = Field(default_factory=utcnow)


class AiBudget(SQLModel, table=True):
    """Ngân sách AI mỗi tháng (0 = không giới hạn). Vượt trần -> Lái tự động tạm dừng."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", unique=True, index=True)
    monthly_vnd: float = 0
    warn_percent: int = 80
    hard_stop: bool = False  # vượt trần -> ngừng gọi AI (dùng mẫu có sẵn) cho tới tháng sau
    updated_at: datetime = Field(default_factory=utcnow)


class Brief(SQLModel, table=True):
    """Phiếu sản xuất đang soạn: mọi lối vào (Video mẫu, Xu hướng, Ý tưởng, Sản phẩm…) chỉ điền
    sẵn phiếu này rồi mở cùng một luồng Tạo video; các bước sau đọc lại từ đây."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True, unique=True)
    data_json: str = "{}"
    updated_at: datetime = Field(default_factory=utcnow)


class AssetMeta(SQLModel, table=True):
    """Nhãn / yêu thích / số lần dùng lại của một tài nguyên trong Thư viện tài nguyên chung.
    Tài nguyên nằm ở bảng gốc (video, ảnh sản phẩm, cảnh nền, nhạc, nhân vật, mẫu tham khảo)."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    kind: str = Field(index=True)  # video | product_image | stock | music | character | reference
    ref: str = Field(index=True)  # id trong bảng gốc (ảnh sản phẩm: "<product_id>:<file>")
    tags_json: str = "[]"
    favorite: bool = False
    use_count: int = 0
    last_used_at: datetime | None = None
    updated_at: datetime = Field(default_factory=utcnow)


class ApiToken(SQLModel, table=True):
    """Mã truy cập cho Claude Desktop (MCP cục bộ). Chỉ lưu bản băm; chỉ dùng từ chính máy này
    và chỉ cho các thao tác an toàn (xem, tạo video tới bước Duyệt) — không duyệt, không đăng."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    name: str = "Claude Desktop"
    token_hash: str = Field(index=True)
    prefix: str = ""  # vài ký tự đầu để nhận ra mã
    created_at: datetime = Field(default_factory=utcnow)
    last_used_at: datetime | None = None
    revoked_at: datetime | None = None


class MusicTrack(SQLModel, table=True):
    """Một bài trong Thư viện nhạc nền. user_id trống = thư viện chung (nhạc tự tạo bằng mã /
    nhạc tải từ nguồn được phép). Không có dữ liệu giấy phép thì không được dùng."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int | None = Field(default=None, foreign_key="user.id", index=True)
    slug: str = Field(index=True)  # mã ổn định (vd. gen-ke_chuyen-1)
    list_id: str = Field(
        index=True
    )  # ke_chuyen | hoi_hop | vui_nhon | nhe_nhang | nang_dong | trang_trong
    title: str
    artist: str = ""
    source: str = "generated"  # generated | incompetech | opengameart | upload
    source_url: str = ""
    license_name: str = ""
    license_url: str = ""
    credit_text: str = ""  # bắt buộc ghi khi giấy phép là CC BY
    downloaded_at: datetime = Field(default_factory=utcnow)
    duration: float = 0.0
    bpm: int | None = None
    sha256: str = ""
    file_name: str = ""  # trong data/media/music/
    instrumental: bool = True
    rights_confirmed: bool = False  # bài bạn tải lên: bạn xác nhận có quyền dùng
    created_at: datetime = Field(default_factory=utcnow)


class MusicPref(SQLModel, table=True):
    """Lựa chọn riêng của từng người với một bài: yêu thích, không dùng nữa, lần dùng gần nhất."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    track_id: int = Field(foreign_key="musictrack.id", index=True)
    favorite: bool = False
    banned: bool = False
    use_count: int = 0
    last_used_at: datetime | None = None


class MusicList(SQLModel, table=True):
    """Danh sách nhạc tự tạo của bạn (thêm / bớt bài từ thư viện)."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    name: str
    track_ids_json: str = "[]"
    created_at: datetime = Field(default_factory=utcnow)

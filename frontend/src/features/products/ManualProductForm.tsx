"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { Notice } from "@/components/ui/Feedback";
import { api } from "@/lib/api";
import type { ManualProductInput, Product } from "@/lib/types";

export const MAX_IMAGES = 10;
export const MAX_IMAGE_MB = 5;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Kiểm tra trước ở trình duyệt (máy chủ vẫn kiểm tra lại bằng chữ ký file). */
export function checkFiles(files: File[], existing: number): { ok: File[]; errors: string[] } {
  const ok: File[] = [];
  const errors: string[] = [];
  for (const f of files) {
    if (!TYPES.includes(f.type)) errors.push(`${f.name}: chỉ nhận JPG, PNG hoặc WEBP`);
    else if (f.size > MAX_IMAGE_MB * 1024 * 1024) errors.push(`${f.name}: ảnh quá lớn (tối đa ${MAX_IMAGE_MB} MB)`);
    else if (existing + ok.length >= MAX_IMAGES) errors.push(`${f.name}: mỗi sản phẩm tối đa ${MAX_IMAGES} ảnh`);
    else ok.push(f);
  }
  return { ok, errors };
}

const field = "w-full rounded-xl bg-surface px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/60";

/** Thêm / sửa sản phẩm tự nhập (khi chưa có Shopee Open API) kèm ảnh. */
export function ManualProductForm({
  product,
  onSaved,
  onDone,
  onCancel,
}: {
  product?: Product;
  /** Gọi mỗi khi sản phẩm đổi (lưu, xoá ảnh). */
  onSaved: (p: Product) => void;
  /** Gọi khi bấm lưu thành công, không có ảnh lỗi. */
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [current, setCurrent] = useState<Product | undefined>(product);
  const [pending, setPending] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const imageCount = (current?.images.length ?? 0) + pending.length;

  function pick(list: FileList | null) {
    const { ok, errors: bad } = checkFiles(Array.from(list ?? []), imageCount);
    setPending((p) => [...p, ...ok]);
    setErrors(bad);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function removeImage(name: string) {
    if (!current) return;
    try {
      const p = await api.deleteProductImage(current.id, name);
      setCurrent(p);
      onSaved(p);
    } catch (e) {
      setErrors([(e as Error).message]);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body: ManualProductInput = {
      name: String(f.get("name") || "").trim(),
      price: Number(f.get("price") || 0),
      product_link: String(f.get("product_link") || "").trim() || null,
      aff_link: String(f.get("aff_link") || "").trim() || null,
      shop_name: String(f.get("shop_name") || "").trim(),
      description: String(f.get("description") || "").trim(),
    };
    setBusy(true);
    setErrors([]);
    try {
      let p = current ? await api.updateProduct(current.id, body) : await api.createManualProduct(body);
      setCurrent(p);
      if (pending.length) {
        const res = await api.uploadProductImages(p.id, pending);
        p = res.product;
        setCurrent(p);
        setErrors(res.errors);
        setPending([]);
        if (res.errors.length) {
          onSaved(p);
          return; // để người dùng đọc lỗi ảnh
        }
      }
      onSaved(p);
      onDone?.();
    } catch (err) {
      setErrors([(err as Error).message]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="animate-pop space-y-3 rounded-2xl bg-surface-2 p-4" aria-label={current ? "Sửa sản phẩm" : "Thêm sản phẩm thủ công"}>
      {errors.map((m) => (
        <Notice key={m} kind="error">
          {m}
        </Notice>
      ))}
      <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
        <label className="space-y-1">
          <span className="text-xs text-muted">Tên sản phẩm *</span>
          <input name="name" required minLength={2} maxLength={120} defaultValue={current?.name} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted">Giá (đ) *</span>
          <input name="price" type="number" required min={0} step={1000} defaultValue={current?.price ?? ""} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted">Link sản phẩm trên Shopee</span>
          <input name="product_link" type="url" maxLength={500} placeholder="https://shopee.vn/..." defaultValue={current?.product_link ?? ""} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted">Tên shop</span>
          <input name="shop_name" maxLength={120} defaultValue={current?.shop_name ?? ""} className={field} />
        </label>
      </div>
      <label className="block space-y-1">
        <span className="text-xs text-muted">Link tiếp thị (dán từ affiliate.shopee.vn, chỉ để ở bình luận đầu tiên)</span>
        <input name="aff_link" type="url" maxLength={500} placeholder="https://s.shopee.vn/..." defaultValue={current?.aff_link ?? ""} className={field} />
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-muted">Mô tả / điểm nổi bật (bạn đã dùng thử thấy thật)</span>
        <textarea name="description" rows={3} maxLength={2000} defaultValue={current?.description ?? ""} className={field} />
      </label>

      <div className="space-y-2">
        <span className="text-xs text-muted">
          Ảnh sản phẩm ({imageCount}/{MAX_IMAGES}) · JPG, PNG, WEBP, tối đa {MAX_IMAGE_MB} MB/ảnh · ảnh đầu là ảnh chính
        </span>
        <div className="flex flex-wrap gap-2">
          {current?.images.map((img, i) => (
            <div key={img.name} className="relative size-20 overflow-hidden rounded-xl bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt={`Ảnh ${i + 1}`} className="h-full w-full object-cover" />
              <button type="button" aria-label={`Xoá ảnh ${i + 1}`} onClick={() => void removeImage(img.name)} className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/70 text-white hover:bg-danger">
                <X size={14} />
              </button>
            </div>
          ))}
          {pending.map((f, i) => (
            <div key={`${f.name}-${i}`} className="relative grid size-20 place-items-center rounded-xl border border-dashed border-primary/60 bg-surface p-1 text-center text-[10px] text-muted">
              <span className="line-clamp-3 break-all">{f.name}</span>
              <button type="button" aria-label={`Bỏ ${f.name}`} onClick={() => setPending((p) => p.filter((_, j) => j !== i))} className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/70 text-white">
                <X size={12} />
              </button>
            </div>
          ))}
          {imageCount < MAX_IMAGES && (
            <label className="grid size-20 cursor-pointer place-items-center rounded-xl border border-dashed border-surface bg-surface text-muted hover:text-primary">
              <ImagePlus size={22} aria-hidden />
              <span className="sr-only">Chọn ảnh sản phẩm</span>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" aria-label="Chọn ảnh sản phẩm" onChange={(e) => pick(e.target.files)} />
            </label>
          )}
        </div>
      </div>

      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent disabled:opacity-60">
          {busy && <Loader2 size={14} className="animate-spin" />}
          {busy ? "Đang lưu..." : current ? "Lưu thay đổi" : "Thêm sản phẩm"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-full bg-surface px-4 py-2 text-sm hover:brightness-125">
            Đóng
          </button>
        )}
      </div>
    </form>
  );
}

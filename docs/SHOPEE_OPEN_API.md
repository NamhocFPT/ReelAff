# Shopee Affiliate Open API — ghi chú nghiệp vụ

- **Nguồn:** Open API Explorer V2 công khai, https://open-api.affiliate.shopee.vn/explorer/v2 (đọc ngày 2026-12-16).
  Trang https://affiliate.shopee.vn/open_api/home cần đăng nhập Shopee nên chưa đọc được.
- **Trạng thái tài khoản:** đã đăng ký, đang chờ duyệt. Khi có AppId/Secret thì điền `SHOPEE_APP_ID`, `SHOPEE_SECRET` vào `.env`.
- **Chưa có trong Explorer:** giới hạn tần suất gọi (rate limit), danh sách mã lỗi, giới hạn khoảng thời gian của báo cáo.
  Cần xem lại trong tài liệu sau đăng nhập.

## Kết nối

| Mục | Giá trị |
|-----|---------|
| Endpoint | `POST https://open-api.affiliate.shopee.vn/graphql` (GraphQL, body `{"query": "..."}`) |
| Header | `Content-Type: application/json` |
| Xác thực | `Authorization: SHA256 Credential={AppId}, Timestamp={unix giây}, Signature={sig}` |
| Chữ ký | `sig = sha256_hex(AppId + Timestamp + payload + Secret)`, trong đó `payload` là **đúng chuỗi body JSON** gửi đi |

Công thức chữ ký đã được kiểm bằng ví dụ cURL của Explorer (test `test_shopee_signature_matches_official_explorer_sample`).
Code ở `backend/src/reelaff/products/shopee.py`.

**Phân trang:** `page` + `limit`, hoặc `scrollId`. `scrollId` **chỉ sống 30 giây**: nếu 2 lần gọi cách nhau quá 30 giây, con trỏ hết hạn
và phải truy vấn lại từ đầu. Worker đồng bộ báo cáo phải lấy hết các trang liên tục, không được dừng giữa chừng.

## Danh sách API

### Query

| API | Mục đích | Tham số chính | Trường trả về quan trọng |
|-----|----------|---------------|--------------------------|
| `productOfferV2` | Tìm/lọc sản phẩm có hoa hồng | `keyword`, `listType` (0 ALL, 1 HIGHEST_COMMISSION, 2 TOP_PERFORMING, 3 LANDING_CATEGORY, 4 DETAIL_CATEGORY, 5 DETAIL_SHOP, 6 DETAIL_COLLECTION), `matchId`, `sortType` (1 liên quan, 2 bán chạy, 3 giá giảm, 4 giá tăng, 5 hoa hồng giảm), `itemId`, `shopId`, `productCatId`, `isAMSOffer`, `isKeySeller`, `page`, `limit` | `itemId`, `productName`, `price`/`priceMin`/`priceMax`, `commissionRate` (chuỗi "0.0123" = 1,23%), `commission` (= giá × tỉ lệ), `appNewRate`/`appExistRate`/`webNewRate`/`webExistRate`, `sellerCommissionRate`, `shopeeCommissionRate`, `sales`, `ratingStar`, `priceDiscountRate`, `imageUrl`, `productLink`, `offerLink`, `shopId`, `shopName`, `shopType`, `productCatIds`, `periodStartTime`/`periodEndTime` |
| `shopOfferV2` | Shop có chương trình hoa hồng | `keyword`, `shopType[]` (1 Mall, 2 Preferred, 3 Cross-border), `sortType` (1 mới cập nhật, 2 hoa hồng cao, 3 shop phổ biến), `sellerCommCoveRatio`, `shopId`, `isKeySeller` | `commissionRate`, `shopName`, `offerLink`, `remainingBudget` (0 không giới hạn, 1 rất thấp, 2 thấp, 3 bình thường), `sellerCommCoveRatio`, `bannerInfo`, `periodStartTime`/`periodEndTime` |
| `shopeeOfferV2` | Chiến dịch của Shopee (theo bộ sưu tập / danh mục) | `keyword`, `sortType` (1 mới nhất, 2 hoa hồng cao) | `offerName`, `offerType` (1 collection, 2 category), `categoryId`, `collectionId`, `commissionRate`, `offerLink`, thời gian hiệu lực |
| `conversionReport` | Báo cáo chuyển đổi (đơn phát sinh từ link) | `purchaseTimeStart/End`, `completeTimeStart/End` (unix), `orderStatus` (UNPAID, PENDING, COMPLETED, CANCELLED), `buyerType` (NEW, EXISTING), `device` (APP, WEB), `fraudStatus`, `shopId`, `productId`, `orderId`, `campaignType`, `limit`, `scrollId` | Cấp chuyển đổi: `clickTime`, `purchaseTime`, `conversionId`, **`utmContent`** (chứa Sub ID), `totalCommission`, `netCommission`, `sellerCommission`, `shopeeCommissionCapped`, `buyerType`, `device`, `referrer`. Cấp đơn: `orderId`, `orderStatus`. Cấp sản phẩm: `itemId`, `itemName`, `itemPrice`, `actualAmount`, `refundAmount`, `qty`, `itemTotalCommission`, `fraudStatus`, `itemNotes`, `completeTime` |
| `validatedReport` | Báo cáo **đã đối soát** theo đợt | `validationId` (bắt buộc), `limit`, `scrollId` | Giống `conversionReport` (gồm `utmContent`, `netCommission`...) |
| `listItemFeeds` | Danh sách feed sản phẩm hằng ngày | `feedMode` (FULL / DELTA) | `datafeedId` (dạng `{id}_{mode}_{YYYYMMDD}`), `datafeedName`, `totalCount`, `date` |
| `getItemFeedData` | Tải dữ liệu feed | `datafeedId`, `offset`, `limit` (tối đa 500) | `rows[].columns` (JSON), `rows[].updateType` (NEW, UPDATE, DELETE khi DELTA), `pageInfo.hasMore` |

Trường đánh dấu DEPRECATED (không dùng nữa): `checkoutId`, `conversionStatus`, `grossCommission`, `cappedCommission`,
`estimatedTotalCommission`, `itemCommission`, `categoryLv*Name`. Dùng `orderId`, `orderStatus`, `totalCommission`/`netCommission`, `globalCategoryLv*Name` thay thế.

### Mutation

| API | Mục đích | Input | Output |
|-----|----------|-------|--------|
| `generateShortLink` | Tạo link aff rút gọn | `originUrl` (bắt buộc), `subIds: [String]` (**tối đa 5 Sub ID**, nằm trong utm content) | `shortLink`, `longLink` |
| `generateBatchShortLink` | Tạo tối đa **50 link** một lần | `links: [{originUrl, subIds}]` | `total`, `successCount`, `links[]{originUrl, shortLink, longLink, success, errorMessage}` |

## Hệ quả cho nghiệp vụ ReelAff

1. **Quy ước Sub ID (5 ô).** Mỗi Reel tạo link riêng bằng `generateShortLink`, với `subIds`:

   | Ô | Ý nghĩa | Ví dụ |
   |---|---------|-------|
   | sub1 | kênh | `fbreel` |
   | sub2 | mã Reel | `r0126` |
   | sub3 | template | `reviewnhanh` |
   | sub4 | biến thể hook / A-B | `h2` |
   | sub5 | giọng đọc | `haidang` |

   Báo cáo đọc lại từ `utmContent` trong `conversionReport` → đo hiệu quả theo Reel, template, hook, giọng.
   (Định dạng chính xác của `utmContent` sẽ xác nhận khi có dữ liệu thật; chỉ dùng chữ thường, số, không dấu.)
2. **Link aff ở bình luận đầu** = `shortLink`. Lưu cả `longLink` để kiểm tra.
3. **Chọn sản phẩm:** dùng `productOfferV2` với `listType=2` (TOP_PERFORMING) hoặc `sortType=5` (hoa hồng cao),
   lọc thêm theo `sales`, `ratingStar`, `priceDiscountRate`, và chỉ chọn sản phẩm còn hiệu lực (`periodEndTime`).
   Điểm ưu tiên gợi ý: hoa hồng/đơn (`commission`) × độ bán chạy × đánh giá.
4. **Chiến dịch shop:** `shopOfferV2.remainingBudget` thấp (1–2) thì hoa hồng có thể sắp dừng → tránh lên lịch Reel xa.
5. **Báo cáo 2 tầng:**
   - `conversionReport`: số **tạm tính**, có đơn PENDING/CANCELLED/FRAUD. Đồng bộ hằng ngày theo `purchaseTime`.
   - `validatedReport`: số **đã chốt** theo `validationId` (đợt đối soát). Dùng cho doanh thu thật.
   - Dashboard nên tách "hoa hồng tạm tính" và "hoa hồng đã duyệt"; dùng `netCommission` (sau phí MCN) làm số chính.
6. **Đồng bộ danh mục số lượng lớn:** thay vì gọi tìm kiếm nhiều lần, dùng `listItemFeeds` + `getItemFeedData`
   (FULL lần đầu, DELTA hằng ngày, 500 dòng/trang) để lưu bảng sản phẩm cục bộ.
7. **Phân trang `scrollId` 30 giây:** job báo cáo phải chạy liền mạch, có retry từ đầu khi con trỏ hết hạn.

## Việc cần làm khi được duyệt API (Phase 3)

- [ ] Điền AppId/Secret, gọi thử `productOfferV2` bằng Explorer và bằng `ShopeeOpenApiClient`.
- [ ] Thêm `generate_short_link(origin_url, sub_ids)` + lưu `shortLink` vào `Product`/`Video`.
- [ ] Bảng `Conversion` + job đồng bộ `conversionReport` hằng ngày; ánh xạ `utmContent` → Reel.
- [ ] Hỏi/kiểm tra rate limit và mã lỗi trong tài liệu sau đăng nhập.

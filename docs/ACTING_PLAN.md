# Kế hoạch "diễn xuất người que"

> Mục tiêu: người que diễn sinh động như các Shorts người que làm tốt. Nhân vật đổi nét mặt, đổi tư thế
> trong một câu, chuyển động mượt, hai nhân vật tác động nhau, máy quay nhấn cao trào.
>
> Chỉ là kế hoạch, chưa sửa code. Số dòng lấy từ code ngày 2026-12-31.
> Không gọi AI trả phí khi làm và test (dùng kịch bản giả lập, giọng VieNeu và Remotion trên máy).

---

## 1. Hiện trạng (đọc từ code)

| Phần | Hiện có | Nơi trong code |
|---|---|---|
| Cảm xúc | Kịch bản có 6 nhãn: happy, neutral, surprised, sad, excited, sleepy. Khi vẽ chỉ còn **4 kiểu mặt** (happy, calm, cheeky, excited); neutral, sad, sleepy dùng chung "calm" | `video/src/acting/catalog.json` (`emotions`), `video/src/acting/ActingScene.tsx:60` (`EXPRESSION`), `video/src/mascot/Character.tsx:16` |
| Mắt / lông mày / miệng | Mắt luôn là chấm, có chớp, to hơn chỉ khi "surprised". Lông mày: 3 kiểu. Miệng: cười, mấp máy theo chữ, mếu chỉ khi hành động "sad" | `video/src/mascot/Stickman.tsx:141-181` |
| Hành động | 53 hành động + 18 tư thế. Mỗi cái là 1 tư thế, tay chân đung đưa lặp theo sóng sin | `catalog.json` (`actions`), `video/src/mascot/pose.ts:3`, `video/src/mascot/stickRig.ts` |
| Trong một cảnh | **1 hành động, lặp suốt cảnh** | `ActingScene.tsx:190-192` |
| Giữa hai cảnh | Đổi tư thế **ngay lập tức**, không có khung chuyển tiếp | `ActingScene.tsx`, `stickRig.ts` (`stickPose`) |
| Chuyển động thân | Có theo hành động: sway, jump, slump, bounce, bob, type, shake | `video/src/acting/motion.ts` (`motionAt`) |
| Máy quay | Mỗi cảnh một kiểu: static, zoom_in, zoom_out, pan_left, pan_right. Không zoom vào mặt, không rung khung | `motion.ts:45` (`cameraAt`), `ActingScene.tsx:200` |
| Hai nhân vật | Mỗi người diễn riêng, không tác động nhau | `ActingScene.tsx`, `video/src/acting/layout.ts` |
| Hiệu ứng quanh nhân vật | Dấu ? khi suy nghĩ, vài hạt lấp lánh | `video/src/acting/particles.tsx` |
| Chọn cảm xúc / hành động | Backend gán 1 emotion + 1 action mỗi cảnh | `backend/src/reelaff/storyboard/acting.py:34, 234` |

## 2. Khoảng cách so với một Shorts người que làm tốt

1. Đổi tư thế nhiều lần trong một câu (đứng → giật mình → ôm đầu). Hiện 1 tư thế mỗi cảnh.
2. Chuyển mượt giữa hai tư thế (có khung chuyển tiếp). Hiện nhảy thẳng.
3. Nét mặt đổi theo câu / chữ (cười → hoảng → khóc). Hiện 1 nét mặt mỗi cảnh.
4. Cảm xúc mạnh: giận, sợ, xấu hổ, khóc. Mắt to / xoáy / nhắm chặt, nước mắt, mồ hôi, đỏ mặt, miệng há to, nghiến răng.
5. Diễn bằng cả người: ngả theo nhịp nói, co giãn khi nhảy / ngã, bị đẩy lùi, run khi sợ.
6. Hai nhân vật tác động nhau: đưa đồ, đẩy, ôm, đập tay, chỉ vào nhau, quay mặt về phía nhau khi nói.
7. Máy quay theo cao trào: zoom nhanh vào mặt, rung khung khi va chạm.
8. Dấu hiệu truyện tranh: !, ?, !?, đường tốc độ, đường giận (gân), chữ tượng thanh.

---

## 3. Các pha

Mỗi pha khoảng 1 ngày. Mỗi pha có test (vitest cho video, pytest cho backend) và dựng thử một video ngắn bằng
kịch bản giả lập, xem ảnh chụp trước khi coi là xong.

### Pha A: Bộ cảm xúc đầy đủ (mắt, lông mày, miệng)
- **Nâng nét "chi tiết"** (bạn đã chọn): mắt to hơn có chấm sáng, nước mắt chảy thành dòng; lông mày rõ cảm xúc;
  má đỏ / giọt mồ hôi khi cảm xúc cần; **bàn tay vẽ thành hình** (nắm, xoè, chỉ) thay vì đầu nét; tư thế thân rõ ràng hơn
  (gục, ưỡn, co rúm). Thân vẫn là người que, nhưng có cá tính và trang phục hơn: thẻ đeo, túi, áo khoác, cà vạt
  (dùng trang phục / đạo cụ đã có: `video/src/mascot/Outfit.tsx`, `video/src/acting/props.tsx`).
- **Làm gì**: mở rộng lên khoảng 12 cảm xúc: vui, bình thường, ngạc nhiên, buồn, phấn khích, buồn ngủ, **giận, sợ, xấu hổ, khóc, tự tin, bối rối**.
  Mỗi cảm xúc có bộ riêng: mắt (chấm / to / cong / nhắm / xoáy), lông mày (góc, độ cao), miệng (cười, mếu, há, nghiến, méo),
  phụ (nước mắt, mồ hôi, má đỏ, gân giận). Bỏ việc gộp neutral / sad / sleepy chung một mặt.
- **File**: `video/src/mascot/Stickman.tsx`, `video/src/mascot/face.ts` (mới, hàm thuần: cảm xúc → hình mặt), `video/src/mascot/Character.tsx`,
  `video/src/acting/catalog.json`, `video/src/acting/ActingScene.tsx:60`, `backend/src/reelaff/storyboard/acting.py` (nhận nhãn mới, từ khoá tiếng Việt → cảm xúc).
- **Test**: mỗi cảm xúc ra hình mặt khác nhau (không trùng); backend: "tức quá" → giận, "sợ" → sợ.
- **Xong khi**: ảnh 12 mặt cạnh nhau phân biệt được bằng mắt; test qua.

### Pha B: Chuyển mượt giữa tư thế
- **Làm gì**: khi đổi tư thế, nội suy góc khớp trong khoảng 6–8 khung hình (có nảy nhẹ), thay vì nhảy thẳng.
- **File**: `video/src/mascot/stickRig.ts` (hàm `blendPose(a, b, k)`), `video/src/mascot/pose.ts`.
- **Test**: ở k=0 ra đúng tư thế A, ở k=1 ra đúng tư thế B, không có khớp nhảy quá X độ giữa hai khung liền nhau.
- **Xong khi**: dựng thử 2 cảnh liền nhau, ảnh từng khung cho thấy tay chân đi dần.

### Pha C: Chuỗi tư thế và nét mặt trong một câu + luật đa dạng cảnh
- **Làm gì**: một cảnh có thể có **nhịp diễn** (beats): danh sách (thời điểm, tư thế / hành động, cảm xúc),
  bám theo thời gian từng chữ của giọng đọc (đã có `TimedWord` cho mấp máy miệng). Ví dụ: chữ "bỗng" → giật mình + ngạc nhiên.
  Mỗi lần đổi nhịp dùng chuyển mượt của pha B.
- **File**: `video/src/acting/ActingScene.tsx`, `video/src/acting/beats.ts` (mới), schema cảnh trong video,
  `backend/src/reelaff/storyboard/acting.py` (sinh nhịp diễn từ lời bằng luật: từ khoá, dấu câu "!" "?", tối đa 3 nhịp mỗi câu).
- **Test**: hàm thuần chọn nhịp tại thời điểm t; backend sinh đúng số nhịp, không quá 3 nhịp / câu; cảnh cũ không có nhịp vẫn chạy như trước.
- **Xong khi**: một câu "Đang ăn thì bỗng mất điện!" ra 2–3 tư thế + 2 nét mặt trong cùng cảnh.
- **Luật đa dạng cảnh** (làm cùng pha này): xem mục 6. File thêm: `backend/src/reelaff/storyboard/visual_match.py`
  (`stage_allowed` dòng 369, `action_home` dòng 387, `topic_stage` dòng 403), `backend/src/reelaff/storyboard/acting.py`
  (`fit_all` dòng 370), `video/src/acting/motion.ts` (khung hình mới).

### Pha D: Diễn bằng cả người
- **Làm gì**: ngả người theo nhịp nói (theo âm lượng / chữ), nảy nhẹ khi nhấn chữ, co giãn (squash & stretch) khi nhảy / ngã,
  run khi sợ, lùi lại khi bị đẩy / bất ngờ.
- **File**: `video/src/acting/motion.ts`, `video/src/mascot/Stickman.tsx` (biến dạng nhẹ theo trục), `video/src/mascot/stickRig.ts`.
- **Test**: biên độ nằm trong giới hạn (không lệch khỏi khung, chân không xuyên sàn).
- **Xong khi**: dựng thử thấy nhân vật "sống" ngay cả khi chỉ đứng nói.

### Pha E: Hai nhân vật tác động nhau
- **Làm gì**: hành động đôi: đưa đồ, đẩy, ôm, đập tay, chỉ vào người kia, quay mặt về phía người đang nói,
  phản ứng khi người kia nói (gật, nhíu mày).
- **File**: `video/src/acting/layout.ts`, `video/src/acting/ActingScene.tsx`, `video/src/acting/catalog.json` (hành động đôi),
  `backend/src/reelaff/storyboard/acting.py` (chọn hành động đôi khi lời có "đưa", "ôm", "đẩy"...).
- **Test**: vị trí tay hai người gặp nhau trong khoảng sai số; người nghe luôn quay về người nói.
- **Xong khi**: cảnh đưa đồ: đồ đi từ tay người này sang tay người kia, không nhảy.

### Pha F: Máy quay nhấn cao trào
- **Làm gì**: thêm `punch_in` (zoom nhanh vào mặt), `shake` (rung khung khi va chạm / hét), `whip` (lia nhanh).
  Tự dùng khi có cảm xúc mạnh hoặc dấu "!" ở cuối câu; tối đa 1 lần mỗi cảnh.
- **File**: `video/src/acting/motion.ts` (`cameraAt`), `catalog.json` (`cameras`), `ActingScene.tsx:200`, `acting.py`.
- **Test**: zoom vào đúng vùng đầu nhân vật; rung ≤ 0,3 giây.
- **Xong khi**: ảnh chụp cho thấy mặt chiếm phần lớn khung lúc cao trào.

### Pha G: Dấu hiệu truyện tranh
- **Làm gì**: !, ?, !?, đường tốc độ, gân giận, giọt mồ hôi bay, chữ tượng thanh ("BỤP", "VÚT").
  Chữ tượng thanh dùng font đã được bạn duyệt (bộ 4 font OFL / Apache).
- **File**: `video/src/acting/particles.tsx`, `video/src/acting/marks.tsx` (mới), `ActingScene.tsx`.
- **Test**: mỗi dấu chỉ hiện trong nhịp tương ứng, tối đa 1 dấu cùng lúc mỗi nhân vật.
- **Xong khi**: dựng thử một cảnh giận + một cảnh ngạc nhiên có dấu đúng chỗ.

### Thứ tự đề xuất
A → B → C (lớn nhất về cảm giác "sống") → D → F → G → E (khó nhất, làm sau cùng).

Một số phần trùng với 6 ý từ bộ skill 2D đã chọn (chữ nảy theo từ khoá, dấu đóng, âm thanh). Phần đó làm một lần,
dùng chung cho cả hai.

---

## 4. Cần bạn gửi để quyết

Mình không xem được link YouTube Shorts bạn gửi (không tải video về). Để làm đúng kiểu bạn thích, bạn gửi giúp:
1. **5–10 ảnh chụp màn hình** từ video đó, ở các lúc nhân vật đổi nét mặt / tư thế rõ nhất.
2. Hoặc mô tả ngắn: nhân vật làm gì, nét mặt ra sao ở mỗi đoạn.
3. Bạn thích nét **đơn giản** (vài nét như hiện nay) hay **chi tiết hơn** (mắt to, má đỏ, tay có bàn tay)?
4. Mức "mạnh tay": nhiều hiệu ứng / rung / zoom kiểu hài, hay nhẹ nhàng kiểu kể chuyện?

Ảnh chỉ dùng để tham khảo cách diễn. Mình không sao chép hình, nhân vật hay phong cách nhận diện của video đó.

---

## 5. Theo 3 ảnh mẫu bạn gửi

Mình không mở được ảnh trực tiếp trên máy. Phần này dựa trên mô tả 3 ảnh:
- người que vừa khóc vừa ăn cơm trên ghế dài, trong xưởng màu xám;
- người que bước xuống xe buýt vàng, đường phố đêm mưa;
- bóng đen đi vào cửa nhà máy, chữ "12 giờ. Một ngày. Một kiếp người."

Ảnh chỉ để tham khảo cách diễn và bố cục. Mình không sao chép hình vẽ của video đó.

### 5a. Vẽ bằng code (miễn phí, làm trong các pha trên)
| Thứ cần có | Pha |
|---|---|
| Mặt khóc có nước mắt chảy, miệng méo | A |
| Vạch rung quanh người (đang nức nở), giọt mồ hôi | A, G |
| Hơi nóng bốc lên từ hộp cơm | G |
| Hộp cơm + đôi đũa (đạo cụ cầm tay), động tác gắp ăn | E (đạo cụ), C (chuỗi tư thế vừa ăn vừa khóc) |
| Ghế dài | đạo cụ mới trong `video/src/acting/props.tsx` |
| Bóng đen (người que tô kín màu tối, ngược sáng) | kiểu vẽ mới trong `video/src/mascot/Stickman.tsx` |
| Chữ lớn giữa màn hình kiểu "câu kết" (hiện từng cụm) | trùng ý 1 của bộ skill 2D (chữ nảy theo giọng đọc) |
| Rung dọc nhẹ cả khung (cảm giác nặng nề / nức nở) | F (máy quay) |
| Mưa: các vệt chéo rơi | G (hiệu ứng), `video/src/acting/particles.tsx` |

### 5b. Cần ảnh nền do AI vẽ (Gemini, tốn tiền)
Các nền chi tiết khó vẽ đẹp bằng code:
- phòng xưởng có đinh tán, biển hiệu;
- phố đêm có xe buýt và mặt đường ướt phản chiếu đèn;
- cửa nhà máy ban đêm.

App đã có "Tạo ảnh AI" (Gemini), giá khoảng **1.750đ/ảnh** (`docs/USER_GUIDE.md:143`).

| Cách dùng | Số ảnh | Ước tính / video |
|---|---|---|
| 3 nền chính, dùng lại cho nhiều cảnh | 3 | ~5.250đ |
| Mỗi cảnh một nền riêng (8 cảnh) | 8 | ~14.000đ |

Nền đã vẽ được lưu vào Kho tài nguyên và dùng lại cho các tập sau của cùng chuỗi, nên tập sau gần như không tốn thêm.

**Luật cho ảnh nền AI**:
- không có người thật, không thương hiệu / logo, không ảnh sản phẩm;
- xe buýt kiểu chung chung, không hãng xe nào;
- không bắt chước nét vẽ của video mẫu;
- chỉ tạo khi bạn bấm (hoặc khi Lái tự động được bật với trần chi phí, xem AUTOMATION_PLAN.md);
- không tạo khi đang phát triển / test (dùng nền vẽ bằng code thay thế).

---

## 6. Phong cách mục tiêu và độ đa dạng cảnh

### 6.1 Phong cách: "chi tiết", giọng kể **kịch tính / cảm xúc** (mặc định, chờ bạn xác nhận)
- Nét: như pha A ở trên (mắt to có chấm sáng, nước mắt, bàn tay có hình, má đỏ / mồ hôi, trang phục có cá tính).
- Giọng kể mặc định theo video mẫu: **kịch tính, cảm xúc** (buồn, nặng nề, có cao trào). Đây là mặc định;
  bạn chưa trả lời câu "hài hay nhẹ nhàng", nên khi bạn chọn khác thì đổi bộ mặc định.

### 6.2 Luật đa dạng cảnh cho mỗi video
- Ít nhất **5 nơi chốn khác nhau** và **6 kiểu khung hình khác nhau**:
  1. toàn cảnh (wide)
  2. trung cảnh (medium)
  3. cận mặt (close-up)
  4. góc thấp (low angle)
  5. qua vai (over-the-shoulder)
  6. chia khung (split)
- **Không quá 2 cảnh liền nhau** cùng nơi chốn hoặc cùng khung hình.
- Bộ chia cảnh chọn **nơi mới / khung mới** mỗi khi lời có gợi ý (vd "về nhà", "ra đường", "ở xưởng").
  Chỉ dùng lại nơi cũ khi có lý do: cùng một sự việc kéo dài, hoặc nhân vật quay lại nơi đó. Lý do được ghi vào cảnh để bạn xem.
- Video quá ngắn (dưới 6 cảnh) thì hạ yêu cầu theo số cảnh, nhưng vẫn giữ luật "không quá 2 cảnh liền nhau".
- Đổi so với hiện nay: `action_home` hiện **gom** các cảnh về một nơi khi chủ đề có một nơi chính (để đỡ trống).
  Luật mới vẫn giữ một nơi chính, nhưng xen nơi khác và đổi khung để đủ đa dạng.
- Nơi chốn có sẵn hiện là các sân khấu vẽ bằng code (`video/src/acting/stages.tsx`). Nơi chi tiết hơn (xưởng, phố đêm…)
  dùng ảnh nền AI theo mục 5b, chỉ khi bạn cho phép và trong trần chi phí.
- **Test**: kịch bản 8 cảnh giả lập ra ≥ 5 nơi, ≥ 6 khung, không có 3 cảnh liền cùng nơi / cùng khung;
  kịch bản 4 cảnh không lỗi.

### 6.3 Thứ tự pha (cập nhật)
A (cảm xúc + nâng nét chi tiết) → B (chuyển mượt) → C (nhiều tư thế trong một câu + luật đa dạng cảnh)
→ D (diễn bằng cả người) → F (máy quay, thêm khung góc thấp / qua vai / chia khung) → G (dấu truyện tranh) → E (hai nhân vật tác động nhau).

### 6.4 Còn chờ bạn
- Câu 1: ảnh chụp thêm (nếu có) để so cách diễn từng đoạn.
- Câu 3: giữ **kịch tính / cảm xúc** làm mặc định, hay muốn hài / nhẹ nhàng?

# D-Video Studio

Giao diện web tiếng Việt để dựng video bằng code, chạy hoàn toàn trên máy. Preview và MP4 dùng chung một Canvas renderer. Không cần API key, không tự gọi dịch vụ AI.

## Khởi chạy trên Windows

Nhấp đúp **`start-studio.cmd`** ở thư mục gốc repository, rồi mở **http://127.0.0.1:4317**. Giữ cửa sổ lệnh mở khi sử dụng; Ctrl+C để dừng.

Hoặc chạy từ terminal:

```powershell
cd F:\Dater\D-Video\studio
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Yêu cầu Node.js 22.12+. Dependency `ffmpeg-static` tải FFmpeg cho máy khi cài npm. Có thể dùng FFmpeg riêng bằng biến môi trường `FFMPEG`. Nếu npm của bạn chặn install script của `ffmpeg-static`, kiểm tra rồi cho phép riêng package này bằng `npm install-scripts approve ffmpeg-static` và chạy `npm rebuild ffmpeg-static`.

## Cách dùng

Thanh **Code Engine** phía trên có đủ **B1–B9** theo repository. Nhấp một phong cách để xem mô tả và mở đúng tài liệu hướng dẫn; có thể chuyển bằng phím trái/phải, Home/End. Lựa chọn được nhớ trong trình duyệt. Thanh này hiện dùng để chọn phong cách tham khảo, chưa thay đổi renderer hay nội dung dự án; preview và xuất MP4 vẫn dùng Canvas Engine, trạng thái **Chưa nối pipeline** được hiển thị rõ.

1. Chọn **Mẫu video** để tạo dự án: explainer, typography, product hoặc canvas trắng. Chọn ngang 16:9 hoặc dọc 9:16 ngay từ đầu.
2. Chọn cảnh bên trái. Sửa thời lượng, màu nền, phụ đề ở bảng phải. Thêm văn bản, nhân vật code, hình khối hoặc ảnh của bạn.
3. Chọn một lớp trong danh sách hoặc trên canvas. Kéo để di chuyển; chỉnh cỡ chữ, vị trí, màu và chuyển động trong bảng thuộc tính.
4. Mở **Âm thanh** để tải giọng đọc và nhạc nền. Chọn âm lượng từng track. Nhạc nền lặp đến hết video; giọng đọc giữ nguyên tốc độ. File dài hơn video được cắt ở cuối. Chưa thêm audio thì xuất video không có âm thanh.
5. Mở **Mã nguồn** để chỉnh JSON. Dữ liệu được kiểm tra bằng cùng schema với server; JSON không thực thi JavaScript hoặc shell.
6. **Lưu dự án** để ghi vào máy; mở lại ở biểu tượng thư mục. **Xuất video** tạo MP4 H.264, audio AAC khi có track. Xem video và tải về ngay trong hộp thoại.

Ctrl+S lưu, Space phát/dừng, Ctrl+Z hoàn tác, Ctrl+Shift+Z làm lại, Delete xóa lớp đang chọn. Chọn tên dự án ở thanh trên để đổi tên. Trong cài đặt có tùy chọn 720p/1080p, 24/30/60 FPS và tải file JSON.

## Phạm vi bản đầu

- Canvas Engine riêng, không thay đổi các runtime hay quy trình duyệt B1–B9. Nhân vật code và mẫu Studio **không phải** bản tái tạo phong cách mẫu đã được duyệt của B1–B9.
- Giới hạn 40 cảnh, 180 giây, 100 lớp mỗi cảnh, file media 50 MB. Mỗi lần xuất một video.
- Phụ đề hiện theo thời lượng cảnh. Chưa có tự chuyển giọng nói thành chữ, tự căn từng từ hoặc tạo voice bằng ElevenLabs trong giao diện. Có thể tạo audio bằng skill rồi nhập vào.
- Hỗ trợ text, hình khối, người que code và ảnh PNG/JPG/WebP; chưa hỗ trợ nhập clip video, rig nhân vật hay keyframe tùy ý.
- Bản nháp tự lưu trong localStorage của trình duyệt. **Lưu dự án** mới ghi file xuống `data/projects`. JSON tải về chỉ chứa dữ liệu và đường dẫn media; chuyển máy cần chuyển cả thư mục uploads.
- Giao diện desktop đầy đủ; màn hình nhỏ ưu tiên xem trước. Nên dùng cửa sổ rộng từ 1050 px để chỉnh mọi thuộc tính.

## Dữ liệu và cấu trúc

```text
studio/
  src/              Giao diện React
  shared/           Model, mẫu dự án, Canvas renderer dùng chung
  server/           API local, kiểm tra dữ liệu, render MP4
  api/contract.md   Contract API
  tests/            Kiểm thử model và API/render thực
  data/             Dự án, media, MP4; không đưa vào Git
```

Server chỉ bind `127.0.0.1`, kiểm tra origin và session token cho thao tác ghi. Không truyền đường dẫn tùy ý từ UI vào shell. Mọi media phải là upload của Studio hoặc asset được cho phép trong repository. Dùng Noto Sans và một số artwork có sẵn trong D-Video, giữ các thông báo bản quyền tại `skills/directing-stickman-videos/assets/`.

## Phát triển và kiểm tra

```powershell
npm.cmd run dev
npm.cmd test
npm.cmd run build
```

Test tạo server với thư mục tạm riêng, kiểm tra lưu/mở, kiểm tra đầu vào, upload, token/origin và encode/decode MP4 thật với audio. Không cần cloud. Bộ request Postman ở `../postman/collections/D-Video Studio` để kiểm tra lại API của server đang chạy.

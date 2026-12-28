# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repo này là gì

Kho ví dụ tự học. Mỗi thư mục `<số>_<chủ đề>` ở gốc là một project độc lập: code chạy được và README tiếng Việt, không
dùng chung code, dependency hay cấu hình với thư mục khác. Gốc repo không có `package.json` hay `docker-compose.yml`, mọi
lệnh đều chạy bên trong thư mục của project.

- `README.md` ở gốc là bản đồ repo: mỗi thư mục làm gì, cấu trúc, lệnh chạy, các file .md, bảng cổng.
- README trong từng thư mục là tài liệu đầy đủ, đúng nhất về cách chạy. Riêng `150_nodejs_signoz` để ở `docs/README.md`.
- Hậu tố `_CHUAXONG`: project chưa xong. Không có 148 vì thư mục đó đã bị xoá.

## Bắt buộc: thêm, xoá, đổi tên thư mục thì cập nhật README.md ở gốc

Làm trong cùng lượt, cùng commit với thay đổi thư mục. Thêm thư mục mới thì sửa đủ các chỗ sau trong `README.md`:

1. Mục lục: link `[NNN_ten](#nnn_ten)` dưới mục 3, đúng thứ tự số.
2. Mục 1: một dòng trong bảng tổng quan (Thư mục, Làm gì, Công nghệ chính, Cần cài); thêm số thư mục vào bảng "Theo chủ
   đề".
3. Mục 2: một dòng trong cây thư mục gốc.
4. Mục 3: mục `### NNN_ten` gồm đoạn mô tả chức năng, cây thư mục có chú thích từng file, khối lệnh chạy nhanh, dòng
   "Hướng dẫn đầy đủ" trỏ tới README của thư mục.
5. Mục 4: mỗi file `.md` của thư mục một dòng.
6. Mục 5: cổng mới, giữ bảng sắp theo số cổng.

Xoá thư mục: gỡ khỏi tất cả các chỗ trên và ghi một dòng ở mục 6 (như dòng về 148). Đổi tên thư mục, thêm hoặc xoá file
`.md`, đổi cổng hay lệnh chạy chính của một thư mục: sửa các dòng tương ứng.

Sửa xong thì kiểm tra:

- Link tương đối trỏ tới file có thật, anchor khớp heading. Anchor của `### 146_saga_pattern_nodejs_CHUAXONG` là
  `#146_saga_pattern_nodejs_chuaxong` (chữ thường, giữ dấu `_`).
- Cột chú thích trong từng cây thư mục thẳng hàng.

## Khi tạo thư mục mới

Theo khuôn của 149–154:

- Tên: số lớn nhất hiện có + 1, chủ đề viết thường nối bằng `_`.
- Tự chứa: `package.json`, `.gitignore`, `docker-compose.yml` có dòng `name:`, `.env.example` nếu cần biến môi trường
  (`.env` không commit).
- README tiếng Việt: mô tả ngắn kèm sơ đồ ASCII, bảng phiên bản, ghi rõ đã chạy thật ở đâu, ngày nào (khối
  `> **Mức độ kiểm chứng.**` như 152–154); rồi Mục lục, `## 1. Chạy nhanh`, một mục "Cấu trúc thư mục"; cuối thường là
  Xử lý sự cố, Dọn dẹp, lưu ý production, Tham khảo. Output trong README chép từ lần chạy thật, phần chưa chạy thì ghi
  "chưa thử".
- Máy dev là Windows 11 + Docker Desktop: lệnh nào khác nhau giữa Git Bash và PowerShell 5.1 thì ghi cả hai.
- Cổng không trùng bảng cổng ở README.md mục 5. Các thư mục gần đây chọn cổng chứa số thư mục (3151, 8153, 3154, 9154)
  và cho đổi bằng biến môi trường. Tránh 3000: máy dev hay có app khác chiếm, còn Docker Desktop trên Windows có lúc
  không mở cổng mà không báo lỗi.
- Commit message tiếng Anh. Thư mục mới: `Add Meilisearch + Node.js and Docker example (149_meli_search)`. Sửa trong
  một thư mục: `152_outline: add Claude MCP connection guide`.

## Kiểm thử, kiểm tra

Chạy trong thư mục tương ứng. Lệnh chạy demo đầy đủ: README.md mục 3.

| Thư mục | Toàn bộ | Một phần |
|---|---|---|
| `145_cucumber_nodejs` | `npm test` | `npx cucumber-js features/calculator.feature:6` (theo dòng), `npx cucumber-js --name "Cộng hai số"` |
| `146_saga_pattern_nodejs_CHUAXONG` | `npm run demo` (9 scenario) | `node src/demo/run.js rollback pivot`; `--list`, `--no-color` |
| `149_meli_search` | `npm run verify` (53 check, cần Meilisearch đang chạy: `npm run infra:up`) | |
| `150_nodejs_signoz` | `npm test` (11 test, không cần Docker hay SigNoz, Node ≥ 22.15); `npm run verify` (35 check, cần SigNoz và app đang chạy) | `node --test --test-name-pattern="<tên test>" test/telemetry.test.js` |
| `151_playwright` | `npm test` (Chromium, bỏ `@visual`); `npm run typecheck` | `npm run test:01` … `test:05`; `npx playwright test tests/02-form.spec.ts --project=chromium -g "email sai định dạng"` |
| `153_nginx_basic_auth` | Sửa cấu hình xong: `docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload` | |
| `154_presigned_url` | `node flow-demo.mjs` (sau `docker compose up -d --build --wait`) | |

147 và 152 không có test tự động.

## Chỗ dễ sai

- **145**: step và hook phải viết `function () {}`, không dùng arrow function, để `this` là World. Không đặt `paths`
  trong `cucumber.js`: nó bị gộp với tham số dòng lệnh, `npm run test:calculator` sẽ chạy cả hai feature.
- **146**: đổi luồng nghiệp vụ thì chỉ sửa `src/orchestration/orderSaga.js` (chỉ khai báo bước). `serviceKit.js` bọc mọi
  action; idempotency guard nằm ngoài cùng và lỗi không được cache, để retry chạy lại thật.
- **149**: `MEILI_HOST` là `http://localhost:7700` khi chạy app trên máy (`.env`), là `http://meilisearch:7700` khi chạy
  trong compose.
- **150**: `src/tracing.js` phải nạp bằng `node --require` trước code app. `docker-compose.yml` vào chung network với
  SigNoz (`http://signoz-ingester:4318`); `docker-compose.standalone.yml` dùng khi SigNoz chạy riêng hoặc SigNoz Cloud
  (`http://host.docker.internal:4318`). Collector của SigNoz chỉ mở 4317/4318 sau khi tạo tài khoản admin đầu tiên.
  `npm run verify` cần `PAYMENT_FAILURE_RATE` nằm giữa 0 và 1. Trên Windows, test SIGTERM tự bỏ qua.
- **151**: `webServer` trong `playwright.config.ts` tự chạy `src/server.js`, có server đang chạy thì dùng lại; API cố
  tình trễ 400ms (`API_DELAY_MS`). Test `@visual` cần ảnh chuẩn riêng cho từng trình duyệt nên bị loại khỏi `npm test`.
- **152**: Dex có hai địa chỉ: trình duyệt dùng `http://localhost:5556` (`OIDC_AUTH_URI`), container Outline dùng
  `http://dex:5556` (`OIDC_TOKEN_URI`, `OIDC_USERINFO_URI`). Người đăng nhập đầu tiên thành Admin của workspace.
- **153**: mọi tình huống nằm trong `nginx/conf.d/default.conf`; thư mục cấu hình được mount chỉ đọc. Quản lý user bằng
  `docker compose run --rm htpasswd ...`. Ghi `.htpasswd` bằng PowerShell 5.1 phải dùng `Out-File -Encoding ascii`:
  `>>` ghi UTF-16, nginx không đọc được.
- **154**: ký URL là phép tính cục bộ, không gọi S3. App có hai S3 client: `s3` gọi thật qua `S3_ENDPOINT`
  (`http://rustfs:9000`), `signer` chỉ dùng để ký với `S3_PUBLIC_ENDPOINT` (`http://localhost:9154`, đúng cổng của máy
  host). Host nằm trong chữ ký nên `flow-demo.mjs` phải chạy trên máy host. Client cần
  `requestChecksumCalculation: 'WHEN_REQUIRED'` (thiếu thì URL upload mang checksum của body rỗng, PUT bị
  `400 BadDigest`) và `forcePathStyle: true` (RustFS).

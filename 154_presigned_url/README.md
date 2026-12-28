# Presigned URL với Docker + Node.js

Ví dụ cơ bản về **presigned URL** (URL ký sẵn, còn gọi là signed URL): server Node.js dùng secret key **ký** ra một
URL có hạn dùng; trình duyệt, curl hay app mobile cầm URL đó **upload, download thẳng** với kho file tương thích S3.
File không đi qua Node.js, client không bao giờ biết key. Kho file là **RustFS** chạy bằng Docker; code dùng **AWS SDK
v3** nên chuyển sang AWS S3, Cloudflare R2, MinIO chỉ là đổi cấu hình client (mục 8).

```
 Trình duyệt / curl                                    app: Node.js + AWS SDK              localhost:3154
   ① POST /api/presign/upload   ───────────────────►  ký URL bằng secret key, KHÔNG gọi S3
                                ◄──── uploadUrl ─────
   ③ GET /api/presign/download  ───────────────────►  ký URL
                                ◄──── downloadUrl ───
                                                         │ chỉ gọi S3 thật để tạo bucket, liệt kê file
                                                         ▼ (http://rustfs:9000, mạng nội bộ Docker)
   ② PUT uploadUrl + file       ───────────────────►  rustfs: kho S3                      localhost:9154
   ④ GET downloadUrl            ───────────────────►  tính lại chữ ký, kiểm tra hạn
                                ◄──── 200 + file ────  (URL bị sửa hoặc đã hết hạn: 403)
```

| Thành phần | Image / package | Phiên bản |
|---|---|---|
| Kho file S3 | `rustfs/rustfs:1.1.0` | RustFS 1.1.0, Apache-2.0, nói giao thức S3 |
| App ký URL | `node:26-alpine` | Node 26.15.1, Express 5.3.0, `@aws-sdk/client-s3` và `@aws-sdk/s3-request-presigner` 3.1197.0 |
| Script chạy flow | Node ≥ 18 trên máy host | Chỉ dùng `fetch` có sẵn, không cần `npm install` |

> **Sao không dùng MinIO?** Thử ngày 28/12/2026: `docker pull minio/minio` báo `pull access denied for minio/minio,
> repository does not exist`, còn `quay.io/minio/minio` trả `401 Unauthorized`. RustFS cùng giao thức S3, nên phần
> Node.js giữ nguyên khi đổi sang MinIO hay kho S3 khác.

> **Mức độ kiểm chứng.** Chạy thật ngày 28/12/2026 trên Windows 11, Docker Desktop (Engine 29.9.3, Compose v5.7.0),
> Node 22.11 trên máy host. Mọi output trong README chép từ các lần chạy đó: `flow-demo.mjs`, curl trên Git Bash,
> Windows PowerShell 5.1, và Chrome (upload ảnh PNG qua trang demo, điều khiển bằng Playwright). Kéo thả và dán file
> thử bằng sự kiện giả lập trong Chrome headless, chưa thử bằng chuột thật. Mục 8 (AWS S3, R2, production) chưa thử,
> ghi rõ ở từng chỗ.

---

## Mục lục

1. [Chạy nhanh](#1-chạy-nhanh)
2. [Presigned URL là gì](#2-presigned-url-là-gì)
3. [Flow chạy](#3-flow-chạy)
4. [Cấu trúc thư mục](#4-cấu-trúc-thư-mục)
5. [Code ký URL](#5-code-ký-url)
6. [Giải phẫu một presigned URL](#6-giải-phẫu-một-presigned-url)
7. [Chỗ dễ nhầm](#7-chỗ-dễ-nhầm)
8. [Lên production](#8-lên-production)
9. [Dọn dẹp](#9-dọn-dẹp)
10. [Tham khảo](#10-tham-khảo)

---

## 1. Chạy nhanh

```bash
cd 154_presigned_url
docker compose up -d --build --wait      # build app, chạy RustFS + app, chờ tới khi cả hai (healthy)
docker compose ps                        # cột STATUS của cả hai là (healthy)
```

```
NAME                          IMAGE                          SERVICE   STATUS                   PORTS
presigned-url-demo-app-1      presigned-url-demo-app:1.0.0   app       Up 5 minutes (healthy)   0.0.0.0:3154->3000/tcp, [::]:3154->3000/tcp
presigned-url-demo-rustfs-1   rustfs/rustfs:1.1.0            rustfs    Up 5 minutes (healthy)   0.0.0.0:9154->9000/tcp, [::]:9154->9000/tcp, 0.0.0.0:9155->9001/tcp, [::]:9155->9001/tcp
```

(bớt hai cột `COMMAND`, `CREATED`)

| Địa chỉ | Là gì |
|---|---|
| http://localhost:3154 | Trang demo |
| http://localhost:9154 | S3 API của RustFS: mọi URL đã ký trỏ vào đây |
| http://localhost:9155/rustfs/console/ | Giao diện RustFS: đăng nhập `demo-access-key` / `demo-secret-key-123`, xem bucket và file |

Cặp key trên là **key mẫu** viết sẵn trong `docker-compose.yml` để chạy được ngay; dùng thật thì xem mục 8.

App khởi động xong in ra (`docker compose logs app`):

```
Đã tạo bucket "demo-bucket"
API chạy ở cổng 3000
  S3_ENDPOINT        (app gọi S3):   http://rustfs:9000
  S3_PUBLIC_ENDPOINT (ghi vào URL):  http://localhost:9154
```

Cổng bị chiếm thì đổi cả ba. Đã thử: CORS và URL đã ký tự đổi theo cổng mới.

```bash
APP_PORT=3200 S3_PORT=9200 CONSOLE_PORT=9201 docker compose up -d --build --wait
APP_URL=http://localhost:3200 node flow-demo.mjs
# PowerShell: $env:APP_PORT=3200; $env:S3_PORT=9200; $env:CONSOLE_PORT=9201; docker compose up -d --build --wait
```

### 1.1 Trên trình duyệt

Mở http://localhost:3154 rồi đưa file vào khung nét đứt theo một trong ba cách: **kéo thả** file vào khung, **dán**
bằng Ctrl+V (ví dụ ảnh vừa chụp màn hình), hoặc **bấm vào khung** để chọn file. Có file là tự upload, trang in ra
từng bước (file ảnh thì có luôn preview). Upload một ảnh PNG 20 KB:

```
① Xin URL upload: POST /api/presign/upload
key: uploads/1798476628059-5e374e76-presign-test.png
uploadUrl (sống 300 giây): http://localhost:9154/demo-bucket/uploads/1798476628059-5e374e76-presign-test.png
    X-Amz-Algorithm = AWS4-HMAC-SHA256
    X-Amz-Content-Sha256 = UNSIGNED-PAYLOAD
    X-Amz-Credential = demo-access-key/20261228/us-east-1/s3/aws4_request
    X-Amz-Date = 20261228T165028Z
    X-Amz-Expires = 300
    X-Amz-Signature = 407845797afba072c5c846961c88ba71a36da8166bf59b96467eab97cf1896c9
    X-Amz-SignedHeaders = content-type;host
    x-id = PutObject
② PUT file thẳng lên S3, Content-Type: image/png
✓ HTTP 200: S3 đã lưu 20120 byte, Node.js không nhận byte nào
③ Xin URL download: GET /api/presign/download?key=uploads/1798476628059-5e374e76-presign-test.png
downloadUrl (sống 300 giây): http://localhost:9154/demo-bucket/uploads/1798476628059-5e374e76-presign-test.png
    ...                                  (giống trên, nhưng X-Amz-SignedHeaders = host, x-id = GetObject)
④ Trình duyệt GET thẳng từ S3 bằng downloadUrl:
Mở file (hết hạn thì bấm "Ký link mới" ở bảng dưới)
[ảnh preview]
```

Các request trình duyệt đã gửi cho thấy file không đi qua Node.js:

| Bước | Request | Tới | Mang theo |
|---|---|---|---|
| ① | `POST /api/presign/upload` | app `:3154` | JSON: tên file, loại file |
| ② | `PUT /demo-bucket/uploads/...png?X-Amz-...` | RustFS `:9154` | **20120 byte của file** |
| ③ | `GET /api/presign/download?key=...` | app `:3154` | key |
| ④ | `GET /demo-bucket/uploads/...png?X-Amz-...` | RustFS `:9154` | nhận lại file (thẻ `<img>`) |

Bảng **File trong bucket** có nút **Ký link mới**: xin URL mới cho file đã có, là việc phải làm khi URL cũ hết hạn.
Đã thử: mỗi lần bấm ra `X-Amz-Date` và chữ ký mới, ảnh vẫn hiện.

> **Bấm vào khung mà không hiện hộp chọn file?** Kéo thả hoặc dán file vẫn upload được: hai cách này không cần hộp
> chọn file của hệ điều hành. Nguyên nhân đã gặp: tab đang bị Playwright điều khiển, ví dụ Claude Code dùng
> Playwright MCP với `--extension` (tab bị điều khiển mặc định được gom vào một tab group). Playwright chặn mọi hộp
> chọn file của tab đó để tự điền file, nên bấm tay không thấy gì và cũng không có request nào tới API: bấm 10 lần
> thì MCP giữ 10 hộp chọn file đang chờ, không có `POST /api/presign/upload` nào. Cách sửa: mở trang ở tab nằm ngoài
> tab group đó hoặc ở cửa sổ khác, hay để Claude ngắt Playwright (`browser_close`; ở chế độ `--extension`, tab vẫn
> giữ nguyên trừ khi bật `--close-tabs-on-disconnect`). Muốn biết có phải do extension không: mở trang trong cửa sổ ẩn
> danh (Ctrl+Shift+N), nơi extension mặc định bị tắt (chưa thử).

### 1.2 Chạy cả flow bằng script

```bash
node flow-demo.mjs
```

Script chạy trên **máy host** (không chạy trong container: URL đã ký trỏ tới `localhost:9154`, chỉ đúng khi gọi từ
máy host). Nó đi hết bốn bước rồi thử những cách dùng sai URL:

```
① Xin URL upload: POST /api/presign/upload
   key       = uploads/1798476828222-63af2039-hello.txt
   uploadUrl = http://localhost:9154/demo-bucket/uploads/1798476828222-63af2039-hello.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Content-Sha256=UNSIGNED-PAYLOAD&X-Amz-Credential=demo-access-key%2F20261228%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261228T165348Z&X-Amz-Expires=60&X-Amz-Signature=450842790ac1ce69a5885d590d279336bd5652ed5f82855a6136ff70497ca3a4&X-Amz-SignedHeaders=content-type%3Bhost&x-id=PutObject
② PUT nội dung thẳng lên S3 bằng uploadUrl
   ✓ PUT uploadUrl                                HTTP 200
③ Xin URL download: GET /api/presign/download
   downloadUrl = http://localhost:9154/demo-bucket/uploads/1798476828222-63af2039-hello.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Content-Sha256=UNSIGNED-PAYLOAD&X-Amz-Credential=demo-access-key%2F20261228%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261228T165348Z&X-Amz-Expires=60&X-Amz-Signature=fc1ba3adbd83020f5d7858b3e2fec5f2aa4b09fa72dfc5dc81ade850fe355e4b&X-Amz-SignedHeaders=host&x-id=GetObject
④ GET thẳng từ S3 bằng downloadUrl
   ✓ GET downloadUrl                              HTTP 200
   nội dung tải về KHỚP nội dung đã upload: "Xin chào presigned URL! 2026-12-28T16:53:47.886Z"

⑤ URL không phải loại dùng một lần
   ✓ PUT lại lần 2 bằng chính uploadUrl           HTTP 200
   ✓ GET lại lần 2 bằng chính downloadUrl         HTTP 200

⑥ Các trường hợp S3 phải từ chối
   ✗ GET không có chữ ký (bucket private)         HTTP 403  AccessDenied: Access Denied
   ✗ GET đổi key trong URL                        HTTP 403  SignatureDoesNotMatch: The request signature we calculated does not match the signature you provided
   ✗ GET sửa X-Amz-Expires=60 thành 604800        HTTP 403  SignatureDoesNotMatch: The request signature we calculated does not match the signature you provided
   ✗ GET đổi host localhost thành 127.0.0.1       HTTP 403  SignatureDoesNotMatch: The request signature we calculated does not match the signature you provided
   ✗ PUT với Content-Type khác lúc ký             HTTP 403  SignatureDoesNotMatch: The request signature we calculated does not match the signature you provided
   ✗ PUT bằng downloadUrl (URL ký cho GET)        HTTP 400  InvalidRequest: The operation named by x-id is unknown, named more than once, or does not match this request.
   ✗ GET URL ký cho key không tồn tại             HTTP 404  NoSuchKey: The specified key does not exist.
   ✓ GET URL sống 2 giây, dùng ngay               HTTP 200
   ...chờ 3 giây
   ✗ GET URL sống 2 giây, sau 3 giây              HTTP 403  AccessDenied: Request has expired
```

Vì sao từng dòng ⑥ bị từ chối: mục 6.

### 1.3 Từng bước bằng curl hoặc PowerShell

Git Bash, Linux, macOS:

```bash
# ① Xin URL upload. JSON trả về có key, uploadUrl và header phải gửi kèm
UP=$(curl -s -X POST http://localhost:3154/api/presign/upload \
  -H "Content-Type: application/json" \
  -d '{"filename":"hello.txt","contentType":"text/plain","expiresIn":300}')
echo "$UP"

# Lấy từng trường trong JSON bằng node (khỏi cài jq)
KEY=$(node -pe 'JSON.parse(process.argv[1]).key' "$UP")
UPLOAD_URL=$(node -pe 'JSON.parse(process.argv[1]).uploadUrl' "$UP")

# ② PUT thẳng lên S3. Content-Type phải đúng loại đã khai ở bước ①
echo "Xin chao tu curl" > hello.txt
curl -s -i -X PUT -H "Content-Type: text/plain" --data-binary @hello.txt "$UPLOAD_URL"

# ③ Xin URL download
DOWN=$(curl -s "http://localhost:3154/api/presign/download?key=$KEY&expiresIn=300")
DOWNLOAD_URL=$(node -pe 'JSON.parse(process.argv[1]).downloadUrl' "$DOWN")

# ④ GET thẳng từ S3
curl -s "$DOWNLOAD_URL"
```

Kết quả (bớt vài header):

```
{"key":"uploads/1798476698007-d922894b-hello.txt","method":"PUT","uploadUrl":"http://localhost:9154/demo-bucket/uploads/1798476698007-d922894b-hello.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Content-Sha256=UNSIGNED-PAYLOAD&X-Amz-Credential=demo-access-key%2F20261228%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261228T165138Z&X-Amz-Expires=300&X-Amz-Signature=1f5877b8ce8ab5ecb570375d38e523b383d9aa24bfb7fd6eddbe689d6d5aea68&X-Amz-SignedHeaders=content-type%3Bhost&x-id=PutObject","headers":{"Content-Type":"text/plain"},"expiresIn":300}

HTTP/1.1 200 OK
ETag: "1d94302eb2d0ae04b44c4695b5d77cf4"
server: RustFS
content-length: 0

Xin chao tu curl
```

Windows PowerShell 5.1 (đã thử: PUT 200, GET trả đúng nội dung):

```powershell
$up = Invoke-RestMethod -Method Post -Uri http://localhost:3154/api/presign/upload -ContentType 'application/json' -Body '{"filename":"hello.txt","contentType":"text/plain"}'
Invoke-WebRequest -Method Put -Uri $up.uploadUrl -ContentType 'text/plain' -Body 'Xin chao tu PowerShell' -UseBasicParsing
$down = Invoke-RestMethod "http://localhost:3154/api/presign/download?key=$($up.key)"
(Invoke-WebRequest -Uri $down.downloadUrl -UseBasicParsing).Content        # Xin chao tu PowerShell
```

---

## 2. Presigned URL là gì

Bucket để **private**: không có chữ ký hợp lệ thì không đọc, không ghi được (GET thẳng không chữ ký là
`403 AccessDenied`, xem ⑥ ở trên). Vậy làm sao cho người dùng upload ảnh đại diện, tải hoá đơn?

| Cách | Vấn đề |
|---|---|
| Để bucket public | Ai biết đường dẫn cũng tải được; upload thì vẫn phải có quyền ghi |
| Đưa access key cho client | Lộ key là lộ cả kho: mọi file, mọi thao tác, không hết hạn |
| Cho file đi qua server: client → Node.js → S3 | Server gánh băng thông, RAM, timeout của file lớn |
| **Presigned URL** | Server chỉ ký, không tốn mạng; file đi thẳng client ↔ S3; URL chỉ cho làm đúng một việc trên đúng một file, trong thời hạn ngắn |

Server giữ secret key. Nó tính chữ ký HMAC-SHA256 (**AWS Signature Version 4**) trên các thành phần của request sẽ
được gửi: method (`PUT`/`GET`), bucket, key, host, thời điểm ký, thời hạn, những header được chọn để ký. Chữ ký cùng
các thành phần đó nằm trong query string của URL. Nhận request, S3 dùng secret key **của nó** tính lại chữ ký từ chính
request nhận được rồi so sánh: khớp và chưa hết hạn thì cho làm, lệch bất cứ chỗ nào là từ chối.

Ba điều cần nhớ:

- **Ký URL là phép tính cục bộ, không gọi S3.** Đã thử: tắt RustFS (`docker compose stop rustfs`) rồi gọi API ký,
  vẫn `200` sau 0,2 giây; còn `/api/files` (gọi S3 thật) trả `500` sau 11,5 giây với lỗi
  `getaddrinfo ENOTFOUND rustfs` (SDK tự thử lại mấy lần rồi mới báo lỗi).
- **URL là vé, ai cầm cũng dùng được**, dùng nhiều lần cũng được, cho tới khi hết hạn (mục 7.6).
- **Hết hạn thì ký lại**: client xin URL mới (bước ③, hay nút **Ký link mới** trên trang demo). File vẫn còn, chỉ
  URL chết.

---

## 3. Flow chạy

```mermaid
sequenceDiagram
    participant C as Trình duyệt / curl
    participant A as app (Node.js) :3154
    participant S as RustFS (S3) :9154

    Note over A,S: Khởi động: app gọi S3 thật qua http://rustfs:9000<br/>tạo bucket demo-bucket (private) nếu chưa có
    C->>A: ① POST /api/presign/upload (filename, contentType, expiresIn)
    Note over A: tự đặt key uploads/...-hello.txt<br/>ký PUT bằng secret key, không gọi S3
    A-->>C: key, uploadUrl, headers (Content-Type)
    C->>S: ② PUT uploadUrl, kèm Content-Type đã ký, body là file
    Note over S: tính lại chữ ký bằng secret key của nó<br/>so với X-Amz-Signature, kiểm tra hạn
    S-->>C: 200 OK (sai chữ ký hoặc hết hạn thì 403)
    C->>A: ③ GET /api/presign/download?key=...
    Note over A: kiểm tra key, ký GET, không gọi S3
    A-->>C: downloadUrl
    C->>S: ④ GET downloadUrl
    S-->>C: 200 và nội dung file
    Note over C,A: URL hết hạn thì lặp lại ③ để ký URL mới, file vẫn còn
```

| Bước | Gọi | Request | Trả về |
|---|---|---|---|
| ① | client → app | `POST /api/presign/upload`, body `{"filename":"hello.txt","contentType":"text/plain","expiresIn":300}` | JSON: `key`, `method` = `PUT`, `uploadUrl`, `headers` = `{"Content-Type":"text/plain"}`, `expiresIn` |
| ② | client → S3 | `PUT <uploadUrl>`, header `Content-Type` y như `headers` ở ①, body là nội dung file | `200`, body rỗng, có header `ETag` |
| ③ | client → app | `GET /api/presign/download?key=<key>&expiresIn=300` | JSON: `key`, `method` = `GET`, `downloadUrl`, `expiresIn` |
| ④ | client → S3 | `GET <downloadUrl>` bằng `fetch`, `<img src>`, `<a href>`, curl... | `200` + nội dung file, kèm `Content-Type` đã lưu ở ② |

- `expiresIn`: số giây URL còn dùng được, server ép vào khoảng 1 giây đến 7 ngày, mặc định 300.
- Key do **server** đặt: `uploads/<thời điểm ms>-<8 ký tự ngẫu nhiên>-<tên file, ký tự lạ đổi thành _>`. Client không
  chọn được key nên không ghi đè được file của người khác.
- `GET /api/presign/download` chỉ ký cho key bắt đầu bằng `uploads/`, còn lại trả `400`. App thật kiểm tra thêm user
  có quyền với file đó không, rồi mới ký (mục 7.7).
- Hai API khác: `GET /api/files` liệt kê file (app gọi S3 thật), `GET /health` cho healthcheck của Docker.

---

## 4. Cấu trúc thư mục

```
154_presigned_url/
├── README.md               tài liệu này
├── docker-compose.yml      rustfs (kho S3) + app (Node.js); cổng 3154, 9154, 9155
├── flow-demo.mjs           chạy cả flow và các trường hợp bị từ chối, từ máy host
├── .gitignore
└── app/                    build thành image presigned-url-demo-app:1.0.0
    ├── Dockerfile          node:26-alpine, npm ci, chạy bằng user node
    ├── .dockerignore
    ├── package.json        express, @aws-sdk/client-s3, @aws-sdk/s3-request-presigner
    ├── package-lock.json
    ├── server.js           toàn bộ API: ký URL upload, ký URL download, liệt kê file
    └── public/index.html   trang demo: kéo thả, dán hoặc chọn file để upload thẳng lên S3; link tải; nút "Ký link mới"
```

---

## 5. Code ký URL

Phần chính của [`app/server.js`](app/server.js) (rút gọn comment):

```js
function createS3Client(endpoint) {
  return new S3Client({
    endpoint,
    region: S3_REGION,
    credentials: { accessKeyId: S3_ACCESS_KEY, secretAccessKey: S3_SECRET_KEY },
    forcePathStyle: true,                          // mục 7.4
    requestChecksumCalculation: 'WHEN_REQUIRED',   // mục 7.3
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

const s3 = createS3Client(S3_ENDPOINT);             // gọi S3 thật:  http://rustfs:9000
const signer = createS3Client(S3_PUBLIC_ENDPOINT);  // chỉ để ký:    http://localhost:9154 (mục 7.1)

// URL upload: PUT đúng key này, đúng Content-Type này, trong `seconds` giây
const uploadUrl = await getSignedUrl(
  signer,
  new PutObjectCommand({ Bucket: S3_BUCKET, Key: key, ContentType: type }),
  { expiresIn: seconds, signableHeaders: new Set(['content-type']) },   // mục 7.5
);

// URL download: GET đúng key này, trong `seconds` giây
const downloadUrl = await getSignedUrl(signer, new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }), {
  expiresIn: seconds,
});
```

`getSignedUrl` chạy các bước chuẩn bị request của SDK y như khi gửi thật, nhưng thay vì gửi, nó đưa chữ ký vào query
string và trả về URL. Không có request mạng nào (mục 2).

Biến môi trường của app (đặt trong `docker-compose.yml`):

| Biến | Giá trị trong Docker | Ý nghĩa |
|---|---|---|
| `S3_ENDPOINT` | `http://rustfs:9000` | App gọi S3 thật ở đâu (tạo bucket, liệt kê file) |
| `S3_PUBLIC_ENDPOINT` | `http://localhost:9154` | Host:port ghi vào URL đã ký, phải là địa chỉ client gọi được |
| `S3_REGION` | `us-east-1` | Nằm trong chữ ký (`X-Amz-Credential`) |
| `S3_BUCKET` | `demo-bucket` | App tự tạo lúc khởi động nếu chưa có |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY` | `demo-access-key`, `demo-secret-key-123` | Key mẫu, dùng chung với RustFS |

---

## 6. Giải phẫu một presigned URL

URL upload ở mục 1.2, xuống dòng cho dễ đọc:

```
http://localhost:9154/demo-bucket/uploads/1798476828222-63af2039-hello.txt
  ?X-Amz-Algorithm=AWS4-HMAC-SHA256
  &X-Amz-Content-Sha256=UNSIGNED-PAYLOAD
  &X-Amz-Credential=demo-access-key%2F20261228%2Fus-east-1%2Fs3%2Faws4_request
  &X-Amz-Date=20261228T165348Z
  &X-Amz-Expires=60
  &X-Amz-Signature=450842790ac1ce69a5885d590d279336bd5652ed5f82855a6136ff70497ca3a4
  &X-Amz-SignedHeaders=content-type%3Bhost
  &x-id=PutObject
```

| Phần | Ý nghĩa |
|---|---|
| `localhost:9154` | Host, tính cả cổng, nằm trong chữ ký |
| `/demo-bucket/uploads/...-hello.txt` | Bucket và key: URL chỉ dùng được cho đúng file này |
| `X-Amz-Algorithm` | AWS Signature Version 4, HMAC-SHA256 |
| `X-Amz-Credential` | `<access key>/<ngày>/<region>/s3/aws4_request`. Access key lộ ra là bình thường; secret key không bao giờ nằm trong URL |
| `X-Amz-Date` | Thời điểm ký, giờ UTC |
| `X-Amz-Expires` | Số giây URL còn dùng được, tính từ `X-Amz-Date`. Tối đa 604800 (7 ngày) |
| `X-Amz-SignedHeaders` | Header client phải gửi kèm, đúng giá trị lúc ký: `host` luôn có; `content-type` vì server chọn ký nó (mục 7.5). URL download chỉ có `host` |
| `X-Amz-Content-Sha256=UNSIGNED-PAYLOAD` | Không ký nội dung file (lúc ký chưa có file): chữ ký không ràng buộc nội dung hay kích thước file |
| `x-id=PutObject` | AWS SDK v3 tự thêm, cũng nằm trong chữ ký |
| `X-Amz-Signature` | Chữ ký, tính từ tất cả những thứ trên và secret key |

Chữ ký tính theo bốn bước (tóm tắt từ tài liệu SigV4 của AWS):

```
canonical request = method + path + query (trừ X-Amz-Signature, đã sắp xếp) + header đã ký + "UNSIGNED-PAYLOAD"
string to sign    = "AWS4-HMAC-SHA256" + X-Amz-Date + "20261228/us-east-1/s3/aws4_request" + SHA256(canonical request)
signing key       = HMAC(HMAC(HMAC(HMAC("AWS4" + secret key, "20261228"), "us-east-1"), "s3"), "aws4_request")
X-Amz-Signature   = hex(HMAC(signing key, string to sign))
```

S3 làm lại đúng bốn bước đó với request nhận được. Vì vậy sửa bất cứ phần nào là lệch chữ ký. Kết quả đã thử (phần
lớn là ⑥ của `flow-demo.mjs`, phần còn lại bằng curl):

| Thử | Kết quả | Vì sao |
|---|---|---|
| GET bỏ hết tham số chữ ký | `403 AccessDenied` | Bucket private |
| Đổi key trong URL (`hello.txt` → `other.txt`) | `403 SignatureDoesNotMatch` | Path nằm trong chữ ký |
| Sửa `X-Amz-Expires=60` thành `604800` | `403 SignatureDoesNotMatch` | Thời hạn nằm trong chữ ký: không tự gia hạn được |
| Đổi host `localhost` thành `127.0.0.1` (cùng máy, cùng cổng) | `403 SignatureDoesNotMatch` | Header `host` được ký |
| PUT với `Content-Type: image/png`, URL ký cho `text/plain` | `403 SignatureDoesNotMatch` | `content-type` được ký |
| PUT không gửi `Content-Type` | `403 SignatureDoesNotMatch`, message `missing signed header: content-type` | Như trên |
| Bỏ `&x-id=GetObject` khỏi URL download | `403 SignatureDoesNotMatch` | `x-id` cũng nằm trong chữ ký |
| PUT bằng URL ký cho GET | `400 InvalidRequest` (RustFS thấy `x-id=GetObject` không khớp PUT); bỏ `x-id` rồi PUT: `403 SignatureDoesNotMatch` | Method nằm trong chữ ký |
| GET URL ký cho key không tồn tại | `404 NoSuchKey` | Ký URL không kiểm tra file có tồn tại (mục 7.7) |
| URL sống 2 giây, dùng sau 3 giây | `403 AccessDenied: Request has expired` | Hết hạn |
| Dùng lại URL lần 2 (PUT và GET) | `200` | URL không phải loại dùng một lần (mục 7.6) |

---

## 7. Chỗ dễ nhầm

### 7.1 Endpoint nội bộ và địa chỉ ghi vào URL

Trong Docker, app gọi RustFS bằng tên service: `http://rustfs:9000`. Nếu ký URL bằng chính client đó thì URL thành
`http://rustfs:9000/demo-bucket/...`. Đã thử ký như vậy rồi dùng URL đó:

| Gọi từ | Kết quả |
|---|---|
| Máy host (curl) | `curl: (6) Could not resolve host: rustfs` |
| Máy host, sửa host trong URL thành `localhost:9154` | `403 SignatureDoesNotMatch`: host nằm trong chữ ký |
| Bên trong container app | `200`: URL hợp lệ, chỉ là client bên ngoài không tới được |

Vì vậy app có hai client: `s3` dùng `S3_ENDPOINT` để gọi thật, `signer` dùng `S3_PUBLIC_ENDPOINT` chỉ để ký. Bên trong
container, `localhost:9154` không trỏ tới RustFS, nhưng không sao: ký không gọi mạng. `S3_PUBLIC_ENDPOINT` phải là
đúng địa chỉ client sẽ gõ, **tính cả cổng của máy host** (`9154`), không phải cổng trong container (`9000`).

Lên production: `S3_PUBLIC_ENDPOINT` là tên miền public, ví dụ `https://s3.example.com`. Đứng sau reverse proxy
(nginx...) thì proxy phải chuyển nguyên header `Host` mà client gửi, không thì lệch chữ ký (chưa thử).

### 7.2 CORS khi trình duyệt upload thẳng

Trang demo ở `localhost:3154`, S3 ở `localhost:9154`: khác cổng là khác origin. `fetch` PUT sang origin khác thì
trình duyệt gửi preflight `OPTIONS` trước, S3 phải trả `Access-Control-Allow-Origin` thì mới gửi PUT thật. RustFS
1.1.0 cấu hình bằng biến `RUSTFS_CORS_ALLOWED_ORIGINS`. Đã thử preflight bằng curl:

| `RUSTFS_CORS_ALLOWED_ORIGINS` | Origin `http://localhost:3154` | Origin `http://evil.example` |
|---|---|---|
| *(không đặt)* | không có `Access-Control-Allow-Origin` → trình duyệt chặn | không có |
| `http://localhost:3154,http://127.0.0.1:3154` (demo) | `http://localhost:3154` | không có |
| `*` | `*` | `*` |

Đã gặp trước khi thêm `127.0.0.1` vào danh sách: mở trang bằng http://127.0.0.1:3154 thì upload hỏng, code JS chỉ
thấy `TypeError: Failed to fetch`, lý do thật nằm ở Console của trình duyệt:

```
Access to fetch at 'http://localhost:9154/demo-bucket/uploads/...' from origin 'http://127.0.0.1:3154' has been
blocked by CORS policy: Response to preflight request doesn't pass access control check: No
'Access-Control-Allow-Origin' header is present on the requested resource.
```

- CORS là luật của **trình duyệt**: curl, Node.js, app mobile không bị chặn.
- Chỉ `fetch`/XHR cần CORS. Tải file bằng `<img src>` hay mở link không cần.
- AWS S3 cấu hình CORS theo từng bucket (`PutBucketCors`), không phải biến môi trường (chưa thử).

### 7.3 AWS SDK v3 tự thêm checksum làm hỏng URL upload

Từ bản 3.729.0 (tháng 1/2025), AWS SDK v3 mặc định tính checksum CRC32 cho `PutObject`. Lúc ký URL chưa có nội dung
file, SDK tính CRC32 của body **rỗng** (`AAAAAA==`) và ghi luôn vào URL. Đã thử với bản 3.1197.0, client không có
`requestChecksumCalculation`:

```
...&X-Amz-SignedHeaders=content-type%3Bhost&x-amz-checksum-crc32=AAAAAA%3D%3D&x-amz-sdk-checksum-algorithm=CRC32&x-id=PutObject
```

PUT `hello world` bằng URL đó: `400 BadDigest`. Thêm `requestChecksumCalculation: 'WHEN_REQUIRED'` thì hai tham số
`x-amz-checksum-*` biến mất, PUT `200`. `responseChecksumValidation: 'WHEN_REQUIRED'` thì bỏ `x-amz-checksum-mode=ENABLED`
khỏi URL download; tham số này không làm hỏng gì (đã thử: GET vẫn `200`), demo tắt cho URL gọn.

### 7.4 `forcePathStyle: true`

Mặc định SDK tạo URL kiểu virtual-hosted, tên bucket nằm trong host:
`http://demo-bucket.localhost:9154/uploads/x.txt`. Đã thử: RustFS (không đặt `RUSTFS_SERVER_DOMAINS`) đọc `uploads`
thành tên bucket và trả `404 NoSuchBucket`. `forcePathStyle: true` cho URL `http://localhost:9154/demo-bucket/uploads/x.txt`.
AWS S3 thật thì để mặc định.

### 7.5 Content-Type: ký hay không ký

SDK mặc định **không ký** `content-type` (`X-Amz-SignedHeaders=host`). Đã thử: URL ký với `ContentType: 'text/plain'`
nhưng không ký header, PUT với `Content-Type: image/png` vẫn `200`, file lưu thành `image/png`. Demo truyền
`signableHeaders: new Set(['content-type'])` nên client phải gửi đúng loại đã khai: khác là `403`, thiếu là `403`
(bảng ở mục 6). Trên trình duyệt, dùng đúng `headers` server trả về ở bước ①.

Content-Type đúng thì lúc tải về S3 trả lại đúng loại, trình duyệt hiện ảnh thay vì tải file xuống. Nhưng đây là loại
**client khai**, S3 không kiểm tra nội dung file: ký `content-type` chỉ ép client khai trước, không chặn được ai gửi
file `.exe` với `Content-Type: image/png`. Cần chắc thì kiểm tra file sau khi upload.

### 7.6 URL dùng được nhiều lần, không thu hồi từng URL được

Đã thử: PUT lần 2 bằng cùng URL là `200` (ghi đè file), GET lần 2 là `200`. Trong thời hạn, ai có URL đều dùng được:
URL lọt vào log, lịch sử trình duyệt, header `Referer`, tin nhắn... là lọt quyền. Không có API thu hồi riêng một URL;
chỉ có cách để thời hạn ngắn, xoá file, hoặc vô hiệu hoá access key đã dùng để ký (mọi URL ký bằng key đó cùng chết;
chưa thử).

### 7.7 Ký URL không kiểm tra gì cả

Đã thử: ký GET cho key không tồn tại vẫn ra URL, dùng URL đó thì `404 NoSuchKey`. Server ký gì thì client làm được
nấy, nên mọi kiểm tra phải làm **trước khi ký**: user có quyền với file này không, loại file và tên file có hợp lệ
không. Demo chỉ làm hai việc: tự đặt key cho upload, và chỉ ký download cho key bắt đầu bằng `uploads/`.

---

## 8. Lên production

Chưa thử trên AWS S3 hay R2: các dòng dưới là cấu hình thông thường theo tài liệu của từng bên.

Đổi `createS3Client` trong `server.js` theo kho dùng thật:

| | AWS S3 | Cloudflare R2 | MinIO, RustFS tự host |
|---|---|---|---|
| `endpoint` | bỏ, SDK tự tính theo region | `https://<account_id>.r2.cloudflarestorage.com` | `https://s3.example.com` |
| `region` | region của bucket, ví dụ `ap-southeast-1` | `auto` | `us-east-1` (mặc định) |
| `forcePathStyle` | bỏ (mặc định `false`) | để `true` cũng được | `true` |
| Hai client `s3` và `signer` | một client là đủ (endpoint public sẵn) | một client | hai client nếu app gọi kho qua mạng nội bộ |

Thêm:

- **Key riêng, quyền hẹp.** Không ký bằng key root. Tạo user hay access key chỉ có quyền `s3:PutObject`, `s3:GetObject`
  trên `demo-bucket/uploads/*` (thêm `s3:ListBucket` trên `demo-bucket` nếu cần liệt kê file): URL chỉ làm được những
  gì key ký nó được làm. RustFS console có sẵn mục **Identity → Users, Policies, Access Keys** (đã thấy, chưa thử tạo).

  ```json
  {
    "Version": "2012-10-17",
    "Statement": [
      { "Effect": "Allow", "Action": ["s3:PutObject", "s3:GetObject"], "Resource": ["arn:aws:s3:::demo-bucket/uploads/*"] }
    ]
  }
  ```

- **HTTPS.** URL là chìa khoá tạm thời; đi qua HTTP là ai nghe được cũng dùng được.
- **Thời hạn ngắn.** Upload vài phút là đủ. Download đặt theo nhu cầu, nhưng nhớ mục 7.6.
- **Giới hạn dung lượng.** Presigned PUT không giới hạn được kích thước file (mục 6: `UNSIGNED-PAYLOAD`). Cần giới hạn
  thì dùng presigned **POST** (`@aws-sdk/s3-presigned-post`, điều kiện `content-length-range`). File lớn dùng multipart
  upload, ký URL cho từng part. Cả hai chưa thử.
- **Không log nguyên URL đã ký**, hoặc cắt bỏ `X-Amz-Signature` trước khi log.
- **Tạo bucket bằng hạ tầng** (Terraform, script), không để app tự tạo như demo.

---

## 9. Dọn dẹp

```bash
docker compose down -v      # xoá container, network và volume rustfs-data (mất các file đã upload)
docker image rm presigned-url-demo-app:1.0.0 rustfs/rustfs:1.1.0 node:26-alpine   # nếu không dùng nữa
```

Image `rustfs/rustfs:1.1.0` nặng 1,1 GB, image app 292 MB.

---

## 10. Tham khảo

- AWS S3: [Sharing objects with presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ShareObjectPreSignedURL.html) ·
  [Uploading objects with presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html) ·
  [Authenticating requests: query parameters (SigV4)](https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html)
- AWS SDK for JavaScript v3: [`@aws-sdk/s3-request-presigner`](https://www.npmjs.com/package/@aws-sdk/s3-request-presigner) ·
  [Data integrity protections for Amazon S3](https://docs.aws.amazon.com/sdkref/latest/guide/feature-dataintegrity.html) (mục 7.3)
- RustFS: [github.com/rustfs/rustfs](https://github.com/rustfs/rustfs) · [docs.rustfs.com](https://docs.rustfs.com)
- MDN: [Cross-Origin Resource Sharing (CORS)](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)
- Cùng repo: Node.js + Docker có healthcheck, tracing: [150_nodejs_signoz](../150_nodejs_signoz/docs/README.md) ·
  nginx đứng trước app: [153_nginx_basic_auth](../153_nginx_basic_auth/README.md)

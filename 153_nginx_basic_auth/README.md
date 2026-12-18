# nginx HTTP Basic Auth

Ví dụ bật **HTTP Basic Auth** (hỏi tên đăng nhập và mật khẩu trước khi vào trang) bằng **nginx**, chạy bằng
**Docker Compose**. Dùng khi cần khoá nhanh một trang staging, một công cụ nội bộ, hoặc một giao diện web không có
đăng nhập riêng, mà không phải sửa code của app. README đi qua từng tình huống hay gặp: khoá cả site, chừa đường dẫn
health check, khu vực chỉ admin vào được, đặt nginx trước một app, cho IP tin cậy vào thẳng, rồi tới quản lý user,
log, các bẫy cấu hình và cách đưa lên production.

**Chỉ cần ví dụ đơn giản nhất** (vào web là hỏi user/mật khẩu, không gì thêm)? Xem thư mục
[`simple/`](simple/README.md): một container nginx, một file cấu hình 10 dòng.

**Đã có nginx đang chạy?** Đi thẳng tới [mục 10](#10-thêm-vào-nginx-đang-có): thêm Basic Auth vào cấu hình có sẵn
và reload, không cần chạy demo.

**Muốn hiểu từng dòng?** [CONFIG_EXPLAINED.md](CONFIG_EXPLAINED.md) giải thích từng dòng của `docker-compose.yml` và
`default.conf`, nginx chọn `location` nào, kiểm tra mật khẩu ở bước nào, và cấu trúc một dòng trong `.htpasswd`.

```
 Trình duyệt / curl ──► http://localhost:8153    nginx: hỏi user/mật khẩu, so với nginx/auth/*.htpasswd
                                                   │ đúng
                                                   ├──► file tĩnh trong html/        /  /admin/  /office/
                                                   └──► app (traefik/whoami)         /app/   (app nhận X-Remote-User)
                         không cần mật khẩu:  /health   /.well-known/acme-challenge/
```

| Thành phần | Image | Phiên bản |
|---|---|---|
| nginx | `nginx:1.31-alpine` | 1.31.11, Alpine 3.24 |
| App phía sau | `traefik/whoami` | v1.12.0: in lại request nó nhận, để thấy nginx chuyển tiếp gì |
| Công cụ tạo user | `httpd:2.4-alpine` | Apache 2.4.72, chỉ dùng lệnh `htpasswd` |

> **Mức độ kiểm chứng.** Chạy thật ngày 16/12/2026 trên Windows 11, Docker Desktop (Engine 29.9.3, Compose v5.7.0).
> Mọi kết quả trong README chép từ các lần chạy đó: bảng kết quả, header, log, các lệnh `htpasswd`. Bảng định dạng
> hash (mục 5.3) thử trên cả image nginx Alpine lẫn Debian. Các cấu hình ở mục 8 và 9 (HTTPS, giới hạn request)
> thử bằng container nginx tạm. Chỗ ghi "chưa thử" là chưa chạy.

---

## Mục lục

1. [Chạy nhanh](#1-chạy-nhanh)
2. [Basic Auth hoạt động thế nào](#2-basic-auth-hoạt-động-thế-nào)
3. [Cấu trúc thư mục](#3-cấu-trúc-thư-mục)
4. [Cấu hình từng tình huống](#4-cấu-hình-từng-tình-huống)
5. [Quản lý user (htpasswd)](#5-quản-lý-user-htpasswd)
6. [Dùng trên trình duyệt](#6-dùng-trên-trình-duyệt)
7. [Log](#7-log)
8. [Bẫy thường gặp](#8-bẫy-thường-gặp)
9. [Lên production](#9-lên-production)
10. [Thêm vào nginx đang có](#10-thêm-vào-nginx-đang-có)
11. [Xử lý sự cố](#11-xử-lý-sự-cố)
12. [Dọn dẹp](#12-dọn-dẹp)
13. [Tham khảo](#13-tham-khảo)

---

## 1. Chạy nhanh

```bash
cd 153_nginx_basic_auth
docker compose up -d
docker compose ps                    # nginx hiện (healthy)
```

Mở **http://localhost:8153**, trình duyệt hiện hộp thoại đăng nhập: nhập `admin` / `admin123`.

| User | Mật khẩu | Có trong file | Vào được |
|---|---|---|---|
| `admin` | `admin123` | `users.htpasswd`, `admins.htpasswd` | Mọi trang, kể cả `/admin/` |
| `viewer` | `viewer123` | `users.htpasswd` | Mọi trang trừ `/admin/` |

Hai tài khoản này là **tài khoản mẫu**, file hash được commit sẵn để chạy được ngay. Dùng thật thì tạo user và mật
khẩu của mình (mục 5) và đừng commit file user.

Kết quả từng đường dẫn, đo bằng `curl` trên máy host (mã HTTP):

| Đường dẫn | Không đăng nhập | `viewer` | `admin` | Sai mật khẩu | User không tồn tại |
|---|---|---|---|---|---|
| `/` | 401 | 200 | 200 | 401 | 401 |
| `/health` | 200 | 200 | 200 | 200 | 200 |
| `/.well-known/acme-challenge/demo-token` | 200 | 200 | 200 | 200 | 200 |
| `/admin/` | 401 | **401** | 200 | 401 | 401 |
| `/app/` | 401 | 200 | 200 | 401 | 401 |
| `/office/` | 401 | 200 | 200 | 401 | 401 |
| `/errors/401.html` | 404 | 404 | 404 | 404 | 404 |

Tự kiểm tra:

```bash
curl -i http://localhost:8153/                          # 401 kèm WWW-Authenticate
curl -u viewer:viewer123 http://localhost:8153/          # 200
curl -u viewer:viewer123 -o /dev/null -w "%{http_code}\n" http://localhost:8153/admin/   # 401
```

Cổng 8153 bị chiếm thì đổi: `NGINX_PORT=9000 docker compose up -d` (PowerShell: `$env:NGINX_PORT=9000; docker compose up -d`).

---

## 2. Basic Auth hoạt động thế nào

```
 Trình duyệt / curl                                    nginx
 ① GET /                         ────────────────────►  chưa có header Authorization
   ◄──── 401  WWW-Authenticate: Basic realm="Khu vuc noi bo"
 ② (trình duyệt hiện hộp thoại, người dùng gõ viewer / viewer123)
   GET /   Authorization: Basic dmlld2VyOnZpZXdlcjEyMw==  ──►  giải base64 → "viewer:viewer123"
                                                                so mật khẩu với hash trong users.htpasswd
   ◄──── 200 (đúng)  hoặc  401 (sai)
 ③ Mọi request sau, trình duyệt tự gửi lại đúng header Authorization đó
```

Kết quả thật:

```
$ curl -i http://localhost:8153/
HTTP/1.1 401 Unauthorized
Content-Type: text/html
WWW-Authenticate: Basic realm="Khu vuc noi bo"

$ curl -v -u viewer:viewer123 http://localhost:8153/
> GET / HTTP/1.1
> Authorization: Basic dmlld2VyOnZpZXdlcjEyMw==
< HTTP/1.1 200 OK
```

Header `Authorization` chỉ là base64 của `user:mật khẩu`, **không mã hoá**. Ai đọc được request đều giải ra ngay:

```
$ echo "dmlld2VyOnZpZXdlcjEyMw==" | base64 -d
viewer:viewer123
```

Ba hệ quả cần nhớ:

- **Ngoài máy cá nhân phải chạy qua HTTPS** (mục 9.1), nếu không mật khẩu đi trên mạng như chữ thường.
- **Không có phiên đăng nhập.** Mật khẩu đi kèm *mọi* request (cả ảnh, CSS, JS) và nginx kiểm tra lại *mọi* request.
  Vì vậy hash càng chậm thì trang càng chậm (mục 5.4).
- **Không có nút đăng xuất.** Trình duyệt nhớ mật khẩu đến khi đóng hết cửa sổ (mục 6).

`auth_basic` đặt được ở `http`, `server`, `location`; khối con **kế thừa** từ khối cha, đặt lại thì **ghi đè**, còn
`auth_basic off;` thì tắt hẳn cho khối đó.

---

## 3. Cấu trúc thư mục

```
153_nginx_basic_auth/
├── README.md
├── CONFIG_EXPLAINED.md         giải thích từng dòng cấu hình và thứ tự nginx xử lý request
├── simple/                     ví dụ đơn giản nhất: vào web là hỏi user/mật khẩu (cổng 8154)
├── docker-compose.yml          nginx + app (whoami) + công cụ htpasswd (profile "tools")
├── nginx/
│   ├── conf.d/default.conf     toàn bộ cấu hình Basic Auth, mỗi location một tình huống
│   └── auth/
│       ├── users.htpasswd      admin, viewer: dùng cho cả site
│       └── admins.htpasswd     chỉ admin: dùng cho /admin/
└── html/                       trang tĩnh
    ├── index.html              /
    ├── admin/index.html        /admin/
    ├── office/index.html       /office/
    ├── errors/401.html         trang 401 dễ đọc (mục 4.6)
    └── .well-known/acme-challenge/demo-token    file mẫu cho mục 4.2
```

Cả ba thư mục `conf.d`, `auth`, `html` được gắn vào container ở chế độ chỉ đọc (`:ro`).

---

## 4. Cấu hình từng tình huống

Tất cả nằm trong [`nginx/conf.d/default.conf`](nginx/conf.d/default.conf). Sửa xong thì kiểm tra rồi nạp lại:

```bash
docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload
```

### 4.1 Khoá cả site

```nginx
server {
    auth_basic           "Khu vuc noi bo";
    auth_basic_user_file /etc/nginx/auth/users.htpasswd;

    location / {
        try_files $uri $uri/ =404;
    }
}
```

Đặt ở mức `server` thì mọi `location` bên trong đều kế thừa, kể cả location thêm sau này: an toàn hơn việc nhớ đặt
cho từng location (mục 8.2). Chuỗi realm nên để ASCII: nó đi trong header, chữ có dấu hiện không ổn định trên
trình duyệt.

### 4.2 Chừa đường dẫn không cần mật khẩu

```nginx
location = /health {
    auth_basic off;
    access_log off;
    default_type text/plain;
    return 200 "ok\n";
}

location ^~ /.well-known/acme-challenge/ {
    auth_basic off;
    default_type text/plain;
    try_files $uri =404;
}
```

- `/health`: cho load balancer, monitoring, Docker healthcheck (healthcheck trong `docker-compose.yml` gọi chính
  đường dẫn này nên không phải biết mật khẩu).
- `/.well-known/acme-challenge/`: certbot kiểu HTTP-01 cần Let's Encrypt tải được file ở đây; khoá lại là không gia
  hạn được chứng chỉ. `^~` để không location regex nào giành mất đường dẫn này (mục 8.2).

### 4.3 Một khu vực, danh sách user riêng

```nginx
location /admin/ {
    auth_basic           "Admin";
    auth_basic_user_file /etc/nginx/auth/admins.htpasswd;
    try_files $uri $uri/ =404;
}
```

Đặt lại `auth_basic_user_file` là **thay** file của server, không gộp hai file. `viewer` gõ đúng mật khẩu của mình
vẫn bị 401, log ghi: `user "viewer" was not found in "/etc/nginx/auth/admins.htpasswd"`. Realm khác (`Admin`) nên
trình duyệt hỏi lại mật khẩu khi vào khu này.

### 4.4 Đặt trước một app

```nginx
location /app/ {
    proxy_pass http://app:80/;
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Remote-User     $remote_user;
    proxy_set_header Authorization     "";
}
```

App `whoami` in lại request nó nhận được. Đăng nhập bằng `viewer`:

```
$ curl -u viewer:viewer123 http://localhost:8153/app/
GET / HTTP/1.1
Host: localhost
X-Forwarded-For: 172.20.0.1
X-Forwarded-Proto: http
X-Real-Ip: 172.20.0.1
X-Remote-User: viewer
```

- App biết ai đang dùng qua `X-Remote-User`, không phải tự làm đăng nhập.
- **Không có dòng `Authorization`**: mật khẩu dừng ở nginx, không xuống app.
- **Không giả mạo được**: client tự gửi `-H "X-Remote-User: admin"` thì app vẫn chỉ thấy `X-Remote-User: viewer`,
  vì `proxy_set_header` thay hẳn header cùng tên.
- `proxy_pass` có `/` ở cuối nên phần `/app/` bị cắt: app nhận `GET /` (mục 8.5).
- Container `app` không mở cổng ra máy host, nên chỉ vào được qua nginx, tức là luôn qua Basic Auth.

Áp dụng cho app thật (một giao diện quản trị, dashboard không có đăng nhập...): đổi `proxy_pass` sang app đó. App
chạy ở đường dẫn con như `/app/` thường phải cấu hình đường dẫn gốc; không thì dùng `location /` hoặc một tên miền
riêng cho app.

### 4.5 IP tin cậy vào thẳng, IP khác phải đăng nhập

```nginx
location /office/ {
    satisfy any;
    allow 127.0.0.1;
    deny  all;
    try_files $uri $uri/ =404;
}
```

`satisfy any` nghĩa là chỉ cần qua **một** trong hai lớp: IP nằm trong `allow`, hoặc đăng nhập đúng. Mặc định là
`satisfy all` (phải qua cả hai, mục 8.3). Demo chỉ cho `127.0.0.1`, tức request đi từ chính container nginx:

```
$ docker compose exec -T nginx wget -qO- http://127.0.0.1/office/      # không mật khẩu, vào được
<h1>Trang văn phòng</h1>

$ docker compose exec -T nginx wget -qO- http://127.0.0.1/admin/       # /admin/ không có allow: vẫn hỏi
wget: server returned error: HTTP/1.1 401 Unauthorized
```

Từ máy host (IP `172.20.0.1` trong mạng Docker) thì `/office/` vẫn hỏi mật khẩu như bảng ở mục 1. Thực tế thay
`127.0.0.1` bằng dải IP văn phòng hoặc VPN, ví dụ `allow 10.10.0.0/16;`. nginx đứng sau load balancer thì phải
cấu hình `real_ip` trước (mục 9.3), không thì mọi request đều mang IP của load balancer.

### 4.6 Trang 401 dễ đọc

```nginx
error_page 401 /errors/401.html;
location ^~ /errors/ {
    auth_basic off;
    internal;
}
```

Bấm **Cancel** ở hộp thoại đăng nhập là thấy trang [`html/errors/401.html`](html/errors/401.html) thay cho trang 401
mặc định. Header `WWW-Authenticate` vẫn được gửi nên trình duyệt vẫn hỏi mật khẩu. Trang lỗi phải mở được không cần
mật khẩu (`auth_basic off`); `internal` để không ai vào thẳng được, `/errors/401.html` gõ trực tiếp trả 404.

---

## 5. Quản lý user (htpasswd)

### 5.1 Thêm, đổi, xoá user

Service `htpasswd` trong `docker-compose.yml` chạy lệnh `htpasswd` của Apache, thư mục làm việc là `nginx/auth`:

```bash
# Thêm user, hoặc đổi mật khẩu nếu user đã có (-b: mật khẩu trên dòng lệnh, -B: bcrypt)
docker compose run --rm htpasswd -bB users.htpasswd dev dev123
#   Adding password for user dev

# Đổi mật khẩu mà không để mật khẩu trên dòng lệnh (-i: đọc từ stdin)
printf 'NewPass-2026\n' | docker compose run --rm -T htpasswd -iB users.htpasswd dev
#   Updating password for user dev

# Xoá user
docker compose run --rm htpasswd -D users.htpasswd dev
#   Deleting password for user dev

# Kiểm tra mật khẩu, không sửa file
docker compose run --rm htpasswd -vb users.htpasswd viewer viewer123
#   Password for user viewer correct.          (sai thì: password verification failed)

# Tạo file mới (-c GHI ĐÈ file nếu đã có)
docker compose run --rm htpasswd -cbB team.htpasswd alice 'mat-khau-dai'
```

Gõ mật khẩu ở dấu nhắc thay vì trên dòng lệnh: bỏ `-b`, ví dụ `docker compose run --rm htpasswd -B users.htpasswd dev`
(chưa thử: cần terminal tương tác).

- **Không cần reload nginx**: nginx đọc lại file user ở mỗi request. Đã thử: thêm `dev` là đăng nhập được ngay, xoá
  xong là 401 ngay.
- Chỉ gõ **tên file**, không gõ `/auth/users.htpasswd`: Git Bash tự đổi tham số bắt đầu bằng `/` thành
  `C:/Program Files/Git/...`. PowerShell chạy y hệt.
- Mật khẩu đi qua `-b` nằm lại trong lịch sử shell; dùng `-i` hoặc dấu nhắc cho mật khẩu thật.

### 5.2 Không dùng Docker

```bash
sudo apt install apache2-utils               # Debian/Ubuntu; RHEL/Rocky: dnf install httpd-tools
htpasswd -B /etc/nginx/auth/users.htpasswd alice

# Chỉ có openssl: SHA-512 crypt, nginx nhận được (mục 5.3)
printf 'alice:%s\n' "$(openssl passwd -6 'mat-khau-dai')" >> users.htpasswd
```

Dòng `openssl passwd -6` đã thử; lệnh `apt install` và `htpasswd` trên máy Linux chưa thử, là cách cài thông thường.
Mỗi dòng của file có dạng `user:hash`.

### 5.3 Định dạng hash nginx nhận

nginx tự xử lý `$apr1$`, `{SHA}`, `{SSHA}`, `{PLAIN}`, còn lại chuyển cho hàm `crypt()` của hệ điều hành, nên kết
quả có thể khác giữa Alpine (musl) và Debian (glibc). Đã thử từng dòng với nginx 1.31.11, mật khẩu đúng vào được,
mật khẩu sai bị 401:

| Định dạng | Tạo bằng | Alpine | Debian | Ghi chú |
|---|---|---|---|---|
| bcrypt `$2y$` | `htpasswd -B` | có | có | **Nên dùng** |
| SHA-512 crypt `$6$` | `openssl passwd -6` | có | có | Dùng được khi không có `htpasswd` |
| SHA-256 crypt `$5$` | `openssl passwd -5` | có | có | |
| Apache MD5 `$apr1$` | `htpasswd -m` | có | có | Hash nhanh, dễ dò nếu lộ file |
| MD5 crypt `$1$` | `openssl passwd -1` | có | có | Hash nhanh, dễ dò nếu lộ file |
| `{SHA}` | `htpasswd -s` | có | có | SHA-1 không salt, yếu |
| DES crypt | `htpasswd -d` | có | có | **Chỉ dùng 8 ký tự đầu**: mật khẩu `secret123`, gõ `secret12XYZ` cũng vào được |
| `{PLAIN}mật-khẩu` | gõ tay | có | có | Lưu thẳng mật khẩu |
| Mật khẩu trần, không tiền tố | `htpasswd -p` | **không** | **không** | Luôn 401 |

File lưu kiểu xuống dòng Windows (CRLF) vẫn chạy trên cả hai.

### 5.4 Chọn cost cho bcrypt

Vì nginx kiểm tra mật khẩu ở mọi request, độ chậm của hash cộng thẳng vào thời gian trả lời. Đo trên máy thử
(10 request liên tiếp, cùng một kết nối, qua Docker Desktop):

| Hash | Thời gian trung bình mỗi request |
|---|---|
| Không có Basic Auth | 21 ms |
| `$apr1$` | 23 ms |
| `$6$` (SHA-512 crypt) | 27 ms |
| bcrypt cost 5 (mặc định của `htpasswd -B`) | 27 ms |
| bcrypt cost 10 (`-C 10`) | 108 ms |
| bcrypt cost 12 (`-C 12`) | 375 ms |

Một trang có 30 file ảnh, CSS, JS với cost 12 là 30 lần tốn khoảng 0,35 giây CPU. Nên giữ cost mặc định của
`htpasswd -B` và bù bằng **mật khẩu dài, ngẫu nhiên** (ví dụ `openssl rand -base64 18`). Con số đổi theo máy, nhưng
tỉ lệ giữa các dòng thì tương tự.

---

## 6. Dùng trên trình duyệt

- Mở http://localhost:8153: trình duyệt hiện hộp thoại đăng nhập của chính nó, không phải trang web.
- Bấm **Cancel**: thấy trang 401 ở mục 4.6.
- Trình duyệt nhớ mật khẩu cho tới khi đóng **hết** cửa sổ. Không có đăng xuất; muốn đổi user thì mở cửa sổ ẩn danh.
- Vào `/admin/` bằng `viewer` thì bị hỏi lại (realm khác), gõ `admin` / `admin123` là vào.
- Đừng ghi mật khẩu vào URL dạng `http://user:pass@host/`: nó nằm lại trong lịch sử trình duyệt và log.

Phần này là hành vi chung của trình duyệt với Basic Auth; README kiểm tra bằng `curl`, chưa thử tự động trên trình
duyệt.

---

## 7. Log

```bash
docker compose logs -f nginx
```

Access log có tên user ở cột thứ ba:

```
172.20.0.1 - - [16/Dec/2026:04:41:17 +0000] "GET / HTTP/1.1" 401 431 "-" "curl/8.10.1" "-"
172.20.0.1 - viewer [16/Dec/2026:04:41:17 +0000] "GET / HTTP/1.1" 401 431 "-" "curl/8.10.1" "-"
172.20.0.1 - ghost [16/Dec/2026:04:41:17 +0000] "GET / HTTP/1.1" 401 431 "-" "curl/8.10.1" "-"
172.20.0.1 - viewer [16/Dec/2026:04:41:18 +0000] "GET /app/ HTTP/1.1" 200 262 "-" "curl/8.10.1" "-"
```

Tên ở dòng **401** chỉ là tên người ta gõ, không phải đã đăng nhập được: đọc cùng mã trạng thái.

Error log cho biết lý do từ chối:

| Dòng log | Nghĩa |
|---|---|
| `user "viewer": password mismatch` | User có trong file, sai mật khẩu |
| `user "ghost" was not found in "/etc/nginx/auth/users.htpasswd"` | Không có user này trong file đó |
| `user "viewer" was not found in "/etc/nginx/auth/admins.htpasswd"` | User có trong file khác, không có trong file của khu vực này (mục 4.3) |
| *(không có dòng nào)* | Request không gửi mật khẩu: chỉ có dòng 401 ở access log |

Hai dòng đầu là thứ cần đếm nếu muốn chặn IP dò mật khẩu bằng fail2ban (chưa thử).

---

## 8. Bẫy thường gặp

### 8.1 `return` chạy trước bước kiểm tra mật khẩu

nginx xử lý request theo từng bước: `rewrite` (gồm `return`) → `access` (`auth_basic`, `allow`/`deny`) → `content`.
Location chỉ có `return` thì trả lời ngay ở bước rewrite, **không bao giờ tới bước hỏi mật khẩu**:

```nginx
location /ret/ {
    auth_basic "t";
    auth_basic_user_file /etc/nginx/auth/users.htpasswd;
    return 200 "secret via return\n";             # KHÔNG được bảo vệ
}
```

Thử bằng một container nginx tạm chỉ chứa đoạn cấu hình này (cổng 18080), demo không có location `/ret/`:

```
$ curl http://localhost:18080/ret/              # không mật khẩu
secret via return                               # HTTP 200
```

Cách sửa: để `try_files` (chạy sau bước access) chuyển sang một location có tên rồi mới `return`:

```nginx
location /fixed/ {
    auth_basic "t";
    auth_basic_user_file /etc/nginx/auth/users.htpasswd;
    try_files /nonexistent @fixed_ok;
}
location @fixed_ok {
    default_type text/plain;
    return 200 "secret via try_files + named location\n";
}
```

Đã thử: `/fixed/` không mật khẩu là 401, đúng mật khẩu là 200, sai mật khẩu là 401. `/health` trong demo dùng
`return` được vì nó vốn công khai.

### 8.2 Location regex giành mất đường dẫn đã khoá

nginx chọn location theo thứ tự: tìm location prefix dài nhất, rồi **thử các location regex, regex nào khớp thì
dùng regex đó**. Khoá ở `location /admin/` nhưng có `location ~ \.txt$` (hay `~ \.php$` với PHP) ở chỗ khác thì
`/admin/info.txt` đi vào location regex, **không còn Basic Auth**. Thử bằng container nginx tạm (cổng 18090) có
`location /admin/ { auth_basic ...; }` và `location ~ \.txt$ { ... }`:

```
$ curl http://localhost:18090/admin/info.txt        # không mật khẩu
admin page                                          # HTTP 200
```

Cách sửa, chọn một: đặt `auth_basic` ở mức `server` như demo (mục 4.1); hoặc dùng `^~` để chặn regex và đặt regex
vào bên trong:

```nginx
location ^~ /secure/ {
    auth_basic "t";
    auth_basic_user_file /etc/nginx/auth/users.htpasswd;
    location ~ \.txt$ { default_type text/plain; }
}
```

Đã thử: `/secure/info.txt` không mật khẩu là 401, đăng nhập đúng là 200.

### 8.3 `allow`/`deny` mà quên `satisfy any`

Mặc định là `satisfy all`: phải đúng IP **và** đúng mật khẩu. IP ngoài danh sách thì bị **403** dù mật khẩu đúng,
log ghi `access forbidden by rule`. Muốn "IP tin cậy vào thẳng, còn lại hỏi mật khẩu" thì phải có `satisfy any`
(mục 4.5).

### 8.4 Đặt `auth_basic_user_file` ở location con là thay, không gộp

Xem mục 4.3: user của `users.htpasswd` không tự có quyền ở location dùng `admins.htpasswd`. Muốn một user vào được
cả hai thì thêm user đó vào cả hai file.

### 8.5 `proxy_pass` có hay không có `/` ở cuối

`proxy_pass http://app:80/;` (có `/`) cắt phần `/app/`: request `/app/x` tới app thành `/x`. `proxy_pass http://app:80;`
(không có `/`) giữ nguyên `/app/x`. Chọn theo việc app có biết nó đang chạy dưới `/app/` hay không.

### 8.6 Chuyển hướng làm mất cổng khi chạy trong Docker

Gõ `/admin` (thiếu `/` cuối), nginx trả 301 để thêm `/`. Mặc định nó ghi địa chỉ đầy đủ bằng cổng **nó nghe trong
container**, không phải cổng trên máy host. Đã gặp ở demo này trước khi sửa:

```
$ curl -I -u admin:admin123 http://localhost:8153/admin
HTTP/1.1 301 Moved Permanently
Location: http://localhost/admin/          <- mất cổng 8153, trình duyệt sang nhầm cổng 80
```

Sửa bằng một dòng trong `server { }` (demo đã có):

```nginx
absolute_redirect off;
```

```
$ curl -I -u admin:admin123 http://localhost:8153/admin
HTTP/1.1 301 Moved Permanently
Location: /admin/                          <- đường dẫn tương đối, trình duyệt giữ localhost:8153
```

Gặp khi cổng máy host khác cổng nginx nghe (port mapping của Docker, hoặc đứng sau proxy khác).

---

## 9. Lên production

### 9.1 Bắt buộc HTTPS

```nginx
server {
    listen 80;
    server_name wiki.example.com;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl;
    http2 on;
    server_name wiki.example.com;

    ssl_certificate     /etc/letsencrypt/live/wiki.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/wiki.example.com/privkey.pem;

    add_header Strict-Transport-Security "max-age=31536000" always;

    auth_basic           "Khu vuc noi bo";
    auth_basic_user_file /etc/nginx/auth/users.htpasswd;

    location / {
        proxy_pass http://127.0.0.1:3000;        # app của bạn, thêm các proxy_set_header như mục 4.4
    }
}
```

Đã thử cấu hình này (thay `proxy_pass` bằng trang tĩnh) với chứng chỉ tự ký: `nginx -t` hợp lệ; `http://` chuyển
`301` sang `https://`, trừ `/.well-known/acme-challenge/` vẫn đi http; qua HTTPS không mật khẩu là 401, đúng mật
khẩu là 200; có header `Strict-Transport-Security`. Cổng 80 không có `auth_basic` vì chỉ làm chuyển hướng.

### 9.2 Làm chậm việc dò mật khẩu

```nginx
# Đặt ngoài server { } (file trong conf.d nằm sẵn trong khối http)
limit_req_zone $binary_remote_addr zone=login:10m rate=5r/s;

location / {
    limit_req zone=login burst=10 nodelay;
    limit_req_status 429;
    ...
}
```

Đã thử: 25 request liên tiếp từ một IP, 11 cái được trả lời (1 + `burst=10`), 14 cái nhận `429`, log ghi
`limiting requests, excess: ... by zone "login"`. Giới hạn này tính **mọi** request của IP đó, kể cả request đã đăng
nhập (trang nhiều ảnh cũng bị chặn), nên đặt `rate`/`burst` theo lượng request thật của trang. Chặn riêng IP gõ sai
nhiều lần thì dùng fail2ban đọc error log (mục 7).

### 9.3 nginx đứng sau load balancer hoặc proxy khác

Khi đó `$remote_addr` là IP của load balancer: `allow`/`deny` ở mục 4.5 và log đều sai. Khai báo IP của load balancer
để nginx lấy IP thật từ header (chưa thử):

```nginx
set_real_ip_from 10.0.0.0/8;           # dải IP của load balancer
real_ip_header   X-Forwarded-For;
real_ip_recursive on;
```

### 9.4 Giữ bí mật

- Không commit file user thật: thêm `nginx/auth/*.htpasswd` vào `.gitignore` của project thật (demo này commit file
  mẫu có chủ đích).
- Trên máy chủ Linux: `chmod 640 users.htpasswd` và cho nhóm của user chạy nginx đọc, ví dụ
  `chown root:www-data users.htpasswd` (nginx của Debian/Ubuntu) hoặc `chown root:nginx users.htpasswd` (RHEL, gói của
  nginx.org). Chưa thử, xem user thật ở dòng `user` trong `/etc/nginx/nginx.conf`.
- Basic Auth hợp với ít người dùng. Nhiều người, cần đăng xuất, cần SSO thì cân nhắc đăng nhập qua OIDC (ví dụ
  oauth2-proxy đứng trước app).

---

## 10. Thêm vào nginx đang có

Không cần dựng demo. Với nginx đang chạy, cài trên máy chủ hoặc trong Docker, làm năm bước dưới. Đã thử trên bản
sao của một nginx thật đang chạy trong Docker: Alpine 3.24, nginx 1.31.10, site PHP (Laravel) có `location ~ \.php$`,
thư mục `conf.d` gắn từ máy host.

### 10.1 Tìm file cấu hình của site

```bash
sudo nginx -T | grep -nE "^# configuration file|server_name"            # nginx cài trên máy chủ
docker exec <container> nginx -T | grep -nE "^# configuration file|server_name"   # nginx trong Docker
```

`nginx -T` in toàn bộ cấu hình nginx đang dùng: dòng `# configuration file ...` cho biết file, dòng `server_name`
cho biết site nằm trong file nào. Hay gặp: `/etc/nginx/sites-available/<site>` (Debian/Ubuntu),
`/etc/nginx/conf.d/<site>.conf` (RHEL, gói của nginx.org, image Docker chính thức). Với Docker, sửa file ở **máy
host** (thư mục được gắn vào container), xem bằng `docker inspect <container>` phần `Mounts`.

### 10.2 Tạo file user, đặt ngoài thư mục web

```bash
# Máy chủ Debian/Ubuntu (RHEL/Rocky: sudo dnf install httpd-tools)
sudo apt install apache2-utils
sudo htpasswd -c -B /etc/nginx/.htpasswd admin       # -c chỉ dùng lần đầu: tạo mới, GHI ĐÈ file đã có
sudo htpasswd -B /etc/nginx/.htpasswd viewer         # thêm user khác: bỏ -c

# Không cài htpasswd: openssl hỏi mật khẩu rồi in hash SHA-512 crypt
printf 'admin:%s\n' "$(openssl passwd -6)" | sudo tee -a /etc/nginx/.htpasswd

# Máy có Docker: bcrypt bằng image httpd, không cài gì
docker run --rm httpd:2.4-alpine htpasswd -nbB admin 'mat-khau-dai' >> .htpasswd
```

- **Không đặt file trong thư mục web** (`root` của site), nếu không ai cũng tải được file hash về. Để cạnh cấu hình
  nginx, ví dụ `/etc/nginx/.htpasswd`.
- Để trong thư mục được `include .../*.conf` (như `conf.d/`) thì tên file **không** được kết thúc bằng `.conf`, để
  nginx không đọc nó như cấu hình. Đã thử: `conf.d/.htpasswd` cạnh `include /etc/nginx/conf.d/*.conf;`, `nginx -t`
  vẫn hợp lệ.
- **Docker**: file phải nằm trong thư mục đã gắn vào container. Nếu thư mục cấu hình (ví dụ `conf.d`) đã được gắn,
  để file ngay trong đó và trỏ tới `/etc/nginx/conf.d/.htpasswd`: không phải sửa `docker-compose.yml`. Gắn thêm
  volume mới thì phải tạo lại container một lần (`docker compose up -d`): container đang chạy không thêm được mount.
- Image nginx Alpine không có `htpasswd` lẫn `openssl`: tạo hash ở máy host rồi ghi vào thư mục được gắn.
- File nằm trong một repo git thì thêm nó vào `.gitignore`. Trên Linux: `chmod 640` (mục 9.4).

### 10.3 Thêm hai dòng vào khối `server`

```nginx
server {
    server_name example.com;
    root /var/www/example/public;

    auth_basic           "Khu vuc noi bo";
    auth_basic_user_file /etc/nginx/.htpasswd;

    location ~ \.php$ {
        ...
    }
    location / {
        ...
    }
}
```

Đặt ở mức `server`, **không** đặt trong `location /`. Site PHP luôn có `location ~ \.php$`, và URL `.php` gọi thẳng
sẽ đi vào location đó, bỏ qua auth của `location /` (mục 8.2). Đã thử trên bản sao site Laravel:

| Đặt `auth_basic` ở | `/` không mật khẩu | `/index.php` không mật khẩu | `/style.css` không mật khẩu |
|---|---|---|---|
| Trong `location /` | 401 | **502** (đã tới PHP-FPM, không qua auth) | 401 |
| Mức `server` | 401 | 401 | 401 |

Bản sao không chạy PHP-FPM nên request đã qua auth nhận 502. Muốn chừa đường dẫn không cần mật khẩu (health check,
ACME) thì thêm như mục 4.2. Site là API cho app hay hệ thống khác gọi vào thì bật Basic Auth là các client đó phải gửi
kèm user/mật khẩu, không thì hỏng.

### 10.4 Kiểm tra cấu hình rồi reload

```bash
# nginx cài trên máy chủ
sudo nginx -t && sudo systemctl reload nginx          # hoặc: sudo nginx -t && sudo nginx -s reload

# nginx trong Docker
docker exec <container> nginx -t && docker exec <container> nginx -s reload
docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload     # chạy trong thư mục có docker-compose.yml
```

`&&` chỉ reload khi `nginx -t` báo hợp lệ. Reload **không làm gián đoạn**: tiến trình master giữ nguyên (đã thử: PID
không đổi qua các lần reload), worker mới nhận cấu hình mới, worker cũ làm nốt request đang dở.

Lỡ cấu hình sai cũng không sập site. Đã thử với lỗi gõ `auth_basic_user_fil`:

```
$ nginx -t
nginx: [emerg] unknown directive "auth_basic_user_fil" in /etc/nginx/conf.d/app.conf:8
nginx: configuration file /etc/nginx/nginx.conf test failed
```

- `nginx -s reload` với cấu hình sai: in đúng lỗi đó, không nạp; site chạy tiếp cấu hình cũ.
- Gửi tín hiệu HUP thẳng cho master (cách nhiều unit systemd làm reload): log ghi `reconfiguring` rồi
  `[emerg] unknown directive ...`, site vẫn chạy cấu hình cũ.

`systemctl reload nginx` chưa thử (container thử không có systemd). Đừng dùng `restart` hay `docker restart` để áp
dụng cấu hình: restart dừng hẳn nginx, gặp cấu hình sai là không lên lại được.

### 10.5 Kiểm tra từ bên ngoài

```bash
curl -I https://example.com/                          # HTTP/1.1 401 Unauthorized, kèm WWW-Authenticate
curl -I -u admin:mat-khau https://example.com/        # 200 (app chuyển hướng thì 301/302)
curl -I -H "Host: example.com" http://127.0.0.1/      # thử ngay trên máy chủ, chưa cần DNS
```

Bị 401 dù đúng mật khẩu thì xem error log (mục 7): `sudo tail -f /var/log/nginx/error.log` hoặc
`docker logs -f <container>`. Về sau thêm, đổi, xoá user chỉ cần sửa file `.htpasswd`, không phải reload (mục 5.1).

---

## 11. Xử lý sự cố

| Hiện tượng | Nguyên nhân | Sửa |
|---|---|---|
| Luôn 401 dù đúng mật khẩu | Hash là mật khẩu trần không tiền tố; user nằm ở file khác; sửa nhầm file | Xem error log (mục 7) để biết nginx đang đọc file nào; tạo lại hash bằng `htpasswd -B` |
| 403 dù đúng mật khẩu, log `access forbidden by rule` | Có `deny` mà thiếu `satisfy any` | Mục 8.3 |
| 403 khi đã gửi mật khẩu, log `open() "...htpasswd" failed (2: No such file or directory)` | Sai đường dẫn `auth_basic_user_file`, hoặc file không được gắn vào container | Sửa đường dẫn, kiểm tra `volumes`. Không gửi mật khẩu thì vẫn chỉ thấy 401 |
| Một đường dẫn không hỏi mật khẩu dù đã khoá | `return` (mục 8.1), location regex (mục 8.2), `auth_basic off` ở khối cha, IP nằm trong `allow` với `satisfy any` | Xem lại location nào đang xử lý request đó |
| Mỗi trang tải chậm hẳn | bcrypt cost cao | Mục 5.4 |
| Đổi hoặc xoá mật khẩu mà trình duyệt vẫn vào được | Trình duyệt dùng lại mật khẩu đã nhớ cho tới khi bị 401 | Thử lại bằng `curl` hoặc cửa sổ ẩn danh |
| `htpasswd: cannot create file C:/Program Files/Git/auth/...` | Git Bash đổi tham số bắt đầu bằng `/` | Chỉ gõ tên file (mục 5.1) |
| `Bind for 0.0.0.0:8153 failed: port is already allocated` | Cổng đã có chương trình khác dùng | `NGINX_PORT=9000 docker compose up -d` |

---

## 12. Dọn dẹp

```bash
docker compose down
docker image rm nginx:1.31-alpine traefik/whoami:v1.12.0 httpd:2.4-alpine     # nếu không dùng nữa
```

---

## 13. Tham khảo

- Giải thích từng dòng cấu hình của demo: [CONFIG_EXPLAINED.md](CONFIG_EXPLAINED.md)
- nginx: [`ngx_http_auth_basic_module`](https://nginx.org/en/docs/http/ngx_http_auth_basic_module.html) ·
  [`ngx_http_access_module`](https://nginx.org/en/docs/http/ngx_http_access_module.html) ·
  [`satisfy`](https://nginx.org/en/docs/http/ngx_http_core_module.html#satisfy) ·
  [`location`](https://nginx.org/en/docs/http/ngx_http_core_module.html#location) ·
  [`ngx_http_limit_req_module`](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html) ·
  [`ngx_http_realip_module`](https://nginx.org/en/docs/http/ngx_http_realip_module.html)
- Apache [`htpasswd`](https://httpd.apache.org/docs/2.4/programs/htpasswd.html)
- [RFC 7617: The 'Basic' HTTP Authentication Scheme](https://www.rfc-editor.org/rfc/rfc7617)
- [traefik/whoami](https://github.com/traefik/whoami)
- nginx làm reverse proxy có HTTPS cho Outline: [152_outline mục 13](../152_outline/README.md#13-lưu-ý-khi-đưa-lên-production)

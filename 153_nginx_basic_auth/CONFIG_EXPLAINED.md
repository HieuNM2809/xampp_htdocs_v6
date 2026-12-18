# Giải thích chi tiết: từng file, từng dòng cấu hình

[README](README.md) cho biết mỗi tình huống chạy ra sao. File này giải thích **vì sao**: từng file trong thư mục,
từng dòng của `docker-compose.yml` và `nginx/conf.d/default.conf`, nginx chọn `location` nào, kiểm tra mật khẩu ở
bước nào, và một dòng trong file `.htpasswd` gồm những gì.

Mọi kết quả ghi "đã thử" lấy từ stack của thư mục này (nginx 1.31.11) ngày 18/12/2026. IP trong mạng Docker do
Docker cấp, trên máy bạn có thể khác.

---

## Mục lục

1. [Toàn cảnh](#1-toàn-cảnh)
2. [`docker-compose.yml` từng dòng](#2-docker-composeyml-từng-dòng)
3. [`nginx.conf` có sẵn trong image](#3-nginxconf-có-sẵn-trong-image)
4. [`default.conf` từng dòng](#4-defaultconf-từng-dòng)
5. [nginx chọn location nào](#5-nginx-chọn-location-nào)
6. [Các bước nginx xử lý một request](#6-các-bước-nginx-xử-lý-một-request)
7. [Đi theo từng request của demo](#7-đi-theo-từng-request-của-demo)
8. [File user `.htpasswd`](#8-file-user-htpasswd)
9. [Các trang HTML](#9-các-trang-html)
10. [Bảng tra cứu](#10-bảng-tra-cứu)

---

## 1. Toàn cảnh

```
 Máy host ── http://localhost:8153 ──► Docker chuyển cổng 8153 ──► nginx, cổng 80 trong container
                                                                     │
 ┌──────────────── mạng nginx-basic-auth_default (172.20.0.0/16) ───┼─────────────────────────────┐
 │  172.20.0.1  gateway của mạng: request từ máy host đi vào mang IP này                           │
 │  172.20.0.3  nginx ── proxy_pass http://app:80/ ──►  172.20.0.2  app (whoami), cổng 80           │
 └──────────────────────────────────────────────────────────────────────────────────────────────────┘

 Thư mục trên máy host    Gắn vào container nginx tại     Chế độ
 ./nginx/conf.d           /etc/nginx/conf.d               chỉ đọc
 ./nginx/auth             /etc/nginx/auth                 chỉ đọc
 ./html                   /usr/share/nginx/html           chỉ đọc
```

- Compose tạo riêng một mạng Docker cho project. Trong mạng đó **tên service là tên máy**: nginx gọi
  `http://app:80` là tới container `app`. Đã thử: `getent hosts app` trong container nginx trả `172.20.0.2`.
- Request từ trình duyệt hay `curl` trên máy host đi qua cổng 8153 rồi vào nginx với IP nguồn là gateway
  `172.20.0.1`. Vì thế app thấy `X-Real-Ip: 172.20.0.1` (README mục 4.4), và `/office/` coi máy host là "IP lạ".
- Chỉ nginx mở cổng ra máy host. `app` không có `ports`, nên mọi request tới app đều phải qua nginx, tức là qua
  Basic Auth.

---

## 2. `docker-compose.yml` từng dòng

```yaml
name: nginx-basic-auth
```

Tên project. Compose dùng nó để đặt tên container (`nginx-basic-auth-nginx-1`, `nginx-basic-auth-app-1`) và tên
mạng (`nginx-basic-auth_default`). Thiếu dòng này thì tên project lấy theo tên thư mục.

### 2.1 Service `nginx`

```yaml
  nginx:
    image: nginx:1.31-alpine
    restart: unless-stopped
    ports:
      - "${NGINX_PORT:-8153}:80"
```

| Dòng | Ý nghĩa |
|---|---|
| `image: nginx:1.31-alpine` | Image chính thức của nginx, nhánh 1.31 (lúc thử là 1.31.11), dựng trên Alpine Linux nên nhỏ. Tag `1.31` lên bản vá mới khi `docker compose pull`, không tự nhảy sang 1.32 |
| `restart: unless-stopped` | Container chết, hoặc Docker khởi động lại, thì Docker tự bật lại; trừ khi chính bạn đã `stop` nó |
| `"${NGINX_PORT:-8153}:80"` | Dạng `<cổng máy host>:<cổng trong container>`. `${NGINX_PORT:-8153}` lấy biến môi trường `NGINX_PORT` (hoặc từ file `.env`), không có thì dùng 8153. nginx trong container luôn nghe 80 |

```yaml
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - ./nginx/auth:/etc/nginx/auth:ro
      - ./html:/usr/share/nginx/html:ro
```

- Mỗi dòng gắn một thư mục của máy host vào container (bind mount): sửa file trên máy host là container thấy
  ngay. `:ro` nghĩa là chỉ đọc: nginx không ghi được gì vào đó.
- Gắn `./nginx/conf.d` **đè lên** `/etc/nginx/conf.d` của image, nên file cấu hình mặc định của image (trang
  "Welcome to nginx!") không còn, chỉ còn file của mình. `./html` cũng đè lên trang chào mặc định.
- Gắn cả thư mục `auth` thay vì từng file: thêm một file `.htpasswd` mới là container thấy luôn, không phải sửa
  `docker-compose.yml`.

```yaml
    depends_on:
      - app
```

Compose bật `app` trước `nginx`. Cần vì nginx tra tên `app` ngay lúc đọc cấu hình (`proxy_pass http://app:80/`):
không có container `app` thì nginx không chạy. Đã thử chạy đúng cấu hình này trong một mạng không có `app`:

```
nginx: [emerg] host not found in upstream "app" in /etc/nginx/conf.d/default.conf:67
nginx: configuration file /etc/nginx/nginx.conf test failed
```

`depends_on` chỉ lo thứ tự bật, không chờ app "sẵn sàng". App này bật gần như tức thì nên không sao.

```yaml
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1/health"]
      interval: 10s
      timeout: 3s
      retries: 3
```

Cứ 10 giây Docker chạy lệnh `wget` này **trong** container; quá 3 giây không trả lời là lỗi; lỗi 3 lần liền thì
container thành `unhealthy`. Chạy tốt thì `docker compose ps` hiện `(healthy)`, và `docker compose up --wait` chờ
tới lúc này mới coi là xong. Gọi `/health` vì đường dẫn này không cần mật khẩu, nên healthcheck không phải biết mật
khẩu nào.

### 2.2 Service `app`

```yaml
  app:
    image: traefik/whoami:v1.12.0
    restart: unless-stopped
```

`whoami` là một web server rất nhỏ (viết bằng Go) in lại request nó nhận: method, đường dẫn, mọi header. Dùng để
thấy tận mắt nginx gửi gì xuống app. Không có `ports`: chỉ container trong cùng mạng gọi được nó.

### 2.3 Service `htpasswd`

```yaml
  htpasswd:
    image: httpd:2.4-alpine
    profiles: ["tools"]
    entrypoint: ["htpasswd"]
    working_dir: /auth
    volumes:
      - ./nginx/auth:/auth
```

| Dòng | Ý nghĩa |
|---|---|
| `image: httpd:2.4-alpine` | Image của Apache, chỉ để mượn lệnh `htpasswd` |
| `profiles: ["tools"]` | Service thuộc profile `tools`: `docker compose up` bỏ qua nó. Chỉ chạy khi gọi tên: `docker compose run --rm htpasswd ...` |
| `entrypoint: ["htpasswd"]` | Container chạy thẳng lệnh `htpasswd`; những gì gõ sau tên service trở thành tham số của `htpasswd` |
| `working_dir: /auth` | Thư mục làm việc trong container: gõ `users.htpasswd` thay vì `/auth/users.htpasswd`, tránh Git Bash tự đổi đường dẫn (README mục 5.1) |
| volume không có `:ro` | Công cụ này phải ghi được vào file user |

`docker compose run --rm` tạo một container tạm, chạy lệnh xong thì tự xoá container đó.

---

## 3. `nginx.conf` có sẵn trong image

`default.conf` không phải toàn bộ cấu hình. File chính `/etc/nginx/nginx.conf` có sẵn trong image (demo không
sửa), đã bỏ các dòng chú thích:

```nginx
user  nginx;
worker_processes  auto;

error_log  /var/log/nginx/error.log notice;
pid        /run/nginx.pid;

events {
    worker_connections  1024;
}

http {
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;

    log_format  main  '$remote_addr - $remote_user [$time_local] "$request" '
                      '$status $body_bytes_sent "$http_referer" '
                      '"$http_user_agent" "$http_x_forwarded_for"';

    access_log  /var/log/nginx/access.log  main;

    sendfile        on;
    keepalive_timeout  65;

    include /etc/nginx/conf.d/*.conf;
}
```

- **`include /etc/nginx/conf.d/*.conf;` nằm trong `http { }`**: `default.conf` được chèn vào đúng chỗ này. Vì vậy
  `server { }` trong `default.conf` là con của `http`, và lệnh chỉ đặt được ở mức `http` (như `limit_req_zone`,
  README mục 9.2) thì viết ở đầu file, bên ngoài `server { }`. Chỉ file đuôi `.conf` được đọc.
- `user nginx;`: tiến trình worker (tiến trình trả lời request) chạy bằng user `nginx`, nên user này phải đọc được
  file `.htpasswd` (quan trọng trên máy chủ Linux, README mục 9.4).
- `worker_processes auto;`: số worker bằng số CPU.
- `error_log ... notice;`: ghi từ mức `notice` trở lên. Dòng từ chối đăng nhập ở mức `error` nên luôn có trong log.
- `default_type application/octet-stream;`: kiểu nội dung khi nginx không đoán được. Vì thế `/health` tự đặt
  `default_type text/plain`; không có thì chữ `ok` bị coi là file nhị phân và trình duyệt tải về.
- `log_format main`: cột thứ ba là `$remote_user`, tức tên user Basic Auth (README mục 7).
- Trong image, `/var/log/nginx/access.log` là liên kết tới `/dev/stdout` và `error.log` tới `/dev/stderr` (đã
  thử bằng `ls -l`), nên `docker compose logs nginx` thấy cả hai.
- `keepalive_timeout 65;`: giữ kết nối 65 giây cho request sau. Trình duyệt vẫn gửi lại header `Authorization` trên
  **từng** request, nên nginx vẫn kiểm tra mật khẩu từng request dù cùng một kết nối.

---

## 4. `default.conf` từng dòng

### 4.1 `server`, `listen`, `server_name`, `root`, `index`, `absolute_redirect`

```nginx
server {
    listen 80;
    server_name _;

    root  /usr/share/nginx/html;
    index index.html;

    absolute_redirect off;
```

- `listen 80`: nghe cổng 80 trong container.
- `server_name _`: `_` không phải tên miền nào, chỉ là quy ước cho "khối mặc định". File chỉ có một `server` nên
  mọi request tới cổng 80 đều vào đây. Nhiều site thì mỗi site một khối `server { server_name ten-mien; ... }`.
- `root`: thư mục gốc để tìm file. URL `/admin/index.html` ứng với `/usr/share/nginx/html/admin/index.html`, tức
  `./html/admin/index.html` trên máy host.
- `index index.html`: URL kết thúc bằng `/` thì trả file `index.html` trong thư mục đó.
- `absolute_redirect off`: khi chuyển hướng, nginx ghi `Location: /admin/` thay vì địa chỉ đầy đủ. Đã thử khi
  **chưa** có dòng này: gõ `/admin` (thiếu `/` cuối), đăng nhập xong bị chuyển sang `http://localhost/admin/`,
  mất cổng 8153, vì nginx ghép địa chỉ bằng cổng nó nghe trong container (80). Có dòng này thì
  `Location: /admin/`, trình duyệt giữ nguyên `localhost:8153`.

### 4.2 Basic Auth cho cả server

```nginx
    auth_basic           "Khu vuc noi bo";
    auth_basic_user_file /etc/nginx/auth/users.htpasswd;
```

- `auth_basic "<realm>"`: bật Basic Auth. Chuỗi realm đi trong header trả về:
  `WWW-Authenticate: Basic realm="Khu vuc noi bo"`. Viết `auth_basic off;` là tắt. Mặc định: tắt.
- `auth_basic_user_file`: đường dẫn file user **trong container**. nginx đọc lại file ở mỗi request cần kiểm tra,
  không giữ trong bộ nhớ, nên sửa file không cần reload (đã thử, README mục 5.1).
- Đặt trong `server` thì mọi `location` bên trong **kế thừa**, trừ location tự đặt lại giá trị khác (`/admin/`) hoặc
  tắt (`auth_basic off`). Quy tắc kế thừa của nginx: khối con không ghi gì thì dùng giá trị của khối cha; khối con
  ghi giá trị mới thì **thay hẳn**, không gộp.

### 4.3 Trang 401

```nginx
    error_page 401 /errors/401.html;
    location ^~ /errors/ {
        auth_basic off;
        internal;
    }
```

- `error_page 401 /errors/401.html`: khi nginx định trả 401, nó chuyển nội bộ (internal redirect, trình duyệt không
  biết) sang `/errors/401.html` để lấy nội dung. Mã trạng thái vẫn là 401 và header `WWW-Authenticate` vẫn còn (đã
  thử), nên trình duyệt vẫn hiện hộp thoại đăng nhập.
- `location ^~ /errors/`: location theo tiền tố (prefix). `^~` nghĩa là nếu đây là prefix khớp dài nhất thì không
  xét location regex nữa (mục 5).
- `auth_basic off`: trang lỗi phải đọc được khi chưa đăng nhập; không có dòng này thì lần chuyển nội bộ lại vấp 401.
- `internal`: location này chỉ dùng cho chuyển nội bộ. Gõ thẳng `/errors/401.html` nhận 404 (đã thử).

### 4.4 `location /`

```nginx
    location / {
        try_files $uri $uri/ =404;
    }
```

- `location /` khớp mọi URL vì mọi URL đều bắt đầu bằng `/`; nó được dùng khi không location nào khớp tốt hơn.
- `try_files $uri $uri/ =404`: thử lần lượt từ trái sang phải. `$uri` là đường dẫn của request (không gồm phần
  `?query`): có file đúng tên thì trả file; không thì thử thư mục cùng tên (`$uri/`); không có nốt thì trả 404.
- Đã thử: `/` là thư mục gốc, nên `index` trả `index.html`. `/admin` (thiếu `/`) không phải file nhưng là thư mục,
  nên nginx trả `301 Location: /admin/`, và request mới đi vào `location /admin/`. `/khong-co` trả 404 (đã đăng
  nhập).

### 4.5 `/health`

```nginx
    location = /health {
        auth_basic off;
        access_log off;
        default_type text/plain;
        return 200 "ok\n";
    }
```

- `=`: khớp **chính xác** `/health`, ưu tiên cao nhất. `/health/` (thêm `/`) không khớp, rơi vào `location /` và bị
  hỏi mật khẩu (đã thử: 401).
- `access_log off`: healthcheck gọi 10 giây một lần, không ghi log cho đỡ rác.
- `default_type text/plain`: xem mục 3.
- `return 200 "ok\n"`: trả lời ngay, không đọc file. `return` chạy **trước** bước kiểm tra mật khẩu (mục 6); dùng
  được ở đây vì location này vốn công khai (README mục 8.1).

### 4.6 `/.well-known/acme-challenge/`

```nginx
    location ^~ /.well-known/acme-challenge/ {
        auth_basic off;
        default_type text/plain;
        try_files $uri =404;
    }
```

- Khi cấp hoặc gia hạn chứng chỉ kiểu HTTP-01, Let's Encrypt tải một file token ở đây từ Internet, không kèm mật
  khẩu, nên phải để mở.
- `^~`: sau này có thêm location regex (ví dụ `~ \.txt$`) thì nó cũng không giành mất đường dẫn này.
- `try_files $uri =404`: chỉ trả file có thật; không có thì 404. Không xét thư mục.

### 4.7 `/admin/`

```nginx
    location /admin/ {
        auth_basic           "Admin";
        auth_basic_user_file /etc/nginx/auth/admins.htpasswd;
        try_files $uri $uri/ =404;
    }
```

- Đặt lại cả realm lẫn file user, nên **thay** file của server chứ không gộp hai file. `viewer` chỉ có trong
  `users.htpasswd` nên bị 401, log ghi `user "viewer" was not found in "/etc/nginx/auth/admins.htpasswd"`.
- Realm khác (`Admin`) nên trình duyệt hiểu đây là vùng khác và hỏi lại mật khẩu.

### 4.8 `/app/`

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

- Không có `auth_basic` riêng nên kế thừa của server: dùng `users.htpasswd`.
- `proxy_pass http://app:80/;`: chuyển request sang app. Có `/` sau cổng nên nginx **thay** phần khớp với location
  (`/app/`) bằng `/`. Đã thử: `/app/a/b?x=1` tới app thành `GET /a/b?x=1`. Không có `/` thì app nhận nguyên
  `/app/a/b?x=1`.
- `/app` (thiếu `/` cuối): nginx tự trả `301 Location: /app/` (quy tắc riêng cho location prefix kết thúc bằng `/`
  có `proxy_pass`), ngay lúc chọn location nên trước cả bước hỏi mật khẩu (đã thử: không đăng nhập vẫn nhận 301).
  Trang đích `/app/` thì hỏi mật khẩu.

| Header gửi xuống app | Giá trị | Để làm gì |
|---|---|---|
| `Host` | `$host` | Tên máy client đã gọi (ở đây `localhost`). Không đặt thì nginx gửi tên trong `proxy_pass` (`app`) |
| `X-Real-IP` | `$remote_addr` | IP client mà nginx thấy (`172.20.0.1` với request từ máy host) |
| `X-Forwarded-For` | `$proxy_add_x_forwarded_for` | Giá trị `X-Forwarded-For` client gửi lên (nếu có), nối thêm IP client, cách nhau bởi dấu phẩy |
| `X-Forwarded-Proto` | `$scheme` | `http` hay `https`, để app tạo link đúng |
| `X-Remote-User` | `$remote_user` | Tên user Basic Auth đã đăng nhập |
| `Authorization` | `""` | Giá trị rỗng thì nginx **không gửi** header đó, nên mật khẩu không xuống app (đã thử) |

- Header nào đã đặt bằng `proxy_set_header` thì header cùng tên do client gửi lên **không** được chuyển tiếp. Đã thử:
  `viewer` gửi kèm `X-Remote-User: admin`, app vẫn chỉ thấy `X-Remote-User: viewer`.
- Các header khác của client (`User-Agent`, `Accept`...) vẫn được chuyển nguyên.

### 4.9 `/office/`

```nginx
    location /office/ {
        satisfy any;
        allow 127.0.0.1;
        deny  all;
        try_files $uri $uri/ =404;
    }
```

- Location này có hai lớp kiểm tra: theo IP (`allow`/`deny`) và Basic Auth (kế thừa của server).
- `allow`/`deny` xét **từ trên xuống, gặp dòng khớp đầu tiên thì dừng**: `127.0.0.1` khớp `allow`; IP khác rơi
  xuống `deny all`. Muốn nhiều dải: `allow 10.10.0.0/16; allow 192.168.1.0/24; deny all;`.
- `satisfy any`: qua **một** lớp là đủ. IP được `allow` thì không hỏi mật khẩu; IP bị `deny` thì vẫn vào được nếu
  đăng nhập đúng. Mặc định `satisfy all` đòi qua cả hai: IP bị `deny` là 403 ngay, dù mật khẩu đúng (README mục 8.3).

---

## 5. nginx chọn location nào

Với mỗi request, nginx chọn **một** location theo thứ tự:

1. Location `=` khớp chính xác thì dùng ngay.
2. Tìm location prefix (không có `~`) khớp **dài nhất**.
3. Prefix dài nhất đó có `^~` thì dùng nó, dừng.
4. Không thì thử các location regex (`~` phân biệt hoa thường, `~*` không phân biệt) theo **thứ tự trong file**; regex
   đầu tiên khớp được dùng.
5. Không regex nào khớp thì dùng prefix dài nhất ở bước 2.

Demo không có location regex nào, nên bước 4 không xảy ra. README mục 8.2 cho thấy vì sao bước 4 nguy hiểm: một
`location ~ \.php$` (hay `~ \.txt$`) giành mất `/admin/info.txt` khỏi `location /admin/` đã khoá.

Kết quả với các location của demo (đã thử, cột cuối là mã trả về khi không đăng nhập):

| URL | Location được chọn | Vì sao | Không đăng nhập |
|---|---|---|---|
| `/health` | `= /health` | Khớp chính xác | 200 |
| `/health/` | `/` | `=` phải giống từng ký tự | 401 |
| `/admin/` | `/admin/` | Prefix dài nhất | 401 |
| `/admin` | `/` | `/admin` không bắt đầu bằng `/admin/` | 401 (đã đăng nhập thì 301 sang `/admin/`) |
| `/app` | `/app/` | Quy tắc riêng: thiếu `/` cuối thì 301 | 301 sang `/app/` |
| `/app/a/b` | `/app/` | Prefix dài nhất | 401 |
| `/office` | `/` | Như `/admin` | 401 |
| `/.well-known/acme-challenge/demo-token` | `^~ /.well-known/acme-challenge/` | Prefix dài nhất, có `^~` | 200 |
| `/errors/401.html` | `^~ /errors/` | Có `internal` | 404 |
| `/khong-co` | `/` | Không prefix nào khác khớp | 401 |

---

## 6. Các bước nginx xử lý một request

Sau khi chọn được location, nginx đi qua các bước (phase) theo thứ tự cố định. Những bước liên quan tới demo:

```
 chọn server ─► chọn location ─► rewrite ─► preaccess ─► access ─► precontent ─► content ─► log
                                 return     limit_req    allow      try_files     file tĩnh   access_log
                                 rewrite    limit_conn   deny                     index
                                                         auth_basic               proxy_pass
                                                         (gộp bằng satisfy)
```

| Bước | Demo dùng gì | Hệ quả |
|---|---|---|
| Chọn server | `listen 80`, `server_name _` | Chỉ có một server |
| Chọn location | Mục 5 | `/app` bị 301 ngay ở đây |
| rewrite | `return` ở `/health` | Chạy **trước** access, nên `return` không bao giờ hỏi mật khẩu (README mục 8.1) |
| preaccess | Không có (README mục 9.2 có `limit_req`) | Giới hạn tốc độ chạy trước khi kiểm tra mật khẩu |
| access | `allow`/`deny`, `auth_basic`, `satisfy` | Đây là chỗ trả 401 hoặc 403 |
| precontent | `try_files` | Chạy **sau** access, nên `try_files` sang location có tên vẫn được bảo vệ (cách sửa ở README mục 8.1) |
| content | File tĩnh, `index`, `proxy_pass` | Trả file hoặc chuyển xuống app |
| log | `access_log` | Ghi một dòng, có `$remote_user` |

**Chuyển nội bộ** (`index`, `error_page`, `try_files` chuyển sang một URL khác) làm request quay lại từ bước "chọn
location" với URL mới, nên bước access chạy lại theo cấu hình của location mới. Ví dụ `error_page 401` chuyển sang
`/errors/401.html`, location đó có `auth_basic off` nên trang lỗi được trả ra mà không vấp 401 lần nữa.

Tài liệu gốc: [nginx: các phase xử lý HTTP](https://nginx.org/en/docs/dev/development_guide.html#http_phases) ·
[cách nginx xử lý một request](https://nginx.org/en/docs/http/request_processing.html).

---

## 7. Đi theo từng request của demo

**`curl http://localhost:8153/`** (không đăng nhập)
1. Chọn `location /`. Bước access: `auth_basic` bật, request không có header `Authorization` nên kết quả là 401.
2. `error_page 401` chuyển nội bộ sang `/errors/401.html` (`auth_basic off`), lấy nội dung trang.
3. Trả `401 Unauthorized`, header `WWW-Authenticate: Basic realm="Khu vuc noi bo"`, nội dung là trang 401 riêng.
   Không có dòng nào trong error log (không gửi mật khẩu thì không có gì để báo).

**`curl -u viewer:viewer123 http://localhost:8153/`**
1. curl gửi `Authorization: Basic dmlld2VyOnZpZXdlcjEyMw==`, tức base64 của `viewer:viewer123`.
2. Bước access: nginx giải base64, tách ở dấu `:` đầu tiên thành user `viewer` và mật khẩu `viewer123`, tìm dòng
   `viewer:` trong `users.htpasswd`, băm mật khẩu bằng salt của dòng đó rồi so (mục 8). Khớp.
3. `try_files`: `/` là thư mục, `index` chuyển nội bộ sang `/index.html`, quay lại `location /`, access lại (header vẫn
   còn nên qua), trả file. Kết quả 200, `Content-Type: text/html`.

**`curl -u viewer:viewer123 http://localhost:8153/admin/`**
1. Chọn `location /admin/`, bước access đọc `admins.htpasswd`: không có dòng `viewer:`.
2. Trả 401, realm `Admin`; error log: `user "viewer" was not found in "/etc/nginx/auth/admins.htpasswd"`.

**`curl -u viewer:viewer123 http://localhost:8153/admin`** (thiếu `/` cuối)
1. Chọn `location /`, access với `users.htpasswd`: qua.
2. `try_files`: `/admin` không phải file mà là thư mục, nên trả `301 Location: /admin/`.
3. Trình duyệt đi tiếp tới `/admin/`, rồi như request ngay trên: 401. `viewer` vẫn không vào được.

**`curl -u viewer:viewer123 http://localhost:8153/app/`**
1. Chọn `location /app/`, access với `users.htpasswd`: qua.
2. Bước content: `proxy_pass` mở kết nối tới `app` (`172.20.0.2:80`), gửi `GET /` kèm các header ở mục 4.8, không
   gửi `Authorization`.
3. App trả về nội dung, nginx chuyển lại cho client: 200.

**`wget http://127.0.0.1/office/`** chạy trong container nginx (không đăng nhập)
1. Chọn `location /office/`. Bước access: `allow 127.0.0.1` khớp. Với `satisfy any`, một lớp qua là đủ, nên không
   kiểm tra Basic Auth.
2. Trả `office/index.html`: 200. Cùng URL gọi từ máy host (IP `172.20.0.1`) thì rơi vào `deny all` và phải đăng nhập.

**`curl http://localhost:8153/health`**
1. Chọn `location = /health`. Bước rewrite: `return 200 "ok\n"` trả lời luôn, không tới bước access. Không ghi access
   log.

---

## 8. File user `.htpasswd`

Mỗi dòng là một user: `tên:hash`. Dòng của `admin` trong `users.htpasswd`:

```
admin:$2y$05$OSpu/sbz1/gObAlnHCAWN.m.1DltfB4EjH2GiyGaByKc6jzasurLq
```

| Phần | Giá trị | Nghĩa |
|---|---|---|
| Tên user | `admin` | Phần trước dấu `:` đầu tiên |
| Loại hash | `$2y$` | bcrypt (biến thể `2y` mà `htpasswd -B` tạo ra) |
| Cost | `05` | Độ chậm: 2^5 = 32 vòng. Mỗi lần tăng 1 là chậm gấp đôi (README mục 5.4) |
| Salt | `OSpu/sbz1/gObAlnHCAWN.` | 22 ký tự ngẫu nhiên, tạo mới mỗi lần đặt mật khẩu |
| Hash | `m.1DltfB4EjH2GiyGaByKc6jzasurLq` | 31 ký tự, kết quả băm mật khẩu cùng salt |

Phần hash dài đúng 60 ký tự. Cách nginx kiểm tra: lấy loại, cost và salt từ dòng đã lưu, băm mật khẩu người dùng
gõ với đúng các thông số đó, rồi so với dòng đã lưu. File không chứa mật khẩu, chỉ chứa kết quả băm.

Vài điều đã thử:

- **Cùng mật khẩu, hash khác nhau**: `admin` có cùng mật khẩu `admin123` trong cả hai file, nhưng hai dòng khác
  nhau vì salt ngẫu nhiên. Không nhìn hash để đoán hai người có trùng mật khẩu hay không được.
- **Dòng bắt đầu bằng `#` là chú thích**: một dòng `#ghost:{PLAIN}ghostpass` không tạo ra user nào; đăng nhập
  `#ghost` bị từ chối với log `user "#ghost" was not found`. Các user khác trong file vẫn dùng được.
- File lưu kiểu xuống dòng Windows (CRLF) vẫn chạy (README mục 5.3).
- Tên user không được chứa dấu `:`, vì dấu `:` đầu tiên ngăn cách tên và mật khẩu, cả trong file lẫn trong header
  `Authorization`. Mật khẩu thì chứa `:` được.

---

## 9. Các trang HTML

| File | URL | Để minh hoạ |
|---|---|---|
| `html/index.html` | `/` | Trang sau khi đăng nhập, có link tới các khu vực |
| `html/admin/index.html` | `/admin/` | Khu vực chỉ `admin` vào được (mục 4.7) |
| `html/office/index.html` | `/office/` | IP tin cậy vào thẳng (mục 4.9) |
| `html/errors/401.html` | (chỉ qua `error_page`) | Trang 401 dễ đọc (mục 4.3) |
| `html/.well-known/acme-challenge/demo-token` | `/.well-known/acme-challenge/demo-token` | Đường dẫn để mở cho Let's Encrypt (mục 4.6) |

`/app/` không có file HTML: nội dung do container `app` tạo ra.

---

## 10. Bảng tra cứu

### 10.1 Directive

"Đặt được ở" là các khối cấu hình mà directive được phép xuất hiện, theo tài liệu nginx.

| Directive | Đặt được ở | Mặc định | Trong demo |
|---|---|---|---|
| `auth_basic` | `http`, `server`, `location`, `limit_except` | `off` | `server`, `/admin/`, tắt ở `/health`, ACME, `/errors/` |
| `auth_basic_user_file` | `http`, `server`, `location`, `limit_except` | | `server` (`users.htpasswd`), `/admin/` (`admins.htpasswd`) |
| `satisfy` | `http`, `server`, `location` | `all` | `/office/` (`any`) |
| `allow`, `deny` | `http`, `server`, `location`, `limit_except` | | `/office/` |
| `error_page` | `http`, `server`, `location` | | `server` (401) |
| `internal` | `location` | | `/errors/` |
| `try_files` | `server`, `location` | | `/`, ACME, `/admin/`, `/office/` |
| `return` | `server`, `location` | | `/health` |
| `proxy_pass` | `location` | | `/app/` |
| `proxy_set_header` | `http`, `server`, `location` | `Host $proxy_host`, `Connection close` | `/app/` |
| `absolute_redirect` | `http`, `server`, `location` | `on` | `server` (`off`) |
| `root` | `http`, `server`, `location` | `html` | `server` |
| `index` | `http`, `server`, `location` | `index.html` | `server` |
| `default_type` | `http`, `server`, `location` | `text/plain` (image đặt `application/octet-stream` ở `http`) | `/health`, ACME |
| `access_log` | `http`, `server`, `location` | | Tắt ở `/health` |

### 10.2 Biến

| Biến | Giá trị | Ví dụ trong demo |
|---|---|---|
| `$uri` | Đường dẫn của request sau khi chuẩn hoá, không có `?query` | `/admin/` |
| `$remote_user` | Tên user Basic Auth (cả khi sai mật khẩu, đó là tên đã gõ) | `viewer` |
| `$remote_addr` | IP của client kết nối tới nginx | `172.20.0.1` |
| `$host` | Tên máy trong header `Host` (không có cổng) | `localhost` |
| `$scheme` | `http` hoặc `https` | `http` |
| `$proxy_add_x_forwarded_for` | `X-Forwarded-For` client gửi lên, nối thêm `$remote_addr` | `172.20.0.1` |
| `$request_uri` | Đường dẫn gốc client gửi, gồm cả `?query` | Dùng trong cấu hình HTTPS ở README mục 9.1 |

Tài liệu: [ngx_http_core_module](https://nginx.org/en/docs/http/ngx_http_core_module.html) ·
[ngx_http_auth_basic_module](https://nginx.org/en/docs/http/ngx_http_auth_basic_module.html) ·
[ngx_http_access_module](https://nginx.org/en/docs/http/ngx_http_access_module.html) ·
[ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) ·
[danh sách biến](https://nginx.org/en/docs/varindex.html)

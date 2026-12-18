# Ví dụ đơn giản: vào web là phải nhập user/mật khẩu

Chỉ một container nginx, một file cấu hình 10 dòng, một user. Muốn thêm các tình huống khác (chừa trang không cần
mật khẩu, khu vực chỉ admin, đặt trước một app...) thì xem [README chính](../README.md).

## Chạy

```bash
cd 153_nginx_basic_auth/simple
docker compose up -d
```

Mở **http://localhost:8154**: trình duyệt hiện hộp thoại đăng nhập. Nhập `admin` / `admin123` là thấy trang
"Đăng nhập thành công". Bấm Cancel hoặc nhập sai thì không vào được (lỗi 401).

## Các file

```
simple/
├── docker-compose.yml     chạy nginx, mở cổng 8154
├── conf/
│   ├── default.conf       cấu hình nginx (bên dưới)
│   └── .htpasswd          danh sách user và mật khẩu đã băm
└── html/
    └── index.html         trang hiện sau khi đăng nhập
```

## Cấu hình

[`conf/default.conf`](conf/default.conf):

```nginx
server {
    listen 80;

    auth_basic           "Vui long dang nhap";
    auth_basic_user_file /etc/nginx/conf.d/.htpasswd;

    root  /usr/share/nginx/html;
    index index.html;
}
```

- `auth_basic`: bật việc hỏi user/mật khẩu cho mọi trang của site. Chữ trong ngoặc kép là tên vùng đăng nhập.
- `auth_basic_user_file`: file chứa user/mật khẩu. Đường dẫn là đường dẫn **trong container**: thư mục `conf/` được
  gắn vào `/etc/nginx/conf.d/`.

`conf/.htpasswd` mỗi dòng một user, dạng `user:mật-khẩu-đã-băm`:

```
admin:$2y$05$8SR.t8ntWF1V/wmmzaVr1.5lwXWygyH4fXfdVSfiBG3gylcuPTR4u
```

## Kiểm tra bằng curl

```
$ curl -i http://localhost:8154/
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Basic realm="Vui long dang nhap"

$ curl -u admin:admin123 http://localhost:8154/
  <h1>Đăng nhập thành công</h1>
```

Header `WWW-Authenticate` là thứ làm trình duyệt hiện hộp thoại đăng nhập.

## Thêm user

```bash
# Git Bash, WSL, Linux, macOS
docker run --rm httpd:2.4-alpine htpasswd -nbB tenuser matkhau >> conf/.htpasswd
```

```powershell
# PowerShell
docker run --rm httpd:2.4-alpine htpasswd -nbB tenuser matkhau | Out-File -Append -Encoding ascii conf\.htpasswd
```

Đăng nhập được ngay, không cần khởi động lại nginx. PowerShell phải dùng đúng dòng `Out-File -Encoding ascii` ở trên:
`>>` của Windows PowerShell 5.1 mặc định ghi chữ dạng UTF-16, nginx không đọc được dòng đó.

Đổi mật khẩu: xoá dòng của user đó trong `conf/.htpasswd` rồi thêm lại bằng lệnh trên.

## Áp dụng vào nginx bạn đang có

1. Tạo file `.htpasswd` bằng lệnh ở trên, đặt trong thư mục cấu hình của nginx (không đặt trong thư mục web).
2. Thêm hai dòng `auth_basic` và `auth_basic_user_file` vào khối `server` của site.
3. Kiểm tra rồi nạp lại cấu hình:

   ```bash
   sudo nginx -t && sudo nginx -s reload                                       # nginx cài trên máy
   docker exec <tên-container> nginx -t && docker exec <tên-container> nginx -s reload   # nginx trong Docker
   ```

Chi tiết từng bước: [README chính, mục 10](../README.md#10-thêm-vào-nginx-đang-có).

## Tắt

```bash
docker compose down
```

## Lưu ý

- Khi gửi, user/mật khẩu chỉ được mã hoá base64, ai bắt được request là đọc được. Ngoài máy cá nhân phải chạy qua
  HTTPS.
- `admin` / `admin123` là tài khoản mẫu. Dùng thật thì tạo user và mật khẩu của riêng bạn.

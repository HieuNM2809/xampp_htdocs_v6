// Chạy toàn bộ flow presigned URL từ MÁY HOST, rồi thử các trường hợp S3 phải từ chối.
// Chỉ dùng fetch có sẵn của Node >= 18, không cần npm install.
//
//   node flow-demo.mjs
//   APP_URL=http://localhost:3154 node flow-demo.mjs        (PowerShell: $env:APP_URL="..."; node flow-demo.mjs)
//
// Không chạy script này trong container: URL đã ký trỏ tới localhost:9154, chỉ đúng khi gọi từ máy host.
const APP_URL = process.env.APP_URL ?? 'http://localhost:3154';

const xmlTag = (xml, tag) => xml.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1] ?? '';

// Gọi API Node.js (chỉ để xin URL đã ký)
async function api(path, init) {
  const res = await fetch(APP_URL + path, init);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

// Gọi THẲNG S3 bằng URL: không SDK, không key. Lỗi S3 trả về XML: in <Code> và câu đầu của <Message>.
async function s3(label, url, init) {
  const res = await fetch(url, init);
  const body = await res.text();
  const detail = res.ok ? '' : `  ${xmlTag(body, 'Code')}: ${xmlTag(body, 'Message').split('. ')[0]}`;
  console.log(`   ${res.ok ? '✓' : '✗'} ${label.padEnd(44)} HTTP ${res.status}${detail}`);
  return body;
}

const content = `Xin chào presigned URL! ${new Date().toISOString()}`;

console.log('① Xin URL upload: POST /api/presign/upload');
const up = await api('/api/presign/upload', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ filename: 'hello.txt', contentType: 'text/plain', expiresIn: 60 }),
});
console.log(`   key       = ${up.key}`);
console.log(`   uploadUrl = ${up.uploadUrl}`);

console.log('② PUT nội dung thẳng lên S3 bằng uploadUrl');
await s3('PUT uploadUrl', up.uploadUrl, { method: 'PUT', headers: up.headers, body: content });

console.log('③ Xin URL download: GET /api/presign/download');
const down = await api(`/api/presign/download?key=${encodeURIComponent(up.key)}&expiresIn=60`);
console.log(`   downloadUrl = ${down.downloadUrl}`);

console.log('④ GET thẳng từ S3 bằng downloadUrl');
const downloaded = await s3('GET downloadUrl', down.downloadUrl);
console.log(`   nội dung tải về ${downloaded === content ? 'KHỚP' : 'KHÁC'} nội dung đã upload: "${downloaded}"`);

console.log('\n⑤ URL không phải loại dùng một lần');
await s3('PUT lại lần 2 bằng chính uploadUrl', up.uploadUrl, { method: 'PUT', headers: up.headers, body: content });
await s3('GET lại lần 2 bằng chính downloadUrl', down.downloadUrl);

console.log('\n⑥ Các trường hợp S3 phải từ chối');
await s3('GET không có chữ ký (bucket private)', down.downloadUrl.split('?')[0]);
await s3('GET đổi key trong URL', down.downloadUrl.replace('hello.txt', 'other.txt'));
await s3('GET sửa X-Amz-Expires=60 thành 604800', down.downloadUrl.replace('X-Amz-Expires=60', 'X-Amz-Expires=604800'));
await s3('GET đổi host localhost thành 127.0.0.1', down.downloadUrl.replace('//localhost:', '//127.0.0.1:'));
await s3('PUT với Content-Type khác lúc ký', up.uploadUrl, {
  method: 'PUT',
  headers: { 'Content-Type': 'image/png' },
  body: content,
});
await s3('PUT bằng downloadUrl (URL ký cho GET)', down.downloadUrl, { method: 'PUT', body: content });

const missing = await api(`/api/presign/download?key=${encodeURIComponent('uploads/khong-co-file-nay.txt')}`);
await s3('GET URL ký cho key không tồn tại', missing.downloadUrl);

const short = await api(`/api/presign/download?key=${encodeURIComponent(up.key)}&expiresIn=2`);
await s3('GET URL sống 2 giây, dùng ngay', short.downloadUrl);
console.log('   ...chờ 3 giây');
await new Promise((resolve) => setTimeout(resolve, 3000));
await s3('GET URL sống 2 giây, sau 3 giây', short.downloadUrl);

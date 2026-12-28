// Demo presigned URL.
//
// API này chỉ KÝ URL: tính chữ ký bằng secret key ngay trong Node.js, không gọi tới S3. Client dùng URL
// đã ký để upload/download THẲNG với kho S3 (RustFS): file không đi qua Node.js, client không cần key.
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import express from 'express';
import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const {
  PORT = '3000',
  S3_ENDPOINT = 'http://localhost:9154', // app gọi S3 ở đâu (trong Docker: http://rustfs:9000)
  S3_PUBLIC_ENDPOINT = S3_ENDPOINT, // host:port ghi vào URL đã ký, phải là địa chỉ client gọi được
  S3_REGION = 'us-east-1',
  S3_BUCKET = 'demo-bucket',
  S3_ACCESS_KEY = 'demo-access-key',
  S3_SECRET_KEY = 'demo-secret-key-123',
} = process.env;

const UPLOAD_PREFIX = 'uploads/';
const MAX_EXPIRES = 7 * 24 * 3600; // SigV4 cho URL sống tối đa 7 ngày

function createS3Client(endpoint) {
  return new S3Client({
    endpoint,
    region: S3_REGION,
    credentials: { accessKeyId: S3_ACCESS_KEY, secretAccessKey: S3_SECRET_KEY },
    // URL dạng http://host/bucket/key. Kiểu mặc định của SDK (http://bucket.host/key) cần cấu hình domain
    // riêng ở RustFS/MinIO (README mục 7.4).
    forcePathStyle: true,
    // Chỉ tính checksum khi API bắt buộc (xem README mục 7.3)
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

// s3:     gọi S3 thật (tạo bucket, liệt kê file) qua mạng nội bộ Docker.
// signer: chỉ để KÝ URL. Host nằm trong chữ ký, nên phải ký bằng đúng địa chỉ client sẽ gọi (README mục 7.1).
const s3 = createS3Client(S3_ENDPOINT);
const signer = createS3Client(S3_PUBLIC_ENDPOINT);

// Số giây URL còn dùng được, client gửi lên; ép vào khoảng 1 giây .. 7 ngày, mặc định 5 phút.
const toExpires = (value) => Math.min(Math.max(Math.trunc(Number(value)) || 300, 1), MAX_EXPIRES);

const app = express();
app.use(express.json());
app.use(express.static(path.join(import.meta.dirname, 'public')));

// Bước ①: client xin URL để upload. Server đặt key (tên file trong bucket), client không tự chọn được.
app.post('/api/presign/upload', async (req, res) => {
  const { filename, contentType, expiresIn } = req.body ?? {};
  const type = String(contentType || 'application/octet-stream');
  const safeName = String(filename || 'file.bin').split(/[\\/]/).pop().replace(/[^\w.-]+/g, '_');
  const key = `${UPLOAD_PREFIX}${Date.now()}-${randomUUID().slice(0, 8)}-${safeName}`;
  const seconds = toExpires(expiresIn);

  const uploadUrl = await getSignedUrl(
    signer,
    new PutObjectCommand({ Bucket: S3_BUCKET, Key: key, ContentType: type }),
    // Mặc định SDK không ký Content-Type. Ký luôn để client phải PUT đúng loại file đã khai báo.
    { expiresIn: seconds, signableHeaders: new Set(['content-type']) },
  );

  res.json({ key, method: 'PUT', uploadUrl, headers: { 'Content-Type': type }, expiresIn: seconds });
});

// Bước ③: client xin URL để tải file. App thật phải kiểm tra user có quyền với file này rồi mới ký.
app.get('/api/presign/download', async (req, res) => {
  const { key, expiresIn } = req.query;
  if (typeof key !== 'string' || !key.startsWith(UPLOAD_PREFIX)) {
    return res.status(400).json({ error: `key phải bắt đầu bằng ${UPLOAD_PREFIX}` });
  }
  const seconds = toExpires(expiresIn);

  const downloadUrl = await getSignedUrl(signer, new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }), {
    expiresIn: seconds,
  });

  res.json({ key, method: 'GET', downloadUrl, expiresIn: seconds });
});

// Liệt kê file: lời gọi S3 thật, đi qua S3_ENDPOINT. Hai API ký URL ở trên thì không gọi S3.
app.get('/api/files', async (req, res) => {
  const { Contents = [] } = await s3.send(new ListObjectsV2Command({ Bucket: S3_BUCKET, Prefix: UPLOAD_PREFIX }));
  res.json(Contents.map((o) => ({ key: o.Key, size: o.Size, lastModified: o.LastModified })));
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Express 5 tự chuyển lỗi của handler async vào đây
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.name, message: err.message });
});

// Tạo bucket nếu chưa có. Bucket mới là PRIVATE: không có chữ ký hợp lệ thì không đọc, ghi được.
async function ensureBucket() {
  for (let attempt = 1; ; attempt++) {
    try {
      await s3.send(new HeadBucketCommand({ Bucket: S3_BUCKET }));
      return console.log(`Bucket "${S3_BUCKET}" đã có`);
    } catch (err) {
      if (err.$metadata?.httpStatusCode === 404) {
        await s3.send(new CreateBucketCommand({ Bucket: S3_BUCKET }));
        return console.log(`Đã tạo bucket "${S3_BUCKET}"`);
      }
      if (attempt === 10) throw err;
      console.log(`Chưa gọi được S3 ở ${S3_ENDPOINT} (${err.name}), thử lại sau 2 giây...`);
      await sleep(2000);
    }
  }
}

await ensureBucket();
app.listen(Number(PORT), () => {
  console.log(`API chạy ở cổng ${PORT}`);
  console.log(`  S3_ENDPOINT        (app gọi S3):   ${S3_ENDPOINT}`);
  console.log(`  S3_PUBLIC_ENDPOINT (ghi vào URL):  ${S3_PUBLIC_ENDPOINT}`);
});

// Node là PID 1 trong container: tự thoát khi nhận SIGTERM (docker compose stop/down), khỏi chờ 10 giây.
process.on('SIGTERM', () => process.exit(0));

# xampp_htdocs_v6

Kho ví dụ tự học. Mỗi thư mục con đánh số là **một chủ đề độc lập**: code chạy được kèm tài liệu tiếng Việt. Các thư
mục không dùng chung code hay dependency, cần thư mục nào thì cài và chạy riêng thư mục đó.

File này là bản đồ của repo: mỗi thư mục con dùng để làm gì, gồm những file nào, chạy bằng lệnh gì, đọc tài liệu nào.
Hướng dẫn đầy đủ nằm trong README của từng thư mục.

---

## Mục lục

1. [Tổng quan](#1-tổng-quan)
2. [Cấu trúc thư mục gốc](#2-cấu-trúc-thư-mục-gốc)
3. [Chi tiết từng thư mục](#3-chi-tiết-từng-thư-mục)
   - [145_cucumber_nodejs](#145_cucumber_nodejs)
   - [146_saga_pattern_nodejs_CHUAXONG](#146_saga_pattern_nodejs_chuaxong)
   - [147_claude_remote_guide](#147_claude_remote_guide)
   - [149_meli_search](#149_meli_search)
   - [150_nodejs_signoz](#150_nodejs_signoz)
   - [151_playwright](#151_playwright)
   - [152_outline](#152_outline)
   - [153_nginx_basic_auth](#153_nginx_basic_auth)
   - [154_presigned_url](#154_presigned_url)
4. [Các file tài liệu (.md)](#4-các-file-tài-liệu-md)
5. [Cổng mặc định](#5-cổng-mặc-định)
6. [Quy ước](#6-quy-ước)

---

## 1. Tổng quan

| Thư mục | Làm gì | Công nghệ chính | Cần cài |
|---|---|---|---|
| [`145_cucumber_nodejs`](#145_cucumber_nodejs) | BDD: viết kịch bản bằng Gherkin, ánh xạ từng câu sang code JavaScript | Cucumber.js 11 | Node.js |
| [`146_saga_pattern_nodejs_CHUAXONG`](#146_saga_pattern_nodejs_chuaxong) | Saga Pattern: giao dịch trải trên nhiều service, orchestration và choreography, bù trừ khi lỗi. **Chưa xong** | Node.js thuần, 0 dependency | Node.js ≥ 18 |
| [`147_claude_remote_guide`](#147_claude_remote_guide) | Dùng Claude Code từ xa: Remote Control, cloud session, nhắn tin giữa các session, Channels | Claude Code CLI, script PowerShell / Bash | Claude Code; gói Pro, Max, Team hoặc Enterprise |
| [`149_meli_search`](#149_meli_search) | Search engine: index, filter, facet, phân trang, highlight, API key | Meilisearch 1.54, SDK `meilisearch` 0.62 | Docker; Node.js ≥ 20.19 nếu chạy app ngoài Docker |
| [`150_nodejs_signoz`](#150_nodejs_signoz) | Observability: traces, metrics, logs của 2 service Node.js gửi sang SigNoz | OpenTelemetry JS SDK 3, Express 5, pino, SigNoz | Docker (RAM ≥ 4 GB), `foundryctl`; Node.js ≥ 22.15 nếu chạy app ngoài Docker |
| [`151_playwright`](#151_playwright) | Claude điều khiển trình duyệt qua Playwright MCP; 5 ví dụ test tự động | `@playwright/test` 1.65, `@playwright/mcp`, TypeScript | Node.js ≥ 20; Claude Code và Chrome cho phần MCP |
| [`152_outline`](#152_outline) | Tự host wiki Outline: đăng nhập SSO, migration, backup / restore, nối Claude qua MCP | Outline 1.13, PostgreSQL 18, Redis 8, Dex, Mailpit | Docker Compose v2 |
| [`153_nginx_basic_auth`](#153_nginx_basic_auth) | Khoá trang web bằng HTTP Basic Auth của nginx, từng tình huống cấu hình | nginx 1.31, `htpasswd`, `traefik/whoami` | Docker Compose |
| [`154_presigned_url`](#154_presigned_url) | Presigned URL: server chỉ ký URL, client upload / download thẳng với kho S3 | Express 5, AWS SDK v3, RustFS | Docker Compose; Node.js ≥ 18 cho `flow-demo.mjs` |

Theo chủ đề:

| Chủ đề | Thư mục |
|---|---|
| Kiểm thử tự động | 145 (Cucumber, BDD), 151 (Playwright) |
| Hệ thống phân tán | 146 (Saga Pattern), 150 (trace đi qua nhiều service) |
| Dịch vụ tự host bằng Docker | 149 (Meilisearch), 150 (SigNoz), 152 (Outline), 153 (nginx), 154 (RustFS, kho S3) |
| Claude Code | 147 (dùng từ xa), 151 (Playwright MCP), 152 (Outline MCP) |

---

## 2. Cấu trúc thư mục gốc

```
xampp_htdocs_v6/
├── README.md                            bản đồ repo (file này)
├── CLAUDE.md                            hướng dẫn cho Claude Code: quy ước repo, việc phải làm khi thêm thư mục
├── .gitignore                           bỏ qua node_modules của 149, 151 và .idea của 151
├── .idea/                               cấu hình IDE JetBrains
├── .playwright-mcp/                     log, snapshot trang do Playwright MCP sinh ra khi chạy; tự ignore, không commit
├── 145_cucumber_nodejs/                 BDD với Cucumber.js
├── 146_saga_pattern_nodejs_CHUAXONG/    Saga Pattern (chưa xong)
├── 147_claude_remote_guide/             Claude Code dùng từ xa
├── 149_meli_search/                     Meilisearch + Node.js + Docker
├── 150_nodejs_signoz/                   OpenTelemetry + SigNoz
├── 151_playwright/                      Playwright + Claude (MCP)
├── 152_outline/                         wiki Outline tự host
├── 153_nginx_basic_auth/                nginx HTTP Basic Auth
└── 154_presigned_url/                   presigned URL + kho S3 (RustFS)
```

Thư mục gốc không chứa code: không có `package.json` hay `docker-compose.yml` chung.

---

## 3. Chi tiết từng thư mục

Mỗi mục gồm: thư mục làm gì, các file chính, lệnh chạy nhanh.

### 145_cucumber_nodejs

**BDD với Cucumber.js.** Mô tả hành vi mong muốn bằng Gherkin (`Given` / `When` / `Then`), mỗi câu ánh xạ sang một hàm
JavaScript (step definition). Code được kiểm thử là hai lớp nhỏ, máy tính và giỏ hàng. Các kịch bản đi qua đủ khái niệm
chính: `Scenario`, `Scenario Outline` với bảng `Examples`, `Background`, Data Table, World, hooks.

```
145_cucumber_nodejs/
├── README.md                    cài đặt, lệnh chạy, bảng khái niệm Gherkin, mẹo viết Gherkin tiếng Việt
├── cucumber.js                  cấu hình Cucumber: nạp features/**/*.js, định dạng kết quả
├── package.json                 script test, test:calculator, test:cart, test:report
├── src/                         code cần kiểm thử
│   ├── calculator.js            cộng, trừ, nhân, chia; chia cho 0 thì báo lỗi
│   └── shoppingCart.js          thêm, xoá sản phẩm, đếm số lượng, tính tổng, giảm giá theo %
└── features/                    test viết bằng Gherkin
    ├── calculator.feature       Scenario, Scenario Outline + Examples, trường hợp báo lỗi
    ├── shopping_cart.feature    Background, Data Table, giảm giá, xoá sản phẩm
    ├── step_definitions/        ánh xạ câu Gherkin sang code
    │   ├── calculator.steps.js
    │   └── shopping_cart.steps.js
    └── support/
        ├── world.js             World: ngữ cảnh riêng của mỗi scenario
        └── hooks.js             BeforeAll, Before, After, AfterAll
```

```bash
cd 145_cucumber_nodejs
npm install
npm test                 # chạy tất cả feature
npm run test:calculator  # chỉ feature máy tính
npm run test:report      # xuất báo cáo cucumber-report.html
```

Hướng dẫn đầy đủ: [`145_cucumber_nodejs/README.md`](145_cucumber_nodejs/README.md).

### 146_saga_pattern_nodejs_CHUAXONG

**Saga Pattern với Node.js** (hậu tố `_CHUAXONG`: chưa xong). Cách giữ dữ liệu nhất quán cho một giao dịch trải trên
nhiều microservice, khi không còn `BEGIN ... COMMIT / ROLLBACK` chung. Luồng mô phỏng là đặt hàng:

```
order.create → inventory.reserve → payment.charge → shipping.schedule → carrier.handover (PIVOT) → order.confirm
```

Code theo cả hai cách: **orchestration** (một bộ điều phối gọi lần lượt từng service) và **choreography** (mỗi service nghe
event rồi phát event tiếp theo). Có retry cho lỗi tạm thời, bù trừ ngược thứ tự, pivot point, idempotency, dead letter
queue. Node.js thuần, không dependency, không database; từng bước in log có màu ra terminal.

```
146_saga_pattern_nodejs_CHUAXONG/
├── README.md                      lý thuyết saga, so sánh 2PC, sơ đồ luồng, vai trò từng file, output mẫu, lưu ý production
├── package.json                   script demo, demo:list, demo:<scenario>; không có dependency
└── src/
    ├── infra/                     hạ tầng giả lập
    │   ├── errors.js              BusinessError (không retry) và TransientError (retry được)
    │   ├── store.js               "database" trong RAM, saga log, bảng idempotency, DLQ
    │   ├── eventBus.js            event bus thay Kafka / RabbitMQ, giao event at-least-once
    │   ├── faults.js              tiêm lỗi vào từng bước để mô phỏng các nhánh thất bại
    │   ├── logger.js              log có màu: bước thuận, bù trừ, pivot, DLQ
    │   └── util.js                sleep, định dạng tiền VND, định dạng log
    ├── services/                  4 service, mỗi service một "DB" riêng, có cặp hành động thuận / bù trừ
    │   ├── serviceKit.js          bọc mọi action: độ trễ, điểm tiêm lỗi, idempotency guard
    │   ├── orderService.js        tạo, xác nhận, huỷ đơn
    │   ├── inventoryService.js    giữ hàng, nhả hàng
    │   ├── paymentService.js      trừ tiền, hoàn tiền (ghi bút toán mới)
    │   └── shippingService.js     lên lịch, huỷ lịch giao; bàn giao vận chuyển là PIVOT, không có bù trừ
    ├── orchestration/             cách 1: bộ điều phối trung tâm
    │   ├── sagaOrchestrator.js    engine: chạy tuần tự, retry + backoff, bù trừ ngược, đẩy DLQ
    │   └── orderSaga.js           khai báo 6 bước của saga đặt hàng, không chứa logic
    ├── choreography/              cách 2: dựa trên event
    │   ├── handlers.js            service nào nghe event nào, làm xong phát event gì
    │   └── runner.js              khởi động saga, chờ bus rỗng, suy ra trạng thái saga
    └── demo/
        ├── scenarios.js           9 scenario: happy path, rollback, retry, pivot, comp-fail, idempotency, 3 choreography
        └── run.js                 CLI chạy scenario, in trạng thái cuối, DLQ, bảng tổng kết
```

```bash
cd 146_saga_pattern_nodejs_CHUAXONG
npm run demo           # chạy cả 9 scenario
npm run demo:list      # danh sách scenario
npm run demo:rollback  # chạy riêng một scenario
```

Hướng dẫn đầy đủ: [`146_saga_pattern_nodejs_CHUAXONG/README.md`](146_saga_pattern_nodejs_CHUAXONG/README.md).

### 147_claude_remote_guide

**Claude Code dùng từ xa.** Bộ tài liệu, không có code ứng dụng: tiếp tục session Claude Code đang chạy trên máy từ
điện thoại hoặc trình duyệt (Remote Control), server mode nhiều session song song, giữ sống và bật lại session, đẩy task
lên cloud (`--cloud`) rồi kéo về terminal (`--teleport`), nhắn tin giữa các session, Channels (Telegram, Discord, CI),
bảo mật. Kèm file settings mẫu và script kiểm tra điều kiện, khởi động server mode. Kiểm chứng trên Claude Code
v2.1.283, Windows 11.

```
147_claude_remote_guide/
├── README.md                       hướng dẫn từ cơ bản đến nâng cao, 4 kịch bản thực tế
├── CHEATSHEET.md                   tra cứu nhanh lệnh, cờ, setting, biến môi trường
├── TROUBLESHOOTING.md              thông báo lỗi → nguyên nhân → cách sửa
├── examples/
│   ├── settings.user.json          ~/.claude/settings.json: tự bật Remote Control, presence file, tiền tố tên session
│   ├── settings.project.json       .claude/settings.json: tắt Remote Control cho repo nhạy cảm
│   └── settings.managed.json       managed settings: chặn ở mức tổ chức
└── scripts/
    ├── check-remote-ready.ps1      kiểm tra điều kiện trước khi bật (Windows)
    ├── check-remote-ready.sh       bản bash
    ├── start-remote-control.ps1    khởi động server mode có kiểm tra (Windows)
    ├── start-remote-control.sh     bản bash, bọc sẵn tmux cho SSH
    └── presence-watch.ps1          tạo / xoá presence file theo trạng thái khoá màn hình
```

Kiểm tra máy đủ điều kiện bật Remote Control chưa:

```powershell
# Windows
cd 147_claude_remote_guide
powershell -ExecutionPolicy Bypass -File .\scripts\check-remote-ready.ps1
```

```bash
# macOS / Linux / WSL
cd 147_claude_remote_guide
bash ./scripts/check-remote-ready.sh
```

Hướng dẫn đầy đủ: [`147_claude_remote_guide/README.md`](147_claude_remote_guide/README.md).

### 149_meli_search

**Meilisearch với Node.js và Docker.** Meilisearch là search engine mã nguồn mở viết bằng Rust, chạy từ một container.
Demo đi lần lượt: tạo index và nạp 24 sản phẩm mẫu, khai báo searchable / filterable / sortable attributes, tìm kiếm
(bỏ dấu, typo tolerance, synonyms), filter và sort, faceted search, phân trang, highlight và crop, thêm / sửa / xoá
document, rồi tới master key, API key, tenant token. README có thêm phần so sánh với Elasticsearch, Algolia và lưu ý
khi lên production.

```
149_meli_search/
├── README.md                     từng bước dùng Meilisearch, bảo mật, kiểm thử, production, xử lý sự cố
├── docker-compose.yml            Meilisearch (volume + master key) và service app
├── Dockerfile                    image cho app Node.js
├── .env.example                  mẫu biến môi trường, copy thành .env
├── package.json                  script infra:*, setup, demo, verify, keys
├── data/
│   └── products.json             24 sản phẩm mẫu
├── src/
│   ├── config.js                 đọc .env và biến môi trường
│   ├── client.js                 tạo Meilisearch client, chờ server sẵn sàng
│   ├── setup.js                  tạo index, khai báo settings, nạp dữ liệu
│   ├── demo.js                   chạy lần lượt 6 bước minh hoạ
│   ├── keys.js                   API key, tenant token
│   ├── lib/print.js              in kết quả ra terminal
│   └── steps/
│       ├── 01-basic-search.js    query, bỏ dấu, matchingStrategy, typo, synonyms
│       ├── 02-filter.js          filter, toán tử, AND / OR, IN, sort
│       ├── 03-facet.js           facetDistribution, facetStats, searchForFacetValues
│       ├── 04-pagination.js      offset / limit và page / hitsPerPage
│       ├── 05-highlight.js       _formatted, pre / post tag, crop, _matchesPosition
│       └── 06-documents.js       thêm, sửa, xoá theo id và theo filter
└── scripts/
    └── verify.js                 53 check tự động chạy trên Meilisearch thật
```

```bash
cd 149_meli_search
cp .env.example .env
npm install
npm run infra:up  # Meilisearch trong Docker, http://localhost:7700
npm run setup     # tạo index, settings, nạp dữ liệu
npm run demo      # 6 bước minh hoạ
npm run verify    # 53 check tự động
```

Không cài Node trên máy: `cp .env.example .env` rồi `docker compose up`.

Hướng dẫn đầy đủ: [`149_meli_search/README.md`](149_meli_search/README.md).

### 150_nodejs_signoz

**Observability cho Node.js với SigNoz.** Hai service Express gắn OpenTelemetry: `order-service` (cổng 3400) nhận đơn
hàng rồi gọi `payment-service` (cổng 3401) kèm header `traceparent`. Cả hai gửi traces, metrics, logs qua OTLP/HTTP
(cổng 4318) tới SigNoz tự host bằng Docker hoặc SigNoz Cloud. PostgreSQL và Redis được giả lập, mỗi lệnh sinh một span;
log pino tự gắn `trace_id`. Có script sinh traffic, test tích hợp không cần SigNoz, và bộ kiểm thử end-to-end đọc thẳng
ClickHouse của SigNoz.

Tài liệu nằm trong `docs/`, gốc thư mục không có README.

```
150_nodejs_signoz/
├── docs/
│   ├── README.md                    hướng dẫn chính: cài SigNoz, chạy demo, đọc dữ liệu trên SigNoz, xử lý sự cố
│   ├── ARCHITECTURE.md              phân tích mã nguồn: kiến trúc, đường đi của một request, cơ chế telemetry
│   ├── GLOSSARY.md                  thuật ngữ SigNoz / OpenTelemetry, kèm chỗ thấy chúng trong demo
│   └── TRACE_PROPAGATION.md         truyền trace id và span cha giữa các service (header traceparent)
├── docker-compose.yml               cách A: app chung network với SigNoz
├── docker-compose.standalone.yml    cách B: SigNoz chạy riêng hoặc SigNoz Cloud
├── Dockerfile                       multi-stage, node:26-slim, chạy bằng user node, có HEALTHCHECK
├── .env.example                     mẫu biến môi trường, copy thành .env
├── package.json                     script start, dev, test, verify, traffic, check:otlp, docker:*
├── signoz/
│   └── casting.yaml                 cấu hình Foundry để cài SigNoz bằng Docker Compose
├── src/
│   ├── tracing.js                   khởi tạo OpenTelemetry SDK, nạp bằng node --require
│   ├── server.js                    order-service, cổng 3400
│   ├── payment-service.js           payment-service giả lập, cổng 3401
│   ├── routes/
│   │   ├── products.js              GET /api/products, GET /api/products/:id
│   │   ├── orders.js                POST /api/orders (luồng chính), GET /api/orders/:id
│   │   └── demo.js                  GET /api/error (cố tình lỗi), GET /api/slow (cố tình chậm)
│   └── lib/
│       ├── telemetry.js             tracer, meter, hàm withSpan(), metric của app
│       ├── logger.js                pino, trace_id / span_id được chèn tự động
│       ├── fake-db.js               PostgreSQL + Redis giả lập, mỗi thao tác một span
│       ├── payment-client.js        gọi payment-service bằng fetch
│       ├── middlewares.js           header X-Trace-Id, access log, 404, error handler
│       └── utils.js                 sleep, randomInt, HttpError
├── scripts/
│   ├── generate-traffic.js          sinh traffic, in thống kê và vài trace lỗi để mở trên SigNoz
│   ├── check-otlp.js                chẩn đoán kết nối tới OTLP receiver
│   └── verify.js                    35 check end-to-end trên SigNoz thật, qua ClickHouse
└── test/
    └── telemetry.test.js            test tích hợp với OTLP receiver giả, không cần SigNoz
```

```bash
cd 150_nodejs_signoz/signoz
foundryctl cast -f casting.yaml  # cài và chạy SigNoz
cd ..
# Mở http://localhost:8080, tạo tài khoản admin đầu tiên. Collector chỉ mở cổng 4317/4318 sau bước này.
docker compose up -d --build     # build và chạy 2 service
# Sinh traffic 60 giây, chạy ngay trong container:
docker compose exec order-service node scripts/generate-traffic.js
```

Hướng dẫn đầy đủ: [`150_nodejs_signoz/docs/README.md`](150_nodejs_signoz/docs/README.md).

### 151_playwright

**Playwright với Claude.** Hai phần dùng chung web app mẫu "Mini Shop" chạy trên máy (cổng 3151, không cần mạng):

1. **Playwright MCP + Claude Code**: `.mcp.json` khai báo sẵn server; Claude tự mở trình duyệt, click, điền form, chụp
   màn hình, đọc nội dung trang, rồi viết test từ những gì vừa thao tác.
2. **Code Playwright**: 5 ví dụ `@playwright/test` bằng TypeScript: tiêu đề và điều hướng, form, locator và chờ
   element, screenshot và so sánh hình ảnh, kịch bản end-to-end đặt hàng.

```
151_playwright/
├── README.md                          web app mẫu, 5 ví dụ test, best practice, lệnh npm, gỡ lỗi
├── CLAUDE_MCP.md                      phần 1: Playwright MCP + Claude Code, prompt mẫu
├── PLAYWRIGHT_API.md                  tra cứu action / property của Locator, Page và assertions
├── .mcp.json                          khai báo Playwright MCP cho Claude Code (scope project)
├── examples/
│   ├── mcp.headless.json              biến thể .mcp.json chạy ẩn (WSL, SSH, CI)
│   ├── mcp.config-file.json           biến thể .mcp.json đọc file cấu hình
│   ├── playwright-mcp.config.json     cấu hình MCP: chỉ cho phép localhost, bật tool pdf
│   └── settings.project.json          quyền dùng tool MCP trong Claude Code
├── package.json                       script serve, test, test:01..05, test:visual, report, codegen, typecheck
├── playwright.config.ts               baseURL, 3 trình duyệt, trace và ảnh khi lỗi, webServer tự bật app
├── tsconfig.json                      cho npm run typecheck
├── src/                               web app cần kiểm thử
│   ├── server.js                      server Node thuần: trang tĩnh + API giả lập (trễ 400ms)
│   └── public/
│       ├── index.html, products.html, contact.html, cart.html, 404.html
│       ├── css/style.css
│       └── js/
│           ├── common.js              giỏ hàng (localStorage), định dạng tiền, hiện lỗi form
│           └── home.js, products.js, contact.js, cart.js
└── tests/                             phần 2: test Playwright
    ├── 01-title.spec.ts               mở trang, tiêu đề, điều hướng, trang 404
    ├── 02-form.spec.ts                điền form, dropdown, radio, checkbox, lỗi kiểm tra dữ liệu
    ├── 03-locators-waiting.spec.ts    getByRole, filter, chờ đúng cách, waitForResponse, expect.poll, page.route
    ├── 04-screenshot.spec.ts          toàn trang, element, mask, đính kèm report, so sánh hình ảnh
    └── 05-e2e-checkout.spec.ts        tìm → thêm vào giỏ → đặt hàng, hộp thoại confirm
```

```bash
cd 151_playwright
npm install
npx playwright install  # tải Chromium, Firefox, WebKit
npm test                # 23 test trên Chromium, tự bật và tắt web app mẫu
npm run serve           # http://localhost:3151, để tự bấm thử hoặc cho Claude điều khiển
```

Hướng dẫn đầy đủ: [`151_playwright/README.md`](151_playwright/README.md).

### 152_outline

**Outline tự host bằng Docker Compose.** Outline là wiki / knowledge base mã nguồn mở cho đội nhóm: nhiều người soạn
cùng lúc, gõ Markdown, phân quyền theo collection, tìm kiếm toàn văn. Ngoài Outline, PostgreSQL và Redis, demo chạy thêm
Dex (nhà cung cấp OpenID Connect) để đăng nhập ngay trên máy mà không cần tài khoản Google / Slack, và Mailpit để xem
email Outline gửi. `CLAUDE_MCP.md` hướng dẫn nối Claude vào MCP server có sẵn của Outline (`/mcp`) để Claude tìm, đọc,
tạo, sửa tài liệu trong wiki.

```
152_outline/
├── README.md             cấu hình, chạy, migration, đăng nhập, sử dụng, backup / restore, xử lý sự cố
├── CLAUDE_MCP.md         nối Claude (Code, Desktop, claude.ai, API) với MCP server của Outline
├── docker-compose.yml    outline + postgres + redis + dex + mailpit; service backup chỉ chạy khi gọi tên
├── .env.example          mẫu biến môi trường có chú thích, copy thành .env
├── dex/
│   └── config.yaml       cấu hình Dex: client "outline" và 2 tài khoản thử
└── backups/              nơi chứa file backup (pg_dump + file đính kèm đã nén), gắn vào container
```

```bash
cd 152_outline
cp .env.example .env  # rồi sinh SECRET_KEY, UTILS_SECRET: README mục 5.2
docker compose up -d  # lần đầu tải khoảng 520 MB image
# Mở http://localhost:3500 → Continue with Dex. Tài khoản thử: README mục 1.
```

Hướng dẫn đầy đủ: [`152_outline/README.md`](152_outline/README.md).

### 153_nginx_basic_auth

**nginx HTTP Basic Auth.** Bắt nhập user / mật khẩu trước khi vào trang, dùng để khoá nhanh trang staging, công cụ nội
bộ hay giao diện web không có đăng nhập riêng mà không sửa code app. Mỗi `location` trong `default.conf` là một tình
huống: khoá cả site, chừa `/health` và `/.well-known/acme-challenge/`, khu vực `/admin/` có danh sách user riêng, đặt
nginx trước một app (`/app/`, app nhận header `X-Remote-User`), IP tin cậy vào thẳng (`/office/`), trang 401 dễ đọc.
README có thêm quản lý user bằng `htpasswd`, log, các bẫy cấu hình, HTTPS khi lên production, cách thêm vào nginx đang
chạy.

```
153_nginx_basic_auth/
├── README.md                  từng tình huống, quản lý user, log, bẫy thường gặp, production
├── CONFIG_EXPLAINED.md        giải thích từng dòng cấu hình, nginx chọn location nào, thứ tự xử lý request
├── docker-compose.yml         nginx + app (whoami) + công cụ htpasswd (profile "tools")
├── nginx/
│   ├── conf.d/default.conf    toàn bộ cấu hình Basic Auth, mỗi location một tình huống
│   └── auth/
│       ├── users.htpasswd     user của cả site (admin, viewer)
│       └── admins.htpasswd    user được vào /admin/ (admin)
├── html/                      trang tĩnh: /, /admin/, /office/, trang 401, file mẫu cho acme-challenge
└── simple/                    ví dụ tối giản: 1 container nginx, 1 file cấu hình 10 dòng, cổng 8154
    ├── README.md
    ├── docker-compose.yml
    ├── conf/
    │   ├── default.conf       auth_basic cho cả site
    │   └── .htpasswd          1 user
    └── html/index.html        trang hiện sau khi đăng nhập
```

```bash
cd 153_nginx_basic_auth
docker compose up -d  # http://localhost:8153, tài khoản mẫu: README mục 1
```

```bash
cd 153_nginx_basic_auth/simple
docker compose up -d  # bản tối giản: http://localhost:8154
```

Hướng dẫn đầy đủ: [`153_nginx_basic_auth/README.md`](153_nginx_basic_auth/README.md).

### 154_presigned_url

**Presigned URL với Docker + Node.js.** Server Node.js dùng secret key ký ra URL có hạn dùng (AWS Signature Version 4);
trình duyệt hay curl cầm URL đó upload, download thẳng với kho file S3. File không đi qua Node.js, client không bao giờ
thấy key. Kho S3 là RustFS chạy bằng Docker; code dùng AWS SDK v3 nên đổi sang AWS S3, Cloudflare R2, MinIO chỉ là đổi
cấu hình client. `flow-demo.mjs` chạy hết bốn bước rồi thử các cách dùng sai URL (bỏ chữ ký, sửa key, sửa hạn, đổi host,
hết hạn) để thấy S3 từ chối.

```
154_presigned_url/
├── README.md                flow, code ký URL, giải phẫu một presigned URL, chỗ dễ nhầm, production
├── docker-compose.yml       rustfs (kho S3) + app (Node.js)
├── flow-demo.mjs            chạy cả flow và các trường hợp S3 phải từ chối, từ máy host
└── app/                     build thành image presigned-url-demo-app
    ├── Dockerfile           node:26-alpine, npm ci, chạy bằng user node
    ├── package.json         express, @aws-sdk/client-s3, @aws-sdk/s3-request-presigner
    ├── server.js            API: ký URL upload, ký URL download, liệt kê file, health
    └── public/index.html    trang demo: kéo thả / dán file để upload, link tải, nút "Ký link mới"
```

```bash
cd 154_presigned_url
docker compose up -d --build --wait  # app :3154, S3 API :9154, giao diện RustFS :9155
node flow-demo.mjs                   # chạy cả flow từ máy host
```

Hướng dẫn đầy đủ: [`154_presigned_url/README.md`](154_presigned_url/README.md).

---

## 4. Các file tài liệu (.md)

README của mỗi thư mục là điểm bắt đầu. Các file .md còn lại đi sâu vào một phần.

| File | Nội dung |
|---|---|
| [`145_cucumber_nodejs/README.md`](145_cucumber_nodejs/README.md) | Cài đặt, lệnh chạy, cấu trúc, khái niệm Gherkin, ví dụ kịch bản |
| [`146_saga_pattern_nodejs_CHUAXONG/README.md`](146_saga_pattern_nodejs_CHUAXONG/README.md) | Saga là gì, vì sao không dùng 2PC, orchestration và choreography, pivot point, vai trò từng file, output mẫu, lưu ý production (idempotency, retry, outbox, DLQ) |
| [`147_claude_remote_guide/README.md`](147_claude_remote_guide/README.md) | Remote Control và cloud session từ cơ bản đến nâng cao, bảo mật, 4 kịch bản thực tế |
| [`147_claude_remote_guide/CHEATSHEET.md`](147_claude_remote_guide/CHEATSHEET.md) | Tra cứu nhanh lệnh, cờ, setting, biến môi trường, permission mode |
| [`147_claude_remote_guide/TROUBLESHOOTING.md`](147_claude_remote_guide/TROUBLESHOOTING.md) | Thông báo lỗi → nguyên nhân → cách sửa |
| [`149_meli_search/README.md`](149_meli_search/README.md) | Từng bước dùng Meilisearch, so sánh với Elasticsearch / Algolia, API key, kiểm thử, production, xử lý sự cố |
| [`150_nodejs_signoz/docs/README.md`](150_nodejs_signoz/docs/README.md) | Cài SigNoz, chạy app, sinh traffic, đọc Services / Traces / Logs / Dashboard, giải thích code, xử lý sự cố |
| [`150_nodejs_signoz/docs/ARCHITECTURE.md`](150_nodejs_signoz/docs/ARCHITECTURE.md) | Phân tích mã nguồn: điểm khởi chạy, luồng `POST /payments`, cách span được tạo, lan truyền context, log gắn trace |
| [`150_nodejs_signoz/docs/GLOSSARY.md`](150_nodejs_signoz/docs/GLOSSARY.md) | Thuật ngữ SigNoz / OpenTelemetry, các cặp hay nhầm |
| [`150_nodejs_signoz/docs/TRACE_PROPAGATION.md`](150_nodejs_signoz/docs/TRACE_PROPAGATION.md) | Header `traceparent`, đường đi của trace id qua 2 service, thí nghiệm tự gửi header |
| [`151_playwright/README.md`](151_playwright/README.md) | Web app mẫu, 5 ví dụ test, best practice, lệnh npm, gỡ lỗi |
| [`151_playwright/CLAUDE_MCP.md`](151_playwright/CLAUDE_MCP.md) | Thêm Playwright MCP vào Claude Code, tuỳ chọn, danh sách tool, prompt mẫu, để Claude viết test, phân quyền, bảo mật |
| [`151_playwright/PLAYWRIGHT_API.md`](151_playwright/PLAYWRIGHT_API.md) | Action, property của Locator và Page, Playwright tự chờ gì, assertions |
| [`152_outline/README.md`](152_outline/README.md) | Cấu hình `.env`, chạy, migration, đăng nhập, sử dụng, backup / restore, production |
| [`152_outline/CLAUDE_MCP.md`](152_outline/CLAUDE_MCP.md) | Nối Claude Code, Claude Desktop, claude.ai, Claude API với MCP server của Outline |
| [`153_nginx_basic_auth/README.md`](153_nginx_basic_auth/README.md) | Từng tình huống Basic Auth, quản lý user, log, bẫy cấu hình, production, thêm vào nginx đang có |
| [`153_nginx_basic_auth/CONFIG_EXPLAINED.md`](153_nginx_basic_auth/CONFIG_EXPLAINED.md) | Giải thích từng dòng `docker-compose.yml` và `default.conf`, nginx chọn location nào, thứ tự xử lý request |
| [`153_nginx_basic_auth/simple/README.md`](153_nginx_basic_auth/simple/README.md) | Bản tối giản: chạy, cấu hình, thêm user |
| [`154_presigned_url/README.md`](154_presigned_url/README.md) | Flow, code ký URL, giải phẫu URL đã ký, CORS, checksum, production |

---

## 5. Cổng mặc định

145, 146, 147 chạy trên terminal, không mở cổng. Cổng của các thư mục còn lại không trùng nhau; đa số đổi được bằng biến
môi trường (xem README từng thư mục).

| Cổng | Thư mục | Thành phần |
|---|---|---|
| 3151 | `151_playwright` | web app mẫu Mini Shop |
| 3154 | `154_presigned_url` | app ký URL, trang demo |
| 3400, 3401 | `150_nodejs_signoz` | order-service, payment-service |
| 3500 | `152_outline` | Outline |
| 4317, 4318 | `150_nodejs_signoz` | OTLP gRPC, OTLP HTTP (collector của SigNoz) |
| 5556 | `152_outline` | Dex: trang đăng nhập |
| 7700 | `149_meli_search` | Meilisearch: REST API, Mini-dashboard |
| 8025 | `152_outline` | Mailpit: hộp thư |
| 8080 | `150_nodejs_signoz` | giao diện SigNoz |
| 8153 | `153_nginx_basic_auth` | nginx |
| 8154 | `153_nginx_basic_auth/simple` | nginx bản tối giản |
| 9154, 9155 | `154_presigned_url` | S3 API, giao diện RustFS |

---

## 6. Quy ước

- Tên thư mục: `<số thứ tự>_<chủ đề>`, số tăng theo thứ tự làm. Hậu tố `_CHUAXONG` nghĩa là chưa xong.
- Không có 148: thư mục `148_opentelemetry_tracing_CHUAXONG` đã bị xoá khỏi repo.
- Mỗi thư mục tự chứa dependency, cấu hình Docker và tài liệu của nó. `node_modules` và `.env` không commit; thư mục
  nào cần `.env` thì có `.env.example` để copy (149, 150, 152).
- Thêm, xoá hoặc đổi tên thư mục: cập nhật mục lục và các mục 1–5 của file này trong cùng commit. Danh sách từng chỗ
  cần sửa và khuôn cho thư mục mới nằm trong [`CLAUDE.md`](CLAUDE.md).

# spec-driven-url-shortener

외부 npm 의존성 없이 Node.js 내장 모듈(`http`, `crypto`, `fs`)만으로 구현한 URL 단축기.

## 요구 사항

- Node.js 18 이상 (`node --test` 내장 테스트 러너 사용)

## 실행

```bash
node server.js
```

기본적으로 `http://localhost:3000`에서 서버가 시작되며, 루트 경로(`/`)에 URL 입력 폼이 서빙된다.

### 환경 변수

| 변수 | 기본값 | 설명 |
|------|--------|------|
| `PORT` | `3000` | 서버가 바인딩할 포트 |
| `BASE_URL` | `http://localhost:<PORT>` | 단축 URL 응답을 구성하는 외부 기준 URL |
| `DATA_FILE` | `data/links.json` | 매핑 데이터 JSON 파일 경로 |

예: `PORT=8080 BASE_URL=https://sho.rt node server.js`

## API

- `POST /api/links` — `{ "url": "https://...", "alias"?: "my-link", "ttlSeconds"?: 3600 }` → `201 { code, shortUrl, url, createdAt, expiresAt }`
- `GET /:code` — 등록된 코드면 원본 URL로 `302` 리다이렉트. 미등록 `404`, 만료 `410`
- `GET /api/links/:code` — `{ code, url, clicks, createdAt, expiresAt }`. 미등록 `404`

## 테스트

```bash
node --test
```

## 데이터

매핑은 인메모리 `Map`에 보관하고 변경 시 `data/links.json`에 임시 파일 + rename으로 원자적으로 기록한다. 서버 재시작 시 파일을 다시 로드한다.

# Proposal

## Why

URL 단축기 서비스의 첫 기능 묶음을 만든다. 사용자가 긴 URL을 제출하면 우리 도메인의 짧은 URL을 발급받고, 그 짧은 URL에 접속하면 원래 주소로 이동하는 핵심 흐름이 아직 존재하지 않는다. 이번 변경으로 서비스의 최소 동작 골격과 함께 실사용에 필요한 부가 기능(별칭, 클릭 수, 만료)을 한 번에 확보한다.

## What Changes

- 긴 URL을 제출받아 단축 코드를 발급하는 JSON API(`POST /api/links`) 추가
- 루트 경로에 URL 입력 폼을 가진 최소 웹 UI 추가 (단축 결과와 클릭 수 표시)
- 단축 코드 접속 시 원본 URL로 302 리다이렉트하는 `GET /:code` 추가
- 사용자 지정 별칭 지원: 제출 시 원하는 단축 코드를 지정 가능, 충돌/형식 오류는 거부
- 클릭 수 집계: 리다이렉트할 때마다 카운트를 저장하고, 조회 API(`GET /api/links/:code`)와 웹 UI에서 확인 가능
- 만료 기한: 제출 시 TTL을 선택 지정, 만료된 링크는 리다이렉트하지 않고 만료 응답 반환 (미지정 시 영구)
- 매핑 데이터를 JSON 파일로 저장해 서버 재시작 후에도 유지
- 제출할 때마다 새 코드 발급 (동일 URL 재제출 시 기존 코드 재사용 안 함)
- http/https 스킴의 URL만 허용

## Capabilities

### New Capabilities

- `url-shortening`: 긴 URL의 제출·검증과 단축 코드 발급 (무작위 생성, 사용자 지정 별칭, 선택적 TTL, 중복 시 새 코드 발급)
- `url-redirection`: 단축 코드를 원본 URL로 해석하는 리다이렉트 동작 (302 응답, 미등록 코드, 만료된 링크 처리, 클릭 수 집계)
- `link-stats`: 단축 링크의 클릭 수 등 메타데이터 조회 (조회 API 및 웹 UI 표시)

### Modified Capabilities

(없음 — 최초 기능 추가이므로 기존 스펙 없음)

## Impact

- 신규 코드베이스: Node.js 내장 모듈(`http`, `crypto`, `fs` 등)만 사용, 외부 npm 의존성 없음
- 새 HTTP 엔드포인트: `POST /api/links`, `GET /api/links/:code`, `GET /:code`, 웹 UI용 `GET /`
- 새 데이터 파일: 단축 코드 → URL 매핑을 저장하는 JSON 파일 (런타임에 생성)
- API 계약 신설: 단축 생성/조회 요청·응답 형식과 에러 응답 정의 필요

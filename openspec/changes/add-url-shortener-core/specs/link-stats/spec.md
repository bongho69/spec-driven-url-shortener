# Spec Delta

## Purpose

단축 링크의 클릭 수와 메타데이터를 조회하는 기능이다. 조회 API와 웹 UI 표시를 통해 사용자가 각 링크의 사용 현황을 확인할 수 있게 한다.

## ADDED Requirements

### Requirement: 링크 통계 조회 API
시스템은 단축 코드로 해당 링크의 원본 URL, 클릭 수, 생성 시각, 만료 시각을 조회하는 API(`GET /api/links/:code`)를 제공해야 한다(SHALL).

#### Scenario: 통계 조회 성공
- **WHEN** 등록된 단축 코드로 `GET /api/links/:code` 요청
- **THEN** 시스템은 원본 URL, 클릭 수, 생성 시각, 만료 시각(있으면)을 포함한 응답을 반환한다

#### Scenario: 미등록 코드 통계 조회
- **WHEN** 등록되지 않은 코드로 `GET /api/links/:code` 요청
- **THEN** 시스템은 404 응답을 반환한다

#### Scenario: 클릭 수가 집계 결과를 반영
- **WHEN** 3번 리다이렉트된 링크의 통계를 조회
- **THEN** 응답의 클릭 수는 3이다

### Requirement: 웹 UI에서 클릭 수 표시
시스템은 웹 UI에서 단축 링크의 현재 클릭 수를 확인할 수 있어야 한다(SHALL).

#### Scenario: 단축 결과 화면에서 클릭 수 확인
- **WHEN** 사용자가 웹 UI에서 단축 링크를 생성하고 결과 화면을 확인
- **THEN** 발급된 단축 URL과 함께 현재 클릭 수가 표시된다

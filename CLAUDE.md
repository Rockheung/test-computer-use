<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# Demo Plan: Web UI Testing Automation using Claude Computer Use API

이 문서는 Claude의 Computer Use API를 활용해 “실제 화면만 보고” 웹사이트를 테스트하는 자동화 데모를 만드는 구현 지시서다. 목표는 DOM/CSS 셀렉터를 전혀 사용하지 않고, 스크린샷 인식+좌표 액션으로 사람처럼 브라우저를 조작해 기능 검증을 수행하는 것이다.

## 데모 개요

- 시나리오: 공개 웹 서비스에서 회원가입 또는 로그인 플로우를 시각적으로 수행하고, 성공 화면을 “눈으로” 확인한다.
- 제한: 셀렉터/DOM 접근 금지. 오직 화면 렌더링(스크린샷) 기반 인식(OCR/시맨틱)과 좌표 클릭/타이핑만 사용.
- 에이전트 루프: Claude가 tool_use로 “screenshot/scroll/click/type”을 지시 → 호스트가 실행 → 업데이트된 화면을 tool_result로 반환 → 다음 판단 반복.


## 아키텍처

- Host(로컬/서버):
    - Runner: 에이전트 루프, Claude API 호출
    - Computer Tool Server:
        - 가상 디스플레이/브라우저(예: Xvfb+Chromium 또는 VM VNC)
        - 스크린샷 캡처
        - 입력 실행: 클릭/드래그/타이핑/스크롤/키 이벤트
    - Secrets: 테스트 계정/비밀번호, 허용 도메인/지출 제한 등
    - Artifacts: 세션 비디오/스크린샷/로그
- Claude:
    - models: Claude 3.5/4 계열(컴퓨터 사용 베타 활성)
    - tools: computer(computer_2025xxxx) + 필요한 보조 도구(시스템 정책 질의 등)


## 가드레일/정책

- 허용 도메인/URL 화이트리스트
- 결제/PII 금지 또는 샌드박스만 허용
- 파일/클립보드 접근 제한
- 입력 속도 제한(인간적)
- 세션 타임아웃/최대 스텝 수 제한
- 모든 명령/화면 캡처 로깅


## 요구 사항

- Node.js 18+ 또는 Python 3.10+
- 브라우저: Chrome/Chromium/Firefox 중 택1
- 가상 디스플레이: Xvfb(리눅스) 또는 VM(VNC/RDP)
- Claude API 키


## 프로젝트 구조

```
demo-computer-use/
  README.md
  .env
  src/
    index.ts                # 메인 에이전트 루프
    claudeClient.ts         # Claude API 래퍼
    computerTool.ts         # 스크린샷/입력 실행 서버
    policy.ts               # 가드레일/안전정책
    reporter.ts             # 아티팩트/리포트 출력
  scripts/
    run.sh
  artifacts/
    session-<timestamp>/
      screenshots/
      video/
      logs/
```


## .env 예시

```
ANTHROPIC_API_KEY=...
MODEL=claude-3-5-sonnet-latest
COMPUTER_TOOL_VERSION=computer_20250124
DISPLAY_WIDTH=1280
DISPLAY_HEIGHT=800
TARGET_URL=https://example.com
TEST_EMAIL=tester+demo@example.com
TEST_PASSWORD=StrongPassw0rd!
ALLOWED_HOSTS=example.com,accounts.example.com
MAX_STEPS=60
```


## System Prompt(고정 지시문)

아래 프롬프트를 Claude에 system으로 제공한다.

```
너는 '시각 기반 웹 테스터'다. DOM/셀렉터를 사용하지 말고 오직 화면 스크린샷을 보며 마우스/키보드/스크롤로 작업한다.
목표:
- 브라우저를 열어 ${TARGET_URL} 에 접속한다.
- 회원가입 또는 로그인 시나리오를 시각적으로 완수한다.
- 성공을 시각적으로 확인한다(환영 메시지, 프로필/사용자 이메일 표기, 대시보드 진입 등).

엄수할 규칙:
- 오직 제공되는 'computer' 도구만 사용한다. 액션은 화면 좌표 기준이다.
- 허용 도메인(${ALLOWED_HOSTS}) 밖으로 이동하지 말라.
- 결제/PII 입력/파일 다운로드는 금지한다.
- 입력은 사람처럼 자연스러운 속도로 수행한다. 실패 시 복구(팝업 닫기, 재시도, 스크롤 조정) 전략을 스스로 시도한다.
- 각 액션 전후로 화면 상태를 명확히 서술하고, 다음 액션의 근거를 짧게 설명하라.
- 성공 판정은 시각적 증거(텍스트/아이콘/레이아웃)를 기준으로 하라. 확신이 없으면 추가 확인 스텝을 수행하라.

도구 사용 요령:
- 클릭 전, 대상의 위치와 근거(텍스트, 아이콘, 주변 레이블)를 설명한다.
- 텍스트 입력 전, 커서가 입력창에 있는지 확인하고 필요 시 다시 클릭한다.
- 긴 페이지는 스크롤로 필요한 요소가 보일 때까지 찾는다.
- 로딩/스피너가 사라질 때까지 화면을 재확인한다.

출력:
- 각 단계별로 '관찰' → '의도' → '도구 호출' 순으로 응답한다.
- 최종 성공 시, 확인한 시각적 증거들을 bullet로 요약한다.
```


## User Prompt(시나리오)

아래를 user로 제공한다. 필요 시 “signup”과 “login” 중 하나를 골라 진행하게 한다.

```
다음 중 한 가지 플로우를 완수하라:
A) 신규 회원가입
  - 이메일: ${TEST_EMAIL}
  - 비밀번호: ${TEST_PASSWORD}
  - 약관/개인정보 체크박스가 있으면 체크
B) 기존 계정 로그인
  - 이메일: ${TEST_EMAIL}
  - 비밀번호: ${TEST_PASSWORD}

성공 기준(시각적):
- "환영합니다" 또는 유사 메시지 표시
- 사용자 이메일이 화면에 노출
- 대시보드/프로필 영역 진입

주요 주의점:
- "로그인", "회원가입" 텍스트 또는 유사 버튼을 화면에서 찾아 좌표 클릭
- 팝업(쿠키 동의, 알림 요청) 발생 시 닫거나 허용 후 진행
- 비밀번호 입력은 화면에 가려지지 않도록 주의
- 실패 시 다른 경로(헤더 네비게이션/푸터 링크/사이드바)를 시도
```


## Claude API 호출 템플릿(TypeScript)

아래 코드는 개념 예시이며, 실제 SDK 이름/메서드는 프로젝트에 맞게 대체한다.

```ts
// src/index.ts
import { createClaudeClient } from './claudeClient';
import { Computer } from './computerTool';
import { saveArtifact } from './reporter';
import { POLICY } from './policy';

async function main() {
  const claude = createClaudeClient(process.env.ANTHROPIC_API_KEY!);
  const computer = await Computer.launch({
    width: Number(process.env.DISPLAY_WIDTH || 1280),
    height: Number(process.env.DISPLAY_HEIGHT || 800),
  });

  // 초기 브라우저 열기 및 대상 URL 접속(사전 단계)
  await computer.openBrowser(process.env.TARGET_URL!);

  const messages: any[] = [
    { role: 'system', content: process.env.SYSTEM_PROMPT_TEXT! },
    { role: 'user', content: process.env.USER_PROMPT_TEXT! }
  ];

  const tools = [
    {
      type: process.env.COMPUTER_TOOL_VERSION || 'computer_20250124',
      name: 'computer',
      display_width_px: Number(process.env.DISPLAY_WIDTH || 1280),
      display_height_px: Number(process.env.DISPLAY_HEIGHT || 800),
    }
  ];

  for (let step = 0; step < Number(process.env.MAX_STEPS || 60); step++) {
    const resp = await claude.messages.create({
      model: process.env.MODEL!,
      betas: ['computer-use-2025-01-24'],
      tools,
      messages,
      temperature: 0.2,
    });

    // 응답 파싱: tool_use 블록 추출
    const toolCalls = extractToolUses(resp);
    if (!toolCalls.length) {
      console.log('No tool calls; assistant text:', resp);
      messages.push({ role: 'assistant', content: resp.content });
      break;
    }

    for (const call of toolCalls) {
      POLICY.assertAllowed(call, process.env.ALLOWED_HOSTS!);

      const result = await dispatchComputerCall(computer, call);
      const screenshot = await computer.screenshot();
      await saveArtifact(step, screenshot, result);

      // tool_result 반환
      messages.push({
        role: 'tool',
        tool_use_id: call.id,
        content: [
          { type: 'input_state', value: result },
          { type: 'screenshot', image_base64: screenshot.toString('base64') }
        ]
      });
    }
  }

  await computer.close();
}

main().catch(console.error);

// 유틸: tool_use 추출/디스패치
function extractToolUses(resp: any) {
  // SDK 구조에 맞게 tool_use 파싱
  const calls = [];
  for (const part of resp.content || []) {
    if (part.type === 'tool_use' && part.name === 'computer') calls.push(part);
  }
  return calls;
}

async function dispatchComputerCall(computer: any, call: any) {
  switch (call.tool) {
    case 'screenshot':
      return {}; // 스크린샷은 별도로 추가
    case 'left_click':
      return computer.click(call.x, call.y);
    case 'double_click':
      return computer.doubleClick(call.x, call.y);
    case 'scroll':
      return computer.scroll(call.dx, call.dy);
    case 'type':
      return computer.type(call.text, { secure: !!call.secure });
    case 'key':
      return computer.key(call.key, { modifiers: call.modifiers || [] });
    case 'mouse_move':
      return computer.move(call.x, call.y);
    default:
      throw new Error(`Unsupported tool call: ${call.tool}`);
  }
}
```


## Computer Tool 실행 예시(개념)

- Puppeteer/Playwright로 브라우저를 띄우고, 페이지 전체 스크린샷과 좌표 클릭을 제공.
- VM/VNC를 사용할 경우, 시스템 레벨 입력 주입으로 대체.

```ts
// src/computerTool.ts (개념)
import puppeteer from 'puppeteer';

export class Computer {
  static async launch(opts: { width: number; height: number }) {
    const browser = await puppeteer.launch({
      headless: false,
      defaultViewport: { width: opts.width, height: opts.height }
    });
    const page = await browser.newPage();
    return new Computer(browser, page);
  }

  constructor(private browser: any, private page: any) {}

  async openBrowser(url: string) {
    await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  }

  async screenshot() {
    return await this.page.screenshot({ type: 'png' });
  }

  async click(x: number, y: number) {
    await this.page.mouse.click(x, y, { delay: 50 });
    return { ok: true };
  }

  async doubleClick(x: number, y: number) {
    await this.page.mouse.click(x, y, { clickCount: 2, delay: 50 });
    return { ok: true };
  }

  async move(x: number, y: number) {
    await this.page.mouse.move(x, y);
    return { ok: true };
  }

  async scroll(dx: number, dy: number) {
    await this.page.mouse.wheel({ deltaX: dx, deltaY: dy });
    return { ok: true };
  }

  async type(text: string, opts?: { secure?: boolean }) {
    // secure면 로깅 생략
    await this.page.keyboard.type(text, { delay: 30 });
    return { ok: true };
  }

  async key(key: string, opts?: { modifiers?: string[] }) {
    // modifiers 처리 생략(개념)
    await this.page.keyboard.press(key);
    return { ok: true };
  }

  async close() {
    await this.browser.close();
  }
}
```

주의: 위 실행기는 좌표계 기준이며, 요소 셀렉터를 사용하지 않는다. 스크린샷-좌표 정합을 위해 뷰포트 고정(1280x800)과 줌 100% 유지가 필수다.

## 시각적 검증 로직

- 성공 판단은 OCR/자연어 기반:
    - 환영 메시지, 이메일 텍스트, 대시보드 키워드 등 화면 텍스트 포함 여부
    - 시나리오에 따라 “버튼/아이콘”의 시각적 존재 확인을 Claude에게 지시
- 검증 예:
    - “화면 상단에 ‘환영합니다’ 또는 ‘Welcome’이 보이면 성공으로 간주하고 스크린샷을 첨부해 보고하라.”
    - “오른쪽 상단의 원형 아바타/이니셜 아이콘을 찾고, 그 주변에 이메일 일부가 보이는지 확인하라.”


## 안전/복구 전략

- 쿠키/알림/구독 팝업: 화면 탐지 후 ‘닫기/X/거절’ 버튼을 찾아 클릭
- 폼 에러: 에러 메시지 시각 확인 후 재입력/재시도
- 로딩/스피너: 사라질 때까지 0.5–1s 간격으로 스크린샷 재확인
- 페이지 길이: 점진적 스크롤 다운/업으로 타깃 노출 시도
- 계정 상태: 회원가입 중복 시 로그인 플로우로 전환 등 대체 경로 시도


## 리포팅

- 각 스텝 별:
    - before/after 스크린샷
    - 실행 액션(좌표/키 입력 종류)
    - Claude의 근거 설명(간단)
    - 실패 시 복구 시도 로그
- 최종:
    - 성공 여부/근거 스크린샷
    - 경과 시간/스텝 수
    - 발견된 UX 문제(팝업 간섭, 느린 로딩 등) 메모


## 로컬 실행 순서

1) .env 설정(키/URL/계정/해상도/허용 도메인)
2) 브라우저/가상 디스플레이 준비(확대/축소 100% 고정)
3) npm i 후 npm start 또는 scripts/run.sh 실행
4) artifacts/session-*/ 에서 영상/스크린샷/로그 확인

## 품질 팁

- 테스트 대상 사이트에 “data-testid”가 있더라도 사용하지 말 것(정책상 금지)
- 버튼 텍스트가 변형될 경우를 대비해 동의어 배열 제공(예: ["로그인", "로그-인", "Sign in", "Log in"])
- 한국어 OCR 안정성을 위해 고해상도 스크린샷 유지, 폰트 안티앨리어싱 켜기
- 사이트 반응형 레이아웃에 대비해 최소 1280x800 보장, 모바일 보기 전환 금지


## 확장 아이디어

- 멀티브라우저(Chrome/Firefox) 교차 검증
- 지역 프록시로 리전별 배너/팝업 차이 검증
- 접근성 라벨 존재 시각 확인(아이콘+텍스트 병행 표기)
- 회귀 테스트: baseline 스크린샷과 의미적 비교(Claude로 차이 설명 요청)

***



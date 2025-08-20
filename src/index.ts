import * as dotenv from 'dotenv';
import { createClaudeClient, ClaudeClient, ComputerTool } from './claudeClient';
import { Computer, dispatchComputerCall } from './computerTool';
import { Reporter } from './reporter';
import { Policy } from './policy';

dotenv.config();

const SYSTEM_PROMPT = `너는 '시각 기반 웹 테스터'다. DOM/셀렉터를 사용하지 말고 오직 화면 스크린샷을 보며 마우스/키보드/스크롤로 작업한다.

목표:
- 브라우저를 열어 주어진 URL에 접속한다.
- 회원가입 또는 로그인 시나리오를 시각적으로 완수한다.
- 성공을 시각적으로 확인한다(환영 메시지, 프로필/사용자 이메일 표기, 대시보드 진입 등).

엄수할 규칙:
- 오직 제공되는 'computer' 도구만 사용한다. 액션은 화면 좌표 기준이다.
- 허용 도메인 밖으로 이동하지 말라.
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
- 최종 성공 시, 확인한 시각적 증거들을 bullet로 요약한다.`;

function getUserPrompt(email: string, password: string): string {
  return `다음 중 한 가지 플로우를 완수하라:
A) 신규 회원가입
  - 이메일: ${email}
  - 비밀번호: ${password}
  - 약관/개인정보 체크박스가 있으면 체크
B) 기존 계정 로그인
  - 이메일: ${email}
  - 비밀번호: ${password}

성공 기준(시각적):
- "환영합니다" 또는 유사 메시지 표시
- 사용자 이메일이 화면에 노출
- 대시보드/프로필 영역 진입

주요 주의점:
- "로그인", "회원가입" 텍스트 또는 유사 버튼을 화면에서 찾아 좌표 클릭
- 팝업(쿠키 동의, 알림 요청) 발생 시 닫거나 허용 후 진행
- 비밀번호 입력은 화면에 가려지지 않도록 주의
- 실패 시 다른 경로(헤더 네비게이션/푸터 링크/사이드바)를 시도`;
}

async function main() {
  console.log('🚀 Starting Web UI Testing with Claude Computer Use API...\n');

  const apiKey = process.env.ANTHROPIC_API_KEY;
  const model = process.env.MODEL || 'claude-3-5-sonnet-20250124';
  const targetUrl = process.env.TARGET_URL || 'https://example.com';
  const testEmail = process.env.TEST_EMAIL || 'test@example.com';
  const testPassword = process.env.TEST_PASSWORD || 'TestPassword123!';
  const displayWidth = Number(process.env.DISPLAY_WIDTH || 1280);
  const displayHeight = Number(process.env.DISPLAY_HEIGHT || 800);
  const maxSteps = Number(process.env.MAX_STEPS || 60);
  const allowedHosts = process.env.ALLOWED_HOSTS?.split(',').map(h => h.trim()) || [];

  if (!apiKey) {
    console.error('❌ ANTHROPIC_API_KEY is required in .env file');
    process.exit(1);
  }

  const startTime = Date.now();
  const reporter = new Reporter();
  reporter.logInfo('Session started', {
    model,
    targetUrl,
    displaySize: `${displayWidth}x${displayHeight}`,
    maxSteps,
  });

  const claude = createClaudeClient(apiKey, model);
  const policy = new Policy({
    allowedHosts,
    maxSteps,
    maxSessionDuration: 30 * 60 * 1000,
  });

  let computer: Computer | null = null;
  let success = false;
  let evidence: string[] = [];

  try {
    console.log('🖥️  Launching browser...');
    computer = await Computer.launch({
      width: displayWidth,
      height: displayHeight,
      headless: process.env.HEADLESS === 'true',
    });

    console.log(`📍 Navigating to ${targetUrl}...`);
    await computer.openBrowser(targetUrl);
    reporter.logInfo('Browser opened', { url: targetUrl });

    const initialScreenshot = await computer.screenshot();
    await reporter.saveScreenshot(initialScreenshot, 'initial');

    const messages: any[] = [];
    const tools: ComputerTool[] = [
      {
        type: 'computer_20250124',
        name: 'computer',
        display_width_px: displayWidth,
        display_height_px: displayHeight,
        display_number: 1,
      },
    ];

    messages.push({
      role: 'user',
      content: [
        {
          type: 'text',
          text: getUserPrompt(testEmail, testPassword),
        },
        {
          type: 'image',
          source: {
            type: 'base64',
            media_type: 'image/png',
            data: initialScreenshot.toString('base64'),
          },
        },
      ],
    });

    console.log('\n🤖 Starting automated testing loop...\n');

    for (let step = 0; step < maxSteps; step++) {
      reporter.logStep(step + 1, 'Requesting Claude action');
      
      const response = await claude.sendMessage(messages, tools, 0.2);
      const toolCalls = claude.extractToolUses(response);

      if (response.content.some((c: any) => c.type === 'text')) {
        const textContent = response.content
          .filter((c: any) => c.type === 'text')
          .map((c: any) => c.text)
          .join('\n');
        
        console.log(`\n📝 Claude: ${textContent.substring(0, 200)}${textContent.length > 200 ? '...' : ''}`);
        reporter.logInfo(`Claude response`, { text: textContent });

        if (textContent.includes('성공') || textContent.includes('완료') || 
            textContent.toLowerCase().includes('success') || 
            textContent.toLowerCase().includes('complete')) {
          success = true;
          
          const evidenceMatch = textContent.match(/[-•]\s*(.+)/g);
          if (evidenceMatch) {
            evidence = evidenceMatch.map(e => e.replace(/^[-•]\s*/, ''));
          }
        }
      }

      messages.push({
        role: 'assistant',
        content: response.content,
      });

      if (!toolCalls.length) {
        console.log('✅ No more actions needed - task appears complete');
        break;
      }

      for (const call of toolCalls) {
        try {
          const currentUrl = await computer.getUrl();
          policy.assertAllowed(call, currentUrl);

          console.log(`⚡ Executing: ${(call.input as any)?.action || 'unknown'}`);
          const result = await dispatchComputerCall(computer, call);
          
          await new Promise(resolve => setTimeout(resolve, 500));
          
          const screenshot = await computer.screenshot();
          await reporter.saveArtifact(step, screenshot, call.input, result, '');

          const toolResult = claude.formatToolResult(call.id, result, screenshot);
          messages.push(toolResult);

          if (!result.ok) {
            reporter.logError(`Action failed`, { action: call.input, error: result.error });
          }
        } catch (error) {
          reporter.logError(`Step ${step + 1} error`, error);
          console.error(`❌ Error: ${(error as Error).message}`);
          
          const errorResult = { ok: false, error: (error as Error).message };
          const screenshot = await computer.screenshot();
          const toolResult = claude.formatToolResult(call.id, errorResult, screenshot);
          messages.push(toolResult);
        }
      }
    }

    const finalScreenshot = await computer.screenshot();
    const duration = Date.now() - startTime;
    
    await reporter.generateReport(
      success,
      policy.getStats().stepCount,
      duration,
      finalScreenshot,
      evidence
    );

  } catch (error) {
    reporter.logError('Fatal error', error);
    console.error('💥 Fatal error:', error);
  } finally {
    if (computer) {
      await computer.close();
    }
  }
}

if (require.main === module) {
  main().catch(console.error);
}

export { main };
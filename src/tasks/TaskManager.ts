import { ClaudeClient } from '../claudeClient';
import { Computer } from '../computerTool';
import { Reporter } from '../reporter';
import { Policy } from '../policy';

export interface TaskConfig {
  name: string;
  description: string;
  url: string;
  actions: TaskAction[];
  successCriteria: SuccessCriteria;
  maxSteps?: number;
  timeout?: number;
}

export interface TaskAction {
  type: 'login' | 'signup' | 'checkout' | 'search' | 'navigate' | 'extract' | 'verify' | 'custom';
  data?: any;
}

export interface SuccessCriteria {
  type: 'text' | 'element' | 'url' | 'screenshot' | 'custom';
  value: string | string[];
  description?: string;
}

export interface TaskResult {
  success: boolean;
  duration: number;
  steps: number;
  screenshots: string[];
  extractedData?: any;
  errors?: string[];
}

export class TaskManager {
  private claude: ClaudeClient;
  private computer: Computer | null = null;
  private reporter: Reporter;
  private policy: Policy;

  constructor(
    private apiKey: string,
    private model: string,
    private config: {
      displayWidth: number;
      displayHeight: number;
      headless: boolean;
      allowedHosts: string[];
    }
  ) {
    this.claude = new ClaudeClient({
      apiKey,
      model,
      computerToolVersion: 'computer_20250124',
    });
    this.reporter = new Reporter();
    this.policy = new Policy({
      allowedHosts: config.allowedHosts,
      maxSteps: 100,
      maxSessionDuration: 30 * 60 * 1000,
    });
  }

  async executeTask(task: TaskConfig): Promise<TaskResult> {
    const startTime = Date.now();
    const result: TaskResult = {
      success: false,
      duration: 0,
      steps: 0,
      screenshots: [],
      errors: [],
    };

    try {
      console.log(`🚀 Starting task: ${task.name}`);
      console.log(`📝 ${task.description}\n`);

      // Launch browser
      this.computer = await Computer.launch({
        width: this.config.displayWidth,
        height: this.config.displayHeight,
        headless: this.config.headless,
      });

      // Navigate to URL
      await this.computer.openBrowser(task.url);
      console.log(`📍 Navigated to ${task.url}`);

      // Take initial screenshot
      const initialScreenshot = await this.computer.screenshot();
      const screenshotPath = await this.reporter.saveScreenshot(initialScreenshot, 'initial');
      result.screenshots.push(screenshotPath);

      // Build prompt based on task
      const prompt = this.buildTaskPrompt(task);
      
      // Execute automation loop
      const messages: any[] = [];
      const tools = this.getComputerTools();

      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: prompt },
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

      const maxSteps = task.maxSteps || 60;
      let stepCount = 0;
      let taskComplete = false;

      while (stepCount < maxSteps && !taskComplete) {
        stepCount++;
        console.log(`\n📊 Step ${stepCount}/${maxSteps}`);

        const response = await this.claude.sendMessage(messages, tools, 0.2);
        const toolCalls = this.claude.extractToolUses(response);

        // Check for completion in text response
        if (response.content.some((c: any) => c.type === 'text')) {
          const textContent = response.content
            .filter((c: any) => c.type === 'text')
            .map((c: any) => c.text)
            .join('\n');

          console.log(`💭 Claude: ${textContent.substring(0, 150)}...`);

          if (this.checkSuccess(textContent, task.successCriteria)) {
            taskComplete = true;
            result.success = true;
            console.log('✅ Task completed successfully!');
          }
        }

        messages.push({
          role: 'assistant',
          content: response.content,
        });

        if (!toolCalls.length) {
          break;
        }

        // Execute tool calls
        for (const call of toolCalls) {
          const actionResult = await this.executeAction(call);
          const screenshot = await this.computer.screenshot();
          const screenshotPath = await this.reporter.saveScreenshot(
            screenshot,
            `step-${stepCount}`
          );
          result.screenshots.push(screenshotPath);

          const toolResult = this.claude.formatToolResult(
            call.id,
            actionResult,
            screenshot
          );
          messages.push(toolResult);
        }
      }

      result.steps = stepCount;
      result.duration = Date.now() - startTime;

      // Generate final report
      await this.reporter.generateReport(
        result.success,
        result.steps,
        result.duration,
        await this.computer.screenshot(),
        []
      );

    } catch (error) {
      console.error('❌ Task failed:', error);
      result.errors?.push((error as Error).message);
    } finally {
      if (this.computer) {
        await this.computer.close();
      }
    }

    return result;
  }

  private buildTaskPrompt(task: TaskConfig): string {
    const basePrompt = `You are a web automation assistant. Your task is: ${task.description}

Current URL: ${task.url}

Instructions:`;

    const actionPrompts = task.actions.map(action => {
      switch (action.type) {
        case 'login':
          return `- Login with email: ${action.data.email} and password: ${action.data.password}`;
        case 'signup':
          return `- Sign up with email: ${action.data.email} and password: ${action.data.password}`;
        case 'search':
          return `- Search for: ${action.data.query}`;
        case 'navigate':
          return `- Navigate to: ${action.data.target}`;
        case 'extract':
          return `- Extract data: ${action.data.description}`;
        case 'verify':
          return `- Verify: ${action.data.condition}`;
        case 'custom':
          return `- ${action.data.instruction}`;
        default:
          return '';
      }
    }).join('\n');

    const successPrompt = `
Success criteria:
- ${task.successCriteria.description || `Look for: ${task.successCriteria.value}`}

Important:
- Use only visual recognition, no DOM selectors
- Click using coordinates based on what you see
- Wait for page loads and handle popups
- Describe what you see before each action`;

    return `${basePrompt}\n${actionPrompts}\n${successPrompt}`;
  }

  private checkSuccess(text: string, criteria: SuccessCriteria): boolean {
    const values = Array.isArray(criteria.value) ? criteria.value : [criteria.value];
    
    switch (criteria.type) {
      case 'text':
        return values.some(v => text.toLowerCase().includes(v.toLowerCase()));
      case 'url':
        // Would need to check current URL
        return false;
      default:
        return false;
    }
  }

  private async executeAction(call: any): Promise<any> {
    if (!this.computer) {
      return { ok: false, error: 'Browser not initialized' };
    }

    const { dispatchComputerCall } = require('../computerTool');
    return dispatchComputerCall(this.computer, call);
  }

  private getComputerTools(): any[] {
    return [
      {
        type: 'computer_20250124',
        name: 'computer',
        display_width_px: this.config.displayWidth,
        display_height_px: this.config.displayHeight,
        display_number: 1,
      },
    ];
  }

  async executePresetTask(preset: string, customData?: any): Promise<TaskResult> {
    const presets: { [key: string]: TaskConfig } = {
      'test-login': {
        name: 'Test Login',
        description: 'Test login functionality',
        url: customData?.url || process.env.TARGET_URL!,
        actions: [
          {
            type: 'login',
            data: {
              email: customData?.email || process.env.TEST_EMAIL,
              password: customData?.password || process.env.TEST_PASSWORD,
            },
          },
        ],
        successCriteria: {
          type: 'text',
          value: ['dashboard', 'welcome', 'profile', '환영합니다'],
          description: 'Successfully logged in',
        },
      },
      'test-signup': {
        name: 'Test Signup',
        description: 'Test signup functionality',
        url: customData?.url || process.env.TARGET_URL!,
        actions: [
          {
            type: 'signup',
            data: {
              email: customData?.email || `test${Date.now()}@example.com`,
              password: customData?.password || 'TestPass123!',
            },
          },
        ],
        successCriteria: {
          type: 'text',
          value: ['welcome', 'verify', 'confirm', '환영합니다', '가입완료'],
          description: 'Successfully signed up',
        },
      },
      'extract-data': {
        name: 'Extract Data',
        description: 'Extract specific data from webpage',
        url: customData?.url || process.env.TARGET_URL!,
        actions: [
          {
            type: 'extract',
            data: {
              description: customData?.description || 'Extract all product prices and names',
            },
          },
        ],
        successCriteria: {
          type: 'custom',
          value: 'data_extracted',
          description: 'Data extraction complete',
        },
      },
    };

    const taskConfig = presets[preset];
    if (!taskConfig) {
      throw new Error(`Unknown preset: ${preset}`);
    }

    return this.executeTask(taskConfig);
  }
}
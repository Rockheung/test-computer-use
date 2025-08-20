import puppeteer, { Browser, Page } from 'puppeteer';

export interface ComputerOptions {
  width: number;
  height: number;
  headless?: boolean;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  data?: any;
}

export class Computer {
  private browser: Browser | null = null;
  private page: Page | null = null;
  private width: number;
  private height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  static async launch(opts: ComputerOptions): Promise<Computer> {
    const computer = new Computer(opts.width, opts.height);
    
    computer.browser = await puppeteer.launch({
      headless: opts.headless ?? false,
      defaultViewport: {
        width: opts.width,
        height: opts.height,
        deviceScaleFactor: 1,
      },
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
        `--window-size=${opts.width},${opts.height}`,
        '--force-device-scale-factor=1',
      ],
    });

    computer.page = await computer.browser.newPage();
    
    await computer.page.setViewport({
      width: opts.width,
      height: opts.height,
      deviceScaleFactor: 1,
    });

    await computer.page.evaluateOnNewDocument(() => {
      const nav = (global as any).navigator || {};
      Object.defineProperty(nav, 'webdriver', {
        get: () => undefined,
      });
    });

    return computer;
  }

  async openBrowser(url: string): Promise<ActionResult> {
    if (!this.page) {
      return { ok: false, error: 'Browser not initialized' };
    }

    try {
      await this.page.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  async screenshot(): Promise<Buffer> {
    if (!this.page) {
      throw new Error('Browser not initialized');
    }

    return await this.page.screenshot({
      type: 'png',
      fullPage: false,
    }) as Buffer;
  }

  async click(x: number, y: number): Promise<ActionResult> {
    if (!this.page) {
      return { ok: false, error: 'Browser not initialized' };
    }

    try {
      console.log(`🖱️  Moving mouse to (${x}, ${y}) and clicking...`);
      await this.page.mouse.move(x, y);
      await this.delay(100);
      await this.page.mouse.click(x, y, { delay: 50 });
      await this.delay(100);
      console.log(`✅ Click completed at (${x}, ${y})`);
      return { ok: true };
    } catch (error) {
      console.error(`❌ Click failed at (${x}, ${y}):`, error);
      return { ok: false, error: (error as Error).message };
    }
  }

  async doubleClick(x: number, y: number): Promise<ActionResult> {
    if (!this.page) {
      return { ok: false, error: 'Browser not initialized' };
    }

    try {
      await this.page.mouse.click(x, y, { clickCount: 2, delay: 50 });
      await this.delay(100);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  async rightClick(x: number, y: number): Promise<ActionResult> {
    if (!this.page) {
      return { ok: false, error: 'Browser not initialized' };
    }

    try {
      await this.page.mouse.click(x, y, { button: 'right', delay: 50 });
      await this.delay(100);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  async move(x: number, y: number): Promise<ActionResult> {
    if (!this.page) {
      return { ok: false, error: 'Browser not initialized' };
    }

    try {
      await this.page.mouse.move(x, y);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  async drag(startX: number, startY: number, endX: number, endY: number): Promise<ActionResult> {
    if (!this.page) {
      return { ok: false, error: 'Browser not initialized' };
    }

    try {
      await this.page.mouse.move(startX, startY);
      await this.page.mouse.down();
      await this.delay(100);
      await this.page.mouse.move(endX, endY);
      await this.delay(100);
      await this.page.mouse.up();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  async scroll(direction: 'up' | 'down', amount: number = 3): Promise<ActionResult> {
    if (!this.page) {
      return { ok: false, error: 'Browser not initialized' };
    }

    try {
      const deltaY = direction === 'down' ? amount * 100 : -amount * 100;
      await this.page.mouse.wheel({ deltaX: 0, deltaY });
      await this.delay(300);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  async type(text: string, opts?: { secure?: boolean }): Promise<ActionResult> {
    if (!this.page) {
      return { ok: false, error: 'Browser not initialized' };
    }

    try {
      const delay = opts?.secure ? 50 : 30;
      await this.page.keyboard.type(text, { delay });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  async key(key: string, modifiers?: string[]): Promise<ActionResult> {
    if (!this.page) {
      return { ok: false, error: 'Browser not initialized' };
    }

    try {
      if (modifiers && modifiers.length > 0) {
        for (const modifier of modifiers) {
          await this.page.keyboard.down(modifier as any);
        }
      }

      await this.page.keyboard.press(key as any);

      if (modifiers && modifiers.length > 0) {
        for (const modifier of modifiers.reverse()) {
          await this.page.keyboard.up(modifier as any);
        }
      }

      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  async waitForLoad(timeout: number = 5000): Promise<ActionResult> {
    if (!this.page) {
      return { ok: false, error: 'Browser not initialized' };
    }

    try {
      await this.page.waitForNavigation({ waitUntil: 'networkidle0', timeout });
      return { ok: true };
    } catch (error) {
      return { ok: true };
    }
  }

  async getUrl(): Promise<string> {
    if (!this.page) {
      throw new Error('Browser not initialized');
    }
    return this.page.url();
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.page = null;
    }
  }

  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export async function dispatchComputerCall(computer: Computer, call: any): Promise<ActionResult> {
  // For computer_20250124, the input structure is different
  const input = call.input;
  
  if (!input) {
    return { ok: false, error: 'No input provided' };
  }

  // Handle different action types based on the API format
  const action = input.action || input.type;
  const coordinate = input.coordinate || (input.x !== undefined && input.y !== undefined ? [input.x, input.y] : null);

  switch (action) {
    case 'screenshot':
      return { ok: true };
    
    case 'left_click':
    case 'click':
      if (!coordinate || coordinate.length !== 2) {
        return { ok: false, error: 'Invalid coordinates' };
      }
      return computer.click(coordinate[0], coordinate[1]);
    
    case 'double_click':
      if (!coordinate || coordinate.length !== 2) {
        return { ok: false, error: 'Invalid coordinates' };
      }
      return computer.doubleClick(coordinate[0], coordinate[1]);
    
    case 'right_click':
      if (!coordinate || coordinate.length !== 2) {
        return { ok: false, error: 'Invalid coordinates' };
      }
      return computer.rightClick(coordinate[0], coordinate[1]);
    
    case 'scroll':
      const direction = call.input?.direction || 'down';
      const amount = call.input?.coordinate?.[0] || 3;
      return computer.scroll(direction, amount);
    
    case 'type':
      const text = call.input?.text;
      if (!text) {
        return { ok: false, error: 'No text to type' };
      }
      return computer.type(text);
    
    case 'key':
      const key = call.input?.text;
      if (!key) {
        return { ok: false, error: 'No key specified' };
      }
      const modifiers = call.input?.modifiers || [];
      return computer.key(key, modifiers);
    
    case 'mouse_move':
      if (!coordinate || coordinate.length !== 2) {
        return { ok: false, error: 'Invalid coordinates' };
      }
      return computer.move(coordinate[0], coordinate[1]);
    
    case 'drag':
      const startCoord = call.input?.coordinate;
      const endCoord = call.input?.endCoordinate;
      if (!startCoord || !endCoord || startCoord.length !== 2 || endCoord.length !== 2) {
        return { ok: false, error: 'Invalid drag coordinates' };
      }
      return computer.drag(startCoord[0], startCoord[1], endCoord[0], endCoord[1]);
    
    case 'wait':
      const seconds = call.input?.coordinate?.[0] || 1;
      await new Promise(resolve => setTimeout(resolve, seconds * 1000));
      return { ok: true };
    
    default:
      return { ok: false, error: `Unsupported action: ${action}` };
  }
}
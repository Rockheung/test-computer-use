export interface PolicyConfig {
  allowedHosts: string[];
  maxSteps: number;
  maxSessionDuration: number;
  forbiddenActions: string[];
  sensitivePatterns: RegExp[];
}

export class Policy {
  private config: PolicyConfig;
  private startTime: number;
  private stepCount: number;

  constructor(config: Partial<PolicyConfig> = {}) {
    this.config = {
      allowedHosts: config.allowedHosts || [],
      maxSteps: config.maxSteps || 60,
      maxSessionDuration: config.maxSessionDuration || 30 * 60 * 1000,
      forbiddenActions: config.forbiddenActions || [
        'download',
        'upload',
        'file_access',
        'clipboard_write',
        'system_command',
      ],
      sensitivePatterns: config.sensitivePatterns || [
        /credit\s*card/i,
        /ssn|social\s*security/i,
        /cvv|cvc/i,
        /bank\s*account/i,
        /routing\s*number/i,
      ],
    };
    this.startTime = Date.now();
    this.stepCount = 0;
  }

  assertAllowed(call: any, currentUrl?: string): void {
    this.stepCount++;

    if (this.stepCount > this.config.maxSteps) {
      throw new Error(`Maximum steps (${this.config.maxSteps}) exceeded`);
    }

    const elapsed = Date.now() - this.startTime;
    if (elapsed > this.config.maxSessionDuration) {
      throw new Error(`Session timeout (${this.config.maxSessionDuration / 1000}s) exceeded`);
    }

    const action = call.input?.action || call.name;
    if (this.config.forbiddenActions.includes(action)) {
      throw new Error(`Forbidden action: ${action}`);
    }

    if (currentUrl && this.config.allowedHosts.length > 0) {
      const url = new URL(currentUrl);
      const isAllowed = this.config.allowedHosts.some(host => 
        url.hostname === host || url.hostname.endsWith(`.${host}`)
      );
      
      if (!isAllowed) {
        throw new Error(`Domain not allowed: ${url.hostname}. Allowed: ${this.config.allowedHosts.join(', ')}`);
      }
    }

    if (call.input?.text) {
      this.checkSensitiveData(call.input.text);
    }
  }

  checkSensitiveData(text: string): void {
    for (const pattern of this.config.sensitivePatterns) {
      if (pattern.test(text)) {
        throw new Error('Sensitive data detected in input');
      }
    }

    const creditCardPattern = /\b(?:\d{4}[\s-]?){3}\d{4}\b/;
    if (creditCardPattern.test(text.replace(/[\s-]/g, ''))) {
      throw new Error('Credit card number pattern detected');
    }

    const ssnPattern = /\b\d{3}-?\d{2}-?\d{4}\b/;
    if (ssnPattern.test(text)) {
      throw new Error('SSN pattern detected');
    }
  }

  isUrlAllowed(url: string): boolean {
    if (this.config.allowedHosts.length === 0) {
      return true;
    }

    try {
      const parsedUrl = new URL(url);
      return this.config.allowedHosts.some(host => 
        parsedUrl.hostname === host || parsedUrl.hostname.endsWith(`.${host}`)
      );
    } catch {
      return false;
    }
  }

  getStats() {
    return {
      stepCount: this.stepCount,
      maxSteps: this.config.maxSteps,
      elapsedTime: Date.now() - this.startTime,
      maxDuration: this.config.maxSessionDuration,
    };
  }

  reset() {
    this.startTime = Date.now();
    this.stepCount = 0;
  }
}

export const POLICY = new Policy();
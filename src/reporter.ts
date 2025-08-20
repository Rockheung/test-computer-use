import fs from 'fs/promises';
import path from 'path';
import winston from 'winston';
import sharp from 'sharp';

export interface SessionArtifacts {
  sessionId: string;
  basePath: string;
  screenshotsPath: string;
  logsPath: string;
  logger: winston.Logger;
}

export class Reporter {
  private artifacts: SessionArtifacts;
  private stepCounter: number = 0;

  constructor(sessionId?: string) {
    const id = sessionId || `session-${Date.now()}`;
    const basePath = path.join(process.cwd(), 'artifacts', id);
    
    this.artifacts = {
      sessionId: id,
      basePath,
      screenshotsPath: path.join(basePath, 'screenshots'),
      logsPath: path.join(basePath, 'logs'),
      logger: this.createLogger(path.join(basePath, 'logs', 'session.log')),
    };

    this.initializePaths();
  }

  private async initializePaths() {
    await fs.mkdir(this.artifacts.basePath, { recursive: true });
    await fs.mkdir(this.artifacts.screenshotsPath, { recursive: true });
    await fs.mkdir(this.artifacts.logsPath, { recursive: true });
  }

  private createLogger(logPath: string): winston.Logger {
    return winston.createLogger({
      level: 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
      ),
      transports: [
        new winston.transports.File({ filename: logPath }),
        new winston.transports.Console({
          format: winston.format.combine(
            winston.format.colorize(),
            winston.format.simple()
          ),
        }),
      ],
    });
  }

  async saveScreenshot(screenshot: Buffer, label?: string): Promise<string> {
    this.stepCounter++;
    const filename = `step-${String(this.stepCounter).padStart(3, '0')}${label ? `-${label}` : ''}.png`;
    const filepath = path.join(this.artifacts.screenshotsPath, filename);
    
    await sharp(screenshot)
      .resize(1280, 800, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toFile(filepath);
    
    this.artifacts.logger.info(`Screenshot saved: ${filename}`);
    return filepath;
  }

  async saveArtifact(
    step: number,
    screenshot: Buffer,
    action: any,
    result: any,
    claudeResponse?: string
  ): Promise<void> {
    const stepId = String(step).padStart(3, '0');
    
    await this.saveScreenshot(screenshot, `after`);
    
    const artifactData = {
      step,
      timestamp: new Date().toISOString(),
      action,
      result,
      claudeResponse,
    };
    
    const artifactPath = path.join(
      this.artifacts.logsPath,
      `step-${stepId}.json`
    );
    
    await fs.writeFile(
      artifactPath,
      JSON.stringify(artifactData, null, 2)
    );
    
    this.artifacts.logger.info(`Step ${step} completed`, {
      action: action?.action || 'unknown',
      success: result?.ok || false,
    });
  }

  logInfo(message: string, meta?: any) {
    this.artifacts.logger.info(message, meta);
  }

  logError(message: string, error?: any) {
    this.artifacts.logger.error(message, error);
  }

  logStep(step: number, action: string, details?: any) {
    this.artifacts.logger.info(`Step ${step}: ${action}`, details);
  }

  async generateReport(
    success: boolean,
    totalSteps: number,
    duration: number,
    finalScreenshot?: Buffer,
    evidence?: string[]
  ): Promise<void> {
    if (finalScreenshot) {
      await this.saveScreenshot(finalScreenshot, 'final');
    }

    const report = {
      sessionId: this.artifacts.sessionId,
      success,
      totalSteps,
      duration: `${(duration / 1000).toFixed(2)}s`,
      timestamp: new Date().toISOString(),
      evidence: evidence || [],
      artifactsPath: this.artifacts.basePath,
    };

    const reportPath = path.join(this.artifacts.basePath, 'report.json');
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2));

    const summaryPath = path.join(this.artifacts.basePath, 'summary.md');
    const summary = `# Test Session Report

**Session ID:** ${report.sessionId}  
**Status:** ${success ? '✅ Success' : '❌ Failed'}  
**Total Steps:** ${totalSteps}  
**Duration:** ${report.duration}  
**Timestamp:** ${report.timestamp}  

## Evidence
${evidence ? evidence.map(e => `- ${e}`).join('\n') : 'No evidence recorded'}

## Artifacts
- Screenshots: ${this.artifacts.screenshotsPath}
- Logs: ${this.artifacts.logsPath}
`;

    await fs.writeFile(summaryPath, summary);
    
    this.artifacts.logger.info('Test session completed', report);
    
    console.log('\n' + '='.repeat(50));
    console.log(`Test Session Report`);
    console.log('='.repeat(50));
    console.log(`Status: ${success ? '✅ Success' : '❌ Failed'}`);
    console.log(`Duration: ${report.duration}`);
    console.log(`Steps: ${totalSteps}`);
    console.log(`Artifacts: ${this.artifacts.basePath}`);
    console.log('='.repeat(50) + '\n');
  }

  getSessionPath(): string {
    return this.artifacts.basePath;
  }
}

export async function saveArtifact(
  step: number,
  screenshot: Buffer,
  result: any,
  reporter?: Reporter
): Promise<void> {
  if (!reporter) {
    return;
  }
  
  await reporter.saveArtifact(step, screenshot, null, result);
}
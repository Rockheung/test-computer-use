#!/usr/bin/env node

import { Command } from 'commander';
import * as dotenv from 'dotenv';
import { TaskManager } from './tasks/TaskManager';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

dotenv.config();

const program = new Command();

program
  .name('web-automation')
  .description('Visual web automation using Claude Computer Use API')
  .version('1.0.0');

// Test command
program
  .command('test <type>')
  .description('Run predefined test scenarios (login, signup, extract)')
  .option('-u, --url <url>', 'Target URL')
  .option('-e, --email <email>', 'Email for authentication')
  .option('-p, --password <password>', 'Password for authentication')
  .option('--headless', 'Run in headless mode')
  .action(async (type, options) => {
    await runTask(type, options);
  });

// Custom task command
program
  .command('run <config>')
  .description('Run custom task from JSON config file')
  .option('--headless', 'Run in headless mode')
  .action(async (configPath, options) => {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    await runCustomTask(config, options);
  });

// Interactive mode
program
  .command('interactive')
  .description('Run in interactive mode with real-time instructions')
  .option('-u, --url <url>', 'Starting URL', 'https://example.com')
  .option('--headless', 'Run in headless mode')
  .action(async (options) => {
    await runInteractive(options);
  });

// Monitor command
program
  .command('monitor <url>')
  .description('Monitor a website for changes')
  .option('-i, --interval <minutes>', 'Check interval in minutes', '60')
  .option('-c, --criteria <text>', 'Text to watch for')
  .action(async (url, options) => {
    await runMonitor(url, options);
  });

// Batch command
program
  .command('batch <file>')
  .description('Run multiple tasks from a batch file')
  .option('--parallel <n>', 'Number of parallel executions', '1')
  .action(async (file, options) => {
    await runBatch(file, options);
  });

async function runTask(type: string, options: any) {
  console.log(`\n🤖 Web Automation CLI - ${type} test\n`);

  const manager = createTaskManager(options.headless);
  
  try {
    const result = await manager.executePresetTask(`test-${type}`, {
      url: options.url,
      email: options.email,
      password: options.password,
    });

    displayResults(result);
  } catch (error) {
    console.error('❌ Task failed:', error);
    process.exit(1);
  }
}

async function runCustomTask(config: any, options: any) {
  console.log(`\n🤖 Running custom task: ${config.name}\n`);

  const manager = createTaskManager(options.headless);
  
  try {
    const result = await manager.executeTask(config);
    displayResults(result);
  } catch (error) {
    console.error('❌ Task failed:', error);
    process.exit(1);
  }
}

async function runInteractive(options: any) {
  console.log('\n🤖 Interactive Web Automation Mode\n');
  console.log('Type your instructions and press Enter. Type "exit" to quit.\n');

  const manager = createTaskManager(options.headless);
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const askForInstruction = () => {
    rl.question('\n> What should I do next? ', async (instruction) => {
      if (instruction.toLowerCase() === 'exit') {
        console.log('👋 Goodbye!');
        rl.close();
        process.exit(0);
      }

      const task = {
        name: 'Interactive Task',
        description: instruction,
        url: options.url,
        actions: [
          {
            type: 'custom' as const,
            data: { instruction },
          },
        ],
        successCriteria: {
          type: 'custom' as const,
          value: 'task_complete',
          description: 'Task completed as instructed',
        },
      };

      try {
        const result = await manager.executeTask(task);
        displayResults(result);
      } catch (error) {
        console.error('❌ Action failed:', error);
      }

      askForInstruction();
    });
  };

  askForInstruction();
}

async function runMonitor(url: string, options: any) {
  console.log(`\n🔍 Monitoring ${url} every ${options.interval} minutes\n`);

  const checkWebsite = async () => {
    const manager = createTaskManager(true);
    
    const task = {
      name: 'Monitor Website',
      description: `Check if "${options.criteria || 'page loads'}" on the website`,
      url,
      actions: [
        {
          type: 'verify' as const,
          data: {
            condition: options.criteria || 'Page loads successfully',
          },
        },
      ],
      successCriteria: {
        type: 'text' as const,
        value: options.criteria ? [options.criteria] : ['html', 'body'],
        description: 'Monitoring criteria met',
      },
    };

    try {
      const result = await manager.executeTask(task);
      
      const timestamp = new Date().toISOString();
      console.log(`[${timestamp}] Check complete - Success: ${result.success}`);
      
      if (!result.success && options.criteria) {
        console.log(`⚠️  Alert: "${options.criteria}" not found!`);
      }
    } catch (error) {
      console.error('❌ Monitor check failed:', error);
    }
  };

  // Initial check
  await checkWebsite();

  // Schedule periodic checks
  setInterval(checkWebsite, parseInt(options.interval) * 60 * 1000);
  
  console.log('📡 Monitoring active. Press Ctrl+C to stop.\n');
}

async function runBatch(file: string, options: any) {
  console.log(`\n📦 Running batch tasks from ${file}\n`);

  const batchConfig = JSON.parse(fs.readFileSync(file, 'utf-8'));
  const tasks = batchConfig.tasks || [];
  const parallel = parseInt(options.parallel) || 1;

  const results = [];
  
  for (let i = 0; i < tasks.length; i += parallel) {
    const batch = tasks.slice(i, i + parallel);
    
    const batchPromises = batch.map(async (task: any) => {
      const manager = createTaskManager(true);
      console.log(`🚀 Starting: ${task.name}`);
      
      try {
        const result = await manager.executeTask(task);
        console.log(`✅ Completed: ${task.name}`);
        return { task: task.name, ...result };
      } catch (error) {
        console.error(`❌ Failed: ${task.name}`, error);
        return { task: task.name, success: false, error: (error as Error).message };
      }
    });

    const batchResults = await Promise.all(batchPromises);
    results.push(...batchResults);
  }

  // Display summary
  console.log('\n📊 Batch Execution Summary:\n');
  results.forEach(r => {
    const status = r.success ? '✅' : '❌';
    console.log(`${status} ${r.task}: ${r.success ? 'Success' : r.error}`);
  });

  const successCount = results.filter(r => r.success).length;
  console.log(`\nTotal: ${successCount}/${results.length} tasks succeeded`);
}

function createTaskManager(headless: boolean = false): TaskManager {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error('❌ ANTHROPIC_API_KEY not found in environment');
    process.exit(1);
  }

  return new TaskManager(
    apiKey,
    process.env.MODEL || 'claude-3-5-sonnet-20241022',
    {
      displayWidth: parseInt(process.env.DISPLAY_WIDTH || '1920'),
      displayHeight: parseInt(process.env.DISPLAY_HEIGHT || '1080'),
      headless,
      allowedHosts: process.env.ALLOWED_HOSTS?.split(',') || [],
    }
  );
}

function displayResults(result: any) {
  console.log('\n📊 Task Results:');
  console.log('─'.repeat(40));
  console.log(`Status: ${result.success ? '✅ Success' : '❌ Failed'}`);
  console.log(`Duration: ${(result.duration / 1000).toFixed(2)}s`);
  console.log(`Steps: ${result.steps}`);
  console.log(`Screenshots: ${result.screenshots.length} captured`);
  
  if (result.extractedData) {
    console.log('\n📝 Extracted Data:');
    console.log(JSON.stringify(result.extractedData, null, 2));
  }
  
  if (result.errors && result.errors.length > 0) {
    console.log('\n⚠️  Errors:');
    result.errors.forEach((e: string) => console.log(`  - ${e}`));
  }
  
  console.log('─'.repeat(40));
  console.log(`\n📁 Artifacts saved to: artifacts/`);
}

// Parse arguments
program.parse(process.argv);

// Show help if no command provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
# Web Automation System with Claude Computer Use API

A production-ready web automation system that uses Claude's Computer Use API to perform visual-based web interactions without DOM selectors.

## 🎯 Overview

The system uses Claude to:
- Navigate websites using only visual recognition
- Perform signup/login flows by "seeing" the screen
- Click, type, and scroll based on coordinates
- Verify success through visual evidence

**Key Principle**: No DOM/CSS selectors - only screenshot-based visual recognition and coordinate actions.

## 🏗️ Architecture

```
Claude API (Computer Use Beta)
    ↓
Agent Loop (Node.js/TypeScript)
    ↓
Puppeteer Browser Control
    ↓
Screenshot → Claude → Action → Result
    ↓
Artifacts (Screenshots, Logs, Reports)
```

## 📋 Prerequisites

- Node.js 18+ 
- Chrome/Chromium browser
- Anthropic API key with Computer Use beta access
- Target website for testing

## 🚀 Quick Start

1. **Clone and install:**
```bash
cd demo-computer-use
npm install
```

2. **Configure environment:**
```bash
cp .env.example .env
# Edit .env with your settings:
# - ANTHROPIC_API_KEY
# - TARGET_URL
# - TEST_EMAIL/PASSWORD
# - ALLOWED_HOSTS
```

3. **Run the test:**
```bash
# Using npm
npm start

# Using shell script
./scripts/run.sh

# Development mode
npm run dev
```

## ⚙️ Configuration

### Required Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `ANTHROPIC_API_KEY` | Your Anthropic API key | `sk-ant-...` |
| `TARGET_URL` | Website to test | `https://example.com` |
| `TEST_EMAIL` | Test account email | `test@example.com` |
| `TEST_PASSWORD` | Test account password | `SecurePass123!` |

### Optional Settings

| Variable | Description | Default |
|----------|-------------|---------|
| `MODEL` | Claude model to use | `claude-3-5-sonnet-20250124` |
| `DISPLAY_WIDTH` | Browser width | `1280` |
| `DISPLAY_HEIGHT` | Browser height | `800` |
| `HEADLESS` | Run browser headless | `false` |
| `ALLOWED_HOSTS` | Comma-separated allowed domains | `""` |
| `MAX_STEPS` | Maximum action steps | `60` |

## 🛡️ Safety Features

- **Domain Whitelisting**: Restricts navigation to allowed hosts
- **Sensitive Data Detection**: Blocks credit cards, SSNs, etc.
- **Action Limits**: Maximum steps and session timeout
- **Forbidden Actions**: No downloads, uploads, or system access
- **Audit Logging**: All actions recorded with screenshots

## 📁 Project Structure

```
demo-computer-use/
├── src/
│   ├── index.ts           # Main agent loop
│   ├── claudeClient.ts    # Claude API wrapper
│   ├── computerTool.ts    # Browser automation
│   ├── policy.ts          # Safety guardrails
│   └── reporter.ts        # Logging & artifacts
├── artifacts/             # Test outputs
│   └── session-*/
│       ├── screenshots/   # Step-by-step images
│       ├── logs/          # Action logs
│       └── report.json    # Final report
├── scripts/
│   └── run.sh            # Execution script
└── .env                  # Configuration
```

## 🔄 How It Works

1. **Initialize**: Launch browser at target URL
2. **Loop**:
   - Claude analyzes screenshot
   - Decides next action (click, type, scroll)
   - Execute action via Puppeteer
   - Capture result screenshot
   - Feed back to Claude
3. **Verify**: Check visual success criteria
4. **Report**: Generate artifacts and summary

## 📊 Output Artifacts

After each run, find results in `artifacts/session-{timestamp}/`:

- **Screenshots**: Step-by-step visual record
- **Logs**: Detailed action history
- **Report**: Success/failure summary with evidence
- **Summary**: Markdown overview of the session

## 🧪 Test Scenarios

The system handles:
- Login/signup forms
- Cookie consent popups  
- Loading spinners
- Form validation errors
- Multi-step flows
- Responsive layouts

## ⚠️ Limitations

- Requires consistent viewport (1280x800 recommended)
- No mobile/responsive testing
- Limited to visual elements (no audio/video)
- Coordinate-based actions require stable layouts
- API costs can accumulate with many screenshots

## 🔧 Troubleshooting

### Browser doesn't launch
- Check Chrome/Chromium installation
- Try `HEADLESS=true` for server environments
- Verify display settings match your screen

### Actions miss targets
- Ensure 100% zoom in browser
- Check viewport settings match config
- Verify no CSS transforms on target site

### API errors
- Confirm API key has Computer Use beta access
- Check rate limits and quotas
- Verify correct model and beta headers

## 📈 Extending the Demo

Ideas for enhancement:
- Multi-browser testing (Firefox, Safari)
- Parallel test execution
- Visual regression testing
- Accessibility verification
- Performance metrics collection
- CI/CD integration

## 🔒 Security Notes

- Never use on production systems with real data
- Always run in isolated environments
- Review all generated actions before execution
- Monitor API usage and costs
- Rotate test credentials regularly

## 📚 References

- [Claude Computer Use Documentation](https://docs.anthropic.com/en/docs/build-with-claude/computer-use)
- [Anthropic API Reference](https://docs.anthropic.com/en/api)
- [Puppeteer Documentation](https://pptr.dev)

## 📝 License

MIT - See LICENSE file for details

---

**Note**: This is a demonstration project. For production use, implement additional security measures and error handling.
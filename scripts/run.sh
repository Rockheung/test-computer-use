#!/bin/bash

# Web UI Testing with Claude Computer Use API
# Usage: ./scripts/run.sh [options]

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 Claude Computer Use - Web UI Testing Demo${NC}"
echo "================================================"

# Check if .env exists
if [ ! -f .env ]; then
    if [ -f .env.example ]; then
        echo -e "${YELLOW}⚠️  .env file not found. Creating from .env.example...${NC}"
        cp .env.example .env
        echo -e "${RED}❌ Please edit .env file with your API key and settings${NC}"
        exit 1
    else
        echo -e "${RED}❌ .env file not found${NC}"
        exit 1
    fi
fi

# Load environment variables
export $(cat .env | grep -v '^#' | xargs)

# Check API key
if [ -z "$ANTHROPIC_API_KEY" ] || [ "$ANTHROPIC_API_KEY" = "your_api_key_here" ]; then
    echo -e "${RED}❌ Please set ANTHROPIC_API_KEY in .env file${NC}"
    exit 1
fi

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}📦 Installing dependencies...${NC}"
    npm install
fi

# Build TypeScript
echo -e "${YELLOW}🔨 Building TypeScript...${NC}"
npm run build

# Create artifacts directory
mkdir -p artifacts

# Run the test
echo -e "${GREEN}🤖 Starting automated test...${NC}"
echo "Target URL: $TARGET_URL"
echo "Test Email: $TEST_EMAIL"
echo "Display: ${DISPLAY_WIDTH}x${DISPLAY_HEIGHT}"
echo "================================================"

# Execute main program
node dist/index.js

echo -e "${GREEN}✅ Test completed. Check artifacts/ for results${NC}"
# 🗣️ WhoSaidWhat

**Find the needle in the Hive haystack** - A powerful search tool for exploring Hive blockchain conversations.

## Features

### 💬 Conversation Search
- **Two-User Conversations**: View chat-like conversations between any two Hive users
- **Date Filtering**: Filter conversations by date range
- **Chat Interface**: Messages displayed in a familiar, intuitive chat UI
- **Context Links**: Each message links to the original post and parent comment
- **Pagination**: Load more messages to explore deeper conversation history

### 🔍 "Who Told Me?" Search
- **Keyword Search**: Find replies to you containing specific keywords or phrases
- **Discover Recommendations**: Find out who recommended tools, projects, or topics to you
- **Highlight Matches**: Keywords are highlighted in search results for easy scanning

## Technology Stack

- **Backend**: Node.js with Express and TypeScript
- **Database**: [HafSQL](https://hafsql-sql.mahdiyari.info) PostgreSQL for fast historical data access
- **Frontend**: Vanilla HTML/CSS/JavaScript

## Getting Started

### Prerequisites

- Node.js 18+ installed
- npm or yarn

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/menobass/whosaidwhat.git
   cd whosaidwhat
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure environment (optional):
   ```bash
   cp .env.example .env
   # Edit .env to change PORT if needed (default: 3000)
   ```

4. Build the TypeScript:
   ```bash
   npm run build
   ```

5. Start the server:
   ```bash
   npm start
   ```

6. Open your browser to `http://localhost:3000`

### Production Deployment (VPS)

For production on a VPS with PM2:

```bash
# Install PM2 globally
npm install -g pm2

# Build and start
npm run build
pm2 start dist/server.js --name whosaidwhat

# Auto-start on reboot
pm2 startup
pm2 save
```

### Development

For development with hot reload:
```bash
npm run dev
```

## Usage

### Conversation Search
1. Enter two Hive usernames (e.g., "meno" and "tibfox")
2. Optionally set a date range
3. Click "Search Conversation"
4. View the conversation displayed as a chat
5. Click "Load Older Messages" to see more history

### Who Told Me?
1. Switch to the "Who Told Me?" tab
2. Enter your Hive username
3. Enter keywords to search for (e.g., "PopOS", "try Linux")
4. Click "Search Replies"
5. See all replies to you containing those keywords

## API Endpoints

### GET /api/conversation

Fetch conversation between two users.

**Query Parameters:**
- `user1` (required): First Hive username
- `user2` (required): Second Hive username
- `startDate` (optional): Filter messages from this date
- `endDate` (optional): Filter messages until this date
- `limit` (optional): Maximum number of messages (default: 100)
- `offset` (optional): Pagination offset (default: 0)

### GET /api/who-told-me

Search replies to a user containing specific keywords.

**Query Parameters:**
- `username` (required): Hive username to search replies to
- `keyword` (required): Keywords or phrase to search for
- `startDate` (optional): Filter messages from this date
- `endDate` (optional): Filter messages until this date
- `limit` (optional): Maximum number of results (default: 50)

## Data Source

This application uses [HafSQL](https://hafsql-sql.mahdiyari.info), a public PostgreSQL database that mirrors the Hive blockchain. This provides:
- Fast queries on historical data
- Access to the full comment history
- No API rate limits for typical usage

## Author

Made with ❤️ by [@meno](https://peakd.com/@meno)

If you appreciate this tool, please consider voting for [@snapie](https://peakd.com/me/witnesses) as a Hive Witness.

## License

MIT

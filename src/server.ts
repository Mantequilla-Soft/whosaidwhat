import express from 'express';
import cors from 'cors';
import path from 'path';
import dotenv from 'dotenv';
import { HiveService } from './services/hiveService';

// Load environment variables from .env file
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

const hiveService = new HiveService();

// API endpoint to get conversation between two users
app.get('/api/conversation', async (req, res) => {
  try {
    const { user1, user2, startDate, endDate, limit, page } = req.query;

    if (!user1 || !user2) {
      return res.status(400).json({ error: 'Both user1 and user2 are required' });
    }

    const result = await hiveService.getConversation(
      user1 as string,
      user2 as string,
      startDate as string | undefined,
      endDate as string | undefined,
      parseInt(limit as string) || 100,
      parseInt(page as string) || 1
    );

    res.json({ 
      comments: result.messages, 
      count: result.messages.length,
      hasMore: result.hasMore,
      totalFetched: result.totalFetched
    });
  } catch (error) {
    console.error('Error fetching conversation:', error);
    res.status(500).json({ error: 'Failed to fetch conversation' });
  }
});

// API endpoint to search "Who told me?" - find replies containing keywords
app.get('/api/who-told-me', async (req, res) => {
  try {
    const { username, keyword, startDate, endDate, limit, page } = req.query;

    if (!username) {
      return res.status(400).json({ error: 'Username is required' });
    }

    if (!keyword) {
      return res.status(400).json({ error: 'Keyword/phrase is required' });
    }

    const result = await hiveService.searchRepliesToUser(
      username as string,
      keyword as string,
      startDate as string | undefined,
      endDate as string | undefined,
      parseInt(limit as string) || 50,
      parseInt(page as string) || 1
    );

    res.json({ 
      comments: result.messages, 
      count: result.messages.length,
      hasMore: result.hasMore,
      totalFetched: result.totalFetched,
      keyword: result.keyword
    });
  } catch (error) {
    console.error('Error searching replies:', error);
    res.status(500).json({ error: 'Failed to search replies' });
  }
});

// Serve the frontend
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Only listen when not in Vercel serverless environment
if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`🐝 WhoSaidWhat server running at http://localhost:${PORT}`);
  });
}

// Export for Vercel
export default app;

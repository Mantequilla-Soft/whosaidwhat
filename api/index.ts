import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Client } from 'pg';

// Create a new client for each request (serverless-friendly)
async function getClient(): Promise<Client> {
  const client = new Client({
    host: 'hafsql-sql.mahdiyari.info',
    port: 5432,
    database: 'haf_block_log',
    user: 'hafsql_public',
    password: '',
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
    query_timeout: 30000,
    statement_timeout: 30000,
  });
  await client.connect();
  return client;
}

interface Comment {
  author: string;
  permlink: string;
  parent_author: string;
  parent_permlink: string;
  title: string;
  body: string;
  created: string;
}

async function queryWithRetry(queryText: string, params: any[], maxRetries = 2): Promise<any> {
  let lastError: any;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const client = await getClient();
    try {
      const result = await client.query(queryText, params);
      await client.end();
      return result;
    } catch (error: any) {
      console.error(`Query attempt ${attempt} failed:`, error.message);
      lastError = error;
      try { await client.end(); } catch (e) {}
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 500 * attempt));
      }
    }
  }
  throw lastError;
}

async function getConversation(
  user1: string,
  user2: string,
  startDate?: string,
  endDate?: string,
  limit: number = 100,
  page: number = 1
) {
  const offset = (page - 1) * limit;
  const fetchLimit = limit + 1;

  let dateFilter = '';
  const params: any[] = [user1, user2, user2, user1, fetchLimit, offset];

  if (startDate) {
    dateFilter += ` AND c.created >= $${params.length + 1}`;
    params.push(startDate);
  }
  if (endDate) {
    dateFilter += ` AND c.created <= $${params.length + 1}`;
    params.push(endDate + ' 23:59:59');
  }

  const query = `
    (SELECT 
      c.author,
      c.permlink,
      c.parent_author,
      c.parent_permlink,
      c.title,
      c.body,
      c.created
    FROM hafsql.operation_comment_view c
    WHERE c.author = $1 AND c.parent_author = $2
    ${dateFilter})
    UNION ALL
    (SELECT 
      c.author,
      c.permlink,
      c.parent_author,
      c.parent_permlink,
      c.title,
      c.body,
      c.created
    FROM hafsql.operation_comment_view c
    WHERE c.author = $3 AND c.parent_author = $4
    ${dateFilter})
    ORDER BY created DESC
    LIMIT $5 OFFSET $6
  `;

  const result = await queryWithRetry(query, params);
  const hasMore = result.rows.length > limit;
  const messages = hasMore ? result.rows.slice(0, limit) : result.rows;

  return {
    messages,
    hasMore,
    totalFetched: messages.length
  };
}

async function searchRepliesToUser(
  username: string,
  keyword: string,
  startDate?: string,
  endDate?: string,
  limit: number = 50,
  page: number = 1
) {
  const offset = (page - 1) * limit;
  const fetchLimit = limit + 1;
  const searchPattern = `%${keyword}%`;

  let dateFilter = '';
  const params: any[] = [username, searchPattern, fetchLimit, offset];

  if (startDate) {
    dateFilter += ` AND c.created >= $${params.length + 1}`;
    params.push(startDate);
  }
  if (endDate) {
    dateFilter += ` AND c.created <= $${params.length + 1}`;
    params.push(endDate + ' 23:59:59');
  }

  const query = `
    SELECT 
      c.author,
      c.permlink,
      c.parent_author,
      c.parent_permlink,
      c.title,
      c.body,
      c.created
    FROM hafsql.operation_comment_view c
    WHERE c.parent_author = $1
      AND c.body ILIKE $2
      ${dateFilter}
    ORDER BY c.created DESC
    LIMIT $3 OFFSET $4
  `;

  const result = await queryWithRetry(query, params);
  const hasMore = result.rows.length > limit;
  const messages = hasMore ? result.rows.slice(0, limit) : result.rows;

  return {
    messages,
    hasMore,
    totalFetched: messages.length,
    keyword
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const url = new URL(req.url || '', `https://${req.headers.host}`);
  const pathname = url.pathname;

  try {
    // Route: /api/conversation
    if (pathname === '/api/conversation' || pathname === '/api/conversation/') {
      const { user1, user2, startDate, endDate, limit, page } = req.query;

      if (!user1 || !user2) {
        return res.status(400).json({ error: 'Both user1 and user2 are required' });
      }

      const result = await getConversation(
        user1 as string,
        user2 as string,
        startDate as string | undefined,
        endDate as string | undefined,
        parseInt(limit as string) || 100,
        parseInt(page as string) || 1
      );

      return res.json({
        comments: result.messages,
        count: result.messages.length,
        hasMore: result.hasMore,
        totalFetched: result.totalFetched
      });
    }

    // Route: /api/who-told-me
    if (pathname === '/api/who-told-me' || pathname === '/api/who-told-me/') {
      const { username, keyword, startDate, endDate, limit, page } = req.query;

      if (!username) {
        return res.status(400).json({ error: 'Username is required' });
      }

      if (!keyword) {
        return res.status(400).json({ error: 'Keyword/phrase is required' });
      }

      const result = await searchRepliesToUser(
        username as string,
        keyword as string,
        startDate as string | undefined,
        endDate as string | undefined,
        parseInt(limit as string) || 50,
        parseInt(page as string) || 1
      );

      return res.json({
        comments: result.messages,
        count: result.messages.length,
        hasMore: result.hasMore,
        totalFetched: result.totalFetched,
        keyword: result.keyword
      });
    }

    // Unknown API route
    return res.status(404).json({ error: 'Not found' });

  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

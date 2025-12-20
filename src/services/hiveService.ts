import { Pool } from 'pg';

export interface ChatMessage {
  id: number;
  author: string;
  body: string;
  created: string;
  permlink: string;
  parentAuthor: string;
  parentPermlink: string;
  depth: number;
  postUrl: string;
  rootAuthor: string;
  rootPermlink: string;
  rootTitle: string;
}

export interface ConversationResult {
  messages: ChatMessage[];
  hasMore: boolean;
  totalFetched: number;
  page: number;
}

export interface KeywordSearchResult {
  messages: ChatMessage[];
  hasMore: boolean;
  totalFetched: number;
  page: number;
  keyword: string;
}

export class HiveService {
  private pool!: Pool;
  private isConnected: boolean = false;

  constructor() {
    this.initPool();
  }

  private initPool() {
    // Connect to HafSQL public database
    this.pool = new Pool({
      host: 'hafsql-sql.mahdiyari.info',
      port: 5432,
      database: 'haf_block_log',
      user: 'hafsql_public',
      password: 'hafsql_public',
      ssl: false,
      // Connection pool settings
      max: 3,
      idleTimeoutMillis: 60000,
      connectionTimeoutMillis: 30000,
      // Retry settings
      allowExitOnIdle: false,
    });

    // Handle pool errors
    this.pool.on('error', (err) => {
      console.error('❌ Pool error:', err.message);
      this.isConnected = false;
    });

    // Test connection
    this.testConnection();
  }

  private async testConnection() {
    try {
      await this.pool.query('SELECT 1');
      console.log('✅ Connected to HafSQL database');
      this.isConnected = true;
    } catch (err: any) {
      console.error('❌ Failed to connect to HafSQL:', err.message);
      this.isConnected = false;
    }
  }

  /**
   * Execute a query with retry logic
   */
  private async queryWithRetry(query: string, params: any[], maxRetries: number = 2): Promise<any> {
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await this.pool.query(query, params);
        this.isConnected = true;
        return result;
      } catch (error: any) {
        lastError = error;
        console.error(`Query attempt ${attempt + 1} failed:`, error.message);
        
        // If it's a connection error, wait before retrying
        if (error.code === 'ETIMEDOUT' || error.code === 'ECONNREFUSED' || error.code === 'ENETUNREACH') {
          this.isConnected = false;
          if (attempt < maxRetries) {
            console.log(`Retrying in ${(attempt + 1) * 2} seconds...`);
            await new Promise(resolve => setTimeout(resolve, (attempt + 1) * 2000));
          }
        } else {
          // For non-connection errors, don't retry
          throw error;
        }
      }
    }
    
    throw lastError;
  }

  /**
   * Get conversation between two users using HafSQL
   * This queries the Hive blockchain directly via PostgreSQL
   */
  async getConversation(
    user1: string,
    user2: string,
    startDate?: string,
    endDate?: string,
    limit: number = 50,
    page: number = 1
  ): Promise<ConversationResult> {
    console.log(`Fetching conversation between ${user1} and ${user2}, page ${page}`);
    
    const offset = (page - 1) * limit;
    
    try {
      // Build the query to get comments where user1 replied to user2 OR user2 replied to user1
      // Using UNION ALL as recommended by HafSQL docs for better performance
      let query = `
        WITH conversation AS (
          SELECT 
            c.id,
            c.author,
            c.body,
            c.timestamp as created,
            c.permlink,
            c.parent_author,
            c.parent_permlink
          FROM hafsql.operation_comment_view c
          WHERE c.author = $1 AND c.parent_author = $2
          ${startDate ? `AND c.timestamp >= $5::timestamp` : ''}
          ${endDate ? `AND c.timestamp <= $${startDate ? '6' : '5'}::timestamp` : ''}
          
          UNION ALL
          
          SELECT 
            c.id,
            c.author,
            c.body,
            c.timestamp as created,
            c.permlink,
            c.parent_author,
            c.parent_permlink
          FROM hafsql.operation_comment_view c
          WHERE c.author = $2 AND c.parent_author = $1
          ${startDate ? `AND c.timestamp >= $5::timestamp` : ''}
          ${endDate ? `AND c.timestamp <= $${startDate ? '6' : '5'}::timestamp` : ''}
        )
        SELECT * FROM conversation
        ORDER BY created ASC
        LIMIT $3 OFFSET $4
      `;

      // Build params array
      const params: any[] = [user1, user2, limit + 1, offset]; // limit+1 to check if there's more
      if (startDate) params.push(startDate);
      if (endDate) params.push(endDate);

      const result = await this.queryWithRetry(query, params);
      
      // Check if there are more results
      const hasMore = result.rows.length > limit;
      const messages = result.rows.slice(0, limit).map((row: any) => this.rowToChatMessage(row));

      console.log(`Found ${messages.length} messages (hasMore: ${hasMore})`);

      return {
        messages,
        hasMore,
        totalFetched: messages.length,
        page
      };
    } catch (error: any) {
      console.error('Error fetching conversation from HafSQL:', error.message || error);
      throw new Error(`Database error: ${error.message || 'Connection failed'}. Please try again.`);
    }
  }

  /**
   * Get total count of messages in conversation (for stats)
   */
  async getConversationCount(
    user1: string,
    user2: string,
    startDate?: string,
    endDate?: string
  ): Promise<number> {
    try {
      let query = `
        SELECT COUNT(*) as total FROM (
          SELECT 1
          FROM hafsql.operation_comment_view c
          WHERE c.author = $1 AND c.parent_author = $2
          ${startDate ? `AND c.timestamp >= $3::timestamp` : ''}
          ${endDate ? `AND c.timestamp <= $${startDate ? '4' : '3'}::timestamp` : ''}
          
          UNION ALL
          
          SELECT 1
          FROM hafsql.operation_comment_view c
          WHERE c.author = $2 AND c.parent_author = $1
          ${startDate ? `AND c.timestamp >= $3::timestamp` : ''}
          ${endDate ? `AND c.timestamp <= $${startDate ? '4' : '3'}::timestamp` : ''}
        ) as conversation
      `;

      const params: any[] = [user1, user2];
      if (startDate) params.push(startDate);
      if (endDate) params.push(endDate);

      const result = await this.pool.query(query, params);
      return parseInt(result.rows[0]?.total || '0', 10);
    } catch (error) {
      console.error('Error getting conversation count:', error);
      return 0;
    }
  }

  /**
   * Convert a database row to ChatMessage format
   */
  private rowToChatMessage(row: any): ChatMessage {
    const rootAuthor = row.parent_author || row.author;
    const rootPermlink = row.parent_permlink || row.permlink;
    
    return {
      id: row.id,
      author: row.author,
      body: row.body,
      created: row.created instanceof Date ? row.created.toISOString() : row.created,
      permlink: row.permlink,
      parentAuthor: row.parent_author,
      parentPermlink: row.parent_permlink,
      depth: row.depth || 1,
      postUrl: `https://hive.blog/@${rootAuthor}/${rootPermlink}`,
      rootAuthor,
      rootPermlink,
      rootTitle: '' // Not available in this query, would need additional join
    };
  }

  /**
   * Search for replies TO a user that contain specific keywords
   * "Who told me about X?"
   */
  async searchRepliesToUser(
    username: string,
    keyword: string,
    startDate?: string,
    endDate?: string,
    limit: number = 50,
    page: number = 1
  ): Promise<KeywordSearchResult> {
    console.log(`Searching replies to ${username} containing "${keyword}", page ${page}`);
    
    const offset = (page - 1) * limit;
    
    try {
      // Search for comments where parent_author is the user and body contains the keyword
      // Using ILIKE for case-insensitive search
      let query = `
        SELECT 
          c.id,
          c.author,
          c.body,
          c.timestamp as created,
          c.permlink,
          c.parent_author,
          c.parent_permlink
        FROM hafsql.operation_comment_view c
        WHERE c.parent_author = $1 
          AND c.body ILIKE $2
          ${startDate ? `AND c.timestamp >= $5::timestamp` : ''}
          ${endDate ? `AND c.timestamp <= $${startDate ? '6' : '5'}::timestamp` : ''}
        ORDER BY c.timestamp DESC
        LIMIT $3 OFFSET $4
      `;

      // Build params array - wrap keyword with % for LIKE pattern
      const searchPattern = `%${keyword}%`;
      const params: any[] = [username, searchPattern, limit + 1, offset];
      if (startDate) params.push(startDate);
      if (endDate) params.push(endDate);

      const result = await this.queryWithRetry(query, params);
      
      // Check if there are more results
      const hasMore = result.rows.length > limit;
      const messages = result.rows.slice(0, limit).map((row: any) => this.rowToChatMessage(row));

      console.log(`Found ${messages.length} replies containing "${keyword}" (hasMore: ${hasMore})`);

      return {
        messages,
        hasMore,
        totalFetched: messages.length,
        page,
        keyword
      };
    } catch (error: any) {
      console.error('Error searching replies from HafSQL:', error.message || error);
      throw new Error(`Database error: ${error.message || 'Connection failed'}. Please try again.`);
    }
  }

  /**
   * Close the database pool (for cleanup)
   */
  async close() {
    await this.pool.end();
  }
}

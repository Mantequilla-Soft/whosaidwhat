"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HiveService = void 0;
const dhive_1 = require("@hiveio/dhive");
class HiveService {
    constructor() {
        // Use multiple Hive API nodes for reliability
        this.client = new dhive_1.Client([
            'https://api.hive.blog',
            'https://api.deathwing.me',
            'https://hive-api.arcange.eu',
            'https://api.openhive.network'
        ]);
    }
    /**
     * Get conversation between two users by fetching their comments
     * and filtering for interactions
     */
    async getConversation(user1, user2, startDate, endDate, limit = 100) {
        const messages = [];
        // Fetch comments from both users
        const [user1Comments, user2Comments] = await Promise.all([
            this.getUserComments(user1, limit * 2),
            this.getUserComments(user2, limit * 2)
        ]);
        // Filter user1's comments that are replies to user2
        const user1Replies = user1Comments.filter(comment => comment.parentAuthor === user2);
        // Filter user2's comments that are replies to user1
        const user2Replies = user2Comments.filter(comment => comment.parentAuthor === user1);
        // Combine and add all relevant messages
        messages.push(...user1Replies, ...user2Replies);
        // Filter by date range if provided
        let filtered = messages;
        if (startDate) {
            const start = new Date(startDate);
            filtered = filtered.filter(m => new Date(m.created) >= start);
        }
        if (endDate) {
            const end = new Date(endDate);
            filtered = filtered.filter(m => new Date(m.created) <= end);
        }
        // Sort by creation date (oldest first for chat-like experience)
        filtered.sort((a, b) => new Date(a.created).getTime() - new Date(b.created).getTime());
        return filtered.slice(0, limit);
    }
    /**
     * Get recent comments by a user
     */
    async getUserComments(username, limit = 50) {
        try {
            // Get account history to find comments
            const comments = [];
            // Use get_discussions_by_comments to get user's comments
            const discussions = await this.client.database.getDiscussions('comments', {
                start_author: username,
                limit: Math.min(limit, 100) // API limit
            });
            for (const discussion of discussions) {
                if (discussion.author === username && discussion.parent_author !== '') {
                    comments.push(this.discussionToChatMessage(discussion));
                }
            }
            return comments;
        }
        catch (error) {
            console.error(`Error fetching comments for ${username}:`, error);
            return [];
        }
    }
    /**
     * Convert a Discussion object to our ChatMessage format
     */
    discussionToChatMessage(discussion) {
        // Cast to any to access extended properties that may exist on Hive API responses
        const extended = discussion;
        const rootAuthor = extended.root_author || discussion.author;
        const rootPermlink = extended.root_permlink || discussion.permlink;
        return {
            id: discussion.id,
            author: discussion.author,
            body: discussion.body,
            created: discussion.created,
            permlink: discussion.permlink,
            parentAuthor: discussion.parent_author,
            parentPermlink: discussion.parent_permlink,
            depth: discussion.depth,
            postUrl: `https://hive.blog/@${rootAuthor}/${rootPermlink}`,
            rootAuthor,
            rootPermlink,
            rootTitle: extended.root_title || ''
        };
    }
    /**
     * Get a specific post/comment content
     */
    async getContent(author, permlink) {
        try {
            const content = await this.client.database.call('get_content', [author, permlink]);
            if (content && content.author) {
                return this.discussionToChatMessage(content);
            }
            return null;
        }
        catch (error) {
            console.error('Error fetching content:', error);
            return null;
        }
    }
}
exports.HiveService = HiveService;
//# sourceMappingURL=hiveService.js.map
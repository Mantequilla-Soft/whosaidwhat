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
export declare class HiveService {
    private client;
    constructor();
    /**
     * Get conversation between two users by fetching their comments
     * and filtering for interactions
     */
    getConversation(user1: string, user2: string, startDate?: string, endDate?: string, limit?: number): Promise<ChatMessage[]>;
    /**
     * Get recent comments by a user
     */
    getUserComments(username: string, limit?: number): Promise<ChatMessage[]>;
    /**
     * Convert a Discussion object to our ChatMessage format
     */
    private discussionToChatMessage;
    /**
     * Get a specific post/comment content
     */
    getContent(author: string, permlink: string): Promise<ChatMessage | null>;
}
//# sourceMappingURL=hiveService.d.ts.map
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const path_1 = __importDefault(require("path"));
const hiveService_1 = require("./services/hiveService");
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3000;
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.use(express_1.default.static(path_1.default.join(__dirname, '../public')));
const hiveService = new hiveService_1.HiveService();
// API endpoint to get conversation between two users
app.get('/api/conversation', async (req, res) => {
    try {
        const { user1, user2, startDate, endDate, limit } = req.query;
        if (!user1 || !user2) {
            return res.status(400).json({ error: 'Both user1 and user2 are required' });
        }
        const comments = await hiveService.getConversation(user1, user2, startDate, endDate, parseInt(limit) || 100);
        res.json({ comments, count: comments.length });
    }
    catch (error) {
        console.error('Error fetching conversation:', error);
        res.status(500).json({ error: 'Failed to fetch conversation' });
    }
});
// API endpoint to get recent comments by a user
app.get('/api/comments/:username', async (req, res) => {
    try {
        const { username } = req.params;
        const { limit } = req.query;
        const comments = await hiveService.getUserComments(username, parseInt(limit) || 50);
        res.json({ comments, count: comments.length });
    }
    catch (error) {
        console.error('Error fetching comments:', error);
        res.status(500).json({ error: 'Failed to fetch comments' });
    }
});
// Serve the frontend
app.get('/', (req, res) => {
    res.sendFile(path_1.default.join(__dirname, '../public/index.html'));
});
app.listen(PORT, () => {
    console.log(`🐝 Hive Chat History server running at http://localhost:${PORT}`);
});
//# sourceMappingURL=server.js.map
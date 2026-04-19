"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const modelRouter_1 = require("../services/modelRouter");
const router = (0, express_1.Router)();
/**
 * POST /api/ai/chat
 * 自动路由的AI对话接口
 */
router.post('/chat', async (req, res) => {
    try {
        const { message, systemPrompt, temperature, maxTokens } = req.body;
        if (!message) {
            return res.status(400).json({ error: 'message is required' });
        }
        console.log(`[AI Chat] 收到请求: ${message.substring(0, 50)}...`);
        const result = await (0, modelRouter_1.routeModel)({
            message,
            systemPrompt: systemPrompt || '你是股疯系统的AI投资助手，专业、理性、幽默。',
            temperature,
            maxTokens,
        });
        if (result.success) {
            res.json({
                success: true,
                reply: result.reply,
                model: result.model,
                latency: result.latency,
                attempts: result.attempts,
            });
        }
        else {
            res.status(502).json({
                success: false,
                error: result.error,
                model: result.model,
                attempts: result.attempts,
            });
        }
    }
    catch (error) {
        console.error('[AI Chat] Error:', error.message);
        res.status(500).json({ error: error.message });
    }
});
/**
 * GET /api/ai/test
 * 测试所有模型连接状态
 */
router.get('/test', async (req, res) => {
    try {
        const statuses = await (0, modelRouter_1.getModelStatuses)();
        res.json({
            success: true,
            models: statuses,
            available: statuses.find(s => s.available)?.name || 'none',
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * GET /api/ai/status
 * 查看模型配置状态
 */
router.get('/status', async (req, res) => {
    try {
        const statuses = await (0, modelRouter_1.getModelStatuses)();
        const available = await (0, modelRouter_1.getAvailableModel)();
        res.json({
            primary: 'GLM-5 (智谱AI)',
            backup: 'Kimi (月之暗面)',
            fallback: 'Gemini (Google)',
            available,
            timeout: {
                primary: '15秒',
                backup: '20秒',
                fallback: '15秒',
            },
            description: '主模型失败自动切换到备用，备用失败则用Gemini',
            statuses: statuses.map(s => ({
                name: s.name,
                provider: s.provider,
                available: s.available,
                latency: s.latency,
                error: s.error,
            })),
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.default = router;

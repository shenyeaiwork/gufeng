"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// 市场分析API路由
const express_1 = require("express");
const marketAnalysis_1 = require("../services/marketAnalysis");
const router = (0, express_1.Router)();
// 获取市场信号
router.get('/signals', async (req, res) => {
    try {
        const signals = await (0, marketAnalysis_1.analyzeMarketSignals)();
        res.json({ success: true, data: signals });
    }
    catch (error) {
        console.error('Market signals error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});
// 获取每日简报
router.get('/brief', async (req, res) => {
    try {
        const brief = await (0, marketAnalysis_1.generateDailyBrief)();
        res.json({ success: true, data: brief });
    }
    catch (error) {
        console.error('Daily brief error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});
// 搜索市场新闻
router.get('/news', async (req, res) => {
    try {
        const { query, count = 10 } = req.query;
        if (!query) {
            return res.status(400).json({ success: false, error: 'Missing query param' });
        }
        const { searchMarketNews } = require('../services/marketAnalysis');
        const news = await searchMarketNews(query, Number(count));
        res.json({ success: true, data: news });
    }
    catch (error) {
        console.error('News search error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});
exports.default = router;

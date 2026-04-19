"use strict";
/**
 * 长桥证券 API 路由
 * 文档: https://open.longportapp.com/docs
 */
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const router = (0, express_1.Router)();
// 长桥API配置
const LONGBRIDGE_CONFIG = {
    apiKey: process.env.LONGBRIDGE_API_KEY || '',
    apiSecret: process.env.LONGBRIDGE_API_SECRET || '',
    accessToken: process.env.LONGBRIDGE_ACCESS_TOKEN || '',
    accountId: 'H10984315', // 综合账户
    baseUrl: 'https://openapi.longportapp.com'
};
/**
 * 获取美股实时行情
 * GET /api/longbridge/quote/:symbol
 */
router.get('/quote/:symbol', async (req, res) => {
    try {
        const { symbol } = req.params;
        const symbolUS = symbol.endsWith('.US') ? symbol : `${symbol}.US`;
        // TODO: 接入真实长桥API
        // 当前返回模拟数据用于测试
        const mockQuote = {
            symbol: symbolUS,
            price: 117.19 + (Math.random() - 0.5) * 2,
            change: (Math.random() - 0.3) * 5,
            changePercent: (Math.random() - 0.3) * 3,
            volume: Math.floor(Math.random() * 10000000),
            timestamp: new Date().toISOString()
        };
        res.json({
            success: true,
            data: mockQuote,
            source: 'mock' // 实盘时改为 'longbridge'
        });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 获取期权链数据
 * GET /api/longbridge/options/:symbol
 */
router.get('/options/:symbol', async (req, res) => {
    try {
        const { symbol } = req.params;
        const currentPrice = 117.19; // NVDA当前价格模拟
        // 生成期权链数据
        const strikes = [];
        for (let i = -5; i <= 5; i++) {
            const strike = currentPrice * (1 + i * 0.02); // ±10%范围内
            strikes.push({
                strike: strike.toFixed(2),
                callPrice: (Math.random() * 5 + 0.5).toFixed(2),
                putPrice: (Math.random() * 3 + 0.2).toFixed(2),
                iv: (25 + Math.random() * 20).toFixed(1),
                delta: (0.5 + i * 0.05).toFixed(2),
                gamma: (0.05 + Math.random() * 0.03).toFixed(3),
                theta: (-0.05 - Math.random() * 0.1).toFixed(3),
                vega: (0.15 + Math.random() * 0.1).toFixed(3)
            });
        }
        res.json({
            success: true,
            data: {
                symbol,
                currentPrice,
                expirationDate: getNextFriday(),
                daysToExpiry: getDaysToNextFriday(),
                strikes
            },
            source: 'mock'
        });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 获取账户持仓
 * GET /api/longbridge/positions
 */
router.get('/positions', async (req, res) => {
    try {
        // TODO: 接入真实长桥API
        const mockPositions = [
            {
                symbol: 'NVDA.US',
                name: '英伟达',
                quantity: 30,
                avgCost: 450.00,
                currentPrice: 1177.02,
                marketValue: 35310.60,
                profitLoss: 21810.60,
                profitPercent: 161.2
            },
            {
                symbol: 'GOOGL.US',
                name: '谷歌',
                quantity: 20,
                avgCost: 140.00,
                currentPrice: 175.00,
                marketValue: 3500.00,
                profitLoss: 700.00,
                profitPercent: 25.0
            },
            {
                symbol: 'AAPL.US',
                name: '苹果',
                quantity: 50,
                avgCost: 175.00,
                currentPrice: 241.00,
                marketValue: 12050.00,
                profitLoss: 3300.00,
                profitPercent: 37.7
            }
        ];
        res.json({
            success: true,
            data: mockPositions,
            source: 'mock'
        });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 下单接口（模拟）
 * POST /api/longbridge/order
 */
router.post('/order', async (req, res) => {
    try {
        const { symbol, side, quantity, price, orderType } = req.body;
        // 模拟下单
        const orderId = `MOCK_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        console.log(`[模拟下单] ${side} ${quantity} ${symbol} @ ${price} (${orderType})`);
        res.json({
            success: true,
            data: {
                orderId,
                symbol,
                side,
                quantity,
                price,
                orderType,
                status: 'filled',
                filledAt: new Date().toISOString()
            },
            source: 'mock',
            message: '⚠️ 模拟下单成功，实盘需接入长桥API'
        });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 辅助函数：获取下周五日期
function getNextFriday() {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const daysUntilFriday = (5 - dayOfWeek + 7) % 7 || 7;
    const nextFriday = new Date(today);
    nextFriday.setDate(today.getDate() + daysUntilFriday);
    return nextFriday.toISOString().split('T')[0];
}
// 辅助函数：获取距离下周五的天数
function getDaysToNextFriday() {
    const today = new Date();
    const dayOfWeek = today.getDay();
    return (5 - dayOfWeek + 7) % 7 || 7;
}
exports.default = router;

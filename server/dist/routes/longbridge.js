"use strict";
/**
 * 长桥证券 API 路由
 * 文档: https://open.longportapp.com/docs
 *
 * 数据源:
 * - 美股: Yahoo Finance (真实)
 * - 港股: 长桥API (需要有效token)
 * - A股: 备用
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const child_process_1 = require("child_process");
const util_1 = require("util");
const execAsync = (0, util_1.promisify)(child_process_1.exec);
const router = (0, express_1.Router)();
// 缓存机制
let cache = null;
const CACHE_TTL = 5 * 60 * 1000; // 5分钟缓存
// 长桥API配置
const LONGBRIDGE_CONFIG = {
    apiKey: process.env.LONGPORT_APP_KEY || '1b01dafc84003d3b7114a664e50e4c25',
    apiSecret: process.env.LONGPORT_APP_SECRET || 'f13c03bc558bd1a7dc3f4fde1eb73d4a2e869b6941fd176c6ad43578603041a2',
    accessToken: process.env.LONGPORT_ACCESS_TOKEN || 'm_eyJhbGciOiJSUzI1NiIsImtpZCI6ImQ5YWRiMGIxYTdlNzYxNzEiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJsb25nYnJpZGdlIiwic3ViIjoiYWNjZXNzX3Rva2VuIiwiZXhwIjoxNzgwMDEyOTUzLCJpYXQiOjE3NzIyMzY5NTQsImFrIjoiMWIwMWRhZmM4NDAwM2QzYjcxMTRhNjY0ZTUwZTRjMjUiLCJhYWlkIjoyMTI5MTg5NywiYWMiOiJsYl9wYXBlcnRyYWRpbmciLCJtaWQiOjE2NjI1MjUxLCJzaWQiOiJxLzFNRHRSUnpvcERGaGlQRWdJMmF3PT0iLCJibCI6MiwidWwiOjAsImlrIjoibGJfcGFwZXJ0cmFkaW5nXzIxMjkxODk3In0.V1iIQmmBxF88NBWuTh4whUobtL4FawgdMcieGfNzS7O4S78qQ_EptPowbNJSP_C__X-aGxJRg3dz0hAYIj2kDaqTmd4o-RbHF4ijyBG5mNlKiUpaq6dKbuvimlLy7Hn-Cw6fxxIVSKR3fMCAM3oTcpDmiyLkrIHkbyCEh1xsjTyWumDnRNCU1tqs1rb764ha22q5NvvnZMysfySB7k6Mq_g5RoupZfXyi4pQGHbvzQUrwhGSkVsgpgPQo2abgW2mbjgmWp3datidvc-cjEGpeqr3uJsISNRJIbexVyWIgnyTDUqJQeOztJ-Gg15SZU6pdc56I8LkxsSKUCSQM_16HqeazSn5tadaimSc7Hcv0oFzVsYiGeTJJvtIvkKBykubrps8d9ySfSZwazHUyklFQj2AzviG7tb8H_4Yv49KYZ77km0eCzItYAEl8QIZrr3AQLOzefpPlsBXM62geDr1_OjQPZbN0Zk8E5v7Bb-JlviwyYdCW78pRqNuyyieE8tftxIqgT49nJdLp18e-6RcPjX52Alp9Oiw1g_EiWCLxHl1CWscXiUPRXB3egJdrDPhEwv1Yjb4kJ9Ku1U_P3ddFgmSUH2Jqwa2uGy5prJ3BSjhzGVQ9lGvv9ao5EOK-yBsWRSAwIKawmUcDGOuNy4kHNhIGXrwv8J_-bi9JK3PmUs',
    accountId: 'H10984315'
};
/**
 * 获取美股实时行情 (真实数据)
 * GET /api/longbridge/quote/:symbol
 */
router.get('/quote/:symbol', async (req, res) => {
    try {
        const { symbol } = req.params;
        const symbolUS = symbol.endsWith('.US') ? symbol.replace('.US', '') : symbol;
        // 调用Python获取真实数据
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} quote ${symbolUS}`);
        const quoteData = JSON.parse(stdout.trim());
        if (quoteData.success) {
            res.json({
                success: true,
                data: {
                    symbol: quoteData.data.symbol + '.US',
                    price: quoteData.data.price,
                    change: quoteData.data.change || 0,
                    changePercent: quoteData.data.change_pct || 0,
                    high: quoteData.data.high,
                    low: quoteData.data.low,
                    volume: quoteData.data.volume,
                    timestamp: new Date().toISOString()
                },
                source: 'longbridge'
            });
        }
        else {
            throw new Error(quoteData.error || 'Failed to fetch quote');
        }
    }
    catch (error) {
        console.error('Quote fetch error:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 批量获取美股实时行情
 * GET /api/longbridge/quotes/:symbols
 */
router.get('/quotes/:symbols', async (req, res) => {
    try {
        const { symbols } = req.params;
        const symbolList = symbols.split(',').map(s => s.endsWith('.US') ? s.replace('.US', '') : s);
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} quotes ${symbolList.join(',')}`);
        const quotesData = JSON.parse(stdout.trim());
        if (quotesData.success) {
            const quotes = quotesData.data.map((q) => ({
                symbol: q.symbol + '.US',
                price: q.price,
                change: q.change || 0,
                changePercent: q.change_pct || 0,
                high: q.high,
                low: q.low,
                volume: q.volume,
                market: 'US'
            }));
            res.json({ success: true, data: quotes, source: 'longbridge' });
        }
        else {
            throw new Error(quotesData.error);
        }
    }
    catch (error) {
        console.error('Quotes fetch error:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 获取账户余额 (从长桥API)
 * GET /api/longbridge/balance
 */
router.get('/balance', async (req, res) => {
    try {
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} account`);
        const result = JSON.parse(stdout.trim());
        res.json(result);
    }
    catch (error) {
        console.error('Balance fetch error:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 获取所有LongBridge数据（合并API，使用缓存）
 * GET /api/longbridge/all
 */
router.get('/all', async (req, res) => {
    try {
        const now = Date.now();
        // 检查缓存是否有效
        if (cache && (now - cache.timestamp) < CACHE_TTL) {
            return res.json({
                success: true,
                data: cache,
                cached: true
            });
        }
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        // 并行执行所有Python调用
        const [balanceResult, positionsResult, ordersResult] = await Promise.all([
            execAsync(`python3 ${pythonScript} account`),
            execAsync(`python3 ${pythonScript} positions`),
            execAsync(`python3 ${pythonScript} today_orders`)
        ]);
        const balance = JSON.parse(balanceResult.stdout.trim());
        const positions = JSON.parse(positionsResult.stdout.trim());
        const orders = JSON.parse(ordersResult.stdout.trim());
        // 更新缓存
        cache = {
            balance: balance.data || null,
            positions: positions.data || [],
            orders: orders.data || [],
            timestamp: now
        };
        res.json({
            success: true,
            data: cache,
            cached: false
        });
    }
    catch (error) {
        console.error('LongBridge all data fetch error:', error);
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
        const symbolUS = symbol.endsWith('.US') ? symbol.replace('.US', '') : symbol;
        // 先获取当前价格
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} quote ${symbolUS}`);
        const quoteData = JSON.parse(stdout.trim());
        if (!quoteData.success) {
            throw new Error('Failed to get quote');
        }
        const currentPrice = quoteData.data.price;
        // 生成期权链数据
        const strikes = [];
        for (let i = -5; i <= 5; i++) {
            const strike = currentPrice * (1 + i * 0.02);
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
            source: 'yahoo+mock'
        });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 获取账户持仓 (从长桥API)
 * GET /api/longbridge/positions
 */
router.get('/positions', async (req, res) => {
    try {
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} positions`);
        const result = JSON.parse(stdout.trim());
        res.json(result);
    }
    catch (error) {
        console.error('Positions fetch error:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 获取今日挂单
 * GET /api/longbridge/pending-orders
 */
router.get('/pending-orders', async (req, res) => {
    try {
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} pending_orders`);
        const result = JSON.parse(stdout.trim());
        res.json(result);
    }
    catch (error) {
        console.error('Pending orders fetch error:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 获取今日所有订单（含已成交、未成交、已取消）
 * GET /api/longbridge/today-orders
 */
router.get('/today-orders', async (req, res) => {
    try {
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} today_orders`);
        const result = JSON.parse(stdout.trim());
        res.json(result);
    }
    catch (error) {
        console.error('Today orders fetch error:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 取消挂单
 * POST /api/longbridge/cancel-order
 */
router.post('/cancel-order', async (req, res) => {
    try {
        const { orderId } = req.body;
        if (!orderId) {
            res.status(400).json({ success: false, error: 'Missing orderId' });
            return;
        }
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} cancel_order ${orderId}`);
        const result = JSON.parse(stdout.trim());
        res.json(result);
    }
    catch (error) {
        console.error('Cancel order error:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 下单接口 (真正走长桥API)
 * POST /api/longbridge/order
 */
router.post('/order', async (req, res) => {
    try {
        const { symbol, side, quantity, price, orderType } = req.body;
        if (!symbol || !side || !quantity) {
            res.status(400).json({ success: false, error: 'Missing required fields: symbol, side, quantity' });
            return;
        }
        // 转换为大写，确保美股有.US后缀
        const sideUpper = side.toUpperCase();
        let symbolUS = symbol.toUpperCase();
        if (!symbolUS.endsWith('.US') && !symbolUS.endsWith('.HK')) {
            symbolUS = symbolUS + '.US';
        }
        // 调用Python脚本执行真正的长桥交易
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const priceArg = price || 0;
        const orderTypeArg = orderType || 'MO';
        const cmd = `python3 ${pythonScript} order ${sideUpper} ${symbolUS} ${quantity} ${priceArg} ${orderTypeArg}`;
        console.log(`[长桥下单] ${cmd}`);
        const { stdout } = await execAsync(cmd);
        const result = JSON.parse(stdout.trim());
        if (result.success) {
            console.log(`[下单成功] ${side} ${quantity} ${symbolUS} @ ${price || '市价'} (${result.data.order_id})`);
            res.json(result);
        }
        else {
            console.error(`[下单失败] ${result.error}`);
            res.status(500).json(result);
        }
    }
    catch (error) {
        console.error('Order error:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 辅助函数
function getNextFriday() {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const daysUntilFriday = (5 - dayOfWeek + 7) % 7 || 7;
    const nextFriday = new Date(today);
    nextFriday.setDate(today.getDate() + daysUntilFriday);
    return nextFriday.toISOString().split('T')[0];
}
function getDaysToNextFriday() {
    const today = new Date();
    const dayOfWeek = today.getDay();
    return (5 - dayOfWeek + 7) % 7 || 7;
}
/**
 * 获取资产历史走势
 * GET /api/longbridge/asset-history
 */
router.get('/asset-history', async (req, res) => {
    try {
        const fs = await Promise.resolve().then(() => __importStar(require('fs')));
        const path = await Promise.resolve().then(() => __importStar(require('path')));
        const historyFile = path.join(__dirname, '../../data/asset_history.json');
        if (fs.existsSync(historyFile)) {
            const data = fs.readFileSync(historyFile, 'utf-8');
            const history = JSON.parse(data);
            res.json({ success: true, data: history });
        }
        else {
            res.json({ success: true, data: [] });
        }
    }
    catch (error) {
        console.error('获取资产历史失败:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 记录今日资产（定时调用）
 * GET /api/longbridge/record-asset
 */
router.get('/record-asset', async (req, res) => {
    try {
        const fs = await Promise.resolve().then(() => __importStar(require('fs')));
        const path = await Promise.resolve().then(() => __importStar(require('path')));
        const historyFile = path.join(__dirname, '../../data/asset_history.json');
        // 获取当前账户余额
        const balanceResult = await getBalance();
        if (!balanceResult.success) {
            return res.json(balanceResult);
        }
        const today = new Date().toISOString().split('T')[0];
        const netAssets = parseFloat(balanceResult.data.net_assets) || 0;
        let history = [];
        if (fs.existsSync(historyFile)) {
            history = JSON.parse(fs.readFileSync(historyFile, 'utf-8'));
        }
        // 检查今天是否已记录
        const todayIndex = history.findIndex((h) => h.date === today);
        if (todayIndex >= 0) {
            history[todayIndex].netAssets = netAssets;
        }
        else {
            history.push({
                date: today,
                netAssets,
                currency: balanceResult.data.currency || 'HKD'
            });
        }
        // 只保留最近90天数据
        if (history.length > 90) {
            history = history.slice(-90);
        }
        fs.writeFileSync(historyFile, JSON.stringify(history, null, 2));
        res.json({ success: true, data: { date: today, netAssets } });
    }
    catch (error) {
        console.error('记录资产失败:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 获取余额的辅助函数
async function getBalance() {
    try {
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} balance`);
        const result = JSON.parse(stdout.trim());
        return result;
    }
    catch (error) {
        console.error('获取余额失败:', error);
        return { success: false, error: String(error) };
    }
}
// ==================== 实盘自动交易接口 ====================
/**
 * 执行 LongBridge 实盘自动交易
 * POST /api/longbridge/auto-trade
 */
router.post('/auto-trade', async (req, res) => {
    try {
        const { runLBAutoTrade } = await Promise.resolve().then(() => __importStar(require('../services/usAutoTrade')));
        const result = await runLBAutoTrade();
        res.json(result);
    }
    catch (error) {
        console.error('自动交易执行失败:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 获取 LongBridge 账户报表
 * GET /api/longbridge/report
 */
router.get('/report', async (req, res) => {
    try {
        const { getLBReport } = await Promise.resolve().then(() => __importStar(require('../services/usAutoTrade')));
        const report = await getLBReport();
        res.json({ success: true, data: report });
    }
    catch (error) {
        console.error('获取报表失败:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
// ==================== 每日策略报告接口 ====================
/**
 * 生成每日策略分析报告
 * GET /api/longbridge/daily-report
 */
router.get('/daily-report', async (req, res) => {
    try {
        const { generateDailyReport, getTodayReport } = await Promise.resolve().then(() => __importStar(require('../services/dailyStrategy')));
        // 如果有今日报告，直接返回
        const existingReport = getTodayReport();
        if (existingReport) {
            return res.json({ success: true, data: existingReport, isNew: false });
        }
        // 否则生成新报告
        const result = await generateDailyReport();
        res.json(result);
    }
    catch (error) {
        console.error('生成每日报告失败:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 手动触发每日报告生成
 * POST /api/longbridge/generate-report
 */
router.post('/generate-report', async (req, res) => {
    try {
        const { generateDailyReport } = await Promise.resolve().then(() => __importStar(require('../services/dailyStrategy')));
        const result = await generateDailyReport();
        res.json(result);
    }
    catch (error) {
        console.error('生成报告失败:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
/**
 * 获取市场状态
 * GET /api/longbridge/market-status
 */
router.get('/market-status', async (req, res) => {
    try {
        const { getMarketStatus } = await Promise.resolve().then(() => __importStar(require('../services/dailyStrategy')));
        const status = await getMarketStatus();
        res.json({ success: true, data: status });
    }
    catch (error) {
        console.error('获取市场状态失败:', error);
        res.status(500).json({ success: false, error: String(error) });
    }
});
exports.default = router;

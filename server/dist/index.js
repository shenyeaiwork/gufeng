"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// 股疯后端入口
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const node_cron_1 = __importDefault(require("node-cron"));
const client_1 = require("@prisma/client");
const longport_sync_1 = require("./data/longport_sync");
const longbridge_1 = __importDefault(require("./routes/longbridge"));
const options_1 = __importDefault(require("./routes/options"));
const backtest_1 = __importDefault(require("./routes/backtest"));
const market_1 = __importDefault(require("./routes/market"));
const monitor_1 = __importDefault(require("./routes/monitor"));
const app = (0, express_1.default)();
const prisma = new client_1.PrismaClient();
const PORT = process.env.PORT || 3100;
// 中间件
app.use((0, cors_1.default)());
app.use(express_1.default.json());
// 健康检查
app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'gufeng-server', time: new Date().toISOString() });
});
// ============ API 路由 ============
// 获取股票列表
app.get('/api/stocks', async (req, res) => {
    try {
        const { industry, limit = 50 } = req.query;
        const stocks = await prisma.stock.findMany({
            where: industry ? { industry: String(industry) } : undefined,
            take: Number(limit),
            orderBy: { marketCap: 'desc' }
        });
        res.json({ success: true, data: stocks });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 获取股票K线
app.get('/api/stocks/:code/kline', async (req, res) => {
    try {
        const { code } = req.params;
        const { days = 60 } = req.query;
        const stock = await prisma.stock.findUnique({ where: { code } });
        if (!stock) {
            return res.status(404).json({ success: false, error: '股票不存在' });
        }
        const klines = await prisma.kline.findMany({
            where: { stockId: stock.id },
            orderBy: { date: 'desc' },
            take: Number(days)
        });
        res.json({ success: true, data: { stock, klines: klines.reverse() } });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 获取市场简报
app.get('/api/market/brief', async (req, res) => {
    try {
        const today = new Date().toISOString().slice(0, 10);
        let brief = await prisma.marketBrief.findUnique({ where: { date: today } });
        if (!brief) {
            // 返回模拟数据
            brief = {
                id: 'demo',
                date: today,
                shIndex: 3250.68,
                szIndex: 10520.35,
                cybIndex: 2150.42,
                upCount: 2850,
                downCount: 1980,
                limitUp: 45,
                limitDown: 12,
                northMoney: 35.6,
                hotSectors: JSON.stringify(['AI算力', '机器人', '新能源']),
                summary: '今日市场震荡整理，北向资金净流入35.6亿，AI算力板块领涨。',
                suggestion: '建议关注AI算力板块龙头，控制仓位5成左右。',
                createdAt: new Date()
            };
        }
        res.json({ success: true, data: brief });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 模拟账户相关
app.get('/api/sim/account', async (req, res) => {
    try {
        const market = String(req.query.market || 'CN');
        let account = await prisma.simAccount.findFirst({
            where: { market },
            include: { positions: true }
        });
        if (!account) {
            account = await prisma.simAccount.create({
                data: {
                    name: market === 'US' ? '美股账户' : '默认账户',
                    market,
                    cash: market === 'US' ? 500000 : 1000000
                },
                include: { positions: true }
            });
        }
        res.json({ success: true, data: account });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 获取交易历史
app.get('/api/sim/orders', async (req, res) => {
    try {
        const market = String(req.query.market || 'all');
        const where = market === 'all' ? {} : { account: { market } };
        const orders = await prisma.order.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: 100
        });
        res.json({ success: true, data: orders });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 模拟下单
app.post('/api/sim/order', async (req, res) => {
    try {
        const { stockCode, stockName, direction, quantity, price, market = 'CN' } = req.body;
        let account = await prisma.simAccount.findFirst({
            where: { market }
        });
        if (!account) {
            account = await prisma.simAccount.create({
                data: {
                    name: market === 'US' ? '美股账户' : '默认账户',
                    market,
                    cash: market === 'US' ? 500000 : 1000000
                }
            });
        }
        const order = await prisma.order.create({
            data: {
                accountId: account.id,
                stockCode,
                stockName,
                direction,
                quantity: Number(quantity),
                price: Number(price),
                status: 'filled',
                filledPrice: Number(price),
                filledAt: new Date()
            }
        });
        // 更新账户资金
        const amount = Number(quantity) * Number(price);
        if (direction === 'buy') {
            await prisma.simAccount.update({
                where: { id: account.id },
                data: { cash: account.cash - amount }
            });
            // 更新或创建持仓
            const existing = await prisma.position.findUnique({
                where: { accountId_stockCode: { accountId: account.id, stockCode } }
            });
            if (existing) {
                const newQty = existing.quantity + Number(quantity);
                const newCost = (existing.avgCost * existing.quantity + amount) / newQty;
                await prisma.position.update({
                    where: { id: existing.id },
                    data: { quantity: newQty, avgCost: newCost }
                });
            }
            else {
                await prisma.position.create({
                    data: {
                        accountId: account.id,
                        stockCode,
                        stockName,
                        quantity: Number(quantity),
                        avgCost: Number(price)
                    }
                });
            }
        }
        else {
            await prisma.simAccount.update({
                where: { id: account.id },
                data: { cash: account.cash + amount }
            });
            const pos = await prisma.position.findUnique({
                where: { accountId_stockCode: { accountId: account.id, stockCode } }
            });
            if (pos) {
                const newQty = pos.quantity - Number(quantity);
                if (newQty <= 0) {
                    await prisma.position.delete({ where: { id: pos.id } });
                }
                else {
                    await prisma.position.update({
                        where: { id: pos.id },
                        data: { quantity: newQty }
                    });
                }
            }
        }
        res.json({ success: true, data: order });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 选股筛选
app.post('/api/stocks/filter', async (req, res) => {
    try {
        const { peMax, peMin, marketCapMin, marketCapMax, industry, limit = 20 } = req.body;
        const stocks = await prisma.stock.findMany({
            where: {
                pe: peMax ? { lte: Number(peMax) } : undefined,
                marketCap: {
                    gte: marketCapMin ? Number(marketCapMin) : undefined,
                    lte: marketCapMax ? Number(marketCapMax) : undefined
                },
                industry: industry || undefined
            },
            take: Number(limit),
            orderBy: { marketCap: 'desc' }
        });
        res.json({ success: true, data: stocks });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// ============ 信号分析 API ============
const signals_1 = require("./services/signals");
const signalsV2_1 = require("./services/signalsV2");
// 获取股票信号
app.get('/api/signals/:code', async (req, res) => {
    try {
        const { code } = req.params;
        const signal = await (0, signals_1.analyzeStockSignals)(code);
        if (!signal) {
            return res.status(404).json({ success: false, error: '未找到信号数据' });
        }
        res.json({ success: true, data: signal });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 扫描所有信号
app.get('/api/signals/scan/all', async (req, res) => {
    try {
        const signals = await (0, signals_1.scanAllSignals)();
        res.json({ success: true, data: signals });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 获取买入推荐
app.get('/api/signals/recommendations/buy', async (req, res) => {
    try {
        const { limit = 10 } = req.query;
        const signals = await (0, signals_1.getBuyRecommendations)(Number(limit));
        res.json({ success: true, data: signals });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 获取卖出警告
app.get('/api/signals/recommendations/sell', async (req, res) => {
    try {
        const { limit = 10 } = req.query;
        const signals = await (0, signals_1.getSellWarnings)(Number(limit));
        res.json({ success: true, data: signals });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// ============ 智能信号分析 V2 (整合市场信息) ============
// 获取股票信号V2（整合市场信息）
app.get('/api/signals/v2/:code', async (req, res) => {
    try {
        const { code } = req.params;
        const signal = await (0, signalsV2_1.analyzeStockSignalsV2)(code);
        if (!signal) {
            return res.status(404).json({ success: false, error: '未找到信号数据' });
        }
        res.json({ success: true, data: signal });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 扫描所有信号V2
app.get('/api/signals/v2/scan/all', async (req, res) => {
    try {
        const signals = await (0, signalsV2_1.scanAllSignalsV2)();
        res.json({ success: true, data: signals });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// ============ 调仓 API ============
const rebalance_1 = require("./services/rebalance");
// 获取当前持仓
app.get('/api/positions', async (req, res) => {
    try {
        const positions = await (0, rebalance_1.getCurrentPositions)();
        const account = await prisma.simAccount.findFirst();
        res.json({
            success: true,
            data: {
                cash: account?.cash || 0,
                positions,
                totalAsset: (account?.cash || 0) + positions.reduce((sum, p) => sum + p.currentValue, 0)
            }
        });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 更新持仓价格
app.post('/api/positions/refresh', async (req, res) => {
    try {
        const account = await prisma.simAccount.findFirst({
            include: { positions: true }
        });
        if (!account) {
            return res.status(404).json({ success: false, error: '账户不存在' });
        }
        let updated = 0;
        for (const pos of account.positions) {
            // 从K线表获取最新价格
            const stock = await prisma.stock.findUnique({ where: { code: pos.stockCode } });
            if (stock) {
                const latestKline = await prisma.kline.findFirst({
                    where: { stockId: stock.id },
                    orderBy: { date: 'desc' }
                });
                if (latestKline) {
                    await prisma.position.update({
                        where: { id: pos.id },
                        data: { currentPrice: latestKline.close }
                    });
                    updated++;
                }
            }
        }
        const positions = await (0, rebalance_1.getCurrentPositions)();
        res.json({
            success: true,
            data: {
                updated,
                cash: account.cash,
                positions,
                totalAsset: account.cash + positions.reduce((sum, p) => sum + p.currentValue, 0)
            }
        });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 手动触发周度调仓
app.post('/api/admin/rebalance/weekly', async (req, res) => {
    try {
        const log = await (0, rebalance_1.weeklyRebalance)();
        const report = await (0, rebalance_1.generateRebalanceReport)(log);
        res.json({ success: true, data: { log, report } });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 手动触发月度调仓
app.post('/api/admin/rebalance/monthly', async (req, res) => {
    try {
        const log = await (0, rebalance_1.monthlyRebalance)();
        const report = await (0, rebalance_1.generateRebalanceReport)(log);
        res.json({ success: true, data: { log, report } });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// ============ 定时任务 ============
// 每日数据更新 (工作日 15:30)
node_cron_1.default.schedule('30 15 * * 1-5', async () => {
    console.log('[Cron] 开始更新每日数据...');
    await (0, longport_sync_1.runLongportSync)();
});
// 每日简报生成和推送 (工作日 18:00)
node_cron_1.default.schedule('0 18 * * 1-5', async () => {
    console.log('[Cron] 生成每日市场简报并推送...');
    // TODO: 实现syncMarketBrief
    // const brief = await syncMarketBrief();
    // if (brief) {
    //   await pushDailyBrief(brief);
    // }
});
// 周度调仓 (每周五 14:50)
node_cron_1.default.schedule('50 14 * * 5', async () => {
    console.log('[Cron] 执行周度调仓...');
    try {
        const log = await (0, rebalance_1.weeklyRebalance)();
        const report = await (0, rebalance_1.generateRebalanceReport)(log);
        console.log('[Cron] 周度调仓完成:', report);
        // TODO: 推送报告到钉钉
    }
    catch (e) {
        console.error('[Cron] 周度调仓失败:', e);
    }
});
// 月度再平衡 (每月最后一天 14:30)
node_cron_1.default.schedule('30 14 28-31 * *', async () => {
    const today = new Date();
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    if (today.getDate() === lastDay) {
        console.log('[Cron] 执行月度再平衡...');
        try {
            const log = await (0, rebalance_1.monthlyRebalance)();
            const report = await (0, rebalance_1.generateRebalanceReport)(log);
            console.log('[Cron] 月度再平衡完成:', report);
        }
        catch (e) {
            console.error('[Cron] 月度再平衡失败:', e);
        }
        // ============ 数据同步 API ============
        // 手动触发数据同步
        app.post('/api/admin/sync', async (req, res) => {
            try {
                const { type = 'all' } = req.body;
                let result = { type };
                switch (type) {
                    case 'index':
                        result.data = await (0, longport_sync_1.syncIndex)();
                        break;
                    case 'kline':
                        result.count = await (0, longport_sync_1.syncHotStocks)();
                        break;
                    default:
                        await (0, longport_sync_1.runLongportSync)();
                        result.status = 'full_sync_completed';
                }
                res.json({ success: true, data: result });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 获取实时行情
        app.get('/api/quote/:codes', async (req, res) => {
            try {
                const codes = req.params.codes.split(',');
                const quotes = await (0, longport_sync_1.getRealtimeQuote)(codes);
                res.json({ success: true, data: quotes });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 获取同步状态
        app.get('/api/admin/sync/status', async (req, res) => {
            try {
                const stockCount = await prisma.stock.count();
                const klineCount = await prisma.kline.count();
                const latestBrief = await prisma.marketBrief.findFirst({ orderBy: { date: 'desc' } });
                res.json({
                    success: true,
                    data: {
                        stockCount,
                        klineCount,
                        latestBriefDate: latestBrief?.date || null,
                        lastSync: new Date().toISOString()
                    }
                });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 手动推送简报
        app.post('/api/admin/push', async (req, res) => {
            try {
                const today = new Date().toISOString().slice(0, 10);
                const brief = await prisma.marketBrief.findUnique({ where: { date: today } });
                if (!brief) {
                    return res.status(404).json({ success: false, error: '今日简报尚未生成' });
                }
                // TODO: 实现pushDailyBrief
                // const pushResult = await pushDailyBrief(brief);
                res.json({ success: true, data: { brief, message: '简报推送功能待实现' } });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // ============ 钉钉推送 ============
        async function pushDailyBrief(brief) {
            const webhook = process.env.DINGTALK_WEBHOOK;
            if (!webhook) {
                console.log('[推送] 未配置钉钉Webhook，跳过推送');
                return { skipped: true, reason: 'no_webhook' };
            }
            try {
                const hotSectors = brief.hotSectors ? JSON.parse(brief.hotSectors) : [];
                const message = {
                    msgtype: 'markdown',
                    markdown: {
                        title: '📈 股疯每日简报',
                        text: `## 📈 股疯每日市场简报

**日期**: ${brief.date}

### 大盘指数
- 上证指数: **${brief.shIndex?.toFixed(2)}**
- 深证成指: **${brief.szIndex?.toFixed(2)}**
- 创业板指: **${brief.cybIndex?.toFixed(2)}**

### 市场情绪
- 上涨: ${brief.upCount} 家
- 下跌: ${brief.downCount} 家
- 涨停: ${brief.limitUp} 只
- 跌停: ${brief.limitDown} 只

### 🔥 热门板块
${hotSectors.map((s) => `- ${s}`).join('\n')}

### 🤖 AI 分析
${brief.summary}

### 💡 操作建议
${brief.suggestion}

---
*由股疯智能投资系统自动生成*`
                    }
                };
                const response = await fetch(webhook, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(message)
                });
                const result = await response.json();
                console.log('[推送] 钉钉推送结果:', result);
                return result;
            }
            catch (error) {
                console.error('[推送] 钉钉推送失败:', error);
                return { error: String(error) };
            }
        }
        // ============ 美股 API ============
        import { syncUSStocks, syncUSKlines, saveUSStocksToDB, saveUSKlinesToDB, runUSSync } from './data/us_stock_sync';
        // 获取美股列表
        app.get('/api/us/stocks', async (req, res) => {
            try {
                const stocks = await prisma.stock.findMany({
                    where: { market: 'US' },
                    orderBy: { code: 'asc' }
                });
                res.json({ success: true, data: stocks });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 同步美股数据
        app.post('/api/admin/us/sync', async (req, res) => {
            try {
                const result = await (0, us_stock_sync_1.runUSSync)();
                res.json({ success: true, data: result });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 获取美股信号
        app.get('/api/us/signals', async (req, res) => {
            try {
                const usStocks = await prisma.stock.findMany({
                    where: { market: 'US' },
                    include: {
                        klines: {
                            orderBy: { date: 'desc' },
                            take: 60
                        }
                    }
                });
                const signals = [];
                for (const stock of usStocks) {
                    if (stock.klines.length < 20)
                        continue;
                    const klines = stock.klines.reverse();
                    const closes = klines.map(k => k.close);
                    const latest = klines[klines.length - 1];
                    const prev = klines[klines.length - 2];
                    // 简单信号判断
                    const change = ((latest.close - prev.close) / prev.close) * 100;
                    const reasons = [];
                    let type = 'hold';
                    // 连涨判断
                    let upDays = 0;
                    for (let i = klines.length - 1; i > 0; i--) {
                        if (klines[i].close > klines[i - 1].close)
                            upDays++;
                        else
                            break;
                    }
                    if (upDays >= 3 && change > 2) {
                        type = 'buy';
                        reasons.push(`连续${upDays}天上涨`);
                        reasons.push(`今日涨幅${change.toFixed(2)}%`);
                    }
                    else if (change < -3) {
                        type = 'sell';
                        reasons.push(`今日大跌${change.toFixed(2)}%`);
                    }
                    if (type !== 'hold') {
                        signals.push({
                            code: stock.code,
                            name: stock.name,
                            type,
                            strength: 'medium',
                            reasons,
                            price: latest.close,
                            change
                        });
                    }
                }
                res.json({
                    success: true,
                    data: {
                        buy: signals.filter(s => s.type === 'buy'),
                        sell: signals.filter(s => s.type === 'sell')
                    }
                });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // ============ 回测结果 API ============
        // 获取所有回测结果
        app.get('/api/backtest/results', async (req, res) => {
            try {
                const results = await prisma.backtestResult.findMany({
                    orderBy: { sharpeRatio: 'desc' }
                });
                res.json({ success: true, data: results });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 获取单个策略回测详情
        app.get('/api/backtest/results/:strategyId', async (req, res) => {
            try {
                const { strategyId } = req.params;
                const result = await prisma.backtestResult.findUnique({
                    where: { strategyId }
                });
                if (!result) {
                    return res.status(404).json({ success: false, error: '策略不存在' });
                }
                res.json({ success: true, data: result });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 保存或更新回测结果
        app.post('/api/backtest/results', async (req, res) => {
            try {
                const { strategyId, strategyName, totalReturn, annualReturn, maxDrawdown, sharpeRatio, tradeCount, winRate, profitFactor, avgProfit, avgLoss, description, params, backtestPeriod, totalCommission, commissionRate, avgCommission, netReturn, costImpact, finalValue, initialCapital, backtestDays } = req.body;
                const result = await prisma.backtestResult.upsert({
                    where: { strategyId },
                    create: {
                        strategyId,
                        strategyName,
                        totalReturn: Number(totalReturn),
                        annualReturn: Number(annualReturn),
                        maxDrawdown: Number(maxDrawdown),
                        sharpeRatio: Number(sharpeRatio),
                        tradeCount: Number(tradeCount),
                        winRate: winRate ? Number(winRate) : null,
                        profitFactor: profitFactor ? Number(profitFactor) : null,
                        avgProfit: avgProfit ? Number(avgProfit) : null,
                        avgLoss: avgLoss ? Number(avgLoss) : null,
                        description,
                        params,
                        backtestPeriod,
                        totalCommission: totalCommission ? Number(totalCommission) : null,
                        commissionRate: commissionRate ? Number(commissionRate) : null,
                        avgCommission: avgCommission ? Number(avgCommission) : null,
                        netReturn: netReturn ? Number(netReturn) : null,
                        costImpact: costImpact ? Number(costImpact) : null,
                        finalValue: finalValue ? Number(finalValue) : null,
                        initialCapital: initialCapital ? Number(initialCapital) : null,
                        backtestDays: backtestDays ? Number(backtestDays) : null
                    },
                    update: {
                        strategyName,
                        totalReturn: Number(totalReturn),
                        annualReturn: Number(annualReturn),
                        maxDrawdown: Number(maxDrawdown),
                        sharpeRatio: Number(sharpeRatio),
                        tradeCount: Number(tradeCount),
                        winRate: winRate ? Number(winRate) : null,
                        profitFactor: profitFactor ? Number(profitFactor) : null,
                        avgProfit: avgProfit ? Number(avgProfit) : null,
                        avgLoss: avgLoss ? Number(avgLoss) : null,
                        description,
                        params,
                        backtestPeriod,
                        totalCommission: totalCommission ? Number(totalCommission) : null,
                        commissionRate: commissionRate ? Number(commissionRate) : null,
                        avgCommission: avgCommission ? Number(avgCommission) : null,
                        netReturn: netReturn ? Number(netReturn) : null,
                        costImpact: costImpact ? Number(costImpact) : null,
                        finalValue: finalValue ? Number(finalValue) : null,
                        initialCapital: initialCapital ? Number(initialCapital) : null,
                        backtestDays: backtestDays ? Number(backtestDays) : null
                    }
                });
                res.json({ success: true, data: result });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 删除回测结果
        app.delete('/api/backtest/results/:strategyId', async (req, res) => {
            try {
                const { strategyId } = req.params;
                await prisma.backtestResult.delete({
                    where: { strategyId }
                });
                res.json({ success: true, message: '删除成功' });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 批量导入回测结果
        app.post('/api/backtest/results/batch', async (req, res) => {
            try {
                const { results } = req.body;
                const created = await Promise.all(results.map((r) => prisma.backtestResult.upsert({
                    where: { strategyId: r.strategyId },
                    create: {
                        strategyId: r.strategyId,
                        strategyName: r.strategyName,
                        totalReturn: Number(r.totalReturn),
                        annualReturn: Number(r.annualReturn),
                        maxDrawdown: Number(r.maxDrawdown),
                        sharpeRatio: Number(r.sharpeRatio),
                        tradeCount: Number(r.tradeCount),
                        winRate: r.winRate ? Number(r.winRate) : null,
                        profitFactor: r.profitFactor ? Number(r.profitFactor) : null,
                        avgProfit: r.avgProfit ? Number(r.avgProfit) : null,
                        avgLoss: r.avgLoss ? Number(r.avgLoss) : null,
                        description: r.description,
                        params: r.params,
                        backtestPeriod: r.backtestPeriod,
                        totalCommission: r.totalCommission ? Number(r.totalCommission) : null,
                        commissionRate: r.commissionRate ? Number(r.commissionRate) : null,
                        avgCommission: r.avgCommission ? Number(r.avgCommission) : null,
                        netReturn: r.netReturn ? Number(r.netReturn) : null,
                        costImpact: r.costImpact ? Number(r.costImpact) : null,
                        finalValue: r.finalValue ? Number(r.finalValue) : null,
                        initialCapital: r.initialCapital ? Number(r.initialCapital) : null,
                        backtestDays: r.backtestDays ? Number(r.backtestDays) : null
                    },
                    update: {
                        strategyName: r.strategyName,
                        totalReturn: Number(r.totalReturn),
                        annualReturn: Number(r.annualReturn),
                        maxDrawdown: Number(r.maxDrawdown),
                        sharpeRatio: Number(r.sharpeRatio),
                        tradeCount: Number(r.tradeCount),
                        winRate: r.winRate ? Number(r.winRate) : null,
                        profitFactor: r.profitFactor ? Number(r.profitFactor) : null,
                        avgProfit: r.avgProfit ? Number(r.avgProfit) : null,
                        avgLoss: r.avgLoss ? Number(r.avgLoss) : null,
                        description: r.description,
                        params: r.params,
                        backtestPeriod: r.backtestPeriod,
                        totalCommission: r.totalCommission ? Number(r.totalCommission) : null,
                        commissionRate: r.commissionRate ? Number(r.commissionRate) : null,
                        avgCommission: r.avgCommission ? Number(r.avgCommission) : null,
                        netReturn: r.netReturn ? Number(r.netReturn) : null,
                        costImpact: r.costImpact ? Number(r.costImpact) : null,
                        finalValue: r.finalValue ? Number(r.finalValue) : null,
                        initialCapital: r.initialCapital ? Number(r.initialCapital) : null,
                        backtestDays: r.backtestDays ? Number(r.backtestDays) : null
                    }
                })));
                res.json({ success: true, data: { count: created.length } });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // ============ 期权策略API ============
        // 获取期权策略列表
        app.get('/api/options/strategies', async (req, res) => {
            try {
                const strategies = [
                    {
                        id: 'nvda_buy_write',
                        name: 'NVDA Buy-Write 吃全策略',
                        type: 'buy_write',
                        stockCode: 'NVDA',
                        enabled: true,
                        expectedReturn: 2058,
                        maxDrawdown: 13
                    },
                    {
                        id: 'googl_buy_write',
                        name: 'GOOGL Buy-Write 增强策略',
                        type: 'buy_write',
                        stockCode: 'GOOGL',
                        enabled: true,
                        expectedReturn: 518,
                        maxDrawdown: 10
                    },
                    {
                        id: 'tsla_covered_call',
                        name: 'TSLA Covered Call 增强策略',
                        type: 'covered_call',
                        stockCode: 'TSLA',
                        enabled: true,
                        expectedReturn: 131,
                        maxDrawdown: 50
                    }
                ];
                res.json({ success: true, data: strategies });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 获取期权策略详情
        app.get('/api/options/strategies/:id', async (req, res) => {
            try {
                const { id } = req.params;
                // 策略配置
                const configs = {
                    'nvda_buy_write': {
                        stockCode: 'NVDA',
                        callStrikePercent: 1.02,
                        optionExpiryDays: 7,
                        maxPositionValue: 5000
                    },
                    'googl_buy_write': {
                        stockCode: 'GOOGL',
                        callStrikePercent: 1.02,
                        optionExpiryDays: 7,
                        maxPositionValue: 3000
                    },
                    'tsla_covered_call': {
                        stockCode: 'TSLA',
                        callStrikePercent: 1.05,
                        optionExpiryDays: 30,
                        maxPositionValue: 2000
                    }
                };
                const config = configs[id];
                if (!config) {
                    return res.status(404).json({ success: false, error: '策略不存在' });
                }
                // 获取最新股价
                const stock = await prisma.stock.findUnique({ where: { code: config.stockCode } });
                if (!stock) {
                    return res.status(404).json({ success: false, error: '股票不存在' });
                }
                const latestKline = await prisma.kline.findFirst({
                    where: { stockId: stock.id },
                    orderBy: { date: 'desc' }
                });
                const stockPrice = latestKline?.close || 100;
                const callStrike = stockPrice * config.callStrikePercent;
                const shares = Math.floor(config.maxPositionValue / stockPrice / 100) * 100;
                const contracts = Math.floor(shares / 100);
                // 估算权利金
                const callPremium = stockPrice * 0.006; // 简化估算
                const expectedIncome = contracts * 100 * callPremium;
                res.json({
                    success: true,
                    data: {
                        strategyId: id,
                        stockCode: config.stockCode,
                        stockName: stock.name,
                        stockPrice,
                        callStrike,
                        shares,
                        contracts,
                        callPremium,
                        expectedIncome,
                        annualizedReturn: (callPremium / stockPrice * 365 / config.optionExpiryDays * 100).toFixed(2) + '%'
                    }
                });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 生成期权交易信号
        app.get('/api/options/signals', async (req, res) => {
            try {
                const signals = [
                    {
                        strategyId: 'nvda_buy_write',
                        strategyName: 'NVDA Buy-Write 吃全策略',
                        action: 'BUY_STOCK_SELL_CALL',
                        stockCode: 'NVDA',
                        description: '买入NVDA正股，卖出2% OTM周权Call'
                    },
                    {
                        strategyId: 'googl_buy_write',
                        strategyName: 'GOOGL Buy-Write 增强策略',
                        action: 'BUY_STOCK_SELL_CALL',
                        stockCode: 'GOOGL',
                        description: '买入GOOGL正股，卖出2% OTM周权Call'
                    }
                ];
                res.json({ success: true, data: signals });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // ============ 长桥 & 期权路由 ============
        app.use('/api/longbridge', longbridge_1.default);
        app.use('/api/options', options_1.default);
        app.use('/api/backtest', backtest_1.default);
        app.use('/api/market', market_1.default);
        app.use('/api/monitor', monitor_1.default);
        // ============ 模拟盘路由 ============
        import { initSimAccounts, generateDailySignals, executeSimTrade, getSimDailyReport, updateAllPositionPrices, executeAllPendingSignals, runSimTrading } from './services/simTrading';
        import { sendSignalToDingTalk, sendDailyReport } from './services/dingtalk';
        // 初始化模拟账户
        app.post('/api/sim/init', async (req, res) => {
            try {
                await (0, simTrading_1.initSimAccounts)();
                res.json({ success: true, message: '模拟账户初始化完成' });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 生成每日信号
        app.post('/api/sim/signals/generate', async (req, res) => {
            try {
                const signals = await (0, simTrading_1.generateDailySignals)();
                res.json({ success: true, data: signals });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 执行交易
        app.post('/api/sim/trade/:signalId', async (req, res) => {
            try {
                const result = await (0, simTrading_1.executeSimTrade)(req.params.signalId);
                res.json(result);
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 获取模拟盘报告
        app.get('/api/sim/report', async (req, res) => {
            try {
                const report = await (0, simTrading_1.getSimDailyReport)();
                res.json({ success: true, data: report });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 更新持仓价格
        app.post('/api/sim/update-prices', async (req, res) => {
            try {
                await (0, simTrading_1.updateAllPositionPrices)();
                res.json({ success: true, message: '持仓价格已更新' });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 执行所有待处理信号
        app.post('/api/sim/execute-all', async (req, res) => {
            try {
                const result = await (0, simTrading_1.executeAllPendingSignals)();
                res.json({ success: true, data: result });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 一键运行模拟盘
        app.post('/api/sim/run', async (req, res) => {
            try {
                const report = await (0, simTrading_1.runSimTrading)();
                res.json({ success: true, data: report });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 发送每日报告到钉钉
        app.post('/api/sim/report/dingtalk', async (req, res) => {
            try {
                const report = await (0, simTrading_1.getSimDailyReport)();
                const totalAsset = report.summary.totalAsset;
                const totalProfit = report.summary.totalProfit;
                const result = await (0, dingtalk_1.sendDailyReport)({
                    totalAsset,
                    todayProfit: totalProfit,
                    todayProfitPercent: report.summary.totalProfitPercent,
                    positions: report.accounts.flatMap(a => a.positions),
                    signals: []
                });
                res.json({ success: result, message: result ? '推送成功' : '推送失败' });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        // 股票对比接口（暂时禁用）
        // app.post('/api/compare', async (req, res) => {
        //   try {
        //     const { codes } = req.body;
        //     if (!codes || !Array.isArray(codes) || codes.length < 2) {
        //       return res.status(400).json({ error: '请提供至少2只股票代码' });
        //     }
        //     if (codes.length > 4) {
        //       return res.status(400).json({ error: '最多支持4只股票对比' });
        //     }
        //     // const quotes = await getQuotes(codes);
        //     // const compareData = quotes.map(q => ({...}));
        //     // res.json(compareData);
        //   } catch (error) {
        //     console.error('股票对比失败:', error);
        //     res.status(500).json({ error: String(error) });
        //   }
        // });
        // ============ 启动服务 ============
        app.listen(PORT, async () => {
            console.log(`🚀 股疯后端服务已启动: http://localhost:${PORT}`);
            console.log(`📊 API文档: http://localhost:${PORT}/health`);
            // 初始化模拟账户
            try {
                await (0, simTrading_1.initSimAccounts)();
                console.log('✅ 模拟账户已初始化');
            }
            catch (e) {
                console.log('⚠️ 模拟账户初始化失败:', e);
            }
        });
        // ============ 交易监控 API ============
        // 获取实时交易状态
        app.get('/api/monitor/status', async (req, res) => {
            try {
                const { PrismaClient } = require('@prisma/client');
                const prisma = new PrismaClient();
                // 获取所有模拟账户
                const accounts = await prisma.simAccount.findMany({
                    include: { positions: true }
                });
                // 获取今日交易记录
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const trades = await prisma.simOrder.findMany({
                    where: {
                        createdAt: { gte: today }
                    },
                    orderBy: { createdAt: 'desc' }
                });
                // 获取活跃信号
                const signals = await prisma.tradingSignal.findMany({
                    where: {
                        status: 'PENDING'
                    },
                    orderBy: { createdAt: 'desc' },
                    take: 10
                });
                await prisma.$disconnect();
                res.json({
                    success: true,
                    data: {
                        accounts: accounts.map(a => ({
                            name: a.name,
                            market: a.market,
                            cash: a.cash,
                            totalAsset: a.totalAsset,
                            positions: a.positions.length
                        })),
                        todayTrades: trades.length,
                        trades: trades.map(t => ({
                            stock: t.stockCode,
                            direction: t.direction,
                            quantity: t.quantity,
                            price: t.filledPrice,
                            time: t.createdAt
                        })),
                        activeSignals: signals.length,
                        signals: signals.map(s => ({
                            stock: s.stockCode,
                            action: s.action,
                            reason: s.reason,
                            time: s.createdAt
                        }))
                    }
                });
            }
            catch (error) {
                res.status(500).json({ success: false, error: String(error) });
            }
        });
        export { app, prisma };
    }
});

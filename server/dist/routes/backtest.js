"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// 回测API路由
const express_1 = require("express");
const backtest_1 = require("../services/backtest");
const hkStocks_1 = require("../data/hkStocks");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const router = (0, express_1.Router)();
const RESULTS_FILE = path_1.default.join(__dirname, '../../data/backtest_results.json');
// 获取保存的回测结果列表
router.get('/results', async (req, res) => {
    try {
        const data = fs_1.default.readFileSync(RESULTS_FILE, 'utf-8');
        const json = JSON.parse(data);
        res.json({ success: true, data: json.backtests || [] });
    }
    catch (error) {
        res.json({ success: true, data: [] });
    }
});
// 保存回测结果
router.post('/results', async (req, res) => {
    try {
        const { name, market, strategy, results, summary } = req.body;
        let data = { backtests: [] };
        try {
            const fileContent = fs_1.default.readFileSync(RESULTS_FILE, 'utf-8');
            data = JSON.parse(fileContent);
        }
        catch { }
        const newResult = {
            id: Date.now().toString(),
            name,
            market,
            strategy,
            results,
            summary,
            createdAt: new Date().toISOString()
        };
        data.backtests.unshift(newResult);
        fs_1.default.writeFileSync(RESULTS_FILE, JSON.stringify(data, null, 2));
        res.json({ success: true, data: newResult });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 删除回测结果
router.delete('/results/:id', async (req, res) => {
    try {
        const { id } = req.params;
        let data = { backtests: [] };
        const fileContent = fs_1.default.readFileSync(RESULTS_FILE, 'utf-8');
        data = JSON.parse(fileContent);
        data.backtests = data.backtests.filter((b) => b.id !== id);
        fs_1.default.writeFileSync(RESULTS_FILE, JSON.stringify(data, null, 2));
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 运行完整回测 (A股)
router.post('/run', async (req, res) => {
    try {
        const { startDate, endDate, initialCapital, stockCodes, strategy } = req.body;
        if (!startDate || !endDate || !stockCodes || stockCodes.length === 0) {
            return res.status(400).json({
                error: 'Missing required params: startDate, endDate, stockCodes'
            });
        }
        const result = await (0, backtest_1.runBacktest)({
            startDate,
            endDate,
            initialCapital: initialCapital || 100000,
            stockCodes,
            strategy: strategy || 'ma'
        });
        res.json(result);
    }
    catch (error) {
        console.error('Backtest error:', error);
        res.status(500).json({ error: error.message });
    }
});
// 快速回测单只股票
router.get('/quick/:code', async (req, res) => {
    try {
        const { code } = req.params;
        const { strategy } = req.query;
        const result = await (0, backtest_1.quickBacktest)(code, strategy || 'ma');
        res.json(result);
    }
    catch (error) {
        console.error('Quick backtest error:', error);
        res.status(500).json({ error: error.message });
    }
});
// 批量港股回测 - 必须在 /hk/:code 之前
router.get('/hk/batch', async (req, res) => {
    try {
        const { strategy, days, limit } = req.query;
        const result = await (0, backtest_1.batchHKBacktest)(hkStocks_1.hkStocks, strategy || 'ma', parseInt(days) || 250, parseInt(limit) || 0);
        res.json(result);
    }
    catch (error) {
        console.error('HK batch backtest error:', error);
        res.status(500).json({ error: error.message });
    }
});
// 获取港股通标的列表
router.get('/hk/stocks', async (req, res) => {
    res.json(hkStocks_1.hkStocks);
});
// 港股快速回测
router.get('/hk/:code', async (req, res) => {
    try {
        const { code } = req.params;
        const { strategy, days } = req.query;
        const result = await (0, backtest_1.runHKBacktest)(code, strategy || 'ma', parseInt(days) || 250);
        res.json(result);
    }
    catch (error) {
        console.error('HK backtest error:', error);
        res.status(500).json({ error: error.message });
    }
});
// 美股批量回测
router.get('/us/batch', async (req, res) => {
    try {
        const { strategy, days, limit } = req.query;
        const results = [];
        const startTime = Date.now();
        let targetStocks = hkStocks_1.usStocks;
        const limitNum = parseInt(limit) || 0;
        if (limitNum > 0 && hkStocks_1.usStocks.length > limitNum) {
            targetStocks = hkStocks_1.usStocks.slice(0, limitNum);
        }
        console.log(`[美股批量回测] 开始测试 ${targetStocks.length} 只...`);
        for (let i = 0; i < targetStocks.length; i++) {
            const stock = targetStocks[i];
            try {
                const result = await (0, backtest_1.runUSBacktest)(stock.code, strategy || 'ma', parseInt(days) || 250);
                if (result.error) {
                    console.log(`[美股回测] ${stock.code} 失败: ${result.error}`);
                }
                else {
                    results.push({
                        code: stock.code,
                        name: stock.name,
                        ...result.metrics
                    });
                }
            }
            catch (e) {
                console.log(`[美股回测] ${stock.code} 异常: ${e.message}`);
            }
        }
        results.sort((a, b) => (b.totalReturn || 0) - (a.totalReturn || 0));
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        res.json({
            strategy: strategy || 'ma',
            days: days || 250,
            totalStocks: targetStocks.length,
            successCount: results.length,
            elapsed: `${elapsed}s`,
            topGainers: results.slice(0, 10),
            topLosers: results.slice(-10).reverse(),
            allResults: results
        });
    }
    catch (error) {
        console.error('US batch backtest error:', error);
        res.status(500).json({ error: error.message });
    }
});
router.get('/us/stocks', async (req, res) => {
    res.json(hkStocks_1.usStocks);
});
// 获取可用股票列表用于回测 (A股)
router.get('/stocks', async (req, res) => {
    try {
        const { PrismaClient } = require('@prisma/client');
        const prisma = new PrismaClient();
        const stocks = await prisma.stock.findMany({
            select: { code: true, name: true, industry: true },
            orderBy: { code: 'asc' }
        });
        res.json(stocks);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.default = router;

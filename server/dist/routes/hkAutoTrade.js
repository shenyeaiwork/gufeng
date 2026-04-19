"use strict";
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
// 港股自动交易路由
const express_1 = require("express");
const hkAutoTrade = __importStar(require("../services/hkAutoTrade.js"));
const router = (0, express_1.Router)();
// 初始化港股账户
router.post('/init', async (req, res) => {
    try {
        const account = await hkAutoTrade.initHKAccount();
        res.json({ success: true, data: account });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 获取账户信息
router.get('/account', async (req, res) => {
    try {
        const account = await hkAutoTrade.getHKAccount();
        res.json({ success: true, data: account });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 获取持仓
router.get('/positions', async (req, res) => {
    try {
        const positions = await hkAutoTrade.getAllHKPositions();
        res.json({ success: true, data: positions });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 检查信号（不执行交易）
router.get('/signals', async (req, res) => {
    try {
        const signals = await hkAutoTrade.checkAllHKSignals();
        res.json({ success: true, data: signals });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 执行自动交易（检查信号并执行交易）
router.post('/trade', async (req, res) => {
    try {
        const result = await hkAutoTrade.runHKAutoTrade();
        res.json({ success: true, data: result });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 手动买入
router.post('/buy', async (req, res) => {
    try {
        const { stockCode, stockName, price, amount } = req.body;
        const result = await hkAutoTrade.executeHKBuy(stockCode, stockName, price, amount);
        res.json({ success: result.success, data: result });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 手动卖出
router.post('/sell', async (req, res) => {
    try {
        const { stockCode, quantity } = req.body;
        const result = await hkAutoTrade.executeHKSell(stockCode, quantity);
        res.json({ success: result.success, data: result });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 启动自动交易定时任务
router.post('/start', async (req, res) => {
    try {
        const { hour = 15, minute = 30 } = req.body;
        hkAutoTrade.startHKAutoTrade(hour, minute);
        res.json({ success: true, message: '港股自动交易已启动' });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 停止自动交易
router.post('/stop', async (req, res) => {
    try {
        hkAutoTrade.stopHKAutoTrade();
        res.json({ success: true, message: '港股自动交易已停止' });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 获取日报
router.get('/report', async (req, res) => {
    try {
        const report = await hkAutoTrade.getHKDailyReport();
        res.json({ success: true, data: report });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 更新持仓价格
router.post('/update-prices', async (req, res) => {
    try {
        await hkAutoTrade.updateHKPositions();
        res.json({ success: true, message: '价格更新完成' });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
exports.default = router;

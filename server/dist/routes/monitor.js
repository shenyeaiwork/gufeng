"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const router = (0, express_1.Router)();
// 获取实时交易状态
router.get('/status', async (req, res) => {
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
exports.default = router;

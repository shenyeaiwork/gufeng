"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentPositions = getCurrentPositions;
exports.weeklyRebalance = weeklyRebalance;
exports.monthlyRebalance = monthlyRebalance;
exports.generateRebalanceReport = generateRebalanceReport;
// 定期调仓服务
const client_1 = require("@prisma/client");
const signals_1 = require("./signals");
const prisma = new client_1.PrismaClient();
// 获取当前持仓
async function getCurrentPositions() {
    const account = await prisma.simAccount.findFirst({
        include: { positions: true }
    });
    if (!account)
        return [];
    return account.positions.map(p => ({
        code: p.stockCode,
        name: p.stockName,
        quantity: p.quantity,
        avgCost: p.avgCost,
        currentValue: (p.currentPrice || p.avgCost) * p.quantity,
        profit: ((p.currentPrice || p.avgCost) - p.avgCost) * p.quantity,
        profitPercent: ((p.currentPrice || p.avgCost) / p.avgCost - 1) * 100
    }));
}
// 周度调仓
async function weeklyRebalance() {
    console.log('[调仓] 开始周度调仓...');
    const date = new Date().toISOString().slice(0, 10);
    const beforePositions = await getCurrentPositions();
    const trades = [];
    // 1. 扫描信号
    const signals = await (0, signals_1.scanAllSignals)();
    const buySignals = signals.filter(s => s.type === 'buy');
    const sellSignals = signals.filter(s => s.type === 'sell');
    console.log(`[调仓] 买入信号: ${buySignals.length}, 卖出信号: ${sellSignals.length}`);
    // 2. 处理卖出信号
    for (const signal of sellSignals) {
        const pos = beforePositions.find(p => p.code === signal.code);
        if (pos) {
            // 减仓50%或清仓
            const sellQty = signal.strength === 'strong' ? pos.quantity : Math.floor(pos.quantity / 2);
            if (sellQty > 0) {
                trades.push({
                    action: 'sell',
                    code: signal.code,
                    name: signal.name,
                    quantity: sellQty,
                    price: signal.price,
                    reason: signal.reasons.join(', ')
                });
            }
        }
    }
    // 3. 处理买入信号 (需要现金)
    const account = await prisma.simAccount.findFirst();
    if (account && account.cash > 50000) {
        for (const signal of buySignals.slice(0, 2)) { // 最多买2只
            const existingPos = beforePositions.find(p => p.code === signal.code);
            if (!existingPos) {
                // 新买入，仓位5%
                const buyAmount = Math.min(account.cash * 0.05, account.cash / 2);
                const quantity = Math.floor(buyAmount / signal.price / 100) * 100;
                if (quantity > 0) {
                    trades.push({
                        action: 'buy',
                        code: signal.code,
                        name: signal.name,
                        quantity,
                        price: signal.price,
                        reason: signal.reasons.join(', ')
                    });
                }
            }
        }
    }
    // 4. 执行交易
    for (const trade of trades) {
        await executeTrade(trade);
    }
    // 5. 获取调仓后持仓
    const afterPositions = await getCurrentPositions();
    const log = {
        date,
        type: 'weekly',
        beforePositions,
        afterPositions,
        trades,
        reason: '周度信号驱动调仓'
    };
    // 保存日志
    await saveRebalanceLog(log);
    console.log(`[调仓] 完成，执行 ${trades.length} 笔交易`);
    return log;
}
// 月度再平衡
async function monthlyRebalance() {
    console.log('[调仓] 开始月度再平衡...');
    const date = new Date().toISOString().slice(0, 10);
    const beforePositions = await getCurrentPositions();
    const trades = [];
    // 目标配置
    const targetAllocation = {
        core: 0.40, // 核心蓝筹
        growth: 0.35, // 成长赛道
        signal: 0.25, // 信号驱动
    };
    // 计算当前总资产
    const account = await prisma.simAccount.findFirst();
    if (!account)
        throw new Error('账户不存在');
    const totalAsset = account.cash + beforePositions.reduce((sum, p) => sum + p.currentValue, 0);
    // TODO: 根据行业分类计算偏离度并调整
    const afterPositions = await getCurrentPositions();
    const log = {
        date,
        type: 'monthly',
        beforePositions,
        afterPositions,
        trades,
        reason: '月度组合再平衡'
    };
    await saveRebalanceLog(log);
    return log;
}
// 执行交易
async function executeTrade(trade) {
    const account = await prisma.simAccount.findFirst();
    if (!account)
        return;
    if (trade.action === 'buy') {
        const amount = trade.quantity * trade.price;
        await prisma.simAccount.update({
            where: { id: account.id },
            data: { cash: account.cash - amount }
        });
        const existing = await prisma.position.findUnique({
            where: { accountId_stockCode: { accountId: account.id, stockCode: trade.code } }
        });
        if (existing) {
            const newQty = existing.quantity + trade.quantity;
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
                    stockCode: trade.code,
                    stockName: trade.name,
                    quantity: trade.quantity,
                    avgCost: trade.price
                }
            });
        }
        await prisma.order.create({
            data: {
                accountId: account.id,
                stockCode: trade.code,
                stockName: trade.name,
                direction: 'buy',
                quantity: trade.quantity,
                price: trade.price,
                status: 'filled',
                filledPrice: trade.price,
                filledAt: new Date()
            }
        });
    }
    else {
        const amount = trade.quantity * trade.price;
        await prisma.simAccount.update({
            where: { id: account.id },
            data: { cash: account.cash + amount }
        });
        const pos = await prisma.position.findUnique({
            where: { accountId_stockCode: { accountId: account.id, stockCode: trade.code } }
        });
        if (pos) {
            const newQty = pos.quantity - trade.quantity;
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
        await prisma.order.create({
            data: {
                accountId: account.id,
                stockCode: trade.code,
                stockName: trade.name,
                direction: 'sell',
                quantity: trade.quantity,
                price: trade.price,
                status: 'filled',
                filledPrice: trade.price,
                filledAt: new Date()
            }
        });
    }
}
// 保存调仓日志
async function saveRebalanceLog(log) {
    const logPath = `/root/.openclaw/workspace/projects/gufeng/logs/rebalance-${log.date}.json`;
    const fs = require('fs');
    const path = require('path');
    const dir = path.dirname(logPath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
}
// 生成调仓报告
async function generateRebalanceReport(log) {
    const beforeTotal = log.beforePositions.reduce((sum, p) => sum + p.currentValue, 0);
    const afterTotal = log.afterPositions.reduce((sum, p) => sum + p.currentValue, 0);
    let report = `## 📊 ${log.type === 'weekly' ? '周度' : '月度'}调仓报告\n\n`;
    report += `**日期**: ${log.date}\n\n`;
    report += `### 调仓概览\n`;
    report += `- 调仓前市值: ${(beforeTotal / 10000).toFixed(2)}万\n`;
    report += `- 调仓后市值: ${(afterTotal / 10000).toFixed(2)}万\n`;
    report += `- 交易笔数: ${log.trades.length}\n\n`;
    if (log.trades.length > 0) {
        report += `### 交易明细\n`;
        for (const t of log.trades) {
            const emoji = t.action === 'buy' ? '📈' : '📉';
            report += `${emoji} **${t.action === 'buy' ? '买入' : '卖出'}** ${t.code} ${t.name}\n`;
            report += `   - 数量: ${t.quantity}股\n`;
            report += `   - 价格: ${t.price.toFixed(2)}\n`;
            report += `   - 原因: ${t.reason}\n\n`;
        }
    }
    if (log.afterPositions.length > 0) {
        report += `### 当前持仓\n`;
        report += `| 代码 | 名称 | 数量 | 成本 | 市值 | 盈亏 |\n`;
        report += `|------|------|------|------|------|------|\n`;
        for (const p of log.afterPositions) {
            report += `| ${p.code} | ${p.name} | ${p.quantity} | ${p.avgCost.toFixed(2)} | ${(p.currentValue / 10000).toFixed(2)}万 | ${p.profitPercent > 0 ? '+' : ''}${p.profitPercent.toFixed(2)}% |\n`;
        }
    }
    return report;
}

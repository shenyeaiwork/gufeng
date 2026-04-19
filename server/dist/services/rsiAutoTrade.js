"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkAndTrade = checkAndTrade;
exports.startAutoTrade = startAutoTrade;
exports.stopAutoTrade = stopAutoTrade;
// RSI自动交易服务
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
// RSI阈值配置
const RSI_BUY = 35; // RSI低于35买入
const RSI_SELL = 65; // RSI高于65卖出
// 交易配置
const TRADE_CONFIG = {
    stockCodes: ['NVDA', 'META', 'AMZN', 'TSLA'],
    tradeAmount: 10000, // 每次交易金额
};
// 计算RSI
function calculateRSI(closes) {
    if (closes.length < 15)
        return 50;
    let gains = 0, losses = 0;
    for (let i = 1; i < closes.length; i++) {
        const change = closes[i] - closes[i - 1];
        if (change > 0)
            gains += change;
        else
            losses -= change;
    }
    const avgGain = gains / 14;
    const avgLoss = losses / 14;
    return avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
}
// 获取模拟账户
async function getSimAccount() {
    let account = await prisma.simAccount.findFirst({ where: { name: 'RSI自动交易' } });
    if (!account) {
        account = await prisma.simAccount.create({
            data: {
                name: 'RSI自动交易',
                cash: 100000, // 初始资金
            }
        });
    }
    return account;
}
// 执行买入
async function executeBuy(stockCode, amount) {
    const stock = await prisma.stock.findUnique({ where: { code: stockCode } });
    if (!stock)
        return null;
    // 获取最新价格
    const kline = await prisma.kline.findFirst({
        where: { stockId: stock.id },
        orderBy: { date: 'desc' }
    });
    if (!kline)
        return null;
    const price = kline.close;
    const quantity = Math.floor(amount / price);
    if (quantity <= 0)
        return null;
    const account = await getSimAccount();
    // 创建持仓
    const position = await prisma.position.create({
        data: {
            accountId: account.id,
            stockCode,
            stockName: stock.name,
            quantity,
            avgCost: price,
            currentPrice: price
        }
    });
    console.log(`[RSI自动交易] 买入 ${stockCode} ${quantity}股 @ $${price}`);
    return position;
}
// 执行卖出
async function executeSell(stockCode) {
    const account = await getSimAccount();
    const position = await prisma.position.findFirst({
        where: { accountId: account.id, stockCode }
    });
    if (!position)
        return false;
    // 获取最新价格
    const stock = await prisma.stock.findUnique({ where: { code: stockCode } });
    const kline = await prisma.kline.findFirst({
        where: { stockId: stock.id },
        orderBy: { date: 'desc' }
    });
    if (!kline)
        return false;
    const price = kline.close;
    // 删除持仓
    await prisma.position.delete({ where: { id: position.id } });
    console.log(`[RSI自动交易] 卖出 ${stockCode} ${position.quantity}股 @ $${price}`);
    return true;
}
// 主函数：检查RSI信号并交易
async function checkAndTrade() {
    console.log('[RSI自动交易] 检查RSI信号...');
    const signals = [];
    const account = await getSimAccount();
    for (const code of TRADE_CONFIG.stockCodes) {
        const stock = await prisma.stock.findUnique({ where: { code } });
        if (!stock)
            continue;
        const klines = await prisma.kline.findMany({
            where: { stockId: stock.id },
            orderBy: { date: 'desc' },
            take: 20
        });
        if (klines.length < 15)
            continue;
        const closes = klines.reverse().map(k => k.close);
        const rsi = calculateRSI(closes);
        const currentPrice = klines[klines.length - 1].close;
        // 检查是否有持仓
        const position = await prisma.position.findFirst({
            where: { accountId: account.id, stockCode: code }
        });
        let action = '持有';
        let actionType = 'hold';
        // 卖出信号
        if (position && rsi > RSI_SELL) {
            await executeSell(code);
            action = '卖出';
            actionType = 'sell';
        }
        // 买入信号
        else if (!position && rsi < RSI_BUY) {
            await executeBuy(code, TRADE_CONFIG.tradeAmount);
            action = '买入';
            actionType = 'buy';
        }
        signals.push({
            code,
            name: stock.name,
            rsi: Math.round(rsi * 100) / 100,
            price: currentPrice,
            hasPosition: !!position,
            action,
            actionType
        });
    }
    return signals;
}
// 定时执行
let intervalId = null;
function startAutoTrade(intervalMinutes = 60) {
    if (intervalId) {
        console.log('[RSI自动交易] 已启动');
        return;
    }
    // 立即执行一次
    checkAndTrade();
    // 设置定时执行
    intervalId = setInterval(() => {
        checkAndTrade();
    }, intervalMinutes * 60 * 1000);
    console.log(`[RSI自动交易] 已启动，每${intervalMinutes}分钟执行一次`);
}
function stopAutoTrade() {
    if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
        console.log('[RSI自动交易] 已停止');
    }
}

"use strict";
/**
 * 港股自动交易服务
 * 支持策略：ma_cross_hk（均线金叉策略）、grid_hk（网格策略）
 * 数据源：东方财富
 * 交易接口：模拟交易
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
exports.STRATEGY_CONFIG = exports.HK_ACCOUNT_CONFIG = void 0;
exports.initHKAccount = initHKAccount;
exports.getHKAccount = getHKAccount;
exports.getHKPosition = getHKPosition;
exports.getAllHKPositions = getAllHKPositions;
exports.executeHKBuy = executeHKBuy;
exports.executeHKSell = executeHKSell;
exports.checkStockSignal = checkStockSignal;
exports.checkAllHKSignals = checkAllHKSignals;
exports.runHKAutoTrade = runHKAutoTrade;
exports.updateHKPositions = updateHKPositions;
exports.startHKAutoTrade = startHKAutoTrade;
exports.stopHKAutoTrade = stopHKAutoTrade;
exports.getHKDailyReport = getHKDailyReport;
const client_1 = require("@prisma/client");
const fetcher_1 = require("../data/fetcher");
const simStocks_1 = require("../config/simStocks");
const prisma = new client_1.PrismaClient();
// ==================== 配置 ====================
// 港股自动交易账户配置
exports.HK_ACCOUNT_CONFIG = {
    name: '港股自动交易',
    market: 'HK',
    initialCash: 1000000 // 初始资金100万港币
};
// 策略配置
exports.STRATEGY_CONFIG = {
    ma_cross_hk: {
        name: '均线金叉策略',
        maShort: 5, // 短期均线周期
        maLong: 20, // 长期均线周期
        stopLoss: 0.15 // 止损比例 15%
    },
    grid_hk: {
        name: '网格策略',
        gridSpacing: 0.04, // 网格间距 4%
        gridLevels: 5, // 网格层数
        stopLoss: 0.10 // 止损比例 10%
    }
};
// ==================== 策略信号计算 ====================
/**
 * 计算移动平均线
 */
function calculateMA(closes, period) {
    if (closes.length < period)
        return null;
    const sum = closes.slice(-period).reduce((a, b) => a + b, 0);
    return sum / period;
}
/**
 * 均线金叉策略信号
 * - 买入：短期均线从下向上穿越长期均线，且价格站在20日均线上
 * - 卖出：短期均线从上向下穿越长期均线
 */
function maCrossSignal(klines) {
    if (klines.length < 25)
        return null;
    const closes = klines.map(k => k.close);
    const config = exports.STRATEGY_CONFIG.ma_cross_hk;
    // 计算当前均线
    const maShort = calculateMA(closes, config.maShort);
    const maLong = calculateMA(closes, config.maLong);
    const ma20 = calculateMA(closes, 20);
    // 计算前一日均线
    const prevCloses = closes.slice(0, -1);
    const prevMaShort = calculateMA(prevCloses, config.maShort);
    const prevMaLong = calculateMA(prevCloses, config.maLong);
    if (!maShort || !maLong || !prevMaShort || !prevMaLong)
        return null;
    const currentPrice = closes[closes.length - 1];
    // 金叉买入信号
    if (prevMaShort <= prevMaLong && maShort > maLong && ma20 && currentPrice > ma20) {
        return 'buy';
    }
    // 死叉卖出信号
    if (prevMaShort >= prevMaLong && maShort < maLong) {
        return 'sell';
    }
    return null;
}
/**
 * 网格策略信号
 * - 买入：价格跌破网格线下轨
 * - 卖出：价格突破网格线上轨
 */
function gridSignal(klines, position) {
    if (klines.length < 10)
        return null;
    const closes = klines.map(k => k.close);
    const currentPrice = closes[closes.length - 1];
    const config = exports.STRATEGY_CONFIG.grid_hk;
    // 计算基准价格（使用最近20日均价）
    const basePrice = closes.slice(-20).reduce((a, b) => a + b, 0) / 20;
    // 计算网格价格
    const gridBottom = basePrice * (1 - config.gridSpacing * config.gridLevels / 2);
    const gridTop = basePrice * (1 + config.gridSpacing * config.gridLevels / 2);
    if (!position) {
        // 无持仓，价格在底部区域时买入
        if (currentPrice <= gridBottom * 1.02) {
            return 'buy';
        }
    }
    else {
        // 有持仓，检查是否触发卖出
        const profitPercent = (currentPrice - position.avgCost) / position.avgCost;
        // 获利达到网格间距倍数时卖出
        if (profitPercent >= config.gridSpacing) {
            return 'sell';
        }
        // 止损卖出
        if (profitPercent <= -config.stopLoss) {
            return 'sell';
        }
    }
    return null;
}
/**
 * 获取股票实时价格（通过东方财富）
 */
async function getHKRealPrice(code) {
    try {
        // 港股代码格式转换
        const hkCode = code.replace('.HK', '');
        const symbol = `hk${hkCode.padStart(5, '0')}`;
        const url = `https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?_var=kline_dayqfq&param=${symbol},day,,,1,qfq`;
        const { default: axios } = await Promise.resolve().then(() => __importStar(require('axios')));
        const res = await axios.get(url);
        const text = res.data;
        const jsonStr = text.replace(/^kline_dayqfq=/, '');
        const data = JSON.parse(jsonStr);
        if (data?.data?.[symbol]?.day?.[0]) {
            return parseFloat(data.data[symbol].day[0][2]);
        }
        return null;
    }
    catch (error) {
        console.error(`[港股自动交易] 获取价格失败 ${code}:`, error);
        return null;
    }
}
// ==================== 账户管理 ====================
/**
 * 初始化港股模拟账户
 */
async function initHKAccount() {
    console.log('📊 初始化港股模拟账户...');
    let account = await prisma.simAccount.findFirst({ where: { market: 'HK' } });
    if (!account) {
        account = await prisma.simAccount.create({
            data: {
                name: exports.HK_ACCOUNT_CONFIG.name,
                market: exports.HK_ACCOUNT_CONFIG.market,
                cash: exports.HK_ACCOUNT_CONFIG.initialCash,
                totalAsset: exports.HK_ACCOUNT_CONFIG.initialCash
            }
        });
        console.log(`✅ 创建港股账户: ${exports.HK_ACCOUNT_CONFIG.initialCash.toLocaleString()} HKD`);
    }
    else {
        console.log(`📱 已有港股账户: ${account.name}, 现金: ${account.cash.toLocaleString()} HKD`);
    }
    return account;
}
/**
 * 获取港股账户
 */
async function getHKAccount() {
    let account = await prisma.simAccount.findFirst({ where: { market: 'HK' } });
    if (!account) {
        account = await initHKAccount();
    }
    return account;
}
/**
 * 获取港股持仓
 */
async function getHKPosition(stockCode) {
    const account = await getHKAccount();
    return await prisma.simPosition.findFirst({
        where: { accountId: account.id, stockCode }
    });
}
/**
 * 获取所有港股持仓
 */
async function getAllHKPositions() {
    const account = await getHKAccount();
    return await prisma.simPosition.findMany({
        where: { accountId: account.id }
    });
}
// ==================== 交易执行 ====================
/**
 * 执行买入
 */
async function executeHKBuy(stockCode, stockName, price, amount) {
    const account = await getHKAccount();
    // 计算可买入数量（整手）
    const quantity = Math.floor(amount / price / 100) * 100;
    if (quantity <= 0 || account.cash < price * quantity) {
        return { success: false, error: '余额不足' };
    }
    try {
        // 检查是否已有持仓
        const existing = await prisma.simPosition.findFirst({
            where: { accountId: account.id, stockCode }
        });
        const totalCost = price * quantity;
        if (existing) {
            // 加仓
            const newQty = existing.quantity + quantity;
            const newAvgCost = (existing.avgCost * existing.quantity + totalCost) / newQty;
            await prisma.simPosition.update({
                where: { id: existing.id },
                data: { quantity: newQty, avgCost: newAvgCost, currentPrice: price }
            });
        }
        else {
            // 新建持仓
            await prisma.simPosition.create({
                data: {
                    accountId: account.id,
                    stockCode,
                    stockName,
                    quantity,
                    avgCost: price,
                    currentPrice: price
                }
            });
        }
        // 扣减现金
        await prisma.simAccount.update({
            where: { id: account.id },
            data: { cash: account.cash - totalCost }
        });
        console.log(`✅ [港股买入] ${stockCode} ${stockName} × ${quantity} @ HK$${price}`);
        return { success: true, quantity };
    }
    catch (error) {
        console.error(`❌ [港股买入失败] ${stockCode}:`, error);
        return { success: false, error: String(error) };
    }
}
/**
 * 执行卖出
 */
async function executeHKSell(stockCode, quantity) {
    const account = await getHKAccount();
    const position = await prisma.simPosition.findFirst({
        where: { accountId: account.id, stockCode }
    });
    if (!position) {
        return { success: false, error: '无持仓' };
    }
    const sellQty = quantity || position.quantity;
    if (sellQty > position.quantity) {
        return { success: false, error: '持仓不足' };
    }
    try {
        const price = position.currentPrice || position.avgCost;
        const totalRevenue = price * sellQty;
        if (sellQty === position.quantity) {
            // 全部卖出
            await prisma.simPosition.delete({ where: { id: position.id } });
        }
        else {
            // 部分卖出
            await prisma.simPosition.update({
                where: { id: position.id },
                data: { quantity: position.quantity - sellQty }
            });
        }
        // 增加现金
        await prisma.simAccount.update({
            where: { id: account.id },
            data: { cash: account.cash + totalRevenue }
        });
        console.log(`✅ [港股卖出] ${stockCode} ${position.stockName} × ${sellQty} @ HK$${price}`);
        return { success: true };
    }
    catch (error) {
        console.error(`❌ [港股卖出失败] ${stockCode}:`, error);
        return { success: false, error: String(error) };
    }
}
// ==================== 信号检查 ====================
/**
 * 检查单只股票的交易信号
 */
async function checkStockSignal(stock) {
    const { code, name, strategy, allocation } = stock;
    // 获取港股K线数据（最近60天）
    const hkCode = code.replace('.HK', '');
    const klines = await (0, fetcher_1.fetchHKKline)(hkCode, 60);
    if (klines.length < 30) {
        return {
            stockCode: code,
            stockName: name,
            strategy,
            signal: 'hold',
            price: 0,
            reason: '数据不足',
            confidence: 0
        };
    }
    // 获取当前价格
    const price = klines[klines.length - 1].close;
    // 获取持仓状态
    const position = await getHKPosition(code);
    // 根据策略计算信号
    let signal = null;
    let reason = '';
    let confidence = 0;
    if (strategy === 'ma_cross' || strategy === 'ma_cross_hk') {
        const maSignal = maCrossSignal(klines);
        signal = maSignal;
        if (maSignal === 'buy') {
            reason = '均线金叉，买入信号';
            confidence = 0.75;
        }
        else if (maSignal === 'sell') {
            reason = '均线死叉，卖出信号';
            confidence = 0.8;
        }
        else {
            reason = '无信号';
            confidence = 0.5;
        }
    }
    else if (strategy === 'blue_chip_grid' || strategy === 'grid_hk') {
        const gridSignalResult = gridSignal(klines, position ? { quantity: position.quantity, avgCost: position.avgCost } : null);
        signal = gridSignalResult;
        if (gridSignalResult === 'buy') {
            reason = '价格触及网格底部，买入信号';
            confidence = 0.7;
        }
        else if (gridSignalResult === 'sell') {
            reason = '价格触及网格顶部或止损，卖出信号';
            confidence = 0.85;
        }
        else {
            reason = '无信号';
            confidence = 0.5;
        }
    }
    else {
        // 默认使用均线策略
        const maSignal = maCrossSignal(klines);
        signal = maSignal;
        reason = maSignal === 'buy' ? '均线金叉' : maSignal === 'sell' ? '均线死叉' : '无信号';
        confidence = maSignal ? 0.7 : 0.5;
    }
    // 如果有持仓，检查止损
    if (position && price > 0) {
        const profitPercent = (price - position.avgCost) / position.avgCost;
        const config = exports.STRATEGY_CONFIG.ma_cross_hk;
        if (profitPercent <= -config.stopLoss) {
            signal = 'sell';
            reason = `触发止损 ${(profitPercent * 100).toFixed(1)}%`;
            confidence = 0.9;
        }
    }
    return {
        stockCode: code,
        stockName: name,
        strategy,
        signal,
        price,
        reason,
        confidence
    };
}
/**
 * 检查所有港股标的信号
 */
async function checkAllHKSignals() {
    console.log('🔔 检查港股交易信号...');
    const signals = [];
    for (const stock of simStocks_1.HK_STOCKS) {
        try {
            const result = await checkStockSignal(stock);
            signals.push(result);
            if (result.signal && result.signal !== 'hold') {
                console.log(`📊 ${result.stockCode} ${result.stockName}: ${result.signal} @ HK$${result.price} (${result.reason})`);
            }
        }
        catch (error) {
            console.error(`❌ 检查信号失败 ${stock.code}:`, error);
        }
    }
    return signals;
}
// ==================== 自动交易主流程 ====================
/**
 * 港股自动交易主流程
 */
async function runHKAutoTrade() {
    console.log('\n🚀 开始港股自动交易检查...');
    // 1. 初始化账户
    const account = await getHKAccount();
    // 2. 检查所有信号
    const signals = await checkAllHKSignals();
    // 3. 执行交易
    const trades = [];
    for (const signal of signals) {
        if (!signal.signal || signal.signal === 'hold' || signal.price <= 0) {
            continue;
        }
        // 检查是否已执行过（避免重复）
        const today = new Date().toISOString().split('T')[0];
        const existingOrder = await prisma.tradeSignal.findFirst({
            where: {
                stockCode: signal.stockCode,
                createdAt: { gte: new Date(today) }
            }
        });
        if (existingOrder && existingOrder.status === 'executed') {
            console.log(`⏭️ 跳过 ${signal.stockCode}: 今日已执行`);
            continue;
        }
        // 保存信号
        const savedSignal = await prisma.tradeSignal.create({
            data: {
                stockCode: signal.stockCode,
                stockName: signal.stockName,
                action: signal.signal === 'buy' ? 'BUY' : 'SELL',
                strategy: signal.strategy,
                price: signal.price,
                quantity: signal.signal === 'buy' ? Math.floor(signal.allocation || 100000 / signal.price / 100) * 100 : 0,
                reason: signal.reason,
                confidence: signal.confidence,
                status: 'pending'
            }
        });
        // 执行交易
        let tradeResult = { success: false };
        if (signal.signal === 'buy') {
            // 计算买入金额（使用配置的单笔投资额或账户剩余资金的50%）
            const allocation = signal.allocation || 100000;
            const amount = Math.min(allocation, account.cash * 0.5);
            tradeResult = await executeHKBuy(signal.stockCode, signal.stockName, signal.price, amount);
        }
        else if (signal.signal === 'sell') {
            tradeResult = await executeHKSell(signal.stockCode);
        }
        // 更新信号状态
        if (tradeResult.success) {
            await prisma.tradeSignal.update({
                where: { id: savedSignal.id },
                data: { status: 'executed', executedAt: new Date() }
            });
            trades.push({ signal, result: tradeResult });
        }
    }
    // 4. 更新持仓价格
    await updateHKPositions();
    // 5. 获取最新账户状态
    const updatedAccount = await getHKAccount();
    console.log('\n✅ 港股自动交易完成!');
    console.log(`- 检查标的: ${signals.length}`);
    console.log(`- 执行交易: ${trades.length}`);
    console.log(`- 账户现金: HK$${updatedAccount.cash.toLocaleString()}`);
    return { signals, trades, account: updatedAccount };
}
/**
 * 更新港股持仓价格
 */
async function updateHKPositions() {
    console.log('📊 更新港股持仓价格...');
    const positions = await getAllHKPositions();
    for (const pos of positions) {
        const hkCode = pos.stockCode.replace('.HK', '');
        const klines = await (0, fetcher_1.fetchHKKline)(hkCode, 1);
        if (klines.length > 0) {
            const currentPrice = klines[0].close;
            await prisma.simPosition.update({
                where: { id: pos.id },
                data: { currentPrice }
            });
        }
    }
    // 更新账户总资产
    const account = await getHKAccount();
    const accountPositions = await getAllHKPositions();
    const positionValue = accountPositions.reduce((sum, p) => sum + (p.currentPrice || 0) * p.quantity, 0);
    await prisma.simAccount.update({
        where: { id: account.id },
        data: { totalAsset: account.cash + positionValue }
    });
    console.log('✅ 价格更新完成');
}
// ==================== 定时任务 ====================
let autoTradeInterval = null;
/**
 * 启动港股自动交易定时任务
 * @param hour 定时执行的小时（默认15:30港股收盘后）
 * @param minute 分钟
 */
function startHKAutoTrade(hour = 15, minute = 30) {
    if (autoTradeInterval) {
        console.log('[港股自动交易] 定时任务已启动');
        return;
    }
    // 立即执行一次
    runHKAutoTrade();
    // 设置每日定时执行
    const checkInterval = 60 * 60 * 1000; // 每小时检查一次
    autoTradeInterval = setInterval(() => {
        const now = new Date();
        const targetTime = new Date(now);
        targetTime.setHours(hour, minute, 0, 0);
        // 如果当前时间已过目标时间，找下一个目标时间
        if (now > targetTime) {
            targetTime.setDate(targetTime.getDate() + 1);
        }
        const delay = targetTime.getTime() - now.getTime();
        setTimeout(() => {
            runHKAutoTrade();
        }, delay);
        console.log(`[港股自动交易] 下次执行: ${targetTime.toLocaleString('zh-CN')}`);
    }, checkInterval);
    console.log(`[港股自动交易] 已启动，每小时检查信号，目标执行时间 ${hour}:${minute.toString().padStart(2, '0')}`);
}
/**
 * 停止港股自动交易
 */
function stopHKAutoTrade() {
    if (autoTradeInterval) {
        clearInterval(autoTradeInterval);
        autoTradeInterval = null;
        console.log('[港股自动交易] 已停止');
    }
}
/**
 * 获取港股账户报表
 */
async function getHKDailyReport() {
    const account = await getHKAccount();
    const positions = await getAllHKPositions();
    const initialCash = exports.HK_ACCOUNT_CONFIG.initialCash;
    const profit = (account.totalAsset || 0) - initialCash;
    const profitPercent = (profit / initialCash) * 100;
    return {
        date: new Date().toLocaleDateString('zh-CN'),
        time: new Date().toLocaleTimeString('zh-CN'),
        account: {
            name: account.name,
            cash: account.cash,
            totalAsset: account.totalAsset,
            profit,
            profitPercent
        },
        positions: positions.map(p => ({
            code: p.stockCode,
            name: p.stockName,
            quantity: p.quantity,
            avgCost: p.avgCost,
            currentPrice: p.currentPrice,
            profit: (p.currentPrice - p.avgCost) * p.quantity,
            profitPercent: ((p.currentPrice / p.avgCost) - 1) * 100
        })),
        summary: {
            totalValue: account.totalAsset || account.cash,
            profit,
            profitPercent,
            positionCount: positions.length
        }
    };
}
exports.default = {
    initHKAccount,
    getHKAccount,
    getHKPosition,
    getAllHKPositions,
    executeHKBuy,
    executeHKSell,
    checkStockSignal,
    checkAllHKSignals,
    runHKAutoTrade,
    updateHKPositions,
    startHKAutoTrade,
    stopHKAutoTrade,
    getHKDailyReport
};

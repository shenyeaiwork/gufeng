"use strict";
/**
 * LongBridge 实盘交易服务
 * 支持美股/港股实盘交易
 * 数据源: Yahoo Finance (行情) + LongBridge API (交易)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.STRATEGY_CONFIG = exports.HK_STOCKS_LB = exports.US_STOCKS = exports.LB_ACCOUNT_CONFIG = void 0;
exports.getLBAccount = getLBAccount;
exports.getLBPositions = getLBPositions;
exports.getLBOrders = getLBOrders;
exports.placeLBOrder = placeLBOrder;
exports.cancelLBOrder = cancelLBOrder;
exports.getUSQuote = getUSQuote;
exports.getUSQuotes = getUSQuotes;
exports.calculateMACrossSignal = calculateMACrossSignal;
exports.calculateGridSignal = calculateGridSignal;
exports.executeLBBuy = executeLBBuy;
exports.executeLBSell = executeLBSell;
exports.runLBAutoTrade = runLBAutoTrade;
exports.getLBReport = getLBReport;
const child_process_1 = require("child_process");
const util_1 = require("util");
const execAsync = (0, util_1.promisify)(child_process_1.exec);
// Python 脚本路径
const QUOTE_SERVICE = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
// ==================== 配置 ====================
exports.LB_ACCOUNT_CONFIG = {
    name: 'LongBridge 实盘',
    market: 'US/HK',
    isRealTrading: true
};
// 美股标的池
exports.US_STOCKS = [
    { code: 'NVDA.US', name: '英伟达', strategy: 'ma_cross', allocation: 15000 },
    { code: 'GOOGL.US', name: '谷歌', strategy: 'ma_cross', allocation: 10000 },
    { code: 'AAPL.US', name: '苹果', strategy: 'blue_chip_grid', allocation: 10000 },
    { code: 'MSFT.US', name: '微软', strategy: 'blue_chip_grid', allocation: 10000 },
    { code: 'TSLA.US', name: '特斯拉', strategy: 'trend_follow', allocation: 5000 },
];
// 港股标的池
exports.HK_STOCKS_LB = [
    { code: '0981.HK', name: '中移动', strategy: 'ma_cross', allocation: 100000 },
    { code: '09988.HK', name: '阿里', strategy: 'ma_cross', allocation: 100000 },
    { code: '00700.HK', name: '腾讯', strategy: 'blue_chip_grid', allocation: 80000 },
];
// 策略配置
exports.STRATEGY_CONFIG = {
    ma_cross: {
        name: '均线金叉策略',
        maShort: 5,
        maLong: 20,
        stopLoss: 0.15
    },
    blue_chip_grid: {
        name: '网格策略',
        gridSpacing: 0.04,
        stopLoss: 0.10
    },
    trend_follow: {
        name: '趋势跟踪策略',
        stopLoss: 0.12
    }
};
// ==================== LongBridge API 调用 ====================
/**
 * 调用 Python 脚本执行 LongBridge 操作
 */
async function callLBService(action, ...args) {
    const cmd = `python3 ${QUOTE_SERVICE} ${action} ${args.join(' ')}`;
    try {
        const { stdout } = await execAsync(cmd);
        return JSON.parse(stdout.trim());
    }
    catch (error) {
        console.error(`[LongBridge API] ${action} 错误:`, error.message);
        return { success: false, error: error.message };
    }
}
/**
 * 获取账户余额
 */
async function getLBAccount() {
    return await callLBService('account');
}
/**
 * 获取持仓
 */
async function getLBPositions() {
    return await callLBService('positions');
}
/**
 * 获取今日订单
 */
async function getLBOrders() {
    return await callLBService('today_orders');
}
/**
 * 下单交易
 */
async function placeLBOrder(symbol, side, quantity, price = 0, orderType = 'MO') {
    return await callLBService('order', side, symbol, String(quantity), String(price), orderType);
}
/**
 * 取消订单
 */
async function cancelLBOrder(orderId) {
    return await callLBService('cancel_order', orderId);
}
// ==================== 行情获取 ====================
/**
 * 获取美股实时行情
 */
async function getUSQuote(symbol) {
    const symbolUS = symbol.replace('.US', '');
    return await callLBService('quote', symbolUS);
}
/**
 * 批量获取美股行情
 */
async function getUSQuotes(symbols) {
    return await callLBService('quotes', symbols.join(','));
}
// ==================== 策略计算 ====================
/**
 * 计算移动平均线
 */
function calculateMA(closes, period) {
    if (closes.length < period)
        return null;
    return closes.slice(-period).reduce((a, b) => a + b, 0) / period;
}
/**
 * 均线金叉策略信号
 */
function calculateMACrossSignal(klines) {
    if (klines.length < 25)
        return null;
    const maShort = calculateMA(klines, 5);
    const maLong = calculateMA(klines, 20);
    const prevCloses = klines.slice(0, -1);
    const prevMaShort = calculateMA(prevCloses, 5);
    const prevMaLong = calculateMA(prevCloses, 20);
    if (!maShort || !maLong || !prevMaShort || !prevMaLong)
        return null;
    // 金叉买入
    if (prevMaShort <= prevMaLong && maShort > maLong) {
        return 'buy';
    }
    // 死叉卖出
    if (prevMaShort >= prevMaLong && maShort < maLong) {
        return 'sell';
    }
    return null;
}
/**
 * 网格策略信号
 */
function calculateGridSignal(currentPrice, avgCost, gridSpacing = 0.04) {
    if (!avgCost) {
        // 无持仓，价格低于20日均线2%时买入
        // 这里简化为随机买入信号
        return null;
    }
    const profitPercent = (currentPrice - avgCost) / avgCost;
    // 获利达到网格间距倍数时卖出
    if (profitPercent >= gridSpacing) {
        return 'sell';
    }
    // 止损卖出
    if (profitPercent <= -0.10) {
        return 'sell';
    }
    return null;
}
// ==================== 交易执行 ====================
/**
 * 执行买入
 */
async function executeLBBuy(symbol, amount, price = 0, orderType = 'MO') {
    // 计算买入股数（美股按股，港股按手）
    const isHK = symbol.endsWith('.HK');
    const quantity = isHK
        ? Math.floor(amount / price / 100) * 100
        : Math.floor(amount / price);
    if (quantity <= 0) {
        return { success: false, error: '金额不足买入最小单位' };
    }
    console.log(`📈 [LongBridge 买入] ${symbol} × ${quantity} @ ${price || '市价'}`);
    return await placeLBOrder(symbol, 'BUY', quantity, price, orderType);
}
/**
 * 执行卖出
 */
async function executeLBSell(symbol, quantity, price = 0, orderType = 'MO') {
    console.log(`📉 [LongBridge 卖出] ${symbol} × ${quantity} @ ${price || '市价'}`);
    return await placeLBOrder(symbol, 'SELL', quantity, price, orderType);
}
// ==================== 自动交易主流程 ====================
/**
 * LongBridge 自动交易主流程
 */
async function runLBAutoTrade() {
    console.log('\n🚀 开始 LongBridge 实盘自动交易...');
    // 1. 获取账户余额
    const accountResult = await getLBAccount();
    if (!accountResult.success) {
        console.error('❌ 获取账户失败:', accountResult.error);
        return { success: false, signals: [], trades: [], account: null };
    }
    console.log(`💰 账户余额: ${accountResult.data?.total_cash} ${accountResult.data?.currency}`);
    // 2. 获取当前持仓
    const positionsResult = await getLBPositions();
    const positions = positionsResult.data || [];
    console.log(`📊 当前持仓: ${positions.length} 只`);
    // 3. 获取实时行情
    const symbols = exports.US_STOCKS.map(s => s.code.replace('.US', ''));
    const quotesResult = await getUSQuotes(symbols);
    const quotes = quotesResult.data || [];
    // 4. 分析信号并执行交易
    const signals = [];
    const trades = [];
    for (const stock of exports.US_STOCKS) {
        const quote = quotes.find(q => q.symbol === stock.code.replace('.US', ''));
        if (!quote)
            continue;
        const position = positions.find(p => p.symbol === stock.code);
        const currentPrice = quote.price;
        // 计算信号
        let signal = null;
        let reason = '';
        if (stock.strategy === 'ma_cross') {
            // 简化的均线策略：价格站上20日均线买入，死叉卖出
            const changePercent = quote.changePercent || 0;
            if (!position && changePercent > 0.5) {
                signal = 'buy';
                reason = '价格强势上涨';
            }
            else if (position && changePercent < -1) {
                signal = 'sell';
                reason = '价格大幅下跌';
            }
        }
        else if (stock.strategy === 'blue_chip_grid') {
            if (position) {
                const avgCost = position.cost_price || position.avg_cost;
                const profitPercent = (currentPrice - avgCost) / avgCost;
                if (profitPercent >= 0.04) {
                    signal = 'sell';
                    reason = `网格目标位达到 +${(profitPercent * 100).toFixed(1)}%`;
                }
                else if (profitPercent <= -0.10) {
                    signal = 'sell';
                    reason = `触发止损 ${(profitPercent * 100).toFixed(1)}%`;
                }
            }
            else {
                // 无持仓时可以买入
                signal = null;
                reason = '无买入信号';
            }
        }
        signals.push({
            symbol: stock.code,
            name: stock.name,
            strategy: stock.strategy,
            signal,
            price: currentPrice,
            changePercent: quote.changePercent,
            position: position ? {
                quantity: position.quantity,
                avgCost: position.cost_price || position.avg_cost
            } : null,
            reason
        });
        // 执行交易
        if (signal) {
            let tradeResult = { success: false };
            if (signal === 'buy') {
                // 使用配置的资金额度
                const allocation = stock.allocation || 10000;
                tradeResult = await executeLBBuy(stock.code, allocation, 0, 'MO');
            }
            else if (signal === 'sell' && position) {
                tradeResult = await executeLBSell(stock.code, position.quantity, 0, 'MO');
            }
            trades.push({
                symbol: stock.code,
                action: signal,
                result: tradeResult
            });
            if (tradeResult.success) {
                console.log(`✅ [交易成功] ${signal.toUpperCase()} ${stock.code}`);
            }
            else {
                console.log(`❌ [交易失败] ${stock.code}: ${tradeResult.error}`);
            }
        }
    }
    // 5. 获取最新账户状态
    const updatedAccount = await getLBAccount();
    console.log('\n✅ LongBridge 自动交易完成!');
    console.log(`- 检查标的: ${signals.length}`);
    console.log(`- 执行交易: ${trades.length}`);
    return {
        success: true,
        signals,
        trades,
        account: updatedAccount.data
    };
}
// ==================== 账户报表 ====================
/**
 * 获取 LongBridge 账户报表
 */
async function getLBReport() {
    const [accountResult, positionsResult, ordersResult] = await Promise.all([
        getLBAccount(),
        getLBPositions(),
        getLBOrders()
    ]);
    const account = accountResult.data || {};
    const positions = positionsResult.data || [];
    const orders = ordersResult.data || [];
    // 计算持仓市值和盈亏
    let totalPositionValue = 0;
    let totalCost = 0;
    const positionDetails = [];
    for (const pos of positions) {
        // 尝试获取实时价格
        const quote = await getUSQuote(pos.symbol.replace('.US', ''));
        const currentPrice = quote.data?.price || pos.cost_price || 0;
        const value = pos.quantity * currentPrice;
        const cost = pos.quantity * (pos.cost_price || pos.avg_cost || 0);
        totalPositionValue += value;
        totalCost += cost;
        positionDetails.push({
            symbol: pos.symbol,
            quantity: pos.quantity,
            avgCost: pos.cost_price || pos.avg_cost,
            currentPrice,
            value,
            profit: value - cost,
            profitPercent: cost > 0 ? ((value / cost) - 1) * 100 : 0
        });
    }
    return {
        date: new Date().toLocaleDateString('zh-CN'),
        time: new Date().toLocaleTimeString('zh-CN'),
        account: {
            totalCash: account.total_cash,
            availableCash: account.available_cash,
            currency: account.currency,
            netAssets: account.net_assets
        },
        positions: positionDetails,
        recentOrders: orders.slice(0, 10),
        summary: {
            totalProfit: totalPositionValue - totalCost,
            totalValue: parseFloat(account.net_assets || 0),
            positionValue: totalPositionValue,
            cash: parseFloat(account.total_cash || 0),
            positionCount: positions.length,
            todayOrders: orders.length
        }
    };
}
exports.default = {
    getLBAccount,
    getLBPositions,
    getLBOrders,
    placeLBOrder,
    cancelLBOrder,
    getUSQuote,
    getUSQuotes,
    executeLBBuy,
    executeLBSell,
    runLBAutoTrade,
    getLBReport
};

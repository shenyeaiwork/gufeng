"use strict";
/**
 * 模拟盘交易服务 v2
 * 支持10个标的（6个A股 + 4个美股）
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIM_ACCOUNT_CONFIG = void 0;
exports.initSimAccounts = initSimAccounts;
exports.generateDailySignals = generateDailySignals;
exports.executeAllPendingSignals = executeAllPendingSignals;
exports.executeSimTrade = executeSimTrade;
exports.updateAllPositionPrices = updateAllPositionPrices;
exports.getSimDailyReport = getSimDailyReport;
exports.runSimTrading = runSimTrading;
const client_1 = require("@prisma/client");
const simStocks_1 = require("../config/simStocks");
const prisma = new client_1.PrismaClient();
// 模拟账户配置
exports.SIM_ACCOUNT_CONFIG = {
    CN: { name: 'A股模拟账户', initialCash: 1000000, market: 'CN' },
    US: { name: '美股模拟账户', initialCash: 500000, market: 'US' }
};
/**
 * 初始化模拟账户
 */
async function initSimAccounts() {
    console.log('📊 初始化模拟账户...');
    for (const [market, config] of Object.entries(exports.SIM_ACCOUNT_CONFIG)) {
        let account = await prisma.simAccount.findFirst({ where: { market } });
        if (!account) {
            account = await prisma.simAccount.create({
                data: { name: config.name, market, cash: config.initialCash, totalAsset: config.initialCash }
            });
            console.log(`✅ 创建${config.name}: ${config.initialCash.toLocaleString()}`);
        }
        else {
            // 重置账户
            await prisma.simAccount.update({
                where: { id: account.id },
                data: { cash: config.initialCash, totalAsset: config.initialCash }
            });
            // 清空持仓
            await prisma.simPosition.deleteMany({ where: { accountId: account.id } });
            console.log(`🔄 重置${config.name}`);
        }
    }
    return true;
}
/**
 * 生成每日交易信号（全标的）
 */
async function generateDailySignals() {
    console.log('🔔 生成每日交易信号...');
    const signals = [];
    const dayOfWeek = new Date().getDay();
    // A股信号（周一到周五）
    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
        const cnAccount = await prisma.simAccount.findFirst({ where: { market: 'CN' } });
        if (!cnAccount)
            return signals;
        for (const stock of simStocks_1.CN_STOCKS) {
            const price = (0, simStocks_1.getMockPrice)(stock.code);
            const position = await prisma.simPosition.findFirst({
                where: { accountId: cnAccount.id, stockCode: stock.code }
            });
            if (!position) {
                // 首次建仓
                const quantity = Math.floor(stock.allocation / price / 100) * 100;
                if (quantity > 0 && cnAccount.cash >= quantity * price) {
                    signals.push({
                        market: 'CN',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'BUY',
                        strategy: stock.strategy,
                        price,
                        quantity,
                        reason: `${stock.strategy === 'blue_chip_grid' ? '网格策略' : '趋势策略'}：首次建仓`,
                        confidence: 0.75
                    });
                }
            }
            else {
                // 已有持仓，检查是否需要卖出
                if (stock.strategy === 'blue_chip_grid' && price > position.avgCost * 1.04) {
                    signals.push({
                        market: 'CN',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'SELL',
                        strategy: stock.strategy,
                        price,
                        quantity: position.quantity,
                        reason: `网格策略：获利${((price / position.avgCost - 1) * 100).toFixed(1)}%`,
                        confidence: 0.8
                    });
                }
            }
        }
    }
    // 美股信号
    const usAccount = await prisma.simAccount.findFirst({ where: { market: 'US' } });
    if (usAccount) {
        for (const stock of simStocks_1.US_STOCKS) {
            const price = (0, simStocks_1.getMockPrice)(stock.code);
            const position = await prisma.simPosition.findFirst({
                where: { accountId: usAccount.id, stockCode: stock.code }
            });
            if (!position) {
                // 建立底仓
                const quantity = Math.floor(stock.allocation / price);
                if (quantity > 0 && usAccount.cash >= quantity * price) {
                    signals.push({
                        market: 'US',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'BUY',
                        strategy: stock.strategy,
                        price,
                        quantity,
                        reason: `${stock.strategy === 'buy_write' ? 'Buy-Write' : 'Covered Call'}：建立底仓`,
                        confidence: 0.8
                    });
                }
            }
            else if (dayOfWeek === 1 && stock.strategy === 'buy_write') {
                // 周一生成期权信号
                const strike = price * (1 + stock.callOTM);
                signals.push({
                    market: 'US',
                    stockCode: stock.code,
                    stockName: stock.name,
                    action: 'SELL_CALL',
                    strategy: stock.strategy,
                    strike,
                    premium: price * 0.01, // 约1%权利金
                    quantity: position.quantity,
                    reason: `Buy-Write: 卖出$${strike.toFixed(0)} Call`,
                    confidence: 0.85
                });
            }
        }
    }
    // 保存信号
    for (const signal of signals) {
        try {
            await prisma.tradeSignal.create({
                data: {
                    stockCode: signal.stockCode,
                    stockName: signal.stockName,
                    action: signal.action,
                    strategy: signal.strategy,
                    price: signal.price || signal.strike || 0,
                    quantity: signal.quantity || 1,
                    reason: signal.reason,
                    confidence: signal.confidence,
                    status: 'pending'
                }
            });
        }
        catch (e) {
            // 忽略重复
        }
    }
    console.log(`✅ 生成 ${signals.length} 个交易信号`);
    return signals;
}
/**
 * 执行所有待处理信号
 */
async function executeAllPendingSignals() {
    const signals = await prisma.tradeSignal.findMany({
        where: { status: 'pending' },
        orderBy: { createdAt: 'asc' }
    });
    let executed = 0;
    for (const signal of signals) {
        const result = await executeSimTrade(signal.id);
        if (result.success)
            executed++;
    }
    console.log(`✅ 执行 ${executed}/${signals.length} 个信号`);
    return { total: signals.length, executed };
}
/**
 * 执行单个模拟交易
 */
async function executeSimTrade(signalId) {
    const signal = await prisma.tradeSignal.findUnique({ where: { id: signalId } });
    if (!signal || signal.status !== 'pending') {
        return { success: false, error: '信号不存在或已执行' };
    }
    const market = signal.stockCode.includes('.US') ? 'US' : 'CN';
    const account = await prisma.simAccount.findFirst({ where: { market } });
    if (!account)
        return { success: false, error: '账户不存在' };
    try {
        if (signal.action === 'BUY') {
            const amount = signal.price * signal.quantity;
            if (account.cash < amount)
                return { success: false, error: '余额不足' };
            // 检查是否已有持仓
            const existing = await prisma.simPosition.findFirst({
                where: { accountId: account.id, stockCode: signal.stockCode }
            });
            if (existing) {
                // 更新持仓（加仓）
                const newQty = existing.quantity + signal.quantity;
                const newAvgCost = (existing.avgCost * existing.quantity + amount) / newQty;
                await prisma.simPosition.update({
                    where: { id: existing.id },
                    data: { quantity: newQty, avgCost: newAvgCost, currentPrice: signal.price }
                });
            }
            else {
                // 新建持仓
                await prisma.simPosition.create({
                    data: {
                        accountId: account.id,
                        stockCode: signal.stockCode,
                        stockName: signal.stockName,
                        quantity: signal.quantity,
                        avgCost: signal.price,
                        currentPrice: signal.price
                    }
                });
            }
            await prisma.simAccount.update({
                where: { id: account.id },
                data: { cash: account.cash - amount }
            });
        }
        else if (signal.action === 'SELL') {
            const position = await prisma.simPosition.findFirst({
                where: { accountId: account.id, stockCode: signal.stockCode }
            });
            if (!position)
                return { success: false, error: '无持仓' };
            const amount = signal.price * signal.quantity;
            await prisma.simPosition.delete({ where: { id: position.id } });
            await prisma.simAccount.update({
                where: { id: account.id },
                data: { cash: account.cash + amount }
            });
        }
        await prisma.tradeSignal.update({
            where: { id: signalId },
            data: { status: 'executed', executedAt: new Date() }
        });
        console.log(`✅ 执行: ${signal.action} ${signal.stockCode} × ${signal.quantity}`);
        return { success: true };
    }
    catch (error) {
        console.error('❌ 交易失败:', error);
        return { success: false, error: String(error) };
    }
}
/**
 * 更新所有持仓价格
 */
async function updateAllPositionPrices() {
    console.log('📊 更新持仓价格...');
    const positions = await prisma.simPosition.findMany();
    for (const pos of positions) {
        const newPrice = (0, simStocks_1.getMockPrice)(pos.stockCode);
        await prisma.simPosition.update({
            where: { id: pos.id },
            data: { currentPrice: newPrice }
        });
    }
    // 更新账户总资产
    const accounts = await prisma.simAccount.findMany();
    for (const account of accounts) {
        const accountPositions = await prisma.simPosition.findMany({
            where: { accountId: account.id }
        });
        const positionValue = accountPositions.reduce((sum, p) => sum + p.currentPrice * p.quantity, 0);
        await prisma.simAccount.update({
            where: { id: account.id },
            data: { totalAsset: account.cash + positionValue }
        });
    }
    console.log('✅ 价格更新完成');
}
/**
 * 获取模拟盘日报
 */
async function getSimDailyReport() {
    const accounts = await prisma.simAccount.findMany({ include: { positions: true } });
    const report = {
        date: new Date().toLocaleDateString('zh-CN'),
        time: new Date().toLocaleTimeString('zh-CN'),
        accounts: [],
        summary: { totalAsset: 0, totalProfit: 0, totalProfitPercent: 0 }
    };
    for (const account of accounts) {
        const initialCash = exports.SIM_ACCOUNT_CONFIG[account.market].initialCash;
        const profit = (account.totalAsset || 0) - initialCash;
        const profitPercent = (profit / initialCash) * 100;
        report.accounts.push({
            market: account.market,
            name: account.name,
            cash: account.cash,
            totalAsset: account.totalAsset,
            profit,
            profitPercent,
            positions: account.positions.map(p => ({
                code: p.stockCode,
                name: p.stockName,
                quantity: p.quantity,
                avgCost: p.avgCost,
                currentPrice: p.currentPrice,
                profit: (p.currentPrice - p.avgCost) * p.quantity,
                profitPercent: ((p.currentPrice / p.avgCost) - 1) * 100
            }))
        });
        report.summary.totalAsset += account.totalAsset || 0;
        report.summary.totalProfit += profit;
    }
    report.summary.totalProfitPercent = (report.summary.totalProfit / 1500000) * 100;
    return report;
}
/**
 * 一键运行模拟盘（初始化+生成信号+执行）
 */
async function runSimTrading() {
    console.log('\n🚀 开始模拟盘运行...');
    // 1. 初始化账户
    await initSimAccounts();
    // 2. 生成信号
    const signals = await generateDailySignals();
    // 3. 执行信号
    const result = await executeAllPendingSignals();
    // 4. 更新价格
    await updateAllPositionPrices();
    // 5. 生成报告
    const report = await getSimDailyReport();
    console.log('\n📊 模拟盘运行完成！');
    console.log(`- 生成信号: ${signals.length}`);
    console.log(`- 执行交易: ${result.executed}`);
    console.log(`- 总资产: ¥${report.summary.totalAsset.toLocaleString()}`);
    console.log(`- 总盈亏: ${report.summary.totalProfit >= 0 ? '+' : ''}¥${report.summary.totalProfit.toFixed(2)}`);
    console.log(`- 收益率: ${report.summary.totalProfitPercent >= 0 ? '+' : ''}${report.summary.totalProfitPercent.toFixed(2)}%`);
    return report;
}

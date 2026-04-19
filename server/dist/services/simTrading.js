"use strict";
/**
 * 模拟盘交易服务 v2
 * 支持10个标的（6个A股 + 4个美股）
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
exports.SIM_ACCOUNT_CONFIG = void 0;
exports.getRealPrice = getRealPrice;
exports.initSimAccounts = initSimAccounts;
exports.generateDailySignals = generateDailySignals;
exports.executeAllPendingSignals = executeAllPendingSignals;
exports.executeSimTrade = executeSimTrade;
exports.updateAllPositionPrices = updateAllPositionPrices;
exports.getSimDailyReport = getSimDailyReport;
exports.runSimTrading = runSimTrading;
const client_1 = require("@prisma/client");
const simStocks_1 = require("../config/simStocks");
const child_process_1 = require("child_process");
const util_1 = require("util");
const execAsync = (0, util_1.promisify)(child_process_1.exec);
const prisma = new client_1.PrismaClient();
// 每市场最大持仓数
const MAX_POSITIONS_PER_MARKET = 10;
// 获取真实市场价格（统一使用 LongBridge API）
async function getRealPrice(symbol) {
    try {
        // 标准化代码
        let lbSymbol = symbol;
        if (symbol.endsWith('.SH'))
            lbSymbol = symbol.replace('.SH', '') + '.SH';
        else if (symbol.endsWith('.SZ'))
            lbSymbol = symbol.replace('.SZ', '') + '.SZ';
        else if (symbol.endsWith('.HK'))
            lbSymbol = symbol.replace('.HK', '') + '.HK';
        else if (symbol.endsWith('.US'))
            lbSymbol = symbol.replace('.US', '') + '.US';
        // 调用长桥API
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} quote ${lbSymbol}`);
        const data = JSON.parse(stdout.trim());
        if (data.success && data.data?.price) {
            console.log(`📈 ${symbol}: 真实价格 ${data.data.price} (${data.source || 'LongBridge'})`);
            return data.data.price;
        }
    }
    catch (e) {
        console.error(`获取价格失败 ${symbol}:`, e.message);
    }
    // 降级到模拟价格
    const mockPrice = (0, simStocks_1.getMockPrice)(symbol);
    console.log(`🎯 ${symbol}: 模拟价格 $${mockPrice} (备用)`);
    return mockPrice;
}
// 模拟账户配置
exports.SIM_ACCOUNT_CONFIG = {
    CN: { name: 'A股模拟账户', initialCash: 1000000, market: 'CN' },
    US: { name: '美股模拟账户', initialCash: 500000, market: 'US' },
    HK: { name: '港股模拟账户', initialCash: 400000, market: 'HK' }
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
            await prisma.position.deleteMany({ where: { accountId: account.id } });
            console.log(`🔄 重置${config.name}`);
        }
    }
    return true;
}
/**
 * 生成每日交易信号（全标的）
 * 跟踪逻辑：
 * 1. 遍历候选池中的所有标的
 * 2. 根据策略类型生成买入/卖出信号
 * 3. 持仓上限：每市场10只
 * 4. 卖出条件：网格止盈(4%)、趋势止损(-8%)、动量反转
 */
async function generateDailySignals() {
    console.log('🔔 生成每日交易信号...');
    const signals = [];
    const dayOfWeek = new Date().getDay();
    const today = new Date().toISOString().split('T')[0];
    // A股信号（周一到周五）
    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
        const cnAccount = await prisma.simAccount.findFirst({ where: { market: 'CN' } });
        if (!cnAccount)
            return signals;
        const cnPositions = await prisma.position.findMany({ where: { accountId: cnAccount.id } });
        const hasRoom = cnPositions.length < MAX_POSITIONS_PER_MARKET;
        for (const stock of simStocks_1.CN_STOCKS) {
            const price = await getRealPrice(stock.code);
            if (!price)
                continue;
            const position = cnPositions.find(p => p.stockCode === stock.code);
            if (!position && hasRoom && cnAccount.cash > 50000) {
                // 首次建仓（有余粮且未满仓）
                const quantity = Math.floor(stock.allocation / price / 100) * 100;
                if (quantity > 0 && cnAccount.cash >= quantity * price * 1.02) {
                    signals.push({
                        market: 'CN',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'BUY',
                        strategy: stock.strategy,
                        price,
                        quantity,
                        reason: `${stock.strategy}：建仓`,
                        confidence: 0.75
                    });
                }
            }
            else if (position) {
                // 已有持仓，检查卖出条件
                const profitPct = (price - position.avgCost) / position.avgCost;
                const lossPct = (position.avgCost - price) / position.avgCost;
                // 网格策略：3%以上止盈（优化：缩小网格间距，多频次收割）
                if (stock.strategy === 'blue_chip_grid' && profitPct > 0.03) {
                    signals.push({
                        market: 'CN',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'SELL',
                        strategy: stock.strategy,
                        price,
                        quantity: position.quantity,
                        reason: `网格止盈：+${(profitPct * 100).toFixed(1)}%`,
                        confidence: 0.85
                    });
                }
                // 趋势策略：5%止损（优化：从8%收紧到5%，减少极端亏损）
                else if (stock.strategy === 'trend_follow' && lossPct > 0.05) {
                    signals.push({
                        market: 'CN',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'SELL',
                        strategy: stock.strategy,
                        price,
                        quantity: position.quantity,
                        reason: `趋势止损：-${(lossPct * 100).toFixed(1)}%`,
                        confidence: 0.9
                    });
                }
                // 止损预警：亏损3%以上（新增预警提醒）
                else if (stock.strategy === 'trend_follow' && lossPct > 0.03) {
                    signals.push({
                        market: 'CN',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'SELL',
                        strategy: stock.strategy,
                        price,
                        quantity: Math.floor(position.quantity * 0.5), // 只卖一半
                        reason: `⚠️止损预警：-${(lossPct * 100).toFixed(1)}%，减仓观望`,
                        confidence: 0.7
                    });
                }
            }
        }
    }
    // 美股信号
    const usAccount = await prisma.simAccount.findFirst({ where: { market: 'US' } });
    if (usAccount) {
        const usPositions = await prisma.position.findMany({ where: { accountId: usAccount.id } });
        const hasRoom = usPositions.length < MAX_POSITIONS_PER_MARKET;
        for (const stock of simStocks_1.US_STOCKS) {
            const price = await getRealPrice(stock.code);
            if (!price)
                continue;
            const position = usPositions.find(p => p.stockCode === stock.code);
            if (!position && hasRoom && usAccount.cash > 10000) {
                // 首次建仓
                const quantity = Math.floor(stock.allocation / price);
                if (quantity > 0 && usAccount.cash >= quantity * price * 1.02) {
                    signals.push({
                        market: 'US',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'BUY',
                        strategy: stock.strategy,
                        price,
                        quantity,
                        reason: `${stock.strategy}：建仓`,
                        confidence: 0.75
                    });
                }
            }
            else if (position) {
                // 已有持仓，检查卖出条件
                const profitPct = (price - position.avgCost) / position.avgCost;
                const lossPct = (position.avgCost - price) / position.avgCost;
                // 期权策略：5%止盈（优化：缩小止盈点，提前收割利润）
                if ((stock.strategy === 'buy_write' || stock.strategy === 'covered_call') && profitPct > 0.05) {
                    signals.push({
                        market: 'US',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'SELL',
                        strategy: stock.strategy,
                        price,
                        quantity: position.quantity,
                        reason: `期权策略止盈：+${(profitPct * 100).toFixed(1)}%`,
                        confidence: 0.85
                    });
                }
                // 趋势/股息策略：8%止损（优化：从10%收紧到8%）
                else if ((stock.strategy === 'trend_follow' || stock.strategy === 'dividend') && lossPct > 0.08) {
                    signals.push({
                        market: 'US',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'SELL',
                        strategy: stock.strategy,
                        price,
                        quantity: position.quantity,
                        reason: `趋势止损：-${(lossPct * 100).toFixed(1)}%`,
                        confidence: 0.9
                    });
                }
                // 美股止损预警：亏损5%以上（新增）
                else if ((stock.strategy === 'trend_follow' || stock.strategy === 'dividend') && lossPct > 0.05) {
                    signals.push({
                        market: 'US',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'SELL',
                        strategy: stock.strategy,
                        price,
                        quantity: Math.floor(position.quantity * 0.5),
                        reason: `⚠️止损预警：-${(lossPct * 100).toFixed(1)}%，减仓观望`,
                        confidence: 0.65
                    });
                }
            }
        }
    }
    // 港股信号
    const { HK_STOCKS } = await Promise.resolve().then(() => __importStar(require('../config/simStocks')));
    const hkAccount = await prisma.simAccount.findFirst({ where: { market: 'HK' } });
    if (hkAccount) {
        const hkPositions = await prisma.position.findMany({ where: { accountId: hkAccount.id } });
        const hasRoom = hkPositions.length < MAX_POSITIONS_PER_MARKET;
        for (const stock of HK_STOCKS) {
            const price = await getRealPrice(stock.code);
            if (!price)
                continue;
            const position = hkPositions.find(p => p.stockCode === stock.code);
            if (!position && hasRoom && hkAccount.cash > 20000) {
                // 首次建仓（港股最小买入100股）
                const quantity = Math.floor(stock.allocation / price / 100) * 100;
                if (quantity > 0 && hkAccount.cash >= quantity * price * 1.02) {
                    signals.push({
                        market: 'HK',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'BUY',
                        strategy: stock.strategy,
                        price,
                        quantity,
                        reason: `${stock.strategy}：建仓`,
                        confidence: 0.75
                    });
                }
            }
            else if (position) {
                // 已有持仓，检查卖出条件
                const profitPct = (price - position.avgCost) / position.avgCost;
                const lossPct = (position.avgCost - price) / position.avgCost;
                // 网格策略：5%止盈
                if (stock.strategy === 'blue_chip_grid' && profitPct > 0.05) {
                    signals.push({
                        market: 'HK',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'SELL',
                        strategy: stock.strategy,
                        price,
                        quantity: position.quantity,
                        reason: `网格止盈：+${(profitPct * 100).toFixed(1)}%`,
                        confidence: 0.85
                    });
                }
                // 趋势/MA策略：10%止损
                else if ((stock.strategy === 'trend_follow' || stock.strategy === 'ma_cross') && lossPct > 0.10) {
                    signals.push({
                        market: 'HK',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'SELL',
                        strategy: stock.strategy,
                        price,
                        quantity: position.quantity,
                        reason: `趋势止损：-${(lossPct * 100).toFixed(1)}%`,
                        confidence: 0.9
                    });
                }
                // 止损预警：亏损5%以上
                else if ((stock.strategy === 'trend_follow' || stock.strategy === 'ma_cross') && lossPct > 0.05) {
                    signals.push({
                        market: 'HK',
                        stockCode: stock.code,
                        stockName: stock.name,
                        action: 'SELL',
                        strategy: stock.strategy,
                        price,
                        quantity: Math.floor(position.quantity * 0.5),
                        reason: `⚠️止损预警：-${(lossPct * 100).toFixed(1)}%，减仓观望`,
                        confidence: 0.7
                    });
                }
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
    const market = signal.stockCode.includes('.US') ? 'US' : signal.stockCode.includes('.HK') ? 'HK' : 'CN';
    const account = await prisma.simAccount.findFirst({ where: { market } });
    if (!account)
        return { success: false, error: '账户不存在' };
    try {
        if (signal.action === 'BUY') {
            const amount = signal.price * signal.quantity;
            if (account.cash < amount)
                return { success: false, error: '余额不足' };
            // 检查是否已有持仓
            const existing = await prisma.position.findFirst({
                where: { accountId: account.id, stockCode: signal.stockCode }
            });
            if (existing) {
                // 更新持仓（加仓）
                const newQty = existing.quantity + signal.quantity;
                const newAvgCost = (existing.avgCost * existing.quantity + amount) / newQty;
                await prisma.position.update({
                    where: { id: existing.id },
                    data: { quantity: newQty, avgCost: newAvgCost, currentPrice: signal.price }
                });
            }
            else {
                // 新建持仓
                await prisma.position.create({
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
            const position = await prisma.position.findFirst({
                where: { accountId: account.id, stockCode: signal.stockCode }
            });
            if (!position)
                return { success: false, error: '无持仓' };
            const amount = signal.price * signal.quantity;
            await prisma.position.delete({ where: { id: position.id } });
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
    console.log('📊 更新持仓价格（获取真实行情）...');
    const positions = await prisma.position.findMany();
    let successCount = 0;
    let failCount = 0;
    for (const pos of positions) {
        const realPrice = await getRealPrice(pos.stockCode);
        if (realPrice && realPrice > 0) {
            await prisma.position.update({
                where: { id: pos.id },
                data: { currentPrice: realPrice }
            });
            successCount++;
        }
        else {
            // 降级到模拟价格
            const mockPrice = (0, simStocks_1.getMockPrice)(pos.stockCode);
            await prisma.position.update({
                where: { id: pos.id },
                data: { currentPrice: mockPrice }
            });
            failCount++;
        }
    }
    console.log(`✅ 价格更新完成: ${successCount}个真实价格, ${failCount}个模拟价格(备用)`);
    // 更新账户总资产
    const accounts = await prisma.simAccount.findMany();
    for (const account of accounts) {
        const accountPositions = await prisma.position.findMany({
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
        const config = exports.SIM_ACCOUNT_CONFIG[account.market];
        const initialCash = config ? config.initialCash : account.cash;
        const profit = (account.totalAsset || 0) - initialCash;
        const profitPercent = initialCash > 0 ? (profit / initialCash) * 100 : 0;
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

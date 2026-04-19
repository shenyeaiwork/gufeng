"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.optionEngine = exports.OptionStrategyEngine = exports.DEFAULT_STRATEGIES = void 0;
// 期权策略配置和执行引擎
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
// 默认策略配置
exports.DEFAULT_STRATEGIES = [
    {
        id: 'nvda_buy_write',
        name: 'NVDA Buy-Write 吃全策略',
        type: 'buy_write',
        stockCode: 'NVDA',
        enabled: true,
        stockPosition: 0.95,
        callStrikePercent: 1.02, // 2% OTM
        putStrikePercent: 0.90,
        optionExpiryDays: 7, // 周权
        maxPositionValue: 5000, // $5000
        stopLossPercent: 15,
        rebalanceThreshold: 5,
        executeTime: '09:35',
        timezone: 'America/New_York',
        notifyOnTrade: true,
        notifyOnAlert: true,
        notifyChannels: ['ddingtalk']
    },
    {
        id: 'googl_buy_write',
        name: 'GOOGL Buy-Write 增强策略',
        type: 'buy_write',
        stockCode: 'GOOGL',
        enabled: true,
        stockPosition: 0.95,
        callStrikePercent: 1.02,
        putStrikePercent: 0.90,
        optionExpiryDays: 7,
        maxPositionValue: 3000,
        stopLossPercent: 10,
        rebalanceThreshold: 5,
        executeTime: '09:35',
        timezone: 'America/New_York',
        notifyOnTrade: true,
        notifyOnAlert: true,
        notifyChannels: ['ddingtalk']
    },
    {
        id: 'tsla_covered_call',
        name: 'TSLA Covered Call 增强策略',
        type: 'covered_call',
        stockCode: 'TSLA',
        enabled: true,
        stockPosition: 0.90,
        callStrikePercent: 1.05, // 5% OTM
        putStrikePercent: 0.90,
        optionExpiryDays: 30, // 月权
        maxPositionValue: 2000,
        stopLossPercent: 20,
        rebalanceThreshold: 10,
        executeTime: '09:35',
        timezone: 'America/New_York',
        notifyOnTrade: true,
        notifyOnAlert: true,
        notifyChannels: ['ddingtalk']
    }
];
// 策略执行引擎
class OptionStrategyEngine {
    constructor() {
        this.strategies = [];
        this.positions = new Map();
        this.loadStrategies();
    }
    // 加载策略
    async loadStrategies() {
        // 从数据库加载或使用默认
        this.strategies = exports.DEFAULT_STRATEGIES;
        console.log(`加载了 ${this.strategies.length} 个期权策略`);
    }
    // 获取策略状态
    getStrategies() {
        return this.strategies.map(s => ({
            id: s.id,
            name: s.name,
            type: s.type,
            stockCode: s.stockCode,
            enabled: s.enabled,
            position: this.positions.get(s.id) || null
        }));
    }
    // 模拟执行策略（用于回测和验证）
    async simulateExecution(strategyId) {
        const strategy = this.strategies.find(s => s.id === strategyId);
        if (!strategy) {
            throw new Error(`策略 ${strategyId} 不存在`);
        }
        console.log(`\n========== 模拟执行 ${strategy.name} ==========\n`);
        // 获取当前股价（模拟）
        const stockPrice = await this.getStockPrice(strategy.stockCode);
        console.log(`当前股价: ${strategy.stockCode} = $${stockPrice.toFixed(2)}`);
        // 计算期权参数
        const callStrike = stockPrice * strategy.callStrikePercent;
        const putStrike = stockPrice * strategy.putStrikePercent;
        console.log(`\n期权配置:`);
        console.log(`  Call行权价: $${callStrike.toFixed(2)} (${((strategy.callStrikePercent - 1) * 100).toFixed(0)}% OTM)`);
        console.log(`  Put行权价: $${putStrike.toFixed(2)} (${((1 - strategy.putStrikePercent) * 100).toFixed(0)}% OTM)`);
        console.log(`  到期天数: ${strategy.optionExpiryDays}天`);
        // 计算持仓
        const shares = Math.floor(strategy.maxPositionValue * strategy.stockPosition / stockPrice / 100) * 100;
        const positionValue = shares * stockPrice;
        console.log(`\n持仓配置:`);
        console.log(`  股数: ${shares}股`);
        console.log(`  持仓金额: $${positionValue.toFixed(2)}`);
        console.log(`  可卖Call: ${Math.floor(shares / 100)}张`);
        // 估算权利金（基于Black-Scholes简化）
        const callPremium = this.estimateOptionPremium(stockPrice, callStrike, strategy.optionExpiryDays, 'call');
        const putPremium = this.estimateOptionPremium(stockPrice, putStrike, strategy.optionExpiryDays, 'put');
        console.log(`\n期权权利金估算:`);
        console.log(`  Call权利金: $${callPremium.toFixed(2)}/股 (${(callPremium / stockPrice * 100).toFixed(2)}%)`);
        console.log(`  Put权利金: $${putPremium.toFixed(2)}/股 (${(putPremium / stockPrice * 100).toFixed(2)}%)`);
        // 计算预期收益
        const callIncome = Math.floor(shares / 100) * 100 * callPremium;
        const putCost = Math.floor(shares / 100) * 100 * putPremium;
        console.log(`\n预期现金流:`);
        if (strategy.type === 'buy_write' || strategy.type === 'covered_call') {
            console.log(`  卖Call收入: $${callIncome.toFixed(2)}`);
            console.log(`  年化收益率: ${(callPremium / stockPrice * 365 / strategy.optionExpiryDays * 100).toFixed(2)}%`);
        }
        if (strategy.type === 'protective_put') {
            console.log(`  买Put成本: $${putCost.toFixed(2)}`);
            console.log(`  保险成本: ${(putPremium / stockPrice * 100).toFixed(2)}%`);
        }
        if (strategy.type === 'collar') {
            console.log(`  卖Call收入: $${callIncome.toFixed(2)}`);
            console.log(`  买Put成本: $${putCost.toFixed(2)}`);
            console.log(`  净收入: $${(callIncome - putCost).toFixed(2)}`);
        }
        return {
            strategy: strategy.name,
            stockPrice,
            shares,
            positionValue,
            callStrike,
            putStrike,
            callPremium,
            putPremium,
            expectedIncome: strategy.type === 'protective_put' ? -putCost : callIncome
        };
    }
    // 获取股价（模拟）
    async getStockPrice(code) {
        const stock = await prisma.stock.findUnique({ where: { code } });
        if (!stock)
            return 100;
        const latestKline = await prisma.kline.findFirst({
            where: { stockId: stock.id },
            orderBy: { date: 'desc' }
        });
        return latestKline?.close || 100;
    }
    // 估算期权权利金（简化版Black-Scholes）
    estimateOptionPremium(stockPrice, strike, daysToExpiry, type) {
        // 简化估算：基于内在价值 + 时间价值
        const timeValue = stockPrice * 0.2 * Math.sqrt(daysToExpiry / 365); // 假设波动率20%
        if (type === 'call') {
            const intrinsic = Math.max(0, stockPrice - strike);
            return intrinsic + timeValue * 0.3;
        }
        else {
            const intrinsic = Math.max(0, strike - stockPrice);
            return intrinsic + timeValue * 0.4;
        }
    }
    // 生成交易信号
    async generateSignals() {
        console.log('\n========== 期权策略信号 ==========\n');
        for (const strategy of this.strategies.filter(s => s.enabled)) {
            const simulation = await this.simulateExecution(strategy.id);
            // 检查是否需要执行
            const shouldExecute = this.checkExecutionConditions(strategy, simulation);
            if (shouldExecute) {
                console.log(`\n🎯 ${strategy.name} - 建议执行`);
                console.log(`   操作: ${this.generateActionDescription(strategy, simulation)}`);
            }
            else {
                console.log(`\n⏸️ ${strategy.name} - 等待`);
                console.log(`   原因: ${shouldExecute}`);
            }
        }
    }
    // 检查执行条件
    checkExecutionConditions(strategy, simulation) {
        // 检查是否在交易时间
        const now = new Date();
        const hour = now.getUTCHours() - 5; // EST
        if (hour < 9 || hour > 16) {
            return '非交易时间';
        }
        // 检查持仓是否已存在
        const position = this.positions.get(strategy.id);
        if (position && position.hasOpenOption) {
            return '已有未平仓期权';
        }
        return true;
    }
    // 生成操作描述
    generateActionDescription(strategy, simulation) {
        const contracts = Math.floor(simulation.shares / 100);
        switch (strategy.type) {
            case 'buy_write':
                return `买入${simulation.shares}股 ${strategy.stockCode}，卖出 ${contracts}张 ${simulation.callStrike.toFixed(0)} Call (${strategy.optionExpiryDays}天)`;
            case 'covered_call':
                return `卖出 ${contracts}张 ${simulation.callStrike.toFixed(0)} Call (${strategy.optionExpiryDays}天)`;
            case 'protective_put':
                return `买入 ${contracts}张 ${simulation.putStrike.toFixed(0)} Put (${strategy.optionExpiryDays}天)`;
            case 'collar':
                return `卖出 ${contracts}张 ${simulation.callStrike.toFixed(0)} Call，买入 ${contracts}张 ${simulation.putStrike.toFixed(0)} Put`;
            default:
                return '未知操作';
        }
    }
}
exports.OptionStrategyEngine = OptionStrategyEngine;
// 导出单例
exports.optionEngine = new OptionStrategyEngine();
// CLI入口
async function main() {
    const engine = new OptionStrategyEngine();
    console.log('========== 期权策略部署 ==========\n');
    console.log('已部署策略:');
    engine.getStrategies().forEach((s, i) => {
        console.log(`${i + 1}. ${s.name} (${s.stockCode}) - ${s.enabled ? '✅ 启用' : '❌ 停用'}`);
    });
    // 生成交易信号
    await engine.generateSignals();
    await prisma.$disconnect();
}
// main()  // 已禁用：在服务启动时不执行CLI

"use strict";
/**
 * 每日策略思考服务
 * 定时分析市场，调整持仓，生成交易计划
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMarketStatus = getMarketStatus;
exports.generateDailyReport = generateDailyReport;
exports.startDailyStrategyReport = startDailyStrategyReport;
exports.stopDailyStrategyReport = stopDailyStrategyReport;
exports.getTodayReport = getTodayReport;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const usAutoTrade_1 = require("./usAutoTrade");
const REPORT_DIR = '/root/.openclaw/workspace/projects/gufeng/server/data';
// 每日报告文件路径
function getReportPath() {
    const today = new Date().toISOString().split('T')[0];
    return path_1.default.join(REPORT_DIR, `daily_strategy_${today}.json`);
}
// ==================== 市场分析 ====================
/**
 * 获取市场整体状态
 */
async function getMarketStatus() {
    const indices = ['SPY', 'QQQ', 'IWM']; // S&P500, 纳指，罗素2000
    try {
        const { getUSQuotes } = await Promise.resolve().then(() => __importStar(require('./usAutoTrade')));
        const result = await getUSQuotes(indices);
        const quotes = result.data || [];
        let totalChange = 0;
        for (const q of quotes) {
            totalChange += q.changePercent || 0;
        }
        const avgChange = totalChange / quotes.length;
        let status;
        let sentiment;
        if (avgChange > 1) {
            status = 'bull';
            sentiment = '市场整体强势上涨';
        }
        else if (avgChange < -1) {
            status = 'bear';
            sentiment = '市场整体下跌';
        }
        else {
            status = 'neutral';
            sentiment = '市场震荡整理';
        }
        return {
            status,
            indices: quotes.map(q => ({
                symbol: q.symbol,
                price: q.price,
                changePercent: q.changePercent
            })),
            sentiment
        };
    }
    catch (error) {
        return {
            status: 'neutral',
            indices: [],
            sentiment: '获取市场数据失败'
        };
    }
}
// ==================== 策略分析 ====================
/**
 * 分析持仓并生成调整建议
 */
async function analyzePositions() {
    const positionsResult = await (0, usAutoTrade_1.getLBPositions)();
    const positions = positionsResult.data || [];
    const suggestions = [];
    let riskLevel = 'low';
    // 获取实时行情
    const symbols = positions.map(p => p.symbol.replace('.US', ''));
    const quotesResult = await (0, usAutoTrade_1.getUSQuotes)(symbols);
    const quotes = quotesResult.data || [];
    const analyzedPositions = [];
    for (const pos of positions) {
        const quote = quotes.find(q => q.symbol === pos.symbol.replace('.US', ''));
        const currentPrice = quote?.price || pos.cost_price || 0;
        const avgCost = pos.cost_price || pos.avg_cost || 0;
        const profitPercent = avgCost > 0 ? ((currentPrice - avgCost) / avgCost) * 100 : 0;
        analyzedPositions.push({
            symbol: pos.symbol,
            quantity: pos.quantity,
            avgCost,
            currentPrice,
            profitPercent,
            marketCap: quote?.market || 'US'
        });
        // 生成建议
        if (profitPercent > 10) {
            suggestions.push({
                symbol: pos.symbol,
                action: '考虑部分止盈',
                reason: `已盈利 ${profitPercent.toFixed(1)}%，建议分批卖出`,
                priority: 'medium'
            });
            riskLevel = 'medium';
        }
        else if (profitPercent < -10) {
            suggestions.push({
                symbol: pos.symbol,
                action: '考虑加仓摊低成本',
                reason: `亏损 ${Math.abs(profitPercent).toFixed(1)}%，如有现金可考虑加仓`,
                priority: 'high'
            });
            riskLevel = 'high';
        }
        else if (profitPercent < -5) {
            suggestions.push({
                symbol: pos.symbol,
                action: '设置止损',
                reason: `亏损 ${Math.abs(profitPercent).toFixed(1)}%，设置止损位`,
                priority: 'medium'
            });
        }
    }
    return {
        current: analyzedPositions,
        suggestions,
        riskAssessment: `当前风险等级: ${riskLevel}`
    };
}
// ==================== 每日报告生成 ====================
/**
 * 生成每日策略分析报告
 */
async function generateDailyReport() {
    console.log('📊 生成每日策略分析报告...');
    try {
        // 1. 获取市场状态
        const marketStatus = await getMarketStatus();
        // 2. 获取账户信息
        const accountResult = await (0, usAutoTrade_1.getLBAccount)();
        const account = accountResult.data || {};
        // 3. 分析持仓
        const positionAnalysis = await analyzePositions();
        // 4. 生成报告
        const report = {
            date: new Date().toISOString().split('T')[0],
            time: new Date().toISOString(),
            // 市场状态
            market: {
                status: marketStatus.status,
                sentiment: marketStatus.sentiment,
                indices: marketStatus.indices
            },
            // 账户状态
            account: {
                totalCash: account.total_cash,
                availableCash: account.available_cash,
                currency: account.currency,
                netAssets: account.net_assets
            },
            // 持仓分析
            positions: positionAnalysis.current,
            suggestions: positionAnalysis.suggestions,
            riskAssessment: positionAnalysis.riskAssessment,
            // 策略建议
            strategy: {
                primary: marketStatus.status === 'bull' ? '趋势跟踪' : '区间震荡',
                allocation: marketStatus.status === 'bull' ? '激进' : '保守',
                notes: generateStrategyNotes(marketStatus.status, positionAnalysis)
            },
            // 下一步行动
            actionItems: generateActionItems(positionAnalysis.suggestions, marketStatus.status)
        };
        // 5. 保存报告
        const reportPath = getReportPath();
        if (!fs_1.default.existsSync(REPORT_DIR)) {
            fs_1.default.mkdirSync(REPORT_DIR, { recursive: true });
        }
        fs_1.default.writeFileSync(reportPath, JSON.stringify(report, null, 2));
        console.log(`✅ 每日报告已生成: ${reportPath}`);
        return { success: true, report };
    }
    catch (error) {
        console.error('❌ 生成每日报告失败:', error);
        return { success: false, error: error.message };
    }
}
/**
 * 生成策略说明
 */
function generateStrategyNotes(marketStatus, positionAnalysis) {
    const notes = [];
    if (marketStatus === 'bull') {
        notes.push('当前市场处于上涨趋势，可适度增加仓位');
        notes.push('关注趋势股和成长股的机会');
    }
    else if (marketStatus === 'bear') {
        notes.push('当前市场处于下跌趋势，建议谨慎操作');
        notes.push('可以考虑防守性板块或现金为王');
    }
    else {
        notes.push('市场处于震荡整理，保持现有仓位');
        notes.push('可以设置网格交易或高抛低吸');
    }
    if (positionAnalysis.suggestions.length > 0) {
        notes.push(`发现 ${positionAnalysis.suggestions.length} 条持仓需要关注`);
    }
    return notes;
}
/**
 * 生成待办事项
 */
function generateActionItems(suggestions, marketStatus) {
    const items = [];
    // 从建议中生成
    for (const s of suggestions.slice(0, 3)) {
        items.push(`[${s.priority}] ${s.symbol}: ${s.action} - ${s.reason}`);
    }
    // 从市场状态生成
    if (marketStatus === 'bull') {
        items.push('[定期] 检查是否需要加仓');
    }
    else if (marketStatus === 'bear') {
        items.push('[定期] 检查止损点位');
    }
    // 每日必做
    items.push('[每日] 更新持仓数据');
    items.push('[每日] 查看市场情绪');
    return items;
}
// ==================== 定时执行 ====================
let dailyReportInterval = null;
/**
 * 启动每日策略报告定时任务
 * @param hour 执行小时 (默认 8:00)
 * @param minute 执行分钟
 */
function startDailyStrategyReport(hour = 8, minute = 0) {
    if (dailyReportInterval) {
        console.log('[每日策略报告] 定时任务已启动');
        return;
    }
    // 立即执行一次
    generateDailyReport();
    // 设置每日定时执行
    const checkInterval = 60 * 60 * 1000; // 每小时检查
    dailyReportInterval = setInterval(() => {
        const now = new Date();
        const targetTime = new Date(now);
        targetTime.setHours(hour, minute, 0, 0);
        // 如果当前时间已过目标时间，找下一个
        if (now > targetTime) {
            targetTime.setDate(targetTime.getDate() + 1);
        }
        const delay = targetTime.getTime() - now.getTime();
        setTimeout(() => {
            generateDailyReport();
        }, delay);
        console.log(`[每日策略报告] 下次执行: ${targetTime.toLocaleString('zh-CN')}`);
    }, checkInterval);
    console.log(`[每日策略报告] 已启动，每日 ${hour}:${minute.toString().padStart(2, '0')} 执行`);
}
/**
 * 停止每日策略报告
 */
function stopDailyStrategyReport() {
    if (dailyReportInterval) {
        clearInterval(dailyReportInterval);
        dailyReportInterval = null;
        console.log('[每日策略报告] 已停止');
    }
}
/**
 * 获取今日报告
 */
function getTodayReport() {
    const reportPath = getReportPath();
    if (fs_1.default.existsSync(reportPath)) {
        return JSON.parse(fs_1.default.readFileSync(reportPath, 'utf-8'));
    }
    return null;
}
exports.default = {
    generateDailyReport,
    startDailyStrategyReport,
    stopDailyStrategyReport,
    getTodayReport,
    getMarketStatus,
    analyzePositions
};

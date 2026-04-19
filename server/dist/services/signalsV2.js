"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeStockSignalsV2 = analyzeStockSignalsV2;
exports.scanAllSignalsV2 = scanAllSignalsV2;
// 智能交易信号引擎 v2 - 整合市场信息分析
const client_1 = require("@prisma/client");
const marketAnalysis_1 = require("./marketAnalysis");
const prisma = new client_1.PrismaClient();
// 行业PE评估标准
const INDUSTRY_PE_RANGES = {
    '银行': { low: 5, high: 10 },
    '保险': { low: 8, high: 20 },
    '地产': { low: 6, high: 15 },
    '白酒': { low: 18, high: 40 },
    '家电': { low: 10, high: 25 },
    '医药': { low: 20, high: 50 },
    '医疗器械': { low: 20, high: 50 },
    '新能源': { low: 25, high: 60 },
    '半导体': { low: 30, high: 80 },
    '消费电子': { low: 15, high: 35 },
    '互联网金融': { low: 20, high: 50 },
    '电力': { low: 15, high: 35 },
    '光伏': { low: 20, high: 45 },
    '安防': { low: 15, high: 35 },
    '汽车': { low: 15, high: 40 },
};
// 行业映射（用于匹配市场信号）
const INDUSTRY_ALIASES = {
    '新能源': ['新能源', '光伏', '锂电', '电动车', '碳中和', '储能'],
    '半导体': ['半导体', '芯片', '集成电路'],
    '医药': ['医药', '医疗器械', '创新药'],
    '消费': ['消费', '白酒', '食品', '家电', '汽车'],
    '金融': ['银行', '保险', '证券', '降息', '降准'],
    '地产': ['房地产', '地产', '房贷'],
    '互联网': ['互联网', '平台', '电商', 'AI', '大模型'],
    'AI科技': ['AI', '人工智能', '算力', '大模型'],
};
// 计算MA
function calcMA(prices, period) {
    const result = [];
    for (let i = 0; i < prices.length; i++) {
        if (i < period - 1)
            result.push(null);
        else
            result.push(prices.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period);
    }
    return result;
}
// 计算RSI
function calcRSI(closes, period = 14) {
    const result = [];
    for (let i = 0; i < closes.length; i++) {
        if (i < period)
            result.push(null);
        else {
            let gains = 0, losses = 0;
            for (let j = i - period + 1; j <= i; j++) {
                const change = closes[j] - closes[j - 1];
                if (change > 0)
                    gains += change;
                else
                    losses -= change;
            }
            const avgGain = gains / period;
            const avgLoss = losses / period;
            result.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
        }
    }
    return result;
}
// 计算市场环境评分
function calcMarketScore(marketSignals) {
    let score = 0;
    for (const sig of marketSignals) {
        const weight = sig.impact === 'high' ? 2 : sig.impact === 'medium' ? 1 : 0.5;
        if (sig.type === 'policy') {
            if (sig.direction === 'bullish')
                score += weight * 1.5;
            else if (sig.direction === 'bearish')
                score -= weight * 1.5;
        }
        else if (sig.type === 'economy') {
            if (sig.direction === 'bullish')
                score += weight;
            else if (sig.direction === 'bearish')
                score -= weight;
        }
        else if (sig.type === 'sentiment') {
            // 情绪信号影响较小
            if (sig.direction === 'bullish')
                score += weight * 0.5;
            else if (sig.direction === 'bearish')
                score -= weight * 0.5;
        }
    }
    // 限制在 -3 到 +3 范围
    return Math.max(-3, Math.min(3, score));
}
// 计算政策因素评分（针对特定行业）
function calcPolicyScore(policySignals, industry) {
    let score = 0;
    // 查找相关行业的政策信号
    for (const sig of policySignals) {
        if (sig.relatedSectors && sig.relatedSectors.length > 0) {
            // 检查是否与当前行业相关
            const aliases = INDUSTRY_ALIASES[industry] || [];
            for (const sector of sig.relatedSectors) {
                if (industry.includes(sector) || aliases.some(a => sector.includes(a))) {
                    const weight = sig.impact === 'high' ? 2 : 1;
                    if (sig.direction === 'bullish')
                        score += weight;
                    else if (sig.direction === 'bearish')
                        score -= weight;
                }
            }
        }
    }
    return Math.max(-3, Math.min(3, score));
}
// 智能信号分析（整合市场信息）
async function analyzeStockSignalsV2(code) {
    const stock = await prisma.stock.findUnique({ where: { code } });
    if (!stock)
        return null;
    const klines = await prisma.kline.findMany({
        where: { stockId: stock.id },
        orderBy: { date: 'desc' },
        take: 60
    });
    if (klines.length < 20)
        return null;
    klines.reverse();
    const closes = klines.map(k => k.close);
    const latest = klines[klines.length - 1];
    const prev = klines[klines.length - 2];
    const reasons = [];
    let buyScore = 0;
    let sellScore = 0;
    // === 技术面分析 ===
    // MA分析
    const ma5 = calcMA(closes, 5);
    const ma10 = calcMA(closes, 10);
    const ma20 = calcMA(closes, 20);
    const latestMa5 = ma5[ma5.length - 1];
    const latestMa10 = ma10[ma10.length - 1];
    const latestMa20 = ma20[ma20.length - 1];
    const prevMa5 = ma5[ma5.length - 2];
    const prevMa10 = ma10[ma10.length - 2];
    if (prevMa5 && prevMa10 && latestMa5 && latestMa10) {
        if (prevMa5 <= prevMa10 && latestMa5 > latestMa10) {
            reasons.push('MA5金叉MA10，短期走强');
            buyScore += 2;
        }
        if (prevMa5 >= prevMa10 && ma5 < ma10) {
            reasons.push('MA5死叉MA10，短期走弱');
            sellScore += 2;
        }
    }
    // RSI分析
    const rsi = calcRSI(closes, 14);
    const latestRsi = rsi[rsi.length - 1];
    if (latestRsi !== null) {
        if (latestRsi < 30) {
            reasons.push(`RSI超卖(${latestRsi.toFixed(1)})，可能反弹`);
            buyScore += 1;
        }
        else if (latestRsi > 70) {
            reasons.push(`RSI超买(${latestRsi.toFixed(1)})，注意风险`);
            sellScore += 1;
        }
    }
    // 涨跌幅
    const change = ((latest.close - prev.close) / prev.close) * 100;
    if (change > 5) {
        reasons.push(`今日大涨${change.toFixed(2)}%`);
        buyScore += 1;
    }
    else if (change < -5) {
        reasons.push(`今日大跌${change.toFixed(2)}%`);
        sellScore += 1;
    }
    // 行业PE
    const industry = stock.industry || '';
    if (stock.pe && industry) {
        const range = INDUSTRY_PE_RANGES[industry] || { low: 10, high: 30 };
        if (stock.pe < range.low) {
            reasons.push(`${industry}行业PE低估(${stock.pe.toFixed(1)})`);
            buyScore += 2;
        }
        else if (stock.pe > range.high) {
            reasons.push(`${industry}行业PE高估(${stock.pe.toFixed(1)})`);
            sellScore += 1;
        }
    }
    // === 市场信息分析（新增）===
    let marketFactor = 0;
    let policyFactor = 0;
    try {
        // 获取市场信号
        const marketSignals = await (0, marketAnalysis_1.analyzeMarketSignals)();
        // 计算整体市场环境评分
        marketFactor = calcMarketScore(marketSignals);
        // 计算行业政策评分
        if (industry) {
            policyFactor = calcPolicyScore(marketSignals, industry);
        }
        // 将市场因素加入评分
        if (marketFactor > 0) {
            buyScore += marketFactor;
            reasons.push(`市场环境偏多(+${marketFactor})`);
        }
        else if (marketFactor < 0) {
            sellScore -= marketFactor;
            reasons.push(`市场环境偏空(${marketFactor})`);
        }
        if (policyFactor > 0) {
            buyScore += policyFactor;
            reasons.push(`政策面利好(+${policyFactor})`);
        }
        else if (policyFactor < 0) {
            sellScore -= policyFactor;
            reasons.push(`政策面利空(${policyFactor})`);
        }
    }
    catch (e) {
        console.error('获取市场信号失败:', e);
    }
    // 综合评分
    const combinedScore = buyScore - sellScore;
    // 判断信号
    let type = 'hold';
    let strength = 'weak';
    // 市场环境限制
    if (marketFactor <= -2 && buyScore > 0) {
        reasons.push('⚠️ 市场整体偏空，限制买入');
        buyScore = Math.floor(buyScore * 0.5);
    }
    if (buyScore >= 3 && buyScore > sellScore + 1) {
        type = 'buy';
        strength = buyScore >= 5 ? 'strong' : 'medium';
    }
    else if (sellScore >= 3 && sellScore > buyScore + 1) {
        type = 'sell';
        strength = sellScore >= 5 ? 'strong' : 'medium';
    }
    return {
        code: stock.code,
        name: stock.name,
        type,
        strength,
        reasons,
        price: latest.close,
        ma5: latestMa5,
        ma10: latestMa10,
        ma20: latestMa20,
        change,
        pe: stock.pe,
        industry,
        timestamp: new Date(),
        marketFactor,
        policyFactor,
        combinedScore
    };
}
// 扫描所有股票信号
async function scanAllSignalsV2() {
    const stocks = await prisma.stock.findMany();
    const signals = [];
    for (const stock of stocks) {
        const signal = await analyzeStockSignalV2(stock.code);
        if (signal && signal.type !== 'hold') {
            signals.push(signal);
        }
    }
    return signals.sort((a, b) => (b.combinedScore || 0) - (a.combinedScore || 0));
}
// 单只股票快速分析
async function analyzeStockSignalV2(code) {
    return analyzeStockSignalsV2(code);
}
exports.default = {
    analyzeStockSignalsV2,
    scanAllSignalsV2
};

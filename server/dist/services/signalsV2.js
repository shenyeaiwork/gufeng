"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeStockSignalsV3 = analyzeStockSignalsV3;
exports.scanAllSignalsV3 = scanAllSignalsV3;
exports.analyzeStockSignalsV2 = analyzeStockSignalsV2;
exports.scanAllSignalsV2 = scanAllSignalsV2;
// 智能交易信号引擎 v3 - 三重滤网 + Keltner + BB Squeeze
const client_1 = require("@prisma/client");
const marketAnalysis_1 = require("./marketAnalysis");
const indicators_1 = require("./indicators");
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
// 行业映射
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
            if (sig.direction === 'bullish')
                score += weight * 0.5;
            else if (sig.direction === 'bearish')
                score -= weight * 0.5;
        }
    }
    return Math.max(-3, Math.min(3, score));
}
// 计算政策因素评分
function calcPolicyScore(policySignals, industry) {
    let score = 0;
    for (const sig of policySignals) {
        if (sig.relatedSectors && sig.relatedSectors.length > 0) {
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
// 智能信号分析 v3 - 三重滤网 + 止损止盈
async function analyzeStockSignalsV3(code) {
    const stock = await prisma.stock.findUnique({ where: { code } });
    if (!stock)
        return null;
    const klines = await prisma.kline.findMany({
        where: { stockId: stock.id },
        orderBy: { date: 'desc' },
        take: 60
    });
    if (klines.length < 30)
        return null;
    klines.reverse();
    const highs = klines.map(k => k.high);
    const lows = klines.map(k => k.low);
    const closes = klines.map(k => k.close);
    const latest = klines[klines.length - 1];
    const prev = klines[klines.length - 2];
    const reasons = [];
    let buyScore = 0;
    let sellScore = 0;
    let stopLoss;
    let takeProfit;
    const industry = stock.industry || '';
    // === 1. 技术指标计算 ===
    // MA
    const ma5 = (0, indicators_1.calcMA)(closes, 5);
    const ma10 = (0, indicators_1.calcMA)(closes, 10);
    const ma20 = (0, indicators_1.calcMA)(closes, 20);
    const latestMa5 = ma5[ma5.length - 1];
    const latestMa10 = ma10[ma10.length - 1];
    const latestMa20 = ma20[ma20.length - 1];
    const prevMa5 = ma5[ma5.length - 2];
    const prevMa10 = ma10[ma10.length - 2];
    // RSI
    const rsi = (0, indicators_1.calcRSI)(closes, 14);
    const latestRsi = rsi[rsi.length - 1];
    // KDJ
    const kdj = (0, indicators_1.calcKDJ)(highs, lows, closes, 9);
    const latestK = kdj.k[kdj.k.length - 1];
    const latestD = kdj.d[kdj.d.length - 1];
    const latestJ = kdj.j[kdj.j.length - 1];
    const prevK = kdj.k[kdj.k.length - 2];
    const prevD = kdj.d[kdj.d.length - 2];
    // 布林带
    const boll = (0, indicators_1.calcBoll)(closes, 20, 2);
    const latestBollUpper = boll.upper[boll.upper.length - 1];
    const latestBollLower = boll.lower[boll.lower.length - 1];
    // Keltner Channel
    const keltner = (0, indicators_1.calcKeltner)(highs, lows, closes, 20, 20, 2);
    const latestKeltUpper = keltner.upper[keltner.upper.length - 1];
    const latestKeltMiddle = keltner.middle[keltner.middle.length - 1];
    const latestKeltLower = keltner.lower[keltner.lower.length - 1];
    const latestKeltATR = keltner.atr[keltner.atr.length - 1];
    // BB Squeeze
    const squeeze = (0, indicators_1.calcBBSqueeze)(boll, keltner, closes);
    const latestSqzOn = squeeze.sqzOn[squeeze.sqzOn.length - 1];
    const latestSqzOff = squeeze.sqzOff[squeeze.sqzOff.length - 1];
    const latestBandwidthPct = squeeze.bandwidthPct[squeeze.bandwidthPct.length - 1];
    // === 2. 三重滤网信号 ===
    const tripleResult = (0, indicators_1.tripleFilterSignal)(closes, closes, latest.close, keltner, rsi);
    if (tripleResult.finalSignal === 'buy') {
        buyScore += 3;
        reasons.push(`三重滤网确认买入(score=${tripleResult.score})`);
    }
    else if (tripleResult.finalSignal === 'sell') {
        sellScore += 3;
        reasons.push(`三重滤网确认卖出(score=${tripleResult.score})`);
    }
    // === 3. MA信号 ===
    if (prevMa5 && prevMa10 && latestMa5 && latestMa10) {
        if (prevMa5 <= prevMa10 && latestMa5 > latestMa10) {
            reasons.push('MA5金叉MA10，短期走强');
            buyScore += 2;
        }
        if (prevMa5 >= prevMa10 && latestMa5 < latestMa10) {
            reasons.push('MA5死叉MA10，短期走弱');
            sellScore += 2;
        }
    }
    // === 4. KDJ信号 ===
    if (latestK !== null && latestD !== null && prevK !== null && prevD !== null) {
        // KDJ金叉
        if (prevK <= prevD && latestK > latestD) {
            reasons.push(`KDJ金叉(K=${latestK.toFixed(1)},D=${latestD.toFixed(1)})`);
            buyScore += 2;
        }
        // KDJ死叉
        if (prevK >= prevD && latestK < latestD) {
            reasons.push(`KDJ死叉(K=${latestK.toFixed(1)},D=${latestD.toFixed(1)})`);
            sellScore += 2;
        }
        // J值超买超卖
        if (latestJ > 90) {
            reasons.push(`KDJ J值超买(${latestJ.toFixed(1)})`);
            sellScore += 1;
        }
        else if (latestJ < 10) {
            reasons.push(`KDJ J值超卖(${latestJ.toFixed(1)})`);
            buyScore += 1;
        }
    }
    // === 5. RSI信号 ===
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
    // === 6. BB Squeeze 信号 ===
    if (latestSqzOff) {
        reasons.push('BB Squeeze 挤压突破，波动可能放大');
        // 挤压突破后，根据趋势方向加重信号权重
        if (tripleResult.trendFilter === 'bull') {
            buyScore += 2;
        }
        else if (tripleResult.trendFilter === 'bear') {
            sellScore += 2;
        }
    }
    if (latestSqzOn) {
        reasons.push('BB Squeeze 挤压中，动能积蓄');
        // 挤压中不加分，等待突破确认
    }
    // === 7. 涨跌幅 ===
    const change = ((latest.close - prev.close) / prev.close) * 100;
    if (change > 5) {
        reasons.push(`今日大涨${change.toFixed(2)}%`);
        buyScore += 1;
    }
    else if (change < -5) {
        reasons.push(`今日大跌${change.toFixed(2)}%`);
        sellScore += 1;
    }
    // === 8. Keltner Channel 位置 ===
    if (latestKeltUpper !== null && latestKeltLower !== null) {
        if (latest.close < latestKeltLower) {
            reasons.push('价格跌破Keltner下轨，超卖');
            buyScore += 1;
        }
        else if (latest.close > latestKeltUpper) {
            reasons.push('价格突破Keltner上轨，超买');
            sellScore += 1;
        }
    }
    // === 9. 行业PE ===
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
    // === 10. 市场信息 ===
    let marketFactor = 0;
    let policyFactor = 0;
    try {
        const marketSignals = await (0, marketAnalysis_1.analyzeMarketSignals)();
        marketFactor = calcMarketScore(marketSignals);
        if (industry) {
            policyFactor = calcPolicyScore(marketSignals, industry);
        }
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
    // === 11. 计算止损止盈 ===
    const combinedScore = buyScore - sellScore;
    // 止损：最新价下方约2个ATR或成本价下方8%
    if (latestKeltATR !== null) {
        stopLoss = latest.close - 2 * latestKeltATR;
        // 止盈目标：上方2个ATR
        takeProfit = latest.close + 2 * latestKeltATR;
    }
    // === 12. 最终信号判断 ===
    let type = 'hold';
    let strength = 'weak';
    // 市场环境限制
    if (marketFactor <= -2 && buyScore > 0) {
        reasons.push('⚠️ 市场整体偏空，限制买入');
        buyScore = Math.floor(buyScore * 0.5);
    }
    if (buyScore >= 4 && buyScore > sellScore + 2) {
        type = 'buy';
        strength = buyScore >= 6 ? 'strong' : 'medium';
    }
    else if (sellScore >= 4 && sellScore > buyScore + 2) {
        type = 'sell';
        strength = sellScore >= 6 ? 'strong' : 'medium';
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
        combinedScore,
        keltnerChannel: latestKeltUpper !== null ? {
            upper: latestKeltUpper,
            middle: latestKeltMiddle,
            lower: latestKeltLower,
            atr: latestKeltATR
        } : undefined,
        bbSqueeze: latestBandwidthPct !== null ? {
            sqzOn: latestSqzOn,
            sqzOff: latestSqzOff,
            bandwidthPct: latestBandwidthPct
        } : undefined,
        kdj: latestK !== null ? { k: latestK, d: latestD, j: latestJ } : undefined,
        tripleFilter: {
            trendFilter: tripleResult.trendFilter,
            momentumFilter: tripleResult.momentumFilter,
            entryFilter: tripleResult.entryFilter,
            finalSignal: tripleResult.finalSignal,
            score: tripleResult.score
        },
        stopLoss,
        takeProfit
    };
}
// 扫描所有股票信号 v3
async function scanAllSignalsV3() {
    const stocks = await prisma.stock.findMany();
    const signals = [];
    for (const stock of stocks) {
        const signal = await analyzeStockSignalsV3(stock.code);
        if (signal && signal.type !== 'hold') {
            signals.push(signal);
        }
    }
    return signals.sort((a, b) => (b.combinedScore || 0) - (a.combinedScore || 0));
}
// 兼容旧接口
async function analyzeStockSignalsV2(code) {
    return analyzeStockSignalsV3(code);
}
async function scanAllSignalsV2() {
    return scanAllSignalsV3();
}
exports.default = {
    analyzeStockSignalsV2,
    analyzeStockSignalsV3,
    scanAllSignalsV2,
    scanAllSignalsV3
};

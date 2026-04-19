"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeStockSignals = analyzeStockSignals;
exports.scanAllSignals = scanAllSignals;
exports.getBuyRecommendations = getBuyRecommendations;
exports.getSellWarnings = getSellWarnings;
// 买卖信号引擎
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
// 行业PE评估标准
const INDUSTRY_PE_RANGES = {
    '银行': { low: 5, high: 10, name: '银行' },
    '保险': { low: 8, high: 20, name: '保险' },
    '地产': { low: 6, high: 15, name: '地产' },
    '白酒': { low: 18, high: 40, name: '白酒' },
    '家电': { low: 10, high: 25, name: '家电' },
    '医药': { low: 20, high: 50, name: '医药' },
    '医疗器械': { low: 20, high: 50, name: '医疗器械' },
    '新能源': { low: 25, high: 60, name: '新能源' },
    '半导体': { low: 30, high: 80, name: '半导体' },
    '消费电子': { low: 15, high: 35, name: '消费电子' },
    '互联网金融': { low: 20, high: 50, name: '互联网金融' },
    '电力': { low: 15, high: 35, name: '电力' },
    '光伏': { low: 20, high: 45, name: '光伏' },
    '安防': { low: 15, high: 35, name: '安防' },
    '汽车': { low: 15, high: 40, name: '汽车' },
};
// 计算行业PE得分
function calcPEScore(pe, industry) {
    const range = INDUSTRY_PE_RANGES[industry] || { low: 10, high: 30 };
    const score = Math.min(100, Math.max(0, ((pe - range.low) / (range.high - range.low)) * 100));
    let level;
    if (score < 30)
        level = '低估';
    else if (score < 70)
        level = '合理';
    else
        level = '高估';
    return { score: Math.round(score), level };
}
// 计算移动平均线
function calcMA(prices, period) {
    const result = [];
    for (let i = 0; i < prices.length; i++) {
        if (i < period - 1) {
            result.push(null);
        }
        else {
            const sum = prices.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
            result.push(sum / period);
        }
    }
    return result;
}
// 计算RSI
function calcRSI(closes, period = 14) {
    const result = [];
    for (let i = 0; i < closes.length; i++) {
        if (i < period) {
            result.push(null);
        }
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
            if (avgLoss === 0)
                result.push(100);
            else
                result.push(100 - 100 / (1 + avgGain / avgLoss));
        }
    }
    return result;
}
// 计算MACD
function calcMACD(closes) {
    const ema12 = calcEMA(closes, 12);
    const ema26 = calcEMA(closes, 26);
    const dif = ema12.map((v, i) => v !== null && ema26[i] !== null ? v - ema26[i] : null);
    const dea = calcEMA(dif.filter(v => v !== null), 9);
    const macd = dif.map((v, i) => {
        if (v === null)
            return null;
        const deaVal = dea[i - (dif.length - dea.length)];
        return deaVal !== undefined && deaVal !== null ? (v - deaVal) * 2 : null;
    });
    return {
        dif: dif.filter(v => v !== null),
        dea: dea.filter(v => v !== null),
        macd: macd.filter(v => v !== null)
    };
}
function calcEMA(prices, period) {
    const result = [];
    const multiplier = 2 / (period + 1);
    for (let i = 0; i < prices.length; i++) {
        if (i < period - 1) {
            result.push(null);
        }
        else if (i === period - 1) {
            const sum = prices.slice(0, period).reduce((a, b) => a + b, 0);
            result.push(sum / period);
        }
        else {
            result.push((prices[i] - result[i - 1]) * multiplier + result[i - 1]);
        }
    }
    return result;
}
// 分析股票信号
async function analyzeStockSignals(code) {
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
    // 反转顺序，从旧到新
    klines.reverse();
    const closes = klines.map(k => k.close);
    const latest = klines[klines.length - 1];
    const prev = klines[klines.length - 2];
    const reasons = [];
    let buyScore = 0;
    let sellScore = 0;
    // 1. MA分析
    const ma5 = calcMA(closes, 5);
    const ma10 = calcMA(closes, 10);
    const ma20 = calcMA(closes, 20);
    const latestMa5 = ma5[ma5.length - 1];
    const latestMa10 = ma10[ma10.length - 1];
    const latestMa20 = ma20[ma20.length - 1];
    const prevMa5 = ma5[ma5.length - 2];
    const prevMa10 = ma10[ma10.length - 2];
    const prevMa20 = ma20[ma20.length - 2];
    // MA5金叉MA10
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
    // 价格突破MA20
    if (latestMa20 && prevMa20) {
        if (prev.close <= prevMa20 && latest.close > latestMa20) {
            reasons.push('突破MA20均线，趋势转强');
            buyScore += 1;
        }
        if (prev.close >= prevMa20 && latest.close < latestMa20) {
            reasons.push('跌破MA20均线，趋势转弱');
            sellScore += 1;
        }
    }
    // 2. RSI分析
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
    // 3. 涨跌幅分析
    const change = ((latest.close - prev.close) / prev.close) * 100;
    if (change > 5) {
        reasons.push(`今日大涨${change.toFixed(2)}%`);
        buyScore += 1;
    }
    else if (change < -5) {
        reasons.push(`今日大跌${change.toFixed(2)}%`);
        sellScore += 1;
    }
    // 4. 连续涨跌分析
    let upDays = 0, downDays = 0;
    for (let i = klines.length - 1; i > 0; i--) {
        if (klines[i].close > klines[i - 1].close)
            upDays++;
        else if (klines[i].close < klines[i - 1].close)
            downDays++;
        if (upDays >= 3 || downDays >= 3)
            break;
    }
    if (upDays >= 3) {
        reasons.push(`连续${upDays}天上涨`);
        buyScore += 1;
    }
    if (downDays >= 3) {
        reasons.push(`连续${downDays}天下跌`);
        sellScore += 1;
    }
    // 5. 行业PE评估
    const industry = stock.industry || '';
    let peScore = 0;
    let peLevel = '';
    if (stock.pe && industry) {
        const peResult = calcPEScore(stock.pe, industry);
        peScore = peResult.score;
        peLevel = peResult.level;
        if (peResult.level === '低估') {
            reasons.push(`${industry}行业PE低估(${stock.pe.toFixed(1)})，估值修复空间大`);
            buyScore += 2;
        }
        else if (peResult.level === '高估') {
            reasons.push(`${industry}行业PE高估(${stock.pe.toFixed(1)})，注意估值风险`);
            sellScore += 1;
        }
    }
    // 判断信号类型
    let type = 'hold';
    let strength = 'weak';
    if (buyScore >= 3 && buyScore > sellScore + 2) {
        type = 'buy';
        strength = buyScore >= 5 ? 'strong' : 'medium';
    }
    else if (sellScore >= 3 && sellScore > buyScore + 2) {
        type = 'sell';
        strength = sellScore >= 5 ? 'strong' : 'medium';
    }
    else if (reasons.length === 0) {
        reasons.push('无明显信号，建议观望');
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
        peScore,
        peLevel,
        industry,
        timestamp: new Date()
    };
}
// 扫描所有股票信号
async function scanAllSignals() {
    const stocks = await prisma.stock.findMany();
    const signals = [];
    for (const stock of stocks) {
        const signal = await analyzeStockSignals(stock.code);
        if (signal && signal.type !== 'hold') {
            signals.push(signal);
        }
    }
    // 按信号强度排序
    return signals.sort((a, b) => {
        const scoreA = a.type === 'buy' ? 1 : -1;
        const scoreB = b.type === 'buy' ? 1 : -1;
        return scoreB - scoreA;
    });
}
// 获取买入推荐
async function getBuyRecommendations(limit = 10) {
    const signals = await scanAllSignals();
    return signals
        .filter(s => s.type === 'buy')
        .slice(0, limit);
}
// 获取卖出警告
async function getSellWarnings(limit = 10) {
    const signals = await scanAllSignals();
    return signals
        .filter(s => s.type === 'sell')
        .slice(0, limit);
}

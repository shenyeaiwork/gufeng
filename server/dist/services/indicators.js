"use strict";
// 技术指标计算模块
Object.defineProperty(exports, "__esModule", { value: true });
exports.calcMA = calcMA;
exports.calcMACD = calcMACD;
exports.calcKDJ = calcKDJ;
exports.calcRSI = calcRSI;
exports.calcBoll = calcBoll;
exports.generateSignal = generateSignal;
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
// 计算 MACD
function calcMACD(closes, fast = 12, slow = 26, signal = 9) {
    const emaFast = calcEMA(closes, fast);
    const emaSlow = calcEMA(closes, slow);
    const dif = emaFast.map((v, i) => v !== null && emaSlow[i] !== null ? v - emaSlow[i] : null);
    const dea = calcEMA(dif.filter(v => v !== null), signal);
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
// 计算 EMA
function calcEMA(prices, period) {
    const result = [];
    const multiplier = 2 / (period + 1);
    let firstSum = 0;
    for (let i = 0; i < prices.length; i++) {
        if (i < period - 1) {
            firstSum += prices[i];
            result.push(null);
        }
        else if (i === period - 1) {
            firstSum += prices[i];
            result.push(firstSum / period);
        }
        else {
            const prev = result[i - 1];
            result.push((prices[i] - prev) * multiplier + prev);
        }
    }
    return result;
}
// 计算 KDJ
function calcKDJ(highs, lows, closes, n = 9) {
    const k = [];
    const d = [];
    const j = [];
    for (let i = 0; i < closes.length; i++) {
        if (i < n - 1) {
            k.push(null);
            d.push(null);
            j.push(null);
        }
        else {
            const highN = Math.max(...highs.slice(i - n + 1, i + 1));
            const lowN = Math.min(...lows.slice(i - n + 1, i + 1));
            const rsv = highN === lowN ? 50 : ((closes[i] - lowN) / (highN - lowN)) * 100;
            const prevK = k[i - 1] ?? 50;
            const prevD = d[i - 1] ?? 50;
            const curK = (2 / 3) * prevK + (1 / 3) * rsv;
            const curD = (2 / 3) * prevD + (1 / 3) * curK;
            const curJ = 3 * curK - 2 * curD;
            k.push(curK);
            d.push(curD);
            j.push(curJ);
        }
    }
    return { k, d, j };
}
// 计算 RSI
function calcRSI(closes, period = 14) {
    const result = [];
    for (let i = 0; i < closes.length; i++) {
        if (i < period) {
            result.push(null);
        }
        else {
            let gains = 0;
            let losses = 0;
            for (let j = i - period + 1; j <= i; j++) {
                const change = closes[j] - closes[j - 1];
                if (change > 0) {
                    gains += change;
                }
                else {
                    losses -= change;
                }
            }
            const avgGain = gains / period;
            const avgLoss = losses / period;
            if (avgLoss === 0) {
                result.push(100);
            }
            else {
                const rs = avgGain / avgLoss;
                result.push(100 - (100 / (1 + rs)));
            }
        }
    }
    return result;
}
// 布林带
function calcBoll(closes, n = 20, k = 2) {
    const mid = calcMA(closes, n);
    const upper = [];
    const lower = [];
    for (let i = 0; i < closes.length; i++) {
        if (i < n - 1) {
            upper.push(null);
            lower.push(null);
        }
        else {
            const slice = closes.slice(i - n + 1, i + 1);
            const std = Math.sqrt(slice.reduce((sum, v) => sum + (v - mid[i]) ** 2, 0) / n);
            upper.push(mid[i] + k * std);
            lower.push(mid[i] - k * std);
        }
    }
    return { upper, mid, lower };
}
// 判断买卖信号 (简单策略)
function generateSignal(klines) {
    if (klines.length < 3)
        return null;
    const today = klines[klines.length - 1];
    const yesterday = klines[klines.length - 2];
    const signals = [];
    // MA5 上穿 MA10
    if (today.ma5 && today.ma10 && yesterday.ma5 && yesterday.ma10) {
        if (yesterday.ma5 <= yesterday.ma10 && today.ma5 > today.ma10) {
            signals.push('MA5金叉MA10');
        }
        if (yesterday.ma5 >= yesterday.ma10 && today.ma5 < today.ma10) {
            signals.push('MA5死叉MA10');
        }
    }
    // 价格站上MA20
    if (today.ma20 && yesterday.ma20) {
        if (yesterday.close <= yesterday.ma20 && today.close > today.ma20) {
            signals.push('突破MA20');
        }
        if (yesterday.close >= yesterday.ma20 && today.close < today.ma20) {
            signals.push('跌破MA20');
        }
    }
    return signals.length > 0 ? signals : null;
}

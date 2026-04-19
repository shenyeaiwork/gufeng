// 技术指标计算模块

// 计算移动平均线
export function calcMA(prices: number[], period: number): (number | null)[] {
  const result: (number | null)[] = [];
  
  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) {
      result.push(null);
    } else {
      const sum = prices.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
      result.push(sum / period);
    }
  }
  
  return result;
}

// 计算 MACD
export function calcMACD(closes: number[], fast = 12, slow = 26, signal = 9) {
  const emaFast = calcEMA(closes, fast);
  const emaSlow = calcEMA(closes, slow);
  
  const dif = emaFast.map((v, i) => v !== null && emaSlow[i] !== null ? v - emaSlow[i]! : null);
  
  const dea = calcEMA(dif.filter(v => v !== null) as number[], signal);
  
  const macd = dif.map((v, i) => {
    if (v === null) return null;
    const deaVal = dea[i - (dif.length - dea.length)];
    return deaVal !== undefined && deaVal !== null ? (v - deaVal) * 2 : null;
  });
  
  return { 
    dif: dif.filter(v => v !== null) as number[], 
    dea: dea.filter(v => v !== null) as number[], 
    macd: macd.filter(v => v !== null) as number[] 
  };
}

// 计算 EMA
function calcEMA(prices: number[], period: number): (number | null)[] {
  const result: (number | null)[] = [];
  const multiplier = 2 / (period + 1);
  
  let firstSum = 0;
  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) {
      firstSum += prices[i];
      result.push(null);
    } else if (i === period - 1) {
      firstSum += prices[i];
      result.push(firstSum / period);
    } else {
      const prev = result[i - 1]!;
      result.push((prices[i] - prev) * multiplier + prev);
    }
  }
  
  return result;
}

// 计算 KDJ
export function calcKDJ(highs: number[], lows: number[], closes: number[], n = 9) {
  const k: (number | null)[] = [];
  const d: (number | null)[] = [];
  const j: (number | null)[] = [];
  
  for (let i = 0; i < closes.length; i++) {
    if (i < n - 1) {
      k.push(null);
      d.push(null);
      j.push(null);
    } else {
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
export function calcRSI(closes: number[], period = 14): (number | null)[] {
  const result: (number | null)[] = [];
  
  for (let i = 0; i < closes.length; i++) {
    if (i < period) {
      result.push(null);
    } else {
      let gains = 0;
      let losses = 0;
      
      for (let j = i - period + 1; j <= i; j++) {
        const change = closes[j] - closes[j - 1];
        if (change > 0) {
          gains += change;
        } else {
          losses -= change;
        }
      }
      
      const avgGain = gains / period;
      const avgLoss = losses / period;
      
      if (avgLoss === 0) {
        result.push(100);
      } else {
        const rs = avgGain / avgLoss;
        result.push(100 - (100 / (1 + rs)));
      }
    }
  }
  
  return result;
}

// 布林带
export function calcBoll(closes: number[], n = 20, k = 2) {
  const mid = calcMA(closes, n);
  const upper: (number | null)[] = [];
  const lower: (number | null)[] = [];

  for (let i = 0; i < closes.length; i++) {
    if (i < n - 1) {
      upper.push(null);
      lower.push(null);
    } else {
      const slice = closes.slice(i - n + 1, i + 1);
      const std = Math.sqrt(slice.reduce((sum, v) => sum + (v - mid[i]!) ** 2, 0) / n);
      upper.push(mid[i]! + k * std);
      lower.push(mid[i]! - k * std);
    }
  }

  return { upper, mid, lower };
}

// ==================== Keltner Channel ====================

export interface KeltnerChannel {
  upper: (number | null)[];
  middle: (number | null)[];
  lower: (number | null)[];
  atr: (number | null)[];
}

/**
 * 计算 Keltner Channel
 * 中轨: EMA(close, period)
 * 上下轨: EMA ± multiplier * ATR
 * period: EMA周期 (默认20)
 * atrPeriod: ATR周期 (默认20)
 * multiplier: 通道倍数 (默认2)
 */
export function calcKeltner(
  highs: number[],
  lows: number[],
  closes: number[],
  period = 20,
  atrPeriod = 20,
  multiplier = 2
): KeltnerChannel {
  const upper: (number | null)[] = [];
  const middle: (number | null)[] = [];
  const lower: (number | null)[] = [];
  const atr: (number | null)[] = [];

  // ATR = EMA(TrueRange, atrPeriod)
  const trs: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (i === 0) {
      trs.push(highs[i] - lows[i]);
    } else {
      const tr = Math.max(
        highs[i] - lows[i],
        Math.abs(highs[i] - closes[i - 1]),
        Math.abs(lows[i] - closes[i - 1])
      );
      trs.push(tr);
    }
  }

  const emaTR = calcEMA_Array(trs, atrPeriod);
  const emaClose = calcEMA_Array(closes, period);

  for (let i = 0; i < closes.length; i++) {
    if (i < period - 1 || i < atrPeriod - 1) {
      upper.push(null);
      middle.push(null);
      lower.push(null);
      atr.push(null);
    } else {
      const m = emaClose[i]!;
      const a = emaTR[i]!;
      middle.push(m);
      upper.push(m + multiplier * a);
      lower.push(m - multiplier * a);
      atr.push(a);
    }
  }

  return { upper, middle, lower, atr };
}

/**
 * 计算 EMA (数组版本，返回纯数字数组)
 */
function calcEMA_Array(prices: number[], period: number): (number | null)[] {
  const result: (number | null)[] = [];
  const multiplier = 2 / (period + 1);

  let firstSum = 0;
  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) {
      firstSum += prices[i];
      result.push(null);
    } else if (i === period - 1) {
      firstSum += prices[i];
      result.push(firstSum / period);
    } else {
      const prev = result[i - 1]!;
      result.push((prices[i] - prev) * multiplier + prev);
    }
  }

  return result;
}

// ==================== BB Squeeze ====================

export interface BBSqueeze {
  sqzOn: boolean[];       // 是否在挤压状态
  sqzOff: boolean[];      // 是否结束挤压（可以关注方向）
  sqzHist: number[];      // Squeeze 指标柱状图 (KC宽度 - BB宽度，>0表示挤压结束)
  bandwidth: (number | null)[];
  bandwidthPct: (number | null)[];
}

/**
 * 计算 BB Squeeze
 * 当布林带宽度 < Keltner Channel 宽度时，为挤压状态
 * 挤压结束后可能出现大幅波动
 * @param boll - 布林带计算结果
 * @param keltner - Keltner Channel 计算结果
 * @param closes - 收盘价（用于计算带宽百分比）
 */
export function calcBBSqueeze(
  boll: { upper: (number | null)[]; mid: (number | null)[]; lower: (number | null)[] },
  keltner: KeltnerChannel,
  closes: number[]
): BBSqueeze {
  const sqzOn: boolean[] = [];
  const sqzOff: boolean[] = [];
  const sqzHist: number[] = [];
  const bandwidth: (number | null)[] = [];
  const bandwidthPct: (number | null)[] = [];

  for (let i = 0; i < closes.length; i++) {
    if (boll.upper[i] === null || keltner.upper[i] === null) {
      sqzOn.push(false);
      sqzOff.push(false);
      sqzHist.push(0);
      bandwidth.push(null);
      bandwidthPct.push(null);
    } else {
      const bbWidth = boll.upper[i]! - boll.lower[i]!;
      const kcWidth = keltner.upper[i]! - keltner.lower[i]!;

      bandwidth.push(bbWidth);
      bandwidthPct.push(bbWidth / keltner.middle[i]!);

      const hist = kcWidth - bbWidth;
      sqzHist.push(hist);

      // 挤压中：BB宽度 < KC宽度
      const isOn = bbWidth < kcWidth;
      sqzOn.push(isOn);

      // 挤压结束：从挤压状态转为非挤压
      const wasOn = i > 0 && sqzOn[i - 1];
      sqzOff.push(wasOn && !isOn);
    }
  }

  return { sqzOn, sqzOff, sqzHist, bandwidth, bandwidthPct };
}

// ==================== 三重滤网辅助 ====================

export interface TripleFilterSignal {
  trendFilter: 'bull' | 'bear' | 'neutral';  // 第一层：长期趋势
  momentumFilter: 'buy' | 'sell' | 'wait';    // 第二层：动量
  entryFilter: 'buy' | 'sell' | 'wait';       // 第三层：入场点
  finalSignal: 'buy' | 'sell' | 'hold';
  score: number;
}

/**
 * 三重滤网信号生成
 * 第一层（周线）：趋势滤网 - 判断长期方向
 * 第二层（日线）：动量滤网 - 判断短期动量
 * 第三层（小时/分钟）：入场点滤网 - 找最佳入场时机
 */
export function tripleFilterSignal(
  weeklyCloses: number[],
  dailyCloses: number[],
  latestClose: number,
  keltner: KeltnerChannel,
  rsi: (number | null)[]
): TripleFilterSignal {
  const result: TripleFilterSignal = {
    trendFilter: 'neutral',
    momentumFilter: 'wait',
    entryFilter: 'wait',
    finalSignal: 'hold',
    score: 0
  };

  // === 第一层：周线趋势滤网 ===
  if (weeklyCloses.length >= 20) {
    const weeklyEMA = calcEMA_Array(weeklyCloses, 20);
    const latestEMA = weeklyEMA[weeklyEMA.length - 1];
    const prevEMA = weeklyEMA[weeklyEMA.length - 2];

    if (latestEMA !== null && prevEMA !== null) {
      if (latestEMA > prevEMA) {
        result.trendFilter = 'bull';
        result.score += 2;
      } else if (latestEMA < prevEMA) {
        result.trendFilter = 'bear';
        result.score -= 2;
      }
    }
  }

  // === 第二层：日线动量滤网 ===
  const latestRSI = rsi[rsi.length - 1];
  if (dailyCloses.length >= 10) {
    const dailyEMA = calcEMA_Array(dailyCloses, 10);
    const latestDEMA = dailyEMA[dailyEMA.length - 1];

    if (latestRSI !== null && latestDEMA !== null) {
      // 日线EMA多头 + RSI处于强势区间
      if (latestClose > latestDEMA && latestRSI > 50 && latestRSI < 80) {
        result.momentumFilter = 'buy';
        result.score += 2;
      } else if (latestClose < latestDEMA && latestRSI < 50 && latestRSI > 20) {
        result.momentumFilter = 'sell';
        result.score -= 2;
      } else if (latestRSI <= 30) {
        // RSI超卖，动量转多
        result.momentumFilter = 'buy';
        result.score += 1;
      } else if (latestRSI >= 70) {
        result.momentumFilter = 'sell';
        result.score -= 1;
      }
    }
  }

  // === 第三层：Keltner入场点 ===
  const len = keltner.middle.length;
  if (keltner.lower[len - 1] !== null && keltner.upper[len - 1] !== null) {
    const lower = keltner.lower[len - 1]!;
    const upper = keltner.upper[len - 1]!;

    // 价格从下方接近下轨（超卖区域）
    if (latestClose < lower && result.trendFilter === 'bull') {
      result.entryFilter = 'buy';
      result.score += 2;
    }
    // 价格从上方接近上轨（超买区域）
    else if (latestClose > upper && result.trendFilter === 'bear') {
      result.entryFilter = 'sell';
      result.score += 2;
    }
    // 价格在中轨上方回踩
    else if (latestClose > keltner.middle[len - 1]! && result.momentumFilter === 'buy') {
      result.entryFilter = 'buy';
      result.score += 1;
    }
    // 价格在中轨下方反弹
    else if (latestClose < keltner.middle[len - 1]! && result.momentumFilter === 'sell') {
      result.entryFilter = 'sell';
      result.score += 1;
    }
  }

  // === 综合评分判断 ===
  if (result.score >= 3 && result.trendFilter === 'bull') {
    result.finalSignal = 'buy';
  } else if (result.score <= -3 && result.trendFilter === 'bear') {
    result.finalSignal = 'sell';
  } else {
    result.finalSignal = 'hold';
  }

  return result;
}

// 判断买卖信号 (简单策略)
export function generateSignal(klines: { close: number; ma5?: number; ma10?: number; ma20?: number }[]) {
  if (klines.length < 3) return null;

  const today = klines[klines.length - 1];
  const yesterday = klines[klines.length - 2];

  const signals: string[] = [];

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
    if (yesterday.close >= yesterday.ma20 && today.close < yesterday.ma20) {
      signals.push('跌破MA20');
    }
  }

  return signals.length > 0 ? signals : null;
}

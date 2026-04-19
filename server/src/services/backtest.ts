// 回测框架服务
import { PrismaClient } from '@prisma/client'
import { fetchHKKline } from '../data/fetcher'

const prisma = new PrismaClient()

export interface BacktestConfig {
  startDate: string
  endDate: string
  initialCapital: number
  stockCodes: string[]
  strategy: 'ma' | 'rsi' | 'macd' | 'pe' | 'combo'
}

export interface BacktestResult {
  trades: Trade[]
  metrics: PerformanceMetrics
  equityCurve: EquityPoint[]
}

export interface Trade {
  date: string
  symbol: string
  type: 'buy' | 'sell'
  price: number
  quantity: number
  amount: number
  reason: string
}

export interface EquityPoint {
  date: string
  totalValue: number
  cash: number
  positions: number
}

export interface PerformanceMetrics {
  totalReturn: number           // 总收益率
  annualizedReturn: number       // 年化收益率
  sharpeRatio: number           // 夏普比率
  maxDrawdown: number            // 最大回撤
  winRate: number               // 胜率
  profitFactor: number          // 盈利因子
  totalTrades: number           // 总交易次数
  avgHoldingDays: number        // 平均持仓天数
  avgProfit: number             // 平均收益
  maxProfit: number             // 最大单笔盈利
  maxLoss: number               // 最大单笔亏损
}

// 简单的MA策略信号
function maSignal(prices: { date: string, close: number }[], index: number): 'buy' | 'sell' | null {
  if (index < 20) return null
  
  const closes = prices.map(p => p.close)
  const ma5 = closes.slice(index - 5, index).reduce((a, b) => a + b, 0) / 5
  const ma10 = closes.slice(index - 10, index).reduce((a, b) => a + b, 0) / 10
  const ma20 = closes.slice(index - 20, index).reduce((a, b) => a + b, 0) / 20
  
  const prevMa5 = closes.slice(index - 6, index - 1).reduce((a, b) => a + b, 0) / 5
  const prevMa10 = closes.slice(index - 11, index - 1).reduce((a, b) => a + b, 0) / 10
  
  // 金叉
  if (prevMa5 <= prevMa10 && ma5 > ma10 && closes[index] > ma20) {
    return 'buy'
  }
  // 死叉
  if (prevMa5 >= prevMa10 && ma5 < ma10) {
    return 'sell'
  }
  
  return null
}

// RSI策略信号
function rsiSignal(prices: { date: string, close: number }[], index: number): 'buy' | 'sell' | null {
  if (index < 15) return null
  
  const closes = prices.map(p => p.close)
  let gains = 0, losses = 0
  for (let i = index - 14; i <= index; i++) {
    const change = closes[i] - closes[i - 1]
    if (change > 0) gains += change
    else losses -= change
  }
  const avgGain = gains / 14
  const avgLoss = losses / 14
  const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss)
  
  if (rsi < 30) return 'buy'
  if (rsi > 70) return 'sell'
  
  return null
}

// PE策略信号
function peSignal(pe: number | null, industry: string): 'buy' | 'sell' | null {
  if (!pe) return null
  
  const industryRanges: Record<string, { low: number, high: number }> = {
    '银行': { low: 5, high: 10 },
    '保险': { low: 8, high: 20 },
    '地产': { low: 6, high: 15 },
    '白酒': { low: 18, high: 40 },
    '医药': { low: 20, high: 50 },
    '新能源': { low: 25, high: 60 },
    '半导体': { low: 30, high: 80 },
  }
  
  const range = industryRanges[industry] || { low: 10, high: 30 }
  
  if (pe < range.low) return 'buy'
  if (pe > range.high) return 'sell'
  
  return null
}

// 组合策略信号
function comboSignal(prices: { date: string, close: number }[], index: number, pe: number | null, industry: string): 'buy' | 'sell' | null {
  const ma = maSignal(prices, index)
  const rsi = rsiSignal(prices, index)
  const peSig = peSignal(pe, industry)
  
  let buyScore = 0
  let sellScore = 0
  
  if (ma === 'buy') buyScore += 2
  if (ma === 'sell') sellScore += 2
  if (rsi === 'buy') buyScore += 1
  if (rsi === 'sell') sellScore += 1
  if (peSig === 'buy') buyScore += 1
  if (peSig === 'sell') sellScore += 1
  
  if (buyScore >= 3) return 'buy'
  if (sellScore >= 3) return 'sell'
  
  return null
}

// 运行回测
export async function runBacktest(config: BacktestConfig): Promise<BacktestResult> {
  const { startDate, endDate, initialCapital, stockCodes, strategy } = config
  
  const trades: Trade[] = []
  let cash = initialCapital
  const holdings: Map<string, { quantity: number, cost: number }> = new Map()
  const equityCurve: EquityPoint[] = []
  
  // 获取所有股票数据
  const stockData = new Map<string, { date: string, close: number }[]>()
  
  for (const code of stockCodes) {
    const stock = await prisma.stock.findUnique({ where: { code } })
    if (!stock) continue
    
    const klines = await prisma.kline.findMany({
      where: {
        stockId: stock.id,
        date: { gte: startDate, lte: endDate }
      },
      orderBy: { date: 'asc' }
    })
    
    stockData.set(code, klines.map(k => ({ date: k.date, close: k.close })))
  }
  
  // 获取所有交易日
  const allDates = new Set<string>()
  for (const [, data] of stockData) {
    data.forEach(d => allDates.add(d.date))
  }
  const sortedDates = Array.from(allDates).sort()
  
  // 逐日回测
  for (const date of sortedDates) {
    for (const code of stockCodes) {
      const data = stockData.get(code)
      if (!data) continue
      
      const index = data.findIndex(d => d.date === date)
      if (index < 20) continue
      
      const stock = await prisma.stock.findUnique({ where: { code } })
      const pe = stock?.pe || null
      const industry = stock?.industry || ''
      
      // 获取信号
      let signal: 'buy' | 'sell' | null = null
      
      switch (strategy) {
        case 'ma':
          signal = maSignal(data, index)
          break
        case 'rsi':
          signal = rsiSignal(data, index)
          break
        case 'pe':
          signal = peSignal(pe, industry)
          break
        case 'combo':
          signal = comboSignal(data, index, pe, industry)
          break
        default:
          signal = maSignal(data, index)
      }
      
      if (!signal) continue
      
      const price = data[index].close
      const holding = holdings.get(code)
      
      // 买入信号
      if (signal === 'buy' && !holding && cash > 0) {
        const quantity = Math.floor(cash / price / 100) * 100  // 按手买入
        if (quantity > 0) {
          const amount = quantity * price
          cash -= amount
          holdings.set(code, { quantity, cost: price })
          trades.push({
            date,
            symbol: code,
            type: 'buy',
            price,
            quantity,
            amount,
            reason: `${strategy}策略信号`
          })
        }
      }
      
      // 卖出信号
      if (signal === 'sell' && holding) {
        const amount = holding.quantity * price
        cash += amount
        trades.push({
          date,
          symbol: code,
          type: 'sell',
          price,
          quantity: holding.quantity,
          amount,
          reason: `${strategy}策略信号`
        })
        holdings.delete(code)
      }
    }
    
    // 记录每日权益
    let positionsValue = 0
    for (const [code, holding] of holdings) {
      const data = stockData.get(code)
      if (data) {
        const todayData = data.find(d => d.date === date)
        if (todayData) {
          positionsValue += holding.quantity * todayData.close
        }
      }
    }
    
    equityCurve.push({
      date,
      totalValue: cash + positionsValue,
      cash,
      positions: holdings.size
    })
  }
  
  // 计算绩效指标
  const metrics = calculateMetrics(trades, equityCurve, initialCapital)
  
  return { trades, metrics, equityCurve }
}

// 计算绩效指标
function calculateMetrics(trades: Trade[], equityCurve: EquityPoint[], initialCapital: number): PerformanceMetrics {
  if (equityCurve.length === 0) {
    return {
      totalReturn: 0,
      annualizedReturn: 0,
      sharpeRatio: 0,
      maxDrawdown: 0,
      winRate: 0,
      profitFactor: 0,
      totalTrades: 0,
      avgHoldingDays: 0,
      avgProfit: 0,
      maxProfit: 0,
      maxLoss: 0
    }
  }
  
  const finalValue = equityCurve[equityCurve.length - 1].totalValue
  const totalReturn = (finalValue - initialCapital) / initialCapital
  
  // 年化收益率
  const days = equityCurve.length
  const years = days / 252
  const annualizedReturn = Math.pow(1 + totalReturn, 1 / years) - 1
  
  // 最大回撤
  let maxValue = initialCapital
  let maxDrawdown = 0
  for (const point of equityCurve) {
    if (point.totalValue > maxValue) maxValue = point.totalValue
    const drawdown = (maxValue - point.totalValue) / maxValue
    if (drawdown > maxDrawdown) maxDrawdown = drawdown
  }
  
  // 夏普比率（假设无风险利率3%）
  const returns: number[] = []
  for (let i = 1; i < equityCurve.length; i++) {
    returns.push((equityCurve[i].totalValue - equityCurve[i-1].totalValue) / equityCurve[i-1].totalValue)
  }
  const avgReturn = returns.reduce((a, b) => a + b, 0) / returns.length
  const stdReturn = Math.sqrt(returns.map(r => Math.pow(r - avgReturn, 2)).reduce((a, b) => a + b, 0) / returns.length)
  const sharpeRatio = stdReturn === 0 ? 0 : (avgReturn - 0.03 / 252) / stdReturn * Math.sqrt(252)
  
  // 交易统计
  const completedTrades: { profit: number, days: number }[] = []
  let buyTrades: { date: string, price: number } | null = null
  
  for (const trade of trades) {
    if (trade.type === 'buy') {
      buyTrades = { date: trade.date, price: trade.price }
    } else if (buyTrades) {
      const profit = (trade.price - buyTrades.price) / buyTrades.price
      const days = Math.floor((new Date(trade.date).getTime() - new Date(buyTrades.date).getTime()) / (1000 * 60 * 60 * 24))
      completedTrades.push({ profit, days })
      buyTrades = null
    }
  }
  
  const wins = completedTrades.filter(t => t.profit > 0)
  const winRate = completedTrades.length > 0 ? wins.length / completedTrades.length : 0
  
  const totalProfit = wins.reduce((a, b) => a + b.profit, 0)
  const losses = completedTrades.filter(t => t.profit < 0)
  const totalLoss = Math.abs(losses.reduce((a, b) => a + b.profit, 0))
  const profitFactor = totalLoss > 0 ? totalProfit / totalLoss : totalProfit > 0 ? Infinity : 0
  
  const avgHoldingDays = completedTrades.length > 0 
    ? completedTrades.reduce((a, b) => a + b.days, 0) / completedTrades.length 
    : 0
  
  const profits = completedTrades.map(t => t.profit)
  const avgProfit = profits.length > 0 ? profits.reduce((a, b) => a + b, 0) / profits.length : 0
  const maxProfit = profits.length > 0 ? Math.max(...profits) : 0
  const maxLoss = profits.length > 0 ? Math.min(...profits) : 0
  
  return {
    totalReturn: totalReturn * 100,
    annualizedReturn: annualizedReturn * 100,
    sharpeRatio,
    maxDrawdown: maxDrawdown * 100,
    winRate: winRate * 100,
    profitFactor: profitFactor === Infinity ? 999 : profitFactor,
    totalTrades: completedTrades.length,
    avgHoldingDays: Math.round(avgHoldingDays),
    avgProfit: avgProfit * 100,
    maxProfit: maxProfit * 100,
    maxLoss: maxLoss * 100
  }
}

// 快速回测（单只股票）
export async function quickBacktest(code: string, strategy: string = 'ma'): Promise<BacktestResult> {
  const stock = await prisma.stock.findUnique({ where: { code } })
  if (!stock) {
    throw new Error(`Stock ${code} not found`)
  }
  
  const klines = await prisma.kline.findMany({
    where: { stockId: stock.id },
    orderBy: { date: 'asc' }
  })
  
  if (klines.length < 60) {
    throw new Error(`Insufficient data for ${code}`)
  }
  
  const startDate = klines[0].date
  const endDate = klines[klines.length - 1].date
  
  return runBacktest({
    startDate,
    endDate,
    initialCapital: 100000,
    stockCodes: [code],
    strategy: strategy as any
  })
}

// 港股回测
export async function runHKBacktest(
  code: string, 
  strategy: string = 'ma',
  days: number = 250
): Promise<any> {
  // 从Yahoo获取港股数据
  const klines = await fetchHKKline(code, days)
  
  if (klines.length < 30) {
    return { error: '获取数据失败或数据不足', code, dataLength: klines.length }
  }
  
  // 直接运行回测逻辑
  const startDate = klines[0].date
  const endDate = klines[klines.length - 1].date
  const initialCapital = 100000
  
  const trades: any[] = []
  let cash = initialCapital
  let holdings = 0
  const equityCurve: any[] = []
  
  // 将K线数据转为简单格式
  const stockData = klines.map(k => ({ date: k.date, close: k.close }))
  
  // 逐日回测
  for (let i = 21; i < stockData.length; i++) {
    const date = stockData[i].date
    const price = stockData[i].close
    
    // 获取信号
    let signal: 'buy' | 'sell' | null = null
    
    switch (strategy) {
      case 'ma':
        signal = maSignal(stockData, i)
        break
      case 'rsi':
        signal = rsiSignal(stockData, i)
        break
      default:
        signal = maSignal(stockData, i)
    }
    
    // 执行交易
    if (signal === 'buy' && holdings === 0 && cash >= price * 100) {
      const quantity = Math.floor(cash / price / 100) * 100 // 整手
      if (quantity > 0) {
        const cost = price * quantity
        cash -= cost
        holdings = quantity
        trades.push({ date, type: 'buy', price, quantity, amount: cost })
      }
    } else if (signal === 'sell' && holdings > 0) {
      const revenue = price * holdings
      cash += revenue
      trades.push({ date, type: 'sell', price, quantity: holdings, amount: revenue })
      holdings = 0
    }
    
    // 记录权益
    equityCurve.push({
      date,
      totalValue: cash + holdings * price,
      cash,
      positions: holdings
    })
  }
  
  // 计算指标
  const finalValue = equityCurve[equityCurve.length - 1].totalValue
  const totalReturn = (finalValue - initialCapital) / initialCapital
  const years = stockData.length / 252
  const annualizedReturn = Math.pow(1 + totalReturn, 1 / years) - 1
  
  // 最大回撤
  let maxValue = initialCapital
  let maxDrawdown = 0
  for (const point of equityCurve) {
    if (point.totalValue > maxValue) maxValue = point.totalValue
    const drawdown = (maxValue - point.totalValue) / maxValue
    if (drawdown > maxDrawdown) maxDrawdown = drawdown
  }
  
  return {
    code: `${code}.HK`,
    name: '腾讯' /* 可以后续优化 */,
    startDate,
    endDate,
    initialCapital,
    trades,
    metrics: {
      totalReturn: Math.round(totalReturn * 10000) / 100,
      annualizedReturn: Math.round(annualizedReturn * 10000) / 100,
      maxDrawdown: Math.round(maxDrawdown * 10000) / 100,
      totalTrades: trades.length,
      finalValue: Math.round(finalValue)
    },
    equityCurve: equityCurve.slice(-50) // 只返回最近50天
  }
}

export default {
  runBacktest,
  quickBacktest,
  runHKBacktest,
  batchHKBacktest
}

// 批量港股回测
export async function batchHKBacktest(
  stocks: { code: string; name: string }[],
  strategy: string = 'ma',
  days: number = 250,
  limit: number = 0
): Promise<any> {
  const results: any[] = []
  const startTime = Date.now()
  
  // 如果设置了limit，随机采样
  let targetStocks = stocks
  if (limit > 0 && stocks.length > limit) {
    targetStocks = stocks.sort(() => Math.random() - 0.5).slice(0, limit)
  }
  
  console.log(`[批量回测] 开始测试 ${targetStocks.length} 只港股...`)
  
  for (let i = 0; i < targetStocks.length; i++) {
    const stock = targetStocks[i]
    try {
      const result = await runHKBacktest(stock.code, strategy, days)
      if (result.error) {
        console.log(`[批量回测] ${stock.code} 失败: ${result.error}`)
      } else {
        results.push({
          code: stock.code,
          name: stock.name,
          ...result.metrics
        })
        if ((i + 1) % 20 === 0) {
          console.log(`[批量回测] 进度: ${i + 1}/${targetStocks.length}`)
        }
      }
    } catch (e: any) {
      console.log(`[批量回测] ${stock.code} 异常: ${e.message}`)
    }
  }
  
  // 排序
  results.sort((a, b) => (b.totalReturn || 0) - (a.totalReturn || 0))
  
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
  
  return {
    strategy,
    days,
    totalStocks: targetStocks.length,
    successCount: results.length,
    elapsed: `${elapsed}s`,
    topGainers: results.slice(0, 10),
    topLosers: results.slice(-10).reverse(),
    allResults: results
  }
}

// 美股回测
export async function runUSBacktest(
  code: string, 
  strategy: string = 'ma',
  days: number = 250
): Promise<any> {
  const { fetchUSKline } = await import('../data/fetcher')
  const klines = await fetchUSKline(code, days)
  
  if (klines.length < 30) {
    return { error: '获取数据失败或数据不足', code, dataLength: klines.length }
  }
  
  const startDate = klines[0].date
  const endDate = klines[klines.length - 1].date
  const initialCapital = 100000
  
  const trades: any[] = []
  let cash = initialCapital
  let holdings = 0
  const equityCurve: any[] = []
  
  const stockData = klines.map(k => ({ date: k.date, close: k.close }))
  
  for (let i = 21; i < stockData.length; i++) {
    const date = stockData[i].date
    const price = stockData[i].close
    
    let signal: 'buy' | 'sell' | null = null
    
    switch (strategy) {
      case 'ma':
        signal = maSignal(stockData, i)
        break
      case 'rsi':
        signal = rsiSignal(stockData, i)
        break
      default:
        signal = maSignal(stockData, i)
    }
    
    if (signal === 'buy' && holdings === 0 && cash >= price * 100) {
      const quantity = Math.floor(cash / price / 100) * 100
      if (quantity > 0) {
        const cost = price * quantity
        cash -= cost
        holdings = quantity
        trades.push({ date, type: 'buy', price, quantity, amount: cost })
      }
    } else if (signal === 'sell' && holdings > 0) {
      const revenue = price * holdings
      cash += revenue
      trades.push({ date, type: 'sell', price, quantity: holdings, amount: revenue })
      holdings = 0
    }
    
    equityCurve.push({
      date,
      totalValue: cash + holdings * price,
      cash,
      positions: holdings
    })
  }
  
  const finalValue = equityCurve[equityCurve.length - 1].totalValue
  const totalReturn = (finalValue - initialCapital) / initialCapital
  const years = stockData.length / 252
  const annualizedReturn = Math.pow(1 + totalReturn, 1 / years) - 1
  
  let maxValue = initialCapital
  let maxDrawdown = 0
  for (const point of equityCurve) {
    if (point.totalValue > maxValue) maxValue = point.totalValue
    const drawdown = (maxValue - point.totalValue) / maxValue
    if (drawdown > maxDrawdown) maxDrawdown = drawdown
  }
  
  return {
    code: `${code}.US`,
    name: code,
    startDate,
    endDate,
    initialCapital,
    trades,
    metrics: {
      totalReturn: Math.round(totalReturn * 10000) / 100,
      annualizedReturn: Math.round(annualizedReturn * 10000) / 100,
      maxDrawdown: Math.round(maxDrawdown * 10000) / 100,
      totalTrades: trades.length,
      finalValue: Math.round(finalValue)
    },
    equityCurve: equityCurve.slice(-50)
  }
}

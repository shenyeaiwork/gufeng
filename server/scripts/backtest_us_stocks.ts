// 美股3年回测验证脚本
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// 回测参数
const INITIAL_CAPITAL = 100000 // 10万初始资金
const COMMISSION_RATE = 0.001 // 0.1% 双边手续费（美股较高）
const START_DATE = '2023-03-01'
const END_DATE = '2026-02-27'

// 美股标的池
const US_STOCKS = ['AAPL', 'NVDA', 'MSFT', 'TSLA', 'META']

// 策略接口
interface Strategy {
  id: string
  name: string
  description: string
  params: any
  run: (klines: KlineData[], capital: number) => BacktestMetrics
}

interface KlineData {
  date: string
  open: number
  close: number
  high: number
  low: number
  volume: number
}

interface BacktestMetrics {
  totalReturn: number
  annualReturn: number
  maxDrawdown: number
  sharpeRatio: number
  tradeCount: number
  winRate: number
  profitFactor: number
  totalCommission: number
  netReturn: number
  costImpact: number
  finalValue: number
}

// 计算回测指标
function calculateMetrics(
  trades: { return: number; date: string }[],
  values: number[],
  commissionRate: number
): BacktestMetrics {
  if (trades.length === 0 || values.length === 0) {
    const finalVal = values[values.length - 1] || INITIAL_CAPITAL
    return {
      totalReturn: ((finalVal - INITIAL_CAPITAL) / INITIAL_CAPITAL) * 100,
      annualReturn: 0,
      maxDrawdown: 0,
      sharpeRatio: 0,
      tradeCount: 0,
      winRate: 0,
      profitFactor: 0,
      totalCommission: 0,
      netReturn: ((finalVal - INITIAL_CAPITAL) / INITIAL_CAPITAL) * 100,
      costImpact: 0,
      finalValue: finalVal
    }
  }

  const finalValue = values[values.length - 1]
  const totalReturn = ((finalValue - INITIAL_CAPITAL) / INITIAL_CAPITAL) * 100
  
  // 年化收益率（3年）
  const years = 3
  let annualReturn = 0
  if (finalValue > 0 && INITIAL_CAPITAL > 0) {
    annualReturn = (Math.pow(finalValue / INITIAL_CAPITAL, 1 / years) - 1) * 100
  } else if (finalValue <= 0) {
    annualReturn = -100
  }
  
  // 最大回撤
  let maxDrawdown = 0
  let peak = values[0]
  for (const value of values) {
    if (value > peak) peak = value
    const drawdown = ((peak - value) / peak) * 100
    if (drawdown > maxDrawdown) maxDrawdown = drawdown
  }
  
  // 交易统计
  const tradeCount = trades.length
  const winTrades = trades.filter(t => t.return > 0)
  const lossTrades = trades.filter(t => t.return < 0)
  const winRate = tradeCount > 0 ? (winTrades.length / tradeCount) * 100 : 0
  
  const totalProfit = winTrades.reduce((sum, t) => sum + t.return, 0)
  const totalLoss = Math.abs(lossTrades.reduce((sum, t) => sum + t.return, 0))
  const profitFactor = totalLoss > 0 ? totalProfit / totalLoss : totalProfit > 0 ? 999 : 0
  
  // 手续费
  const totalCommission = trades.reduce((sum, t) => {
    const tradeValue = INITIAL_CAPITAL * Math.abs(t.return) / 100
    return sum + tradeValue * commissionRate * 2
  }, 0)
  
  const netReturn = totalReturn - (totalCommission / INITIAL_CAPITAL * 100)
  const costImpact = totalReturn > 0 ? ((totalReturn - netReturn) / totalReturn) * 100 : 0
  
  // Sharpe Ratio
  const dailyReturns = []
  for (let i = 1; i < values.length; i++) {
    dailyReturns.push((values[i] - values[i-1]) / values[i-1])
  }
  const avgReturn = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length
  const stdReturn = Math.sqrt(
    dailyReturns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / dailyReturns.length
  )
  const sharpeRatio = stdReturn > 0 ? (avgReturn / stdReturn) * Math.sqrt(252) : 0
  
  return {
    totalReturn,
    annualReturn,
    maxDrawdown,
    sharpeRatio,
    tradeCount,
    winRate,
    profitFactor,
    totalCommission,
    netReturn,
    costImpact,
    finalValue
  }
}

// 买入持有策略
const buyAndHold: Strategy = {
  id: 'us_buy_and_hold',
  name: '买入持有策略',
  description: '长期持有，不进行调仓',
  params: {},
  run: (klines: KlineData[], capital: number) => {
    const values = klines.map(k => capital * (k.close / klines[0].close))
    const trades = [{
      return: ((klines[klines.length - 1].close - klines[0].close) / klines[0].close) * 100,
      date: klines[klines.length - 1].date
    }]
    return calculateMetrics(trades, values, COMMISSION_RATE)
  }
}

// 网格交易策略
const gridTrading: Strategy = {
  id: 'us_grid_trading',
  name: '网格交易策略',
  description: '在价格区间内进行网格交易，最大仓位50%',
  params: { gridSpacing: 0.04, minProfit: 0.02, maxPosition: 0.5 },
  run: (klines: KlineData[], capital: number) => {
    let cash = capital
    let shares = 0
    let totalInvested = 0
    const trades: { return: number; date: string }[] = []
    const values: number[] = []
    
    const { gridSpacing, minProfit, maxPosition } = gridTrading.params
    const maxInvestment = capital * maxPosition
    
    for (let i = 1; i < klines.length; i++) {
      const k = klines[i]
      const prev = klines[i - 1]
      
      const price = k.close
      const change = (price - prev.close) / prev.close
      const positionValue = shares * price
      
      if (change < -gridSpacing && positionValue < maxInvestment * 0.95) {
        const buyAmount = Math.min(capital * 0.1, maxInvestment - positionValue)
        const buyShares = Math.floor(buyAmount / price)
        if (buyShares > 0) {
          const cost = buyShares * price * (1 + COMMISSION_RATE)
          cash -= cost
          shares += buyShares
          totalInvested += buyShares * price
        }
      }
      
      if (shares > 0 && totalInvested > 0) {
        const profitPercent = (positionValue - totalInvested) / totalInvested
        if (profitPercent > minProfit) {
          const sellValue = shares * price * (1 - COMMISSION_RATE)
          const profit = sellValue - totalInvested
          trades.push({
            return: (profit / totalInvested) * 100,
            date: k.date
          })
          cash += sellValue
          shares = 0
          totalInvested = 0
        }
      }
      
      values.push(cash + shares * price)
    }
    
    if (shares > 0) {
      const finalPrice = klines[klines.length - 1].close
      cash += shares * finalPrice * (1 - COMMISSION_RATE)
    }
    
    return calculateMetrics(trades, values, COMMISSION_RATE)
  }
}

// 趋势跟踪策略
const trendFollowing: Strategy = {
  id: 'us_trend_following',
  name: '趋势跟踪策略',
  description: '利用移动均线判断趋势，最大仓位50%',
  params: { shortPeriod: 5, longPeriod: 20, maxPosition: 0.5 },
  run: (klines: KlineData[], capital: number) => {
    let cash = capital
    let shares = 0
    let entryCost = 0
    const trades: { return: number; date: string }[] = []
    const values: number[] = []
    
    const { shortPeriod, longPeriod, maxPosition } = trendFollowing.params
    const maxInvestment = capital * maxPosition
    
    for (let i = longPeriod; i < klines.length; i++) {
      const k = klines[i]
      const prevShortMA = klines.slice(i - shortPeriod - 1, i - 1).reduce((s, h) => s + h.close, 0) / shortPeriod
      const prevLongMA = klines.slice(i - longPeriod - 1, i - 1).reduce((s, h) => s + h.close, 0) / longPeriod
      const shortMA = klines.slice(i - shortPeriod, i).reduce((s, h) => s + h.close, 0) / shortPeriod
      const longMA = klines.slice(i - longPeriod, i).reduce((s, h) => s + h.close, 0) / longPeriod
      
      // 金叉买入
      if (prevShortMA <= prevLongMA && shortMA > longMA && cash > 0 && shares === 0) {
        const buyShares = Math.floor(maxInvestment / k.close)
        if (buyShares > 0) {
          entryCost = buyShares * k.close * (1 + COMMISSION_RATE)
          cash -= entryCost
          shares = buyShares
        }
      }
      
      // 死叉卖出
      if (prevShortMA >= prevLongMA && shortMA < longMA && shares > 0) {
        const sellValue = shares * k.close * (1 - COMMISSION_RATE)
        const profit = sellValue - entryCost
        trades.push({
          return: (profit / entryCost) * 100,
          date: k.date
        })
        cash += sellValue
        shares = 0
        entryCost = 0
      }
      
      values.push(cash + shares * k.close)
    }
    
    if (shares > 0) {
      const finalPrice = klines[klines.length - 1].close
      cash += shares * finalPrice * (1 - COMMISSION_RATE)
    }
    
    return calculateMetrics(trades, values, COMMISSION_RATE)
  }
}

// 均值回归策略
const meanReversion: Strategy = {
  id: 'us_mean_reversion',
  name: '均值回归策略',
  description: '利用价格回归均值特性，最大仓位50%',
  params: { lookback: 20, entryZscore: -2, exitZscore: 0.5, maxPosition: 0.5 },
  run: (klines: KlineData[], capital: number) => {
    let cash = capital
    let shares = 0
    let entryCost = 0
    const trades: { return: number; date: string }[] = []
    const values: number[] = []
    
    const { lookback, entryZscore, exitZscore, maxPosition } = meanReversion.params
    const maxInvestment = capital * maxPosition
    
    for (let i = lookback; i < klines.length; i++) {
      const k = klines[i]
      const history = klines.slice(i - lookback, i)
      const mean = history.reduce((sum, h) => sum + h.close, 0) / lookback
      const std = Math.sqrt(
        history.reduce((sum, h) => sum + Math.pow(h.close - mean, 2), 0) / lookback
      ) || 1
      const zscore = (k.close - mean) / std
      
      if (zscore < entryZscore && cash > 0 && shares === 0) {
        const buyShares = Math.floor(maxInvestment / k.close)
        if (buyShares > 0) {
          entryCost = buyShares * k.close * (1 + COMMISSION_RATE)
          cash -= entryCost
          shares = buyShares
        }
      }
      
      if (zscore > exitZscore && shares > 0) {
        const sellValue = shares * k.close * (1 - COMMISSION_RATE)
        const profit = sellValue - entryCost
        trades.push({
          return: (profit / entryCost) * 100,
          date: k.date
        })
        cash += sellValue
        shares = 0
        entryCost = 0
      }
      
      values.push(cash + shares * k.close)
    }
    
    if (shares > 0) {
      const finalPrice = klines[klines.length - 1].close
      cash += shares * finalPrice * (1 - COMMISSION_RATE)
    }
    
    return calculateMetrics(trades, values, COMMISSION_RATE)
  }
}

// 蓝筹网格组合策略
const bluechipGrid: Strategy = {
  id: 'us_bluechip_grid_combo',
  name: '蓝筹网格组合策略',
  description: '持有+网格交易增强，底仓60%，网格40%',
  params: { holdRatio: 0.6, gridSpacing: 0.03, maxGridPos: 0.4 },
  run: (klines: KlineData[], capital: number) => {
    let cash = capital * 0.4
    let holdShares = Math.floor((capital * 0.6) / klines[0].close)
    let gridShares = 0
    let gridCost = 0
    const trades: { return: number; date: string }[] = []
    const values: number[] = []
    
    const { gridSpacing, maxGridPos } = bluechipGrid.params
    const maxGridInvestment = capital * maxGridPos
    
    for (let i = 1; i < klines.length; i++) {
      const k = klines[i]
      const prev = klines[i - 1]
      const change = (k.close - prev.close) / prev.close
      const gridValue = gridShares * k.close
      
      if (change < -gridSpacing && cash > 0 && gridValue < maxGridInvestment * 0.95) {
        const buyAmount = Math.min(cash * 0.2, maxGridInvestment - gridValue)
        const buyShares = Math.floor(buyAmount / k.close)
        if (buyShares > 0) {
          cash -= buyShares * k.close * (1 + COMMISSION_RATE)
          gridCost += buyShares * k.close
          gridShares += buyShares
        }
      }
      
      if (gridShares > 0 && gridCost > 0) {
        const profitPercent = (gridValue - gridCost) / gridCost
        if (profitPercent > 0.015) {
          const sellValue = gridShares * k.close * (1 - COMMISSION_RATE)
          const profit = sellValue - gridCost
          trades.push({ return: (profit / gridCost) * 100, date: k.date })
          cash += sellValue
          gridShares = 0
          gridCost = 0
        }
      }
      
      values.push(cash + (holdShares + gridShares) * k.close)
    }
    
    const finalPrice = klines[klines.length - 1].close
    cash += (holdShares + gridShares) * finalPrice * (1 - COMMISSION_RATE)
    
    return calculateMetrics(trades, values, COMMISSION_RATE)
  }
}

// 主函数
async function main() {
  console.log('========== 开始美股3年回测验证 ==========\n')
  console.log(`回测期间: ${START_DATE} ~ ${END_DATE}`)
  console.log(`初始资金: ${INITIAL_CAPITAL.toLocaleString()}元`)
  console.log(`手续费率: ${COMMISSION_RATE * 100}% (双边，美股较高)\n`)
  
  const strategies: Strategy[] = [
    buyAndHold,
    gridTrading,
    meanReversion,
    trendFollowing,
    bluechipGrid
  ]
  
  const allResults: any[] = []
  
  for (const stockCode of US_STOCKS) {
    console.log(`\n========== 回测 ${stockCode} ==========\n`)
    
    const stock = await prisma.stock.findUnique({ where: { code: stockCode } })
    if (!stock) {
      console.log(`找不到 ${stockCode} 数据，跳过`)
      continue
    }
    
    const klines = await prisma.kline.findMany({
      where: {
        stockId: stock.id,
        date: { gte: START_DATE, lte: END_DATE }
      },
      orderBy: { date: 'asc' }
    })
    
    console.log(`加载K线数据: ${klines.length}条\n`)
    
    if (klines.length === 0) {
      console.log('没有K线数据，跳过')
      continue
    }
    
    for (const strategy of strategies) {
      console.log(`运行 ${strategy.name}...`)
      const metrics = strategy.run(klines as any, INITIAL_CAPITAL)
      
      allResults.push({
        stockCode,
        stockName: stock.name,
        strategy,
        metrics
      })
      
      console.log(`  ✓ 总收益: ${metrics.totalReturn.toFixed(2)}%`)
      console.log(`  ✓ 扣费收益: ${metrics.netReturn.toFixed(2)}%`)
      console.log(`  ✓ 年化收益: ${metrics.annualReturn.toFixed(2)}%`)
      console.log(`  ✓ 最大回撤: ${metrics.maxDrawdown.toFixed(2)}%`)
      console.log(`  ✓ 交易次数: ${metrics.tradeCount}\n`)
    }
  }
  
  // 按扣费收益排序
  allResults.sort((a, b) => b.metrics.netReturn - a.metrics.netReturn)
  
  console.log('\n========== 美股策略排名 TOP 10 (按扣费收益) ==========\n')
  
  allResults.slice(0, 10).forEach((r, i) => {
    const grade = r.metrics.netReturn > 50 ? 'A' : 
                  r.metrics.netReturn > 20 ? 'B' :
                  r.metrics.netReturn > 0 ? 'C' : 'D'
    console.log(`${i + 1}. ${r.stockCode} - ${r.strategy.name} [${grade}]`)
    console.log(`   扣费收益: ${r.metrics.netReturn.toFixed(2)}% | 年化: ${r.metrics.annualReturn.toFixed(2)}% | 回撤: ${r.metrics.maxDrawdown.toFixed(2)}%`)
  })
  
  // 保存到数据库
  console.log('\n========== 保存回测结果 ==========\n')
  
  for (const { stockCode, stockName, strategy, metrics } of allResults) {
    const strategyId = `${strategy.id}_${stockCode.toLowerCase()}`
    
    await prisma.backtestResult.upsert({
      where: { strategyId },
      create: {
        strategyId,
        strategyName: `${stockCode} - ${strategy.name}`,
        description: `${stockName} ${strategy.description}`,
        params: JSON.stringify({ ...strategy.params, stock: stockCode }),
        totalReturn: metrics.totalReturn,
        annualReturn: metrics.annualReturn,
        maxDrawdown: metrics.maxDrawdown,
        sharpeRatio: metrics.sharpeRatio,
        tradeCount: metrics.tradeCount,
        winRate: metrics.winRate,
        profitFactor: metrics.profitFactor,
        totalCommission: metrics.totalCommission,
        commissionRate: COMMISSION_RATE,
        netReturn: metrics.netReturn,
        costImpact: metrics.costImpact,
        finalValue: metrics.finalValue,
        backtestPeriod: `${START_DATE} ~ ${END_DATE}`,
        backtestDays: 752
      },
      update: {
        totalReturn: metrics.totalReturn,
        annualReturn: metrics.annualReturn,
        maxDrawdown: metrics.maxDrawdown,
        sharpeRatio: metrics.sharpeRatio,
        tradeCount: metrics.tradeCount,
        winRate: metrics.winRate,
        profitFactor: metrics.profitFactor,
        totalCommission: metrics.totalCommission,
        netReturn: metrics.netReturn,
        costImpact: metrics.costImpact,
        finalValue: metrics.finalValue,
        backtestPeriod: `${START_DATE} ~ ${END_DATE}`,
        backtestDays: 752
      }
    })
    console.log(`✓ 已保存 ${stockCode} - ${strategy.name}`)
  }
  
  await prisma.$disconnect()
  console.log('\n========== 美股3年回测验证完成 ==========')
}

main().catch(e => {
  console.error('回测失败:', e)
  process.exit(1)
})

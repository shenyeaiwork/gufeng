// 美股1年回测验证脚本
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// 回测参数 - 1年
const INITIAL_CAPITAL = 100000
const COMMISSION_RATE = 0.001
const START_DATE = '2025-03-01'
const END_DATE = '2026-02-27'

// 美股标的池
const US_STOCKS = ['AAPL', 'NVDA', 'MSFT', 'TSLA', 'META', 'GOOGL', 'AMZN']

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

function calculateMetrics(
  trades: { return: number; date: string }[],
  values: number[],
  commissionRate: number
): BacktestMetrics {
  if (values.length === 0) {
    return {
      totalReturn: 0, annualReturn: 0, maxDrawdown: 0, sharpeRatio: 0,
      tradeCount: 0, winRate: 0, profitFactor: 0, totalCommission: 0,
      netReturn: 0, costImpact: 0, finalValue: INITIAL_CAPITAL
    }
  }

  const finalValue = values[values.length - 1]
  const totalReturn = ((finalValue - INITIAL_CAPITAL) / INITIAL_CAPITAL) * 100
  
  // 年化（1年）
  const days = values.length
  const annualReturn = days > 0 ? (Math.pow(finalValue / INITIAL_CAPITAL, 252 / days) - 1) * 100 : 0
  
  let maxDrawdown = 0
  let peak = values[0]
  for (const value of values) {
    if (value > peak) peak = value
    const drawdown = ((peak - value) / peak) * 100
    if (drawdown > maxDrawdown) maxDrawdown = drawdown
  }
  
  const tradeCount = trades.length
  const winTrades = trades.filter(t => t.return > 0)
  const winRate = tradeCount > 0 ? (winTrades.length / tradeCount) * 100 : 0
  const totalProfit = winTrades.reduce((sum, t) => sum + t.return, 0)
  const totalLoss = Math.abs(trades.filter(t => t.return < 0).reduce((sum, t) => sum + t.return, 0))
  const profitFactor = totalLoss > 0 ? totalProfit / totalLoss : totalProfit > 0 ? 999 : 0
  
  const totalCommission = trades.reduce((sum, t) => {
    const tradeValue = INITIAL_CAPITAL * Math.abs(t.return) / 100
    return sum + tradeValue * commissionRate * 2
  }, 0)
  
  const netReturn = totalReturn - (totalCommission / INITIAL_CAPITAL * 100)
  const costImpact = totalReturn > 0 ? ((totalReturn - netReturn) / totalReturn) * 100 : 0
  
  const dailyReturns = []
  for (let i = 1; i < values.length; i++) {
    dailyReturns.push((values[i] - values[i-1]) / values[i-1])
  }
  const avgReturn = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length || 0
  const stdReturn = Math.sqrt(dailyReturns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / (dailyReturns.length || 1))
  const sharpeRatio = stdReturn > 0 ? (avgReturn / stdReturn) * Math.sqrt(252) : 0
  
  return { totalReturn, annualReturn, maxDrawdown, sharpeRatio, tradeCount, winRate, profitFactor, totalCommission, netReturn, costImpact, finalValue }
}

// 策略函数
function buyAndHold(klines: KlineData[]): BacktestMetrics {
  const values = klines.map(k => INITIAL_CAPITAL * (k.close / klines[0].close))
  return calculateMetrics([{ 
    return: ((klines[klines.length - 1].close - klines[0].close) / klines[0].close) * 100,
    date: klines[klines.length - 1].date
  }], values, COMMISSION_RATE)
}

function gridTrading(klines: KlineData[]): BacktestMetrics {
  let cash = INITIAL_CAPITAL
  let shares = 0
  let totalInvested = 0
  const trades: { return: number; date: string }[] = []
  const values: number[] = []
  const maxInvestment = INITIAL_CAPITAL * 0.5
  
  for (let i = 1; i < klines.length; i++) {
    const k = klines[i]
    const prev = klines[i - 1]
    const change = (k.close - prev.close) / prev.close
    const positionValue = shares * k.close
    
    if (change < -0.04 && positionValue < maxInvestment * 0.95) {
      const buyAmount = Math.min(INITIAL_CAPITAL * 0.1, maxInvestment - positionValue)
      const buyShares = Math.floor(buyAmount / k.close)
      if (buyShares > 0) {
        cash -= buyShares * k.close * (1 + COMMISSION_RATE)
        shares += buyShares
        totalInvested += buyShares * k.close
      }
    }
    
    if (shares > 0 && totalInvested > 0 && (positionValue - totalInvested) / totalInvested > 0.02) {
      const sellValue = shares * k.close * (1 - COMMISSION_RATE)
      trades.push({ return: ((sellValue - totalInvested) / totalInvested) * 100, date: k.date })
      cash += sellValue
      shares = 0
      totalInvested = 0
    }
    
    values.push(cash + shares * k.close)
  }
  
  if (shares > 0) cash += shares * klines[klines.length - 1].close * (1 - COMMISSION_RATE)
  return calculateMetrics(trades, values, COMMISSION_RATE)
}

function trendFollowing(klines: KlineData[]): BacktestMetrics {
  let cash = INITIAL_CAPITAL
  let shares = 0
  let entryCost = 0
  const trades: { return: number; date: string }[] = []
  const values: number[] = []
  const maxInvestment = INITIAL_CAPITAL * 0.5
  
  for (let i = 20; i < klines.length; i++) {
    const k = klines[i]
    const shortMA = klines.slice(i - 5, i).reduce((s, h) => s + h.close, 0) / 5
    const longMA = klines.slice(i - 20, i).reduce((s, h) => s + h.close, 0) / 20
    const prevShortMA = klines.slice(i - 6, i - 1).reduce((s, h) => s + h.close, 0) / 5
    const prevLongMA = klines.slice(i - 21, i - 1).reduce((s, h) => s + h.close, 0) / 20
    
    if (prevShortMA <= prevLongMA && shortMA > longMA && shares === 0) {
      const buyShares = Math.floor(maxInvestment / k.close)
      if (buyShares > 0) {
        entryCost = buyShares * k.close * (1 + COMMISSION_RATE)
        cash -= entryCost
        shares = buyShares
      }
    }
    
    if (prevShortMA >= prevLongMA && shortMA < longMA && shares > 0) {
      const sellValue = shares * k.close * (1 - COMMISSION_RATE)
      trades.push({ return: ((sellValue - entryCost) / entryCost) * 100, date: k.date })
      cash += sellValue
      shares = 0
      entryCost = 0
    }
    
    values.push(cash + shares * k.close)
  }
  
  if (shares > 0) cash += shares * klines[klines.length - 1].close * (1 - COMMISSION_RATE)
  return calculateMetrics(trades, values, COMMISSION_RATE)
}

function bluechipGrid(klines: KlineData[]): BacktestMetrics {
  let cash = INITIAL_CAPITAL * 0.4
  let holdShares = Math.floor((INITIAL_CAPITAL * 0.6) / klines[0].close)
  let gridShares = 0
  let gridCost = 0
  const trades: { return: number; date: string }[] = []
  const values: number[] = []
  const maxGridInvestment = INITIAL_CAPITAL * 0.4
  
  for (let i = 1; i < klines.length; i++) {
    const k = klines[i]
    const prev = klines[i - 1]
    const change = (k.close - prev.close) / prev.close
    const gridValue = gridShares * k.close
    
    if (change < -0.03 && cash > 0 && gridValue < maxGridInvestment * 0.95) {
      const buyAmount = Math.min(cash * 0.2, maxGridInvestment - gridValue)
      const buyShares = Math.floor(buyAmount / k.close)
      if (buyShares > 0) {
        cash -= buyShares * k.close * (1 + COMMISSION_RATE)
        gridCost += buyShares * k.close
        gridShares += buyShares
      }
    }
    
    if (gridShares > 0 && gridCost > 0 && (gridValue - gridCost) / gridCost > 0.015) {
      const sellValue = gridShares * k.close * (1 - COMMISSION_RATE)
      trades.push({ return: ((sellValue - gridCost) / gridCost) * 100, date: k.date })
      cash += sellValue
      gridShares = 0
      gridCost = 0
    }
    
    values.push(cash + (holdShares + gridShares) * k.close)
  }
  
  cash += (holdShares + gridShares) * klines[klines.length - 1].close * (1 - COMMISSION_RATE)
  return calculateMetrics(trades, values, COMMISSION_RATE)
}

async function main() {
  console.log('========== 美股1年回测验证 ==========\n')
  console.log(`回测期间: ${START_DATE} ~ ${END_DATE}`)
  console.log(`手续费率: ${COMMISSION_RATE * 100}% (双边)\n`)
  
  const strategies = [
    { name: '买入持有', run: buyAndHold },
    { name: '网格交易', run: gridTrading },
    { name: '趋势跟踪', run: trendFollowing },
    { name: '蓝筹网格组合', run: bluechipGrid }
  ]
  
  const allResults: any[] = []
  
  for (const stockCode of US_STOCKS) {
    const stock = await prisma.stock.findUnique({ where: { code: stockCode } })
    if (!stock) continue
    
    const klines = await prisma.kline.findMany({
      where: { stockId: stock.id, date: { gte: START_DATE, lte: END_DATE } },
      orderBy: { date: 'asc' }
    })
    
    if (klines.length === 0) continue
    
    console.log(`${stockCode} (${stock.name}): ${klines.length}条`)
    
    for (const strategy of strategies) {
      const metrics = strategy.run(klines as any)
      allResults.push({ stockCode, stockName: stock.name, strategyName: strategy.name, metrics })
      console.log(`  ${strategy.name}: ${metrics.netReturn.toFixed(2)}%`)
    }
    console.log('')
  }
  
  // 排序并展示TOP 10
  allResults.sort((a, b) => b.metrics.netReturn - a.metrics.netReturn)
  
  console.log('========== 美股1年策略排名 TOP 10 ==========\n')
  allResults.slice(0, 10).forEach((r, i) => {
    const grade = r.metrics.netReturn > 30 ? 'A' : r.metrics.netReturn > 10 ? 'B' : r.metrics.netReturn > 0 ? 'C' : 'D'
    console.log(`${i + 1}. ${r.stockCode} - ${r.strategyName} [${grade}]`)
    console.log(`   扣费收益: ${r.metrics.netReturn.toFixed(2)}% | 年化: ${r.metrics.annualReturn.toFixed(2)}% | 回撤: ${r.metrics.maxDrawdown.toFixed(2)}%`)
  })
  
  // 保存到数据库
  console.log('\n保存结果...\n')
  for (const { stockCode, stockName, strategyName, metrics } of allResults) {
    const strategyId = `us_1y_${stockCode.toLowerCase()}_${strategyName.replace(/\s/g, '_')}`
    await prisma.backtestResult.upsert({
      where: { strategyId },
      create: {
        strategyId, strategyName: `${stockCode} - ${strategyName} (1年)`,
        description: `${stockName} 1年回测`, params: '{}',
        totalReturn: metrics.totalReturn, annualReturn: metrics.annualReturn,
        maxDrawdown: metrics.maxDrawdown, sharpeRatio: metrics.sharpeRatio,
        tradeCount: metrics.tradeCount, winRate: metrics.winRate,
        profitFactor: metrics.profitFactor, totalCommission: metrics.totalCommission,
        commissionRate: COMMISSION_RATE, netReturn: metrics.netReturn,
        costImpact: metrics.costImpact, finalValue: metrics.finalValue,
        backtestPeriod: `${START_DATE} ~ ${END_DATE}`, backtestDays: 252
      },
      update: {
        totalReturn: metrics.totalReturn, annualReturn: metrics.annualReturn,
        maxDrawdown: metrics.maxDrawdown, sharpeRatio: metrics.sharpeRatio,
        tradeCount: metrics.tradeCount, winRate: metrics.winRate,
        profitFactor: metrics.profitFactor, totalCommission: metrics.totalCommission,
        netReturn: metrics.netReturn, costImpact: metrics.costImpact,
        finalValue: metrics.finalValue, backtestPeriod: `${START_DATE} ~ ${END_DATE}`
      }
    })
  }
  
  await prisma.$disconnect()
  console.log('✓ 美股1年回测完成！')
}

main().catch(e => { console.error('失败:', e); process.exit(1) })

// 美股回测 - 长桥实际费率
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// 回测参数
const INITIAL_CAPITAL = 100000 // 10万人民币 ≈ $14,000
const EXCHANGE_RATE = 7.2 // 汇率
const INITIAL_USD = INITIAL_CAPITAL / EXCHANGE_RATE // $13,888

// 长桥实际费率计算
function calcCommission(usdAmount: number, shares: number, price: number): number {
  // 佣金：0.0049 USD/股，最低0.99，最高0.5%
  let commission = 0.0049 * shares
  commission = Math.max(commission, 0.99)
  commission = Math.min(commission, usdAmount * 0.005)
  
  // 平台费：0.005 USD/股，最低1，最高0.99%
  let platformFee = 0.005 * shares
  platformFee = Math.max(platformFee, 1)
  platformFee = Math.min(platformFee, usdAmount * 0.0099)
  
  // 交收费：0.003 USD/股
  const settlementFee = 0.003 * shares
  
  return commission + platformFee + settlementFee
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

function calculateMetrics(
  trades: { return: number; commission: number; date: string }[],
  values: number[],
  finalCommission: number
): BacktestMetrics {
  if (values.length === 0) {
    return {
      totalReturn: 0, annualReturn: 0, maxDrawdown: 0, sharpeRatio: 0,
      tradeCount: 0, winRate: 0, profitFactor: 0, totalCommission: finalCommission,
      netReturn: 0, costImpact: 0, finalValue: INITIAL_USD
    }
  }

  const finalValue = values[values.length - 1]
  const totalReturn = ((finalValue - INITIAL_USD) / INITIAL_USD) * 100
  
  const days = values.length
  const annualReturn = days > 0 ? (Math.pow(finalValue / INITIAL_USD, 252 / days) - 1) * 100 : 0
  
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
  
  const totalCommission = trades.reduce((sum, t) => sum + t.commission, 0) + finalCommission
  const netReturn = totalReturn - (totalCommission / INITIAL_USD * 100)
  const costImpact = totalReturn > 0 ? ((totalReturn - netReturn) / totalReturn) * 100 : 0
  
  const dailyReturns = []
  for (let i = 1; i < values.length; i++) {
    dailyReturns.push((values[i] - values[i-1]) / values[i-1])
  }
  const avgReturn = dailyReturns.reduce((a, b) => a + b, 0) / (dailyReturns.length || 1)
  const stdReturn = Math.sqrt(dailyReturns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / (dailyReturns.length || 1))
  const sharpeRatio = stdReturn > 0 ? (avgReturn / stdReturn) * Math.sqrt(252) : 0
  
  return { totalReturn, annualReturn, maxDrawdown, sharpeRatio, tradeCount, winRate, profitFactor, totalCommission, netReturn, costImpact, finalValue }
}

// 买入持有策略
function buyAndHold(klines: KlineData[]): BacktestMetrics {
  const buyPrice = klines[0].close
  const shares = Math.floor(INITIAL_USD / buyPrice)
  const buyCost = calcCommission(shares * buyPrice, shares, buyPrice)
  
  let cash = INITIAL_USD - shares * buyPrice - buyCost
  const values = klines.map(k => cash + shares * k.close)
  
  const finalPrice = klines[klines.length - 1].close
  const sellCost = calcCommission(shares * finalPrice, shares, finalPrice)
  
  return calculateMetrics([{
    return: ((finalPrice - buyPrice) / buyPrice) * 100,
    commission: buyCost,
    date: klines[klines.length - 1].date
  }], values, sellCost)
}

// 网格交易策略
function gridTrading(klines: KlineData[]): BacktestMetrics {
  let cash = INITIAL_USD
  let shares = 0
  let totalInvested = 0
  const trades: { return: number; commission: number; date: string }[] = []
  const values: number[] = []
  const maxInvestment = INITIAL_USD * 0.5
  
  for (let i = 1; i < klines.length; i++) {
    const k = klines[i]
    const prev = klines[i - 1]
    const change = (k.close - prev.close) / prev.close
    const positionValue = shares * k.close
    
    if (change < -0.04 && positionValue < maxInvestment * 0.95) {
      const buyAmount = Math.min(INITIAL_USD * 0.1, maxInvestment - positionValue)
      const buyShares = Math.floor(buyAmount / k.close)
      if (buyShares > 0) {
        const tradeValue = buyShares * k.close
        const commission = calcCommission(tradeValue, buyShares, k.close)
        cash -= tradeValue + commission
        shares += buyShares
        totalInvested += tradeValue
      }
    }
    
    if (shares > 0 && totalInvested > 0 && (positionValue - totalInvested) / totalInvested > 0.02) {
      const sellValue = shares * k.close
      const commission = calcCommission(sellValue, shares, k.close)
      const profit = sellValue - totalInvested
      trades.push({
        return: (profit / totalInvested) * 100,
        commission,
        date: k.date
      })
      cash += sellValue - commission
      shares = 0
      totalInvested = 0
    }
    
    values.push(cash + shares * k.close)
  }
  
  let finalCommission = 0
  if (shares > 0) {
    const finalPrice = klines[klines.length - 1].close
    finalCommission = calcCommission(shares * finalPrice, shares, finalPrice)
    cash += shares * finalPrice - finalCommission
  }
  
  return calculateMetrics(trades, values, finalCommission)
}

// 趋势跟踪策略
function trendFollowing(klines: KlineData[]): BacktestMetrics {
  let cash = INITIAL_USD
  let shares = 0
  let entryCost = 0
  const trades: { return: number; commission: number; date: string }[] = []
  const values: number[] = []
  const maxInvestment = INITIAL_USD * 0.5
  
  for (let i = 20; i < klines.length; i++) {
    const k = klines[i]
    const shortMA = klines.slice(i - 5, i).reduce((s, h) => s + h.close, 0) / 5
    const longMA = klines.slice(i - 20, i).reduce((s, h) => s + h.close, 0) / 20
    const prevShortMA = klines.slice(i - 6, i - 1).reduce((s, h) => s + h.close, 0) / 5
    const prevLongMA = klines.slice(i - 21, i - 1).reduce((s, h) => s + h.close, 0) / 20
    
    if (prevShortMA <= prevLongMA && shortMA > longMA && shares === 0) {
      const buyShares = Math.floor(maxInvestment / k.close)
      if (buyShares > 0) {
        const tradeValue = buyShares * k.close
        const commission = calcCommission(tradeValue, buyShares, k.close)
        entryCost = tradeValue + commission
        cash -= entryCost
        shares = buyShares
      }
    }
    
    if (prevShortMA >= prevLongMA && shortMA < longMA && shares > 0) {
      const sellValue = shares * k.close
      const commission = calcCommission(sellValue, shares, k.close)
      const profit = sellValue - commission - (entryCost - calcCommission(entryCost / k.close, shares, k.close))
      trades.push({
        return: (profit / (entryCost - calcCommission(entryCost / k.close, shares, k.close))) * 100,
        commission,
        date: k.date
      })
      cash += sellValue - commission
      shares = 0
      entryCost = 0
    }
    
    values.push(cash + shares * k.close)
  }
  
  let finalCommission = 0
  if (shares > 0) {
    const finalPrice = klines[klines.length - 1].close
    finalCommission = calcCommission(shares * finalPrice, shares, finalPrice)
    cash += shares * finalPrice - finalCommission
  }
  
  return calculateMetrics(trades, values, finalCommission)
}

// 蓝筹网格组合策略
function bluechipGrid(klines: KlineData[]): BacktestMetrics {
  const buyPrice = klines[0].close
  const holdShares = Math.floor((INITIAL_USD * 0.6) / buyPrice)
  const holdCost = calcCommission(holdShares * buyPrice, holdShares, buyPrice)
  
  let cash = INITIAL_USD - holdShares * buyPrice - holdCost
  let gridShares = 0
  let gridCost = 0
  const trades: { return: number; commission: number; date: string }[] = []
  const values: number[] = []
  const maxGridInvestment = INITIAL_USD * 0.4
  
  for (let i = 1; i < klines.length; i++) {
    const k = klines[i]
    const prev = klines[i - 1]
    const change = (k.close - prev.close) / prev.close
    const gridValue = gridShares * k.close
    
    if (change < -0.03 && cash > 0 && gridValue < maxGridInvestment * 0.95) {
      const buyAmount = Math.min(cash * 0.2, maxGridInvestment - gridValue)
      const buyShares = Math.floor(buyAmount / k.close)
      if (buyShares > 0) {
        const tradeValue = buyShares * k.close
        const commission = calcCommission(tradeValue, buyShares, k.close)
        cash -= tradeValue + commission
        gridCost += tradeValue
        gridShares += buyShares
      }
    }
    
    if (gridShares > 0 && gridCost > 0 && (gridValue - gridCost) / gridCost > 0.015) {
      const sellValue = gridShares * k.close
      const commission = calcCommission(sellValue, gridShares, k.close)
      const profit = sellValue - gridCost
      trades.push({
        return: (profit / gridCost) * 100,
        commission,
        date: k.date
      })
      cash += sellValue - commission
      gridShares = 0
      gridCost = 0
    }
    
    values.push(cash + (holdShares + gridShares) * k.close)
  }
  
  const finalPrice = klines[klines.length - 1].close
  const finalCommission = calcCommission((holdShares + gridShares) * finalPrice, holdShares + gridShares, finalPrice)
  
  return calculateMetrics(trades, values, finalCommission)
}

async function main() {
  console.log('========== 美股回测 - 长桥实际费率 ==========\n')
  console.log('长桥费率：')
  console.log('  佣金: 0.0049 USD/股 (最低0.99, 最高0.5%)')
  console.log('  平台费: 0.005 USD/股 (最低1, 最高0.99%)')
  console.log('  交收费: 0.003 USD/股')
  console.log(`  初始资金: ¥${INITIAL_CAPITAL.toLocaleString()} ≈ $${INITIAL_USD.toFixed(0)}\n`)
  
  const US_STOCKS = ['AAPL', 'NVDA', 'MSFT', 'TSLA', 'META', 'GOOGL', 'AMZN']
  const strategies = [
    { name: '买入持有', run: buyAndHold },
    { name: '网格交易', run: gridTrading },
    { name: '趋势跟踪', run: trendFollowing },
    { name: '蓝筹网格组合', run: bluechipGrid }
  ]
  
  // 3年回测
  const START_DATE_3Y = '2023-03-01'
  const END_DATE = '2026-02-27'
  
  console.log('========== 3年回测 ==========\n')
  
  const allResults: any[] = []
  
  for (const stockCode of US_STOCKS) {
    const stock = await prisma.stock.findUnique({ where: { code: stockCode } })
    if (!stock) continue
    
    const klines = await prisma.kline.findMany({
      where: { stockId: stock.id, date: { gte: START_DATE_3Y, lte: END_DATE } },
      orderBy: { date: 'asc' }
    })
    
    if (klines.length === 0) continue
    
    for (const strategy of strategies) {
      const metrics = strategy.run(klines as any)
      allResults.push({
        stockCode, stockName: stock.name, strategyName: strategy.name,
        period: '3年', metrics
      })
    }
  }
  
  allResults.sort((a, b) => b.metrics.netReturn - a.metrics.netReturn)
  
  console.log('TOP 10 策略 (长桥实际费率):\n')
  allResults.slice(0, 10).forEach((r, i) => {
    const grade = r.metrics.netReturn > 50 ? 'A' : r.metrics.netReturn > 20 ? 'B' : r.metrics.netReturn > 0 ? 'C' : 'D'
    console.log(`${i + 1}. ${r.stockCode} - ${r.strategyName} [${grade}]`)
    console.log(`   扣费收益: ${r.metrics.netReturn.toFixed(2)}% | 成本: $${r.metrics.totalCommission.toFixed(2)} | 影响: ${r.metrics.costImpact.toFixed(2)}%`)
  })
  
  // 保存到数据库
  console.log('\n保存结果...\n')
  for (const { stockCode, stockName, strategyName, period, metrics } of allResults) {
    const strategyId = `us_lb_${period === '3年' ? '3y' : '1y'}_${stockCode.toLowerCase()}_${strategyName.replace(/\s/g, '_')}`
    await prisma.backtestResult.upsert({
      where: { strategyId },
      create: {
        strategyId, strategyName: `${stockCode} - ${strategyName} (${period},长桥)`,
        description: `${stockName} ${period}回测（长桥实际费率）`, params: '{}',
        totalReturn: metrics.totalReturn, annualReturn: metrics.annualReturn,
        maxDrawdown: metrics.maxDrawdown, sharpeRatio: metrics.sharpeRatio,
        tradeCount: metrics.tradeCount, winRate: metrics.winRate,
        profitFactor: metrics.profitFactor, totalCommission: metrics.totalCommission,
        commissionRate: 0, netReturn: metrics.netReturn,
        costImpact: metrics.costImpact, finalValue: metrics.finalValue,
        backtestPeriod: `${START_DATE_3Y} ~ ${END_DATE}`, backtestDays: 752
      },
      update: {
        totalReturn: metrics.totalReturn, annualReturn: metrics.annualReturn,
        maxDrawdown: metrics.maxDrawdown, sharpeRatio: metrics.sharpeRatio,
        tradeCount: metrics.tradeCount, netReturn: metrics.netReturn,
        costImpact: metrics.costImpact, finalValue: metrics.finalValue
      }
    })
  }
  
  await prisma.$disconnect()
  console.log('✓ 长桥实际费率回测完成！')
}

main().catch(e => { console.error('失败:', e); process.exit(1) })

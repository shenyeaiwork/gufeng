// 美股期权+正股组合策略回测（优化版）
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const INITIAL_USD = 100000 / 7.2

interface KlineData {
  date: string
  open: number
  close: number
  high: number
  low: number
}

// 买入持有基准
function buyAndHold(klines: KlineData[]): { return: number; maxDD: number } {
  const values = klines.map(k => INITIAL_USD * (k.close / klines[0].close))
  let maxDD = 0
  let peak = values[0]
  for (const v of values) {
    if (v > peak) peak = v
    maxDD = Math.max(maxDD, (peak - v) / peak * 100)
  }
  return { return: (klines[klines.length - 1].close / klines[0].close - 1) * 100, maxDD }
}

// Covered Call: 持股+卖Call（吃权利金+部分上涨）
function coveredCall(klines: KlineData[]): { return: number; maxDD: number; premium: number } {
  let shares = Math.floor(INITIAL_USD * 0.95 / klines[0].close)
  let cash = INITIAL_USD - shares * klines[0].close
  let totalPremium = 0
  const values: number[] = []
  
  for (let i = 0; i < klines.length; i++) {
    const k = klines[i]
    
    // 每月卖Call（5% OTM）
    if (i > 0 && i % 20 === 0 && shares > 0) {
      const strike = k.close * 1.05
      const premium = k.close * 0.012 // 1.2%权利金
      const contracts = Math.floor(shares / 100)
      totalPremium += contracts * 100 * premium
      
      // 检查是否被call（但股票继续持有，只是收益封顶）
      if (k.high > strike) {
        // 被call走，但我们在月末重新建仓
        cash += shares * strike
        shares = 0
      }
    }
    
    // 月末重新买入
    if (i > 0 && i % 20 === 0 && shares === 0 && cash > 0) {
      shares = Math.floor(cash * 0.95 / k.close)
      cash -= shares * k.close
    }
    
    values.push(cash + shares * k.close + totalPremium)
  }
  
  const finalValue = cash + shares * klines[klines.length - 1].close + totalPremium
  let maxDD = 0
  let peak = values[0]
  for (const v of values) {
    if (v > peak) peak = v
    maxDD = Math.max(maxDD, (peak - v) / peak * 100)
  }
  
  return { 
    return: (finalValue / INITIAL_USD - 1) * 100, 
    maxDD,
    premium: totalPremium / INITIAL_USD * 100
  }
}

// Buy-Write: 持续卖Call（被call后立即再买入）
function buyWrite(klines: KlineData[]): { return: number; maxDD: number; trades: number } {
  let cash = INITIAL_USD
  let shares = 0
  let totalPremium = 0
  let trades = 0
  let callStrike = 0
  let callSold = false
  const values: number[] = []
  
  for (let i = 0; i < klines.length; i++) {
    const k = klines[i]
    
    // 买入股票
    if (shares === 0 && cash > k.close * 100) {
      shares = Math.floor(cash * 0.95 / k.close)
      cash -= shares * k.close
      callSold = false
    }
    
    // 买入后立即卖Call（2% OTM，1周期权）
    if (shares > 0 && !callSold) {
      callStrike = k.close * 1.02
      const premium = k.close * 0.006 // 0.6%
      const contracts = Math.floor(shares / 100)
      if (contracts > 0) {
        totalPremium += contracts * 100 * premium
        callSold = true
        trades++
      }
    }
    
    // 检查是否被call走
    if (callSold && k.high > callStrike) {
      cash += shares * callStrike
      shares = 0
      callSold = false
    }
    
    // 1周后期权到期，重新卖
    if (callSold && i > 0 && i % 5 === 0) {
      callSold = false
    }
    
    values.push(cash + shares * k.close + totalPremium)
  }
  
  const finalValue = cash + shares * klines[klines.length - 1].close + totalPremium
  let maxDD = 0
  let peak = values[0]
  for (const v of values) {
    if (v > peak) peak = v
    maxDD = Math.max(maxDD, (peak - v) / peak * 100)
  }
  
  return { return: (finalValue / INITIAL_USD - 1) * 100, maxDD, trades }
}

// Protective Put: 持股+买Put（保险策略）
function protectivePut(klines: KlineData[]): { return: number; maxDD: number; cost: number } {
  const shares = Math.floor(INITIAL_USD * 0.85 / klines[0].close)
  let cash = INITIAL_USD - shares * klines[0].close
  let totalCost = 0
  const values: number[] = []
  
  for (let i = 0; i < klines.length; i++) {
    const k = klines[i]
    
    // 每月买Put（10% OTM）
    if (i > 0 && i % 20 === 0) {
      const putStrike = k.close * 0.90
      const premium = k.close * 0.008 // 0.8%
      const contracts = Math.floor(shares / 100)
      if (contracts > 0 && cash > contracts * 100 * premium) {
        cash -= contracts * 100 * premium
        totalCost += contracts * 100 * premium
      }
    }
    
    values.push(cash + shares * k.close)
  }
  
  const finalValue = cash + shares * klines[klines.length - 1].close
  let maxDD = 0
  let peak = values[0]
  for (const v of values) {
    if (v > peak) peak = v
    maxDD = Math.max(maxDD, (peak - v) / peak * 100)
  }
  
  return { 
    return: (finalValue / INITIAL_USD - 1) * 100, 
    maxDD,
    cost: totalCost / INITIAL_USD * 100
  }
}

// Collar: 持股+卖Call+买Put（领口策略）
function collar(klines: KlineData[]): { return: number; maxDD: number; netCost: number } {
  const shares = Math.floor(INITIAL_USD * 0.9 / klines[0].close)
  let cash = INITIAL_USD - shares * klines[0].close
  let netPremium = 0
  const values: number[] = []
  
  for (let i = 0; i < klines.length; i++) {
    const k = klines[i]
    
    // 每月建Collar
    if (i > 0 && i % 20 === 0) {
      const callStrike = k.close * 1.08 // 8% OTM
      const putStrike = k.close * 0.92 // 8% OTM
      const callPremium = k.close * 0.01 // 1%
      const putPremium = k.close * 0.012 // 1.2%
      const contracts = Math.floor(shares / 100)
      
      if (contracts > 0) {
        netPremium += contracts * 100 * (callPremium - putPremium)
      }
    }
    
    values.push(cash + shares * k.close + netPremium)
  }
  
  const finalValue = cash + shares * klines[klines.length - 1].close + netPremium
  let maxDD = 0
  let peak = values[0]
  for (const v of values) {
    if (v > peak) peak = v
    maxDD = Math.max(maxDD, (peak - v) / peak * 100)
  }
  
  return { 
    return: (finalValue / INITIAL_USD - 1) * 100, 
    maxDD,
    netCost: netPremium / INITIAL_USD * 100
  }
}

async function main() {
  console.log('========== 美股期权+正股组合策略回测 ==========\n')
  console.log('初始资金: $' + INITIAL_USD.toFixed(0) + ' (¥' + (INITIAL_USD * 7.2).toFixed(0) + ')')
  console.log('回测期间: 2023-03-01 ~ 2026-02-27 (3年)\n')
  
  const stocks = ['NVDA', 'AAPL', 'TSLA', 'META', 'GOOGL']
  
  console.log('| 股票 | 买入持有 | Covered Call | Buy-Write | Protective Put | Collar |')
  console.log('|------|---------|-------------|-----------|---------------|--------|')
  
  for (const code of stocks) {
    const stock = await prisma.stock.findUnique({ where: { code } })
    if (!stock) continue
    
    const klines = await prisma.kline.findMany({
      where: { stockId: stock.id, date: { gte: '2023-03-01', lte: '2026-02-27' } },
      orderBy: { date: 'asc' }
    })
    
    if (klines.length === 0) continue
    
    const bh = buyAndHold(klines as any)
    const cc = coveredCall(klines as any)
    const bw = buyWrite(klines as any)
    const pp = protectivePut(klines as any)
    const cl = collar(klines as any)
    
    console.log(`| ${code} | ${bh.return.toFixed(1)}% (${bh.maxDD.toFixed(0)}%) | ${cc.return.toFixed(1)}% (${cc.maxDD.toFixed(0)}%) | ${bw.return.toFixed(1)}% (${bw.maxDD.toFixed(0)}%) | ${pp.return.toFixed(1)}% (${pp.maxDD.toFixed(0)}%) | ${cl.return.toFixed(1)}% (${cl.maxDD.toFixed(0)}%) |`)
  }
  
  console.log('\n说明: 收益% (最大回撤%)\n')
  
  // 详细分析
  console.log('========== 策略分析 ==========\n')
  
  const nvdaStock = await prisma.stock.findUnique({ where: { code: 'NVDA' } })
  if (nvdaStock) {
    const klines = await prisma.kline.findMany({
      where: { stockId: nvdaStock.id, date: { gte: '2023-03-01', lte: '2026-02-27' } },
      orderBy: { date: 'asc' }
    })
    
    const bw = buyWrite(klines as any)
    const bh = buyAndHold(klines as any)
    
    console.log('NVDA Buy-Write 策略详解:')
    console.log(`  交易次数: ${bw.trades}次`)
    console.log(`  总收益: ${bw.return.toFixed(2)}%`)
    console.log(`  vs 买入持有: ${(bw.return - bh.return).toFixed(2)}%`)
    console.log(`  最大回撤: ${bw.maxDD.toFixed(2)}% vs ${bh.maxDD.toFixed(2)}%`)
    console.log(`  收益回撤比: ${(bw.return / bw.maxDD).toFixed(2)} vs ${(bh.return / bh.maxDD).toFixed(2)}`)
  }
  
  await prisma.$disconnect()
}

main()

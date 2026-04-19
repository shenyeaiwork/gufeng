// 市场分析API路由
import { Router } from 'express'
import { PrismaClient } from '@prisma/client'
import { analyzeMarketSignals, generateDailyBrief } from '../services/marketAnalysis'
import { runFullSync } from '../data/sync'

const prisma = new PrismaClient()
const router = Router()

// 手动触发数据同步
router.post('/sync', async (req, res) => {
  try {
    res.json({ success: true, message: '开始同步数据...' })
    await runFullSync()
  } catch (error: any) {
    console.error('Sync error:', error)
    res.status(500).json({ success: false, error: error.message })
  }
})

// 获取市场信号
router.get('/signals', async (req, res) => {
  try {
    const signals = await analyzeMarketSignals()
    res.json({ success: true, data: signals })
  } catch (error: any) {
    console.error('Market signals error:', error)
    res.status(500).json({ success: false, error: error.message })
  }
})

// 获取每日简报
router.get('/brief', async (req, res) => {
  try {
    const brief = await generateDailyBrief()
    res.json({ success: true, data: brief })
  } catch (error: any) {
    console.error('Daily brief error:', error)
    res.status(500).json({ success: false, error: error.message })
  }
})

// 搜索市场新闻
router.get('/news', async (req, res) => {
  try {
    const { query, count = 10 } = req.query
    if (!query) {
      return res.status(400).json({ success: false, error: 'Missing query param' })
    }
    
    const { searchMarketNews } = require('../services/marketAnalysis')
    const news = await searchMarketNews(query as string, Number(count))
    res.json({ success: true, data: news })
  } catch (error: any) {
    console.error('News search error:', error)
    res.status(500).json({ success: false, error: error.message })
  }
})

export default router

// RSI策略信号检测
router.get('/rsi-signals', async (req, res) => {
  try {
    const { codes } = req.query
    const stockCodes = codes ? (codes as string).split(',') : ['NVDA', 'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'META', 'TSLA']
    
    const signals = []
    for (const code of stockCodes) {
      const stock = await prisma.stock.findUnique({ where: { code } })
      if (!stock) continue
      
      const klines = await prisma.kline.findMany({
        where: { stockId: stock.id },
        orderBy: { date: 'desc' },
        take: 20
      })
      
      if (klines.length < 15) continue
      
      const closes = klines.reverse().map(k => k.close)
      let gains = 0, losses = 0
      for (let i = 1; i < closes.length; i++) {
        const change = closes[i] - closes[i - 1]
        if (change > 0) gains += change
        else losses -= change
      }
      const avgGain = gains / 14
      const avgLoss = losses / 14
      const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss)
      
      let action = '持有'
      if (rsi < 30) action = '强烈买入'
      else if (rsi < 40) action = '买入'
      else if (rsi > 70) action = '强烈卖出'
      else if (rsi > 60) action = '卖出'
      
      signals.push({
        code: stock.code,
        name: stock.name,
        rsi: Math.round(rsi * 100) / 100,
        action,
        signal: rsi < 30 ? 'buy' : rsi > 70 ? 'sell' : null,
        price: closes[closes.length - 1],
        date: klines[klines.length - 1].date
      })
    }
    
    res.json({ success: true, data: signals })
  } catch (error: any) {
    console.error('RSI signals error:', error)
    res.status(500).json({ success: false, error: error.message })
  }
})

// RSI自动交易控制
import { startAutoTrade, stopAutoTrade, checkAndTrade } from '../services/rsiAutoTrade'

let autoTradeRunning = false

router.post('/auto-trade/start', async (req, res) => {
  try {
    const { interval = 60 } = req.body
    startAutoTrade(interval)
    autoTradeRunning = true
    res.json({ success: true, message: `自动交易已启动，每${interval}分钟执行一次` })
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message })
  }
})

router.post('/auto-trade/stop', async (req, res) => {
  try {
    stopAutoTrade()
    autoTradeRunning = false
    res.json({ success: true, message: '自动交易已停止' })
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message })
  }
})

router.get('/auto-trade/status', async (req, res) => {
  res.json({ success: true, running: autoTradeRunning })
})

router.get('/auto-trade/trade', async (req, res) => {
  try {
    const signals = await checkAndTrade()
    res.json({ success: true, data: signals })
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message })
  }
})

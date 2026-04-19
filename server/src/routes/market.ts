// 市场分析API路由
import { Router } from 'express'
import { analyzeMarketSignals, generateDailyBrief } from '../services/marketAnalysis'

const router = Router()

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

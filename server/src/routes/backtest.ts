// 回测API路由
import { Router } from 'express'
import { runBacktest, quickBacktest } from '../services/backtest'

const router = Router()

// 运行完整回测
router.post('/run', async (req, res) => {
  try {
    const { startDate, endDate, initialCapital, stockCodes, strategy } = req.body
    
    if (!startDate || !endDate || !stockCodes || stockCodes.length === 0) {
      return res.status(400).json({ 
        error: 'Missing required params: startDate, endDate, stockCodes' 
      })
    }
    
    const result = await runBacktest({
      startDate,
      endDate,
      initialCapital: initialCapital || 100000,
      stockCodes,
      strategy: strategy || 'ma'
    })
    
    res.json(result)
  } catch (error: any) {
    console.error('Backtest error:', error)
    res.status(500).json({ error: error.message })
  }
})

// 快速回测单只股票
router.get('/quick/:code', async (req, res) => {
  try {
    const { code } = req.params
    const { strategy } = req.query
    
    const result = await quickBacktest(code, strategy as string || 'ma')
    res.json(result)
  } catch (error: any) {
    console.error('Quick backtest error:', error)
    res.status(500).json({ error: error.message })
  }
})

// 获取可用股票列表用于回测
router.get('/stocks', async (req, res) => {
  try {
    const { PrismaClient } = require('@prisma/client')
    const prisma = new PrismaClient()
    
    const stocks = await prisma.stock.findMany({
      select: { code: true, name: true, industry: true },
      orderBy: { code: 'asc' }
    })
    
    res.json(stocks)
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

export default router

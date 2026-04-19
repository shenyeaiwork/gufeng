// 回测API路由
import { Router } from 'express'
import { runBacktest, quickBacktest, runHKBacktest, batchHKBacktest, runUSBacktest } from '../services/backtest'
import { hkStocks, usStocks } from '../data/hkStocks'
import fs from 'fs'
import path from 'path'

const router = Router()
const RESULTS_FILE = path.join(__dirname, '../../data/backtest_results.json')

// 获取保存的回测结果列表
router.get('/results', async (req, res) => {
  try {
    const data = fs.readFileSync(RESULTS_FILE, 'utf-8')
    const json = JSON.parse(data)
    res.json({ success: true, data: json.backtests || [] })
  } catch (error: any) {
    res.json({ success: true, data: [] })
  }
})

// 保存回测结果
router.post('/results', async (req, res) => {
  try {
    const { name, market, strategy, results, summary } = req.body
    
    let data = { backtests: [] }
    try {
      const fileContent = fs.readFileSync(RESULTS_FILE, 'utf-8')
      data = JSON.parse(fileContent)
    } catch {}
    
    const newResult = {
      id: Date.now().toString(),
      name,
      market,
      strategy,
      results,
      summary,
      createdAt: new Date().toISOString()
    }
    
    data.backtests.unshift(newResult)
    fs.writeFileSync(RESULTS_FILE, JSON.stringify(data, null, 2))
    
    res.json({ success: true, data: newResult })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// 删除回测结果
router.delete('/results/:id', async (req, res) => {
  try {
    const { id } = req.params
    
    let data = { backtests: [] }
    const fileContent = fs.readFileSync(RESULTS_FILE, 'utf-8')
    data = JSON.parse(fileContent)
    
    data.backtests = data.backtests.filter((b: any) => b.id !== id)
    
    fs.writeFileSync(RESULTS_FILE, JSON.stringify(data, null, 2))
    
    res.json({ success: true })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// 运行完整回测 (A股)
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

// 批量港股回测 - 必须在 /hk/:code 之前
router.get('/hk/batch', async (req, res) => {
  try {
    const { strategy, days, limit } = req.query
    const result = await batchHKBacktest(
      hkStocks,
      strategy as string || 'ma',
      parseInt(days as string) || 250,
      parseInt(limit as string) || 0
    )
    res.json(result)
  } catch (error: any) {
    console.error('HK batch backtest error:', error)
    res.status(500).json({ error: error.message })
  }
})

// 获取港股通标的列表
router.get('/hk/stocks', async (req, res) => {
  res.json(hkStocks)
})

// 港股快速回测
router.get('/hk/:code', async (req, res) => {
  try {
    const { code } = req.params
    const { strategy, days } = req.query
    
    const result = await runHKBacktest(
      code, 
      strategy as string || 'ma',
      parseInt(days as string) || 250
    )
    res.json(result)
  } catch (error: any) {
    console.error('HK backtest error:', error)
    res.status(500).json({ error: error.message })
  }
})

// 美股批量回测
router.get('/us/batch', async (req, res) => {
  try {
    const { strategy, days, limit } = req.query
    const results: any[] = []
    const startTime = Date.now()
    
    let targetStocks = usStocks
    const limitNum = parseInt(limit as string) || 0
    if (limitNum > 0 && usStocks.length > limitNum) {
      targetStocks = usStocks.slice(0, limitNum)
    }
    
    console.log(`[美股批量回测] 开始测试 ${targetStocks.length} 只...`)
    
    for (let i = 0; i < targetStocks.length; i++) {
      const stock = targetStocks[i]
      try {
        const result = await runUSBacktest(stock.code, strategy as string || 'ma', parseInt(days as string) || 250)
        if (result.error) {
          console.log(`[美股回测] ${stock.code} 失败: ${result.error}`)
        } else {
          results.push({
            code: stock.code,
            name: stock.name,
            ...result.metrics
          })
        }
      } catch (e: any) {
        console.log(`[美股回测] ${stock.code} 异常: ${e.message}`)
      }
    }
    
    results.sort((a, b) => (b.totalReturn || 0) - (a.totalReturn || 0))
    
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
    
    res.json({
      strategy: strategy || 'ma',
      days: days || 250,
      totalStocks: targetStocks.length,
      successCount: results.length,
      elapsed: `${elapsed}s`,
      topGainers: results.slice(0, 10),
      topLosers: results.slice(-10).reverse(),
      allResults: results
    })
  } catch (error: any) {
    console.error('US batch backtest error:', error)
    res.status(500).json({ error: error.message })
  }
})

router.get('/us/stocks', async (req, res) => {
  res.json(usStocks)
})

// 获取可用股票列表用于回测 (A股)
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

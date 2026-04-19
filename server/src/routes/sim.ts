import { Router } from 'express'
import { initSimAccounts, generateDailySignals, executeAllPendingSignals, getSimDailyReport, updateAllPositionPrices } from '../services/simTrading'
import { startSignalMonitor, stopSignalMonitor, triggerMonitor } from '../services/signalMonitor'
import { runDataValidation, getValidationStats } from '../services/dataValidator'
import { PrismaClient } from '@prisma/client'

const router = Router()
const prisma = new PrismaClient()

/**
 * 获取所有模拟账户
 * GET /api/sim/accounts
 */
router.get('/accounts', async (req, res) => {
  try {
    const accounts = await prisma.simAccount.findMany()
    res.json({ success: true, data: accounts })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 获取指定模拟账户的持仓
 * GET /api/sim/positions/:accountId
 */
router.get('/positions/:accountId', async (req, res) => {
  try {
    const positions = await prisma.position.findMany({
      where: { accountId: req.params.accountId }
    })
    res.json({ success: true, data: positions })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 获取所有持仓（不带accountId）
 * GET /api/sim/all-positions
 */
router.get('/all-positions', async (req, res) => {
  try {
    const positions = await prisma.position.findMany()
    res.json({ success: true, data: positions })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 获取交易信号
 * GET /api/sim/signals
 */
router.get('/signals', async (req, res) => {
  try {
    const signals = await prisma.tradeSignal.findMany({
      where: { 
        status: { in: ['pending', 'executed'] }
      },
      orderBy: { createdAt: 'desc' },
      take: 50
    })
    res.json({ success: true, data: signals })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 生成交易信号
 * POST /api/sim/generate-signals
 */
router.post('/generate-signals', async (req, res) => {
  try {
    const result = await generateDailySignals()
    res.json({ success: true, data: result })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 执行所有待处理信号
 * POST /api/sim/execute-signals
 */
router.post('/execute-signals', async (req, res) => {
  try {
    const result = await executeAllPendingSignals()
    res.json({ success: true, data: result })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 更新所有持仓价格
 * POST /api/sim/update-prices
 */
router.post('/update-prices', async (req, res) => {
  try {
    const result = await updateAllPositionPrices()
    res.json({ success: true, data: result })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 获取模拟盘日报
 * GET /api/sim/report
 */
router.get('/report', async (req, res) => {
  try {
    const report = await getSimDailyReport()
    res.json({ success: true, data: report })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 初始化模拟账户
 * POST /api/sim/init
 */
router.post('/init', async (req, res) => {
  try {
    const result = await initSimAccounts()
    res.json({ success: true, data: result })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 启动信号监控
 * POST /api/sim/monitor/start
 */
router.post('/monitor/start', async (req, res) => {
  try {
    const interval = parseInt(req.query.interval as string) || 15 * 60 * 1000 // 默认15分钟
    startSignalMonitor(interval)
    res.json({ success: true, data: { message: '监控已启动', interval } })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 停止信号监控
 * POST /api/sim/monitor/stop
 */
router.post('/monitor/stop', async (req, res) => {
  try {
    stopSignalMonitor()
    res.json({ success: true, data: { message: '监控已停止' } })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 手动触发一次监控
 * POST /api/sim/monitor/trigger
 */
router.post('/monitor/trigger', async (req, res) => {
  try {
    await triggerMonitor()
    res.json({ success: true, data: { message: '监控已完成' } })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 执行数据校验
 * POST /api/sim/validate
 */
router.post('/validate', async (req, res) => {
  try {
    const result = await runDataValidation()
    res.json({ success: true, data: result })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

/**
 * 获取校验统计
 * GET /api/sim/validate/stats
 */
router.get('/validate/stats', async (req, res) => {
  try {
    const stats = await getValidationStats()
    res.json({ success: true, data: stats })
  } catch (e: any) {
    res.json({ success: false, error: e.message })
  }
})

export default router

// 期权策略API路由
import { Router } from 'express'
import { optionEngine, DEFAULT_STRATEGIES, OptionStrategy } from '../optionStrategy'

const router = Router()

// 获取所有策略
router.get('/strategies', (req, res) => {
  const strategies = optionEngine.getStrategies()
  res.json({ success: true, data: strategies })
})

// 获取单个策略详情
router.get('/strategies/:id', async (req, res) => {
  try {
    const simulation = await optionEngine.simulateExecution(req.params.id)
    res.json({ success: true, data: simulation })
  } catch (e: any) {
    res.status(404).json({ success: false, error: e.message })
  }
})

// 生成交易信号
router.get('/signals', async (req, res) => {
  try {
    // 收集所有信号
    const signals = []
    for (const strategy of DEFAULT_STRATEGIES.filter((s: OptionStrategy) => s.enabled)) {
      const simulation = await optionEngine.simulateExecution(strategy.id)
      signals.push({
        strategyId: strategy.id,
        strategyName: strategy.name,
        stockCode: strategy.stockCode,
        action: 'HOLD',
        simulation
      })
    }
    res.json({ success: true, data: signals })
  } catch (e: any) {
    res.status(500).json({ success: false, error: e.message })
  }
})

// 启用/停用策略
router.post('/strategies/:id/toggle', (req, res) => {
  const { id } = req.params
  const strategy = DEFAULT_STRATEGIES.find((s: OptionStrategy) => s.id === id)
  if (!strategy) {
    res.status(404).json({ success: false, error: '策略不存在' })
    return
  }
  strategy.enabled = !strategy.enabled
  res.json({ success: true, data: strategy })
})

export default router

import express from 'express'
import axios from 'axios'

const router = express.Router()

// 新架构策略数据代理
router.get('/strategy/configs', async (req, res) => {
  try {
    const response = await axios.get('http://localhost:5001/api/strategy/configs', { timeout: 10000 })
    res.json(response.data)
  } catch (error) {
    console.error('获取新架构策略失败:', error)
    res.status(500).json({ success: false, error: '无法连接到策略服务' })
  }
})

router.get('/strategy/signals', async (req, res) => {
  try {
    const response = await axios.get('http://localhost:5001/api/strategy/signals', { timeout: 10000 })
    res.json(response.data)
  } catch (error) {
    console.error('获取策略信号失败:', error)
    res.status(500).json({ success: false, error: '无法连接到策略服务' })
  }
})

router.get('/strategy/status', async (req, res) => {
  try {
    const response = await axios.get('http://localhost:5001/api/strategy/status', { timeout: 10000 })
    res.json(response.data)
  } catch (error) {
    console.error('获取策略状态失败:', error)
    res.status(500).json({ success: false, error: '无法连接到策略服务' })
  }
})

export default router

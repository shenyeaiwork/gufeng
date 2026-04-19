import { useEffect, useState, useRef, useCallback } from 'react'
import axios from 'axios'
import * as echarts from 'echarts'

// 类型定义
interface Account {
  totalAsset: number
  available: number
  marketValue: number
}

interface Position {
  code: string
  name: string
  shares: number
  avgCost: number
  currentPrice: number
  profitLoss: number
  profitPercent: number
}

interface Signal {
  code: string
  name: string
  action: 'buy' | 'sell' | 'hold'
  reason: string
  confidence: number
}

interface Strategy {
  id: string
  name: string
  status: 'running' | 'stopped' | 'paused'
  type: string
  positions: number
  pnl: number
  pnlPercent: number
}

interface Order {
  id: string
  stockCode: string
  stockName: string
  direction: string
  quantity: number
  price: number
  status: string
  filledPrice: number
  createdAt: string
}

export default function Dashboard() {
  const [account, setAccount] = useState<Account | null>(null)
  const [positions, setPositions] = useState<Position[]>([])
  const [cnPositions, setCnPositions] = useState<Position[]>([])  // A股持仓
  const [usPositions, setUsPositions] = useState<Position[]>([])  // 美股持仓
  const [signals, setSignals] = useState<Signal[]>([])
  const [strategies, setStrategies] = useState<Strategy[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  
  // 资产走势图
  const assetChartRef = useRef<HTMLDivElement>(null)
  const assetChartInstance = useRef<echarts.ECharts | null>(null)
  const [assetHistory, setAssetHistory] = useState<{date: string, value: number}[]>([])

  useEffect(() => {
    fetchData()
  }, [])

  // 获取数据
  const fetchData = async () => {
    try {
      // 使用相对路径，通过反向代理访问后端API
      const reportRes = await axios.get('/api/sim/report')
      const signalsRes = await axios.get('/api/options/signals')
      const ordersRes = await axios.get('/api/sim/orders')
      
      // 处理报告数据 - API返回结构: {success, data: {date, accounts, summary}}
      const reportData = reportRes.data
      const report = reportData?.data || reportData || {}
      const summary = report.summary || { totalAsset: 1500000, totalProfit: 0, totalProfitPercent: 0 }
      setAccount({
        totalAsset: summary.totalAsset,
        available: summary.totalAsset - summary.totalProfit,
        marketValue: summary.totalProfit
      })
      
      // 处理持仓 - 分别处理A股和美股
      const cnAcc = report.accounts?.find((acc: any) => acc.market === 'CN')
      const usAcc = report.accounts?.find((acc: any) => acc.market === 'US')
      
      const cnPos = (cnAcc?.positions || []).map((p: any) => ({
        code: p.code,
        name: p.name,
        shares: p.quantity,
        avgCost: p.avgCost || 0,
        currentPrice: p.currentPrice || p.avgCost || 0,
        profitLoss: p.profit || 0,
        profitPercent: p.profitPercent || 0
      }))
      const usPos = (usAcc?.positions || []).map((p: any) => ({
        code: p.code,
        name: p.name,
        shares: p.quantity,
        avgCost: p.avgCost || 0,
        currentPrice: p.currentPrice || p.avgCost || 0,
        profitLoss: p.profit || 0,
        profitPercent: p.profitPercent || 0
      }))
      
      setCnPositions(cnPos)
      setUsPositions(usPos)
      setPositions([...cnPos, ...usPos])
      
      // 处理信号
      const signalsData = signalsRes.data?.data || signalsRes.data || []
      setSignals(signalsData.map((s: any) => ({
        code: s.stockCode || '',
        name: s.strategyName || s.description || '',
        action: s.action?.includes('BUY') ? 'buy' : s.action?.includes('SELL') ? 'sell' : 'hold',
        reason: s.description || '',
        confidence: 80
      })))
      
      // 处理订单
      setOrders(ordersRes.data?.data || ordersRes.data || [])
      
      // 期权策略 - 从API获取
      const allStrategies = signalsData.map((s: any) => ({
        id: s.strategyId,
        name: s.strategyName,
        status: 'running' as const,
        type: '期权',
        positions: 0,
        pnl: 0,
        pnlPercent: 0
      }))
      setStrategies(allStrategies)
      
      // 生成模拟资产历史
      const mockHistory = generateMockAssetHistory(summary.totalAsset || 1500000)
      setAssetHistory(mockHistory)
    } catch (error) {
      console.error('获取数据失败', error)
    } finally {
      setLoading(false)
    }
  }

  // 生成模拟资产历史
  const generateMockAssetHistory = (currentAsset: number) => {
    const history = []
    let value = 1000000
    const now = new Date()
    for (let i = 60; i >= 0; i--) {
      const date = new Date(now)
      date.setDate(date.getDate() - i)
      const change = (Math.random() - 0.45) * 0.025
      value = value * (1 + change)
      history.push({ date: date.toISOString().split('T')[0], value })
    }
    const ratio = currentAsset / history[history.length - 1].value
    history.forEach(h => h.value *= ratio)
    return history
  }

  // 渲染资产走势图
  const renderAssetChart = useCallback(() => {
    if (!assetChartRef.current || assetHistory.length === 0) return
    
    if (assetChartInstance.current) {
      assetChartInstance.current.dispose()
    }
    
    assetChartInstance.current = echarts.init(assetChartRef.current)
    
    const option: echarts.EChartsOption = {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(30,30,30,0.9)',
        textStyle: { color: '#fff' }
      },
      grid: { left: '3%', right: '4%', bottom: '3%', top: '10%', containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: assetHistory.map(h => h.date.slice(5)),
        axisLine: { lineStyle: { color: '#444' } },
        axisLabel: { color: '#999' }
      },
      yAxis: {
        type: 'value',
        scale: true,
        splitLine: { lineStyle: { color: '#333' } },
        axisLabel: { 
          color: '#999',
          formatter: (v: number) => (v / 10000).toFixed(0) + '万'
        }
      },
      series: [{
        type: 'line',
        smooth: true,
        symbol: 'none',
        data: assetHistory.map(h => h.value),
        lineStyle: { color: '#3b82f6', width: 2 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(59, 130, 246, 0.4)' },
            { offset: 1, color: 'rgba(59, 130, 246, 0.05)' }
          ])
        }
      }]
    }
    
    assetChartInstance.current.setOption(option)
  }, [assetHistory])

  useEffect(() => {
    setTimeout(renderAssetChart, 100)
    return () => assetChartInstance.current?.dispose()
  }, [renderAssetChart])

  if (loading) {
    return <div className="flex justify-center items-center h-64">加载中...</div>
  }

  const totalProfit = account ? account.totalAsset - 1000000 : 0
  const totalProfitPercent = account ? ((account.totalAsset - 1000000) / 1000000 * 100) : 0

  return (
    <div className="space-y-4">
      {/* 核心指标卡片 */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm mb-1">总资产</div>
          <div className="text-2xl font-bold">{(account?.totalAsset || 0).toLocaleString()}</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm mb-1">总盈亏</div>
          <div className={`text-2xl font-bold ${totalProfit >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {totalProfit >= 0 ? '+' : ''}{totalProfit.toLocaleString()}
          </div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm mb-1">收益率</div>
          <div className={`text-2xl font-bold ${totalProfitPercent >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {totalProfitPercent >= 0 ? '+' : ''}{totalProfitPercent.toFixed(2)}%
          </div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm mb-1">持仓数</div>
          <div className="text-2xl font-bold">{positions.length}</div>
        </div>
      </div>

      {/* 资产走势 */}
      <div className="bg-gray-800 rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-3">📈 资产走势</h3>
        <div ref={assetChartRef} style={{ width: '100%', height: 200 }} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* 策略运行状态 */}
        <div className="bg-gray-800 rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-3">🎯 策略运行</h3>
          <div className="space-y-3">
            {strategies.map(strategy => (
              <div key={strategy.id} className="flex items-center justify-between p-3 bg-gray-700/50 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${
                    strategy.status === 'running' ? 'bg-green-500' :
                    strategy.status === 'paused' ? 'bg-yellow-500' : 'bg-gray-500'
                  }`} />
                  <div>
                    <div className="font-medium">{strategy.name}</div>
                    <div className="text-xs text-gray-400">{strategy.type} · {strategy.positions}个持仓</div>
                  </div>
                </div>
                <div className={`text-right ${strategy.pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  <div className="font-bold">{strategy.pnl >= 0 ? '+' : ''}{strategy.pnl.toLocaleString()}</div>
                  <div className="text-xs">{strategy.pnlPercent >= 0 ? '+' : ''}{strategy.pnlPercent.toFixed(2)}%</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 交易信号 */}
        <div className="bg-gray-800 rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-3">🔔 最新信号</h3>
          <div className="space-y-2">
            {signals.slice(0, 5).map((signal, idx) => (
              <div key={idx} className="flex items-center justify-between p-2 bg-gray-700/50 rounded">
                <div>
                  <span className="font-medium">{signal.code}</span>
                  <span className="ml-2 text-gray-400 text-sm">{signal.name}</span>
                </div>
                <span className={`px-2 py-0.5 rounded text-xs ${
                  signal.action === 'buy' ? 'bg-green-600/30 text-green-400' :
                  signal.action === 'sell' ? 'bg-red-600/30 text-red-400' :
                  'bg-gray-600/30 text-gray-400'
                }`}>
                  {signal.action === 'buy' ? '买入' : signal.action === 'sell' ? '卖出' : '持有'}
                </span>
              </div>
            ))}
            {signals.length === 0 && (
              <div className="text-gray-500 text-center py-4">暂无信号</div>
            )}
          </div>
        </div>
      </div>

      {/* A股持仓明细 */}
      {cnPositions.length > 0 && (
        <div className="bg-gray-800 rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-3">📊 A股持仓</h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-700 text-left text-gray-400 text-sm">
                  <th className="pb-2">代码</th>
                  <th className="pb-2">名称</th>
                  <th className="pb-2 text-right">股数</th>
                  <th className="pb-2 text-right">成本</th>
                  <th className="pb-2 text-right">现价</th>
                </tr>
              </thead>
              <tbody>
                {cnPositions.map(pos => (
                  <tr key={pos.code} className="border-b border-gray-700/50">
                    <td className="py-2 font-mono">{pos.code}</td>
                    <td className="py-2">{pos.name}</td>
                    <td className="py-2 text-right">{pos.shares}</td>
                    <td className="py-2 text-right font-mono">${pos.avgCost.toFixed(2)}</td>
                    <td className="py-2 text-right font-mono">${pos.currentPrice.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 美股持仓明细 */}
      {usPositions.length > 0 && (
        <div className="bg-gray-800 rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-3">📊 美股持仓</h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-700 text-left text-gray-400 text-sm">
                  <th className="pb-2">代码</th>
                  <th className="pb-2">名称</th>
                  <th className="pb-2 text-right">股数</th>
                  <th className="pb-2 text-right">成本</th>
                  <th className="pb-2 text-right">现价</th>
                </tr>
              </thead>
              <tbody>
                {usPositions.map(pos => (
                  <tr key={pos.code} className="border-b border-gray-700/50">
                    <td className="py-2 font-mono">{pos.code}</td>
                    <td className="py-2">{pos.name}</td>
                    <td className="py-2 text-right">{pos.shares}</td>
                    <td className="py-2 text-right font-mono">${pos.avgCost.toFixed(2)}</td>
                    <td className="py-2 text-right font-mono">${pos.currentPrice.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 交易记录 */}
      <div className="bg-gray-800 rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-3">📜 交易记录</h3>
        {orders.length === 0 ? (
          <div className="text-gray-500 text-center py-4">暂无交易记录</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-700 text-left text-gray-400 text-sm">
                  <th className="pb-2">时间</th>
                  <th className="pb-2">代码</th>
                  <th className="pb-2">名称</th>
                  <th className="pb-2">方向</th>
                  <th className="pb-2 text-right">手数</th>
                  <th className="pb-2 text-right">成交价</th>
                  <th className="pb-2">状态</th>
                </tr>
              </thead>
              <tbody>
                {orders.slice(0, 20).map(order => (
                  <tr key={order.id} className="border-b border-gray-700/50">
                    <td className="py-2 text-gray-400 text-sm">{new Date(order.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                    <td className="py-2 font-mono">{order.stockCode}</td>
                    <td className="py-2">{order.stockName}</td>
                    <td className={`py-2 ${order.direction === 'buy' ? 'text-green-400' : 'text-red-400'}`}>
                      {order.direction === 'buy' ? '买入' : '卖出'}
                    </td>
                    <td className="py-2 text-right">{order.quantity}</td>
                    <td className="py-2 text-right font-mono">{(order.filledPrice || order.price).toFixed(2)}</td>
                    <td className="py-2">
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        order.status === 'filled' ? 'bg-green-600/30 text-green-400' :
                        order.status === 'pending' ? 'bg-yellow-600/30 text-yellow-400' :
                        'bg-gray-600/30 text-gray-400'
                      }`}>
                        {order.status === 'filled' ? '已成交' : order.status === 'pending' ? '待成交' : order.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

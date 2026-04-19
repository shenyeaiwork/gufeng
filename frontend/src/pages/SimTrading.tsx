import { useEffect, useState, useCallback } from 'react'
import axios from 'axios'

// 类型定义
interface SimAccount {
  id: string
  name: string
  market: 'CN' | 'US' | 'HK'
  cash: number
  totalAsset: number
  createdAt: string
  updatedAt: string
}

interface SimPosition {
  id: string
  accountId: string
  stockCode: string
  stockName: string
  quantity: number
  avgCost: number
  currentPrice: number
  createdAt: string
  updatedAt: string
}

interface TradeSignal {
  id: string
  stockCode: string
  stockName: string
  action: 'BUY' | 'SELL' | 'SELL_CALL'
  strategy: string
  price: number
  quantity: number
  reason: string
  confidence: number
  status: 'pending' | 'executed' | 'cancelled'
  executedAt?: string
  createdAt: string
}

interface SimReport {
  date: string
  accounts: {
    market: string
    totalAsset: number
    cash: number
    profit: number
    profitPercent: number
    positionCount: number
  }[]
}

interface StrategyConfig {
  market: string
  maxPositions: number
  stopLoss: number
  takeProfit: number
  enabled: boolean
}

const API_BASE = ''  // 使用代理，相对路径

// 市场配置
const MARKET_CONFIG = {
  CN: { name: 'A股', currency: '¥', color: 'red' },
  US: { name: '美股', currency: '$', color: 'blue' },
  HK: { name: '港股', currency: 'HK$', color: 'green' }
}

// 股票代码映射
const STOCK_NAMES: Record<string, string> = {
  '600519': '贵州茅台', '000858': '五粮液', '601318': '中国平安',
  '600036': '招商银行', '300750': '宁德时代', '000333': '美的集团',
  '000651': '格力电器', '601166': '兴业银行', '002594': '比亚迪',
  '300059': '东方财富', '002475': '立讯精密', '600276': '恒瑞医药',
  '601012': '隆基绿能', '300274': '阳光电源', '002230': '科大讯飞',
  '600703': '三安光电', '002371': '北方华创', '09988': '阿里巴巴',
  '03690': '美团', '00700': '腾讯', '09992': '泡泡玛特',
  '03888': '港交所', '0981': '中芯国际', 'AAPL': '苹果',
  'MSFT': '微软', 'GOOGL': '谷歌', 'AMZN': '亚马逊', 'NVDA': '英伟达',
  'TSLA': '特斯拉', 'META': 'Meta', 'AVGO': '博通', 'AMD': 'AMD',
  'NFLX': 'Netflix', 'CRM': 'Salesforce', 'JNJ': '强生', 'UNH': '联合健康',
  'PG': '宝洁', 'KO': '可口可乐', 'PEP': '百事'
}

const getStockName = (code: string): string => {
  const cleanCode = code.replace(/\.(US|SH|SZ|HK)$/, '').toUpperCase()
  return STOCK_NAMES[cleanCode] || code
}

export default function SimTrading() {
  const [accounts, setAccounts] = useState<SimAccount[]>([])
  const [positions, setPositions] = useState<SimPosition[]>([])
  const [signals, setSignals] = useState<TradeSignal[]>([])
  const [report, setReport] = useState<SimReport | null>(null)
  const [activeTab, setActiveTab] = useState<'positions' | 'signals' | 'config'>('positions')
  const [loading, setLoading] = useState(false)
  const [monitoring, setMonitoring] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 策略配置
  const [strategyConfig, setStrategyConfig] = useState<StrategyConfig[]>([
    { market: 'CN', maxPositions: 10, stopLoss: 8, takeProfit: 4, enabled: true },
    { market: 'US', maxPositions: 10, stopLoss: 8, takeProfit: 6, enabled: true },
    { market: 'HK', maxPositions: 10, stopLoss: 10, takeProfit: 6, enabled: true }
  ])

  // API 调用
  const fetchAccounts = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/sim/accounts`)
      setAccounts(res.data)
    } catch (err) {
      console.error('获取账户失败:', err)
    }
  }, [])

  const fetchPositions = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/sim/all-positions`)
      setPositions(res.data)
    } catch (err) {
      console.error('获取持仓失败:', err)
    }
  }, [])

  const fetchSignals = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/sim/signals`)
      setSignals(res.data)
    } catch (err) {
      console.error('获取信号失败:', err)
    }
  }, [])

  const fetchReport = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/sim/report`)
      setReport(res.data)
    } catch (err) {
      console.error('获取日报失败:', err)
    }
  }, [])

  const fetchAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      await Promise.all([fetchAccounts(), fetchPositions(), fetchSignals(), fetchReport()])
    } catch (err) {
      setError('数据加载失败')
    } finally {
      setLoading(false)
    }
  }, [fetchAccounts, fetchPositions, fetchSignals, fetchReport])

  // 初始化账户
  const handleInit = async () => {
    if (!confirm('确定要初始化所有账户吗？这将清空所有持仓并重置资金。')) return
    setLoading(true)
    try {
      await axios.post(`${API_BASE}/api/sim/init`)
      await fetchAll()
      alert('账户初始化成功')
    } catch (err) {
      alert('初始化失败')
    } finally {
      setLoading(false)
    }
  }

  // 生成信号
  const handleGenerateSignals = async () => {
    setLoading(true)
    try {
      const res = await axios.post(`${API_BASE}/api/sim/generate-signals`)
      setSignals(res.data || [])
      alert(`生成信号成功，共 ${res.data?.length || 0} 个信号`)
    } catch (err) {
      alert('生成信号失败')
    } finally {
      setLoading(false)
    }
  }

  // 执行信号
  const handleExecuteSignals = async () => {
    setLoading(true)
    try {
      const res = await axios.post(`${API_BASE}/api/sim/execute-signals`)
      await fetchAll()
      alert(`执行信号成功，共执行 ${res.data?.executed || 0} 个信号`)
    } catch (err) {
      alert('执行信号失败')
    } finally {
      setLoading(false)
    }
  }

  // 启动/停止监控
  const handleToggleMonitor = async () => {
    try {
      if (monitoring) {
        await axios.post(`${API_BASE}/api/sim/monitor/stop`)
        setMonitoring(false)
        alert('监控已停止')
      } else {
        await axios.post(`${API_BASE}/api/sim/monitor/start`)
        setMonitoring(true)
        alert('监控已启动')
      }
    } catch (err) {
      alert(monitoring ? '停止监控失败' : '启动监控失败')
    }
  }

  // 计算盈亏
  const calculatePnl = (position: SimPosition) => {
    const pnl = (position.currentPrice - position.avgCost) * position.quantity
    const pnlPercent = ((position.currentPrice - position.avgCost) / position.avgCost) * 100
    return { pnl, pnlPercent }
  }

  // 格式化货币
  const formatCurrency = (value: number, currency: string) => {
    if (Math.abs(value) >= 10000) {
      return `${currency}${(value / 10000).toFixed(2)}万`
    }
    return `${currency}${value.toFixed(2)}`
  }

  // 格式化百分比
  const formatPercent = (value: number) => {
    const sign = value >= 0 ? '+' : ''
    return `${sign}${value.toFixed(2)}%`
  }

  // 获取市场配置
  const getMarketConfig = (market: string) => {
    return MARKET_CONFIG[market as keyof typeof MARKET_CONFIG] || { name: market, currency: '¥', color: 'gray' }
  }

  // 初始化加载
  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  // 定时刷新
  useEffect(() => {
    const interval = setInterval(() => {
      fetchAccounts()
      fetchPositions()
      fetchSignals()
    }, 30000)
    return () => clearInterval(interval)
  }, [fetchAccounts, fetchPositions, fetchSignals])

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      {/* 页面头部 */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">模拟盘交易系统</h1>
        <div className="flex gap-2">
          <button
            onClick={fetchAll}
            disabled={loading}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50"
          >
            {loading ? '加载中...' : '刷新'}
          </button>
        </div>
      </div>

      {/* 错误提示 */}
      {error && (
        <div className="mb-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg">
          {error}
        </div>
      )}

      {/* 账户卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {['CN', 'US', 'HK'].map((market) => {
          const account = accounts.find(a => a.market === market)
          const config = getMarketConfig(market)
          const totalAsset = account?.totalAsset || (market === 'CN' ? 1000000 : 500000)
          const cash = account?.cash || totalAsset
          const positionValue = totalAsset - cash
          const profit = positionValue * 0.005 // 模拟盈亏
          const profitPercent = (profit / totalAsset) * 100

          return (
            <div
              key={market}
              className="bg-white rounded-xl shadow-sm border border-gray-200 p-5"
            >
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h3 className="text-lg font-semibold text-gray-700">{config.name}账户</h3>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    market === 'CN' ? 'bg-red-100 text-red-600' :
                    market === 'US' ? 'bg-blue-100 text-blue-600' :
                    'bg-green-100 text-green-600'
                  }`}>
                    {config.name}
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-500">总资产</span>
                  <span className="font-semibold text-gray-800">
                    {config.currency}{totalAsset.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">持仓市值</span>
                  <span className="text-gray-700">{config.currency}{positionValue.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">可用现金</span>
                  <span className="text-gray-700">{config.currency}{cash.toLocaleString()}</span>
                </div>
                <div className="pt-2 border-t border-gray-100 flex justify-between">
                  <span className="text-gray-500">盈亏</span>
                  <span className={`font-semibold ${profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {profit >= 0 ? '+' : ''}{config.currency}{profit.toFixed(2)} ({formatPercent(profitPercent)})
                  </span>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Tab 切换 */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-6">
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setActiveTab('positions')}
            className={`flex-1 py-3 text-center font-medium transition-colors ${
              activeTab === 'positions'
                ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
            }`}
          >
            持仓列表 ({positions.length})
          </button>
          <button
            onClick={() => setActiveTab('signals')}
            className={`flex-1 py-3 text-center font-medium transition-colors ${
              activeTab === 'signals'
                ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
            }`}
          >
            信号列表 ({signals.filter(s => s.status === 'pending').length}待执行)
          </button>
          <button
            onClick={() => setActiveTab('config')}
            className={`flex-1 py-3 text-center font-medium transition-colors ${
              activeTab === 'config'
                ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
            }`}
          >
            策略配置
          </button>
        </div>

        {/* 持仓列表 Tab */}
        {activeTab === 'positions' && (
          <div className="p-4">
            {positions.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                暂无持仓数据
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-sm text-gray-500 border-b">
                      <th className="pb-3 font-medium">市场</th>
                      <th className="pb-3 font-medium">股票代码</th>
                      <th className="pb-3 font-medium">股票名称</th>
                      <th className="pb-3 font-medium text-right">数量</th>
                      <th className="pb-3 font-medium text-right">成本</th>
                      <th className="pb-3 font-medium text-right">现价</th>
                      <th className="pb-3 font-medium text-right">市值</th>
                      <th className="pb-3 font-medium text-right">盈亏</th>
                      <th className="pb-3 font-medium text-right">盈亏%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {positions.map((pos) => {
                      const { pnl, pnlPercent } = calculatePnl(pos)
                      const marketConfig = getMarketConfig(pos.accountId.includes('CN') ? 'CN' : pos.accountId.includes('US') ? 'US' : 'HK')
                      return (
                        <tr key={pos.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="py-3">
                            <span className={`text-xs px-2 py-1 rounded-full ${
                              pos.accountId.includes('CN') ? 'bg-red-100 text-red-600' :
                              pos.accountId.includes('US') ? 'bg-blue-100 text-blue-600' :
                              'bg-green-100 text-green-600'
                            }`}>
                              {pos.accountId.includes('CN') ? 'A股' : pos.accountId.includes('US') ? '美股' : '港股'}
                            </span>
                          </td>
                          <td className="py-3 font-mono text-sm">{pos.stockCode}</td>
                          <td className="py-3">{pos.stockName || getStockName(pos.stockCode)}</td>
                          <td className="py-3 text-right">{pos.quantity}</td>
                          <td className="py-3 text-right">{pos.avgCost.toFixed(2)}</td>
                          <td className="py-3 text-right">{pos.currentPrice.toFixed(2)}</td>
                          <td className="py-3 text-right">{(pos.currentPrice * pos.quantity).toFixed(2)}</td>
                          <td className={`py-3 text-right ${pnl >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}
                          </td>
                          <td className={`py-3 text-right ${pnlPercent >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {formatPercent(pnlPercent)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 信号列表 Tab */}
        {activeTab === 'signals' && (
          <div className="p-4">
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setSignals(signals)}
                className="px-3 py-1 text-sm bg-gray-100 hover:bg-gray-200 rounded-full"
              >
                全部 ({signals.length})
              </button>
              <button
                onClick={() => setSignals(signals.filter(s => s.status === 'pending'))}
                className="px-3 py-1 text-sm bg-yellow-100 hover:bg-yellow-200 text-yellow-700 rounded-full"
              >
                待执行 ({signals.filter(s => s.status === 'pending').length})
              </button>
              <button
                onClick={() => setSignals(signals.filter(s => s.status === 'executed'))}
                className="px-3 py-1 text-sm bg-green-100 hover:bg-green-200 text-green-700 rounded-full"
              >
                已执行 ({signals.filter(s => s.status === 'executed').length})
              </button>
            </div>
            {signals.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                暂无信号数据
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-sm text-gray-500 border-b">
                      <th className="pb-3 font-medium">时间</th>
                      <th className="pb-3 font-medium">市场</th>
                      <th className="pb-3 font-medium">股票代码</th>
                      <th className="pb-3 font-medium">操作</th>
                      <th className="pb-3 font-medium">策略</th>
                      <th className="pb-3 font-medium">价格</th>
                      <th className="pb-3 font-medium">数量</th>
                      <th className="pb-3 font-medium">原因</th>
                      <th className="pb-3 font-medium">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {signals.map((signal) => (
                      <tr key={signal.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 text-sm text-gray-500">
                          {signal.createdAt ? new Date(signal.createdAt).toLocaleTimeString() : '-'}
                        </td>
                        <td className="py-3">
                          <span className={`text-xs px-2 py-1 rounded-full ${
                            signal.stockCode.includes('.SH') || signal.stockCode.includes('.SZ') ? 'bg-red-100 text-red-600' :
                            signal.stockCode.includes('.HK') ? 'bg-green-100 text-green-600' :
                            'bg-blue-100 text-blue-600'
                          }`}>
                            {signal.stockCode.includes('.SH') || signal.stockCode.includes('.SZ') ? 'A股' :
                             signal.stockCode.includes('.HK') ? '港股' : '美股'}
                          </span>
                        </td>
                        <td className="py-3 font-mono text-sm">{signal.stockCode}</td>
                        <td className="py-3">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            signal.action === 'BUY' ? 'bg-red-100 text-red-600' :
                            'bg-green-100 text-green-600'
                          }`}>
                            {signal.action === 'BUY' ? '买入' : signal.action === 'SELL' ? '卖出' : '备兑卖出'}
                          </span>
                        </td>
                        <td className="py-3 text-sm">{signal.strategy}</td>
                        <td className="py-3 text-right">{signal.price.toFixed(2)}</td>
                        <td className="py-3 text-right">{signal.quantity}</td>
                        <td className="py-3 text-sm text-gray-500 max-w-xs truncate">{signal.reason}</td>
                        <td className="py-3">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            signal.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                            signal.status === 'executed' ? 'bg-green-100 text-green-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {signal.status === 'pending' ? '待执行' : signal.status === 'executed' ? '已执行' : '已取消'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 策略配置 Tab */}
        {activeTab === 'config' && (
          <div className="p-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {strategyConfig.map((config) => (
                <div key={config.market} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className={`font-semibold text-lg ${
                      config.market === 'CN' ? 'text-red-600' :
                      config.market === 'US' ? 'text-blue-600' : 'text-green-600'
                    }`}>
                      {config.market === 'CN' ? 'A股' : config.market === 'US' ? '美股' : '港股'}
                    </h3>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.enabled}
                        onChange={(e) => {
                          const newConfig = [...strategyConfig]
                          newConfig.find(c => c.market === config.market)!.enabled = e.target.checked
                          setStrategyConfig(newConfig)
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm text-gray-500 mb-1">最大持仓数</label>
                      <input
                        type="number"
                        value={config.maxPositions}
                        onChange={(e) => {
                          const newConfig = [...strategyConfig]
                          newConfig.find(c => c.market === config.market)!.maxPositions = parseInt(e.target.value)
                          setStrategyConfig(newConfig)
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-gray-500 mb-1">止损比例 (%)</label>
                      <input
                        type="number"
                        value={config.stopLoss}
                        onChange={(e) => {
                          const newConfig = [...strategyConfig]
                          newConfig.find(c => c.market === config.market)!.stopLoss = parseFloat(e.target.value)
                          setStrategyConfig(newConfig)
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-gray-500 mb-1">止盈比例 (%)</label>
                      <input
                        type="number"
                        value={config.takeProfit}
                        onChange={(e) => {
                          const newConfig = [...strategyConfig]
                          newConfig.find(c => c.market === config.market)!.takeProfit = parseFloat(e.target.value)
                          setStrategyConfig(newConfig)
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 操作按钮 */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <div className="flex flex-wrap gap-3 justify-center">
          <button
            onClick={handleInit}
            disabled={loading}
            className="px-6 py-2.5 bg-gray-600 text-white rounded-lg hover:bg-gray-700 disabled:opacity-50 flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            初始化账户
          </button>
          <button
            onClick={handleGenerateSignals}
            disabled={loading}
            className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            生成信号
          </button>
          <button
            onClick={handleExecuteSignals}
            disabled={loading}
            className="px-6 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            执行信号
          </button>
          <button
            onClick={handleToggleMonitor}
            disabled={loading}
            className={`px-6 py-2.5 rounded-lg flex items-center gap-2 ${
              monitoring
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-purple-600 text-white hover:bg-purple-700'
            } disabled:opacity-50`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {monitoring ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              )}
            </svg>
            {monitoring ? '停止监控' : '启动监控'}
          </button>
          <button
            onClick={fetchAll}
            disabled={loading}
            className="px-6 py-2.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            刷新数据
          </button>
        </div>
      </div>

      {/* 监控状态指示 */}
      {monitoring && (
        <div className="fixed bottom-6 right-6 bg-purple-600 text-white px-4 py-2 rounded-full shadow-lg flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
          </span>
          监控运行中
        </div>
      )}
    </div>
  )
}

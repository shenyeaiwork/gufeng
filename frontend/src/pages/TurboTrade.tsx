/**
 * 港股涡轮交易页面 - 优化版
 * 高频交易 + 涡轮杠杆 + 自动化策略
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import axios from 'axios'

interface Turbo {
  code: string
  name: string
  strike: number
  leverage: number
  issuer?: string
  expiry?: string
  price?: number
  change?: number
}

interface Position {
  symbol: string
  quantity: number
  avgCost: number
  currentPrice: number
  pnl: number
  pnlPct: number
  cost_price?: number
  available_quantity?: number
}

interface TradeRecord {
  id: string
  time: string
  symbol: string
  action: 'buy' | 'sell'
  quantity: number
  price: number
  total: number
}

interface StrategyConfig {
  maxPosition: number
  takeProfit: number
  stopLoss: number
  maxTradesPerDay: number
  minHoldingMinutes: number
}

interface StrategyStatus {
  isRunning: boolean
  todayTrades: number
  todayPnl: number
}

const STOCK_OPTIONS = [
  { code: '0700', name: '腾讯控股' },
  { code: '9988', name: '阿里巴巴' },
  { code: '3690', name: '美团' },
  { code: '0981', name: '中芯国际' },
  { code: '0388', name: '港交所' },
  { code: '2318', name: '中国平安' },
  { code: '1299', name: '友邦保险' },
  { code: '1810', name: '小米集团' },
]

const QUICK_AMOUNTS = [5000, 10000, 20000, 50000, 100000]

const DEFAULT_CONFIG: StrategyConfig = {
  maxPosition: 0.2,
  takeProfit: 0.015,
  stopLoss: 0.01,
  maxTradesPerDay: 5,
  minHoldingMinutes: 5,
}

export default function TurboTrade() {
  const [activeTab, setActiveTab] = useState('trade')
  const [turboPool, setTurboPool] = useState<Record<string, Turbo[]>>({})
  const [positions, setPositions] = useState<Position[]>([])
  const [balance, setBalance] = useState({ total_cash: '0', available_cash: '0', currency: 'HKD' })
  const [tradeHistory, setTradeHistory] = useState<TradeRecord[]>([])
  const [strategyStatus, setStrategyStatus] = useState<StrategyStatus>({
    isRunning: false,
    todayTrades: 0,
    todayPnl: 0
  })
  const [strategyConfig, setStrategyConfig] = useState<StrategyConfig>(DEFAULT_CONFIG)
  const [isEditingConfig, setIsEditingConfig] = useState(false)
  const [selectedStock, setSelectedStock] = useState('0700')
  const [selectedTurbo, setSelectedTurbo] = useState<Turbo | null>(null)
  const [quantity, setQuantity] = useState(10000)
  const [orderType, setOrderType] = useState<'market' | 'limit'>('market')
  const [limitPrice, setLimitPrice] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{text: string, type: 'success' | 'error' | 'info'} | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const refreshIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const api = {
    get: async (path: string) => {
      const res = await axios.get(`/api/turbo${path}`)
      return res.data
    },
    post: async (path: string, data?: any) => {
      const res = await axios.post(`/api/turbo${path}`, data)
      return res.data
    }
  }

  const loadTurboPool = useCallback(async () => {
    try {
      const res = await api.get('/pool')
      setTurboPool(res.data || {})
    } catch (e) {
      console.error('加载涡轮池失败', e)
    }
  }, [])

  const loadPositions = useCallback(async () => {
    try {
      const res = await api.get('/positions')
      // Map backend fields to frontend interface
      const mappedPositions = (res.data || []).map((p: any) => ({
        symbol: p.symbol,
        quantity: p.quantity || p.available_quantity || 0,
        avgCost: p.avgCost || p.cost_price || 0,
        currentPrice: p.currentPrice || p.cost_price || 0,
        pnl: p.pnl || p.unrealized_pnl || 0,
        pnlPct: p.pnlPct || (p.unrealized_pnl && p.cost_price && p.quantity 
          ? (p.unrealized_pnl / (p.cost_price * p.quantity) * 100) 
          : 0)
      }))
      setPositions(mappedPositions)
    } catch (e) {
      console.error('加载持仓失败', e)
    }
  }, [])

  const loadBalance = useCallback(async () => {
    try {
      const res = await api.get('/balance')
      setBalance(res.data || { total_cash: '0', available_cash: '0', currency: 'HKD' })
    } catch (e) {
      console.error('加载余额失败', e)
    }
  }, [])

  const loadStrategyStatus = useCallback(async () => {
    try {
      const res = await api.get('/status')
      setStrategyStatus(res.data || { isRunning: false, todayTrades: 0, todayPnl: 0 })
    } catch (e) {
      console.error('加载策略状态失败', e)
    }
  }, [])

  const loadConfig = useCallback(async () => {
    try {
      const res = await api.get('/config')
      if (res.data) {
        setStrategyConfig({ ...DEFAULT_CONFIG, ...res.data })
      }
    } catch (e) {
      console.error('加载配置失败', e)
    }
  }, [])

  const refreshAll = useCallback(async () => {
    await Promise.all([
      loadTurboPool(),
      loadPositions(),
      loadBalance(),
      loadStrategyStatus()
    ])
  }, [loadTurboPool, loadPositions, loadBalance, loadStrategyStatus])

  useEffect(() => {
    refreshAll()
    loadConfig()
  }, [refreshAll, loadConfig])

  useEffect(() => {
    if (autoRefresh) {
      refreshIntervalRef.current = setInterval(() => {
        refreshAll()
      }, 5000)
    }
    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current)
      }
    }
  }, [autoRefresh, refreshAll])

  const handleTrade = async (action: 'buy' | 'sell') => {
    if (!selectedTurbo) {
      setMessage({ text: '请先选择涡轮', type: 'error' })
      return
    }
    setLoading(true)
    setMessage(null)
    try {
      const price = orderType === 'limit' && limitPrice ? parseFloat(limitPrice) : 0
      await api.post(`/${action}`, {
        turboCode: selectedTurbo.code,
        quantity,
        price,
        orderType
      })
      setMessage({ 
        text: `${action === 'buy' ? '买入' : '卖出'}成功: ${selectedTurbo.name} ${quantity}股`, 
        type: 'success' 
      })
      const newTrade: TradeRecord = {
        id: Date.now().toString(),
        time: new Date().toLocaleTimeString(),
        symbol: selectedTurbo.code,
        action,
        quantity,
        price: price || 0.25,
        total: quantity * (price || 0.25)
      }
      setTradeHistory(prev => [newTrade, ...prev].slice(0, 50))
      await refreshAll()
    } catch (e: any) {
      setMessage({ 
        text: '交易失败: ' + (e.response?.data?.message || e.message), 
        type: 'error' 
      })
    }
    setLoading(false)
  }

  const handleStartStrategy = async () => {
    setLoading(true)
    try {
      await api.post('/start')
      setMessage({ text: '自动化策略已启动', type: 'success' })
      await loadStrategyStatus()
    } catch (e: any) {
      setMessage({ text: '启动失败: ' + e.message, type: 'error' })
    }
    setLoading(false)
  }

  const handleStopStrategy = async () => {
    setLoading(true)
    try {
      await api.post('/stop')
      setMessage({ text: '自动化策略已停止', type: 'info' })
      await loadStrategyStatus()
    } catch (e: any) {
      setMessage({ text: '停止失败: ' + e.message, type: 'error' })
    }
    setLoading(false)
  }

  const handleQuickClose = async (symbol: string, qty: number) => {
    setLoading(true)
    try {
      await api.post('/sell', { turboCode: symbol, quantity: qty })
      setMessage({ text: `平仓成功: ${symbol}`, type: 'success' })
      await refreshAll()
    } catch (e: any) {
      setMessage({ text: '平仓失败: ' + e.message, type: 'error' })
    }
    setLoading(false)
  }

  const handleCloseAll = async () => {
    if (!confirm('确定要平掉所有持仓吗？')) return
    setLoading(true)
    for (const pos of positions) {
      try {
        await api.post('/sell', { turboCode: pos.symbol, quantity: pos.quantity })
      } catch (e) {
        console.error(`平仓失败: ${pos.symbol}`, e)
      }
    }
    setMessage({ text: '批量平仓完成', type: 'success' })
    await refreshAll()
    setLoading(false)
  }

  const currentTurbos = turboPool[selectedStock] || []
  const formatNumber = (n: number, decimals = 2) => {
    if (isNaN(n)) return '-'
    return n.toLocaleString('zh-CN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* 顶部导航栏 - 移动端优化 */}
      <header className="bg-gray-900 border-b border-gray-800 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 sm:py-3">
          {/* 第一行：标题和主要操作 */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 sm:gap-3">
              <span className="text-xl sm:text-2xl">🚀</span>
              <h1 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-blue-400 to-green-400 bg-clip-text text-transparent">
                涡轮交易
              </h1>
              {strategyStatus.isRunning && (
                <span className="hidden sm:inline px-2 py-0.5 bg-green-500/20 text-green-400 text-xs rounded-full border border-green-500/30 animate-pulse">
                  自动运行中
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 sm:gap-4">
              {/* 移动端简化的账户信息 */}
              <div className="hidden sm:flex items-center gap-4 text-sm">
                <div className="text-right">
                  <span className="text-gray-500">可用资金</span>
                  <div className="font-mono text-green-400">
                    {balance.currency} {formatNumber(parseFloat(balance.available_cash))}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-gray-500">今日盈亏</span>
                  <div className={`font-mono ${strategyStatus.todayPnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {strategyStatus.todayPnl >= 0 ? '+' : ''}{formatNumber(strategyStatus.todayPnl)}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-gray-500">持仓/交易</span>
                  <div className="font-mono text-blue-400">
                    {positions.length} / {strategyStatus.todayTrades}
                  </div>
                </div>
              </div>
              {/* 移动端显示简化的数据 */}
              <div className="flex sm:hidden items-center gap-3 text-xs">
                <div className={`font-mono ${strategyStatus.todayPnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {strategyStatus.todayPnl >= 0 ? '+' : ''}{formatNumber(strategyStatus.todayPnl)}
                </div>
                <div className="font-mono text-blue-400">
                  {positions.length}持仓
                </div>
              </div>
              <button
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`p-2 rounded-lg transition-colors ${autoRefresh ? 'bg-green-600/20 text-green-400' : 'bg-gray-700 text-gray-400'}`}
                title={autoRefresh ? '自动刷新开启' : '自动刷新关闭'}
              >
                {autoRefresh ? '🔄' : '⏸️'}
              </button>
            </div>
          </div>
          
          {/* Tab导航 - 移动端可横向滚动 */}
          <div className="flex gap-1 mt-3 -mb-px overflow-x-auto scrollbar-hide">
            {[
              { key: 'trade', label: '🚀 交易', mobileLabel: '🚀' },
              { key: 'auto', label: '🤖 自动', mobileLabel: '🤖' },
              { key: 'positions', label: '📊 持仓', mobileLabel: '📊' },
              { key: 'history', label: '📜 记录', mobileLabel: '📜' },
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-3 sm:px-4 py-2 text-sm font-medium rounded-t-lg transition-colors whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'bg-gray-800 text-white border-t border-x border-gray-700'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
                }`}
              >
                <span className="sm:hidden">{tab.mobileLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* 消息提示 */}
      {message && (
        <div className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-lg shadow-lg max-w-md ${
          message.type === 'success' ? 'bg-green-600 text-white' :
          message.type === 'error' ? 'bg-red-600 text-white' :
          'bg-blue-600 text-white'
        }`}>
          <div className="flex items-center gap-2">
            <span>{message.type === 'success' ? '✓' : message.type === 'error' ? '✗' : 'ℹ'}</span>
            <span>{message.text}</span>
            <button onClick={() => setMessage(null)} className="ml-2 text-white/70 hover:text-white">×</button>
          </div>
        </div>
      )}

      {/* 主内容区 - 移动端优化 */}
      <main className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-6 pb-24 sm:pb-6">
        {/* 手动交易面板 */}
        {activeTab === 'trade' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
            <div className="lg:col-span-2 space-y-3 sm:space-y-4">
              <section className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4">
                <h3 className="text-sm font-medium text-gray-400 mb-2 sm:mb-3">选择正股</h3>
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                  {STOCK_OPTIONS.map(stock => (
                    <button
                      key={stock.code}
                      onClick={() => {
                        setSelectedStock(stock.code)
                        setSelectedTurbo(null)
                      }}
                      className={`px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-all min-h-[44px] touch-manipulation ${
                        selectedStock === stock.code
                          ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                          : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                      }`}
                    >
                      <span className="text-gray-500 text-xs mr-1">{stock.code}</span>
                      <span className="hidden sm:inline">{stock.name}</span>
                      <span className="sm:hidden">{stock.name.slice(0, 2)}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4">
                <div className="flex items-center justify-between mb-2 sm:mb-3">
                  <h3 className="text-sm font-medium text-gray-400">选择涡轮</h3>
                  <span className="text-xs text-gray-500">
                    {STOCK_OPTIONS.find(s => s.code === selectedStock)?.name}
                  </span>
                </div>
                {currentTurbos.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">暂无涡轮数据</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                    {currentTurbos.map(turbo => (
                      <button
                        key={turbo.code}
                        onClick={() => setSelectedTurbo(turbo)}
                        className={`p-3 sm:p-4 rounded-xl text-left transition-all min-h-[64px] touch-manipulation ${
                          selectedTurbo?.code === turbo.code
                            ? 'bg-gradient-to-br from-blue-900/50 to-green-900/30 border-2 border-blue-500/50 shadow-lg'
                            : 'bg-gray-800/50 border border-gray-700 hover:border-gray-600'
                        }`}
                      >
                        <div className="flex justify-between items-start">
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-white text-sm sm:text-base truncate">{turbo.name}</div>
                            <div className="text-xs sm:text-sm text-gray-500 font-mono">{turbo.code}</div>
                          </div>
                          <div className="text-right ml-2">
                            <div className="text-yellow-400 font-bold text-sm sm:text-base">{turbo.leverage}x</div>
                            <div className="text-xs text-gray-500">杠杆</div>
                          </div>
                        </div>
                        <div className="mt-2 sm:mt-3 flex flex-wrap items-center gap-x-2 sm:gap-x-4 gap-y-1 text-xs text-gray-400">
                          <span>行权价: {turbo.strike}</span>
                          {turbo.issuer && <span className="hidden sm:inline">发行商: {turbo.issuer}</span>}
                          {turbo.expiry && <span className="hidden sm:inline">到期: {turbo.expiry}</span>}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4">
                <h3 className="text-sm font-medium text-gray-400 mb-2 sm:mb-3">交易参数</h3>
                <div className="flex gap-2 mb-3 sm:mb-4">
                  <button
                    onClick={() => setOrderType('market')}
                    className={`flex-1 py-2.5 sm:py-2 rounded-lg text-sm font-medium transition-colors min-h-[44px] touch-manipulation ${
                      orderType === 'market'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                    }`}
                  >
                    市价单
                  </button>
                  <button
                    onClick={() => setOrderType('limit')}
                    className={`flex-1 py-2.5 sm:py-2 rounded-lg text-sm font-medium transition-colors min-h-[44px] touch-manipulation ${
                      orderType === 'limit'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                    }`}
                  >
                    限价单
                  </button>
                </div>
                {orderType === 'limit' && (
                  <div className="mb-3 sm:mb-4">
                    <input
                      type="number"
                      step="0.001"
                      value={limitPrice}
                      onChange={(e) => setLimitPrice(e.target.value)}
                      placeholder="输入限价 (HKD)"
                      className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 sm:py-2 text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none text-base"
                    />
                  </div>
                )}
                <div className="mb-2 sm:mb-3">
                  <div className="flex flex-wrap gap-1.5 sm:gap-2 mb-2">
                    {QUICK_AMOUNTS.map(q => (
                      <button
                        key={q}
                        onClick={() => setQuantity(q)}
                        className={`px-2.5 sm:px-3 py-1.5 sm:py-1.5 rounded-lg text-xs sm:text-sm transition-colors min-h-[36px] touch-manipulation ${
                          quantity === q
                            ? 'bg-green-600 text-white'
                            : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                        }`}
                      >
                        {(q / 10000).toFixed(0)}万
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    value={quantity}
                    onChange={(e) => setQuantity(parseInt(e.target.value) || 0)}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 sm:py-2 text-white focus:border-blue-500 focus:outline-none text-base"
                  />
                </div>
                {selectedTurbo && (
                  <div className="mt-2 sm:mt-3 p-2.5 sm:p-3 bg-gray-800/50 rounded-lg">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-400">预估金额:</span>
                      <span className="font-mono text-white">
                        HKD {formatNumber(quantity * (selectedTurbo.price || 0.25))}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm mt-1">
                      <span className="text-gray-400">名义杠杆:</span>
                      <span className="font-mono text-yellow-400">{selectedTurbo.leverage}x</span>
                    </div>
                  </div>
                )}
              </section>
            </div>

            <div className="hidden lg:block space-y-4">
              {selectedTurbo ? (
                <section className="bg-gradient-to-br from-blue-900/30 to-green-900/20 rounded-xl border border-blue-500/30 p-4">
                  <div className="text-center mb-4">
                    <div className="text-2xl font-bold text-white">{selectedTurbo.name}</div>
                    <div className="text-gray-400 font-mono">{selectedTurbo.code}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="bg-gray-900/50 rounded-lg p-2 text-center">
                      <div className="text-gray-500">杠杆</div>
                      <div className="text-yellow-400 font-bold">{selectedTurbo.leverage}x</div>
                    </div>
                    <div className="bg-gray-900/50 rounded-lg p-2 text-center">
                      <div className="text-gray-500">行权价</div>
                      <div className="text-white font-mono">{selectedTurbo.strike}</div>
                    </div>
                  </div>
                </section>
              ) : (
                <section className="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center">
                  <div className="text-4xl mb-2">📋</div>
                  <div className="text-gray-500">请先选择涡轮</div>
                </section>
              )}

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => handleTrade('buy')}
                  disabled={!selectedTurbo || loading}
                  className="py-4 bg-gradient-to-b from-green-600 to-green-700 hover:from-green-500 hover:to-green-600 disabled:from-gray-700 disabled:to-gray-800 disabled:text-gray-500 rounded-xl text-xl font-bold shadow-lg shadow-green-900/20 transition-all active:scale-95"
                >
                  {loading ? '⟳' : '🚀'} 买入
                </button>
                <button
                  onClick={() => handleTrade('sell')}
                  disabled={!selectedTurbo || loading}
                  className="py-4 bg-gradient-to-b from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 disabled:from-gray-700 disabled:to-gray-800 disabled:text-gray-500 rounded-xl text-xl font-bold shadow-lg shadow-red-900/20 transition-all active:scale-95"
                >
                  {loading ? '⟳' : '📉'} 卖出
                </button>
              </div>

              <section className="bg-gray-900 rounded-xl border border-gray-800 p-4">
                <h4 className="font-medium text-white mb-3 flex items-center gap-2">
                  <span>🛡️</span> 风控参数
                </h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-400">止盈目标</span>
                    <span className="text-green-400 font-mono">+{(strategyConfig.takeProfit * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">止损线</span>
                    <span className="text-red-400 font-mono">-{(strategyConfig.stopLoss * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">最大仓位</span>
                    <span className="text-yellow-400 font-mono">{(strategyConfig.maxPosition * 100).toFixed(0)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">今日剩余</span>
                    <span className="text-blue-400 font-mono">
                      {strategyConfig.maxTradesPerDay - strategyStatus.todayTrades} / {strategyConfig.maxTradesPerDay}
                    </span>
                  </div>
                </div>
              </section>

              <section className="bg-yellow-900/20 rounded-xl border border-yellow-700/30 p-4">
                <h4 className="font-medium text-yellow-400 mb-2 flex items-center gap-2">
                  <span>⚠️</span> 风险提示
                </h4>
                <ul className="space-y-1 text-xs text-yellow-200/70">
                  <li>• 涡轮有时间价值损耗，不适合长期持有</li>
                  <li>• 高杠杆意味着高风险，可能损失全部本金</li>
                  <li>• 临近到期日（30天内）的涡轮风险更高</li>
                  <li>• 建议在港股市场开盘时段交易</li>
                </ul>
              </section>
            </div>

            {/* 移动端底部固定操作栏 */}
            <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-gray-800 p-3 z-40">
              {selectedTurbo ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm px-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-white truncate max-w-[120px]">{selectedTurbo.name}</span>
                      <span className="text-yellow-400 font-bold">{selectedTurbo.leverage}x</span>
                    </div>
                    <span className="text-gray-400 font-mono">{selectedTurbo.code}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => handleTrade('buy')}
                      disabled={loading}
                      className="py-3.5 bg-gradient-to-b from-green-600 to-green-700 hover:from-green-500 hover:to-green-600 disabled:from-gray-700 disabled:to-gray-800 disabled:text-gray-500 rounded-xl text-lg font-bold shadow-lg shadow-green-900/20 transition-all active:scale-95 min-h-[52px] touch-manipulation"
                    >
                      {loading ? '⟳' : '🚀 买入'}
                    </button>
                    <button
                      onClick={() => handleTrade('sell')}
                      disabled={loading}
                      className="py-3.5 bg-gradient-to-b from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 disabled:from-gray-700 disabled:to-gray-800 disabled:text-gray-500 rounded-xl text-lg font-bold shadow-lg shadow-red-900/20 transition-all active:scale-95 min-h-[52px] touch-manipulation"
                    >
                      {loading ? '⟳' : '📉 卖出'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-3 text-gray-500">
                  请选择涡轮后再进行交易
                </div>
              )}
            </div>
          </div>
        )}

        {/* 自动策略面板 */}
        {activeTab === 'auto' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <section className={`rounded-xl border p-6 ${
                strategyStatus.isRunning 
                  ? 'bg-green-900/20 border-green-500/30' 
                  : 'bg-gray-900 border-gray-800'
              }`}>
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-white mb-1">
                      {strategyStatus.isRunning ? '🟢 策略运行中' : '⚪ 策略已停止'}
                    </h2>
                    <p className="text-gray-400">
                      {strategyStatus.isRunning 
                        ? '系统正在自动监控市场并执行交易信号' 
                        : '启动后将自动分析市场并执行交易策略'}
                    </p>
                  </div>
                  <div className="flex gap-3">
                    {!strategyStatus.isRunning ? (
                      <button
                        onClick={handleStartStrategy}
                        disabled={loading}
                        className="px-6 py-3 bg-green-600 hover:bg-green-500 disabled:bg-gray-700 rounded-xl font-bold text-lg shadow-lg shadow-green-900/20 transition-all"
                      >
                        {loading ? '启动中...' : '▶ 启动策略'}
                      </button>
                    ) : (
                      <button
                        onClick={handleStopStrategy}
                        disabled={loading}
                        className="px-6 py-3 bg-red-600 hover:bg-red-500 disabled:bg-gray-700 rounded-xl font-bold text-lg shadow-lg shadow-red-900/20 transition-all"
                      >
                        {loading ? '停止中...' : '⏹ 停止策略'}
                      </button>
                    )}
                  </div>
                </div>

                {strategyStatus.isRunning && (
                  <div className="mt-4 sm:mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4">
                    <div className="bg-gray-900/50 rounded-lg p-2 sm:p-3 text-center">
                      <div className="text-gray-400 text-xs sm:text-sm">监控标的</div>
                      <div className="text-xl sm:text-2xl font-bold text-white">{Object.keys(turboPool).length}</div>
                    </div>
                    <div className="bg-gray-900/50 rounded-lg p-2 sm:p-3 text-center">
                      <div className="text-gray-400 text-xs sm:text-sm">今日交易</div>
                      <div className="text-xl sm:text-2xl font-bold text-blue-400">{strategyStatus.todayTrades}</div>
                    </div>
                    <div className="bg-gray-900/50 rounded-lg p-2 sm:p-3 text-center">
                      <div className="text-gray-400 text-xs sm:text-sm">当前持仓</div>
                      <div className="text-xl sm:text-2xl font-bold text-yellow-400">{positions.length}</div>
                    </div>
                    <div className="bg-gray-900/50 rounded-lg p-2 sm:p-3 text-center">
                      <div className="text-gray-400 text-xs sm:text-sm">今日盈亏</div>
                      <div className={`text-xl sm:text-2xl font-bold ${strategyStatus.todayPnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {strategyStatus.todayPnl >= 0 ? '+' : ''}{formatNumber(strategyStatus.todayPnl)}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              <section className="bg-gray-900 rounded-xl border border-gray-800 p-4 sm:p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base sm:text-lg font-medium text-white">策略配置</h3>
                  <button
                    onClick={() => setIsEditingConfig(!isEditingConfig)}
                    className="text-sm text-blue-400 hover:text-blue-300"
                  >
                    {isEditingConfig ? '取消' : '编辑'}
                  </button>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
                  {[
                    { key: 'takeProfit', label: '止盈比例', suffix: '%', factor: 100 },
                    { key: 'stopLoss', label: '止损比例', suffix: '%', factor: 100 },
                    { key: 'maxPosition', label: '单只最大仓位', suffix: '%', factor: 100 },
                    { key: 'maxTradesPerDay', label: '每日最大交易', suffix: '次', factor: 1 },
                    { key: 'minHoldingMinutes', label: '最小持仓时间', suffix: '分钟', factor: 1 },
                  ].map(field => (
                    <div key={field.key} className="bg-gray-800/50 rounded-lg p-2 sm:p-3">
                      <div className="text-xs sm:text-sm text-gray-400 mb-1">{field.label}</div>
                      {isEditingConfig ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            value={strategyConfig[field.key as keyof StrategyConfig] * field.factor}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value)
                              setStrategyConfig(prev => ({ ...prev, [field.key]: val / field.factor }))
                            }}
                            className="w-16 sm:w-20 bg-gray-700 rounded px-2 py-1 text-white text-sm"
                          />
                          <span className="text-gray-500 text-xs sm:text-sm">{field.suffix}</span>
                        </div>
                      ) : (
                        <div className="text-base sm:text-lg font-mono text-white">
                          {(strategyConfig[field.key as keyof StrategyConfig] * field.factor).toFixed(field.factor === 1 ? 0 : 1)}{field.suffix}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {isEditingConfig && (
                  <button
                    onClick={() => setIsEditingConfig(false)}
                    className="mt-4 w-full py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-medium"
                  >
                    保存配置
                  </button>
                )}
              </section>

              <section className="bg-gray-900 rounded-xl border border-gray-800 p-4 sm:p-6">
                <h3 className="text-base sm:text-lg font-medium text-white mb-3 sm:mb-4">监控标的</h3>
                <div className="flex flex-wrap gap-2">
                  {Object.keys(turboPool).map(code => {
                    const stock = STOCK_OPTIONS.find(s => s.code === code)
                    const count = turboPool[code]?.length || 0
                    return (
                      <div key={code} className="bg-gray-800/50 rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 flex items-center gap-1.5 sm:gap-2">
                        <span className="text-xs text-gray-500">{code}</span>
                        <span className="text-xs sm:text-sm text-white">{stock?.name || code}</span>
                        <span className="text-xs bg-blue-900/50 text-blue-400 px-1 py-0.5 rounded">{count}只</span>
                      </div>
                    )
                  })}
                </div>
              </section>
            </div>

            <div className="space-y-4">
              <section className="bg-gray-900 rounded-xl border border-gray-800 p-4">
                <h3 className="text-sm font-medium text-white mb-3">自动交易说明</h3>
                <ul className="space-y-2 text-sm text-gray-400">
                  <li className="flex items-start gap-2">
                    <span className="text-blue-400">1.</span>
                    <span>系统监控正股价格突破均线时自动生成买入信号</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-blue-400">2.</span>
                    <span>根据预设风控参数自动执行止盈止损</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-blue-400">3.</span>
                    <span>每日交易次数达到上限后自动停止</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-blue-400">4.</span>
                    <span>所有交易记录实时同步到持仓面板</span>
                  </li>
                </ul>
              </section>

              <section className="bg-blue-900/20 rounded-xl border border-blue-700/30 p-4">
                <h4 className="font-medium text-blue-400 mb-2">💡 策略特点</h4>
                <ul className="space-y-1 text-xs text-blue-200/70">
                  <li>• 日内高频交易，追求1-2%日收益</li>
                  <li>• 多标的轮动，分散风险</li>
                  <li>• 严格风控，机器执行</li>
                  <li>• 7×24小时监控</li>
                </ul>
              </section>
            </div>
          </div>
        )}

        {/* 持仓管理面板 */}
        {activeTab === 'positions' && (
          <div className="space-y-3 sm:space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg sm:text-xl font-bold text-white">持仓管理</h2>
              <div className="flex gap-2">
                <button
                  onClick={refreshAll}
                  className="px-3 sm:px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-xs sm:text-sm"
                >
                  🔄 刷新
                </button>
                {positions.length > 0 && (
                  <button
                    onClick={handleCloseAll}
                    disabled={loading}
                    className="px-3 sm:px-4 py-2 bg-red-600 hover:bg-red-500 disabled:bg-gray-600 rounded-lg text-xs sm:text-sm"
                  >
                    ⚠️ <span className="hidden sm:inline">全部平仓</span><span className="sm:hidden">全平</span>
                  </button>
                )}
              </div>
            </div>

            {positions.length === 0 ? (
              <div className="bg-gray-900 rounded-xl border border-gray-800 p-8 sm:p-12 text-center">
                <div className="text-5xl sm:text-6xl mb-4">📊</div>
                <div className="text-lg sm:text-xl text-gray-400 mb-2">暂无持仓</div>
                <div className="text-xs sm:text-sm text-gray-500">开始交易或启动自动策略</div>
              </div>
            ) : (
              <div className="grid gap-3 sm:gap-4">
                {positions.map((pos, idx) => (
                  <div key={idx} className="bg-gray-900 rounded-xl border border-gray-800 p-3 sm:p-4">
                    <div className="flex justify-between items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-base sm:text-lg font-bold text-white truncate">{pos.symbol}</span>
                          <span className="text-xs text-gray-500">{pos.quantity}股 @ {pos.avgCost.toFixed(3)}</span>
                        </div>
                        <div className="text-xs sm:text-sm text-gray-400 mt-1">
                          当前价格: {pos.currentPrice.toFixed(3)}
                        </div>
                      </div>
                      <div className="text-right ml-2">
                        <div className={`text-base sm:text-lg font-bold ${pos.pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                          {pos.pnl >= 0 ? '+' : ''}{formatNumber(pos.pnl)}
                        </div>
                        <div className={`text-xs sm:text-sm ${pos.pnlPct >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                          {pos.pnlPct >= 0 ? '+' : ''}{pos.pnlPct.toFixed(2)}%
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 sm:mt-3 flex gap-2">
                      <button
                        onClick={() => handleQuickClose(pos.symbol, pos.quantity)}
                        disabled={loading}
                        className="flex-1 py-2.5 sm:py-2 bg-red-600/20 hover:bg-red-600/40 text-red-400 rounded-lg text-sm transition-colors min-h-[40px] touch-manipulation"
                      >
                        平仓
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 交易记录面板 */}
        {activeTab === 'history' && (
          <div className="space-y-3 sm:space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg sm:text-xl font-bold text-white">交易记录</h2>
              <span className="text-xs sm:text-sm text-gray-500">最近50条</span>
            </div>

            {tradeHistory.length === 0 ? (
              <div className="bg-gray-900 rounded-xl border border-gray-800 p-8 sm:p-12 text-center">
                <div className="text-5xl sm:text-6xl mb-4">📜</div>
                <div className="text-lg sm:text-xl text-gray-400 mb-2">暂无交易记录</div>
                <div className="text-xs sm:text-sm text-gray-500">您的交易历史将显示在这里</div>
              </div>
            ) : (
              <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-x-auto">
                <table className="w-full min-w-[600px]">
                  <thead className="bg-gray-800/50">
                    <tr>
                      <th className="px-3 sm:px-4 py-2 sm:py-3 text-left text-xs font-medium text-gray-400 uppercase">时间</th>
                      <th className="px-3 sm:px-4 py-2 sm:py-3 text-left text-xs font-medium text-gray-400 uppercase">涡轮</th>
                      <th className="px-3 sm:px-4 py-2 sm:py-3 text-left text-xs font-medium text-gray-400 uppercase">方向</th>
                      <th className="px-3 sm:px-4 py-2 sm:py-3 text-right text-xs font-medium text-gray-400 uppercase">数量</th>
                      <th className="px-3 sm:px-4 py-2 sm:py-3 text-right text-xs font-medium text-gray-400 uppercase">价格</th>
                      <th className="px-3 sm:px-4 py-2 sm:py-3 text-right text-xs font-medium text-gray-400 uppercase">总额</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {tradeHistory.map((trade) => (
                      <tr key={trade.id} className="hover:bg-gray-800/30">
                        <td className="px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm text-gray-400">{trade.time}</td>
                        <td className="px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm text-white font-mono">{trade.symbol}</td>
                        <td className="px-3 sm:px-4 py-2 sm:py-3">
                          <span className={`text-xs sm:text-sm font-medium ${trade.action === 'buy' ? 'text-green-400' : 'text-red-400'}`}>
                            {trade.action === 'buy' ? '买入' : '卖出'}
                          </span>
                        </td>
                        <td className="px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm text-white text-right font-mono">{trade.quantity.toLocaleString()}</td>
                        <td className="px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm text-white text-right font-mono">{trade.price.toFixed(3)}</td>
                        <td className="px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm text-white text-right font-mono">{formatNumber(trade.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

import { useEffect, useState, useCallback } from 'react'
import { BrowserRouter, Routes, Route, NavLink, useLocation } from 'react-router-dom'
import axios from 'axios'

import Briefing from './pages/Briefing'
import StrategyCenter from './pages/StrategyCenter'

// ============ 原有 SimTrading 页面（内联保留） ============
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
  action: string
  strategy: string
  price: number
  quantity: number
  reason: string
  confidence: number
  status: string
  createdAt: string
}

interface ReportData {
  date: string
  time: string
  accounts: {
    market: string
    name: string
    cash: number
    totalAsset: number
    profit: number
    profitPercent: number
    positions: any[]
  }[]
  summary: {
    totalAsset: number
    totalProfit: number
    totalProfitPercent: number
  }
}

const formatMoney = (money: number, currency = '¥') => {
  if (money >= 10000) return currency + (money / 10000).toFixed(2) + '万'
  return currency + money.toFixed(2)
}

const formatPercent = (percent: number) => {
  const sign = percent >= 0 ? '+' : ''
  return sign + percent.toFixed(2) + '%'
}

function SimTrading() {
  const [accounts, setAccounts] = useState<SimAccount[]>([])
  const [positions, setPositions] = useState<SimPosition[]>([])
  const [signals, setSignals] = useState<TradeSignal[]>([])
  const [report, setReport] = useState<ReportData | null>(null)
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'positions' | 'signals'>('positions')
  const [monitoring, setMonitoring] = useState(false)

  const fetchData = useCallback(async () => {
    try {
      const [accountsRes, positionsRes, signalsRes, reportRes] = await Promise.all([
        axios.get('/api/sim/accounts'),
        axios.get('/api/sim/all-positions'),
        axios.get('/api/sim/signals'),
        axios.get('/api/sim/report')
      ])
      setAccounts(accountsRes.data.data || [])
      setPositions(positionsRes.data.data || [])
      setSignals(signalsRes.data.data || [])
      setReport(reportRes.data.data || null)
    } catch (e) {
      console.error('获取数据失败:', e)
    }
  }, [])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 30000)
    return () => clearInterval(interval)
  }, [fetchData])

  const handleInit = async () => {
    setLoading(true)
    await axios.post('/api/sim/init')
    await fetchData()
    setLoading(false)
  }

  const handleGenerateSignals = async () => {
    setLoading(true)
    await axios.post('/api/sim/generate-signals')
    await fetchData()
    setLoading(false)
  }

  const handleExecuteSignals = async () => {
    setLoading(true)
    await axios.post('/api/sim/execute-signals')
    await fetchData()
    setLoading(false)
  }

  const handleToggleMonitor = async () => {
    setLoading(true)
    if (monitoring) {
      await axios.post('/api/sim/monitor/stop')
    } else {
      await axios.post('/api/sim/monitor/start')
    }
    setMonitoring(!monitoring)
    setLoading(false)
  }

  const renderAccountCards = () => {
    if (!report) return null
    return report.accounts.map((acc, idx) => {
      const currency = acc.market === 'CN' ? '¥' : acc.market === 'US' ? '$' : 'HK$'
      const isProfit = acc.profit >= 0
      return (
        <div key={idx} className="bg-slate-800 rounded-lg p-4 border border-slate-700">
          <div className="text-sm text-slate-400 mb-1">
            {acc.market === 'CN' ? '🇨🇳 A股' : acc.market === 'US' ? '🇺🇸 美股' : '🇭🇰 港股'}
          </div>
          <div className="text-2xl font-bold">{formatMoney(acc.totalAsset, currency)}</div>
          <div className={`text-sm ${isProfit ? 'text-green-400' : 'text-red-400'}`}>
            {formatPercent(acc.profitPercent)}
          </div>
        </div>
      )
    })
  }

  const renderPositions = () => {
    if (positions.length === 0) return <div className="text-center text-slate-400 py-8">暂无持仓</div>
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-800">
            <tr>
              <th className="px-3 py-2 text-left">代码</th>
              <th className="px-3 py-2 text-left">名称</th>
              <th className="px-3 py-2 text-right">数量</th>
              <th className="px-3 py-2 text-right">成本</th>
              <th className="px-3 py-2 text-right">现价</th>
              <th className="px-3 py-2 text-right">盈亏</th>
            </tr>
          </thead>
          <tbody>
            {positions.map((pos) => {
              const profit = (pos.currentPrice - pos.avgCost) * pos.quantity
              const profitPercent = ((pos.currentPrice / pos.avgCost) - 1) * 100
              const isProfit = profit >= 0
              return (
                <tr key={pos.id} className="border-t border-slate-700">
                  <td className="px-3 py-2">{pos.stockCode}</td>
                  <td className="px-3 py-2">{pos.stockName}</td>
                  <td className="px-3 py-2 text-right">{pos.quantity}</td>
                  <td className="px-3 py-2 text-right">{pos.avgCost.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right">{pos.currentPrice?.toFixed(2) || '-'}</td>
                  <td className={`px-3 py-2 text-right ${isProfit ? 'text-green-400' : 'text-red-400'}`}>
                    {formatPercent(profitPercent)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  const renderSignals = () => {
    const pendingSignals = signals.filter(s => s.status === 'pending')
    const displaySignals = activeTab === 'signals' ? signals : pendingSignals
    if (displaySignals.length === 0) return <div className="text-center text-slate-400 py-8">暂无信号</div>
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-800">
            <tr>
              <th className="px-3 py-2 text-left">时间</th>
              <th className="px-3 py-2 text-left">操作</th>
              <th className="px-3 py-2 text-left">代码</th>
              <th className="px-3 py-2 text-left">策略</th>
              <th className="px-3 py-2 text-left">原因</th>
              <th className="px-3 py-2 text-left">状态</th>
            </tr>
          </thead>
          <tbody>
            {displaySignals.map((signal) => (
              <tr key={signal.id} className="border-t border-slate-700">
                <td className="px-3 py-2 text-slate-400">
                  {new Date(signal.createdAt).toLocaleTimeString('zh-CN')}
                </td>
                <td className={`px-3 py-2 font-medium ${signal.action === 'BUY' ? 'text-green-400' : 'text-red-400'}`}>
                  {signal.action === 'BUY' ? '买入' : '卖出'}
                </td>
                <td className="px-3 py-2">{signal.stockCode}</td>
                <td className="px-3 py-2">{signal.strategy}</td>
                <td className="px-3 py-2 text-slate-400">{signal.reason}</td>
                <td className="px-3 py-2">
                  <span className={`px-2 py-1 rounded text-xs ${
                    signal.status === 'pending' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-green-500/20 text-green-400'
                  }`}>
                    {signal.status === 'pending' ? '待执行' : '已执行'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {renderAccountCards()}
      </div>
      <div className="flex gap-2 border-b border-slate-700 pb-2">
        <button
          onClick={() => setActiveTab('positions')}
          className={`px-4 py-2 rounded-t ${
            activeTab === 'positions' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          持仓 ({positions.length})
        </button>
        <button
          onClick={() => setActiveTab('signals')}
          className={`px-4 py-2 rounded-t ${
            activeTab === 'signals' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          信号 ({signals.length})
        </button>
      </div>
      <div className="bg-slate-800 rounded-lg p-4">
        {activeTab === 'positions' ? renderPositions() : renderSignals()}
      </div>
      <div className="flex flex-wrap gap-3">
        <button onClick={handleInit} disabled={loading} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded disabled:opacity-50">
          初始化
        </button>
        <button onClick={handleGenerateSignals} disabled={loading} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded disabled:opacity-50">
          生成信号
        </button>
        <button onClick={handleExecuteSignals} disabled={loading} className="px-4 py-2 bg-green-600 hover:bg-green-500 rounded disabled:opacity-50">
          执行信号
        </button>
        <button
          onClick={handleToggleMonitor}
          disabled={loading}
          className={`px-4 py-2 rounded disabled:opacity-50 ${monitoring ? 'bg-red-600 hover:bg-red-500' : 'bg-purple-600 hover:bg-purple-500'}`}
        >
          {monitoring ? '停止监控' : '启动监控'}
        </button>
        <button onClick={fetchData} disabled={loading} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded disabled:opacity-50">
          刷新
        </button>
      </div>
      {loading && <div className="text-center text-slate-400">处理中...</div>}
    </div>
  )
}

// ============ 导航栏组件 ============
function NavBar() {
  const location = useLocation()
  const isActive = (path: string) => location.pathname === path

  return (
    <div className="bg-slate-900 border-b border-slate-700 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-center h-14 gap-1">
          <div className="font-bold text-white text-lg mr-4">📈 股疯</div>
          <nav className="flex gap-1">
            {[
              { path: '/', label: '交易' },
              { path: '/briefing', label: '简报' },
              { path: '/strategies', label: '策略中心' },
            ].map(({ path, label }) => (
              <NavLink
                key={path}
                to={path}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive(path)
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto text-xs text-slate-500">
            {new Date().toLocaleDateString('zh-CN')}
          </div>
        </div>
      </div>
    </div>
  )
}

// ============ 根布局 ============
function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-950">
      <NavBar />
      <main className="max-w-7xl mx-auto px-4 py-6">
        {children}
      </main>
    </div>
  )
}

// ============ App 根 ============
export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<SimTrading />} />
          <Route path="/briefing" element={<Briefing />} />
          <Route path="/strategies" element={<StrategyCenter />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}

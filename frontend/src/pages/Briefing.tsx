import { useEffect, useState, useCallback, useRef } from 'react'
import axios from 'axios'
import * as echarts from 'echarts'

// ============ 类型定义 ============
interface AccountBrief {
  market: string
  name: string
  cash: number
  totalAsset: number
  profit: number
  profitPercent: number
  positions: PositionBrief[]
}

interface PositionBrief {
  code: string
  name: string
  quantity: number
  avgCost: number
  currentPrice: number
  profit: number
  profitPercent: number
  strategy?: string
}

interface SignalBrief {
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
  accounts: AccountBrief[]
  summary: {
    totalAsset: number
    totalProfit: number
    totalProfitPercent: number
  }
}

// ============ 工具函数 ============
const fmtMoney = (n: number, currency = '¥') => {
  if (Math.abs(n) >= 10000) return currency + (n / 10000).toFixed(2) + '万'
  return currency + n.toFixed(2)
}

const fmtPct = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(2) + '%'

const fmtTime = (iso: string) => {
  const d = new Date(iso)
  return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}:${d.getSeconds().toString().padStart(2,'0')}`
}

const marketFlag: Record<string, string> = {
  CN: '🇨🇳 A股', US: '🇺🇸 美股', HK: '🇭🇰 港股'
}

const marketCurrency: Record<string, string> = {
  CN: '¥', US: '$', HK: 'HK$'
}

// 策略颜色
const strategyColor: Record<string, string> = {
  trend_follow: 'bg-blue-600',
  blue_chip_grid: 'bg-purple-600',
  dividend: 'bg-green-600',
  buy_write: 'bg-orange-600',
  covered_call: 'bg-red-600',
}

// 策略中文名
const strategyNameCN: Record<string, string> = {
  trend_follow: '趋势跟踪',
  blue_chip_grid: '蓝筹网格',
  dividend: '股息价值',
  buy_write: '买入卖出',
  covered_call: '备兑看涨',
}

// ============ 主组件 ============
export default function Briefing() {
  const [report, setReport] = useState<ReportData | null>(null)
  const [signals, setSignals] = useState<SignalBrief[]>([])
  const [loading, setLoading] = useState(true)
  const [lastUpdate, setLastUpdate] = useState('')
  const [activeAccount, setActiveAccount] = useState<string>('all')

  const chartRef = useRef<HTMLDivElement>(null)
  const chartInst = useRef<echarts.ECharts | null>(null)

  const fetchData = useCallback(async () => {
    try {
      const [reportRes, signalsRes] = await Promise.all([
        axios.get('/api/sim/report'),
        axios.get('/api/sim/signals')
      ])
      if (reportRes.data?.success) {
        setReport(reportRes.data.data)
        setLastUpdate(new Date().toLocaleTimeString('zh-CN'))
      }
      if (signalsRes.data?.success) {
        setSignals(signalsRes.data.data || [])
      }
    } catch (e) {
      console.error('获取数据失败', e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
    const t = setInterval(fetchData, 30000)
    return () => clearInterval(t)
  }, [fetchData])

  // 资产分布饼图
  useEffect(() => {
    if (!report || !chartRef.current) return
    if (chartInst.current) chartInst.current.dispose()
    chartInst.current = echarts.init(chartRef.current)

    const accounts = report.accounts.map(a => ({
      name: marketFlag[a.market] || a.market,
      value: a.totalAsset
    }))

    const colors = ['#3b82f6', '#a855f7', '#f97316']
    chartInst.current.setOption({
      tooltip: {
        trigger: 'item',
        backgroundColor: '#1f2937',
        borderColor: '#374151',
        textStyle: { color: '#fff' },
        formatter: (p: any) => `${p.name} ${fmtMoney(p.value, marketCurrency[report.accounts[p.dataIndex]?.market] || '¥')}`
      },
      legend: { bottom: 0, textStyle: { color: '#9ca3af' } },
      series: [{
        type: 'pie',
        radius: ['45%', '70%'],
        center: ['50%', '45%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 6, borderColor: '#1f2937', borderWidth: 2 },
        label: { show: false },
        emphasis: {
          label: { show: true, fontSize: 14, fontWeight: 'bold', color: '#fff' }
        },
        data: accounts,
        color: colors
      }]
    })
  }, [report])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400">加载中...</div>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400">暂无数据</div>
      </div>
    )
  }

  const { summary, accounts } = report
  const displayAccounts = activeAccount === 'all' ? accounts : accounts.filter(a => a.market === activeAccount)
  const pendingSignals = signals.filter(s => s.status === 'pending')
  const executedSignals = signals.filter(s => s.status === 'executed')

  return (
    <div className="space-y-6">

      {/* ===== 顶部概览 ===== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 总资产 */}
        <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-xl p-5 border border-slate-700">
          <div className="text-slate-400 text-xs mb-1">总资产</div>
          <div className="text-2xl font-bold text-white">{fmtMoney(summary.totalAsset)}</div>
          <div className="text-xs text-slate-500 mt-1">最后更新 {lastUpdate}</div>
        </div>

        {/* 总盈亏 */}
        <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-xl p-5 border border-slate-700">
          <div className="text-slate-400 text-xs mb-1">总盈亏</div>
          <div className={`text-2xl font-bold ${summary.totalProfit >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {summary.totalProfit >= 0 ? '+' : ''}{fmtMoney(summary.totalProfit)}
          </div>
          <div className={`text-xs ${summary.totalProfitPercent >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {fmtPct(summary.totalProfitPercent)}
          </div>
        </div>

        {/* A股 */}
        {accounts.find(a => a.market === 'CN') && (
          <div className="bg-gradient-to-br from-red-900/40 to-slate-800 rounded-xl p-5 border border-red-900/50">
            <div className="text-slate-400 text-xs mb-1">{marketFlag.CN}</div>
            <div className="text-2xl font-bold text-white">{fmtMoney(accounts.find(a=>a.market==='CN')!.totalAsset)}</div>
            <div className={`text-xs ${(accounts.find(a=>a.market==='CN')!.profitPercent) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {fmtPct(accounts.find(a=>a.market==='CN')!.profitPercent)}
            </div>
          </div>
        )}

        {/* 美股 */}
        {accounts.find(a => a.market === 'US') && (
          <div className="bg-gradient-to-br from-blue-900/40 to-slate-800 rounded-xl p-5 border border-blue-900/50">
            <div className="text-slate-400 text-xs mb-1">{marketFlag.US}</div>
            <div className="text-2xl font-bold text-white">{fmtMoney(accounts.find(a=>a.market==='US')!.totalAsset, '$')}</div>
            <div className={`text-xs ${(accounts.find(a=>a.market==='US')!.profitPercent) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {fmtPct(accounts.find(a=>a.market==='US')!.profitPercent)}
            </div>
          </div>
        )}

        {/* 港股 */}
        {accounts.find(a => a.market === 'HK') && (
          <div className="bg-gradient-to-br from-orange-900/40 to-slate-800 rounded-xl p-5 border border-orange-900/50">
            <div className="text-slate-400 text-xs mb-1">{marketFlag.HK}</div>
            <div className="text-2xl font-bold text-white">{fmtMoney(accounts.find(a=>a.market==='HK')!.totalAsset, 'HK$')}</div>
            <div className={`text-xs ${(accounts.find(a=>a.market==='HK')!.profitPercent) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {fmtPct(accounts.find(a=>a.market==='HK')!.profitPercent)}
            </div>
          </div>
        )}
      </div>

      {/* ===== 资产分布 + 账户筛选 ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 饼图 */}
        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
          <h3 className="text-sm font-semibold text-slate-300 mb-3">资产分布</h3>
          <div ref={chartRef} style={{ width: '100%', height: 200 }} />
        </div>

        {/* 账户快速浏览 */}
        <div className="lg:col-span-2 bg-slate-800 rounded-xl p-4 border border-slate-700">
          <h3 className="text-sm font-semibold text-slate-300 mb-3">账户概览</h3>
          {/* 筛选标签 */}
          <div className="flex gap-2 mb-3">
            <button
              onClick={() => setActiveAccount('all')}
              className={`px-3 py-1 rounded-full text-xs ${activeAccount==='all'?'bg-blue-600 text-white':'bg-slate-700 text-slate-400 hover:text-white'}`}
            >全部</button>
            {accounts.map(a => (
              <button
                key={a.market}
                onClick={() => setActiveAccount(a.market)}
                className={`px-3 py-1 rounded-full text-xs ${activeAccount===a.market?'bg-blue-600 text-white':'bg-slate-700 text-slate-400 hover:text-white'}`}
              >
                {marketFlag[a.market]}
              </button>
            ))}
          </div>
          {/* 账户卡片 */}
          <div className="space-y-2">
            {displayAccounts.map(acc => {
              const c = marketCurrency[acc.market] || '¥'
              const isP = acc.profit >= 0
              return (
                <div key={acc.market} className="flex items-center justify-between bg-slate-700/50 rounded-lg px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    <span className={`w-2 h-2 rounded-full ${isP ? 'bg-green-500' : 'bg-red-500'}`} />
                    <div>
                      <div className="text-sm font-medium text-white">{acc.name}</div>
                      <div className="text-xs text-slate-400">持仓{acc.positions.length}只 · 现金{c}{acc.cash.toFixed(0)}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-white">{c}{acc.totalAsset.toFixed(0)}</div>
                    <div className={`text-xs ${isP ? 'text-green-400' : 'text-red-400'}`}>{fmtPct(acc.profitPercent)}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* ===== 持仓明细 ===== */}
      <div className="bg-slate-800 rounded-xl border border-slate-700">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
          <h3 className="text-base font-semibold text-white">📊 持仓明细</h3>
          <div className="text-xs text-slate-400">
            {accounts.reduce((sum, a) => sum + a.positions.length, 0)} 只持仓
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-400 border-b border-slate-700">
                <th className="px-4 py-3 text-left text-xs">市场</th>
                <th className="px-4 py-3 text-left text-xs">股票</th>
                <th className="px-4 py-3 text-right text-xs">持仓</th>
                <th className="px-4 py-3 text-right text-xs">成本</th>
                <th className="px-4 py-3 text-right text-xs">现价</th>
                <th className="px-4 py-3 text-right text-xs">盈亏额</th>
                <th className="px-4 py-3 text-right text-xs">盈亏%</th>
                <th className="px-4 py-3 text-left text-xs">策略</th>
              </tr>
            </thead>
            <tbody>
              {accounts.flatMap(acc =>
                acc.positions.map((pos, i) => {
                  const isP = pos.profit >= 0
                  const m = marketCurrency[acc.market] || '¥'
                  const stratColor = strategyColor[pos.strategy || ''] || 'bg-slate-600'
                  const stratName = strategyNameCN[pos.strategy || ''] || pos.strategy || ''
                  return (
                    <tr key={`${acc.market}-${i}`} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition">
                      <td className="px-4 py-2.5">
                        <span className="text-xs">{marketFlag[acc.market] || acc.market}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-white">{pos.name}</div>
                        <div className="text-xs text-slate-400 font-mono">{pos.code}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-300">{pos.quantity}</td>
                      <td className="px-4 py-2.5 text-right text-slate-300">{m}{pos.avgCost.toFixed(2)}</td>
                      <td className="px-4 py-2.5 text-right text-slate-300">{m}{pos.currentPrice.toFixed(2)}</td>
                      <td className={`px-4 py-2.5 text-right font-medium ${isP ? 'text-green-400' : 'text-red-400'}`}>
                        {isP ? '+' : ''}{m}{pos.profit.toFixed(0)}
                      </td>
                      <td className={`px-4 py-2.5 text-right font-medium ${isP ? 'text-green-400' : 'text-red-400'}`}>
                        {fmtPct(pos.profitPercent)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded text-xs text-white ${stratColor}`}>
                          {stratName}
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===== 信号区 ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 待执行信号 */}
        <div className="bg-slate-800 rounded-xl border border-slate-700">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
            <h3 className="text-base font-semibold text-white">⏳ 待执行信号</h3>
            <span className="bg-yellow-500/20 text-yellow-400 px-2 py-0.5 rounded text-xs">{pendingSignals.length}个</span>
          </div>
          <div className="p-4 space-y-2 max-h-80 overflow-y-auto">
            {pendingSignals.length === 0 ? (
              <div className="text-center text-slate-500 py-6">暂无待执行信号</div>
            ) : (
              pendingSignals.map(sig => (
                <div key={sig.stockCode + sig.strategy} className="bg-slate-700/50 rounded-lg px-4 py-3">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-white text-sm">{sig.stockName}</span>
                      <span className="font-mono text-slate-400 text-xs">{sig.stockCode}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-xs text-white ${sig.action === 'BUY' ? 'bg-green-600' : 'bg-red-600'}`}>
                      {sig.action === 'BUY' ? '买入' : '卖出'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className={`px-2 py-0.5 rounded ${strategyColor[sig.strategy] || 'bg-slate-600'}`}>
                      {strategyNameCN[sig.strategy] || sig.strategy}
                    </span>
                    <span>@{sig.price.toFixed(2)} × {sig.quantity}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">{sig.reason}</div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 今日执行记录 */}
        <div className="bg-slate-800 rounded-xl border border-slate-700">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
            <h3 className="text-base font-semibold text-white">✅ 今日执行记录</h3>
            <span className="bg-green-500/20 text-green-400 px-2 py-0.5 rounded text-xs">{executedSignals.length}个</span>
          </div>
          <div className="p-4 space-y-2 max-h-80 overflow-y-auto">
            {executedSignals.length === 0 ? (
              <div className="text-center text-slate-500 py-6">暂无执行记录</div>
            ) : (
              executedSignals.slice(-20).reverse().map(sig => (
                <div key={sig.stockCode + sig.createdAt} className="bg-slate-700/50 rounded-lg px-4 py-3">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-white text-sm">{sig.stockName}</span>
                      <span className="font-mono text-slate-400 text-xs">{sig.stockCode}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-xs text-white ${sig.action === 'BUY' ? 'bg-green-600' : 'bg-red-600'}`}>
                      {sig.action === 'BUY' ? '买入' : '卖出'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className={`px-2 py-0.5 rounded ${strategyColor[sig.strategy] || 'bg-slate-600'}`}>
                      {strategyNameCN[sig.strategy] || sig.strategy}
                    </span>
                    <span className="text-slate-500">{fmtTime(sig.createdAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ===== 操作按钮 ===== */}
      <div className="flex flex-wrap gap-3 justify-center">
        <button onClick={fetchData} className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm transition">
          🔄 刷新
        </button>
      </div>

    </div>
  )
}

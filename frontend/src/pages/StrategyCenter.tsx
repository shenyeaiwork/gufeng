import { useEffect, useState, useCallback, useRef } from 'react'
import axios from 'axios'
import * as echarts from 'echarts'

// ============ 类型定义 ============
interface StrategySignal {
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
  executedAt?: string
  createdAt: string
}

interface StrategyConfig {
  name: string
  enabled: boolean
  params: Record<string, number | string>
  risk: {
    max_position: number
    stop_loss: number
    take_profit: number
  }
  description?: string
}

// 策略信息
const STRATEGY_META: Record<string, {
  nameCN: string
  color: string
  bgColor: string
  style: '进攻' | '防御' | '增强'
  desc: string
  indicators: string
}> = {
  trend_follow: {
    nameCN: '趋势跟踪',
    color: 'text-blue-400',
    bgColor: 'bg-blue-600',
    style: '进攻',
    desc: '追涨杀跌，跟踪短期趋势，适合趋势明显的市场',
    indicators: 'MA、EMA、动量指标'
  },
  blue_chip_grid: {
    nameCN: '蓝筹网格',
    color: 'text-purple-400',
    bgColor: 'bg-purple-600',
    style: '攻守兼备',
    desc: '大盘蓝筹高抛低吸网格交易，适合震荡市',
    indicators: '布林带、ATR、网格策略'
  },
  dividend: {
    nameCN: '股息价值',
    color: 'text-green-400',
    bgColor: 'bg-green-600',
    style: '防御',
    desc: '高股息防御性股票，稳健收息，适合弱市',
    indicators: '股息率、PE、PB'
  },
  buy_write: {
    nameCN: '买入卖出',
    color: 'text-orange-400',
    bgColor: 'bg-orange-600',
    style: '增强',
    desc: '持有正股+卖出Covered Call赚权利金，增强收益',
    indicators: 'IV、Delta、Covered Call'
  },
  covered_call: {
    nameCN: '备兑看涨',
    color: 'text-red-400',
    bgColor: 'bg-red-600',
    style: '增强',
    desc: '持有正股备兑，股价横盘时赚权利金',
    indicators: 'IV、Theta、备兑策略'
  }
}

// 格式化
const fmtPct = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(2) + '%'
const fmtTime = (iso: string) => {
  const d = new Date(iso)
  return `${d.getMonth()+1}/${d.getDate()} ${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`
}

// ============ 主组件 ============
export default function StrategyCenter() {
  const [signals, setSignals] = useState<StrategySignal[]>([])
  const [strategyData, setStrategyData] = useState<Record<string, StrategyConfig> | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeStrategy, setActiveStrategy] = useState<string | null>(null)
  const [tab, setTab] = useState<'overview' | 'signals' | 'stocks'>('overview')

  const radarRef = useRef<HTMLDivElement>(null)
  const radarInst = useRef<echarts.ECharts | null>(null)

  const fetchData = useCallback(async () => {
    try {
      const [signalsRes, strategyRes] = await Promise.all([
        axios.get('/api/sim/signals'),
        axios.get('/api/new-strategy/strategy/configs').catch(() => ({ data: { status: 'fail' } }))
      ])
      if (signalsRes.data?.success) {
        setSignals(signalsRes.data.data || [])
      }
      if (strategyRes.data?.status === 'success' && strategyRes.data?.data) {
        setStrategyData(strategyRes.data.data)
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

  // 按策略统计信号
  const strategyStats = Object.keys(STRATEGY_META).map(key => {
    const meta = STRATEGY_META[key]
    const sigs = signals.filter(s => s.strategy === key)
    const executed = sigs.filter(s => s.status === 'executed')
    const pending = sigs.filter(s => s.status === 'pending')
    return {
      key,
      ...meta,
      totalSignals: sigs.length,
      executedCount: executed.length,
      pendingCount: pending.length,
      signals: sigs
    }
  })

  // 计算策略分布（从持仓推断）
  const totalPositions = signals.filter(s => s.status === 'executed').length
  const strategyDistribution = strategyStats.map(s => ({
    key: s.key,
    nameCN: s.nameCN,
    color: s.color.replace('text-', ''),
    count: s.executedCount,
    pct: totalPositions > 0 ? (s.executedCount / totalPositions * 100) : 0
  }))

  // 雷达图 - 策略特征对比
  useEffect(() => {
    if (!radarRef.current || tab !== 'overview') return
    if (radarInst.current) radarInst.current.dispose()
    radarInst.current = echarts.init(radarRef.current)

    const indicatorData = [
      { name: '进攻性', max: 100 },
      { name: '防御性', max: 100 },
      { name: '收益增强', max: 100 },
      { name: '风险控制', max: 100 },
      { name: '操作复杂度', max: 100 }
    ]

    const seriesData = strategyStats
      .filter(s => s.totalSignals > 0 || s.enabled)
      .map(s => {
        const styleMap: Record<string, number[]> = {
          trend_follow: [90, 30, 40, 50, 40],
          blue_chip_grid: [50, 60, 70, 80, 60],
          dividend: [20, 90, 50, 85, 30],
          buy_write: [60, 50, 95, 70, 55],
          covered_call: [50, 55, 90, 75, 50]
        }
        return {
          value: styleMap[s.key] || [50, 50, 50, 50, 50],
          name: s.nameCN,
          lineStyle: { color: s.color.replace('text-', '') }
        }
      })

    radarInst.current.setOption({
      tooltip: { trigger: 'item', backgroundColor: '#1f2937', borderColor: '#374151', textStyle: { color: '#fff' } },
      legend: { bottom: 0, textStyle: { color: '#9ca3af' }, data: seriesData.map(s => s.name) },
      radar: {
        indicator: indicatorData,
        axisName: { color: '#9ca3af', fontSize: 11 },
        splitArea: { areaStyle: { color: ['#1f2937', '#252d3d'] } },
        axisLine: { lineStyle: { color: '#374151' } },
        splitLine: { lineStyle: { color: '#374151' } }
      },
      series: [{
        type: 'radar',
        data: seriesData,
        areaStyle: { opacity: 0.15 },
        lineStyle: { width: 2 }
      }]
    })
  }, [signals, strategyData, tab])

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-slate-400">加载中...</div>
  }

  return (
    <div className="space-y-6">

      {/* ===== 顶部：策略卡片概览 ===== */}
      <div>
        <h2 className="text-lg font-bold text-white mb-4">🎯 策略集群</h2>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {strategyStats.map(s => {
            const isActive = activeStrategy === s.key
            return (
              <div
                key={s.key}
                onClick={() => setActiveStrategy(isActive ? null : s.key)}
                className={`cursor-pointer rounded-xl p-4 border transition-all ${
                  isActive
                    ? 'bg-slate-700 border-' + s.color.replace('text-', 'border-') + ' ring-1 ring-offset-0'
                    : 'bg-slate-800 border-slate-700 hover:border-slate-600 hover:bg-slate-750'
                }`}
                style={isActive ? { borderColor: `var(--tw-${s.color.replace('text-','')})` } as any : {}}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`px-2 py-0.5 rounded text-xs text-white ${s.bgColor}`}>{s.style}</span>
                  <div className={`w-2 h-2 rounded-full ${s.totalSignals > 0 ? 'bg-green-500' : 'bg-slate-500'}`} />
                </div>
                <div className={`font-bold ${s.color} mb-1`}>{s.nameCN}</div>
                <div className="text-xs text-slate-400">
                  已执行 <span className="text-white font-medium">{s.executedCount}</span>
                  {s.pendingCount > 0 && <span className="text-yellow-400"> · 待{s.pendingCount}</span>}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* ===== Tab 切换 ===== */}
      <div className="flex gap-2 border-b border-slate-700">
        {(['overview', 'signals', 'stocks'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm font-medium rounded-t border-b-2 transition-colors ${
              tab === t
                ? 'border-blue-500 text-blue-400 bg-slate-800'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            {t === 'overview' ? '📊 总览' : t === 'signals' ? '📡 信号' : '📈 持仓'}
          </button>
        ))}
      </div>

      {/* ===== 总览视图 ===== */}
      {tab === 'overview' && (
        <div className="space-y-4">

          {/* 雷达图 + 策略分布 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 策略特征雷达图 */}
            <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">策略特征雷达</h3>
              <div ref={radarRef} style={{ width: '100%', height: 280 }} />
            </div>

            {/* 策略分布 */}
            <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">持仓分布</h3>
              <div className="space-y-3">
                {strategyDistribution.filter(s => s.count > 0).map(s => {
                  const colorMap: Record<string, string> = {
                    'blue-400': '#60a5fa', 'purple-400': '#c084fc', 'green-400': '#4ade80',
                    'orange-400': '#fb923c', 'red-400': '#f87171'
                  }
                  return (
                    <div key={s.key}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="text-slate-300">{s.nameCN}</span>
                        <span className="text-slate-400">{s.count}只 · {s.pct.toFixed(1)}%</span>
                      </div>
                      <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${s.pct}%`, backgroundColor: colorMap[s.color] || '#60a5fa' }}
                        />
                      </div>
                    </div>
                  )
                })}
                {totalPositions === 0 && (
                  <div className="text-center text-slate-500 py-8">暂无持仓数据</div>
                )}
              </div>
            </div>
          </div>

          {/* 策略详情列表 */}
          <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-700">
              <h3 className="text-base font-semibold text-white">策略详情</h3>
            </div>
            <div className="divide-y divide-slate-700/50">
              {strategyStats.map(s => (
                <div key={s.key} className="px-5 py-4 hover:bg-slate-700/30 transition">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 mb-2">
                      <span className={`px-2 py-0.5 rounded text-xs text-white ${s.bgColor}`}>{s.style}</span>
                      <span className="font-bold text-white">{s.nameCN}</span>
                      <span className="text-xs text-slate-500 font-mono">{s.key}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-green-400">已执行 {s.executedCount}</span>
                      {s.pendingCount > 0 && <span className="text-yellow-400">待执行 {s.pendingCount}</span>}
                    </div>
                  </div>
                  <p className="text-sm text-slate-400 mb-2">{s.desc}</p>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>核心指标:</span>
                    {s.indicators.split('、').map(ind => (
                      <span key={ind} className="bg-slate-700 px-2 py-0.5 rounded">{ind}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===== 信号视图 ===== */}
      {tab === 'signals' && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">📡 策略信号</h3>
            <div className="text-xs text-slate-400">{signals.length} 条信号</div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700 text-xs">
                  <th className="px-4 py-3 text-left">策略</th>
                  <th className="px-4 py-3 text-left">标的</th>
                  <th className="px-4 py-3 text-center">操作</th>
                  <th className="px-4 py-3 text-right">价格</th>
                  <th className="px-4 py-3 text-right">数量</th>
                  <th className="px-4 py-3 text-left">原因</th>
                  <th className="px-4 py-3 text-center">状态</th>
                  <th className="px-4 py-3 text-left">时间</th>
                </tr>
              </thead>
              <tbody>
                {signals.map((sig, i) => {
                  const meta = STRATEGY_META[sig.strategy]
                  return (
                    <tr key={i} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition">
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded text-xs text-white ${meta?.bgColor || 'bg-slate-600'}`}>
                          {meta?.nameCN || sig.strategy}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-white">{sig.stockName}</div>
                        <div className="text-xs text-slate-400 font-mono">{sig.stockCode}</div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded text-xs ${sig.action === 'BUY' ? 'bg-green-600/30 text-green-400' : 'bg-red-600/30 text-red-400'}`}>
                          {sig.action === 'BUY' ? '买入' : '卖出'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">${sig.price.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right text-slate-300">{sig.quantity}</td>
                      <td className="px-4 py-3 text-xs text-slate-400 max-w-[200px] truncate">{sig.reason}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded text-xs ${
                          sig.status === 'executed' ? 'bg-green-600/30 text-green-400' : 'bg-yellow-600/30 text-yellow-400'
                        }`}>
                          {sig.status === 'executed' ? '已执行' : '待执行'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{fmtTime(sig.createdAt)}</td>
                    </tr>
                  )
                })}
                {signals.length === 0 && (
                  <tr>
                    <td colSpan={8} className="text-center text-slate-500 py-8">暂无信号</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===== 持仓视图（按策略分组）===== */}
      {tab === 'stocks' && (
        <div className="space-y-4">
          {strategyStats.filter(s => s.executedCount > 0).map(s => {
            const stocks = s.signals.filter(sig => sig.status === 'executed')
            return (
              <div key={s.key} className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
                <div className={`px-5 py-3 flex items-center justify-between border-b border-slate-700 ${s.bgColor.replace('bg-', 'bg-opacity-10 border-')}`}
                  style={{ borderColor: s.bgColor.replace('bg-', '') + '30' } as any}
                >
                  <div className="flex items-center gap-2">
                    <span className={`font-bold ${s.color}`}>{s.nameCN}</span>
                    <span className="text-xs text-slate-400">{s.desc}</span>
                  </div>
                  <span className="text-xs text-slate-400">{stocks.length} 只持仓</span>
                </div>
                <div className="p-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {stocks.map((sig, i) => (
                    <div key={i} className="bg-slate-700/50 rounded-lg px-3 py-2.5">
                      <div className="font-medium text-white text-sm">{sig.stockName}</div>
                      <div className="font-mono text-slate-400 text-xs mb-1">{sig.stockCode}</div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">${sig.price.toFixed(2)}</span>
                        <span className={sig.action === 'BUY' ? 'text-green-400' : 'text-red-400'}>
                          {sig.action === 'BUY' ? '买入' : '卖出'} ×{sig.quantity}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
          {totalPositions === 0 && (
            <div className="text-center text-slate-500 py-12">暂无持仓数据</div>
          )}
        </div>
      )}

      {/* 刷新 */}
      <div className="flex justify-center">
        <button onClick={fetchData} className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm transition">
          🔄 刷新
        </button>
      </div>

    </div>
  )
}

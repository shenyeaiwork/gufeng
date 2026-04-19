import { useState, useEffect } from 'react'

interface BacktestResult {
  id: string
  strategyName: string
  totalReturn: number
  annualReturn: number
  maxDrawdown: number
  sharpeRatio: number
  tradeCount: number
  winRate: number | null
  netReturn: number
}

export default function Backtest() {
  const [results, setResults] = useState<BacktestResult[]>([])
  const [loading, setLoading] = useState(true)
  const [sortBy, setSortBy] = useState<'sharpeRatio' | 'totalReturn'>('sharpeRatio')

  useEffect(() => {
    fetchResults()
  }, [])

  const fetchResults = async () => {
    try {
      const res = await fetch('/api/backtest/results')
      const data = await res.json()
      if (data.success) {
        setResults(data.data)
      } else {
        // 模拟数据
        setResults([
          { id: '1', strategyName: '趋势跟踪策略', totalReturn: 45.2, annualReturn: 22.6, maxDrawdown: 15.3, sharpeRatio: 2.8, tradeCount: 48, winRate: 62.5, netReturn: 42.1 },
          { id: '2', strategyName: '均值回归策略', totalReturn: 28.5, annualReturn: 14.2, maxDrawdown: 12.8, sharpeRatio: 2.1, tradeCount: 85, winRate: 58.2, netReturn: 25.3 },
          { id: '3', strategyName: '突破策略', totalReturn: -8.3, annualReturn: -4.1, maxDrawdown: 25.6, sharpeRatio: 0.5, tradeCount: 32, winRate: 45.0, netReturn: -12.5 },
          { id: '4', strategyName: '动量策略', totalReturn: 35.8, annualReturn: 17.9, maxDrawdown: 18.2, sharpeRatio: 1.9, tradeCount: 56, winRate: 55.4, netReturn: 32.2 },
        ])
      }
    } catch (error) {
      // 模拟数据
      setResults([
        { id: '1', strategyName: '趋势跟踪策略', totalReturn: 45.2, annualReturn: 22.6, maxDrawdown: 15.3, sharpeRatio: 2.8, tradeCount: 48, winRate: 62.5, netReturn: 42.1 },
        { id: '2', strategyName: '均值回归策略', totalReturn: 28.5, annualReturn: 14.2, maxDrawdown: 12.8, sharpeRatio: 2.1, tradeCount: 85, winRate: 58.2, netReturn: 25.3 },
        { id: '3', strategyName: '突破策略', totalReturn: -8.3, annualReturn: -4.1, maxDrawdown: 25.6, sharpeRatio: 0.5, tradeCount: 32, winRate: 45.0, netReturn: -12.5 },
        { id: '4', strategyName: '动量策略', totalReturn: 35.8, annualReturn: 17.9, maxDrawdown: 18.2, sharpeRatio: 1.9, tradeCount: 56, winRate: 55.4, netReturn: 32.2 },
      ])
    } finally {
      setLoading(false)
    }
  }

  const sortedResults = [...results].sort((a, b) => {
    return sortBy === 'sharpeRatio' ? b.sharpeRatio - a.sharpeRatio : b.totalReturn - a.totalReturn
  })

  const formatPercent = (value: number) => {
    const color = value >= 0 ? 'text-green-400' : 'text-red-400'
    return <span className={color}>{value >= 0 ? '+' : ''}{value.toFixed(2)}%</span>
  }

  const getGrade = (result: BacktestResult) => {
    if (result.sharpeRatio >= 2.5 && result.totalReturn > 20) return { grade: 'A', color: 'bg-green-500' }
    if (result.sharpeRatio >= 1.5 && result.totalReturn > 0) return { grade: 'B', color: 'bg-blue-500' }
    if (result.sharpeRatio >= 1 && result.totalReturn > -10) return { grade: 'C', color: 'bg-yellow-500' }
    return { grade: 'D', color: 'bg-red-500' }
  }

  if (loading) {
    return <div className="flex justify-center items-center h-64">加载中...</div>
  }

  return (
    <div className="space-y-4">
      {/* 排序 */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">📊 策略回测</h2>
        <div className="flex gap-2">
          <button
            onClick={() => setSortBy('sharpeRatio')}
            className={`px-3 py-1.5 rounded text-sm ${sortBy === 'sharpeRatio' ? 'bg-blue-600' : 'bg-gray-800'}`}
          >
            夏普比率
          </button>
          <button
            onClick={() => setSortBy('totalReturn')}
            className={`px-3 py-1.5 rounded text-sm ${sortBy === 'totalReturn' ? 'bg-blue-600' : 'bg-gray-800'}`}
          >
            收益率
          </button>
        </div>
      </div>

      {/* 统计概览 */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm">策略数</div>
          <div className="text-2xl font-bold">{results.length}</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm">盈利策略</div>
          <div className="text-2xl font-bold text-green-400">{results.filter(r => r.totalReturn > 0).length}</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm">最高收益</div>
          <div className="text-2xl font-bold text-green-400">+{Math.max(...results.map(r => r.totalReturn)).toFixed(1)}%</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm">最高夏普</div>
          <div className="text-2xl font-bold text-green-400">{Math.max(...results.map(r => r.sharpeRatio)).toFixed(2)}</div>
        </div>
      </div>

      {/* 策略卡片列表 */}
      <div className="grid gap-4">
        {sortedResults.map((result) => {
          const { grade, color } = getGrade(result)
          
          return (
            <div key={result.id} className="bg-gray-800 rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className={`${color} w-8 h-8 rounded-full flex items-center justify-center text-white font-bold`}>
                    {grade}
                  </div>
                  <div>
                    <h3 className="font-semibold">{result.strategyName}</h3>
                    <div className="text-xs text-gray-500">{result.tradeCount}次交易 · 胜率{result.winRate?.toFixed(1)}%</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold">{formatPercent(result.totalReturn)}</div>
                  <div className="text-xs text-gray-500">扣费后: {formatPercent(result.netReturn)}</div>
                </div>
              </div>
              
              <div className="grid grid-cols-4 gap-4">
                <div className="bg-gray-700/50 rounded p-2 text-center">
                  <div className="text-gray-400 text-xs">年化收益</div>
                  <div className="font-semibold">{formatPercent(result.annualReturn)}</div>
                </div>
                <div className="bg-gray-700/50 rounded p-2 text-center">
                  <div className="text-gray-400 text-xs">夏普比率</div>
                  <div className={`font-semibold ${result.sharpeRatio >= 2 ? 'text-green-400' : result.sharpeRatio >= 1 ? 'text-yellow-400' : 'text-red-400'}`}>
                    {result.sharpeRatio.toFixed(2)}
                  </div>
                </div>
                <div className="bg-gray-700/50 rounded p-2 text-center">
                  <div className="text-gray-400 text-xs">最大回撤</div>
                  <div className={`font-semibold ${result.maxDrawdown <= 15 ? 'text-green-400' : result.maxDrawdown <= 25 ? 'text-yellow-400' : 'text-red-400'}`}>
                    -{result.maxDrawdown.toFixed(1)}%
                  </div>
                </div>
                <div className="bg-gray-700/50 rounded p-2 text-center">
                  <div className="text-gray-400 text-xs">交易次数</div>
                  <div className="font-semibold">{result.tradeCount}</div>
                </div>
              </div>
            </div>
          )
        })}
        
        {results.length === 0 && (
          <div className="text-center text-gray-500 py-12 bg-gray-800 rounded-lg">
            暂无回测数据
          </div>
        )}
      </div>
    </div>
  )
}

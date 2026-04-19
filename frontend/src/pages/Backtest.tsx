import { useState, useEffect } from 'react'

interface BacktestResult {
  id: string
  name: string
  market: string  // 'a股' | '港股' | '美股'
  strategy: string
  summary: {
    totalStocks: number
    successCount: number
    topGainers: {
      code: string
      name: string
      totalReturn: number
      maxDrawdown: number
    }[]
  }
  createdAt: string
}

export default function Backtest(props: { isMobile?: boolean }) {
  const isMobile = props.isMobile ?? false
  const [results, setResults] = useState<BacktestResult[]>([])
  const [loading, setLoading] = useState(true)
  const [activeMarket, setActiveMarket] = useState<string>('all')

  useEffect(() => {
    fetchResults()
  }, [])

  const fetchResults = async () => {
    try {
      const res = await fetch('/api/backtest/results')
      const data = await res.json()
      if (data.success) {
        setResults(data.data)
      }
    } catch (error) {
      console.error('Failed to fetch results:', error)
    } finally {
      setLoading(false)
    }
  }

  const markets = ['all', 'a股', '港股', '美股']
  const marketNames: Record<string, string> = {
    'all': '全部',
    'a股': 'A股',
    '港股': '港股',
    '美股': '美股'
  }

  const filteredResults = activeMarket === 'all' 
    ? results 
    : results.filter(r => r.market === activeMarket)

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    return `${date.getMonth() + 1}-${date.getDate()} ${date.getHours()}:${date.getMinutes().toString().padStart(2, '0')}`
  }

  const getMarketColor = (market: string) => {
    switch (market) {
      case 'a股': return 'bg-red-500'
      case '港股': return 'bg-blue-500'
      case '美股': return 'bg-green-500'
      default: return 'bg-gray-500'
    }
  }

  if (loading) {
    return <div className="flex justify-center items-center h-64">加载中...</div>
  }

  return (
    <div className="space-y-4">
      {/* 标题 */}
      <div>
        <h2 className="text-xl font-bold">📊 回测结果</h2>
        <p className="text-xs text-gray-500 mt-1">历史回测数据，按市场分类展示</p>
      </div>

      {/* 市场筛选 */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {markets.map(market => (
          <button
            key={market}
            onClick={() => setActiveMarket(market)}
            className={`px-4 py-2 rounded-full text-sm whitespace-nowrap ${
              activeMarket === market 
                ? 'bg-blue-600 text-white' 
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
          >
            {marketNames[market]}
            {market !== 'all' && (
              <span className="ml-1 text-xs opacity-70">
                ({results.filter(r => r.market === market).length})
              </span>
            )}
          </button>
        ))}
      </div>

      {/* 统计概览 */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm">A股回测</div>
          <div className="text-2xl font-bold">{results.filter(r => r.market === 'a股').length}</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm">港股回测</div>
          <div className="text-2xl font-bold text-blue-400">{results.filter(r => r.market === '港股').length}</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-gray-400 text-sm">美股回测</div>
          <div className="text-2xl font-bold text-green-400">{results.filter(r => r.market === '美股').length}</div>
        </div>
      </div>

      {/* 回测结果列表 */}
      <div className="grid gap-4">
        {filteredResults.map((result) => (
          <div key={result.id} className="bg-gray-800 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <span className={`${getMarketColor(result.market)} px-2 py-1 rounded text-xs text-white`}>
                  {result.market}
                </span>
                <div>
                  <h3 className="font-semibold">{result.name}</h3>
                  <div className="text-xs text-gray-500">
                    {result.strategy.toUpperCase()} · {formatDate(result.createdAt)}
                  </div>
                </div>
              </div>
            </div>
            
            {/* 统计信息 */}
            <div className="grid grid-cols-2 gap-4 mb-3">
              <div className="bg-gray-700/50 rounded p-3">
                <div className="text-gray-400 text-xs">测试标的</div>
                <div className="font-semibold">{result.summary?.totalStocks || 0}</div>
              </div>
              <div className="bg-gray-700/50 rounded p-3">
                <div className="text-gray-400 text-xs">成功回测</div>
                <div className="font-semibold text-green-400">{result.summary?.successCount || 0}</div>
              </div>
            </div>

            {/* Top 3 涨跌幅 */}
            {result.summary?.topGainers && result.summary.topGainers.length > 0 && (
              <div className="bg-gray-700/30 rounded p-3">
                <div className="text-gray-400 text-xs mb-2">Top 3 涨幅</div>
                <div className="space-y-1">
                  {result.summary.topGainers.slice(0, 3).map((stock, idx) => (
                    <div key={idx} className="flex justify-between text-sm">
                      <span>
                        <span className="text-gray-500 mr-2">{idx + 1}.</span>
                        {stock.code} {stock.name}
                      </span>
                      <span className="text-green-400 font-semibold">
                        +{(stock.totalReturn || 0).toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
        
        {filteredResults.length === 0 && (
          <div className="text-center text-gray-500 py-12 bg-gray-800 rounded-lg">
            暂无回测数据
          </div>
        )}
      </div>

      {/* 提示信息 */}
      <div className="text-center text-xs text-gray-500 py-4">
        数据来源: 腾讯财经(港股) / Yahoo Finance(美股) / 东方财富(A股)
      </div>
    </div>
  )
}

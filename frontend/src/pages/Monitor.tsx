import { useState, useEffect } from 'react'

interface Trade {
  id: string
  stockCode: string
  stockName: string
  direction: string
  quantity: number
  price: number
  createdAt: string
}

interface Account {
  name: string
  market: string
  cash: number
  totalAsset: number
  positions: number
}

interface MonitorData {
  accounts: Account[]
  trades: Trade[]
  todayTrades: number
  lastUpdate: string
}

export default function Monitor() {
  const [data, setData] = useState<MonitorData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(true)

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await fetch('https://gufeng.aiwork.wiki/api/monitor/status')
      const json = await res.json()
      if (json.success) {
        setData(json.data)
        setError(null)
      } else {
        setError(json.error || '获取数据失败')
      }
    } catch (e) {
      setError('连接监控服务失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
    if (autoRefresh) {
      const interval = setInterval(fetchData, 30000)
      return () => clearInterval(interval)
    }
  }, [autoRefresh])

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-400">加载中...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-900/20 border border-red-500 rounded-lg p-4">
        <p className="text-red-400">⚠️ {error}</p>
        <button onClick={fetchData} className="mt-2 px-4 py-2 bg-red-600 rounded hover:bg-red-700">
          重试
        </button>
      </div>
    )
  }

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('zh-CN')
  }

  return (
    <div className="space-y-6">
      {/* 顶部状态栏 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h2 className="text-2xl font-bold">📊 实时交易监控</h2>
          <span className="px-2 py-1 bg-green-600 text-xs rounded-full animate-pulse">
            自动交易运行中
          </span>
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-gray-400">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded"
            />
            自动刷新
          </label>
          <button
            onClick={fetchData}
            className="px-4 py-2 bg-blue-600 rounded hover:bg-blue-700 text-sm"
          >
            🔄 刷新
          </button>
          <span className="text-xs text-gray-500">
            最后更新: {data?.lastUpdate ? formatTime(data.lastUpdate) : '-'}
          </span>
        </div>
      </div>

      {/* 账户概览 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data?.accounts.map((acc) => (
          <div key={acc.market} className="bg-gray-800 rounded-lg p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">{acc.name}</h3>
              <span className={`px-2 py-1 rounded text-xs ${
                acc.market === 'CN' ? 'bg-red-600' : 'bg-blue-600'
              }`}>
                {acc.market === 'CN' ? 'A股' : '美股'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-gray-500">总资产</p>
                <p className="text-xl font-bold text-green-400">
                  {acc.market === 'CN' ? '¥' : '$'}{acc.totalAsset.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">可用现金</p>
                <p className="text-xl font-bold">
                  {acc.market === 'CN' ? '¥' : '$'}{acc.cash.toLocaleString()}
                </p>
              </div>
            </div>
            <p className="text-sm text-gray-500 mt-2">持仓: {acc.positions}只</p>
          </div>
        ))}
      </div>

      {/* 统计 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-lg p-4 text-center">
          <p className="text-3xl font-bold text-blue-400">{data?.todayTrades || 0}</p>
          <p className="text-sm text-gray-400">今日交易</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-4 text-center">
          <p className="text-3xl font-bold text-green-400">2</p>
          <p className="text-sm text-gray-400">运行策略</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-4 text-center">
          <p className="text-3xl font-bold text-green-400">✓</p>
          <p className="text-sm text-gray-400">网格交易</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-4 text-center">
          <p className="text-3xl font-bold text-green-400">✓</p>
          <p className="text-sm text-gray-400">备兑期权</p>
        </div>
      </div>

      {/* 交易记录 */}
      <div className="bg-gray-800 rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-4">📋 当日交易记录</h3>
        {data?.trades && data.trades.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-400 border-b border-gray-700">
                  <th className="text-left py-2 px-3">时间</th>
                  <th className="text-left py-2 px-3">股票</th>
                  <th className="text-left py-2 px-3">方向</th>
                  <th className="text-right py-2 px-3">数量</th>
                  <th className="text-right py-2 px-3">价格</th>
                  <th className="text-center py-2 px-3">状态</th>
                </tr>
              </thead>
              <tbody>
                {data.trades.map((trade) => (
                  <tr key={trade.id} className="border-b border-gray-700/50">
                    <td className="py-2 px-3 text-gray-400">
                      {new Date(trade.createdAt).toLocaleTimeString('zh-CN')}
                    </td>
                    <td className="py-2 px-3">
                      <span className="font-medium">{trade.stockName}</span>
                      <span className="text-gray-500 ml-1 text-xs">{trade.stockCode}</span>
                    </td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        trade.direction === 'buy' ? 'bg-green-600/20 text-green-400' : 'bg-red-600/20 text-red-400'
                      }`}>
                        {trade.direction === 'buy' ? '买入' : '卖出'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right">{trade.quantity}</td>
                    <td className="py-2 px-3 text-right">${trade.price.toFixed(2)}</td>
                    <td className="py-2 px-3 text-center">
                      <span className="px-2 py-0.5 rounded text-xs bg-green-600/20 text-green-400">已成交</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-gray-500 text-center py-8">
            今日暂无交易记录<br/>
            <span className="text-sm">交易时段: A股 9:30-15:00 | 美股 21:30-04:00</span>
          </p>
        )}
      </div>

      {/* 策略说明 */}
      <div className="bg-gray-800 rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-3">📈 当前运行策略</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-gray-700/50 rounded p-3">
            <h4 className="font-medium text-green-400 mb-2">A股 - 网格交易</h4>
            <ul className="text-sm text-gray-400 space-y-1">
              <li>• 贵州茅台 20万仓位 4%网格</li>
              <li>• 五粮液 15万仓位 4%网格</li>
              <li>• 招商银行 15万仓位 3%网格</li>
              <li>• 长江电力 15万仓位 3%网格</li>
            </ul>
          </div>
          <div className="bg-gray-700/50 rounded p-3">
            <h4 className="font-medium text-blue-400 mb-2">美股 - 备兑期权</h4>
            <ul className="text-sm text-gray-400 space-y-1">
              <li>• 英伟达 $20000 2%Covered Call</li>
              <li>• 谷歌 $15000 2%Buy-Write</li>
              <li>• 苹果 $10000 2%Buy-Write</li>
              <li>• 特斯拉 $5000 5%Covered Call</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}

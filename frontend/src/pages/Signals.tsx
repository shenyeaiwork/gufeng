import { useEffect, useState } from 'react'
import axios from 'axios'

interface Signal {
  code: string
  name: string
  type: 'buy' | 'sell' | 'hold'
  strength: 'strong' | 'medium' | 'weak'
  reasons: string[]
  price: number
  change: number
}

export default function Signals(props: { isMobile?: boolean }) {
  const isMobile = props.isMobile ?? false
  const [signals, setSignals] = useState<Signal[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'buy' | 'sell'>('all')

  useEffect(() => {
    fetchSignals()
  }, [])

  async function fetchSignals() {
    try {
      const res = await axios.get('/api/signals').catch(() => ({ data: [] }))
      
      // 模拟数据
      const mockSignals: Signal[] = [
        { code: '600519', name: '贵州茅台', type: 'buy', strength: 'strong', reasons: ['MACD金叉', '突破20日均线'], price: 1850, change: 2.5 },
        { code: '000858', name: '五粮液', type: 'buy', strength: 'medium', reasons: ['成交量放大', '资金流入'], price: 150, change: 1.8 },
        { code: '601318', name: '中国平安', type: 'sell', strength: 'strong', reasons: ['MACD死叉', '跌破支撑'], price: 45, change: -3.2 },
        { code: '600036', name: '招商银行', type: 'hold', strength: 'medium', reasons: ['震荡整理'], price: 38, change: 0.5 },
        { code: '300750', name: '宁德时代', type: 'buy', strength: 'medium', reasons: ['KDJ金叉'], price: 180, change: 1.2 },
      ]
      
      setSignals(res.data || mockSignals)
    } catch (e) {
      console.error('获取信号失败', e)
    } finally {
      setLoading(false)
    }
  }

  const filteredSignals = filter === 'all' 
    ? signals 
    : signals.filter(s => s.type === filter)

  if (loading) {
    return <div className="text-center py-20">加载中...</div>
  }

  return (
    <div className="space-y-4">
      {/* 筛选 */}
      <div className="flex gap-2">
        <button
          onClick={() => setFilter('all')}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            filter === 'all' ? 'bg-blue-600' : 'bg-gray-800'
          }`}
        >
          全部
        </button>
        <button
          onClick={() => setFilter('buy')}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            filter === 'buy' ? 'bg-green-600' : 'bg-gray-800'
          }`}
        >
          📈 买入信号
        </button>
        <button
          onClick={() => setFilter('sell')}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            filter === 'sell' ? 'bg-red-600' : 'bg-gray-800'
          }`}
        >
          📉 卖出信号
        </button>
      </div>

      {/* 信号列表 */}
      <div className="grid gap-3">
        {filteredSignals.map((signal, idx) => (
          <div 
            key={idx} 
            className={`bg-gray-800 rounded-lg p-4 border-l-4 ${
              signal.type === 'buy' ? 'border-green-500' :
              signal.type === 'sell' ? 'border-red-500' : 'border-gray-500'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div>
                  <div className="text-lg font-bold">{signal.code}</div>
                  <div className="text-gray-400 text-sm">{signal.name}</div>
                </div>
                <div className={`px-3 py-1 rounded-full text-sm font-medium ${
                  signal.type === 'buy' ? 'bg-green-600/30 text-green-400' :
                  signal.type === 'sell' ? 'bg-red-600/30 text-red-400' :
                  'bg-gray-600/30 text-gray-400'
                }`}>
                  {signal.type === 'buy' ? '买入' : signal.type === 'sell' ? '卖出' : '持有'}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xl font-bold">{signal.price.toFixed(2)}</div>
                <div className={`text-sm ${signal.change >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {signal.change >= 0 ? '+' : ''}{signal.change.toFixed(2)}%
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-2 mt-3">
              <span className={`px-2 py-0.5 rounded text-xs ${
                signal.strength === 'strong' ? 'bg-yellow-600' : 
                signal.strength === 'medium' ? 'bg-yellow-600/50' : 'bg-yellow-600/30'
              }`}>
                {signal.strength === 'strong' ? '强信号' : signal.strength === 'medium' ? '中信号' : '弱信号'}
              </span>
              {signal.reasons.map((r, j) => (
                <span key={j} className="px-2 py-0.5 bg-gray-700 rounded text-xs text-gray-300">
                  {r}
                </span>
              ))}
            </div>
          </div>
        ))}
        
        {filteredSignals.length === 0 && (
          <div className="text-center text-gray-500 py-12">
            暂无信号
          </div>
        )}
      </div>

      <div className="text-gray-500 text-sm text-center">
        * 信号仅供参考，不构成投资建议
      </div>
    </div>
  )
}

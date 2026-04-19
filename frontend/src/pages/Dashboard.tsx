import { useEffect, useState, useRef, useCallback } from 'react'
import axios from 'axios'
import * as echarts from 'echarts'

// 类型定义
interface LongBridgeAccount { totalCash: string; availableCash: string; currency: string; netAssets: string; accountId?: string }
interface LongBridgePosition { code: string; shares: number; avgCost: number; profitLoss: number; profitPercent: number; market?: string; value?: number }
interface LongBridgeOrder { order_id: string; symbol: string; side: string; status: string; status_cn: string; submitted_quantity: number; executed_quantity: number; price: number }
interface Strategy { id: string; name: string; status: 'running' | 'stopped' | 'paused'; type: string; market?: string; positions: number; pnl: number; pnlPercent: number; realPositions?: number; realPnl?: number; realPnlPercent?: number; rule?: string; stocks?: string[]; backtest?: any }
interface LBReport { summary?: { totalValue: number; positionValue: number; cash: number; positionCount: number; totalProfit: number } }

// 按市场统计的真实持仓数据
interface MarketPositions { count: number; totalValue: number; totalPnl: number; totalPnlPercent: number }

// 新架构策略类型
interface NewStrategy { name: string; enabled: boolean; params: Record<string, any>; risk: { max_position: number; stop_loss: number; take_profit: number } }
type NewStrategyData = Record<string, NewStrategy>

// 股票代码到名称的映射
const STOCK_NAMES: Record<string, string> = {
  // A股
  '600519': '贵州茅台',
  '000858': '五粮液',
  '601318': '中国平安',
  '600036': '招商银行',
  '300750': '宁德时代',
  '000333': '美的集团',
  '000651': '格力电器',
  '601166': '兴业银行',
  '002594': '比亚迪',
  '300059': '东方财富',
  '002475': '立讯精密',
  // 港股
  '0981': '中芯国际',
  '09988': '阿里巴巴-SW',
  '03690': '美团-W',
  '09992': '泡泡玛特',
  '0388': '港交所',
  '00700': '腾讯',
  '09868': '小鹏汽车',
  // 美股
  'AAPL': '苹果',
  'MSFT': '微软',
  'GOOGL': '谷歌',
  'AMZN': '亚马逊',
  'NVDA': '英伟达',
  'TSLA': '特斯拉',
  'META': 'Meta',
  'BRK.B': '伯克希尔',
  'JPM': '摩根大通',
  'V': 'Visa',
  'JNJ': '强生',
  'WMT': '沃尔玛',
  'PG': '宝洁',
  'MA': 'Mastercard',
  'UNH': '联合健康',
  'HD': '家得宝',
  'DIS': '迪士尼',
  'BAC': '美国银行',
  'XOM': '埃克森美孚',
  'PFE': '辉瑞',
  'CSCO': '思科',
  'VZ': '威瑞信',
  'INTC': '英特尔',
  'KO': '可口可乐',
  'PEP': '百事',
  'ABT': '雅培',
  'TMO': 'Thermo Fisher',
  'MRK': '默沙东',
  'CVX': '雪佛龙',
  'ABBV': '艾伯维',
  'COST': 'Costco',
  'AVGO': '博通'
}

// 获取股票名称
const getStockName = (code: string): string => {
  // 清理代码后缀
  const cleanCode = code.replace(/\.(US|SH|SZ|HK)$/, '').toUpperCase()
  return STOCK_NAMES[cleanCode] || code
}

// 策略参数翻译
const translateParams = (params: Record<string, any>, strategyKey: string): string => {
  const translations: Record<string, Record<string, string>> = {
    'grid': {
      'base_price': '基准价',
      'grid_count': '网格数',
      'grid_range': '网格幅度'
    },
    'ma_cross': {
      'short_period': '短期均线',
      'long_period': '长期均线',
      'ma_type': '均线类型'
    },
    'rsi_oversold': {
      'rsi_period': 'RSI周期',
      'oversold_threshold': '超卖阈值',
      'overbought_threshold': '超买阈值'
    },
    'breakout': {
      'lookback_period': '回看周期',
      'volume_multiplier': '成交量倍数'
    }
  }
  
  const strategyTranslations = translations[strategyKey] || {}
  const parts: string[] = []
  
  for (const [key, value] of Object.entries(params)) {
    const label = strategyTranslations[key] || key
    let displayValue = value
    
    // 特殊处理
    if (key === 'ma_type') {
      displayValue = value === 'EMA' ? 'EMA指数移动平均' : value === 'SMA' ? 'SMA简单移动平均' : value
    } else if (key === 'base_price') {
      displayValue = value === 'auto' ? '自动' : value
    } else if (typeof value === 'number') {
      if (key.includes('period')) {
        displayValue = `${value}日`
      } else if (key.includes('threshold') || key.includes('range')) {
        displayValue = `${(value * 100).toFixed(0)}%`
      } else if (key === 'grid_count') {
        displayValue = `${value}格`
      } else if (key === 'volume_multiplier') {
        displayValue = `${value}倍`
      }
    }
    
    parts.push(`${label}: ${displayValue}`)
  }
  
  return parts.join(' | ')
}

export default function Dashboard(props: { isMobile?: boolean }) {
  const [longBridgeAccount, setLongBridgeAccount] = useState<LongBridgeAccount | null>(null)
  const [usPositions, setUsPositions] = useState<LongBridgePosition[]>([])
  const [longBridgeOrders, setLongBridgeOrders] = useState<LongBridgeOrder[]>([])
  const [strategies, setStrategies] = useState<Strategy[]>([])
  const [selectedStrategy, setSelectedStrategy] = useState<Strategy | null>(null)
  const [loading, setLoading] = useState(true)
  const [lbReport, setLbReport] = useState<LBReport | null>(null)
  const [hasRealAccount, setHasRealAccount] = useState(false)
  
  // 新架构策略状态
  const [newStrategyData, setNewStrategyData] = useState<NewStrategyData | null>(null)
  const [newStrategyLoading, setNewStrategyLoading] = useState(false)
  
  // 资产走势图
  const assetChartRef = useRef<HTMLDivElement>(null)
  const assetChartInstance = useRef<echarts.ECharts | null>(null)
  const [assetHistory, setAssetHistory] = useState<{date: string, netAssets: number, currency: string}[]>([])
  
  // 按市场分类的真实持仓
  const [marketPositions, setMarketPositions] = useState<Record<string, MarketPositions>>({
    '美股': { count: 0, totalValue: 0, totalPnl: 0, totalPnlPercent: 0 },
    '港股': { count: 0, totalValue: 0, totalPnl: 0, totalPnlPercent: 0 },
    'A股': { count: 0, totalValue: 0, totalPnl: 0, totalPnlPercent: 0 }
  })

  useEffect(() => { fetchData() }, [])

  // 获取数据 - 使用合并API
  const fetchData = async () => {
    try {
      // 并行获取LongBridge所有数据、报表和策略数据
      const [lbData, strategiesRes, historyRes, reportRes] = await Promise.all([
        axios.get('/api/longbridge/all'),
        axios.get('/api/strategies'),
        axios.get('/api/longbridge/asset-history'),
        axios.get('/api/longbridge/report').catch(() => ({ data: { success: false } }))
      ])
      
      // 处理LongBridge数据
      if (lbData.data?.success && lbData.data.data) {
        const { balance, positions, orders } = lbData.data.data
        
        if (balance) {
          setLongBridgeAccount({
            totalCash: balance.total_cash || '0',
            availableCash: balance.available_cash || '0',
            currency: balance.currency || 'HKD',
            netAssets: balance.net_assets || '0',
            accountId: balance.account_id || ''
          })
        }
        
        if (positions && positions.length > 0) {
          // 按市场分类统计持仓
          const marketPos: Record<string, MarketPositions> = {
            '美股': { count: 0, totalValue: 0, totalPnl: 0, totalPnlPercent: 0 },
            '港股': { count: 0, totalValue: 0, totalPnl: 0, totalPnlPercent: 0 },
            'A股': { count: 0, totalValue: 0, totalPnl: 0, totalPnlPercent: 0 }
          }
          
          const pos = positions.map((p: any) => {
            // 判断市场
            let market = '美股'
            if (p.market === 'HK') market = '港股'
            else if (p.market === 'CN') market = 'A股'
            else if (p.symbol?.includes('.HK') || p.symbol?.endsWith('HK')) market = '港股'
            else if (p.symbol?.includes('.SH') || p.symbol?.includes('.SZ')) market = 'A股'
            
            // 计算市值和盈亏
            const value = (p.quantity || 0) * (p.cost_price || p.avg_cost || 0)
            const pnl = p.unrealized_pnl || 0
            const pnlPercent = value > 0 ? (pnl / value * 100) : 0
            
            // 累加到对应市场
            marketPos[market].count += p.quantity || 0
            marketPos[market].totalValue += value
            marketPos[market].totalPnl += pnl
            
            return {
              code: p.symbol,
              shares: p.quantity,
              avgCost: p.cost_price || p.avg_cost || 0,
              profitLoss: pnl,
              profitPercent: pnlPercent,
              market,
              value
            }
          })
          setUsPositions(pos)
          
          // 计算各市场盈亏百分比
          Object.keys(marketPos).forEach(m => {
            if (marketPos[m].totalValue > 0) {
              marketPos[m].totalPnlPercent = marketPos[m].totalPnl / marketPos[m].totalValue * 100
            }
          })
          setMarketPositions(marketPos)
        }
        
        if (orders && orders.length > 0) {
          setLongBridgeOrders(orders)
        }
      }
      
      // 处理实盘报表数据
      if (reportRes.data?.success && reportRes.data.data) {
        setLbReport(reportRes.data.data)
        // 有持仓说明有实盘账户
        const hasPositions = reportRes.data.data.summary?.positionCount > 0
        setHasRealAccount(hasPositions)
      }
      
      // 处理资产历史
      if (historyRes.data?.success && historyRes.data.data?.length > 0) {
        setAssetHistory(historyRes.data.data)
      }
      
      // 处理策略
      if (strategiesRes.data?.data?.length > 0) {
        const s = strategiesRes.data.data.map((st: any) => {
          // 根据策略市场获取对应真实持仓数据
          const marketMap: Record<string, string> = { '美股': '美股', '港股': '港股', 'a股': 'A股', 'A股': 'A股' }
          const marketKey = marketMap[st.market] || '美股'
          const realData = marketPositions[marketKey] || { count: 0, totalValue: 0, totalPnl: 0, totalPnlPercent: 0 }
          
          return {
            id: st.id,
            name: st.name,
            status: st.status || 'stopped',
            type: st.type || '网格',
            market: st.market || '美股',
            // 优先显示真实持仓，回测数据作为备用
            positions: realData.count > 0 ? realData.count : (st.stocks?.length || 0),
            pnl: realData.totalPnl,
            pnlPercent: realData.totalPnlPercent,
            // 保留回测数据用于参考
            realPositions: realData.count,
            realPnl: realData.totalPnl,
            realPnlPercent: realData.totalPnlPercent,
            rule: st.rule || '',
            stocks: st.stocks || [],
            backtest: st.backtest
          }
        })
        setStrategies(s)
      }
    } catch (error) {
      console.error('获取数据失败', error)
    } finally {
      setLoading(false)
    }
  }

  // 获取新架构策略数据
  const fetchNewStrategyData = async () => {
    setNewStrategyLoading(true)
    try {
      const response = await axios.get('/api/new-strategy/strategy/configs')
      if (response.data?.status === 'success' && response.data?.data) {
        setNewStrategyData(response.data.data)
      }
    } catch (error) {
      console.error('获取新架构策略数据失败', error)
    } finally {
      setNewStrategyLoading(false)
    }
  }

  // 首次加载时获取新架构策略数据
  useEffect(() => {
    fetchNewStrategyData()
    // 每30秒自动刷新
    const interval = setInterval(fetchNewStrategyData, 30000)
    return () => clearInterval(interval)
  }, [])

  // 渲染资产走势图
  const renderAssetChart = useCallback(() => {
    if (!assetChartRef.current || assetHistory.length === 0) return
    
    if (assetChartInstance.current) {
      assetChartInstance.current.dispose()
    }

    assetChartInstance.current = echarts.init(assetChartRef.current)
    
    const option = {
      tooltip: { trigger: 'axis', backgroundColor: '#1f2937', borderColor: '#374151', textStyle: { color: '#fff' } },
      grid: { left: 50, right: 20, top: 20, bottom: 30 },
      xAxis: { type: 'category', data: assetHistory.map(h => h.date.slice(5)), axisLine: { lineStyle: { color: '#4b5563' } }, axisLabel: { color: '#9ca3af', fontSize: 10 } },
      yAxis: { type: 'value', axisLine: { show: false }, axisLabel: { color: '#9ca3af', fontSize: 10, formatter: (value: number) => (value / 10000).toFixed(0) + '万' }, splitLine: { lineStyle: { color: '#374151', type: 'dashed' } } },
      series: [{ data: assetHistory.map(h => h.netAssets), type: 'line', smooth: true, symbol: 'circle', symbolSize: 6, lineStyle: { color: '#3b82f6', width: 2 }, itemStyle: { color: '#3b82f6' }, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(59, 130, 246, 0.3)' }, { offset: 1, color: 'rgba(59, 130, 246, 0)' }] } } }]
    }
    assetChartInstance.current.setOption(option)
  }, [assetHistory])

  useEffect(() => { renderAssetChart() }, [renderAssetChart])

  if (loading) {
    return <div className="flex justify-center items-center h-64">加载中...</div>
  }

  return (
    <div className="space-y-4">
      {/* LongBridge 模拟盘账户 */}
      {longBridgeAccount && (
        <div className="bg-gradient-to-r from-blue-900 to-blue-800 rounded-lg p-4">
          <div className="flex justify-between items-center mb-3">
            <span className="text-blue-200 text-sm">🌉 LongBridge 账户 {hasRealAccount ? '(实盘)' : '(模拟盘)'}</span>
            <span className="text-blue-200 text-xs">ID: {longBridgeAccount.accountId || '-'}</span>
          </div>
          <div className="text-3xl font-bold text-white mb-3">
            {longBridgeAccount.currency} {Math.abs(parseFloat(longBridgeAccount.netAssets || '0')).toLocaleString()}
          </div>
          <div className="bg-[#2C2C2C] rounded-lg p-3 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-blue-200 text-sm">总现金</span>
              <span className="text-lg font-medium text-white">
                {longBridgeAccount.currency} {parseFloat(longBridgeAccount.totalCash || '0').toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-blue-200 text-sm">可用现金</span>
              <span className={`text-lg font-medium ${parseFloat(longBridgeAccount.availableCash || '0') < 0 ? 'text-red-400' : 'text-white'}`}>
                {longBridgeAccount.currency} {Math.abs(parseFloat(longBridgeAccount.availableCash || '0')).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between items-center border-t border-gray-600 pt-2 mt-2">
              <span className="text-blue-200 text-sm">净资产</span>
              <span className="text-lg font-bold text-white">
                {longBridgeAccount.currency} {parseFloat(longBridgeAccount.netAssets || '0').toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 资产走势 */}
      <div className="bg-gray-800 rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-3">📈 资产走势</h3>
        {assetHistory.length > 0 ? (
          <div ref={assetChartRef} style={{ width: '100%', height: 200 }} />
        ) : (
          <div className="h-[200px] flex items-center justify-center text-gray-500">
            <p>暂无历史走势数据</p>
          </div>
        )}
      </div>

      {/* 策略运行状态 - PC优化 */}
      <div className="bg-gray-800 -mx-4 px-4 py-4">
        <h3 className="text-lg font-semibold mb-3">🎯 策略运行</h3>
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
          {strategies.map(strategy => (
            <div 
              key={strategy.id} 
              className="bg-gray-700/50 rounded-lg p-4 flex flex-col cursor-pointer hover:bg-gray-700 transition"
              onClick={() => setSelectedStrategy(strategy)}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  {/* 市场标签 */}
                  <span className={`px-2 py-0.5 rounded text-xs ${
                    strategy.market === '美股' ? 'bg-green-600' : 
                    strategy.market === '港股' ? 'bg-blue-600' : 'bg-red-600'
                  } text-white`}>
                    {strategy.market}
                  </span>
                  <div className={`w-2.5 h-2.5 rounded-full ${strategy.status === 'running' ? 'bg-green-500' : strategy.status === 'paused' ? 'bg-yellow-500' : 'bg-gray-500'}`} />
                  <span className="font-medium truncate">{strategy.name}</span>
                </div>
                {/* 开关按钮 */}
                <button
                  onClick={async (e) => {
                    e.stopPropagation()
                    const newStatus = strategy.status === 'running' ? 'stopped' : 'running'
                    try {
                      await axios.post(`/api/strategies/${strategy.id}/toggle`, { status: newStatus })
                      setStrategies(strategies.map(s => s.id === strategy.id ? { ...s, status: newStatus } : s))
                    } catch (e) { console.error('切换策略状态失败', e) }
                  }}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    strategy.status === 'running' ? 'bg-green-500' : 'bg-gray-600'
                  }`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    strategy.status === 'running' ? 'translate-x-6' : 'translate-x-1'
                  }`} />
                </button>
              </div>
              <div className="text-sm text-gray-400 mb-3">
                {strategy.type} · {strategy.realPositions !== undefined && strategy.realPositions > 0 
                  ? <span className="text-green-400">{strategy.realPositions}个实盘持仓</span>
                  : <span>{strategy.positions}个配置</span>
                }
              </div>
              <div className="mt-auto pt-3 border-t border-gray-600">
                {/* 收益分类显示 - 统一为实盘收益 */}
                <div className="space-y-2">
                  {/* 实盘收益率 - 主显示 */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 bg-green-600/30 text-green-300 text-xs rounded">实盘收益</span>
                    </div>
                    <div className={`text-lg font-bold ${
                      (strategy.realPnlPercent ?? strategy.pnlPercent ?? 0) >= 0 ? 'text-green-400' : 'text-red-400'
                    }`}>
                      {(strategy.realPnlPercent ?? strategy.pnlPercent ?? 0) >= 0 ? '+' : ''}
                      {(strategy.realPnlPercent ?? strategy.pnlPercent ?? 0).toFixed(2)}%
                    </div>
                  </div>
                  
                  {/* 实盘持仓参考 - 有持仓时显示 */}
                  {strategy.realPositions !== undefined && strategy.realPositions > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 bg-green-600/20 text-green-400 text-xs rounded">持仓</span>
                      </div>
                      <div className="text-green-400">
                        {strategy.realPositions}股 · {(strategy.realPnl || 0) >= 0 ? '+' : ''}{(strategy.realPnl || 0).toFixed(2)}
                      </div>
                    </div>
                  )}
                  
                  {/* 回测收益参考 - 较小字体 */}
                  {strategy.backtest && (
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 bg-blue-600/20 text-blue-400 text-xs rounded">回测参考</span>
                      </div>
                      <div className={`${(strategy.backtest.annualReturn || 0) >= 0 ? 'text-blue-400' : 'text-red-400'}`}>
                        {(strategy.backtest.annualReturn || 0) >= 0 ? '+' : ''}{(strategy.backtest.annualReturn || 0).toFixed(1)}%
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 新架构量化策略 */}
      <div className="bg-gray-800 -mx-4 px-4 py-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-semibold">🧠 新架构量化策略</h3>
          <button 
            onClick={fetchNewStrategyData}
            disabled={newStrategyLoading}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 rounded text-sm disabled:opacity-50"
          >
            {newStrategyLoading ? '刷新中...' : '🔄 刷新'}
          </button>
        </div>
        {newStrategyData ? (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
            {Object.entries(newStrategyData).map(([key, strategy]) => (
              <div 
                key={key}
                className={`rounded-lg p-4 border-l-4 ${strategy.enabled ? 'border-l-green-500 bg-green-900/20' : 'border-l-gray-500 bg-gray-700/30'}`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-lg">{strategy.name}</span>
                    <span className={`px-2 py-0.5 rounded text-xs ${strategy.enabled ? 'bg-green-600' : 'bg-gray-600'}`}>
                      {strategy.enabled ? '运行中' : '已禁用'}
                    </span>
                  </div>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="text-gray-300">
                    <span className="font-medium">参数:</span> {translateParams(strategy.params, key)}
                  </div>
                  <div className="text-orange-400">
                    <span className="font-medium">风控:</span> 仓位{(strategy.risk?.max_position || 0) * 100}% | 止损{(strategy.risk?.stop_loss || 0) * 100}% | 止盈{(strategy.risk?.take_profit || 0) * 100}%
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-gray-500">
            {newStrategyLoading ? '加载中...' : '暂无策略数据'}
          </div>
        )}
      </div>

      {/* 交易记录 - LongBridge */}
      {longBridgeOrders.length > 0 && (
        <div className="bg-gray-800 rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-3">📜 交易记录 ({longBridgeOrders.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-400 border-b border-gray-700">
                  <th className="text-left py-2">股票</th>
                  <th className="text-center py-2">方向</th>
                  <th className="text-right py-2">委托</th>
                  <th className="text-right py-2">成交</th>
                  <th className="text-right py-2">价格</th>
                  <th className="text-center py-2">状态</th>
                </tr>
              </thead>
              <tbody>
                {longBridgeOrders.slice(0, 10).map(order => {
                  const isBuy = order.side.includes('Buy')
                  const statusColors: Record<string, string> = { 'filled': 'bg-green-600/30 text-green-400', 'pending': 'bg-yellow-600/30 text-yellow-400', 'canceled': 'bg-red-600/30 text-red-400' }
                  const color = statusColors[order.status] || 'bg-gray-600/30 text-gray-400'
                  return (
                    <tr key={order.order_id} className="border-b border-gray-700/50">
                      <td className="py-2 font-mono">{order.symbol}</td>
                      <td className="text-center"><span className={`px-2 py-1 rounded text-xs ${isBuy ? 'bg-green-600/30 text-green-400' : 'bg-red-600/30 text-red-400'}`}>{isBuy ? '买入' : '卖出'}</span></td>
                      <td className="text-right">{order.submitted_quantity}</td>
                      <td className="text-right">{order.executed_quantity}</td>
                      <td className="text-right">{order.price > 0 ? order.price.toFixed(2) : '市价'}</td>
                      <td className="text-center"><span className={`px-2 py-1 rounded text-xs ${color}`}>{order.status_cn}</span></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 持仓 - LongBridge */}
      {usPositions.length > 0 && (
        <div className="bg-gray-800 rounded-lg p-4">
          <h3 className="text-lg font-semibold mb-3">📊 当前持仓 ({usPositions.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-400 border-b border-gray-700">
                  <th className="text-left py-2">股票</th>
                  <th className="text-right py-2">数量</th>
                  <th className="text-right py-2">成本价</th>
                  <th className="text-right py-2">盈亏</th>
                  <th className="text-right py-2">盈亏%</th>
                </tr>
              </thead>
              <tbody>
                {usPositions.map((pos, idx) => {
                  const isProfit = pos.profitLoss >= 0
                  return (
                    <tr key={idx} className="border-b border-gray-700/50">
                      <td className="py-2 font-medium">{pos.code}</td>
                      <td className="text-right">{pos.shares}</td>
                      <td className="text-right">${pos.avgCost.toFixed(2)}</td>
                      <td className={`text-right ${isProfit ? 'text-green-400' : 'text-red-400'}`}>{isProfit ? '+' : ''}{pos.profitLoss.toFixed(2)}</td>
                      <td className={`text-right ${isProfit ? 'text-green-400' : 'text-red-400'}`}>{isProfit ? '+' : ''}{pos.profitPercent.toFixed(2)}%</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      
      {/* 数据源信息 */}
      <div className="text-center text-xs text-gray-500 py-4">
        数据来源: Yahoo Finance (yfinance) | 回测数据: 2023-03-01 ~ 2026-02-27 | 最后更新: 2026-03-07
      </div>

      {/* 策略详情弹窗 */}
      {selectedStrategy && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={() => setSelectedStrategy(null)}>
          <div className="bg-gray-800 rounded-xl max-w-lg w-full max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className={`px-3 py-1 rounded text-sm ${
                    selectedStrategy.market === '美股' ? 'bg-green-600' : 
                    selectedStrategy.market === '港股' ? 'bg-blue-600' : 'bg-red-600'
                  } text-white`}>
                    {selectedStrategy.market}
                  </span>
                  <h3 className="text-xl font-bold">{selectedStrategy.name}</h3>
                </div>
                <button 
                  onClick={() => setSelectedStrategy(null)}
                  className="text-gray-400 hover:text-white text-2xl"
                >
                  ×
                </button>
              </div>
              
              {/* 策略状态 */}
              <div className="flex items-center gap-2 mb-4">
                <div className={`w-3 h-3 rounded-full ${
                  selectedStrategy.status === 'running' ? 'bg-green-500' : 
                  selectedStrategy.status === 'paused' ? 'bg-yellow-500' : 'bg-gray-500'
                }`} />
                <span className="text-gray-400">
                  {selectedStrategy.status === 'running' ? '运行中' : 
                   selectedStrategy.status === 'paused' ? '已暂停' : '已停止'}
                </span>
              </div>

              {/* 回测数据 */}
              {selectedStrategy.backtest && (
                <div className="bg-gray-700/50 rounded-lg p-4 mb-4">
                  <h4 className="text-sm text-gray-400 mb-3">📊 回测数据</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-gray-400 text-xs">总收益率</div>
                      <div className={`text-xl font-bold ${
                        (selectedStrategy.backtest.totalReturn || 0) >= 0 ? 'text-green-400' : 'text-red-400'
                      }`}>
                        {(selectedStrategy.backtest.totalReturn || 0) >= 0 ? '+' : ''}
                        {(selectedStrategy.backtest.totalReturn || 0).toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">年化收益</div>
                      <div className={`text-xl font-bold ${
                        (selectedStrategy.backtest.annualReturn || 0) >= 0 ? 'text-green-400' : 'text-red-400'
                      }`}>
                        {(selectedStrategy.backtest.annualReturn || 0) >= 0 ? '+' : ''}
                        {(selectedStrategy.backtest.annualReturn || 0).toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">最大回撤</div>
                      <div className="text-xl font-bold text-red-400">
                        -{(selectedStrategy.backtest.maxDrawdown || 0).toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">夏普比率</div>
                      <div className="text-xl font-bold">
                        {(selectedStrategy.backtest.sharpeRatio || 0).toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 持仓标的 */}
              {selectedStrategy.stocks && selectedStrategy.stocks.length > 0 && (
                <div className="bg-gray-700/50 rounded-lg p-4 mb-4">
                  <h4 className="text-sm text-gray-400 mb-3">📈 持仓标的</h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedStrategy.stocks.map((stock: any, idx: number) => {
                      const code = stock.code || stock
                      const name = getStockName(code)
                      return (
                        <span key={idx} className="bg-gray-600 px-3 py-1 rounded text-sm">
                          {name} ({code})
                        </span>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* 操作按钮 */}
              <div className="flex gap-3">
                <button
                  onClick={async () => {
                    const newStatus = selectedStrategy.status === 'running' ? 'stopped' : 'running'
                    try {
                      await axios.post(`/api/strategies/${selectedStrategy.id}/toggle`, { status: newStatus })
                      setStrategies(strategies.map(s => s.id === selectedStrategy.id ? { ...s, status: newStatus } : s))
                      setSelectedStrategy({ ...selectedStrategy, status: newStatus })
                    } catch (e) { console.error('切换策略状态失败', e) }
                  }}
                  className={`flex-1 py-3 rounded-lg font-medium ${
                    selectedStrategy.status === 'running' 
                      ? 'bg-red-600 hover:bg-red-700' 
                      : 'bg-green-600 hover:bg-green-700'
                  }`}
                >
                  {selectedStrategy.status === 'running' ? '停止策略' : '启动策略'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

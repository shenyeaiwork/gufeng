import { useState, useEffect } from 'react'

interface Account { name: string; market: string; cash: number; totalAsset: number; positions: number }
interface Quote { price: number; change: number; changePercent: number }
interface Trade { id: string; stockCode: string; stockName: string; direction: string; quantity: number; price: number; createdAt: string }
interface LongBridgeAccount { totalCash: string; availableCash: string; currency: string; netAssets: string }

export default function MobileDashboard() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [quotes, setQuotes] = useState<Record<string, Quote>>({})
  const [trades, setTrades] = useState<Trade[]>([])
  const [longBridgeAccount, setLongBridgeAccount] = useState<LongBridgeAccount | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'home'|'positions'|'trades'|'settings'>('home')

  useEffect(() => { fetchData() }, [])

  const fetchData = async () => {
    try {
      const res = await fetch('https://gufeng.aiwork.wiki/api/monitor/status')
      const json = await res.json()
      if (json.success) {
        setAccounts(json.data.accounts)
        setQuotes(json.data.quotes || {})
        setTrades(json.data.trades)
      }
    } catch (e) { console.error(e) }
    
    // 获取长桥账户信息
    try {
      const lbRes = await fetch('/api/longbridge/balance')
      const lbJson = await lbRes.json()
      if (lbJson?.success) {
        const data = lbJson.data
        setLongBridgeAccount({
          totalCash: data.total_cash || '0',
          availableCash: data.available_cash || '0',
          currency: data.currency || 'HKD',
          netAssets: data.net_assets || '0'
        })
      }
    } catch (e) { console.error('获取长桥账户失败:', e) }
    finally { setLoading(false) }
  }

  const formatMoney = (num: number, prefix = '¥') => `${prefix}${num?.toLocaleString('zh-CN', { minimumFractionDigits: 2 }) || '0.00'}`
  const cnAccount = accounts.find(a => a.market === 'CN')
  const usAccount = accounts.find(a => a.market === 'US')
  const todayTrades = trades.filter(t => new Date(t.createdAt).toDateString() === new Date().toDateString())

  const positions = [
    { code: 'PLTR.US', name: 'Palantir', qty: 200, cost: 25 },
    { code: 'DDOG.US', name: 'Datadog', qty: 100, cost: 120 },
    { code: 'NET.US', name: 'Cloudflare', qty: 160, cost: 100 },
    { code: 'MDB.US', name: 'MongoDB', qty: 60, cost: 280 },
  ]

  return (
    <div className="min-h-screen bg-[#121212] text-white pb-20">
      <div className="sticky top-0 bg-[#121212] z-10 px-4 py-3 flex justify-between items-center border-b border-[#2C2C2C]">
        <span className="font-bold text-lg">🏠 股疯</span>
        <div className="flex gap-3"><span>🔔</span><span>⚙️</span></div>
      </div>
      {loading ? <div className="flex items-center justify-center h-64"><p className="text-[#666]">加载中...</p></div> : (
        <>
          {activeTab === 'home' && (
            <div className="p-4 space-y-4">
              {/* 长桥模拟盘账户 */}
              {longBridgeAccount && parseFloat(longBridgeAccount.totalCash) > 0 && (
                <div className="bg-gradient-to-r from-blue-900 to-blue-800 rounded-2xl p-5">
                  <div className="flex justify-between items-center mb-4"><span className="text-blue-200 text-sm">🌉 LongBridge 账户 (模拟盘)</span><span className="text-blue-200 text-sm">💹 实时</span></div>
                  <div className="text-3xl font-bold text-white mb-4">{longBridgeAccount.currency} {Math.abs(parseFloat(longBridgeAccount.netAssets)).toLocaleString()}</div>
                  <div className="bg-[#2C2C2C] rounded-xl p-3">
                    <div className="flex justify-between items-center"><span className="text-[#B0B0B0] text-sm">可用现金</span><span className="text-lg font-medium">{longBridgeAccount.currency} {Math.abs(parseFloat(longBridgeAccount.availableCash)).toLocaleString()}</span></div>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-4 gap-2">
                <button onClick={()=>setActiveTab('home')} className="bg-[#1E1E1E] rounded-xl p-3 text-center"><span className="text-2xl">📈</span><p className="text-xs mt-1">行情</p></button>
                <button onClick={()=>setActiveTab('trades')} className="bg-[#1E1E1E] rounded-xl p-3 text-center"><span className="text-2xl">💹</span><p className="text-xs mt-1">交易</p></button>
                <button onClick={()=>setActiveTab('positions')} className="bg-[#1E1E1E] rounded-xl p-3 text-center"><span className="text-2xl">📊</span><p className="text-xs mt-1">持仓</p></button>
                <button onClick={()=>setActiveTab('settings')} className="bg-[#1E1E1E] rounded-xl p-3 text-center"><span className="text-2xl">🔔</span><p className="text-xs mt-1">提醒</p></button>
              </div>
              <div className="bg-[#1E1E1E] rounded-2xl p-4">
                <div className="flex justify-between items-center mb-3"><span className="font-medium">今日交易</span><span className="text-[#1E88E5] text-sm">{todayTrades.length}笔</span></div>
                {todayTrades.length > 0 ? <div className="space-y-2">{todayTrades.slice(0,5).map(t=><div key={t.id} className="flex justify-between items-center py-2 border-b border-[#2C2C2C]"><div><span className={t.direction==='buy'?'text-[#00C853]':'text-[#FF1744]'}>{t.direction==='buy'?'📈 买入':'📉 卖出'}</span><span className="ml-2 text-sm">{t.stockName}</span></div><span className="text-sm text-[#B0B0B0]">{t.quantity}股</span></div>)}</div> : <p className="text-[#666] text-center py-4">今日暂无交易</p>}
              </div>
            </div>
          )}
          {activeTab === 'positions' && (
            <div className="p-4 space-y-3">
              <h2 className="text-lg font-medium mb-4">持仓明细</h2>
              <div className="bg-[#1E1E1E] rounded-xl p-4"><div className="flex justify-between items-center mb-3"><span className="text-[#1E88E5] font-medium">🔵 美股持仓</span><span className="text-[#B0B0B0] text-sm">{positions.length}只</span></div><div className="space-y-3">
                {positions.map(p=>{const q=quotes[p.code];const price=q?.price||p.cost;const pct=((price-p.cost)/p.cost*100);const isUp=pct>=0;return <div key={p.code} className="bg-[#2C2C2C] rounded-xl p-4"><div className="flex justify-between items-start mb-2"><div><span className={isUp?'text-[#00C853]':'text-[#FF1744]'}>{isUp?'🟢':'🔴'}</span><span className="font-medium ml-2">{p.name}</span></div><span className={isUp?'text-[#00C853]':'text-[#FF1744]'}>{pct>=0?'+':''}{pct.toFixed(2)}%</span></div><p className="text-sm text-[#B0B0B0]">{p.code}</p><div className="flex justify-between mt-3 pt-3 border-t border-[#3C3C3C]"><div><p className="text-xs text-[#666]">持仓</p><p className="font-medium">{p.qty}股</p></div><div><p className="text-xs text-[#666]">成本</p><p className="font-medium">${p.cost}</p></div><div><p className="text-xs text-[#666]">现价</p><p className="font-medium">${q?.price?.toFixed(2)||'-'}</p></div></div></div>})}
              </div></div>
              <div className="bg-[#1E1E1E] rounded-xl p-4"><div className="flex justify-between items-center mb-3"><span className="text-[#FF1744] font-medium">🔴 A股持仓</span><span className="text-[#B0B0B0] text-sm">{cnAccount?.positions||0}只</span></div><p className="text-[#666] text-center py-4">暂无持仓</p></div>
            </div>
          )}
          {activeTab === 'trades' && (
            <div className="p-4 space-y-3">
              <h2 className="text-lg font-medium mb-4">交易记录</h2>
              {todayTrades.length>0?todayTrades.map(t=><div key={t.id} className="bg-[#1E1E1E] rounded-xl p-4"><div className="flex justify-between items-center mb-2"><div className="flex items-center"><span className={t.direction==='buy'?'text-[#00C853]':'text-[#FF1744]'}>{t.direction==='buy'?'📈 买入':'📉 卖出'}</span><span className="ml-2 font-medium">{t.stockName}</span></div><span className="text-[#00C853] text-sm">已成交</span></div><div className="flex justify-between text-sm text-[#B0B0B0]"><span>{t.quantity}股 @ ${t.price}</span><span>{new Date(t.createdAt).toLocaleTimeString('zh-CN')}</span></div></div>):<p className="text-[#666] text-center py-8">今日暂无交易记录</p>}
            </div>
          )}
          {activeTab === 'settings' && (
            <div className="p-4 space-y-4">
              <h2 className="text-lg font-medium mb-4">设置</h2>
              <div className="bg-[#1E1E1E] rounded-xl p-4">
                {['消息推送','交易提醒','风险预警'].map(s=><div key={s} className="flex justify-between items-center py-3 border-b border-[#2C2C2C]"><span>{s}</span><div className="w-12 h-6 bg-[#1E88E5] rounded-full relative"><div className="absolute right-1 top-1 w-4 h-4 bg-white rounded-full"></div></div></div>)}
              </div>
              <div className="bg-[#1E1E1E] rounded-xl p-4"><p className="font-medium">股疯 V1.0</p><p className="text-sm text-[#B0B0B0]">智能投资决策系统</p></div>
            </div>
          )}
        </>
      )}
      <div className="fixed bottom-0 left-0 right-0 bg-[#1E1E1E] border-t border-[#2C2C2C] px-4 py-2 pb-6">
        <div className="flex justify-around">
          {[{id:'home',icon:'🏠',label:'首页'},{id:'positions',icon:'📊',label:'持仓'},{id:'trades',icon:'📋',label:'交易'},{id:'settings',icon:'⚙️',label:'设置'}].map(t=><button key={t.id} onClick={()=>setActiveTab(t.id as any)} className={`flex flex-col items-center py-2 ${activeTab===t.id?'text-[#1E88E5]':'text-[#666]'}`}><span className="text-xl">{t.icon}</span><span className="text-xs mt-1">{t.label}</span></button>)}
        </div>
      </div>
    </div>
  )
}

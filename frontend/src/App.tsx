import { useState } from 'react'
import Dashboard from './pages/Dashboard'
import Signals from './pages/Signals'
import Backtest from './pages/Backtest'

// 三个核心功能Tab
type TabType = 'strategy' | 'opportunity' | 'backtest'

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('strategy')

  const tabs = [
    { id: 'strategy' as const, label: '🎯 策略运行', icon: '🎯' },
    { id: 'opportunity' as const, label: '💡 机会管理', icon: '💡' },
    { id: 'backtest' as const, label: '📊 策略回测', icon: '📊' },
  ]

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      {/* 顶部导航栏 */}
      <header className="bg-gray-800 border-b border-gray-700 px-6 py-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold flex items-center gap-2">
            📈 股疯
          </h1>
          
          {/* 三个核心功能Tab切换 */}
          <nav className="flex gap-1 bg-gray-900 rounded-lg p-1">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                  activeTab === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </nav>
          
          <div className="text-sm text-gray-500">
            v1.0
          </div>
        </div>
      </header>

      {/* 主内容区 */}
      <main className="p-4">
        {activeTab === 'strategy' && <Dashboard />}
        {activeTab === 'opportunity' && <Signals />}
        {activeTab === 'backtest' && <Backtest />}
      </main>
    </div>
  )
}

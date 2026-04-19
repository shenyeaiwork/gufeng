/**
 * 模拟盘配置 - 总经理决策
 * 更新时间: 2026-03-01
 */

// A股标的池
export const CN_STOCKS = [
  { code: '600519.SH', name: '贵州茅台', strategy: 'blue_chip_grid', allocation: 200000, gridSpacing: 0.04 },
  { code: '000858.SZ', name: '五粮液', strategy: 'blue_chip_grid', allocation: 150000, gridSpacing: 0.04 },
  { code: '300750.SZ', name: '宁德时代', strategy: 'trend_follow', allocation: 200000, stopLoss: 0.12 },
  { code: '600036.SH', name: '招商银行', strategy: 'blue_chip_grid', allocation: 150000, gridSpacing: 0.03 },
  { code: '600900.SH', name: '长江电力', strategy: 'blue_chip_grid', allocation: 150000, gridSpacing: 0.03 },
  { code: '002594.SZ', name: '比亚迪', strategy: 'trend_follow', allocation: 150000, stopLoss: 0.12 },
]

// 美股标的池
export const US_STOCKS = [
  { code: 'NVDA.US', name: '英伟达', strategy: 'buy_write', allocation: 20000, callOTM: 0.02 },
  { code: 'GOOGL.US', name: '谷歌', strategy: 'buy_write', allocation: 15000, callOTM: 0.02 },
  { code: 'AAPL.US', name: '苹果', strategy: 'buy_write', allocation: 10000, callOTM: 0.02 },
  { code: 'TSLA.US', name: '特斯拉', strategy: 'covered_call', allocation: 5000, callOTM: 0.05 },
]

// 模拟价格（实际应从API获取）
export const MOCK_PRICES: Record<string, number> = {
  '600519.SH': 1450,
  '000858.SZ': 140,
  '300750.SZ': 180,
  '600036.SH': 38,
  '600900.SH': 26,
  '002594.SZ': 280,
  'NVDA.US': 1177,
  'GOOGL.US': 175,
  'AAPL.US': 241,
  'TSLA.US': 290,
}

// 获取模拟价格（带波动）
export function getMockPrice(code: string): number {
  const basePrice = MOCK_PRICES[code] || 100
  const change = (Math.random() - 0.5) * 0.02 // ±1%
  return basePrice * (1 + change)
}

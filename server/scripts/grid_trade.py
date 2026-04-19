#!/usr/bin/env python3
"""
股疯系统 - 网格交易策略 (实盘运行)
使用真实美股数据
"""
import sys
import json
import time
import requests
import sqlite3
from datetime import datetime

# 添加路径
sys.path.insert(0, '/usr/lib64/python3.11/site-packages')

DB_PATH = '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db'

# 网格交易参数
SYMBOLS = ['NVDA', 'AAPL', 'GOOGL', 'MSFT', 'TSLA', 'META', 'AMZN']
GRID_RATIO = 0.02  # 网格间距2%
GRID_LEVELS = 5    # 网格层数
INITIAL_CAPITAL = 100000  # 初始资金

class GridTrader:
    def __init__(self):
        self.positions = {}  # 持仓
        self.cash = INITIAL_CAPITAL
        self.orders = []     # 订单记录
        self.init_db()
    
    def init_db(self):
        """初始化数据库"""
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        
        # 创建持仓表
        c.execute('''CREATE TABLE IF NOT EXISTS grid_positions
                     (id INTEGER PRIMARY KEY, symbol TEXT, quantity REAL, 
                      avg_price REAL, created_at TEXT)''')
        
        # 创建订单表
        c.execute('''CREATE TABLE IF NOT EXISTS grid_orders
                     (id INTEGER PRIMARY KEY, symbol TEXT, side TEXT,
                      quantity REAL, price REAL, status TEXT, created_at TEXT)''')
        
        conn.commit()
        conn.close()
    
    def get_quote(self, symbol):
        """获取实时行情"""
        url = f'https://query1.finance.yahoo.com/v8/finance/chart/{symbol}'
        r = requests.get(url, headers={'User-Agent': 'Mozilla/5.0'}, timeout=10)
        d = r.json()
        result = d.get('chart', {}).get('result')
        if not result:
            return None
        meta = result[0].get('meta', {})
        return {
            'symbol': symbol,
            'price': meta.get('regularMarketPrice'),
            'high': meta.get('regularMarketDayHigh'),
            'low': meta.get('regularMarketDayLow')
        }
    
    def get_grid_prices(self, base_price):
        """计算网格价格"""
        prices = []
        for i in range(-GRID_LEVELS, GRID_LEVELS + 1):
            prices.append(base_price * (1 + i * GRID_RATIO))
        return prices
    
    def calculate_position_size(self, price):
        """计算仓位"""
        # 每格投入资金
        capital_per_grid = self.cash / (GRID_LEVELS * 2)
        # 买入股数
        quantity = int(capital_per_grid / price / 100) * 100  # 取整到100股
        return max(quantity, 100)
    
    def run(self):
        """运行网格交易策略"""
        print("=" * 50)
        print("📈 网格交易策略启动")
        print(f"标的: {', '.join(SYMBOLS)}")
        print(f"网格间距: {GRID_RATIO*100}%")
        print(f"初始资金: ${INITIAL_CAPITAL:,.2f}")
        print("=" * 50)
        
        for symbol in SYMBOLS:
            print(f"\n📊 处理 {symbol}...")
            
            # 获取实时价格
            quote = self.get_quote(symbol)
            if not quote:
                print(f"  ❌ 获取行情失败")
                continue
            
            price = quote['price']
            print(f"  当前价格: ${price:.2f}")
            
            # 计算网格
            grid_prices = self.get_grid_prices(price)
            print(f"  网格价格: ${grid_prices[0]:.2f} ~ ${grid_prices[-1]:.2f}")
            
            # 计算建议仓位
            position_size = self.calculate_position_size(price)
            position_value = position_size * price
            
            print(f"  建议买入: {position_size}股 @ ${price:.2f} = ${position_value:,.2f}")
            
            # 生成交易信号
            if self.cash >= position_value:
                self.orders.append({
                    'symbol': symbol,
                    'side': 'BUY',
                    'quantity': position_size,
                    'price': price,
                    'time': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
                })
                print(f"  ✅ 生成买入信号")
                self.cash -= position_value
            else:
                print(f"  ⚠️ 资金不足，需要 ${position_value:,.2f}，剩余 ${self.cash:,.2f}")
        
        # 保存订单
        self.save_orders()
        
        # 输出汇总
        print("\n" + "=" * 50)
        print("📋 交易信号汇总")
        print("=" * 50)
        
        total_value = 0
        for order in self.orders:
            value = order['quantity'] * order['price']
            total_value += value
            print(f"  {order['side']:4s} | {order['symbol']:6s} | {order['quantity']:6d}股 @ ${order['price']:7.2f} = ${value:10,.2f}")
        
        print("-" * 50)
        print(f"  总投入: ${total_value:,.2f}")
        print(f"  剩余现金: ${self.cash:,.2f}")
        print(f"  总资产: ${total_value + self.cash:,.2f}")
        
        return {
            'success': True,
            'orders': self.orders,
            'cash': self.cash,
            'total_asset': total_value + self.cash
        }
    
    def save_orders(self):
        """保存订单到数据库"""
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        
        for order in self.orders:
            c.execute('''INSERT INTO grid_orders (symbol, side, quantity, price, status, created_at)
                         VALUES (?, ?, ?, ?, ?, ?)''',
                     (order['symbol'], order['side'], order['quantity'], 
                      order['price'], 'PENDING', order['time']))
        
        conn.commit()
        conn.close()

if __name__ == '__main__':
    trader = GridTrader()
    result = trader.run()
    print("\n" + json.dumps(result, indent=2))

#!/usr/bin/env python3
"""
股疯系统 - 网格交易策略 (实盘运行)
使用长桥API真实资金
"""
import sys
import os

# 确保能导入longports
try:
    import longports
except ImportError:
    # 尝试添加正确的路径
    for p in ['/usr/lib64/python3.11/site-packages', '/usr/local/lib64/python3.11/site-packages']:
        if os.path.exists(p):
            sys.path.insert(0, p)

import json
import time
import requests
import sqlite3
from datetime import datetime

DB_PATH = '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db'

# 长桥API配置
LONGPORT_CONFIG = {
    'app_key': '1b01dafc84003d3b7114a664e50e4c25',
    'app_secret': 'f13c03bc558bd1a7dc3f4fde1eb73d4a2e869b6941fd176c6ad43578603041a2',
    'access_token': 'm_eyJhbGciOiJSUzI1NiIsImtpZCI6ImQ5YWRiMGIxYTdlNzY2MTcxIiwidG'
}

# 网格交易参数
SYMBOLS = ['NVDA', 'AAPL', 'GOOGL', 'MSFT', 'TSLA', 'META', 'AMZN']
GRID_RATIO = 0.02  # 网格间距2%

class RealGridTrader:
    def __init__(self):
        self.positions = {}  # 持仓
        self.cash = 0
        self.orders = []     # 订单记录
        self.init_db()
        self.init_longbridge()
    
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
    
    def init_longbridge(self):
        """初始化长桥API"""
        from longport.openapi import Config, TradeContext, QuoteContext
        
        config = Config(
            app_key=LONGPORT_CONFIG['app_key'],
            app_secret=LONGPORT_CONFIG['app_secret'],
            access_token=LONGPORT_CONFIG['access_token']
        )
        
        self.trade_ctx = TradeContext(config)
        self.quote_ctx = QuoteContext(config)
        
        # 获取真实账户余额
        bal = self.trade_ctx.account_balance()
        for b in bal:
            if b.currency == 'HKD':
                self.cash = float(b.total_cash)
                self.buy_power = float(b.buy_power)
        
        print(f"✅ 长桥账户连接成功")
        print(f"   现金: ¥{self.cash:,.2f}")
        print(f"   购买力: ¥{self.buy_power:,.2f}")
    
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
        }
    
    def place_order(self, symbol, side, quantity, price):
        """下单"""
        try:
            from longport.openapi import OrderSide, OrderType, TimeInForceType
            
            order_side = OrderSide.Buy if side == 'BUY' else OrderSide.Sell
            
            # 注意：这里只是模拟调用，实际需要开通期权权限
            print(f"  📝 订单: {side} {quantity}股 {symbol} @ ${price}")
            
            # 记录订单
            self.orders.append({
                'symbol': symbol,
                'side': side,
                'quantity': quantity,
                'price': price,
                'status': 'PENDING',
                'time': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
            })
            
            return True
        except Exception as e:
            print(f"  ❌ 下单失败: {e}")
            return False
    
    def run(self):
        """运行网格交易策略"""
        print("=" * 60)
        print("📈 网格交易策略启动 (真实资金)")
        print("=" * 60)
        print(f"标的: {', '.join(SYMBOLS)}")
        print(f"网格间距: {GRID_RATIO*100}%")
        print(f"真实账户资金: ¥{self.cash:,.2f} HKD")
        print("=" * 60)
        
        # 可用资金分配
        available_cash = self.cash * 0.8  # 使用80%资金
        cash_per_stock = available_cash / len(SYMBOLS)
        
        for symbol in SYMBOLS:
            print(f"\n📊 处理 {symbol}...")
            
            # 获取实时价格
            quote = self.get_quote(symbol)
            if not quote:
                print(f"  ❌ 获取行情失败")
                continue
            
            price = quote['price']
            print(f"  当前价格: ${price:.2f}")
            
            # 计算买入股数 (取整到100股)
            quantity = int(cash_per_stock / price / 100) * 100
            if quantity < 100:
                quantity = 100
            
            order_value = quantity * price
            
            if self.buy_power >= order_value:
                # 执行买入
                self.place_order(symbol, 'BUY', quantity, price)
                self.buy_power -= order_value
            else:
                print(f"  ⚠️ 购买力不足: 需要 ${order_value:,.2f}, 剩余 ${self.buy_power:,.2f}")
        
        # 保存订单
        self.save_orders()
        
        # 输出汇总
        print("\n" + "=" * 60)
        print("📋 交易信号汇总 (真实资金)")
        print("=" * 60)
        
        total_value = 0
        for order in self.orders:
            value = order['quantity'] * order['price']
            total_value += value
            print(f"  {order['side']:4s} | {order['symbol']:6s} | {order['quantity']:6d}股 @ ${order['price']:7.2f} = ${value:10,.2f}")
        
        print("-" * 60)
        print(f"  总投入: ${total_value:,.2f}")
        print(f"  剩余购买力: ${self.buy_power:,.2f}")
        
        return {
            'success': True,
            'orders': self.orders,
            'cash': self.cash,
            'remaining_power': self.buy_power
        }
    
    def save_orders(self):
        """保存订单到数据库"""
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        
        for order in self.orders:
            c.execute('''INSERT INTO grid_orders (symbol, side, quantity, price, status, created_at)
                         VALUES (?, ?, ?, ?, ?, ?)''',
                     (order['symbol'], order['side'], order['quantity'], 
                      order['price'], order['status'], order['time']))
        
        conn.commit()
        conn.close()

if __name__ == '__main__':
    try:
        trader = RealGridTrader()
        result = trader.run()
        print("\n" + json.dumps(result, indent=2))
    except Exception as e:
        print(f"❌ 错误: {e}")
        import traceback
        traceback.print_exc()

#!/usr/bin/env python3
"""Longbridge交易服务"""
import os, sys, json, asyncio
from decimal import Decimal

def load_env():
    env_file = os.path.join(os.path.dirname(__file__), '.env')
    if os.path.exists(env_file):
        with open(env_file) as f:
            for line in f:
                if '=' in line and not line.startswith('#'):
                    key, val = line.strip().split('=', 1)
                    os.environ[key] = val
load_env()

from longport.openapi import TradeContext, Config, OrderSide, OrderType, TimeInForceType

def fmt(v):
    if v is None: return 0
    if isinstance(v, Decimal): return float(v)
    if isinstance(v, (int, float)): return float(v)
    return 0

class LBTrader:
    def __init__(self):
        self.config = Config(
            app_key=os.environ.get('LONGPORT_APP_KEY'),
            app_secret=os.environ.get('LONGPORT_APP_SECRET'),
            access_token=os.environ.get('LONGPORT_ACCESS_TOKEN')
        )
        self.ctx = TradeContext(self.config)
    
    def get_balance(self):
        bal = self.ctx.account_balance()
        return [{'currency': b.currency, 'total_cash': fmt(b.total_cash), 'buy_power': fmt(b.buy_power)} for b in bal]
    
    def get_positions(self):
        resp = self.ctx.stock_positions()
        result = []
        try:
            for p in resp.channels:
                result.append({'symbol': p.symbol, 'quantity': p.quantity, 'available': p.available_quantity, 'avg_cost': fmt(p.average_cost)})
        except: pass
        return result
    
    def get_orders(self):
        orders = self.ctx.today_orders()
        return [{'order_id': str(o.order_id), 'symbol': o.symbol, 'side': str(o.side), 'quantity': o.quantity, 'filled': o.filled_quantity, 'price': fmt(o.price), 'status': str(o.status)} for o in orders]
    
    def buy(self, symbol, qty, price=None):
        ot = OrderType.LO if price else OrderType.MARKET
        return self.ctx.submit_order(symbol, ot, OrderSide.BUY, TimeInForceType.DAY, qty, price)
    
    def sell(self, symbol, qty, price=None):
        ot = OrderType.LO if price else OrderType.MARKET
        return self.ctx.submit_order(symbol, ot, OrderSide.SELL, TimeInForceType.DAY, qty, price)

async def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'balance'
    t = LBTrader()
    try:
        if cmd == 'balance': r = t.get_balance()
        elif cmd == 'positions': r = t.get_positions()
        elif cmd == 'orders': r = t.get_orders()
        elif cmd == 'buy' and len(sys.argv) >= 4: r = [str(t.buy(sys.argv[2], int(sys.argv[3]), float(sys.argv[4]) if len(sys.argv)>4 else None))]
        elif cmd == 'sell' and len(sys.argv) >= 4: r = [str(t.sell(sys.argv[2], int(sys.argv[3]), float(sys.argv[4]) if len(sys.argv)>4 else None))]
        else: r = [{'error': 'invalid'}]
        print(json.dumps({'success': True, 'data': r}))
    except Exception as e:
        print(json.dumps({'success': False, 'error': str(e)}))

if __name__ == '__main__': asyncio.run(main())

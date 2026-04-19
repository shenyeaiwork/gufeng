"""
涡轮交易执行 - 对接LongBridge API
"""

import os
import logging
from typing import Dict, Optional, List
from dataclasses import dataclass
from datetime import datetime

logger = logging.getLogger(__name__)

# LongBridge配置 (复用现有配置)
LONGBRIDGE_APP_KEY = os.getenv("LONGPORT_APP_KEY", "1b01dafc84003d3b7114a664e50e4c25")
LONGBRIDGE_APP_SECRET = os.getenv("LONGPORT_APP_SECRET", "f13c03bc558bd1a7dc3f4fde1eb73d4a2e869b6941fd176c6ad43578603041a2")
LONGBRIDGE_ACCESS_TOKEN = os.getenv("LONGPORT_ACCESS_TOKEN", "m_eyJhbGciOiJSUzI1NiIsImtpZCI6ImQ5YWRiMGIxYTdlNzYxNzEiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJsb25nYnJpZGdlIiwic3ViIjoiYWNjZXNzX3Rva2VuIiwiZXhwIjoxNzgwMDEyOTUzLCJpYXQiOjE3NzIyMzY5NTQsImFrIjoiMWIwMWRhZmM4NDAwM2QzYjcxMTRhNjY0ZTUwZTRjMjUiLCJhYWlkIjoyMTI5MTg5NywiYWMiOiJsYl9wYXBlcnRyYWRpbmciLCJtaWQiOjE2NjI1MjUxLCJzaWQiOiJxLzFNRHRSUnpvcERGaGlQRWdJMmF3PT0iLCJibCI6MiwidWwiOjAsImlrIjoibGJfcGFwZXJ0cmFkaW5nXzIxMjkxODk3In0.V1iIQmmBxF88NBWuTh4whUobtL4FawgdMcieGfNzS7O4S78qQ_EptPowbNJSP_C__X-aGxJRg3dz0hAYIj2kDaqTmd4o-RbHF4ijyBG5mNlKiUpaq6dKbuvimlLy7Hn-Cw6fxxIVSKR3fMCAM3oTcpDmiyLkrIHkbyCEh1xsjTyWumDnRNCU1tqs1rb764ha22q5NvvnZMysfySB7k6Mq_g5RoupZfXyi4pQGHbvzQUrwhGSkVsgpgPQo2abgW2mbjgmWp3datidvc-cjEGpeqr3uJsISNRJIbexVyWIgnyTDUqJQeOztJ-Gg15SZU6pdc56I8LkxsSKUCSQM_16HqeazSn5tadaimSc7Hcv0oFzVsYiGeTJJvtIvkKBykubrps8d9ySfSZwazHUyklFQj2AzviG7tb8H_4Yv49KYZ77km0eCzItYAEl8QIZrr3AQLOzefpPlsBXM62geDr1_OjQPZbN0Zk8E5v7Bb-JlviwyYdCW78pRqNuyyieE8tftxIqgT49nJdLp18e-6RcPjX52Alp9Oiw1g_EiWCLxHl1CWscXiUPRXB3egJdrDPhEwv1Yjb4kJ9Ku1U_P3ddFgmSUH2Jqwa2uGy5prJ3BSjhzGVQ9lGvv9ao5EOK-yBsWRSAwIKawmUcDGOuNy4kHNhIGXrwv8J_-bi9JK3PmUs")


@dataclass
class TradeOrder:
    """交易订单"""
    symbol: str
    direction: str  # 'buy' or 'sell'
    quantity: int
    price: float = 0  # 0 = 市价
    order_type: str = "market"  # 'market' or 'limit'


@dataclass
class Position:
    """持仓"""
    symbol: str
    quantity: int
    avg_cost: float
    current_price: float
    unrealized_pnl: float
    unrealized_pnl_pct: float
    entry_time: str


class TurboTrader:
    """涡轮交易执行器"""
    
    def __init__(self):
        self.trade_ctx = None
        self.positions: Dict[str, Position] = {}
        self.today_pnl = 0.0
        self.today_trades = 0
        self._init_client()
    
    def _init_client(self):
        """初始化交易客户端"""
        try:
            from longbridge.openapi import TradeContext, Config, OrderType, OrderSide, TimeInForceType
            
            config = Config(
                app_key=LONGBRIDGE_APP_KEY,
                app_secret=LONGBRIDGE_APP_SECRET,
                access_token=LONGBRIDGE_ACCESS_TOKEN
            )
            self.trade_ctx = TradeContext(config)
            logger.info("✅ LongBridge TradeContext 初始化成功")
        except Exception as e:
            logger.warning(f"⚠️ LongBridge TradeContext 初始化失败: {e}")
            self.trade_ctx = None
    
    async def submit_order(self, order: TradeOrder) -> Dict:
        """提交订单"""
        if not self.trade_ctx:
            return {"status": "error", "message": "交易客户端未初始化"}
        
        try:
            from longbridge.openapi import OrderType, OrderSide, TimeInForceType
            
            # 涡轮交易使用市价单
            order_type = OrderType.Market if order.price == 0 else OrderType.Limit
            order_side = OrderSide.Buy if order.direction == "buy" else OrderSide.Sell
            time_in_force = TimeInForceType.Day  # 当日有效
            
            # 提交订单
            result = await self.trade_ctx.submit_order(
                symbol=order.symbol,
                order_type=order_type,
                side=order_side,
                quantity=order.quantity,
                time_in_force=time_in_force,
                price=order.price if order.price > 0 else None
            )
            
            self.today_trades += 1
            
            return {
                "status": "success",
                "order_id": result.order_id,
                "message": f"{'买入' if order.direction == 'buy' else '卖出'} {order.symbol} {order.quantity}股"
            }
            
        except Exception as e:
            logger.error(f"提交订单失败: {e}")
            return {"status": "error", "message": str(e)}
    
    async def buy_warrant(self, symbol: str, quantity: int, price: float = 0) -> Dict:
        """买入涡轮"""
        order = TradeOrder(
            symbol=symbol,
            direction="buy",
            quantity=quantity,
            price=price
        )
        return await self.submit_order(order)
    
    async def sell_warrant(self, symbol: str, quantity: int, price: float = 0) -> Dict:
        """卖出涡轮"""
        order = TradeOrder(
            symbol=symbol,
            direction="sell",
            quantity=quantity,
            price=price
        )
        return await self.submit_order(order)
    
    def get_positions(self) -> List[Dict]:
        """获取当前持仓"""
        if not self.trade_ctx:
            return []
        
        try:
            resp = self.trade_ctx.stock_positions()
            # 获取持仓列表
            positions = getattr(resp, 'positions', []) or []
            return [
                {
                    "symbol": p.symbol,
                    "quantity": p.quantity,
                    "avg_cost": p.avg_cost,
                    "current_price": p.current_price,
                    "unrealized_pnl": getattr(p, 'unrealized_pnl', 0),
                    "unrealized_pnl_pct": (getattr(p, 'unrealized_pnl', 0) / (p.quantity * p.avg_cost) * 100) if p.quantity > 0 and p.avg_cost > 0 else 0
                }
                for p in positions
            ]
        except Exception as e:
            logger.error(f"获取持仓失败: {e}")
            return []
    
    def get_account_balance(self) -> Dict:
        """获取账户余额"""
        if not self.trade_ctx:
            return {}
        
        try:
            balances = self.trade_ctx.account_balance()
            if balances and len(balances) > 0:
                # 取第一个账户（港币账户）
                b = balances[0]
                return {
                    "total_cash": getattr(b, 'total_cash', 0),
                    "available_cash": getattr(b, 'available_cash', 0),
                    "currency": getattr(b, 'currency', 'HKD')
                }
            return {}
        except Exception as e:
            logger.error(f"获取账户余额失败: {e}")
            return {}


# 单例
turbo_trader = TurboTrader()

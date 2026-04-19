"""
涡轮数据服务 - 对接LongBridge API
"""

import os
import logging
from typing import List, Dict, Optional
from datetime import datetime

logger = logging.getLogger(__name__)

# LongBridge API配置 (复用现有配置)
LONGBRIDGE_APP_KEY = os.getenv("LONGPORT_APP_KEY", "1b01dafc84003d3b7114a664e50e4c25")
LONGBRIDGE_APP_SECRET = os.getenv("LONGPORT_APP_SECRET", "f13c03bc558bd1a7dc3f4fde1eb73d4a2e869b6941fd176c6ad43578603041a2")
LONGBRIDGE_ACCESS_TOKEN = os.getenv("LONGPORT_ACCESS_TOKEN", "m_eyJhbGciOiJSUzI1NiIsImtpZCI6ImQ5YWRiMGIxYTdlNzYxNzEiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJsb25nYnJpZGdlIiwic3ViIjoiYWNjZXNzX3Rva2VuIiwiZXhwIjoxNzgwMDEyOTUzLCJpYXQiOjE3NzIyMzY5NTQsImFrIjoiMWIwMWRhZmM4NDAwM2QzYjcxMTRhNjY0ZTUwZTRjMjUiLCJhYWlkIjoyMTI5MTg5NywiYWMiOiJsYl9wYXBlcnRyYWRpbmciLCJtaWQiOjE2NjI1MjUxLCJzaWQiOiJxLzFNRHRSUnpvcERGaGlQRWdJMmF3PT0iLCJibCI6MiwidWwiOjAsImlrIjoibGJfcGFwZXJ0cmFkaW5nXzIxMjkxODk3In0.V1iIQmmBxF88NBWuTh4whUobtL4FawgdMcieGfNzS7O4S78qQ_EptPowbNJSP_C__X-aGxJRg3dz0hAYIj2kDaqTmd4o-RbHF4ijyBG5mNlKiUpaq6dKbuvimlLy7Hn-Cw6fxxIVSKR3fMCAM3oTcpDmiyLkrIHkbyCEh1xsjTyWumDnRNCU1tqs1rb764ha22q5NvvnZMysfySB7k6Mq_g5RoupZfXyi4pQGHbvzQUrwhGSkVsgpgPQo2abgW2mbjgmWp3datidvc-cjEGpeqr3uJsISNRJIbexVyWIgnyTDUqJQeOztJ-Gg15SZU6pdc56I8LkxsSKUCSQM_16HqeazSn5tadaimSc7Hcv0oFzVsYiGeTJJvtIvkKBykubrps8d9ySfSZwazHUyklFQj2AzviG7tb8H_4Yv49KYZ77km0eCzItYAEl8QIZrr3AQLOzefpPlsBXM62geDr1_OjQPZbN0Zk8E5v7Bb-JlviwyYdCW78pRqNuyyieE8tftxIqgT49nJdLp18e-6RcPjX52Alp9Oiw1g_EiWCLxHl1CWscXiUPRXB3egJdrDPhEwv1Yjb4kJ9Ku1U_P3ddFgmSUH2Jqwa2uGy5prJ3BSjhzGVQ9lGvv9ao5EOK-yBsWRSAwIKawmUcDGOuNy4kHNhIGXrwv8J_-bi9JK3PmUs")


class TurboDataService:
    """涡轮数据服务"""
    
    def __init__(self):
        self.quote_ctx = None
        self._init_client()
    
    def _init_client(self):
        """初始化LongBridge客户端"""
        try:
            from longbridge.openapi import QuoteContext, Config
            
            config = Config(
                app_key=LONGBRIDGE_APP_KEY,
                app_secret=LONGBRIDGE_APP_SECRET,
                access_token=LONGBRIDGE_ACCESS_TOKEN
            )
            self.quote_ctx = QuoteContext(config)
            logger.info("✅ LongBridge QuoteContext 初始化成功")
        except Exception as e:
            logger.warning(f"⚠️ LongBridge 初始化失败: {e}")
            self.quote_ctx = None
    
    async def get_warrant_quote(self, symbol: str) -> Optional[Dict]:
        """获取单个涡轮行情"""
        if not self.quote_ctx:
            return None
            
        try:
            from longbridge.openapi import WarrantQuote
            
            quote = await self.quote_ctx.warrant(symbol)
            return {
                'symbol': quote.symbol,
                'name': quote.name,
                'last_done': quote.last_done,
                'change_pct': (quote.change_pct * 100) if quote.change_pct else 0,
                'volume': quote.volume,
                'turnover': quote.turnover,
                'high': quote.high,
                'low': quote.low,
                'implied_volatility': quote.implied_volatility,
                'conversion_ratio': quote.conversion_ratio,
                'strike': quote.strike,
                'expiry': quote.expiry_date,
                'call_price': quote.call_price,
                'category': quote.category,  # 'call' or 'put'
                'issuer': quote.issuer_name,
                'last_trade_date': quote.last_trade_date
            }
        except Exception as e:
            logger.error(f"获取涡轮 {symbol} 行情失败: {e}")
            return None
    
    async def get_warrant_quotes(self, symbols: List[str]) -> List[Dict]:
        """批量获取涡轮行情"""
        quotes = []
        for symbol in symbols:
            quote = await self.get_warrant_quote(symbol)
            if quote:
                quotes.append(quote)
        return quotes
    
    async def get_stock_quote(self, symbol: str) -> Optional[Dict]:
        """获取正股行情"""
        if not self.quote_ctx:
            return None
            
        try:
            quote = await self.quote_ctx.quote(symbol)
            return {
                'symbol': quote.symbol,
                'last_done': quote.last_done,
                'change_pct': (quote.change_pct * 100) if quote.change_pct else 0,
                'volume': quote.volume,
                'turnover': quote.turnover,
                'high': quote.high,
                'low': quote.low,
                'open': quote.open,
                'prev_close': quote.prev_close
            }
        except Exception as e:
            logger.error(f"获取正股 {symbol} 行情失败: {e}")
            return None
    
    async def get_stock_realtime(self, symbols: List[str]) -> Dict[str, Dict]:
        """批量获取正股实时行情"""
        result = {}
        for symbol in symbols:
            quote = await self.get_stock_quote(symbol)
            if quote:
                result[symbol] = quote
        return result


# 涡轮筛选器
class TurboSelector:
    """涡轮筛选器"""
    
    @staticmethod
    def filter_warrants(quotes: List[Dict], criteria: Dict) -> List[Dict]:
        """
        筛选涡轮
        criteria:
        - direction: 'call' or 'put'
        - min_leverage: 最小杠杆
        - max_leverage: 最大杠杆
        - max_street_ratio: 最大街货比
        - min_expiry_days: 最小到期天数
        """
        filtered = []
        
        for quote in quotes:
            # 方向筛选
            if criteria.get('direction') and quote.get('category') != criteria['direction']:
                continue
            
            # 溢价率筛选 (如果有)
            # if criteria.get('max_premium') and quote.get('premium', 999) > criteria['max_premium']:
            #     continue
            
            # 街货比筛选
            # if criteria.get('max_street_ratio') and quote.get('street_ratio', 999) > criteria['max_street_ratio']:
            #     continue
            
            # 到期日筛选
            if criteria.get('min_expiry_days'):
                expiry = quote.get('expiry')
                if expiry:
                    days = (datetime.strptime(expiry, "%Y-%m-%d") - datetime.now()).days
                    if days < criteria['min_expiry_days']:
                        continue
            
            filtered.append(quote)
        
        # 按溢价率排序 (越低越好)
        filtered.sort(key=lambda x: x.get('implied_volatility', 999))
        
        return filtered[:10]  # 返回前10个
    
    @staticmethod
    def calculate_leverage(stock_price: float, turbo: Dict) -> float:
        """计算实际杠杆比率"""
        strike = turbo.get('strike', 0)
        conversion_ratio = turbo.get('conversion_ratio', 1)
        
        if strike <= 0:
            return 0
            
        # 杠杆 = 正股价格 / 行使价 * 换股比率
        leverage = (stock_price / strike) * conversion_ratio
        return leverage


# 单例
turbo_data = TurboDataService()
turbo_selector = TurboSelector()

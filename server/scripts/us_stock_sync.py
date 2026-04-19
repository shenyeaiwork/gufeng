#!/usr/bin/env python3
"""
美股数据同步脚本
从长桥API获取美股行情和K线数据
"""
import os
import sys
import json
import warnings
from decimal import Decimal
from datetime import datetime, timedelta, date
from longport.openapi import Config, QuoteContext, Period, AdjustType

# 抑制所有警告和权限表输出
warnings.filterwarnings('ignore')
os.environ['LONGPORT_LOG_LEVEL'] = 'ERROR'

# 切换到脚本目录
os.chdir(os.path.dirname(__file__) if '__file__' in dir() else '.')

def to_float(val):
    """转换为float"""
    if val is None:
        return None
    if isinstance(val, Decimal):
        return float(val)
    return float(val)

def to_int(val):
    """转换为int"""
    if val is None:
        return 0
    if isinstance(val, Decimal):
        return int(val)
    return int(val)

# 美股关注列表
US_STOCKS = [
    # 科技龙头
    {'symbol': 'AAPL.US', 'name': '苹果', 'industry': '科技', 'weight': 15},
    {'symbol': 'MSFT.US', 'name': '微软', 'industry': '科技', 'weight': 12},
    {'symbol': 'NVDA.US', 'name': '英伟达', 'industry': '半导体', 'weight': 10},
    {'symbol': 'GOOGL.US', 'name': '谷歌', 'industry': '科技', 'weight': 10},
    {'symbol': 'AMZN.US', 'name': '亚马逊', 'industry': '电商', 'weight': 8},
    {'symbol': 'META.US', 'name': 'Meta', 'industry': '社交', 'weight': 8},
    {'symbol': 'TSLA.US', 'name': '特斯拉', 'industry': '新能源车', 'weight': 10},
    
    # 芯片股
    {'symbol': 'AMD.US', 'name': 'AMD', 'industry': '半导体', 'weight': 5},
    {'symbol': 'INTC.US', 'name': '英特尔', 'industry': '半导体', 'weight': 3},
    
    # ETF
    {'symbol': 'QQQ.US', 'name': '纳指100ETF', 'industry': 'ETF', 'weight': 10},
    {'symbol': 'SPY.US', 'name': '标普500ETF', 'industry': 'ETF', 'weight': 5},
    {'symbol': 'VOO.US', 'name': '先锋标普500', 'industry': 'ETF', 'weight': 4},
]

def get_quote_context():
    """获取长桥API上下文"""
    import io
    from contextlib import redirect_stdout
    
    config = Config.from_env()
    
    # 捕获SDK的权限表输出
    with io.StringIO() as buf, redirect_stdout(buf):
        ctx = QuoteContext(config)
    
    return ctx

def sync_us_quotes():
    """同步美股实时行情"""
    ctx = get_quote_context()
    symbols = [s['symbol'] for s in US_STOCKS]
    
    try:
        quotes = ctx.quote(symbols)
        results = []
        
        for q in quotes:
            stock_info = next((s for s in US_STOCKS if s['symbol'] == q.symbol), {})
            
            change_pct = 0
            if q.prev_close and to_float(q.prev_close) > 0:
                change_pct = (to_float(q.last_done or 0) - to_float(q.prev_close)) / to_float(q.prev_close) * 100
            
            results.append({
                'symbol': q.symbol,
                'name': stock_info.get('name', q.symbol),
                'industry': stock_info.get('industry', ''),
                'price': to_float(q.last_done),
                'prev_close': to_float(q.prev_close),
                'open': to_float(q.open),
                'high': to_float(q.high),
                'low': to_float(q.low),
                'volume': to_int(q.volume),
                'turnover': to_float(q.turnover),
                'change_pct': round(change_pct, 2),
                'trade_status': str(q.trade_status) if q.trade_status else None,
                'timestamp': str(q.timestamp) if q.timestamp else None
            })
        
        return results
    except Exception as e:
        print(f"同步美股行情失败: {e}")
        return []

def sync_us_candlesticks(symbol, days=60):
    """同步美股K线数据"""
    ctx = get_quote_context()
    
    try:
        end_date = date.today()
        start_date = end_date - timedelta(days=days)
        
        candles = ctx.history_candlesticks_by_date(
            symbol,
            period=Period.Day,
            adjust_type=AdjustType.ForwardAdjust,
            start=start_date,
            end=end_date
        )
        
        results = []
        for c in candles:
            results.append({
                'symbol': symbol,
                'date': c.timestamp.strftime('%Y-%m-%d'),
                'open': to_float(c.open),
                'high': to_float(c.high),
                'low': to_float(c.low),
                'close': to_float(c.close),
                'volume': to_int(c.volume),
                'turnover': to_float(c.turnover)
            })
        
        return results
    except Exception as e:
        print(f"同步 {symbol} K线失败: {e}")
        return []

def main():
    """主函数"""
    import argparse
    
    parser = argparse.ArgumentParser(description='美股数据同步')
    parser.add_argument('--type', choices=['quote', 'kline', 'all'], default='quote', help='同步类型')
    parser.add_argument('--symbol', help='指定股票代码')
    parser.add_argument('--quiet', action='store_true', help='静默模式，只输出JSON')
    args = parser.parse_args()
    
    quiet = args.quiet
    
    if args.type == 'quote' or args.type == 'all':
        if not quiet:
            print("=== 同步美股行情 ===", file=sys.stderr)
        quotes = sync_us_quotes()
        print(json.dumps(quotes, indent=2, ensure_ascii=False))
        if not quiet:
            print(f"\n共 {len(quotes)} 只美股", file=sys.stderr)
    
    if args.type == 'kline' or args.type == 'all':
        if not quiet:
            print("\n=== 同步美股K线 ===", file=sys.stderr)
        symbols = [args.symbol] if args.symbol else [s['symbol'] for s in US_STOCKS[:3]]
        
        for symbol in symbols:
            if not quiet:
                print(f"\n{symbol}:", file=sys.stderr)
            klines = sync_us_candlesticks(symbol)
            if klines:
                if not quiet:
                    print(f"  获取 {len(klines)} 条K线", file=sys.stderr)
                    print(f"  最新: {klines[-1]['date']} 收盘 {klines[-1]['close']}", file=sys.stderr)
                print(json.dumps(klines))

if __name__ == '__main__':
    main()

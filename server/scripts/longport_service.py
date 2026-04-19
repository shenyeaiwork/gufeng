#!/usr/bin/env python3
"""
股疯 - 长桥 OpenAPI 数据服务
提供实时股票数据获取
"""

import os
import json
import sys
from datetime import datetime

# 设置环境变量
def load_env():
    env_file = os.path.join(os.path.dirname(__file__), '.env')
    if os.path.exists(env_file):
        with open(env_file) as f:
            for line in f:
                if '=' in line and not line.startswith('#'):
                    key, val = line.strip().split('=', 1)
                    os.environ[key] = val

load_env()

def check_config():
    required = ['LONGPORT_APP_KEY', 'LONGPORT_APP_SECRET', 'LONGPORT_ACCESS_TOKEN']
    missing = [k for k in required if not os.environ.get(k)]
    if missing:
        return {'success': False, 'error': f'缺少环境变量: {", ".join(missing)}'}
    return None

def get_realtime_quote(symbols):
    """获取实时行情"""
    err = check_config()
    if err:
        return err
    
    try:
        from longport.openapi import QuoteContext, Config
        config = Config.from_env()
        ctx = QuoteContext(config)
        
        # 转换代码格式
        formatted = []
        for s in symbols:
            if '.' not in s:
                if s.startswith('6'):
                    formatted.append(f"{s}.SH")
                else:
                    formatted.append(f"{s}.SZ")
            else:
                formatted.append(s)
        
        quotes = ctx.quote(formatted)
        
        result = []
        for q in quotes:
            result.append({
                'code': q.symbol.split('.')[0],
                'symbol': q.symbol,
                'price': float(q.last_done) if q.last_done else 0,
                'open': float(q.open) if q.open else 0,
                'high': float(q.high) if q.high else 0,
                'low': float(q.low) if q.low else 0,
                'volume': int(q.volume) if q.volume else 0,
                'turnover': float(q.turnover) if q.turnover else 0,
            })
        
        return {'success': True, 'data': result}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def get_kline(symbol, period='day', count=60, adjust_type=0):
    """获取K线数据"""
    err = check_config()
    if err:
        return err
    
    try:
        from longport.openapi import QuoteContext, Config, Period, AdjustType
        
        config = Config.from_env()
        ctx = QuoteContext(config)
        
        # 转换代码格式
        if '.' not in symbol:
            if symbol.startswith('6'):
                symbol = f"{symbol}.SH"
            else:
                symbol = f"{symbol}.SZ"
        
        # 周期映射 - 使用数字值
        period_map = {
            'day': Period.Day,
            'week': Period.Week,
            'month': Period.Month,
        }
        
        # 复权类型
        adjust_map = {
            0: AdjustType.NoAdjust,
            1: AdjustType.ForwardAdjust,
            2: AdjustType.ForwardAdjust,  # BackAdjust 不存在，用 ForwardAdjust
        }
        
        candlesticks = ctx.candlesticks(
            symbol, 
            period_map.get(period, Period.Day), 
            count,
            adjust_map.get(adjust_type, AdjustType.NoAdjust)
        )
        
        result = []
        for c in candlesticks:
            ts = c.timestamp
            if hasattr(ts, 'timestamp'):
                ts_val = int(ts.timestamp())
            else:
                ts_val = int(ts) if ts else 0
            result.append({
                'timestamp': ts_val,
                'date': datetime.fromtimestamp(ts_val).strftime('%Y-%m-%d') if ts_val else '',
                'open': float(c.open),
                'close': float(c.close),
                'high': float(c.high),
                'low': float(c.low),
                'volume': int(c.volume),
                'turnover': float(c.turnover),
            })
        
        return {'success': True, 'data': result, 'symbol': symbol}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def get_index_quote():
    """获取大盘指数"""
    err = check_config()
    if err:
        return err
    
    try:
        from longport.openapi import QuoteContext, Config
        
        config = Config.from_env()
        ctx = QuoteContext(config)
        
        # A股主要指数
        symbols = ['000001.SH', '399001.SZ', '399006.SZ']
        quotes = ctx.quote(symbols)
        
        result = {
            'shIndex': 0,
            'szIndex': 0,
            'cybIndex': 0,
        }
        
        for q in quotes:
            if '000001.SH' in q.symbol:
                result['shIndex'] = float(q.last_done) if q.last_done else 0
            elif '399001.SZ' in q.symbol:
                result['szIndex'] = float(q.last_done) if q.last_done else 0
            elif '399006.SZ' in q.symbol:
                result['cybIndex'] = float(q.last_done) if q.last_done else 0
        
        return {'success': True, 'data': result}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def get_static_info(symbols):
    """获取标的基础信息"""
    err = check_config()
    if err:
        return err
    
    try:
        from longport.openapi import QuoteContext, Config
        
        config = Config.from_env()
        ctx = QuoteContext(config)
        
        formatted = []
        for s in symbols:
            if '.' not in s:
                if s.startswith('6'):
                    formatted.append(f"{s}.SH")
                else:
                    formatted.append(f"{s}.SZ")
            else:
                formatted.append(s)
        
        infos = ctx.static(formatted)
        
        result = []
        for info in infos:
            result.append({
                'code': info.symbol.split('.')[0],
                'symbol': info.symbol,
                'name': info.name_cn,
                'exchange': info.exchange,
                'currency': info.currency,
                'lotSize': info.lot_size,
            })
        
        return {'success': True, 'data': result}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def test_connection():
    """测试连接"""
    err = check_config()
    if err:
        return err
    
    try:
        from longport.openapi import QuoteContext, Config
        
        config = Config.from_env()
        ctx = QuoteContext(config)
        
        quotes = ctx.quote(['000001.SH'])
        
        if quotes and len(quotes) > 0:
            return {
                'success': True, 
                'data': {
                    'message': '连接成功',
                    'testSymbol': '000001.SH',
                    'price': float(quotes[0].last_done) if quotes[0].last_done else 0
                }
            }
        else:
            return {'success': False, 'error': '未获取到数据'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

# 主入口
if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(json.dumps({'success': False, 'error': '需要指定命令'}))
        sys.exit(1)
    
    cmd = sys.argv[1]
    
    if cmd == 'test':
        result = test_connection()
    elif cmd == 'quote':
        symbols = sys.argv[2].split(',') if len(sys.argv) > 2 else ['000001']
        result = get_realtime_quote(symbols)
    elif cmd == 'kline':
        symbol = sys.argv[2] if len(sys.argv) > 2 else '600519'
        count = int(sys.argv[3]) if len(sys.argv) > 3 else 60
        result = get_kline(symbol, 'day', count)
    elif cmd == 'static':
        symbols = sys.argv[2].split(',') if len(sys.argv) > 2 else ['600519']
        result = get_static_info(symbols)
    elif cmd == 'index':
        result = get_index_quote()
    elif cmd == 'check':
        result = check_config() or {'success': True, 'data': '配置完整'}
    else:
        result = {'success': False, 'error': f'未知命令: {cmd}'}
    
    print(json.dumps(result, ensure_ascii=False))

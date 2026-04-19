#!/usr/bin/env python3
"""长桥OpenAPI行情服务"""
import os, sys, json

def load_env():
    env_file = os.path.join(os.path.dirname(__file__), '.env')
    if os.path.exists(env_file):
        with open(env_file) as f:
            for line in f:
                if '=' in line and not line.startswith('#'):
                    key, val = line.strip().split('=', 1)
                    os.environ[key] = val
load_env()

def get_quotes(symbols):
    try:
        from longport.openapi import QuoteContext, Config
        config = Config(
            app_key=os.environ.get('LONGPORT_APP_KEY'),
            app_secret=os.environ.get('LONGPORT_APP_SECRET'),
            access_token=os.environ.get('LONGPORT_ACCESS_TOKEN')
        )
        ctx = QuoteContext(config)
        
        # 格式化代码
        formatted = []
        for s in symbols:
            s = s.strip().upper()
            if '.' not in s:
                if s.startswith('6'): formatted.append(f"{s}.SH")
                elif s.startswith(('0','3')): formatted.append(f"{s}.SZ")
                elif s.isdigit(): formatted.append(f"{s}.HK")
                else: formatted.append(f"{s}.US")
            else: formatted.append(s)
        
        # 使用realtime_quote方法
        resp = ctx.realtime_quote(formatted)
        
        result = []
        for q in resp:
            result.append({
                'code': q.symbol,
                'symbol': q.symbol,
                'price': float(q.last_chg) if q.last_chg else 0,
                'open': float(q.open) if q.open else 0,
                'high': float(q.high) if q.high else 0,
                'low': float(q.low) if q.low else 0,
                'volume': q.volume
            })
        return {'success': True, 'data': result}
    except Exception as e:
        return {'success': False, 'error': str(e)}

if __name__ == '__main__':
    if len(sys.argv) < 3:
        print(json.dumps({'success': False, 'error': 'Usage: ... quote SYMBOL'}))
    elif sys.argv[1] == 'quote':
        result = get_quotes(sys.argv[2].split(','))
        print(json.dumps(result))

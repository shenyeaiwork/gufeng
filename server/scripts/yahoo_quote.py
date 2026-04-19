#!/usr/bin/env python3
"""
Yahoo Finance 行情获取
"""
import requests
import sys
import json

def get_quote(symbol):
    """获取股票实时价格"""
    try:
        # Yahoo Finance API
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        resp = requests.get(url, headers=headers, timeout=10)
        data = resp.json()
        
        if 'chart' in data and 'result' in data['chart'] and data['chart']['result']:
            result = data['chart']['result'][0]
            meta = result['meta']
            price = meta.get('regularMarketPrice', 0)
            change = meta.get('regularMarketChange', 0)
            change_pct = meta.get('regularMarketChangePercent', 0)
            
            return {
                'success': True,
                'data': {
                    'symbol': symbol,
                    'price': price,
                    'change': change,
                    'changePercent': change_pct,
                    'currency': meta.get('currency', 'USD')
                }
            }
        return {'success': False, 'error': 'No data'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(json.dumps({'success': False, 'error': 'Usage: python yahoo_quote.py SYMBOL'}))
        sys.exit(1)
    
    symbol = sys.argv[1].upper()
    result = get_quote(symbol)
    print(json.dumps(result))

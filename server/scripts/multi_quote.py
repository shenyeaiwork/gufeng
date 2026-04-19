#!/usr/bin/env python3
"""
多数据源行情获取
优先级: Yahoo Finance > Tushare > AkShare
"""
import requests
import json
import sys

def get_yahoo_quote(symbol):
    """Yahoo Finance (美股)"""
    try:
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}"
        resp = requests.get(url, headers={'User-Agent': 'Mozilla/5.0'}, timeout=5)
        data = resp.json()
        if data.get('chart', {}).get('result'):
            r = data['chart']['result'][0]
            meta = r['meta']
            return {
                'source': 'yahoo',
                'price': meta.get('regularMarketPrice', 0),
                'change': meta.get('regularMarketChange', 0),
                'changePercent': meta.get('regularMarketChangePercent', 0),
                'currency': meta.get('currency', 'USD')
            }
    except: pass
    return None

def get_akshare_quote(symbol):
    """AkShare (A股)"""
    try:
        import akshare as ak
        # 尝试获取实时行情
        df = ak.stock_zh_a_spot_em()
        row = df[df['代码'] == symbol.zfill(6)]
        if not row.empty:
            row = row.iloc[0]
            return {
                'source': 'akshare',
                'price': float(row['最新价']) if row['最新价'] != '-' else 0,
                'change': float(row['涨跌幅'].replace('%','')) if row['涨跌幅'] != '-' else 0,
                'changePercent': float(row['涨跌幅'].replace('%','')) if row['涨跌幅'] != '-' else 0,
                'currency': 'CNY'
            }
    except: pass
    return None

def get_tushare_quote(symbol):
    """Tushare (A股) - 需要token"""
    # Tushare需要token，这里简单返回None
    return None

if __name__ == '__main__':
    if len(sys.argv) < 3:
        print(json.dumps({'success': False, 'error': 'Usage: multi_quote.py SOURCE SYMBOL'}))
        sys.exit(1)
    
    source = sys.argv[1].lower()
    symbol = sys.argv[2].upper()
    
    result = None
    
    if source in ['us', 'yahoo', '美股']:
        result = get_yahoo_quote(symbol)
    elif source in ['cn', 'a', 'A股']:
        # 尝试多个数据源
        result = get_yahoo_quote(symbol)  # Yahoo也支持部分A股
        if not result:
            result = get_akshare_quote(symbol)
        if not result:
            result = get_tushare_quote(symbol)
    
    if result:
        print(json.dumps({'success': True, 'data': result}))
    else:
        print(json.dumps({'success': False, 'error': 'No data'}))

# 测试
print("测试Yahoo美股:")
python3 /root/.openclaw/workspace/projects/gufeng/server/scripts/multi_quote.py US PLTR

echo "---"
echo "测试AkShare A股:"
python3 /root/.openclaw/workspace/projects/gufeng/server/scripts/multi_quote.py CN 600519

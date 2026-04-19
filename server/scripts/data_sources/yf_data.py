#!/usr/bin/env python3
"""
Yahoo Finance 美股数据获取
"""
import sys
import json
import yfinance as yf

def get_quote(symbol):
    """获取单只股票行情"""
    try:
        ticker = yf.Ticker(symbol)
        info = ticker.info
        
        result = {
            'symbol': symbol,
            'name': info.get('shortName', info.get('longName', symbol)),
            'price': info.get('currentPrice', info.get('previousClose', 0)),
            'change': info.get('currentPrice', 0) - info.get('previousClose', 0) if info.get('currentPrice') and info.get('previousClose') else None,
            'change_pct': ((info.get('currentPrice', 0) - info.get('previousClose', 0)) / info.get('previousClose', 1) * 100) if info.get('previousClose') else None,
            'open': info.get('open'),
            'high': info.get('dayHigh'),
            'low': info.get('dayLow'),
            'volume': info.get('volume'),
            'market_cap': info.get('marketCap'),
            'pe': info.get('trailingPE'),
            'dividend_yield': info.get('dividendYield'),
            '52w_high': info.get('fiftyTwoWeekHigh'),
            '52w_low': info.get('fiftyTwoWeekLow'),
            'currency': info.get('currency', 'USD')
        }
        print(json.dumps({'success': True, 'data': result}))
    except Exception as e:
        print(json.dumps({'success': False, 'error': str(e)}))

def get_quotes(symbols):
    """批量获取股票行情"""
    try:
        tickers = yf.Tickers(' '.join(symbols))
        results = []
        
        for symbol in symbols:
            try:
                ticker = tickers.tickers[symbol]
                info = ticker.info
                
                result = {
                    'symbol': symbol,
                    'name': info.get('shortName', info.get('longName', symbol)),
                    'price': info.get('currentPrice', info.get('previousClose', 0)),
                    'change': info.get('currentPrice', 0) - info.get('previousClose', 0) if info.get('currentPrice') and info.get('previousClose') else None,
                    'change_pct': ((info.get('currentPrice', 0) - info.get('previousClose', 0)) / info.get('previousClose', 1) * 100) if info.get('previousClose') else None,
                    'high': info.get('dayHigh'),
                    'low': info.get('dayLow'),
                    'volume': info.get('volume'),
                    'currency': info.get('currency', 'USD')
                }
                results.append(result)
            except Exception as e:
                results.append({'symbol': symbol, 'error': str(e)})
        
        print(json.dumps({'success': True, 'data': results}))
    except Exception as e:
        print(json.dumps({'success': False, 'error': str(e)}))

def get_history(symbol, period='1y'):
    """获取历史K线"""
    try:
        ticker = yf.Ticker(symbol)
        hist = ticker.history(period=period)
        
        if hist.empty:
            print(json.dumps({'success': False, 'error': 'No data'}))
            return
        
        data = []
        for idx, row in hist.iterrows():
            data.append({
                'date': idx.strftime('%Y-%m-%d'),
                'open': float(row['Open']),
                'high': float(row['High']),
                'low': float(row['Low']),
                'close': float(row['Close']),
                'volume': int(row['Volume'])
            })
        
        print(json.dumps({'success': True, 'data': data}))
    except Exception as e:
        print(json.dumps({'success': False, 'error': str(e)}))

if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'help'
    symbol = sys.argv[2] if len(sys.argv) > 2 else ''
    
    if cmd == 'quote' and symbol:
        get_quote(symbol)
    elif cmd == 'quotes' and len(sys.argv) > 2:
        symbols = sys.argv[2].split(',')
        get_quotes(symbols)
    elif cmd == 'history' and symbol:
        period = sys.argv[3] if len(sys.argv) > 3 else '1y'
        get_history(symbol, period)
    else:
        print(json.dumps({'error': 'Usage: yf_data.py [quote|quotes|history] symbol[s] [period]'}))

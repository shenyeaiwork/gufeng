#!/usr/bin/env python3
"""
Alpha Vantage 美股数据获取
API文档: https://www.alphavantage.co/documentation/
"""
import sys
import json
import urllib.request
import urllib.parse

API_KEY = 'XNT2M0OI6F8IY18F'
BASE_URL = 'https://www.alphavantage.co/query'

def fetch(function_name, **params):
    """通用API调用"""
    params['apikey'] = API_KEY
    params['function'] = function_name
    
    url = BASE_URL + '?' + urllib.parse.urlencode(params)
    
    try:
        with urllib.request.urlopen(url, timeout=30) as response:
            data = json.loads(response.read().decode())
        return data
    except Exception as e:
        return {'error': str(e)}

def get_quote(symbol):
    """获取实时报价 - GLOBAL_QUOTE"""
    data = fetch('GLOBAL_QUOTE', symbol=symbol)
    
    if 'Global Quote' in data and data['Global Quote']:
        quote = data['Global Quote']
        result = {
            'symbol': quote.get('01. symbol', symbol),
            'price': float(quote.get('05. price', 0)),
            'change': float(quote.get('09. change', 0)),
            'change_pct': float(quote.get('10. change %', '0').replace('%', '')),
            'volume': int(quote.get('06. volume', 0)),
            'open': float(quote.get('02. open', 0)),
            'high': float(quote.get('03. high', 0)),
            'low': float(quote.get('04. low', 0)),
            'previous_close': float(quote.get('08. previous close', 0)),
        }
        return {'success': True, 'data': result}
    elif 'Note' in data:
        return {'success': False, 'error': 'API调用次数限制', 'detail': data.get('Note')}
    elif 'Error Message' in data:
        return {'success': False, 'error': data.get('Error Message')}
    else:
        return {'success': False, 'error': '未知错误', 'raw': data}

def get_daily(symbol, outputsize='compact'):
    """获取日K线 - TIME_SERIES_DAILY"""
    data = fetch('TIME_SERIES_DAILY', symbol=symbol, outputsize=outputsize)
    
    if 'Time Series (Daily)' in data:
        time_series = data['Time Series (Daily)']
        results = []
        for date, values in time_series.items():
            results.append({
                'date': date,
                'open': float(values.get('1. open', 0)),
                'high': float(values.get('2. high', 0)),
                'low': float(values.get('3. low', 0)),
                'close': float(values.get('4. close', 0)),
                'volume': int(values.get('5. volume', 0))
            })
        return {'success': True, 'data': results}
    elif 'Note' in data:
        return {'success': False, 'error': 'API调用次数限制', 'detail': data.get('Note')}
    else:
        return {'success': False, 'error': '获取失败', 'raw': data}

def get_company_overview(symbol):
    """获取公司基本信息 - COMPANY_OVERVIEW"""
    data = fetch('COMPANY_OVERVIEW', symbol=symbol)
    
    if 'Name' in data:
        result = {
            'name': data.get('Name'),
            'description': data.get('Description'),
            'exchange': data.get('Exchange'),
            'sector': data.get('Sector'),
            'industry': data.get('Industry'),
            'market_cap': data.get('MarketCapitalization'),
            'pe_ratio': data.get('PERatio'),
            'eps': data.get('EPS'),
            'dividend_yield': data.get('DividendYield'),
            '52w_high': data.get('52WeekHigh'),
            '52w_low': data.get('52WeekLow'),
            'beta': data.get('Beta'),
        }
        return {'success': True, 'data': result}
    elif 'Note' in data:
        return {'success': False, 'error': 'API调用次数限制'}
    else:
        return {'success': False, 'error': '获取失败'}

def get_earnings(symbol):
    """获取财报数据 - EARNINGS"""
    data = fetch('EARNINGS', symbol=symbol)
    
    if 'quarterlyEarnings' in data:
        return {'success': True, 'data': data['quarterlyEarnings']}
    else:
        return {'success': False, 'error': '获取失败'}

def get_sma(symbol, interval='daily', time_period=50, series_type='close'):
    """获取SMA技术指标"""
    data = fetch('SMA', symbol=symbol, interval=interval, time_period=time_period, series_type=series_type)
    
    if 'Technical Analysis: SMA' in data:
        results = []
        for date, values in data['Technical Analysis: SMA'].items():
            results.append({
                'date': date,
                'sma': float(values.get('SMA', 0))
            })
        return {'success': True, 'data': results}
    else:
        return {'success': False, 'error': '获取失败'}

def get_rsi(symbol, interval='daily', time_period=14, series_type='close'):
    """获取RSI技术指标"""
    data = fetch('RSI', symbol=symbol, interval=interval, time_period=time_period, series_type=series_type)
    
    if 'Technical Analysis: RSI' in data:
        results = []
        for date, values in data['Technical Analysis: RSI'].items():
            results.append({
                'date': date,
                'rsi': float(values.get('RSI', 0))
            })
        return {'success': True, 'data': results}
    else:
        return {'success': False, 'error': '获取失败'}

def get_macd(symbol, interval='daily', fastperiod=12, slowperiod=26, signalperiod=9, series_type='close'):
    """获取MACD技术指标"""
    data = fetch('MACD', symbol=symbol, interval=interval, fastperiod=fastperiod, slowperiod=slowperiod, 
                 signalperiod=signalperiod, series_type=series_type)
    
    if 'Technical Analysis: MACD' in data:
        results = []
        for date, values in data['Technical Analysis: MACD'].items():
            results.append({
                'date': date,
                'macd': float(values.get('MACD', 0)),
                'signal': float(values.get('MACD_Signal', 0)),
                'histogram': float(values.get('MACD_Hist', 0))
            })
        return {'success': True, 'data': results}
    else:
        return {'success': False, 'error': '获取失败'}

if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'help'
    symbol = sys.argv[2] if len(sys.argv) > 2 else ''
    
    if cmd == 'quote' and symbol:
        result = get_quote(symbol)
    elif cmd == 'daily' and symbol:
        result = get_daily(symbol)
    elif cmd == 'overview' and symbol:
        result = get_company_overview(symbol)
    elif cmd == 'earnings' and symbol:
        result = get_earnings(symbol)
    elif cmd == 'sma' and symbol:
        result = get_sma(symbol)
    elif cmd == 'rsi' and symbol:
        result = get_rsi(symbol)
    elif cmd == 'macd' and symbol:
        result = get_macd(symbol)
    else:
        result = {'error': '用法: av_data.py [quote|daily|overview|earnings|sma|rsi|macd] symbol'}
    
    print(json.dumps(result))

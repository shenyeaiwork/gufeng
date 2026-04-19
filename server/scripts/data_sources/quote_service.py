#!/usr/bin/env python3
"""
长桥证券 API 服务 - 使用 CLI
支持：行情、持仓、余额、交易
"""
import sys
import os
import json
import subprocess

# Token 文件路径
TOKEN_FILE = os.path.expanduser("~/.longbridge/openapi/tokens/fd52fbc5-02a9-47f5-ad30-0842c841aae9")

def log(msg):
    """日志输出到 stderr"""
    print(msg, file=sys.stderr)

def load_token():
    """加载 OAuth token"""
    try:
        with open(TOKEN_FILE) as f:
            data = json.load(f)
            return data.get('access_token')
    except:
        return None

def get_quote_cli(symbols):
    """使用 CLI 获取行情"""
    try:
        result = subprocess.run(
            ['longbridge', 'quote', '--format', 'json'] + symbols,
            capture_output=True, text=True, timeout=30,
            cwd=os.path.expanduser("~")
        )
        
        if result.returncode != 0:
            return None, result.stderr
        
        data = json.loads(result.stdout)
        return data, None
    except Exception as e:
        return None, str(e)

def normalize_symbol(sym):
    """标准化股票代码"""
    sym = sym.strip().upper()
    if '.' in sym:
        return sym
    if sym.startswith('6'):
        return f"{sym}.SH"
    elif sym.startswith(('0', '3')):
        return f"{sym}.SZ"
    elif sym.isdigit():
        return f"{sym}.HK"
    else:
        return f"{sym}.US"

def get_quote(symbol):
    """获取单只股票行情"""
    symbols = [normalize_symbol(symbol)]
    data, error = get_quote_cli(symbols)
    
    if error or not data:
        return {'success': False, 'error': error or 'No data'}
    
    if isinstance(data, list) and len(data) > 0:
        item = data[0]
        last = float(item.get('last', 0) or 0)
        prev = float(item.get('prev_close', 0) or 0)
        change = last - prev
        change_pct = (change / prev * 100) if prev else 0
        
        # 判断市场
        market = 'US'
        if '.HK' in symbol:
            market = 'HK'
        elif '.SH' in symbol or '.SZ' in symbol:
            market = 'CN'
        
        return {
            'success': True,
            'data': {
                'symbol': symbol,
                'price': last,
                'change': round(change, 2),
                'change_pct': round(change_pct, 2),
                'high': float(item.get('high', 0) or 0),
                'low': float(item.get('low', 0) or 0),
                'open': float(item.get('open', 0) or 0),
                'volume': item.get('volume', 0),
                'turnover': float(item.get('turnover', 0) or 0),
                'market': market
            },
            'source': 'longbridge'
        }
    
    return {'success': False, 'error': 'Parse error'}

def get_quotes(symbols):
    """批量获取行情"""
    normalized = [normalize_symbol(s) for s in symbols]
    data, error = get_quote_cli(normalized)
    
    if error or not data:
        return {'success': False, 'error': error or 'No data'}
    
    results = []
    if isinstance(data, list):
        for item in data:
            last = float(item.get('last', 0) or 0)
            prev = float(item.get('prev_close', 0) or 0)
            change = last - prev
            change_pct = (change / prev * 100) if prev else 0
            
            sym = item.get('symbol', '')
            market = 'US'
            if '.HK' in sym:
                market = 'HK'
            elif '.SH' in sym:
                market = 'CN'
            elif '.SZ' in sym:
                market = 'CN'
            
            results.append({
                'symbol': sym,
                'price': last,
                'change': round(change, 2),
                'change_pct': round(change_pct, 2),
                'high': float(item.get('high', 0) or 0),
                'low': float(item.get('low', 0) or 0),
                'open': float(item.get('open', 0) or 0),
                'volume': item.get('volume', 0),
                'turnover': float(item.get('turnover', 0) or 0),
                'market': market
            })
    
    return {'success': True, 'data': results, 'source': 'longbridge'}

def get_account_info():
    """获取账户信息"""
    try:
        result = subprocess.run(
            ['longbridge', 'assets', '--format', 'json'],
            capture_output=True, text=True, timeout=30,
            cwd=os.path.expanduser("~")
        )
        
        if result.returncode != 0:
            return {'success': False, 'error': result.stderr}
        
        data = json.loads(result.stdout)
        return {'success': True, 'data': data, 'source': 'longbridge'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def get_positions():
    """获取持仓"""
    try:
        result = subprocess.run(
            ['longbridge', 'positions', '--format', 'json'],
            capture_output=True, text=True, timeout=30,
            cwd=os.path.expanduser("~")
        )
        
        if result.returncode != 0:
            return {'success': False, 'error': result.stderr}
        
        data = json.loads(result.stdout)
        return {'success': True, 'data': data, 'source': 'longbridge'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'help'
    
    if cmd == 'quote':
        sym = sys.argv[2] if len(sys.argv) > 2 else 'AAPL'
        print(json.dumps(get_quote(sym), ensure_ascii=False))
    
    elif cmd == 'quotes':
        symbols = sys.argv[2].split(',') if len(sys.argv) > 2 else ['AAPL', 'NVDA']
        print(json.dumps(get_quotes(symbols), ensure_ascii=False))
    
    elif cmd == 'account' or cmd == 'account_info':
        print(json.dumps(get_account_info(), ensure_ascii=False))
    
    elif cmd == 'positions':
        print(json.dumps(get_positions(), ensure_ascii=False))
    
    elif cmd == 'help':
        print("Usage: python3 quote_service.py <command> [args]")
        print("Commands: quote SYMBOL, quotes SYMBOLS, account, positions")
    else:
        print(json.dumps({'success': False, 'error': f'Unknown command: {cmd}'}))

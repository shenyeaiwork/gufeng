#!/usr/bin/env python3
"""
长桥行情服务 - 使用 CLI
"""
import os
import sys
import json
import subprocess

def get_quotes(symbols):
    """使用 longbridge CLI 获取行情"""
    try:
        # 格式化代码
        formatted = []
        for s in symbols:
            s = s.strip().upper()
            if '.' not in s:
                if s.startswith('6'):
                    formatted.append(f"{s}.SH")
                elif s.startswith(('0', '3')):
                    formatted.append(f"{s}.SZ")
                elif s.isdigit():
                    formatted.append(f"{s}.HK")
                else:
                    formatted.append(f"{s}.US")
            else:
                formatted.append(s)
        
        # 调用 CLI (从 home 目录执行以确保 token 路径正确)
        result = subprocess.run(
            ['longbridge', 'quote', '--format', 'json'] + formatted,
            capture_output=True, text=True, timeout=30,
            cwd=os.path.expanduser("~")  # 切换到 home 目录
        )
        
        if result.returncode != 0:
            return {'success': False, 'error': result.stderr}
        
        data = json.loads(result.stdout)
        
        quotes = []
        for item in data:
            last = float(item.get('last', 0) or 0)
            prev_close = float(item.get('prev_close', 0) or 0)
            change = last - prev_close
            change_rate = (change / prev_close * 100) if prev_close else 0
            
            quotes.append({
                'code': item.get('symbol', ''),
                'symbol': item.get('symbol', ''),
                'price': last,
                'open': float(item.get('open', 0) or 0),
                'high': float(item.get('high', 0) or 0),
                'low': float(item.get('low', 0) or 0),
                'volume': item.get('volume', 0),
                'turnover': float(item.get('turnover', 0) or 0),
                'change': change,
                'change_rate': round(change_rate, 2),
                'prev_close': prev_close,
            })
        
        return {'success': True, 'data': quotes}
    
    except Exception as e:
        return {'success': False, 'error': str(e)}

if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'quote'
    
    if cmd == 'quote' and len(sys.argv) > 2:
        symbols = sys.argv[2].split(',')
        result = get_quotes(symbols)
        print(json.dumps(result, ensure_ascii=False))
    else:
        print(json.dumps({'success': False, 'error': f'Usage: {sys.argv[0]} quote SYMBOLS'}))

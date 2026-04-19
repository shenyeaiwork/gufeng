#!/usr/bin/env python3
"""
股疯 - AkShare 数据服务
提供实时股票数据获取
"""

import akshare as ak
import json
import sys
from datetime import datetime

def get_stock_list():
    """获取A股股票列表"""
    try:
        df = ak.stock_zh_a_spot_em()
        stocks = []
        for _, row in df.head(100).iterrows():  # 取前100只
            stocks.append({
                'code': row['代码'],
                'name': row['名称'],
                'price': float(row['最新价']) if row['最新价'] else 0,
                'change': float(row['涨跌幅']) if row['涨跌幅'] else 0,
                'volume': float(row['成交量']) if row['成交量'] else 0,
                'amount': float(row['成交额']) if row['成交额'] else 0,
                'pe': float(row['市盈率-动态']) if row['市盈率-动态'] else None,
                'pb': float(row['市净率']) if row['市净率'] else None,
                'marketCap': float(row['总市值']) / 100000000 if row['总市值'] else None,  # 转为亿
            })
        return {'success': True, 'data': stocks}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def get_index():
    """获取大盘指数"""
    try:
        df = ak.stock_zh_index_spot_em(symbol="上证系列指数")
        sh_index = df[df['代码'] == '000001']
        
        df2 = ak.stock_zh_index_spot_em(symbol="深证系列指数")
        sz_index = df2[df2['代码'] == '399001']
        cyb_index = df2[df2['代码'] == '399006']
        
        result = {
            'shIndex': float(sh_index['最新价'].values[0]) if len(sh_index) > 0 else 0,
            'szIndex': float(sz_index['最新价'].values[0]) if len(sz_index) > 0 else 0,
            'cybIndex': float(cyb_index['最新价'].values[0]) if len(cyb_index) > 0 else 0,
        }
        return {'success': True, 'data': result}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def get_kline(code, days=60):
    """获取K线数据"""
    try:
        # 判断市场
        if code.startswith('6'):
            symbol = f"sh{code}"
        else:
            symbol = f"sz{code}"
        
        df = ak.stock_zh_a_hist(symbol=symbol, period="daily", adjust="qfq")
        
        # 取最近N天
        df = df.tail(days)
        
        klines = []
        for _, row in df.iterrows():
            klines.append({
                'date': str(row['日期']),
                'open': float(row['开盘']),
                'close': float(row['收盘']),
                'high': float(row['最高']),
                'low': float(row['最低']),
                'volume': float(row['成交量']),
                'amount': float(row['成交额']) if row['成交额'] else 0,
            })
        return {'success': True, 'data': klines}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def get_realtime_quote(codes):
    """获取实时行情"""
    try:
        df = ak.stock_zh_a_spot_em()
        quotes = []
        for code in codes:
            row = df[df['代码'] == code]
            if len(row) > 0:
                r = row.iloc[0]
                quotes.append({
                    'code': code,
                    'name': r['名称'],
                    'price': float(r['最新价']) if r['最新价'] else 0,
                    'open': float(r['今开']) if r['今开'] else 0,
                    'high': float(r['最高']) if r['最高'] else 0,
                    'low': float(r['最低']) if r['最低'] else 0,
                    'volume': float(r['成交量']) if r['成交量'] else 0,
                    'change': float(r['涨跌幅']) if r['涨跌幅'] else 0,
                    'changeAmt': float(r['涨跌额']) if r['涨跌额'] else 0,
                })
        return {'success': True, 'data': quotes}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def get_north_flow():
    """获取北向资金"""
    try:
        df = ak.stock_hsgt_north_net_flow_in_em()
        latest = df.iloc[-1]
        return {
            'success': True, 
            'data': {
                'date': str(latest['日期']),
                'netFlow': float(latest['当日净流入']) if latest['当日净流入'] else 0,
            }
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

def get_market_brief():
    """获取完整市场简报"""
    try:
        # 大盘指数
        index_data = get_index()
        
        # 北向资金
        north_data = get_north_flow()
        
        # 涨跌统计
        df = ak.stock_zh_a_spot_em()
        up_count = len(df[df['涨跌幅'] > 0])
        down_count = len(df[df['涨跌幅'] < 0])
        limit_up = len(df[df['涨跌幅'] >= 9.9])
        limit_down = len(df[df['涨跌幅'] <= -9.9])
        
        brief = {
            'date': datetime.now().strftime('%Y-%m-%d'),
            'shIndex': index_data['data']['shIndex'] if index_data['success'] else 0,
            'szIndex': index_data['data']['szIndex'] if index_data['success'] else 0,
            'cybIndex': index_data['data']['cybIndex'] if index_data['success'] else 0,
            'upCount': up_count,
            'downCount': down_count,
            'limitUp': limit_up,
            'limitDown': limit_down,
            'northMoney': north_data['data']['netFlow'] if north_data['success'] else 0,
        }
        return {'success': True, 'data': brief}
    except Exception as e:
        return {'success': False, 'error': str(e)}

# 主入口
if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(json.dumps({'success': False, 'error': '需要指定命令'}))
        sys.exit(1)
    
    cmd = sys.argv[1]
    
    if cmd == 'stock_list':
        result = get_stock_list()
    elif cmd == 'index':
        result = get_index()
    elif cmd == 'kline':
        code = sys.argv[2] if len(sys.argv) > 2 else '000001'
        days = int(sys.argv[3]) if len(sys.argv) > 3 else 60
        result = get_kline(code, days)
    elif cmd == 'quote':
        codes = sys.argv[2].split(',') if len(sys.argv) > 2 else ['000001']
        result = get_realtime_quote(codes)
    elif cmd == 'north':
        result = get_north_flow()
    elif cmd == 'brief':
        result = get_market_brief()
    else:
        result = {'success': False, 'error': f'未知命令: {cmd}'}
    
    print(json.dumps(result, ensure_ascii=False))

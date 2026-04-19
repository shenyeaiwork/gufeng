#!/usr/bin/env python3
"""
美股3年历史数据获取脚本
使用yfinance API获取美股K线数据
"""
import json
from datetime import datetime
import yfinance as yf

# 美股标的池 - 科技龙头 + 蓝筹
US_STOCKS = [
    # 科技七巨头 (Magnificent 7)
    ('AAPL', '苹果'),
    ('MSFT', '微软'),
    ('GOOGL', '谷歌'),
    ('AMZN', '亚马逊'),
    ('NVDA', '英伟达'),
    ('TSLA', '特斯拉'),
    ('META', 'Meta'),
    
    # 金融
    ('JPM', '摩根大通'),
    ('BAC', '美国银行'),
    ('GS', '高盛'),
    
    # 消费
    ('WMT', '沃尔玛'),
    ('PG', '宝洁'),
    ('KO', '可口可乐'),
    ('MCD', '麦当劳'),
    ('NKE', '耐克'),
    
    # 医疗
    ('JNJ', '强生'),
    ('UNH', '联合健康'),
    ('PFE', '辉瑞'),
    
    # 工业
    ('BA', '波音'),
    ('CAT', '卡特彼勒'),
]

def fetch_us_kline(symbol, name, start_date='2023-03-01', end_date='2026-02-27'):
    """获取美股K线数据"""
    try:
        print(f"  获取 {symbol} ({name})...", end=' ')
        
        # 使用yfinance获取数据
        ticker = yf.Ticker(symbol)
        df = ticker.history(start=start_date, end=end_date, auto_adjust=True)
        
        if df.empty:
            print("❌ 无数据")
            return None
        
        klines = []
        for index, row in df.iterrows():
            klines.append({
                'timestamp': int(index.timestamp()),
                'date': index.strftime('%Y-%m-%d'),
                'open': float(row['Open']),
                'close': float(row['Close']),
                'high': float(row['High']),
                'low': float(row['Low']),
                'volume': int(row['Volume']),
                'turnover': float(row['Volume'] * row['Close'])
            })
        
        if klines:
            print(f"✓ {len(klines)}条 ({klines[0]['date']} ~ {klines[-1]['date']})")
        else:
            print("❌ 无有效数据")
        
        return klines
        
    except Exception as e:
        print(f"❌ 错误: {e}")
        return None

def main():
    print("========== 开始获取美股3年历史数据 ==========\n")
    
    start_date = '2023-03-01'
    end_date = '2026-02-28'
    
    print(f"数据范围: {start_date} ~ {end_date}")
    print(f"股票数量: {len(US_STOCKS)}只\n")
    
    results = []
    total_klines = 0
    
    for i, (symbol, name) in enumerate(US_STOCKS, 1):
        print(f"[{i}/{len(US_STOCKS)}]", end='')
        
        klines = fetch_us_kline(symbol, name, start_date, end_date)
        
        if klines and len(klines) > 0:
            # 保存到文件
            filename = f'/tmp/us_kline_{symbol}.json'
            with open(filename, 'w') as f:
                json.dump(klines, f)
            
            results.append({
                'symbol': symbol,
                'name': name,
                'count': len(klines),
                'start': klines[0]['date'],
                'end': klines[-1]['date'],
                'file': filename
            })
            total_klines += len(klines)
        
        import time
        time.sleep(0.1)
    
    # 保存汇总
    summary = {
        'total_stocks': len(results),
        'total_klines': total_klines,
        'period': f'{start_date} ~ {end_date}',
        'stocks': results
    }
    
    with open('/tmp/us_kline_summary.json', 'w') as f:
        json.dump(summary, f, indent=2)
    
    print(f"\n========== 获取完成 ==========")
    print(f"成功: {len(results)}/{len(US_STOCKS)}只股票")
    print(f"K线总数: {total_klines}条")
    print(f"汇总文件: /tmp/us_kline_summary.json")

if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""
股疯 - 导入3年历史数据到数据库
"""

import os
import sys
import json
import sqlite3
from datetime import datetime

DB_PATH = '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db'

def import_to_database():
    """导入3年历史数据到SQLite数据库"""
    
    print("开始导入3年历史数据到数据库...")
    
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # 获取所有股票代码
    cursor.execute("SELECT id, code FROM Stock")
    stocks = {code: stock_id for stock_id, code in cursor.fetchall()}
    
    # 创建缺失的股票
    stock_files = [f for f in os.listdir('/tmp') if f.startswith('kline_3years_')]
    
    imported_stocks = 0
    imported_klines = 0
    skipped_klines = 0
    
    for filename in stock_files:
        code = filename.replace('kline_3years_', '').replace('.json', '')
        
        # 如果股票不存在，创建它
        if code not in stocks:
            market = 'sh' if code.startswith('6') else 'sz'
            cursor.execute(
                "INSERT INTO Stock (code, name, market, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)",
                (code, code, market, datetime.now().isoformat(), datetime.now().isoformat())
            )
            conn.commit()
            stocks[code] = cursor.lastrowid
            imported_stocks += 1
            print(f"创建股票: {code}")
        
        # 读取K线数据
        with open(f'/tmp/{filename}', 'r') as f:
            klines = json.load(f)
        
        stock_id = stocks[code]
        
        # 导入K线
        for k in klines:
            try:
                cursor.execute("""
                    INSERT OR REPLACE INTO Kline 
                    (stockId, date, open, close, high, low, volume, amount, createdAt)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    stock_id,
                    k['date'],
                    k['open'],
                    k['close'],
                    k['high'],
                    k['low'],
                    k['volume'],
                    k.get('turnover', 0),
                    datetime.now().isoformat()
                ))
                imported_klines += 1
                
                if imported_klines % 1000 == 0:
                    print(f"已导入 {imported_klines} 条K线...")
                    
            except Exception as e:
                skipped_klines += 1
                print(f"跳过K线 {code} {k['date']}: {e}")
    
    conn.commit()
    conn.close()
    
    print(f"\n导入完成！")
    print(f"新增股票: {imported_stocks}")
    print(f"导入K线: {imported_klines}")
    print(f"跳过K线: {skipped_klines}")
    
    return {
        'imported_stocks': imported_stocks,
        'imported_klines': imported_klines,
        'skipped_klines': skipped_klines
    }

if __name__ == '__main__':
    import_to_database()

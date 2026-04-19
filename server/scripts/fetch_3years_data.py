#!/usr/bin/env python3
"""
股疯 - 3年历史数据获取脚本
获取2023-03-01至2026-02-28的历史K线数据
"""

import os
import sys
import json
import time
from datetime import datetime, timedelta

# 添加路径
sys.path.insert(0, os.path.dirname(__file__))

from longport_service import get_kline, load_env

load_env()

# 目标股票池
STOCKS = [
    # 蓝筹股
    '600519',  # 贵州茅台
    '000858',  # 五粮液
    '601318',  # 中国平安
    '600036',  # 招商银行
    '601166',  # 兴业银行
    '600900',  # 长江电力
    '000651',  # 格力电器
    '000333',  # 美的集团
    
    # 科技股
    '002415',  # 海康威视
    '002475',  # 立讯精密
    '300750',  # 宁德时代
    '603259',  # 药明康德
    '688981',  # 中芯国际
    '601012',  # 隆基绿能
    
    # 其他
    '000063',  # 中兴通讯
    '002304',  # 洋河股份
    '000568',  # 泸州老窖
    '600019',  # 宝钢股份
    '002594',  # 比亚迪
    '300760',  # 迈瑞医疗
]

def fetch_3years_data():
    """
    获取3年历史数据
    LongPort API每次最多返回约800条数据
    3年约750个交易日，可以一次性获取
    """
    print(f"开始获取3年历史数据...")
    print(f"股票数量: {len(STOCKS)}")
    print(f"目标周期: 2023-03-01 至 2026-02-28")
    print(f"预计数据量: {len(STOCKS)} × 750天 = {len(STOCKS) * 750}条")
    print("-" * 60)
    
    results = {}
    success_count = 0
    failed_count = 0
    
    for i, code in enumerate(STOCKS, 1):
        print(f"[{i}/{len(STOCKS)}] 获取 {code}...", end=' ')
        
        try:
            # 尝试获取800条数据（覆盖3年）
            result = get_kline(code, 'day', 800, 0)
            
            if result.get('success') and result.get('data'):
                klines = result['data']
                
                # 过滤2023-03-01之后的数据
                filtered = [
                    k for k in klines 
                    if k['date'] >= '2023-03-01'
                ]
                
                results[code] = {
                    'success': True,
                    'count': len(filtered),
                    'earliest': filtered[0]['date'] if filtered else None,
                    'latest': filtered[-1]['date'] if filtered else None,
                    'data': filtered
                }
                
                success_count += 1
                print(f"✓ {len(filtered)}条 ({filtered[0]['date'] if filtered else 'N/A'} ~ {filtered[-1]['date'] if filtered else 'N/A'})")
                
                # 保存到JSON文件
                output_file = f"/tmp/kline_3years_{code}.json"
                with open(output_file, 'w') as f:
                    json.dump(filtered, f, ensure_ascii=False, indent=2)
                
            else:
                failed_count += 1
                error = result.get('error', 'Unknown error')
                print(f"✗ {error}")
                results[code] = {
                    'success': False,
                    'error': error
                }
            
            # 避免API限流
            time.sleep(0.5)
            
        except Exception as e:
            failed_count += 1
            print(f"✗ {str(e)}")
            results[code] = {
                'success': False,
                'error': str(e)
            }
    
    print("-" * 60)
    print(f"获取完成！")
    print(f"成功: {success_count}/{len(STOCKS)}")
    print(f"失败: {failed_count}/{len(STOCKS)}")
    
    # 统计数据
    total_klines = sum(
        r['count'] for r in results.values() 
        if r.get('success')
    )
    print(f"总K线数: {total_klines}")
    
    # 保存汇总结果
    summary = {
        'timestamp': datetime.now().isoformat(),
        'period': '2023-03-01 至 2026-02-28',
        'stocks': len(STOCKS),
        'success': success_count,
        'failed': failed_count,
        'total_klines': total_klines,
        'results': {code: {
            'success': r.get('success'),
            'count': r.get('count', 0),
            'earliest': r.get('earliest'),
            'latest': r.get('latest')
        } for code, r in results.items()}
    }
    
    with open('/tmp/kline_3years_summary.json', 'w') as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)
    
    print(f"\n汇总文件: /tmp/kline_3years_summary.json")
    
    return results

if __name__ == '__main__':
    fetch_3years_data()

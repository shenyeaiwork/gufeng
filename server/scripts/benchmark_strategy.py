#!/usr/bin/env python3
"""
股疯系统 - 基准对比回测
测试买入持有 vs 定投 vs 网格策略
"""
import sqlite3
import pandas as pd
import numpy as np
from datetime import datetime
import json

class BenchmarkStrategy:
    def __init__(self, db_path):
        self.conn = sqlite3.connect(db_path)
        self.initial_capital = 1000000
        
    def load_data(self):
        """加载数据"""
        query = """
        SELECT 
            s.code,
            s.name,
            k.date,
            k.close
        FROM Kline k
        JOIN Stock s ON k.stockId = s.id
        WHERE s.code IN ('600519', '000858', '600036', '601318', 
                         '000333', '300750', '002594')
        ORDER BY s.code, k.date
        """
        df = pd.read_sql_query(query, self.conn)
        df['date'] = pd.to_datetime(df['date'])
        return df
    
    def strategy_buy_hold(self, df):
        """策略1：买入持有"""
        dates = sorted(df['date'].unique())
        first_date = dates[0]
        last_date = dates[-1]
        
        # 等权重买入
        stocks = df['code'].unique()
        position_per_stock = self.initial_capital / len(stocks)
        
        positions = {}
        cash = 0
        
        for code in stocks:
            stock_df = df[(df['code'] == code) & (df['date'] == first_date)]
            if not stock_df.empty:
                price = stock_df.iloc[0]['close']
                quantity = int(position_per_stock / price / 100) * 100
                if quantity > 0:
                    positions[code] = {
                        'quantity': quantity,
                        'buy_price': price
                    }
        
        # 计算最终价值
        final_value = 0
        for code, pos in positions.items():
            stock_df = df[(df['code'] == code) & (df['date'] == last_date)]
            if not stock_df.empty:
                final_value += pos['quantity'] * stock_df.iloc[0]['close']
        
        total_return = (final_value - self.initial_capital) / self.initial_capital * 100
        
        return {
            'strategy': '买入持有',
            'total_return': round(total_return, 2),
            'final_value': round(final_value, 2),
            'trades': len(positions)
        }
    
    def strategy_dca(self, df):
        """策略2：定期定额投资（每周买入）"""
        dates = sorted(df['date'].unique())
        weekly_dates = dates[::5]  # 每5天买入一次
        
        stocks = df['code'].unique()
        positions = {code: {'quantity': 0, 'total_cost': 0} for code in stocks}
        cash = self.initial_capital
        
        weekly_investment = self.initial_capital / len(weekly_dates) / len(stocks)
        
        for date in weekly_dates:
            for code in stocks:
                stock_df = df[(df['code'] == code) & (df['date'] == date)]
                if not stock_df.empty:
                    price = stock_df.iloc[0]['close']
                    quantity = int(weekly_investment / price / 100) * 100
                    
                    if quantity > 0 and cash >= quantity * price:
                        cost = quantity * price
                        cash -= cost
                        positions[code]['quantity'] += quantity
                        positions[code]['total_cost'] += cost
        
        # 计算最终价值
        final_value = cash
        for code, pos in positions.items():
            stock_df = df[(df['code'] == code) & (df['date'] == dates[-1])]
            if not stock_df.empty:
                final_value += pos['quantity'] * stock_df.iloc[0]['close']
        
        total_return = (final_value - self.initial_capital) / self.initial_capital * 100
        
        return {
            'strategy': '定期定额',
            'total_return': round(total_return, 2),
            'final_value': round(final_value, 2),
            'trades': len(weekly_dates) * len(stocks)
        }
    
    def strategy_grid(self, df):
        """策略3：网格交易"""
        dates = sorted(df['date'].unique())
        stocks = df['code'].unique()
        
        # 为每只股票设置网格
        grids = {}
        for code in stocks:
            stock_df = df[df['code'] == code]
            min_price = stock_df['close'].min()
            max_price = stock_df['close'].max()
            
            # 设置5档网格
            grid_size = (max_price - min_price) / 5
            grids[code] = {
                'min_price': min_price,
                'max_price': max_price,
                'grid_size': grid_size,
                'position': 0,
                'avg_cost': 0,
                'grid_level': 3  # 从中间开始
            }
        
        cash = self.initial_capital
        trades = 0
        
        for date in dates:
            for code in stocks:
                stock_df = df[(df['code'] == code) & (df['date'] == date)]
                if stock_df.empty:
                    continue
                
                price = stock_df.iloc[0]['close']
                grid = grids[code]
                
                # 计算当前网格级别
                current_level = int((price - grid['min_price']) / grid['grid_size'])
                current_level = max(0, min(5, current_level))
                
                # 买入逻辑
                if current_level < grid['grid_level'] - 1 and cash > 0:
                    # 价格下跌，买入
                    buy_amount = self.initial_capital * 0.05
                    quantity = int(buy_amount / price / 100) * 100
                    
                    if quantity > 0 and cash >= quantity * price:
                        cost = quantity * price
                        cash -= cost
                        grid['position'] += quantity
                        grid['avg_cost'] = (grid['avg_cost'] * (grid['position'] - quantity) + cost) / grid['position']
                        grid['grid_level'] = current_level
                        trades += 1
                
                # 卖出逻辑
                elif current_level > grid['grid_level'] + 1 and grid['position'] > 0:
                    # 价格上涨，卖出
                    sell_qty = int(grid['position'] * 0.5 / 100) * 100
                    
                    if sell_qty > 0:
                        revenue = sell_qty * price
                        cash += revenue
                        grid['position'] -= sell_qty
                        grid['grid_level'] = current_level
                        trades += 1
        
        # 计算最终价值
        final_value = cash
        for code, grid in grids.items():
            if grid['position'] > 0:
                stock_df = df[(df['code'] == code) & (df['date'] == dates[-1])]
                if not stock_df.empty:
                    final_value += grid['position'] * stock_df.iloc[0]['close']
        
        total_return = (final_value - self.initial_capital) / self.initial_capital * 100
        
        return {
            'strategy': '网格交易',
            'total_return': round(total_return, 2),
            'final_value': round(final_value, 2),
            'trades': trades
        }
    
    def run_all(self):
        """运行所有策略"""
        print("=== 基准策略对比回测 ===\n")
        
        print("正在加载数据...")
        df = self.load_data()
        print(f"加载了 {len(df)} 条数据，{len(df['code'].unique())}只股票\n")
        
        results = []
        
        print("[1/3] 买入持有策略...")
        result = self.strategy_buy_hold(df)
        results.append(result)
        
        print("[2/3] 定期定额策略...")
        result = self.strategy_dca(df)
        results.append(result)
        
        print("[3/3] 网格交易策略...")
        result = self.strategy_grid(df)
        results.append(result)
        
        return results

def main():
    db_path = '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db'
    benchmark = BenchmarkStrategy(db_path)
    results = benchmark.run_all()
    
    print("\n" + "="*70)
    print("基准策略对比结果")
    print("="*70)
    
    # 排序
    results.sort(key=lambda x: x['total_return'], reverse=True)
    
    for i, result in enumerate(results, 1):
        print(f"\n#{i} {result['strategy']}")
        print(f"  总收益率: {result['total_return']:>8.2f}%")
        print(f"  最终价值: {result['final_value']:>12,.2f}元")
        print(f"  交易次数: {result['trades']:>8}")
    
    # 保存结果
    with open('/root/.openclaw/workspace/projects/gufeng/docs/benchmark_results.json', 'w', encoding='utf-8') as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    
    print(f"\n结果已保存到: docs/benchmark_results.json")
    
    # 推荐
    if results:
        best = results[0]
        print(f"\n✅ 最优策略: {best['strategy']}")
        print(f"   收益率: {best['total_return']}%")

if __name__ == '__main__':
    main()

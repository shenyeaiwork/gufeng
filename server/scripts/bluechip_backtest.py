#!/usr/bin/env python3
"""
股疯系统 - 蓝筹稳健策略
基于数据完整的蓝筹股，实施简单买入持有策略
"""
import sqlite3
import pandas as pd
import numpy as np
from datetime import datetime
import json

class BlueChipStrategy:
    def __init__(self, db_path):
        self.conn = sqlite3.connect(db_path)
        self.initial_capital = 1000000
        self.cash = self.initial_capital
        self.positions = {}
        self.trades = []
        self.daily_values = []
        
        # 蓝筹股列表（数据完整的股票）
        self.blue_chips = [
            '600519',  # 贵州茅台
            '000858',  # 五粮液
            '600036',  # 招商银行
            '601318',  # 中国平安
            '000333',  # 美的集团
            '300750',  # 宁德时代
            '002594',  # 比亚迪
        ]
        
    def load_data(self):
        """加载数据"""
        placeholders = ','.join(['?' for _ in self.blue_chips])
        query = f"""
        SELECT 
            s.code,
            s.name,
            k.date,
            k.close
        FROM Kline k
        JOIN Stock s ON k.stockId = s.id
        WHERE s.code IN ({placeholders})
        ORDER BY s.code, k.date
        """
        df = pd.read_sql_query(query, self.conn, params=self.blue_chips)
        df['date'] = pd.to_datetime(df['date'])
        return df
    
    def execute_strategy(self, df):
        """执行蓝筹策略"""
        # 等权重配置
        dates = sorted(df['date'].unique())
        position_per_stock = self.initial_capital / len(self.blue_chips)
        
        # 第一天全部买入
        first_date = dates[0]
        first_day_df = df[df['date'] == first_date]
        
        for _, row in first_day_df.iterrows():
            quantity = int(position_per_stock / row['close'] / 100) * 100
            if quantity > 0:
                cost = quantity * row['close']
                self.cash -= cost
                self.positions[row['code']] = {
                    'quantity': quantity,
                    'avg_cost': row['close'],
                    'name': row['name']
                }
                self.trades.append({
                    'date': str(first_date.date()),
                    'code': row['code'],
                    'name': row['name'],
                    'type': 'buy',
                    'quantity': quantity,
                    'price': row['close']
                })
        
        # 每日计算资产价值
        for date in dates:
            position_value = 0
            for code, pos in self.positions.items():
                stock_df = df[(df['code'] == code) & (df['date'] == date)]
                if not stock_df.empty:
                    position_value += pos['quantity'] * stock_df.iloc[0]['close']
            
            total_value = self.cash + position_value
            self.daily_values.append({
                'date': str(date.date()),
                'cash': self.cash,
                'position_value': position_value,
                'total_value': total_value,
                'positions': len(self.positions)
            })
        
        return pd.DataFrame(self.daily_values)
    
    def calculate_metrics(self, daily_values):
        """计算回测指标"""
        if daily_values.empty:
            return {}
        
        values = daily_values['total_value'].values
        returns = np.diff(values) / values[:-1]
        
        # 总收益率
        total_return = (values[-1] - values[0]) / values[0] * 100
        
        # 年化收益率
        days = len(values)
        annual_return = ((values[-1] / values[0]) ** (252 / days) - 1) * 100
        
        # 最大回撤
        peak = np.maximum.accumulate(values)
        drawdown = (peak - values) / peak
        max_drawdown = np.max(drawdown) * 100
        
        # 夏普比率
        risk_free_rate = 0.03
        if np.std(returns) > 0:
            excess_returns = returns - risk_free_rate / 252
            sharpe = np.mean(excess_returns) / np.std(returns) * np.sqrt(252)
        else:
            sharpe = 0
        
        # 胜率
        winning_days = np.sum(returns > 0)
        total_days = len(returns)
        win_rate = winning_days / total_days * 100 if total_days > 0 else 0
        
        return {
            'total_return': round(total_return, 2),
            'annual_return': round(annual_return, 2),
            'max_drawdown': round(max_drawdown, 2),
            'sharpe_ratio': round(sharpe, 2),
            'win_rate': round(win_rate, 2),
            'final_value': round(values[-1], 2),
            'days': days,
            'trades': len(self.trades)
        }
    
    def run(self):
        """运行回测"""
        print("=== 蓝筹稳健策略回测 ===")
        print(f"初始资金: {self.initial_capital:,.0f}元")
        print(f"持仓股票: {len(self.blue_chips)}只")
        print(f"每只仓位: {100/len(self.blue_chips):.1f}%")
        print()
        
        print("正在加载数据...")
        df = self.load_data()
        print(f"加载了 {len(df)} 条数据")
        
        print("\n正在执行策略...")
        daily_values = self.execute_strategy(df)
        
        print("\n正在计算指标...")
        metrics = self.calculate_metrics(daily_values)
        
        return {
            'metrics': metrics,
            'daily_values': daily_values,
            'trades': self.trades
        }

def main():
    db_path = '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db'
    strategy = BlueChipStrategy(db_path)
    result = strategy.run()
    
    print("\n" + "="*60)
    print("蓝筹稳健策略回测结果")
    print("="*60)
    for key, value in result['metrics'].items():
        print(f"{key:20s}: {value}")
    
    # 保存结果
    with open('/root/.openclaw/workspace/projects/gufeng/docs/bluechip_backtest_result.json', 'w', encoding='utf-8') as f:
        json.dump(result['metrics'], f, ensure_ascii=False, indent=2)
    
    print(f"\n结果已保存到: docs/bluechip_backtest_result.json")

if __name__ == '__main__':
    main()

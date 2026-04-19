#!/usr/bin/env python3
"""
股疯系统 - 智能择时策略
结合市场趋势，动态调整仓位
"""
import sqlite3
import pandas as pd
import numpy as np
from datetime import datetime
import json

class SmartTimingStrategy:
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
            k.close,
            k.volume
        FROM Kline k
        JOIN Stock s ON k.stockId = s.id
        WHERE s.market IN ('sh', 'sz')
        ORDER BY s.code, k.date
        """
        df = pd.read_sql_query(query, self.conn)
        df['date'] = pd.to_datetime(df['date'])
        return df
    
    def calculate_market_trend(self, df):
        """计算市场趋势"""
        # 计算每日市场平均
        market = df.groupby('date').agg({
            'close': 'mean',
            'volume': 'sum'
        }).reset_index()
        
        # 计算市场MA
        market['ma5'] = market['close'].rolling(window=5).mean()
        market['ma10'] = market['close'].rolling(window=10).mean()
        market['ma20'] = market['close'].rolling(window=20).mean()
        
        # 计算市场趋势
        market['trend'] = 'neutral'
        market.loc[market['close'] > market['ma20'], 'trend'] = 'up'
        market.loc[market['close'] < market['ma20'], 'trend'] = 'down'
        
        return market
    
    def execute_strategy(self, df):
        """执行智能择时策略"""
        print("正在计算市场趋势...")
        market = self.calculate_market_trend(df)
        
        cash = self.initial_capital
        positions = {}
        trades = []
        daily_values = []
        
        # 优质股票池（数据完整的蓝筹）
        quality_stocks = ['600519', '000858', '600036', '601318', 
                         '000333', '300750', '002594']
        
        dates = sorted(df['date'].unique())
        
        for date in dates:
            # 获取当日市场趋势
            market_today = market[market['date'] == date]
            
            if market_today.empty:
                continue
            
            trend = market_today.iloc[0]['trend']
            market_price = market_today.iloc[0]['close']
            
            # 根据趋势调整仓位
            if trend == 'up':
                # 上涨趋势：积极买入
                target_position_pct = 0.7  # 70%仓位
            elif trend == 'down':
                # 下跌趋势：减仓或空仓
                target_position_pct = 0.1  # 10%仓位
            else:
                # 震荡：中等仓位
                target_position_pct = 0.4  # 40%仓位
            
            # 计算当前仓位
            current_position_value = 0
            for code, pos in positions.items():
                stock_df = df[(df['code'] == code) & (df['date'] == date)]
                if not stock_df.empty:
                    current_position_value += pos['quantity'] * stock_df.iloc[0]['close']
            
            total_value = cash + current_position_value
            current_position_pct = current_position_value / total_value if total_value > 0 else 0
            
            # 调整仓位
            if current_position_pct > target_position_pct + 0.05:
                # 减仓
                for code in list(positions.keys()):
                    stock_df = df[(df['code'] == code) & (df['date'] == date)]
                    if not stock_df.empty:
                        pos = positions[code]
                        sell_qty = int(pos['quantity'] * 0.5 / 100) * 100
                        if sell_qty > 0:
                            revenue = sell_qty * stock_df.iloc[0]['close']
                            cash += revenue
                            pos['quantity'] -= sell_qty
                            if pos['quantity'] <= 0:
                                del positions[code]
                            trades.append({
                                'date': str(date.date()),
                                'code': code,
                                'type': 'sell',
                                'quantity': sell_qty,
                                'price': stock_df.iloc[0]['close'],
                                'reason': 'reduce_position'
                            })
            
            elif current_position_pct < target_position_pct - 0.05 and trend == 'up':
                # 加仓（只在上涨趋势）
                for code in quality_stocks:
                    if len(positions) >= 7:
                        break
                    
                    stock_df = df[(df['code'] == code) & (df['date'] == date)]
                    if stock_df.empty:
                        continue
                    
                    # 计算买入金额
                    buy_amount = total_value * 0.1
                    quantity = int(buy_amount / stock_df.iloc[0]['close'] / 100) * 100
                    
                    if quantity > 0 and cash >= quantity * stock_df.iloc[0]['close']:
                        cost = quantity * stock_df.iloc[0]['close']
                        cash -= cost
                        
                        if code in positions:
                            positions[code]['quantity'] += quantity
                        else:
                            positions[code] = {
                                'quantity': quantity,
                                'avg_cost': stock_df.iloc[0]['close'],
                                'name': stock_df.iloc[0]['name']
                            }
                        
                        trades.append({
                            'date': str(date.date()),
                            'code': code,
                            'type': 'buy',
                            'quantity': quantity,
                            'price': stock_df.iloc[0]['close'],
                            'reason': 'trend_up'
                        })
            
            # 计算当日资产
            position_value = 0
            for code, pos in positions.items():
                stock_df = df[(df['code'] == code) & (df['date'] == date)]
                if not stock_df.empty:
                    position_value += pos['quantity'] * stock_df.iloc[0]['close']
            
            total_value = cash + position_value
            daily_values.append({
                'date': str(date.date()),
                'cash': cash,
                'position_value': position_value,
                'total_value': total_value,
                'position_pct': position_value / total_value * 100 if total_value > 0 else 0,
                'market_trend': trend
            })
        
        return pd.DataFrame(daily_values), trades
    
    def calculate_metrics(self, daily_values):
        """计算回测指标"""
        if daily_values.empty:
            return {}
        
        values = daily_values['total_value'].values
        returns = np.diff(values) / values[:-1]
        
        total_return = (values[-1] - values[0]) / values[0] * 100
        days = len(values)
        annual_return = ((values[-1] / values[0]) ** (252 / days) - 1) * 100
        
        peak = np.maximum.accumulate(values)
        drawdown = (peak - values) / peak
        max_drawdown = np.max(drawdown) * 100
        
        sharpe = np.mean(returns) / np.std(returns) * np.sqrt(252) if np.std(returns) > 0 else 0
        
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
            'avg_position_pct': round(np.mean(daily_values['position_pct']), 2)
        }
    
    def run(self):
        """运行回测"""
        print("=== 智能择时策略回测 ===\n")
        
        print("策略特点:")
        print("- 上涨趋势: 70%仓位")
        print("- 下跌趋势: 10%仓位")
        print("- 震荡市: 40%仓位")
        print()
        
        print("正在加载数据...")
        df = self.load_data()
        print(f"加载了 {len(df)} 条数据\n")
        
        print("正在执行策略...")
        daily_values, trades = self.execute_strategy(df)
        
        print("\n正在计算指标...")
        metrics = self.calculate_metrics(daily_values)
        
        return {
            'metrics': metrics,
            'daily_values': daily_values,
            'trades': trades
        }

def main():
    db_path = '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db'
    strategy = SmartTimingStrategy(db_path)
    result = strategy.run()
    
    print("\n" + "="*60)
    print("智能择时策略回测结果")
    print("="*60)
    for key, value in result['metrics'].items():
        print(f"{key:20s}: {value}")
    
    # 保存结果
    output = {
        'metrics': result['metrics'],
        'trades': result['trades'][-50:]  # 最近50条交易
    }
    
    with open('/root/.openclaw/workspace/projects/gufeng/docs/smart_timing_result.json', 'w', encoding='utf-8') as f:
        json.dump(output, f, ensure_ascii=False, indent=2)
    
    print(f"\n结果已保存到: docs/smart_timing_result.json")
    
    # 对比基准
    print("\n=== 与基准对比 ===")
    print(f"市场涨跌: -11.32%")
    print(f"策略收益: {result['metrics']['total_return']}%")
    
    if result['metrics']['total_return'] > -11.32:
        print("✅ 跑赢市场！")
    else:
        print("❌ 跑输市场")

if __name__ == '__main__':
    main()

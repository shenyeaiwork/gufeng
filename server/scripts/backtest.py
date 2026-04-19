#!/usr/bin/env python3
"""
股疯系统 - 策略回测引擎
回测当前投资策略的历史表现
"""
import sqlite3
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import json

class BacktestEngine:
    def __init__(self, db_path):
        self.conn = sqlite3.connect(db_path)
        self.initial_capital = 1000000  # 100万初始资金
        self.cash = self.initial_capital
        self.positions = {}  # {stock_code: {'quantity': x, 'avg_cost': y}}
        self.trades = []
        self.daily_values = []
        
    def load_klines(self):
        """加载K线数据"""
        query = """
        SELECT 
            s.code,
            s.name,
            k.date,
            k.open,
            k.high,
            k.low,
            k.close,
            k.volume
        FROM Kline k
        JOIN Stock s ON k.stockId = s.id
        WHERE s.market IN ('sh', 'sz')  -- 只回测A股
        ORDER BY s.code, k.date
        """
        df = pd.read_sql_query(query, self.conn)
        df['date'] = pd.to_datetime(df['date'])
        return df
    
    def calculate_ma(self, prices, window):
        """计算移动平均线"""
        return prices.rolling(window=window).mean()
    
    def calculate_rsi(self, prices, window=14):
        """计算RSI指标"""
        delta = prices.diff()
        gain = (delta.where(delta > 0, 0)).rolling(window=window).mean()
        loss = (-delta.where(delta < 0, 0)).rolling(window=window).mean()
        rs = gain / loss
        rsi = 100 - (100 / (1 + rs))
        return rsi
    
    def generate_signals(self, df):
        """生成买卖信号"""
        signals = []
        
        for code in df['code'].unique():
            stock_df = df[df['code'] == code].copy()
            stock_df = stock_df.sort_values('date')
            
            # 计算指标
            stock_df['ma5'] = self.calculate_ma(stock_df['close'], 5)
            stock_df['ma10'] = self.calculate_ma(stock_df['close'], 10)
            stock_df['ma20'] = self.calculate_ma(stock_df['close'], 20)
            stock_df['rsi'] = self.calculate_rsi(stock_df['close'], 14)
            
            # 生成信号
            for i in range(20, len(stock_df)):
                row = stock_df.iloc[i]
                prev_row = stock_df.iloc[i-1]
                
                # 买入信号
                buy_signal = False
                buy_reasons = []
                
                # MA金叉
                if prev_row['ma5'] <= prev_row['ma10'] and row['ma5'] > row['ma10']:
                    buy_signal = True
                    buy_reasons.append('MA5金叉MA10')
                
                # 突破MA20
                if prev_row['close'] <= prev_row['ma20'] and row['close'] > row['ma20']:
                    buy_signal = True
                    buy_reasons.append('突破MA20')
                
                # RSI超卖
                if row['rsi'] < 30:
                    buy_signal = True
                    buy_reasons.append(f'RSI超卖({row["rsi"]:.1f})')
                
                # 卖出信号
                sell_signal = False
                sell_reasons = []
                
                # MA死叉
                if prev_row['ma5'] >= prev_row['ma10'] and row['ma5'] < row['ma10']:
                    sell_signal = True
                    sell_reasons.append('MA5死叉MA10')
                
                # RSI超买
                if row['rsi'] > 70:
                    sell_signal = True
                    sell_reasons.append(f'RSI超买({row["rsi"]:.1f})')
                
                if buy_signal or sell_signal:
                    signals.append({
                        'date': row['date'],
                        'code': code,
                        'name': row['name'],
                        'price': row['close'],
                        'type': 'buy' if buy_signal else 'sell',
                        'reasons': buy_reasons if buy_signal else sell_reasons
                    })
        
        return pd.DataFrame(signals)
    
    def execute_backtest(self, df, signals):
        """执行回测"""
        dates = sorted(df['date'].unique())
        
        for date in dates:
            # 当日信号
            day_signals = signals[signals['date'] == date]
            
            # 执行买入
            buy_signals = day_signals[day_signals['type'] == 'buy']
            for _, signal in buy_signals.iterrows():
                if len(self.positions) < 10:  # 最多持有10只
                    position_size = self.cash * 0.1  # 每只10%仓位
                    quantity = int(position_size / signal['price'] / 100) * 100  # 整手
                    if quantity > 0:
                        cost = quantity * signal['price']
                        self.cash -= cost
                        if signal['code'] in self.positions:
                            # 加仓
                            old_qty = self.positions[signal['code']]['quantity']
                            old_cost = self.positions[signal['code']]['avg_cost']
                            new_qty = old_qty + quantity
                            new_avg_cost = (old_qty * old_cost + cost) / new_qty
                            self.positions[signal['code']] = {
                                'quantity': new_qty,
                                'avg_cost': new_avg_cost
                            }
                        else:
                            self.positions[signal['code']] = {
                                'quantity': quantity,
                                'avg_cost': signal['price']
                            }
                        self.trades.append({
                            'date': date,
                            'code': signal['code'],
                            'name': signal['name'],
                            'type': 'buy',
                            'quantity': quantity,
                            'price': signal['price']
                        })
            
            # 执行卖出
            sell_signals = day_signals[day_signals['type'] == 'sell']
            for _, signal in sell_signals.iterrows():
                if signal['code'] in self.positions:
                    pos = self.positions[signal['code']]
                    quantity = pos['quantity']
                    revenue = quantity * signal['price']
                    self.cash += revenue
                    del self.positions[signal['code']]
                    self.trades.append({
                        'date': date,
                        'code': signal['code'],
                        'name': signal['name'],
                        'type': 'sell',
                        'quantity': quantity,
                        'price': signal['price']
                    })
            
            # 计算当日总资产
            position_value = 0
            for code, pos in self.positions.items():
                stock_df = df[(df['code'] == code) & (df['date'] == date)]
                if not stock_df.empty:
                    position_value += pos['quantity'] * stock_df.iloc[0]['close']
            
            total_value = self.cash + position_value
            self.daily_values.append({
                'date': date,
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
        if np.std(returns) > 0:
            sharpe = np.mean(returns) / np.std(returns) * np.sqrt(252)
        else:
            sharpe = 0
        
        # 胜率
        winning_days = np.sum(returns > 0)
        total_days = len(returns)
        win_rate = winning_days / total_days * 100 if total_days > 0 else 0
        
        # 交易统计
        buy_trades = [t for t in self.trades if t['type'] == 'buy']
        sell_trades = [t for t in self.trades if t['type'] == 'sell']
        
        return {
            'total_return': round(total_return, 2),
            'annual_return': round(annual_return, 2),
            'max_drawdown': round(max_drawdown, 2),
            'sharpe_ratio': round(sharpe, 2),
            'win_rate': round(win_rate, 2),
            'total_trades': len(self.trades),
            'buy_trades': len(buy_trades),
            'sell_trades': len(sell_trades),
            'final_value': round(values[-1], 2),
            'days': days
        }
    
    def run(self):
        """运行回测"""
        print("正在加载数据...")
        df = self.load_klines()
        print(f"加载了 {len(df)} 条K线数据")
        
        print("正在生成信号...")
        signals = self.generate_signals(df)
        print(f"生成了 {len(signals)} 个信号")
        
        print("正在执行回测...")
        daily_values = self.execute_backtest(df, signals)
        
        print("正在计算指标...")
        metrics = self.calculate_metrics(daily_values)
        
        return {
            'metrics': metrics,
            'daily_values': daily_values,
            'trades': self.trades,
            'signals': signals
        }

def main():
    db_path = '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db'
    engine = BacktestEngine(db_path)
    result = engine.run()
    
    # 保存结果
    print("\n" + "="*50)
    print("回测结果")
    print("="*50)
    for key, value in result['metrics'].items():
        print(f"{key}: {value}")
    
    # 保存到文件
    with open('/root/.openclaw/workspace/projects/gufeng/docs/backtest_result.json', 'w', encoding='utf-8') as f:
        json.dump(result['metrics'], f, ensure_ascii=False, indent=2)
    
    print(f"\n结果已保存到: docs/backtest_result.json")

if __name__ == '__main__':
    main()

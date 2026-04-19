#!/usr/bin/env python3
"""
股疯系统 - 优化策略回测引擎
实施保守型策略（方案A）
"""
import sqlite3
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import json

class OptimizedBacktestEngine:
    def __init__(self, db_path):
        self.conn = sqlite3.connect(db_path)
        self.initial_capital = 1000000  # 100万初始资金
        self.cash = self.initial_capital
        self.positions = {}  # {stock_code: {'quantity': x, 'avg_cost': y, 'buy_date': date}}
        self.trades = []
        self.daily_values = []
        
        # 策略参数（保守型）
        self.max_positions = 10  # 最多持有10只
        self.position_size = 0.1  # 单只10%仓位
        self.stop_loss = -0.08  # 止损-8%
        self.take_profit = 0.15  # 止盈+15%
        self.commission_rate = 0.0003  # 手续费0.03%
        
    def load_klines(self):
        """加载K线数据"""
        query = """
        SELECT 
            s.code,
            s.name,
            s.pe,
            k.date,
            k.open,
            k.high,
            k.low,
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
    
    def calculate_indicators(self, df):
        """计算技术指标"""
        result = []
        
        for code in df['code'].unique():
            stock_df = df[df['code'] == code].copy()
            stock_df = stock_df.sort_values('date')
            
            # 计算MA
            stock_df['ma5'] = stock_df['close'].rolling(window=5).mean()
            stock_df['ma10'] = stock_df['close'].rolling(window=10).mean()
            stock_df['ma20'] = stock_df['close'].rolling(window=20).mean()
            
            # 计算RSI
            delta = stock_df['close'].diff()
            gain = (delta.where(delta > 0, 0)).rolling(window=14).mean()
            loss = (-delta.where(delta < 0, 0)).rolling(window=14).mean()
            rs = gain / loss
            stock_df['rsi'] = 100 - (100 / (1 + rs))
            
            # 计算成交量均线
            stock_df['volume_ma5'] = stock_df['volume'].rolling(window=5).mean()
            
            result.append(stock_df)
        
        return pd.concat(result)
    
    def generate_signals(self, df):
        """生成优化后的信号"""
        signals = []
        dates = sorted(df['date'].unique())
        
        # 只在周五生成信号（周度调仓）
        weekly_dates = [d for d in dates if d.weekday() == 4]
        
        for date in weekly_dates:
            date_df = df[df['date'] == date]
            
            for _, row in date_df.iterrows():
                # 买入信号（多条件过滤）
                buy_score = 0
                buy_reasons = []
                
                # 条件1: MA多头排列
                if row['ma5'] > row['ma10'] > row['ma20']:
                    buy_score += 30
                    buy_reasons.append('MA多头排列')
                
                # 条件2: RSI未超买
                if 30 < row['rsi'] < 50:
                    buy_score += 20
                    buy_reasons.append(f'RSI适中({row["rsi"]:.1f})')
                
                # 条件3: 成交量放大
                if row['volume'] > row['volume_ma5'] * 1.3:
                    buy_score += 20
                    buy_reasons.append('成交量放大')
                
                # 条件4: PE合理（如果有数据）
                if pd.notna(row['pe']) and row['pe'] < 30:
                    buy_score += 15
                    buy_reasons.append(f'PE合理({row["pe"]:.1f})')
                
                # 条件5: 突破MA20
                if row['close'] > row['ma20']:
                    buy_score += 15
                    buy_reasons.append('突破MA20')
                
                # 只在得分>=60时生成买入信号
                if buy_score >= 60:
                    signals.append({
                        'date': date,
                        'code': row['code'],
                        'name': row['name'],
                        'price': row['close'],
                        'type': 'buy',
                        'score': buy_score,
                        'reasons': buy_reasons
                    })
        
        return pd.DataFrame(signals)
    
    def check_stop_loss_take_profit(self, date, df):
        """检查止损止盈"""
        actions = []
        
        for code, pos in list(self.positions.items()):
            stock_df = df[(df['code'] == code) & (df['date'] == date)]
            if stock_df.empty:
                continue
            
            current_price = stock_df.iloc[0]['close']
            profit_pct = (current_price - pos['avg_cost']) / pos['avg_cost']
            
            # 止损
            if profit_pct <= self.stop_loss:
                actions.append({
                    'code': code,
                    'name': pos['name'],
                    'type': 'stop_loss',
                    'price': current_price,
                    'profit_pct': profit_pct
                })
            
            # 止盈
            elif profit_pct >= self.take_profit:
                actions.append({
                    'code': code,
                    'name': pos['name'],
                    'type': 'take_profit',
                    'price': current_price,
                    'profit_pct': profit_pct
                })
        
        return actions
    
    def execute_backtest(self, df, signals):
        """执行回测"""
        dates = sorted(df['date'].unique())
        
        for date in dates:
            # 检查止损止盈（每天）
            actions = self.check_stop_loss_take_profit(date, df)
            for action in actions:
                self.execute_sell(action['code'], action['name'], 
                                 self.positions[action['code']]['quantity'],
                                 action['price'], date, action['type'])
            
            # 只在周五执行买入（周度调仓）
            if date.weekday() == 4:
                day_signals = signals[signals['date'] == date]
                day_signals = day_signals.sort_values('score', ascending=False)
                
                for _, signal in day_signals.iterrows():
                    if len(self.positions) < self.max_positions:
                        if signal['code'] not in self.positions:
                            self.execute_buy(signal['code'], signal['name'],
                                           signal['price'], date)
            
            # 计算当日总资产
            self.calculate_daily_value(date, df)
        
        return pd.DataFrame(self.daily_values)
    
    def execute_buy(self, code, name, price, date):
        """执行买入"""
        position_value = self.initial_capital * self.position_size
        quantity = int(position_value / price / 100) * 100
        
        if quantity > 0 and self.cash >= quantity * price * (1 + self.commission_rate):
            cost = quantity * price
            commission = cost * self.commission_rate
            total_cost = cost + commission
            
            self.cash -= total_cost
            self.positions[code] = {
                'quantity': quantity,
                'avg_cost': price,
                'name': name,
                'buy_date': date
            }
            
            self.trades.append({
                'date': str(date.date()),
                'code': code,
                'name': name,
                'type': 'buy',
                'quantity': quantity,
                'price': price,
                'commission': commission
            })
    
    def execute_sell(self, code, name, quantity, price, date, reason):
        """执行卖出"""
        if code in self.positions:
            revenue = quantity * price
            commission = revenue * self.commission_rate
            net_revenue = revenue - commission
            
            self.cash += net_revenue
            del self.positions[code]
            
            self.trades.append({
                'date': str(date.date()),
                'code': code,
                'name': name,
                'type': 'sell',
                'quantity': quantity,
                'price': price,
                'commission': commission,
                'reason': reason
            })
    
    def calculate_daily_value(self, date, df):
        """计算每日资产价值"""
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
            'positions': len(self.positions),
            'position_pct': position_value / total_value * 100 if total_value > 0 else 0
        })
    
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
        risk_free_rate = 0.03  # 无风险利率3%
        if np.std(returns) > 0:
            excess_returns = returns - risk_free_rate / 252
            sharpe = np.mean(excess_returns) / np.std(returns) * np.sqrt(252)
        else:
            sharpe = 0
        
        # 胜率
        winning_days = np.sum(returns > 0)
        total_days = len(returns)
        win_rate = winning_days / total_days * 100 if total_days > 0 else 0
        
        # 盈亏比
        positive_returns = returns[returns > 0]
        negative_returns = returns[returns < 0]
        profit_loss_ratio = (np.mean(positive_returns) / abs(np.mean(negative_returns))) if len(negative_returns) > 0 and len(positive_returns) > 0 else 0
        
        # 交易统计
        buy_trades = [t for t in self.trades if t['type'] == 'buy']
        sell_trades = [t for t in self.trades if t['type'] == 'sell']
        total_commission = sum(t['commission'] for t in self.trades)
        
        return {
            'total_return': round(total_return, 2),
            'annual_return': round(annual_return, 2),
            'max_drawdown': round(max_drawdown, 2),
            'sharpe_ratio': round(sharpe, 2),
            'win_rate': round(win_rate, 2),
            'profit_loss_ratio': round(profit_loss_ratio, 2),
            'total_trades': len(self.trades),
            'buy_trades': len(buy_trades),
            'sell_trades': len(sell_trades),
            'total_commission': round(total_commission, 2),
            'final_value': round(values[-1], 2),
            'days': days,
            'avg_positions': round(np.mean(daily_values['positions']), 2)
        }
    
    def run(self):
        """运行回测"""
        print("=== 优化策略回测 ===")
        print("策略类型: 保守型（方案A）")
        print(f"初始资金: {self.initial_capital:,.0f}元")
        print(f"单只仓位: {self.position_size*100}%")
        print(f"止损: {self.stop_loss*100}%")
        print(f"止盈: {self.take_profit*100}%")
        print(f"交易频率: 周度调仓")
        print()
        
        print("正在加载数据...")
        df = self.load_klines()
        print(f"加载了 {len(df)} 条K线数据，{len(df['code'].unique())}只股票")
        
        print("\n正在计算指标...")
        df = self.calculate_indicators(df)
        
        print("\n正在生成信号...")
        signals = self.generate_signals(df)
        print(f"生成了 {len(signals)} 个买入信号")
        
        print("\n正在执行回测...")
        daily_values = self.execute_backtest(df, signals)
        
        print("\n正在计算指标...")
        metrics = self.calculate_metrics(daily_values)
        
        return {
            'metrics': metrics,
            'daily_values': daily_values,
            'trades': self.trades,
            'signals': signals
        }

def main():
    db_path = '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db'
    engine = OptimizedBacktestEngine(db_path)
    result = engine.run()
    
    # 保存结果
    print("\n" + "="*60)
    print("优化策略回测结果")
    print("="*60)
    for key, value in result['metrics'].items():
        print(f"{key:20s}: {value}")
    
    # 保存到文件
    output = {
        'metrics': result['metrics'],
        'trades': result['trades'][:100]  # 只保存前100条交易
    }
    
    with open('/root/.openclaw/workspace/projects/gufeng/docs/optimized_backtest_result.json', 'w', encoding='utf-8') as f:
        json.dump(output, f, ensure_ascii=False, indent=2)
    
    print(f"\n结果已保存到: docs/optimized_backtest_result.json")

if __name__ == '__main__':
    main()

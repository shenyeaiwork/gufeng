#!/usr/bin/env python3
"""
股疯系统 - 多策略回测引擎
测试多种投资策略，寻找最优方案
"""
import sqlite3
import pandas as pd
import numpy as np
from datetime import datetime
import json

class MultiStrategyBacktest:
    def __init__(self, db_path):
        self.conn = sqlite3.connect(db_path)
        self.initial_capital = 1000000
        
    def load_data(self):
        """加载数据"""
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
            
            # MA
            stock_df['ma5'] = stock_df['close'].rolling(window=5).mean()
            stock_df['ma10'] = stock_df['close'].rolling(window=10).mean()
            stock_df['ma20'] = stock_df['close'].rolling(window=20).mean()
            stock_df['ma60'] = stock_df['close'].rolling(window=60).mean()
            
            # RSI
            delta = stock_df['close'].diff()
            gain = (delta.where(delta > 0, 0)).rolling(window=14).mean()
            loss = (-delta.where(delta < 0, 0)).rolling(window=14).mean()
            rs = gain / loss
            stock_df['rsi'] = 100 - (100 / (1 + rs))
            
            # MACD
            ema12 = stock_df['close'].ewm(span=12).mean()
            ema26 = stock_df['close'].ewm(span=26).mean()
            stock_df['macd'] = ema12 - ema26
            stock_df['signal'] = stock_df['macd'].ewm(span=9).mean()
            
            # 布林带
            stock_df['boll_mid'] = stock_df['close'].rolling(window=20).mean()
            stock_df['boll_std'] = stock_df['close'].rolling(window=20).std()
            stock_df['boll_upper'] = stock_df['boll_mid'] + 2 * stock_df['boll_std']
            stock_df['boll_lower'] = stock_df['boll_mid'] - 2 * stock_df['boll_std']
            
            # 成交量
            stock_df['volume_ma5'] = stock_df['volume'].rolling(window=5).mean()
            
            # 涨跌幅
            stock_df['pct_change'] = stock_df['close'].pct_change() * 100
            
            result.append(stock_df)
        
        return pd.concat(result)
    
    def strategy_trend_following(self, df):
        """策略1：趋势跟踪（中等风险）"""
        signals = []
        dates = sorted(df['date'].unique())
        
        for date in dates:
            date_df = df[df['date'] == date]
            
            for _, row in date_df.iterrows():
                if pd.isna(row['ma20']) or pd.isna(row['ma60']):
                    continue
                
                # 买入：价格站上MA20，MA20上穿MA60
                if (row['close'] > row['ma20'] and 
                    row['ma20'] > row['ma60'] and
                    30 < row['rsi'] < 70):
                    signals.append({
                        'date': date,
                        'code': row['code'],
                        'name': row['name'],
                        'price': row['close'],
                        'type': 'buy',
                        'strategy': 'trend_following'
                    })
                
                # 卖出：跌破MA20
                elif row['close'] < row['ma20'] * 0.95:
                    signals.append({
                        'date': date,
                        'code': row['code'],
                        'name': row['name'],
                        'price': row['close'],
                        'type': 'sell',
                        'strategy': 'trend_following'
                    })
        
        return pd.DataFrame(signals)
    
    def strategy_momentum_breakout(self, df):
        """策略2：动量突破（高风险高收益）"""
        signals = []
        dates = sorted(df['date'].unique())
        
        for i, date in enumerate(dates[20:]):
            date_df = df[df['date'] == date]
            
            for _, row in date_df.iterrows():
                # 获取过去20天数据
                stock_df = df[(df['code'] == row['code']) & (df['date'] <= date)].tail(21)
                
                if len(stock_df) < 21:
                    continue
                
                # 计算最高价
                high_20 = stock_df.iloc[:-1]['high'].max()
                low_20 = stock_df.iloc[:-1]['low'].min()
                
                # 买入：突破20日高点
                if (row['close'] > high_20 and 
                    row['volume'] > row['volume_ma5'] * 1.5 and
                    row['rsi'] < 70):
                    signals.append({
                        'date': date,
                        'code': row['code'],
                        'name': row['name'],
                        'price': row['close'],
                        'type': 'buy',
                        'strategy': 'momentum_breakout'
                    })
                
                # 卖出：跌破20日低点或止盈
                elif (row['close'] < low_20 or 
                      (len(signals) > 0 and row['close'] > high_20 * 1.2)):
                    signals.append({
                        'date': date,
                        'code': row['code'],
                        'name': row['name'],
                        'price': row['close'],
                        'type': 'sell',
                        'strategy': 'momentum_breakout'
                    })
        
        return pd.DataFrame(signals)
    
    def strategy_mean_reversion(self, df):
        """策略3：均值回归（中低风险）"""
        signals = []
        dates = sorted(df['date'].unique())
        
        for date in dates:
            date_df = df[df['date'] == date]
            
            for _, row in date_df.iterrows():
                if pd.isna(row['boll_lower']) or pd.isna(row['boll_upper']):
                    continue
                
                # 买入：触及下轨，RSI超卖
                if (row['close'] < row['boll_lower'] and 
                    row['rsi'] < 30):
                    signals.append({
                        'date': date,
                        'code': row['code'],
                        'name': row['name'],
                        'price': row['close'],
                        'type': 'buy',
                        'strategy': 'mean_reversion'
                    })
                
                # 卖出：回归中轨或触及上轨
                elif (row['close'] > row['boll_mid'] or
                      (row['close'] > row['boll_upper'] and row['rsi'] > 70)):
                    signals.append({
                        'date': date,
                        'code': row['code'],
                        'name': row['name'],
                        'price': row['close'],
                        'type': 'sell',
                        'strategy': 'mean_reversion'
                    })
        
        return pd.DataFrame(signals)
    
    def strategy_macd_cross(self, df):
        """策略4：MACD金叉死叉（技术型）"""
        signals = []
        dates = sorted(df['date'].unique())
        
        for i, date in enumerate(dates[1:]):
            prev_date = dates[i]
            
            for code in df['code'].unique():
                curr_df = df[(df['code'] == code) & (df['date'] == date)]
                prev_df = df[(df['code'] == code) & (df['date'] == prev_date)]
                
                if curr_df.empty or prev_df.empty:
                    continue
                
                curr = curr_df.iloc[0]
                prev = prev_df.iloc[0]
                
                if pd.isna(curr['macd']) or pd.isna(prev['macd']):
                    continue
                
                # 金叉买入
                if prev['macd'] <= prev['signal'] and curr['macd'] > curr['signal']:
                    signals.append({
                        'date': date,
                        'code': curr['code'],
                        'name': curr['name'],
                        'price': curr['close'],
                        'type': 'buy',
                        'strategy': 'macd_cross'
                    })
                
                # 死叉卖出
                elif prev['macd'] >= prev['signal'] and curr['macd'] < curr['signal']:
                    signals.append({
                        'date': date,
                        'code': curr['code'],
                        'name': curr['name'],
                        'price': curr['close'],
                        'type': 'sell',
                        'strategy': 'macd_cross'
                    })
        
        return pd.DataFrame(signals)
    
    def execute_strategy(self, df, signals, strategy_name):
        """执行单个策略"""
        cash = self.initial_capital
        positions = {}
        trades = []
        daily_values = []
        
        if signals.empty:
            return None
        
        dates = sorted(df['date'].unique())
        
        for date in dates:
            # 当日信号
            day_signals = signals[signals['date'] == date]
            
            # 执行买入
            buy_signals = day_signals[day_signals['type'] == 'buy']
            for _, signal in buy_signals.iterrows():
                if len(positions) < 10:  # 最多10只
                    position_value = self.initial_capital * 0.1
                    quantity = int(position_value / signal['price'] / 100) * 100
                    
                    if quantity > 0 and cash >= quantity * signal['price']:
                        cost = quantity * signal['price']
                        cash -= cost
                        positions[signal['code']] = {
                            'quantity': quantity,
                            'avg_cost': signal['price'],
                            'name': signal['name']
                        }
                        trades.append({
                            'date': str(date.date()),
                            'code': signal['code'],
                            'type': 'buy',
                            'quantity': quantity,
                            'price': signal['price']
                        })
            
            # 执行卖出
            sell_signals = day_signals[day_signals['type'] == 'sell']
            for _, signal in sell_signals.iterrows():
                if signal['code'] in positions:
                    pos = positions[signal['code']]
                    revenue = pos['quantity'] * signal['price']
                    cash += revenue
                    del positions[signal['code']]
                    trades.append({
                        'date': str(date.date()),
                        'code': signal['code'],
                        'type': 'sell',
                        'quantity': pos['quantity'],
                        'price': signal['price']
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
                'total_value': total_value
            })
        
        daily_df = pd.DataFrame(daily_values)
        
        if daily_df.empty:
            return None
        
        # 计算指标
        values = daily_df['total_value'].values
        returns = np.diff(values) / values[:-1]
        
        total_return = (values[-1] - values[0]) / values[0] * 100
        days = len(values)
        annual_return = ((values[-1] / values[0]) ** (252 / days) - 1) * 100
        
        peak = np.maximum.accumulate(values)
        drawdown = (peak - values) / peak
        max_drawdown = np.max(drawdown) * 100
        
        sharpe = np.mean(returns) / np.std(returns) * np.sqrt(252) if np.std(returns) > 0 else 0
        
        return {
            'strategy': strategy_name,
            'total_return': round(total_return, 2),
            'annual_return': round(annual_return, 2),
            'max_drawdown': round(max_drawdown, 2),
            'sharpe_ratio': round(sharpe, 2),
            'trades': len(trades),
            'final_value': round(values[-1], 2),
            'days': days
        }
    
    def run_all_strategies(self):
        """运行所有策略"""
        print("=== 多策略回测 ===\n")
        
        print("正在加载数据...")
        df = self.load_data()
        print(f"加载了 {len(df)} 条数据\n")
        
        print("正在计算指标...")
        df = self.calculate_indicators(df)
        
        results = []
        
        # 策略1：趋势跟踪
        print("\n[1/4] 趋势跟踪策略...")
        signals = self.strategy_trend_following(df)
        result = self.execute_strategy(df, signals, '趋势跟踪')
        if result:
            results.append(result)
        
        # 策略2：动量突破
        print("[2/4] 动量突破策略...")
        signals = self.strategy_momentum_breakout(df)
        result = self.execute_strategy(df, signals, '动量突破')
        if result:
            results.append(result)
        
        # 策略3：均值回归
        print("[3/4] 均值回归策略...")
        signals = self.strategy_mean_reversion(df)
        result = self.execute_strategy(df, signals, '均值回归')
        if result:
            results.append(result)
        
        # 策略4：MACD金叉
        print("[4/4] MACD金叉策略...")
        signals = self.strategy_macd_cross(df)
        result = self.execute_strategy(df, signals, 'MACD金叉')
        if result:
            results.append(result)
        
        return results

def main():
    db_path = '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db'
    engine = MultiStrategyBacktest(db_path)
    results = engine.run_all_strategies()
    
    print("\n" + "="*70)
    print("多策略回测结果对比")
    print("="*70)
    
    # 排序：按总收益率
    results.sort(key=lambda x: x['total_return'], reverse=True)
    
    for i, result in enumerate(results, 1):
        print(f"\n#{i} {result['strategy']}")
        print(f"  总收益率: {result['total_return']:>8.2f}%")
        print(f"  年化收益: {result['annual_return']:>8.2f}%")
        print(f"  最大回撤: {result['max_drawdown']:>8.2f}%")
        print(f"  夏普比率: {result['sharpe_ratio']:>8.2f}")
        print(f"  交易次数: {result['trades']:>8}")
    
    # 保存结果
    with open('/root/.openclaw/workspace/projects/gufeng/docs/multi_strategy_results.json', 'w', encoding='utf-8') as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    
    print(f"\n结果已保存到: docs/multi_strategy_results.json")
    
    # 推荐最优策略
    if results:
        best = results[0]
        print(f"\n✅ 推荐策略: {best['strategy']}")
        print(f"   理由: 最高收益率 {best['total_return']}%")

if __name__ == '__main__':
    main()

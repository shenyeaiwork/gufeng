#!/usr/bin/env python3
"""
美股策略回测引擎
使用Yahoo Finance获取历史数据
"""
import sys
import json
import yfinance as yf
import pandas as pd
import numpy as np
from datetime import datetime, timedelta

def get_history(symbols, period='3y'):
    """获取历史数据"""
    try:
        if isinstance(symbols, str):
            symbols = [symbols]
        tickers = yf.Tickers(' '.join(symbols))
        
        data = {}
        for symbol in symbols:
            try:
                ticker = tickers.tickers[symbol]
                hist = ticker.history(period=period)
                if not hist.empty:
                    data[symbol] = hist
            except Exception as e:
                print(f"获取{symbol}数据失败: {e}", file=sys.stderr)
        
        return data
    except Exception as e:
        print(f"获取数据失败: {e}", file=sys.stderr)
        return {}

def backtest_grid(symbols, initial_capital=100000, grid_pct=0.05, max_position=0.8):
    """网格交易策略回测"""
    data = get_history(symbols, period='3y')
    if not data:
        return {'error': '获取数据失败'}
    
    # 取第一个标的进行回测
    symbol = list(data.keys())[0]
    df = data[symbol].copy()
    
    if len(df) < 100:
        return {'error': '数据不足'}
    
    # 简化网格策略
    capital = initial_capital
    position = 0
    trades = []
    portfolio_value = [initial_capital]
    
    prices = df['Close'].values
    mean_price = np.mean(prices[:60])
    grid_size = mean_price * grid_pct
    
    for i in range(60, len(prices)):
        price = prices[i]
        
        # 网格买入
        if position == 0 and price < mean_price * (1 - grid_pct):
            shares = int((capital * max_position) / price)
            if shares > 0:
                position = shares
                capital -= shares * price
                trades.append({'type': 'buy', 'price': price, 'shares': shares, 'date': str(df.index[i].date())})
        
        # 网格卖出
        elif position > 0 and price > mean_price * (1 + grid_pct):
            capital += position * price
            trades.append({'type': 'sell', 'price': price, 'shares': position, 'date': str(df.index[i].date())})
            position = 0
        
        # 计算组合价值
        value = capital + position * price
        portfolio_value.append(value)
    
    # 最终价值
    final_value = capital + position * prices[-1]
    total_return = (final_value - initial_capital) / initial_capital * 100
    
    # 计算最大回撤
    peak = initial_capital
    max_dd = 0
    for v in portfolio_value:
        if v > peak:
            peak = v
        dd = (peak - v) / peak * 100
        if dd > max_dd:
            max_dd = dd
    
    return {
        'strategyId': 'grid',
        'strategyName': '网格交易',
        'totalReturn': round(total_return, 2),
        'annualReturn': round(total_return / 3, 2),
        'maxDrawdown': round(max_dd, 2),
        'tradeCount': len(trades),
        'backtestDays': len(prices),
        'finalValue': round(final_value, 2),
        'initialCapital': initial_capital
    }

def backtest_dca(symbols, initial_capital=100000, monthly_invest=5000, period='3y'):
    """定期定额策略回测"""
    data = get_history(symbols, period=period)
    if not data:
        return {'error': '获取数据失败'}
    
    symbol = list(data.keys())[0]
    df = data[symbol].copy()
    
    if len(df) < 100:
        return {'error': '数据不足'}
    
    # 每月第一个交易日买入
    capital = initial_capital
    total_shares = 0
    trades = []
    portfolio_value = [initial_capital]
    
    prices = df['Close'].values
    dates = df.index
    
    # 按月分组
    current_month = None
    for i in range(len(df)):
        date = dates[i]
        month = date.strftime('%Y-%m')
        
        if month != current_month:
            current_month = month
            price = prices[i]
            shares = int(monthly_invest / price)
            if shares > 0 and capital >= monthly_invest:
                total_shares += shares
                capital -= shares * price
                trades.append({'type': 'buy', 'price': price, 'shares': shares, 'date': str(date.date())})
        
        value = capital + total_shares * prices[i]
        portfolio_value.append(value)
    
    final_value = capital + total_shares * prices[-1]
    total_return = (final_value - initial_capital) / initial_capital * 100
    
    # 最大回撤
    peak = initial_capital
    max_dd = 0
    for v in portfolio_value:
        if v > peak:
            peak = v
        dd = (peak - v) / peak * 100
        if dd > max_dd:
            max_dd = dd
    
    return {
        'strategyId': 'dca',
        'strategyName': '定期定额',
        'totalReturn': round(total_return, 2),
        'annualReturn': round(total_return / 3, 2),
        'maxDrawdown': round(max_dd, 2),
        'tradeCount': len(trades),
        'backtestDays': len(prices),
        'finalValue': round(final_value, 2),
        'initialCapital': initial_capital
    }

def backtest_momentum(symbols, initial_capital=100000, period='3y'):
    """动量突破策略回测"""
    data = get_history(symbols, period=period)
    if not data:
        return {'error': '获取数据失败'}
    
    symbol = list(data.keys())[0]
    df = data[symbol].copy()
    
    if len(df) < 100:
        return {'error': '数据不足'}
    
    capital = initial_capital
    position = 0
    trades = []
    portfolio_value = [initial_capital]
    
    prices = df['Close'].values
    
    for i in range(20, len(prices)):
        price = prices[i]
        high_20 = max(prices[i-20:i])
        
        # 突破20日高点买入
        if position == 0 and price > high_20:
            shares = int(capital / price * 0.95)
            if shares > 0:
                position = shares
                capital -= shares * price
                trades.append({'type': 'buy', 'price': price, 'shares': shares, 'date': str(df.index[i].date())})
        
        # 跌破10日低点卖出
        elif position > 0:
            low_10 = min(prices[i-10:i])
            if price < low_10:
                capital += position * price
                trades.append({'type': 'sell', 'price': price, 'shares': position, 'date': str(df.index[i].date())})
                position = 0
        
        value = capital + position * price
        portfolio_value.append(value)
    
    final_value = capital + position * prices[-1]
    total_return = (final_value - initial_capital) / initial_capital * 100
    
    peak = initial_capital
    max_dd = 0
    for v in portfolio_value:
        if v > peak:
            peak = v
        dd = (peak - v) / peak * 100
        if dd > max_dd:
            max_dd = dd
    
    return {
        'strategyId': 'momentum',
        'strategyName': '动量突破',
        'totalReturn': round(total_return, 2),
        'annualReturn': round(total_return / 3, 2),
        'maxDrawdown': round(max_dd, 2),
        'tradeCount': len(trades),
        'backtestDays': len(prices),
        'finalValue': round(final_value, 2),
        'initialCapital': initial_capital
    }

def backtest_rebalance(symbols, initial_capital=100000, period='3y'):
    """智能再平衡策略回测"""
    # 多标的组合
    data = get_history(symbols, period=period)
    if not data:
        return {'error': '获取数据失败'}
    
    # 使用VOO作为代表
    symbol = 'VOO'
    if symbol not in data:
        symbol = list(data.keys())[0]
    df = data[symbol].copy()
    
    if len(df) < 100:
        return {'error': '数据不足'}
    
    # 简化：持有ETF + 现金
    capital = initial_capital
    etf_shares = int(initial_capital * 0.6 / df['Close'].iloc[0])
    cash = initial_capital - etf_shares * df['Close'].iloc[0]
    
    trades = []
    portfolio_value = [initial_capital]
    
    for i in range(1, len(df)):
        # 每月再平衡
        if i % 20 == 0:
            etf_value = etf_shares * df['Close'].iloc[i]
            total = etf_value + cash
            target_etf = total * 0.6
            
            # 卖出多于的
            if etf_value > target_etf * 1.1:
                sell_shares = int((etf_value - target_etf) / df['Close'].iloc[i])
                if sell_shares > 0:
                    cash += sell_shares * df['Close'].iloc[i]
                    etf_shares -= sell_shares
                    trades.append({'type': 'rebalance', 'date': str(df.index[i].date())})
        
        value = etf_shares * df['Close'].iloc[i] + cash
        portfolio_value.append(value)
    
    final_value = etf_shares * df['Close'].iloc[-1] + cash
    total_return = (final_value - initial_capital) / initial_capital * 100
    
    peak = initial_capital
    max_dd = 0
    for v in portfolio_value:
        if v > peak:
            peak = v
        dd = (peak - v) / peak * 100
        if dd > max_dd:
            max_dd = dd
    
    return {
        'strategyId': 'rebalance',
        'strategyName': '智能再平衡',
        'totalReturn': round(total_return, 2),
        'annualReturn': round(total_return / 3, 2),
        'maxDrawdown': round(max_dd, 2),
        'tradeCount': len(trades),
        'backtestDays': len(df),
        'finalValue': round(final_value, 2),
        'initialCapital': initial_capital
    }

def backtest_bluechip(symbols, initial_capital=100000, period='3y'):
    """蓝筹稳健策略回测"""
    data = get_history(symbols[:3], period=period)  # 取前3只
    if not data:
        return {'error': '获取数据失败'}
    
    # 等权分配
    capital_per_stock = initial_capital / len(data)
    shares = {}
    trades = []
    
    # 初始化买入
    for symbol, df in data.items():
        if len(df) > 0:
            price = df['Close'].iloc[0]
            share = int(capital_per_stock / price)
            shares[symbol] = share
            trades.append({'type': 'buy', 'symbol': symbol, 'shares': share, 'price': price, 'date': str(df.index[0].date())})
    
    # 持有到结束
    portfolio_value = [initial_capital]
    for i in range(1, len(list(data.values())[0])):
        value = 0
        for symbol, df in data.items():
            if i < len(df):
                price = df['Close'].iloc[i]
                value += shares.get(symbol, 0) * price
        portfolio_value.append(value)
    
    # 最终价值
    final_value = 0
    for symbol, df in data.items():
        if len(df) > 0:
            price = df['Close'].iloc[-1]
            final_value += shares.get(symbol, 0) * price
    
    total_return = (final_value - initial_capital) / initial_capital * 100
    
    peak = initial_capital
    max_dd = 0
    for v in portfolio_value:
        if v > peak:
            peak = v
        dd = (peak - v) / peak * 100
        if dd > max_dd:
            max_dd = dd
    
    return {
        'strategyId': 'bluechip',
        'strategyName': '蓝筹稳健',
        'totalReturn': round(total_return, 2),
        'annualReturn': round(total_return / 3, 2),
        'maxDrawdown': round(max_dd, 2),
        'tradeCount': len(trades),
        'backtestDays': len(list(data.values())[0]),
        'finalValue': round(final_value, 2),
        'initialCapital': initial_capital
    }

if __name__ == '__main__':
    # 策略配置
    strategies = {
        'grid': {'symbols': ['AAPL'], 'func': backtest_grid},
        'dca': {'symbols': ['VOO'], 'func': backtest_dca},
        'momentum': {'symbols': ['NVDA'], 'func': backtest_momentum},
        'rebalance': {'symbols': ['VOO'], 'func': backtest_rebalance},
        'bluechip': {'symbols': ['AAPL', 'MSFT', 'GOOGL'], 'func': backtest_bluechip},
    }
    
    results = []
    for name, config in strategies.items():
        print(f"回测 {name}...", file=sys.stderr)
        result = config['func'](config['symbols'])
        if 'error' not in result:
            results.append(result)
            print(f"  总收益: {result['totalReturn']}%, 最大回撤: {result['maxDrawdown']}%", file=sys.stderr)
        else:
            print(f"  失败: {result['error']}", file=sys.stderr)
    
    print(json.dumps({'success': True, 'data': results}))

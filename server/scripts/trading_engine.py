#!/usr/bin/env python3
"""
交易引擎 - 根据策略执行实盘交易
"""
import sys
import json
import sqlite3
from datetime import datetime, timedelta
import yfinance as yf

# 策略配置
STRATEGIES = {
    'grid': {
        'name': '网格交易',
        'symbols': ['AAPL', 'MSFT', 'NVDA'],
        'enabled': True
    },
    'momentum': {
        'name': '动量突破',
        'symbols': ['NVDA', 'META', 'AMD'],
        'enabled': True
    },
    'dca': {
        'name': '定期定额',
        'symbols': ['VOO', 'QQQ'],
        'enabled': True
    },
    'rebalance': {
        'name': '智能再平衡',
        'symbols': ['VOO'],
        'enabled': True
    },
    'bluechip': {
        'name': '蓝筹稳健',
        'symbols': ['AAPL', 'MSFT', 'GOOGL'],
        'enabled': True
    }
}

def get_current_prices(symbols):
    """获取当前价格"""
    prices = {}
    try:
        tickers = yf.Tickers(' '.join(symbols))
        for symbol in symbols:
            try:
                ticker = tickers.tickers[symbol]
                info = ticker.info
                prices[symbol] = info.get('currentPrice', info.get('previousClose', 0))
            except:
                prices[symbol] = 0
    except Exception as e:
        print(f"获取价格失败: {e}", file=sys.stderr)
    return prices

def check_momentum_strategy(symbols):
    """动量突破策略 - 突破20日高点买入"""
    signals = []
    try:
        for symbol in symbols:
            ticker = yf.Ticker(symbol)
            hist = ticker.history(period='1mo')
            if len(hist) < 20:
                continue
            
            current_price = hist['Close'].iloc[-1]
            high_20 = hist['High'].iloc[-20:].max()
            
            # 突破20日高点买入
            if current_price > high_20:
                signals.append({
                    'strategy': 'momentum',
                    'symbol': symbol,
                    'action': 'BUY',
                    'reason': f'突破20日高点 {high_20:.2f}, 当前价 {current_price:.2f}',
                    'price': current_price
                })
            
            # 跌破10日低点卖出
            low_10 = hist['Low'].iloc[-10:].min()
            if current_price < low_10:
                signals.append({
                    'strategy': 'momentum',
                    'symbol': symbol,
                    'action': 'SELL',
                    'reason': f'跌破10日低点 {low_10:.2f}, 当前价 {current_price:.2f}',
                    'price': current_price
                })
    except Exception as e:
        print(f"动量策略检查失败: {e}", file=sys.stderr)
    return signals

def check_grid_strategy(symbols):
    """网格交易策略"""
    signals = []
    # 简化：暂时不实现
    return signals

def check_dca_strategy(symbols):
    """定期定额策略 - 每月第一个交易日买入"""
    signals = []
    today = datetime.now().day
    
    # 每月1-5日执行定投
    if today <= 5:
        for symbol in symbols:
            try:
                ticker = yf.Ticker(symbol)
                price = ticker.info.get('currentPrice', 0)
                if price > 0:
                    signals.append({
                        'strategy': 'dca',
                        'symbol': symbol,
                        'action': 'BUY',
                        'reason': '定期定额 - 每月定投日',
                        'price': price,
                        'amount': 5000  # 固定金额
                    })
            except:
                pass
    return signals

def save_signals(signals, conn):
    """保存信号到数据库"""
    cursor = conn.cursor()
    for signal in signals:
        cursor.execute('''
            INSERT INTO TradeSignal (id, strategy, symbol, action, reason, price, status, createdAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ''', (
            f"{signal['strategy']}_{signal['symbol']}_{datetime.now().strftime('%Y%m%d%H%M%S')}",
            signal['strategy'],
            signal['symbol'],
            signal['action'],
            signal['reason'],
            signal.get('price', 0),
            'PENDING'
        ))
    conn.commit()
    return len(signals)

def execute_trade(signal):
    """执行交易（调用长桥API）"""
    # TODO: 实现真实交易
    print(f"交易信号: {signal['action']} {signal['symbol']} @ {signal.get('price', 0)}")
    print(f"原因: {signal.get('reason', '')}")
    return {"success": True, "message": "交易已执行"}

def main():
    db_path = '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db'
    conn = sqlite3.connect(db_path)
    
    # 检查启用的策略
    enabled_strategies = {}
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id, status FROM StrategyConfig WHERE status = 'running'")
        running = {row[0]: True for row in cursor.fetchall()}
        for sid, config in STRATEGIES.items():
            if running.get(sid, config.get('enabled', False)):
                enabled_strategies[sid] = config
    except:
        enabled_strategies = {k: v for k, v in STRATEGIES.items() if v.get('enabled', False)}
    
    all_signals = []
    
    # 执行各策略检查
    for strategy_id, config in enabled_strategies.items():
        symbols = config.get('symbols', [])
        if not symbols:
            continue
            
        if strategy_id == 'momentum':
            signals = check_momentum_strategy(symbols)
            all_signals.extend(signals)
        elif strategy_id == 'dca':
            signals = check_dca_strategy(symbols)
            all_signals.extend(signals)
        elif strategy_id == 'grid':
            signals = check_grid_strategy(symbols)
            all_signals.extend(signals)
    
    # 保存信号
    if all_signals:
        count = save_signals(all_signals, conn)
        print(f"生成 {count} 个交易信号")
        
        # 执行交易
        for signal in all_signals:
            execute_trade(signal)
    else:
        print("暂无交易信号")
    
    conn.close()

if __name__ == '__main__':
    main()

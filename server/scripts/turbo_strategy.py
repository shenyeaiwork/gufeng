"""
港股涡轮日内交易策略 - 自动化运行
目标：日1-2%收益
"""

import os
import sys
import json
import subprocess
import logging
from datetime import datetime, time as dt_time

# 配置日志
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# 涡轮池配置
TURBO_POOL = {
    '0700': [  # 腾讯
        {'code': '17032.HK', 'name': '腾讯购2307', 'strike': 380, 'leverage': 9.8},
    ],
    '9988': [  # 阿里
        {'code': '19823.HK', 'name': '阿里购2312', 'strike': 95, 'leverage': 12.5},
    ],
    '3690': [  # 美团
        {'code': '21109.HK', 'name': '美团购2401', 'strike': 180, 'leverage': 8.5},
    ],
    '0981': [  # 中芯
        {'code': '16258.HK', 'name': '中芯购2310', 'strike': 28, 'leverage': 6.8},
    ],
    '0388': [  # 港交所
        {'code': '15495.HK', 'name': '港交所购2309', 'strike': 380, 'leverage': 7.5},
    ]
}


def run_quote_service(command):
    """调用现有的quote_service"""
    try:
        result = subprocess.run(
            ['python3', '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py', command],
            capture_output=True, text=True, timeout=30
        )
        if result.returncode == 0 and result.stdout:
            return json.loads(result.stdout)
    except Exception as e:
        logger.error(f"调用quote_service失败: {e}")
    return None


def get_account_info():
    """获取账户信息"""
    result = run_quote_service('account')
    if result and result.get('success'):
        return result.get('data', {})
    return {}


def get_positions():
    """获取持仓"""
    result = run_quote_service('positions')
    if result and result.get('success'):
        return result.get('data', [])
    return []


def get_quote(symbol):
    """获取行情"""
    result = run_quote_service(f'quote {symbol}')
    if result and result.get('success'):
        return result.get('data', {})
    return {}


# 策略参数
TAKE_PROFIT = 0.015  # 1.5%止盈
STOP_LOSS = 0.01     # 1%止损
MAX_TRADES_PER_DAY = 5

# 资金分配 - 涡轮优先
TURBO_CAPITAL_RATIO = 0.8  # 涡轮使用80%资金
TURBO_MIN_CAPITAL = 500000  # 最少50万用于涡轮


def check_positions_for_exit():
    """检查持仓是否需要止盈止损"""
    positions = get_positions()
    logger.info(f"📊 当前持仓: {len(positions)}只")
    
    exited = 0
    for pos in positions:
        symbol = pos.get('symbol', '')
        
        # 检查涡轮持仓 (简单过滤)
        if not symbol.endswith('.HK'):
            continue
            
        quantity = pos.get('quantity', 0)
        cost_price = float(pos.get('cost_price', 0) or 0)
        current_price = float(pos.get('current_price', cost_price) or cost_price)
        
        if cost_price > 0:
            pnl_pct = (current_price - cost_price) / cost_price
            logger.info(f"  {symbol}: 成本 {cost_price}, 现价 {current_price}, 盈亏 {pnl_pct*100:.2f}%")
            
            if pnl_pct >= TAKE_PROFIT:
                logger.info(f"✅ 止盈卖出 {symbol}")
                # TODO: 调用卖出
                exited += 1
            elif pnl_pct <= -STOP_LOSS:
                logger.info(f"🛑 止损卖出 {symbol}")
                # TODO: 调用卖出
                exited += 1
    
    return exited


def find_trading_opportunities():
    """寻找交易机会"""
    opportunities = []
    
    for stock_code, turbos in TURBO_POOL.items():
        stock_symbol = f"{stock_code}.HK"
        
        # 获取正股行情
        quote = get_quote(stock_symbol)
        if not quote:
            continue
        
        price = float(quote.get('last_done', 0) or 0)
        change_pct = float(quote.get('change_pct', 0) or 0) * 100
        
        if price <= 0:
            continue
            
        logger.info(f"📈 {stock_code} ({stock_symbol}): 价格 {price}, 涨跌幅 {change_pct:.2f}%")
        
        # 策略：涨跌幅超过2%时可能有趋势
        if abs(change_pct) > 2:
            turbo = turbos[0]  # 只买第一个
            turbo_quote = get_quote(turbo['code'])
            
            if turbo_quote:
                opportunities.append({
                    'stock': stock_code,
                    'turbo': turbo,
                    'stock_price': price,
                    'stock_change': change_pct,
                    'turbo_price': float(turbo_quote.get('last_done', 0) or 0)
                })
    
    return opportunities


def analyze_and_trade():
    """分析市场并执行交易"""
    logger.info("🔍 开始涡轮策略分析...")
    
    # 获取账户信息
    account = get_account_info()
    total_available = float(account.get('available_cash', 0))
    
    # 涡轮优先：使用80%资金，最少50万
    available_cash = max(total_available * TURBO_CAPITAL_RATIO, TURBO_MIN_CAPITAL)
    available_cash = min(available_cash, total_available)  # 不超过可用资金
    
    logger.info(f"💰 总可用: {total_available} HKD → 涡轮分配: {available_cash} HKD (80%)")
    
    if available_cash < 10000:
        logger.warning("⚠️ 资金不足，暂停交易")
        return
    
    # 1. 先检查持仓是否需要止盈止损
    exited = check_positions_for_exit()
    logger.info(f"✅ 止盈止损检查完成，退出 {exited} 个持仓")
    
    # 2. 寻找新的交易机会
    opportunities = find_trading_opportunities()
    logger.info(f"📊 发现 {len(opportunities)} 个交易机会")
    
    # 3. 执行交易 (每天最多MAX_TRADES_PER_DAY次)
    trades = 0
    for opp in opportunities:
        if trades >= MAX_TRADES_PER_DAY:
            break
        
        turbo = opp['turbo']
        turbo_price = opp['turbo_price']
        
        if turbo_price <= 0:
            continue
        
        # 计算买入数量 (使用15%涡轮资金)
        trade_amount = available_cash * 0.15
        qty = int(trade_amount / turbo_price / 100) * 100  # 整手
        
        if qty >= 1000:
            logger.info(f"🚀 买入 {turbo['name']} ({turbo['code']}) {qty}股 @ {turbo_price}")
            logger.info(f"   原因: {opp['stock']} 涨跌幅 {opp['stock_change']:.2f}%")
            # TODO: 调用买入
            trades += 1
    
    logger.info(f"✅ 策略执行完成，今日交易 {trades}次")


def run_strategy():
    """运行策略"""
    logger.info("🚀 涡轮策略启动")
    
    # 检查是否在交易时间 (9:30-16:00)
    now = datetime.now()
    current_time = now.time()
    trade_start = dt_time(9, 30)
    trade_end = dt_time(16, 0)
    
    # 周末不交易
    if now.weekday() >= 5:
        logger.info("⏰ 周末不交易")
        return
    
    if not (trade_start <= current_time <= trade_end):
        logger.info(f"⏰ 非交易时间 ({current_time}), 跳过")
        return
    
    # 执行交易
    analyze_and_trade()


if __name__ == '__main__':
    run_strategy()

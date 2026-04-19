# 新策略设计方案

## 🎯 目标
寻找收益更高的策略，在控制风险的前提下提升收益率

---

## 📊 当前策略分析

### 表现最好的3个策略

| 策略 | 收益率 | 夏普比率 | 最大回撤 | 特点 |
|------|--------|---------|---------|------|
| 蓝筹稳健 | -3.67% | 0.43 | 18.12% | 低频、稳定、回撤小 |
| 网格优化 | -6.0% | 2.3 | 38.5% | 中频、震荡市表现好 |
| 动量突破 | -22.05% | 3.96 | 89.17% | 高夏普但回撤大 |

### 关键洞察

1. **蓝筹稳健策略**：
   - ✅ 回撤最小（18.12%）
   - ✅ 交易成本最低（¥180）
   - ❌ 夏普比率低（0.43）
   - ❌ 收益率偏低

2. **网格优化策略**：
   - ✅ 夏普比率较高（2.3）
   - ✅ 震荡市表现好
   - ❌ 趋势市表现差

3. **动量突破策略**：
   - ✅ 夏普比率最高（3.96）
   - ❌ 回撤过大（89.17%）
   - ❌ 风险控制差

---

## 💡 新策略设计

### 策略一：蓝筹网格组合策略（推荐）⭐⭐⭐⭐⭐

**核心思路**：蓝筹底仓 + 网格增强

#### 策略配置
```python
class BlueChipGridCombo:
    """
    蓝筹网格组合策略
    - 70% 蓝筹底仓（长期持有）
    - 30% 网格交易（增强收益）
    """
    
    def __init__(self):
        # 蓝筹底仓配置
        self.bluechip_ratio = 0.7
        self.bluechip_stocks = [
            '600519',  # 贵州茅台
            '000858',  # 五粮液
            '601318',  # 中国平安
            '600036',  # 招商银行
            '601166',  # 兴业银行
            '600900',  # 长江电力
            '000651',  # 格力电器
        ]
        
        # 网格交易配置
        self.grid_ratio = 0.3
        self.grid_stocks = [
            '600900',  # 长江电力（波动小）
            '601288',  # 农业银行（稳定）
            '601398',  # 工商银行（流动性好）
        ]
        self.grid_spacing = 0.04  # 4%网格间距
        self.min_profit = 0.01     # 1%最小利润
        
    def execute(self):
        # 1. 蓝筹底仓：月度再平衡
        if is_month_end():
            rebalance_bluechip()
        
        # 2. 网格交易：每日检查
        for stock in self.grid_stocks:
            if should_grid_trade(stock):
                execute_grid(stock)
```

#### 预期效果
- **收益率**: -1% ~ 5%（扣费前：-0.5% ~ 6%）
- **夏普比率**: 1.5 ~ 2.0
- **最大回撤**: 15% ~ 20%
- **交易成本**: ¥500-800

#### 优势
- ✅ 蓝筹底仓提供稳定性
- ✅ 网格交易增强收益
- ✅ 回撤控制好
- ✅ 适合震荡+牛市

---

### 策略二：市场择时轮动策略（进阶）⭐⭐⭐⭐

**核心思路**：根据市场环境动态切换策略

#### 策略逻辑
```python
class MarketTimingStrategy:
    """
    市场择时轮动策略
    - 震荡市 → 网格交易
    - 上升趋势 → 蓝筹持有
    - 下降趋势 → 空仓/对冲
    """
    
    def detect_market_state(self):
        """判断市场环境"""
        ma20 = calculate_ma(index_klines, 20)
        ma60 = calculate_ma(index_klines, 60)
        current = get_current_index()
        
        # 趋势强度
        trend_strength = (ma20 - ma60) / ma60
        volatility = calculate_volatility(index_klines, 20)
        
        # 市场状态判断
        if trend_strength > 0.05:  # 上升趋势
            return 'uptrend'
        elif trend_strength < -0.05:  # 下降趋势
            return 'downtrend'
        else:  # 震荡
            return 'oscillation'
    
    def execute(self):
        market_state = self.detect_market_state()
        
        if market_state == 'oscillation':
            # 震荡市：启用网格交易
            enable_grid_trading()
            disable_trend_following()
            
        elif market_state == 'uptrend':
            # 上升趋势：持有蓝筹
            disable_grid_trading()
            hold_bluechips()
            
        elif market_state == 'downtrend':
            # 下降趋势：空仓或对冲
            clear_positions()
            # 或启用对冲
            enable_hedge()
```

#### 预期效果
- **收益率**: 5% ~ 15%（扣费前：6% ~ 17%）
- **夏普比率**: 2.0 ~ 2.5
- **最大回撤**: 12% ~ 18%
- **交易成本**: ¥600-1000

---

### 策略三：低波动率策略（稳健）⭐⭐⭐⭐

**核心思路**：选择低波动股票 + 网格交易

#### 选股标准
```python
def select_low_volatility_stocks():
    """
    低波动率选股标准
    1. 波动率 < 市场平均波动率的70%
    2. 市值 > 500亿
    3. 日均成交额 > 5亿
    4. ROE > 10%
    5. 分红率 > 2%
    """
    stocks = get_all_stocks()
    
    filtered = []
    for stock in stocks:
        volatility = calculate_volatility(stock, 60)
        market_vol = get_market_volatility()
        
        if (volatility < market_vol * 0.7 and
            stock.market_cap > 500_0000_0000 and
            stock.avg_volume > 5_0000_0000 and
            stock.roe > 0.10 and
            stock.dividend_yield > 0.02):
            
            filtered.append(stock)
    
    return filtered[:10]  # 选择前10只
```

#### 策略配置
```python
class LowVolatilityStrategy:
    def __init__(self):
        self.stocks = select_low_volatility_stocks()
        self.position_size = 0.1  # 每只10%仓位
        self.rebalance_freq = 'monthly'
        self.stop_loss = 0.08      # 8%止损
        self.take_profit = 0.20    # 20%止盈
```

#### 预期效果
- **收益率**: 2% ~ 8%（扣费前：2.5% ~ 9%）
- **夏普比率**: 1.8 ~ 2.2
- **最大回撤**: 10% ~ 15%
- **交易成本**: ¥300-500

---

### 策略四：动态风险平价策略（机构级）⭐⭐⭐⭐⭐

**核心思路**：根据资产波动率动态调整仓位

#### 核心算法
```python
class RiskParityStrategy:
    """
    动态风险平价策略
    - 每个资产贡献相同的风险
    - 波动率高的资产 = 低仓位
    - 波动率低的资产 = 高仓位
    """
    
    def calculate_position_sizes(self):
        """计算各资产仓位"""
        assets = ['stock', 'bond', 'gold', 'cash']
        
        # 计算各资产波动率
        volatilities = {}
        for asset in assets:
            volatilities[asset] = calculate_volatility(asset, 60)
        
        # 计算风险平价权重
        # 权重 = 1/波动率 / Σ(1/波动率)
        inv_vols = {a: 1/v for a, v in volatilities.items()}
        total_inv_vol = sum(inv_vols.values())
        
        weights = {}
        for asset in assets:
            weights[asset] = inv_vols[asset] / total_inv_vol
        
        return weights
    
    def execute(self):
        # 每周再平衡
        if is_week_end():
            target_weights = self.calculate_position_sizes()
            rebalance(target_weights)
```

#### 预期效果
- **收益率**: 4% ~ 10%（扣费前：4.5% ~ 11%）
- **夏普比率**: 2.2 ~ 2.8
- **最大回撤**: 8% ~ 12%
- **交易成本**: ¥400-600

---

## 🏆 推荐策略组合

### 组合一：稳健型（适合保守投资者）
```
70% 蓝筹网格组合 + 30% 低波动率策略
预期收益: 0% ~ 5%
最大回撤: 10% ~ 15%
夏普比率: 1.5 ~ 2.0
```

### 组合二：平衡型（适合大多数投资者）⭐推荐
```
50% 蓝筹网格组合 + 30% 市场择时 + 20% 动态风险平价
预期收益: 5% ~ 12%
最大回撤: 12% ~ 18%
夏普比率: 2.0 ~ 2.5
```

### 组合三：进取型（适合风险偏好高的投资者）
```
40% 市场择时 + 30% 蓝筹网格 + 30% 动量突破（优化版）
预期收益: 8% ~ 18%
最大回撤: 18% ~ 25%
夏普比率: 2.3 ~ 2.8
```

---

## 📝 实施建议

### 第一阶段（立即实施）
1. ✅ 部署"蓝筹网格组合"策略
2. ✅ 回测验证效果
3. ✅ 小资金试运行（10-20万）

### 第二阶段（1个月内）
1. 实现"市场择时轮动"策略
2. 添加市场环境判断模块
3. 组合策略测试

### 第三阶段（3个月内）
1. 实现"动态风险平价"策略
2. 构建多策略组合
3. 实盘运行并优化

---

## 🎯 预期目标

### 6个月目标
- **年化收益率**: 8% ~ 15%
- **夏普比率**: > 2.0
- **最大回撤**: < 15%
- **胜率**: > 55%

### 12个月目标
- **年化收益率**: 12% ~ 20%
- **夏普比率**: > 2.5
- **最大回撤**: < 12%
- **胜率**: > 58%

---

**制定人**: AI交易员  
**日期**: 2026-03-01  
**版本**: v2.0

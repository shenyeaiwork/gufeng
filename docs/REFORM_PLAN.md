# 股疯系统重构方案

## 目标
将股疯改造成纯模拟盘交易系统，精简页面框架。

## 新架构

### 保留功能
- ✅ 模拟交易 (SimTrading)
- ✅ 信号管理
- ✅ 持仓管理
- ✅ 监控服务

### 删除功能
- ❌ 涡轮交易 (TurboTrade)
- ❌ 回测 (Backtest)
- ❌ 旧仪表盘 (Dashboard)
- ❌ 监控 (Monitor)
- ❌ 信号 (Signals) - 合并到SimTrading

### 新导航结构
```
🎮 模拟交易 (主页面)
  - 账户概览
  - 持仓列表
  - 信号列表
  - 策略配置
```

### 访问地址
- 前端: https://gufeng.aiwork.wiki
- API: http://localhost:3100

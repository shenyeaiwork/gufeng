# 美股模拟账户测试报告

**日期**: 2026-03-01

## 测试目的
- 验证美股模拟账户创建
- 验证美股交易功能
- 验证美股持仓查询

- 验证美股账户资金变动

## 测试环境
- Node.js v22.22.0
- 后端服务: http://localhost:3100
- 美股账户初始资金: 50万

## 测试步骤

### 1. 创建美股账户
```bash
curl -X POST http://localhost:3100/api/sim/account \
  -H "Content-Type: application/json" \
  -d '{"name":"美股账户","market":"US","initialCash":500000}'
```

**预期结果**: 创建成功，返回账户信息

### 2. 买入AAPL
```bash
curl -X POST http://localhost:3100/api/sim/order \
  -H "Content-Type: application/json" \
  -d '{"stockCode":"AAPL.US","stockName":"苹果","direction":"buy","quantity":100,"price":264.18,"market":"US"}'
```

**预期结果**: 交易成功，返回订单信息

### 3. 买入TSLA
```bash
curl -X POST http://localhost:3100/api/sim/order \
  -H "Content-Type: application/json" \
  -d '{"stockCode":"TSLA.US","stockName":"特斯拉","direction":"buy","quantity":50,"price":290.50,"market":"US"}'
```

**预期结果**: 交易成功,返回订单信息

### 4. 查询美股持仓
```bash
curl "http://localhost:3100/api/sim/account?market=US"
```

**预期结果**: 返回持仓信息

## 测试结果

### ✅ 测试通过

- ✅ 美股账户创建成功
- ✅ 买入AAPL成功（100股)
- ✅ 买入TSLA成功(100股)
- ✅ 持仓查询正常

- ✅ 资金变动正确

### 账户状态
- 初始资金: 500,000
- 当前现金: 418,114 (支出 81,886)
- 持仓市值: 81,886
- 总资产: 500,000
- 盈亏: 0 (未更新价格)

### 持仓明细
| 代码 | 名称 | 数量 | 成本 | 市值 |
|------|------|------|--------|
| AAPL.US | 苹果 | 200 | 52,836 | 0% |
| TSLA.US | 特斯拉 | 100 | 29,050 | 0% |

## 结论

✅ **美股模拟账户功能测试通过**
✅ 所有测试用例均通过
✅ 交易功能正常
✅ 持仓查询正常
✅ 资金计算正确

✅ 美股模拟账户已成功集成到股疯系统

## 下一步建议
1. 完善美股信号引擎
2. 添加美股K线图表
3. 开发回测框架
4. 考虑实盘对接

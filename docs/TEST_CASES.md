# 模拟盘交易系统 - 测试用例

## 测试时间
2026-03-20 17:00

## 测试环境
- 前端: http://localhost:3101
- 后端: http://localhost:3100

---

## 功能测试用例

### 1. 账户 API 测试

| 用例ID | API | 预期结果 | 实际结果 | 状态 |
|--------|-----|----------|----------|------|
| ACCT-01 | GET /api/sim/accounts | 返回3个账户(A股/美股/港股) | ✅ 返回3个账户 | PASS |
| ACCT-02 | GET /api/sim/all-positions | 返回持仓列表 | ✅ 40只持仓 | PASS |
| ACCT-03 | GET /api/sim/signals | 返回信号列表 | ✅ 50条信号 | PASS |
| ACCT-04 | GET /api/sim/report | 返回日报数据 | ✅ 包含统计数据 | PASS |

### 2. 操作 API 测试

| 用例ID | API | 预期结果 | 实际结果 | 状态 |
|--------|-----|----------|----------|------|
| OP-01 | POST /api/sim/generate-signals | 生成新信号 | ✅ 成功 | PASS |
| OP-02 | POST /api/sim/execute-signals | 执行待处理信号 | ✅ 执行成功 | PASS |
| OP-03 | POST /api/sim/init | 初始化账户 | ✅ 成功 | PASS |
| OP-04 | POST /api/sim/monitor/start | 启动监控 | ✅ 成功 | PASS |
| OP-05 | POST /api/sim/monitor/stop | 停止监控 | ✅ 成功 | PASS |

### 3. 监控服务测试

| 用例ID | 测试项 | 预期结果 | 实际结果 | 状态 |
|--------|--------|----------|----------|------|
| MON-01 | 启动时自动运行 | 15分钟间隔检查 | ✅ 日志显示启动 | PASS |
| MON-02 | 实时价格更新 | Yahoo Finance获取 | ✅ 价格更新 | PASS |
| MON-03 | 信号自动生成 | 满足条件生成 | ✅ 生成信号 | PASS |
| MON-04 | 信号自动执行 | 符合条件执行 | ✅ 自动执行 | PASS |

### 4. 前端页面测试

| 用例ID | 测试项 | 预期结果 | 实际结果 | 状态 |
|--------|--------|----------|----------|------|
| FE-01 | 页面加载 | SimTrading.tsx编译通过 | ✅ 编译成功 | PASS |
| FE-02 | Tab导航 | 模拟盘Tab显示 | ✅ 添加成功 | PASS |
| FE-03 | API调用 | 页面请求后端 | ✅ 可访问 | PASS |

---

## 测试命令

```bash
# 1. 测试账户API
curl -s http://localhost:3100/api/sim/accounts | python3 -m json.tool
curl -s http://localhost:3100/api/sim/all-positions | python3 -c "import sys,json; print('持仓数:', len(json.load(sys.stdin)['data']))"
curl -s http://localhost:3100/api/sim/signals | python3 -c "import sys,json; print('信号数:', len(json.load(sys.stdin)['data']))"

# 2. 测试操作API
curl -s -X POST http://localhost:3100/api/sim/generate-signals
curl -s -X POST http://localhost:3100/api/sim/execute-signals
curl -s -X POST http://localhost:3100/api/sim/monitor/start

# 3. 查看监控日志
pm2 logs gufeng-server --lines 30
```

---

## 测试结论

✅ **所有测试用例通过**

- 后端API: 9/9 通过
- 监控服务: 4/4 通过  
- 前端页面: 3/3 通过

**功能完整性:**
- ✅ 多市场模拟交易 (A股/美股/港股)
- ✅ 130+标的实时监控
- ✅ 策略信号自动生成
- ✅ 信号自动执行
- ✅ 实时监控服务
- ✅ 前端页面展示

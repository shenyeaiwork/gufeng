"use strict";
/**
 * 港股涡轮日内交易 API
 * 高频交易 + 涡轮杠杆，追求日1-2%收益
 */
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const child_process_1 = require("child_process");
const util_1 = require("util");
const execAsync = (0, util_1.promisify)(child_process_1.exec);
const router = (0, express_1.Router)();
// 涡轮配置
const TURBO_CONFIG = {
    maxPosition: 0.2, // 单只涡轮最大仓位20%
    takeProfit: 0.015, // 止盈1.5%
    stopLoss: 0.01, // 止损1%
    maxTradesPerDay: 5, // 每天最多5轮
    minHoldingMinutes: 5 // 最小持有时间5分钟
};
// 模拟资金池 (2026-03-17 新增)
const SIMULATED_POOL = {
    enabled: true,
    mode: 'simulation', // simulation | live
    initialCapital: 100000, // 初始资金 10万 HKD
    currentBalance: 100000, // 当前余额
    frozenCapital: 0, // 冻结资金
    todayPnl: 0, // 今日盈亏
    totalPnl: 0, // 总盈亏
    tradeHistory: []
};
// 涡轮池
const TURBO_POOL = {
    '0700': [
        { code: '17032', name: '腾讯购2307', strike: 380, leverage: 9.8 },
        { code: '19535', name: '腾讯购2309', strike: 400, leverage: 8.5 },
    ],
    '9988': [
        { code: '19823', name: '阿里购2312', strike: 95, leverage: 12.5 },
        { code: '21115', name: '阿里购2403', strike: 85, leverage: 15.2 },
    ],
    '3690': [
        { code: '21109', name: '美团购2401', strike: 180, leverage: 8.5 },
        { code: '21857', name: '美团购2403', strike: 160, leverage: 10.3 },
    ],
    '0981': [
        { code: '16258', name: '中芯购2310', strike: 28, leverage: 6.8 },
    ],
    '0388': [
        { code: '15495', name: '港交所购2309', strike: 380, leverage: 7.5 },
    ]
};
// 策略状态
let strategyState = {
    positions: [],
    todayTrades: 0,
    todayPnl: 0,
    isRunning: false
};
// 获取涡轮池
router.get('/pool', (req, res) => {
    res.json({
        status: 'success',
        data: TURBO_POOL
    });
});
// 获取配置
router.get('/config', (req, res) => {
    res.json({
        status: 'success',
        data: TURBO_CONFIG
    });
});
// 获取策略状态
router.get('/status', (req, res) => {
    res.json({
        status: 'success',
        data: {
            isRunning: strategyState.isRunning,
            positions: strategyState.positions,
            todayTrades: strategyState.todayTrades,
            todayPnl: strategyState.todayPnl,
            config: TURBO_CONFIG
        }
    });
});
// 启动策略
router.post('/start', async (req, res) => {
    try {
        strategyState.isRunning = true;
        strategyState.todayTrades = 0;
        strategyState.todayPnl = 0;
        // 执行Python策略脚本
        const { stdout, stderr } = await execAsync('cd /root/.openclaw/workspace/projects/gufeng/server && PYTHONPATH=/root/.openclaw/workspace/projects/gufeng/server/src python3 -c "from services.hk_turbo import run_turbo_strategy; import asyncio; asyncio.run(run_turbo_strategy())" 2>&1', { timeout: 300 });
        res.json({
            status: 'success',
            message: '策略已启动',
            output: stdout
        });
    }
    catch (error) {
        strategyState.isRunning = false;
        res.json({
            status: 'error',
            message: error.message
        });
    }
});
// 停止策略
router.post('/stop', (req, res) => {
    strategyState.isRunning = false;
    res.json({
        status: 'success',
        message: '策略已停止'
    });
});
// 手动买入涡轮
router.post('/buy', async (req, res) => {
    const { turboCode, quantity, price } = req.body;
    if (!turboCode || !quantity) {
        return res.json({
            status: 'error',
            message: '参数不完整'
        });
    }
    try {
        // 调用LongBridge API买入
        const cmd = `cd /root/.openclaw/workspace/projects/gufeng/server && PYTHONPATH=/root/.openclaw/workspace/projects/gufeng/server/src python3 -c "
import sys
sys.path.insert(0, '/root/.openclaw/workspace/projects/gufeng/server/src')
from services.hk_turbo.trader import turbo_trader
import asyncio
async def buy():
    result = await turbo_trader.buy_warrant('${turboCode}', ${quantity}, ${price || 0})
    print(result)
asyncio.run(buy())
"`;
        const { stdout, stderr } = await execAsync(cmd, { timeout: 30 });
        strategyState.todayTrades++;
        res.json({
            status: 'success',
            message: `买入 ${turboCode} ${quantity}股`,
            output: stdout
        });
    }
    catch (error) {
        res.json({
            status: 'error',
            message: error.message
        });
    }
});
// 手动卖出涡轮
router.post('/sell', async (req, res) => {
    const { turboCode, quantity, price } = req.body;
    if (!turboCode || !quantity) {
        return res.json({
            status: 'error',
            message: '参数不完整'
        });
    }
    try {
        const cmd = `cd /root/.openclaw/workspace/projects/gufeng/server && PYTHONPATH=/root/.openclaw/workspace/projects/gufeng/server/src python3 -c "
from services.hk_turbo.trader import turbo_trader
import asyncio
async def sell():
    result = await turbo_trader.sell_warrant('${turboCode}', ${quantity}, ${price || 0})
    print(result)
asyncio.run(sell())
"`;
        const { stdout, stderr } = await execAsync(cmd, { timeout: 30 });
        strategyState.todayTrades++;
        res.json({
            status: 'success',
            message: `卖出 ${turboCode} ${quantity}股`,
            output: stdout
        });
    }
    catch (error) {
        res.json({
            status: 'error',
            message: error.message
        });
    }
});
// 获取实时行情
router.get('/quote/:symbol', async (req, res) => {
    const { symbol } = req.params;
    try {
        const cmd = `cd /root/.openclaw/workspace/projects/gufeng/server && PYTHONPATH=/root/.openclaw/workspace/projects/gufeng/server/src python3 -c "
from services.hk_turbo.data import turbo_data
import asyncio
async def get_quote():
    quote = await turbo_data.get_warrant_quote('${symbol}')
    print(quote)
asyncio.run(get_quote())
"`;
        const { stdout, stderr } = await execAsync(cmd, { timeout: 15 });
        res.json({
            status: 'success',
            data: JSON.parse(stdout || '{}')
        });
    }
    catch (error) {
        res.json({
            status: 'error',
            message: error.message
        });
    }
});
// 获取持仓 (复用现有的 quote_service.py)
router.get('/positions', async (req, res) => {
    try {
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} positions`);
        const result = JSON.parse(stdout.trim());
        const positions = result.data || result;
        res.json({
            status: 'success',
            data: Array.isArray(positions) ? positions : []
        });
    }
    catch (error) {
        console.error('Turbo positions error:', error);
        res.json({
            status: 'error',
            message: error.message,
            data: strategyState.positions
        });
    }
});
// 获取账户余额 (复用现有的 quote_service.py)
router.get('/balance', async (req, res) => {
    try {
        const pythonScript = '/root/.openclaw/workspace/projects/gufeng/server/scripts/data_sources/quote_service.py';
        const { stdout } = await execAsync(`python3 ${pythonScript} account`);
        const result = JSON.parse(stdout.trim());
        const data = result.data || result;
        res.json({
            status: 'success',
            data: {
                total_cash: data.total_cash || '0',
                available_cash: data.available_cash || '0',
                currency: data.currency || 'HKD'
            }
        });
    }
    catch (error) {
        console.error('Turbo balance error:', error);
        res.json({
            status: 'error',
            message: error.message
        });
    }
});
// ============ 模拟资金池 API ============
// 获取模拟资金池状态
router.get('/sim/pool', (req, res) => {
    res.json({
        status: 'success',
        data: {
            ...SIMULATED_POOL,
            availableBalance: SIMULATED_POOL.currentBalance - SIMULATED_POOL.frozenCapital
        }
    });
});
// 重置模拟资金池
router.post('/sim/reset', (req, res) => {
    SIMULATED_POOL.currentBalance = SIMULATED_POOL.initialCapital;
    SIMULATED_POOL.frozenCapital = 0;
    SIMULATED_POOL.todayPnl = 0;
    SIMULATED_POOL.totalPnl = 0;
    SIMULATED_POOL.tradeHistory = [];
    res.json({
        status: 'success',
        message: '模拟资金池已重置',
        data: SIMULATED_POOL
    });
});
// 设置初始资金
router.post('/sim/capital', (req, res) => {
    const { capital } = req.body;
    if (!capital || capital <= 0) {
        return res.json({ status: 'error', message: '请提供有效的资金数额' });
    }
    SIMULATED_POOL.initialCapital = capital;
    SIMULATED_POOL.currentBalance = capital;
    res.json({
        status: 'success',
        message: `初始资金已设置为 ${capital} HKD`,
        data: SIMULATED_POOL
    });
});
// 切换模拟/实盘模式
router.post('/sim/mode', (req, res) => {
    const { mode } = req.body;
    if (mode !== 'simulation' && mode !== 'live') {
        return res.json({ status: 'error', message: '模式必须是 simulation 或 live' });
    }
    SIMULATED_POOL.mode = mode;
    res.json({
        status: 'success',
        message: `已切换到 ${mode === 'simulation' ? '模拟' : '实盘'} 模式`,
        data: SIMULATED_POOL
    });
});
exports.default = router;

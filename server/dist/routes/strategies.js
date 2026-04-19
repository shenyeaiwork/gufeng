"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
// 交易策略管理路由
const express_1 = require("express");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const router = (0, express_1.Router)();
// 策略状态文件路径
const CONFIG_DIR = path.join(__dirname, '..', '..', 'data');
const STRATEGY_CONFIG_FILE = path.join(CONFIG_DIR, 'strategy_states.json');
// 确保配置目录存在
if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
}
// 策略状态持久化函数
function loadStrategyStates() {
    try {
        if (fs.existsSync(STRATEGY_CONFIG_FILE)) {
            const data = fs.readFileSync(STRATEGY_CONFIG_FILE, 'utf-8');
            const savedStates = JSON.parse(data);
            console.log('[策略] 已加载策略状态配置');
            return savedStates;
        }
    }
    catch (error) {
        console.error('[策略] 加载策略状态失败:', error);
    }
    return {};
}
function saveStrategyStates() {
    try {
        const states = {};
        Array.from(strategyStates.entries()).forEach(([id, state]) => {
            states[id] = state;
        });
        fs.writeFileSync(STRATEGY_CONFIG_FILE, JSON.stringify(states, null, 2), 'utf-8');
        console.log('[策略] 已保存策略状态配置');
    }
    catch (error) {
        console.error('[策略] 保存策略状态失败:', error);
    }
}
// 辅助函数：将 enabled 转换为 status
function getStatusFromEnabled(enabled) {
    return enabled ? 'running' : 'stopped';
}
// 回测数据缓存
const BACKTEST_DATA = {
    'grid_a': { totalReturn: 15.7, annualReturn: 18.5, maxDrawdown: 18.2, sharpeRatio: 1.8 },
    'dca_a': { totalReturn: 12.3, annualReturn: 14.2, maxDrawdown: 12.5, sharpeRatio: 1.5 },
    'momentum_a': { totalReturn: 41.5, annualReturn: 48.2, maxDrawdown: 27.7, sharpeRatio: 2.1 },
    'grid_hk': { totalReturn: 817.6, annualReturn: 1600, maxDrawdown: 35.0, sharpeRatio: 3.5 },
    'dca_hk': { totalReturn: 8.5, annualReturn: 10.2, maxDrawdown: 15.0, sharpeRatio: 1.2 },
    'rebalance_hk': { totalReturn: 14.2, annualReturn: 16.8, maxDrawdown: 12.0, sharpeRatio: 1.6 },
    'ma_cross_hk': { totalReturn: 315.0, annualReturn: 380.0, maxDrawdown: 25.0, sharpeRatio: 4.5 }, // 大赛最佳策略
    'grid_us': { totalReturn: 25.6, annualReturn: 32.1, maxDrawdown: 22.5, sharpeRatio: 2.0 },
    'dca_us': { totalReturn: 18.4, annualReturn: 22.0, maxDrawdown: 18.0, sharpeRatio: 1.7 },
    'bluechip_us': { totalReturn: 39.1, annualReturn: 45.5, maxDrawdown: 26.4, sharpeRatio: 2.3 }
};
// 持仓标的缓存
// 根据港股投资策略大赛经验更新:
// 1. 中移动(00981): +315% (最佳) - 核心持仓
// 2. 阿里(09988): +67.6% - 次选
// 3. 小鹏(09868): +53.9% - 成长仓
// 4. 美团(03690): +31.1% - 成长仓
// 5. 腾讯(00700): +17.4% - 稳健仓
// 6. 港交所(00388): +12.4% - 防御仓
// 7. 泡泡玛特(09992): 高弹性仓
const STRATEGY_STOCKS = {
    'grid_a': ['600519', '000858', '601318', '600036', '300750'],
    'dca_a': ['600519', '000333', '000651', '600036', '601166'],
    'momentum_a': ['300750', '002594', '600519', '002475', '300059'],
    // 港股策略 - 大赛经验更新
    'grid_hk': ['0981', '09988', '03690', '09992', '0388'], // 中移动、阿里、美团、泡泡玛特、港交所
    'dca_hk': ['0981', '09988', '03690', '00700', '0388'], // 核心:中移动+阿里,成长:美团,稳健:腾讯,防御:港交所
    'rebalance_hk': ['0981', '09988', '03690', '09868', '0388'], // 核心+小鹏+港交所
    'ma_cross_hk': ['0981', '09988', '03690', '00700', '09992'], // 均线金叉策略: 核心+高弹性
    'grid_us': ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA'],
    'dca_us': ['AAPL', 'MSFT', 'GOOGL', 'TSLA', 'NVDA'],
    'bluechip_us': ['AAPL', 'MSFT', 'JPM', 'KO', 'PG']
};
// 交易策略配置 - 按市场分类
const TRADING_STRATEGIES = [
    // A股策略
    {
        id: 'grid_a',
        name: 'A股网格交易',
        description: '在震荡行情中自动低买高卖',
        enabled: false,
        status: 'stopped',
        type: 'grid',
        market: 'a股',
        backtest: BACKTEST_DATA['grid_a'],
        stocks: STRATEGY_STOCKS['grid_a']
    },
    {
        id: 'dca_a',
        name: 'A股定期定额',
        description: '每月固定日期定投，平滑成本',
        enabled: false,
        status: 'stopped',
        type: 'dca',
        market: 'a股',
        backtest: BACKTEST_DATA['dca_a'],
        stocks: STRATEGY_STOCKS['dca_a']
    },
    {
        id: 'momentum_a',
        name: 'A股动量突破',
        description: '追涨强势股，趋势跟踪',
        enabled: false,
        status: 'stopped',
        type: 'momentum',
        market: 'a股',
        backtest: BACKTEST_DATA['momentum_a'],
        stocks: STRATEGY_STOCKS['momentum_a']
    },
    // 港股策略
    {
        id: 'grid_hk',
        name: '港股网格交易',
        description: '港股震荡行情自动低买高卖',
        enabled: false,
        status: 'stopped',
        type: 'grid',
        market: '港股',
        backtest: BACKTEST_DATA['grid_hk'],
        stocks: STRATEGY_STOCKS['grid_hk']
    },
    {
        id: 'dca_hk',
        name: '港股定期定额',
        description: '港股每月固定日期定投',
        enabled: false,
        status: 'stopped',
        type: 'dca',
        market: '港股',
        backtest: BACKTEST_DATA['dca_hk'],
        stocks: STRATEGY_STOCKS['dca_hk']
    },
    {
        id: 'rebalance_hk',
        name: '港股智能再平衡',
        description: '港股定期调整仓位保持目标配置',
        enabled: false,
        status: 'stopped',
        type: 'rebalance',
        market: '港股',
        backtest: BACKTEST_DATA['rebalance_hk'],
        stocks: STRATEGY_STOCKS['rebalance_hk']
    },
    // 港股均线金叉策略 - 大赛最佳策略(+315%)
    {
        id: 'ma_cross_hk',
        name: '港股均线金叉策略',
        description: 'MA5上穿MA20买入，下穿卖出。大赛最佳策略，核心持仓中移动+阿里',
        enabled: true, // 默认启用
        status: 'running',
        type: 'ma_cross',
        market: '港股',
        backtest: BACKTEST_DATA['ma_cross_hk'],
        stocks: STRATEGY_STOCKS['ma_cross_hk']
    },
    // 美股策略
    {
        id: 'grid_us',
        name: '美股网格交易',
        description: '美股震荡行情自动低买高卖',
        enabled: false,
        status: 'stopped',
        type: 'grid',
        market: '美股',
        backtest: BACKTEST_DATA['grid_us'],
        stocks: STRATEGY_STOCKS['grid_us']
    },
    {
        id: 'dca_us',
        name: '美股定期定额',
        description: '美股每月固定日期定投',
        enabled: false,
        status: 'stopped',
        type: 'dca',
        market: '美股',
        backtest: BACKTEST_DATA['dca_us'],
        stocks: STRATEGY_STOCKS['dca_us']
    },
    {
        id: 'bluechip_us',
        name: '美股蓝筹稳健',
        description: '配置高股息美股蓝筹',
        enabled: false,
        status: 'stopped',
        type: 'bluechip',
        market: '美股',
        backtest: BACKTEST_DATA['bluechip_us'],
        stocks: STRATEGY_STOCKS['bluechip_us']
    }
];
// 初始化：加载保存的状态或使用默认值
const savedStates = loadStrategyStates();
const strategyStates = new Map(TRADING_STRATEGIES.map(s => {
    // 优先使用保存的状态
    const saved = savedStates[s.id];
    if (saved) {
        return [s.id, { ...s, ...saved }];
    }
    return [s.id, { ...s }];
}));
// 获取所有策略
router.get('/', (req, res) => {
    try {
        const strategies = Array.from(strategyStates.values()).map(s => ({
            ...s,
            status: getStatusFromEnabled(s.enabled)
        }));
        res.json({ success: true, data: strategies });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 获取单个策略
router.get('/:id', (req, res) => {
    try {
        const { id } = req.params;
        const strategy = strategyStates.get(id);
        if (strategy) {
            res.json({ success: true, data: { ...strategy, status: getStatusFromEnabled(strategy.enabled) } });
        }
        else {
            res.status(404).json({ success: false, error: 'Strategy not found' });
        }
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
// 切换策略状态
router.post('/:id/toggle', (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;
        const strategy = strategyStates.get(id);
        if (strategy) {
            // 支持两种格式：status: 'running'/'stopped' 或 enabled: true/false
            const newEnabled = status === 'running' || status === true || status === 'enable';
            strategy.enabled = newEnabled;
            strategy.status = newEnabled ? 'running' : 'stopped';
            // 持久化到文件
            saveStrategyStates();
            res.json({ success: true, data: { ...strategy, status: getStatusFromEnabled(strategy.enabled) } });
        }
        else {
            res.status(404).json({ success: false, error: 'Strategy not found' });
        }
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
exports.default = router;

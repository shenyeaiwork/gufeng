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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// 股疯后端入口
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const client_1 = require("@prisma/client");
const path_1 = __importDefault(require("path"));
const app = (0, express_1.default)();
const prisma = new client_1.PrismaClient();
const PORT = process.env.PORT || 3100;
// 中间件
app.use((0, cors_1.default)());
app.use(express_1.default.json());
// 静态文件服务 - Agent 工位监控页面
const publicPath = '/root/.openclaw/workspace/projects/gufeng/public';
app.use('/agents-workhome', express_1.default.static(path_1.default.join(publicPath, 'agents-workhome')));
// 导入路由
// import longbridgeRoutes from './routes/longbridge.js'; // 禁用：真实交易
const market_js_1 = __importDefault(require("./routes/market.js"));
const backtest_js_1 = __importDefault(require("./routes/backtest.js"));
const monitor_js_1 = __importDefault(require("./routes/monitor.js"));
const options_js_1 = __importDefault(require("./routes/options.js"));
const strategies_js_1 = __importDefault(require("./routes/strategies.js"));
const agentStatus_js_1 = __importDefault(require("./routes/agentStatus.js"));
const ai_js_1 = __importDefault(require("./routes/ai.js"));
// import hkAutoTradeRoutes from './routes/hkAutoTrade.js'; // 禁用：港股自动交易
const newStrategy_js_1 = __importDefault(require("./routes/newStrategy.js"));
const turbo_js_1 = __importDefault(require("./routes/turbo.js"));
const sim_js_1 = __importDefault(require("./routes/sim.js"));
// 挂载路由
// app.use('/api/longbridge', longbridgeRoutes); // 禁用：真实交易
app.use('/api/market', market_js_1.default);
app.use('/api/backtest', backtest_js_1.default);
app.use('/api/monitor', monitor_js_1.default);
app.use('/api/options', options_js_1.default);
app.use('/api/strategies', strategies_js_1.default);
app.use('/api/agents', agentStatus_js_1.default);
app.use('/api/ai', ai_js_1.default);
app.use('/api/new-strategy', newStrategy_js_1.default);
// app.use('/api/hk-auto-trade', hkAutoTradeRoutes); // 禁用：港股自动交易
app.use('/api/turbo', turbo_js_1.default);
app.use('/api/sim', sim_js_1.default);
// 健康检查
app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'gufeng-server', time: new Date().toISOString() });
});
// 启动服务
app.listen(PORT, async () => {
    console.log(`🚀 股疯后端服务已启动: http://localhost:${PORT}`);
    console.log(`📊 API文档: http://localhost:${PORT}/health`);
    // 启动信号监控服务 (每15分钟检查一次)
    const { startSignalMonitor, startDataValidation } = await Promise.resolve().then(() => __importStar(require('./services/signalMonitor')));
    startSignalMonitor(15 * 60 * 1000);
    // 启动数据校验服务 (每1小时校验一次)
    startDataValidation(60 * 60 * 1000);
});

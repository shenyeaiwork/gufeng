// 股疯后端入口
import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import path from 'path';

const app = express();
const prisma = new PrismaClient();
const PORT = process.env.PORT || 3100;

// 中间件
app.use(cors());
app.use(express.json());

// 静态文件服务 - Agent 工位监控页面
const publicPath = '/root/.openclaw/workspace/projects/gufeng/public';
app.use('/agents-workhome', express.static(path.join(publicPath, 'agents-workhome')));

// 导入路由
// import longbridgeRoutes from './routes/longbridge.js'; // 禁用：真实交易
import marketRoutes from './routes/market.js';
import backtestRoutes from './routes/backtest.js';
import monitorRoutes from './routes/monitor.js';
import optionsRoutes from './routes/options.js';
import strategiesRoutes from './routes/strategies.js';
import agentStatusRoutes from './routes/agentStatus.js';
import aiRoutes from './routes/ai.js';
// import hkAutoTradeRoutes from './routes/hkAutoTrade.js'; // 禁用：港股自动交易
import newStrategyRoutes from './routes/newStrategy.js';
import turboRoutes from './routes/turbo.js';
import simRoutes from './routes/sim.js';

// 挂载路由
// app.use('/api/longbridge', longbridgeRoutes); // 禁用：真实交易
app.use('/api/market', marketRoutes);
app.use('/api/backtest', backtestRoutes);
app.use('/api/monitor', monitorRoutes);
app.use('/api/options', optionsRoutes);
app.use('/api/strategies', strategiesRoutes);
app.use('/api/agents', agentStatusRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/new-strategy', newStrategyRoutes);
// app.use('/api/hk-auto-trade', hkAutoTradeRoutes); // 禁用：港股自动交易
app.use('/api/turbo', turboRoutes);
app.use('/api/sim', simRoutes);

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'gufeng-server', time: new Date().toISOString() });
});

// 启动服务
app.listen(PORT, async () => {
  console.log(`🚀 股疯后端服务已启动: http://localhost:${PORT}`);
  console.log(`📊 API文档: http://localhost:${PORT}/health`);
  
  // 启动信号监控服务 (每15分钟检查一次)
  const { startSignalMonitor, startDataValidation } = await import('./services/signalMonitor')
  startSignalMonitor(15 * 60 * 1000)
  
  // 启动数据校验服务 (每1小时校验一次)
  startDataValidation(60 * 60 * 1000)
});

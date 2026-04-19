import { Router } from 'express';

const router = Router();

// 监控系统状态
router.get('/status', async (req, res) => {
  try {
    const os = await import('os');
    
    const cpuLoad = os.loadavg();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const memPercent = ((totalMem - freeMem) / totalMem * 100).toFixed(1);
    
    const uptime = process.uptime();
    const days = Math.floor(uptime / 86400);
    const hours = Math.floor((uptime % 86400) / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);

    res.json({
      success: true,
      data: {
        status: 'online',
        server: {
          uptime: `${days}天${hours}小时${minutes}分钟`,
          cpuLoad: cpuLoad.map(n => n.toFixed(2)),
          memory: {
            used: `${((totalMem - freeMem) / 1024 / 1024 / 1024).toFixed(1)}GB`,
            total: `${(totalMem / 1024 / 1024 / 1024).toFixed(1)}GB`,
            percent: memPercent
          }
        },
        services: {
          backend: 'online',
          database: 'online'
        },
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;

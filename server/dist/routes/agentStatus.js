"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Agent 工位状态 API
const express_1 = require("express");
const child_process_1 = require("child_process");
const util_1 = require("util");
const execAsync = (0, util_1.promisify)(child_process_1.exec);
const router = (0, express_1.Router)();
// Agent 配置
const AGENTS = [
    { id: 'main', name: '大冬瓜', emoji: '🍈', workspace: '/root/.openclaw/workspace' },
    { id: 'gufeng-server', name: '股疯', emoji: '📈', workspace: '/root/.openclaw/workspace/projects/gufeng' },
    { id: 'gufeng-frontend', name: '股疯前端', emoji: '📊', workspace: '/root/.openclaw/workspace/projects/gufeng/frontend' },
    { id: 'fm-backend', name: '球队管家', emoji: '⚽', workspace: '/root/.openclaw/workspace/projects/football-manager' },
    { id: 'fm-frontend', name: '球队管家前端', emoji: '🏟️', workspace: '/root/.openclaw/workspace/projects/football-manager' },
];
// 获取 PM2 进程状态
router.get('/status', async (req, res) => {
    try {
        const { stdout } = await execAsync('pm2 jlist');
        const pm2Processes = JSON.parse(stdout);
        const agents = AGENTS.map(agent => {
            const pm2Process = pm2Processes.find((p) => p.name === agent.id);
            if (pm2Process) {
                const uptime = formatUptime(pm2Process.pm2_env.pm_uptime);
                const memory = formatMemory(pm2Process.monit.memory);
                const cpu = pm2Process.monit.cpu.toFixed(1);
                return {
                    ...agent,
                    status: pm2Process.pm2_env.status,
                    statusCn: pm2Process.pm2_env.status === 'online' ? '在线' : '离线',
                    uptime,
                    memory,
                    cpu,
                    restarts: pm2Process.pm2_env.restart_time || 0,
                    pid: pm2Process.pid
                };
            }
            return {
                ...agent,
                status: 'stopped',
                statusCn: '离线',
                uptime: '-',
                memory: '-',
                cpu: '-',
                restarts: 0,
                pid: null
            };
        });
        res.json({ success: true, data: agents });
    }
    catch (error) {
        res.status(500).json({ success: false, error: String(error) });
    }
});
function formatUptime(timestamp) {
    if (!timestamp)
        return '-';
    const now = Date.now();
    const diff = now - timestamp;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);
    if (days > 0) {
        return `${days}天${hours % 24}小时`;
    }
    return `${hours}小时`;
}
function formatMemory(bytes) {
    if (!bytes)
        return '-';
    const mb = bytes / (1024 * 1024);
    if (mb > 1024) {
        return `${(mb / 1024).toFixed(1)}GB`;
    }
    return `${mb.toFixed(0)}MB`;
}
exports.default = router;

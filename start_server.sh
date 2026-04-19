#!/bin/bash
cd /root/.openclaw/workspace/projects/gufeng/server
pkill -f "tsx watch" 2>/dev/null
sleep 2
nohup npm run dev > /root/.openclaw/workspace/projects/gufeng/server/server.log 2>&1 &
echo $! > /root/.openclaw/workspace/projects/gufeng/server/server.pid
echo "服务已启动"

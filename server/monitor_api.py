#!/usr/bin/env python3
"""
股疯监控API服务
提供实时交易监控和当日交易记录
"""

import json
import sqlite3
import os
from datetime import datetime
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse

# 尝试多个可能的数据库路径
DB_PATHS = [
    '/root/.openclaw/workspace/projects/gufeng/server/data/gufeng.db',
    '/root/.openclaw/workspace/projects/gufeng/server/prisma/gufeng.db',
]

def get_db_path():
    for path in DB_PATHS:
        if os.path.exists(path) and os.path.getsize(path) > 0:
            return path
    return DB_PATHS[0]

class MonitorHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urlparse(self.path)
        
        if parsed.path == '/api/monitor/status':
            self.handle_status()
        elif parsed.path == '/api/monitor/trades':
            self.handle_trades()
        elif parsed.path == '/health':
            self.send_json({'status': 'ok'})
        else:
            self.send_error(404)
    
    def handle_status(self):
        """获取实时交易状态"""
        try:
            db_path = get_db_path()
            conn = sqlite3.connect(db_path)
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            # 获取所有表名
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
            tables = [row[0] for row in cursor.fetchall()]
            
            result = {
                'success': True,
                'data': {
                    'accounts': [],
                    'trades': [],
                    'todayTrades': 0,
                    'lastUpdate': datetime.now().isoformat(),
                    'dbPath': db_path,
                    'tables': tables
                }
            }
            
            # 尝试获取账户信息
            if 'SimAccount' in tables:
                cursor.execute("SELECT * FROM SimAccount")
                accounts = [dict(row) for row in cursor.fetchall()]
                
                for acc in accounts:
                    if 'SimPosition' in tables:
                        cursor.execute("SELECT * FROM SimPosition WHERE accountId = ?", (acc['id'],))
                        acc['positions'] = [dict(row) for row in cursor.fetchall()]
                    else:
                        acc['positions'] = []
                
                result['data']['accounts'] = accounts
            
            # 尝试获取今日交易
            today = datetime.now().strftime('%Y-%m-%d')
            if 'SimOrder' in tables:
                cursor.execute("""
                    SELECT * FROM SimOrder 
                    WHERE date(createdAt) = ? 
                    ORDER BY createdAt DESC
                """, (today,))
                trades = [dict(row) for row in cursor.fetchall()]
                result['data']['trades'] = trades
                result['data']['todayTrades'] = len(trades)
            
            conn.close()
            self.send_json(result)
        except Exception as e:
            self.send_json({'success': False, 'error': str(e)}, 500)
    
    def handle_trades(self):
        """获取当日交易记录"""
        try:
            db_path = get_db_path()
            conn = sqlite3.connect(db_path)
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            today = datetime.now().strftime('%Y-%m-%d')
            
            if 'SimOrder' in cursor.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
                cursor.execute("""
                    SELECT * FROM SimOrder 
                    WHERE date(createdAt) = ? 
                    ORDER BY createdAt DESC
                """, (today,))
                trades = [dict(row) for row in cursor.fetchall()]
            else:
                trades = []
            
            conn.close()
            
            self.send_json({
                'success': True,
                'data': trades
            })
        except Exception as e:
            self.send_json({'success': False, 'error': str(e)}, 500)
    
    def send_json(self, data, code=200):
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(json.dumps(data, default=str).encode())
    
    def log_message(self, format, *args):
        print(f"[{datetime.now().isoformat()}] {args[0]}")

if __name__ == '__main__':
    server = HTTPServer(('0.0.0.0', 3102), MonitorHandler)
    print(f'📊 股疯监控API服务已启动: http://localhost:3102')
    print(f'📁 数据库: {get_db_path()}')
    server.serve_forever()

# 股疯 📈

> 智能投资决策系统

## 快速开始

```bash
# 安装依赖
npm install

# 启动后端
npm run dev

# 启动前端
cd frontend && npm run dev
```

## 项目结构

```
gufeng/
├── server/          # 后端服务
│   ├── src/
│   │   ├── data/    # 数据采集
│   │   ├── api/     # API接口
│   │   ├── models/  # 数据模型
│   │   └── services/# 业务逻辑
│   └── prisma/      # 数据库
├── frontend/        # 前端界面
│   └── src/
│       ├── pages/   # 页面
│       ├── components/ # 组件
│       └── hooks/   # 自定义hooks
├── docs/            # 文档
├── TEAM.md          # 团队配置
└── PLAN.md          # 规划方案
```

## 技术栈

- **后端**: Node.js + Express + Prisma + SQLite
- **前端**: React + TypeScript + Tailwind CSS + ECharts
- **数据源**: 东方财富/新浪财经 API

## 功能模块

- 市场监控看板
- 标的筛选器
- 模拟交易账户
- 每日简报推送

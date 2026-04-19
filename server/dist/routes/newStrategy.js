"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const axios_1 = __importDefault(require("axios"));
const router = express_1.default.Router();
// 新架构策略数据代理
router.get('/strategy/configs', async (req, res) => {
    try {
        const response = await axios_1.default.get('http://localhost:5001/api/strategy/configs', { timeout: 10000 });
        res.json(response.data);
    }
    catch (error) {
        console.error('获取新架构策略失败:', error);
        res.status(500).json({ success: false, error: '无法连接到策略服务' });
    }
});
router.get('/strategy/signals', async (req, res) => {
    try {
        const response = await axios_1.default.get('http://localhost:5001/api/strategy/signals', { timeout: 10000 });
        res.json(response.data);
    }
    catch (error) {
        console.error('获取策略信号失败:', error);
        res.status(500).json({ success: false, error: '无法连接到策略服务' });
    }
});
router.get('/strategy/status', async (req, res) => {
    try {
        const response = await axios_1.default.get('http://localhost:5001/api/strategy/status', { timeout: 10000 });
        res.json(response.data);
    }
    catch (error) {
        console.error('获取策略状态失败:', error);
        res.status(500).json({ success: false, error: '无法连接到策略服务' });
    }
});
exports.default = router;

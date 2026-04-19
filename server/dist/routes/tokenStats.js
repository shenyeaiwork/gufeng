"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const router = (0, express_1.Router)();
// Token 统计 API (模拟数据)
router.get('/', (req, res) => {
    // 返回模拟的 token 使用统计
    res.json({
        success: true,
        data: {
            day1: Math.floor(Math.random() * 100000),
            day7: Math.floor(Math.random() * 500000),
            total: Math.floor(Math.random() * 1000000)
        }
    });
});
exports.default = router;

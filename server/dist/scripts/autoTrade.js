"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * 自动交易监控脚本
 * 每30分钟检测交易时段并执行交易
 */
const simTrading_1 = require("../services/simTrading");
async function autoTradeLoop() {
    console.log('🔄 自动交易监控已启动...');
    setInterval(async () => {
        const now = new Date();
        const hour = now.getHours();
        const minute = now.getMinutes();
        const day = now.getDay();
        // 只在工作日执行
        if (day === 0 || day === 6)
            return;
        // A股交易时段: 9:30-11:30, 13:00-15:00
        const isCNTime = (hour === 9 && minute >= 30) || (hour >= 10 && hour < 11) || (hour >= 13 && hour < 15);
        // 美股交易时段: 21:30-04:00 (次日)
        const isUSTime = (hour >= 21 && hour <= 23) || (hour >= 0 && hour < 4);
        if (isCNTime || isUSTime) {
            console.log(`\n[${now.toISOString()}] 交易时段监控 (${isCNTime ? 'A股' : '美股'})...`);
            try {
                // 更新持仓价格
                await (0, simTrading_1.updateAllPositionPrices)();
                // 生成并执行交易信号
                await (0, simTrading_1.runSimTrading)();
                console.log(`[${now.toISOString()}] 自动交易完成`);
            }
            catch (e) {
                console.error(`[${now.toISOString()}] 自动交易失败:`, e);
            }
        }
    }, 30 * 60 * 1000); // 30分钟
}
autoTradeLoop().catch(console.error);

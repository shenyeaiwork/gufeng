"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startSignalMonitor = startSignalMonitor;
exports.startDataValidation = startDataValidation;
exports.stopSignalMonitor = stopSignalMonitor;
exports.triggerMonitor = triggerMonitor;
exports.triggerValidation = triggerValidation;
/**
 * 信号监控服务
 * 实时监控市场，满足策略条件自动执行
 */
const simTrading_1 = require("./simTrading");
const simTrading_2 = require("./simTrading");
const dataValidator_1 = require("./dataValidator");
let monitorInterval = null;
let validationInterval = null;
// 启动信号监控
function startSignalMonitor(intervalMs = 15 * 60 * 1000) {
    if (monitorInterval) {
        console.log('⚠️ 信号监控已在运行中');
        return;
    }
    console.log(`🚀 启动信号监控服务 (间隔: ${intervalMs / 1000 / 60} 分钟)`);
    // 立即执行一次
    runMonitor();
    // 设置定时器
    monitorInterval = setInterval(() => {
        runMonitor();
    }, intervalMs);
}
// 启动数据校验 (每小时一次)
function startDataValidation(intervalMs = 60 * 60 * 1000) {
    if (validationInterval) {
        console.log('⚠️ 数据校验已在运行中');
        return;
    }
    console.log(`🔍 启动数据校验服务 (间隔: ${intervalMs / 1000 / 60 / 60} 小时)`);
    // 立即执行一次
    runValidation();
    // 设置定时器
    validationInterval = setInterval(() => {
        runValidation();
    }, intervalMs);
}
// 停止信号监控
function stopSignalMonitor() {
    if (monitorInterval) {
        clearInterval(monitorInterval);
        monitorInterval = null;
        console.log('🛑 信号监控已停止');
    }
    if (validationInterval) {
        clearInterval(validationInterval);
        validationInterval = null;
        console.log('🛑 数据校验已停止');
    }
}
// 执行监控逻辑
async function runMonitor() {
    console.log(`\n🔍 [${new Date().toLocaleString()}] 开始信号监控...`);
    try {
        // 1. 更新持仓价格
        console.log('📊 更新持仓价格...');
        await (0, simTrading_2.updateAllPositionPrices)();
        // 2. 生成新信号
        console.log('🎯 生成交易信号...');
        const signals = await (0, simTrading_1.generateDailySignals)();
        console.log(`   生成 ${signals.length} 个新信号`);
        // 3. 执行待处理信号
        console.log('⚡ 执行信号...');
        const result = await (0, simTrading_1.executeAllPendingSignals)();
        console.log(`   执行完成: ${result.executed}/${result.total}`);
        // 4. 数据校验 (轻量级)
        console.log('🔍 数据校验...');
        const validation = await (0, dataValidator_1.runDataValidation)();
        if (!validation.passed) {
            console.log(`   ⚠️ 发现 ${validation.errors.length} 个错误, ${validation.warnings.length} 个警告`);
        }
        else {
            console.log(`   ✅ 数据校验通过`);
        }
        console.log('✅ 监控完成\n');
    }
    catch (e) {
        console.error('❌ 监控出错:', e);
    }
}
// 执行数据校验
async function runValidation() {
    console.log(`\n🔍 [${new Date().toLocaleString()}] 开始数据校验...`);
    try {
        const result = await (0, dataValidator_1.runDataValidation)();
        // 如果有错误，发送告警 (这里可以集成钉钉推送)
        if (!result.passed || result.warnings.length > 0) {
            const msg = formatAlertMessage(result);
            console.log('🚨 数据告警:', msg);
            // TODO: 集成钉钉推送
            // await sendDingTalkAlert(msg)
        }
        return result;
    }
    catch (e) {
        console.error('❌ 数据校验出错:', e);
        throw e;
    }
}
// 格式化告警消息
function formatAlertMessage(result) {
    const errors = result.errors.map((e) => `• [${e.category}] ${e.message}`).join('\n');
    const warnings = result.warnings.map((w) => `• [${w.category}] ${w.message}`).join('\n');
    return `🔴 数据校验异常\n\n错误:\n${errors || '无'}\n\n警告:\n${warnings || '无'}`;
}
// 手动触发一次监控
async function triggerMonitor() {
    await runMonitor();
}
// 手动触发一次校验
async function triggerValidation() {
    await runValidation();
}

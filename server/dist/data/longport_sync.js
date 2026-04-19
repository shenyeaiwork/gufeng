"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncIndex = syncIndex;
exports.syncStockKline = syncStockKline;
exports.syncHotStocks = syncHotStocks;
exports.getRealtimeQuote = getRealtimeQuote;
exports.runLongportSync = runLongportSync;
exports.callPython = callPython;
// 长桥API数据同步服务
const child_process_1 = require("child_process");
const util_1 = require("util");
const client_1 = require("@prisma/client");
const execAsync = (0, util_1.promisify)(child_process_1.exec);
const prisma = new client_1.PrismaClient();
const SCRIPT_PATH = '/root/.openclaw/workspace/projects/gufeng/server/scripts/longport_service.py';
// 调用Python脚本
async function callPython(cmd) {
    try {
        const { stdout } = await execAsync(`python3 ${SCRIPT_PATH} ${cmd}`, {
            env: { ...process.env }
        });
        // 提取最后一行JSON
        const lines = stdout.trim().split('\n');
        const jsonLine = lines.find(l => l.startsWith('{')) || lines[lines.length - 1];
        return JSON.parse(jsonLine);
    }
    catch (e) {
        return { success: false, error: e.message };
    }
}
// 同步大盘指数
async function syncIndex() {
    console.log('[长桥] 同步大盘指数...');
    const result = await callPython('index');
    if (result.success && result.data) {
        const today = new Date().toISOString().slice(0, 10);
        await prisma.marketBrief.upsert({
            where: { date: today },
            create: {
                date: today,
                shIndex: result.data.shIndex,
                szIndex: result.data.szIndex,
                cybIndex: result.data.cybIndex,
            },
            update: {
                shIndex: result.data.shIndex,
                szIndex: result.data.szIndex,
                cybIndex: result.data.cybIndex,
            }
        });
        console.log('[长桥] 指数同步完成:', result.data);
        return result.data;
    }
    return null;
}
// 同步股票K线
async function syncStockKline(code, days = 60) {
    const result = await callPython(`kline ${code} ${days}`);
    if (!result.success || !result.data) {
        console.log(`[长桥] ${code} K线同步失败:`, result.error);
        return 0;
    }
    // 获取或创建股票
    let stock = await prisma.stock.findUnique({ where: { code } });
    if (!stock) {
        // 获取股票信息
        const info = await callPython(`static ${code}`);
        stock = await prisma.stock.create({
            data: {
                code,
                name: info.success ? info.data[0]?.name : code,
                market: code.startsWith('6') ? 'sh' : 'sz',
            }
        });
    }
    let count = 0;
    for (const k of result.data) {
        try {
            await prisma.kline.upsert({
                where: { stockId_date: { stockId: stock.id, date: k.date } },
                create: {
                    stockId: stock.id,
                    date: k.date,
                    open: k.open,
                    close: k.close,
                    high: k.high,
                    low: k.low,
                    volume: k.volume,
                    amount: k.turnover / 10000,
                },
                update: {
                    open: k.open,
                    close: k.close,
                    high: k.high,
                    low: k.low,
                    volume: k.volume,
                    amount: k.turnover / 10000,
                }
            });
            count++;
        }
        catch (e) {
            // skip
        }
    }
    console.log(`[长桥] ${code} K线同步: ${count}条`);
    return count;
}
// 批量同步热门股票
async function syncHotStocks() {
    const stocks = [
        // 白酒
        '600519', '000858', '000568', '002304',
        // 银行
        '601318', '000001', '600036', '601166', '601288', '600016',
        // 新能源
        '300750', '002594', '601012', '600438', '002129',
        // 半导体
        '688981', '002371', '603501', '688521',
        // 消费电子
        '002475', '000725', '002241',
        // 医药
        '603259', '300760', '000538', '300122',
        // 互联网
        '300059', '002230', '300033',
        // 家电
        '000333', '000651',
        // 电力
        '600900', '601877',
        // 汽车
        '000625', '601238',
        // 地产
        '000002', '001979',
        // 钢铁煤炭
        '600019', '601088',
        // 有色
        '601899', '600547',
        // 化工
        '600309',
        // 机械
        '600031', '000157',
        // 建材
        '600585',
        // 金融
        '601601', '600030', '601211',
        // 通讯
        '000063', '600487',
    ];
    console.log('[长桥] 开始批量同步K线...');
    let total = 0;
    for (const code of stocks) {
        const count = await syncStockKline(code, 120);
        total += count;
        // 避免频率限制
        await new Promise(r => setTimeout(r, 200));
    }
    console.log(`[长桥] 批量同步完成: ${total}条`);
    return total;
}
// 获取实时行情
async function getRealtimeQuote(codes) {
    const result = await callPython(`quote ${codes.join(',')}`);
    return result.success ? result.data : [];
}
// 完整同步流程
async function runLongportSync() {
    console.log('========== 开始长桥数据同步 ==========');
    const start = Date.now();
    await syncIndex();
    await syncHotStocks();
    // 更新市场简报
    const today = new Date().toISOString().slice(0, 10);
    const brief = await prisma.marketBrief.findUnique({ where: { date: today } });
    if (brief) {
        const summary = `今日上证指数收于${brief.shIndex?.toFixed(2)}点，深证成指${brief.szIndex?.toFixed(2)}，创业板指${brief.cybIndex?.toFixed(2)}。`;
        await prisma.marketBrief.update({
            where: { date: today },
            data: {
                summary,
                suggestion: '建议保持关注，注意风险控制。',
                hotSectors: JSON.stringify(['白酒', '新能源', '半导体']),
            }
        });
    }
    console.log(`========== 同步完成，耗时 ${((Date.now() - start) / 1000).toFixed(1)}秒 ==========`);
}
